import { describe, expect, it } from 'vitest';
import { CRAFT, Flyer, falling, wrap, type Kind } from '../src/client/flyer';
import { Sorties, type Acts, type Field } from '../src/client/sorties';
import type { WAir, WEvent } from '../src/shared/wego/sim';

const field: Field = { size: 12, sec: 0.3, home: (s) => (s === 'A' ? { x: 0, z: 1 } : { x: 0, z: -1 }), world: (x, y) => ({ x: x / 1000 - 6, z: y / 1000 - 6 }), at: () => ({ x: 0, z: 0 }), ground: () => 0 };
const none: Acts = { tracer: () => {}, missile: () => {}, bombs: () => {}, flak: () => {}, fall: () => {}, dodge: () => {} };
const air = (l: [string, 'A' | 'D', Kind][]): WAir[] => l.map(([id, side, type]) => ({ id, owner: side, side, type, alive: true }));
const play = (s: Sorties, acts: Partial<Acts>, each?: (t: number) => void) => { for (let t = 0; t < 40; t += 0.05) { s.step(t, 0.05 * field.sec, { ...none, ...acts }); each?.(t); } };

describe('how aircraft fly', () => {
  it('turns in circles no tighter than its kind can, never on the spot, and leans into them', () => {
    for (const kind of ['fighter', 'bomber'] as const) {
      const f = new Flyer(kind).put(0, 1, 0, 0), c = CRAFT[kind]; let far = 0, lean = 0;
      for (let i = 0; i < 600; i++) {
        const h = f.h, x = f.x, z = f.z; f.step(0.02, -60, 1, 0.01); const turned = Math.abs(wrap(f.h - h)), went = Math.hypot(f.x - x, f.z - z);
        expect(went).toBeGreaterThan(c.v * 0.02 * 0.5); expect(turned / 0.02).toBeLessThan(c.v / c.radius + 0.01);
        if (Math.abs(f.w) > 0.4) lean = Math.max(lean, f.bank * Math.sign(f.w)); far = Math.max(far, Math.abs(f.z));
      }
      expect(far).toBeGreaterThan(c.radius * 1.9); expect(lean).toBeGreaterThan(kind === 'fighter' ? 0.9 : 0.4); expect(Math.abs(wrap(f.h - Math.PI))).toBeLessThan(0.4); expect(Math.abs(f.bank)).toBeLessThan(0.1);
    }
    expect(CRAFT.bomber.v).toBeLessThan(CRAFT.fighter.v * 0.8); expect(CRAFT.bomber.high).toBeGreaterThan(CRAFT.fighter.high + 0.5); expect(CRAFT.bomber.radius).toBeGreaterThan(CRAFT.fighter.radius * 1.5);
  });
  it('lifts its nose to climb', () => { const f = new Flyer('fighter').put(0, 0.4, 0, 0); f.step(0.6, 9, 2, 0); expect(f.nose).toBeGreaterThan(0.1); expect(f.y).toBeGreaterThan(0.45); });
  it('bombers fly straight over the target, let go before it, and turn home', () => {
    for (const at of [14, 20]) {
      const s = new Sorties(field), e: WEvent[] = [{ s: at, k: 'strike', a: 'b', b: 'x', x: 6400, y: 5200, n: 3 }]; s.roster(air([['b', 'A', 'bomber']])); s.begin(e, () => true);
      const f = s.planes.get('b')!.f, goal = field.world(6400, 5200); let dropped = -1, bend = 0, over = 9, turned = 0; const h0 = f.h;
      play(s, { bombs: (p, spot, secs) => { dropped = secs; expect(Math.hypot(p.f.x - spot.x, p.f.z - spot.z)).toBeGreaterThan(0.8); } }, (t) => { if (t < at) bend = Math.max(bend, Math.abs(wrap(f.h - h0))); if (Math.abs(t - at) < 0.03) over = Math.hypot(f.x - goal.x, f.z - goal.z); turned = Math.max(turned, Math.abs(wrap(f.h - h0))); });
      expect(dropped).toBeGreaterThan(0.8); expect(bend).toBeLessThan(0.05); expect(over).toBeLessThan(0.35); expect(turned).toBeGreaterThan(1);
    }
    expect(falling(2, 0, 0.5)).toBeGreaterThan(1.4);
  });
  it('fighters fire each time in front of the target, and break away in between', () => {
    for (let i = 0; i < 4; i++) {
      const s = new Sorties(field); s.roster(air([['p', 'A', 'fighter'], ['q', 'A', 'fighter'], ['r', 'A', 'fighter'], ['f', 'A', 'fighter']].slice(3 - i) as never));
      const e = [8, 20, 32].map((k): WEvent => ({ s: k, k: 'strike', a: 'f', b: 'x', x: 6000 + k * 20, y: 4500 })); s.begin(e, () => true);
      const f = s.planes.get('f')!.f, shots: number[] = []; let t0 = 0, tracers = 0; const apart: number[] = [];
      play(s, { missile: (p, m) => { const q = m as { x: number; z: number }; shots.push(Math.hypot(p.f.x - q.x, p.f.z - q.z)); expect(Math.abs(p.f.off(q.x, q.z))).toBeLessThan(1.2); }, tracer: () => { tracers++; } }, (t) => { t0 = t; if (Math.abs(t0 - 14) < 0.03 || Math.abs(t0 - 26) < 0.03) apart.push(Math.hypot(f.x - 0.4, f.z + 1.5)); });
      expect(shots).toHaveLength(3); for (const d of shots) expect(d).toBeLessThan(2.6); for (const d of apart) expect(d).toBeGreaterThan(0.7); expect(tracers).toBeGreaterThan(18);
    }
  });
  it('an interceptor comes from behind, and who is hit falls at his moment', () => {
    const s = new Sorties(field), e: WEvent[] = [{ s: 11, k: 'duel', a: 'd', b: 'b', n: 1 }, { s: 11, k: 'shotdown', a: 'd', b: 'b' }]; s.roster(air([['b', 'A', 'bomber'], ['d', 'D', 'fighter']])); s.begin(e, (id) => id !== 'b');
    const b = s.planes.get('b')!, d = s.planes.get('d')!; let fell = 0, tail = 9, bursts = 0, now = 0;
    play(s, { fall: () => { fell = now; }, tracer: () => { bursts++; tail = Math.abs(wrap(Math.atan2(b.f.z - d.f.z, b.f.x - d.f.x) - b.f.h)); } }, (t) => { now = t; });
    expect(fell).toBeGreaterThan(10.7); expect(fell).toBeLessThan(11.2); expect(b.gone).toBe(true); expect(d.gone).toBe(false); expect(bursts).toBeGreaterThan(3); expect(tail).toBeLessThan(1);
  });
  it('two fighters after each other circle, and both stay over the field', () => {
    const s = new Sorties(field), e: WEvent[] = [{ s: 11, k: 'duel', a: 'a', b: 'd' }, { s: 11, k: 'duel', a: 'd', b: 'a' }]; s.roster(air([['a', 'A', 'fighter'], ['d', 'D', 'fighter']])); s.begin(e, () => true);
    const a = s.planes.get('a')!.f; let turned = 0, h = a.h; play(s, {}, () => { turned += Math.abs(wrap(a.h - h)); h = a.h; for (const p of s.planes.values()) expect(Math.hypot(p.f.x, p.f.z)).toBeLessThan(8); });
    expect(turned).toBeGreaterThan(3);
  });
});
