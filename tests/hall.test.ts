// The people in the speech hall: their measure, their feet on the floor, and the order in which a look travels.
import { describe, expect, it } from 'vitest';
import { build } from '../src/client/hall/person';
import { BIND, Gaze, HEAD, J, JOINTS, TALL, bones, chance, guest, leading, through, type Guest } from '../src/client/hall/rig';
import { sizeOf } from '../src/client/soldiers/fsm';

const who = (o: Partial<Guest> = {}): Guest => ({ size: 1, pace: 1, from: 3, up: 0.5, beat: 3, way: 'chest', look: 0, ...o });
const feet = (o: Float32Array) => [[J.footL, 1], [J.footR, -1]].map(([b, k]) => through(o, 0, b, [k * BIND.hip[0], 0, 0])[1]);

describe('the people in the hall', () => {
  it('are seven and a half heads tall', () => { expect(TALL / HEAD).toBeCloseTo(7.5); });

  it('keep both soles on the floor whatever they do', () => {
    const o = new Float32Array(JOINTS * 12), g = new Gaze(chance(3));
    for (let t = 0; t < 9; t += 0.1) {
      g.step(0.1); const all = [leading(t, 'speak', 0, 0.7, g), leading(t, 'thank', 0.9, 0, g), ...(['chest', 'high', 'phone', 'hands-down'] as const).map((way) => guest(who({ way }), t, 1)), guest(who({ up: Infinity }), t, 1)];
      for (const p of all) { bones(p, o); expect(o.every(Number.isFinite)).toBe(true); for (const y of feet(o)) expect(Math.abs(y)).toBeLessThan(0.02); }
    }
  });

  it('stay seated unless they rise', () => { expect(guest(who({ up: Infinity }), 8, 1).sit).toBe(1); expect(guest(who(), 8, 1).sit).toBe(0); });

  it('look with the eyes first, then the head, then the trunk, and blink every two to five seconds', () => {
    const g = new Gaze(chance(1)); g.at(0.5, 0, 2); let eye = 0, head = 0, trunk = 0;
    for (let t = 0; t < 2; t += 0.01) { g.step(0.01); if (!eye && g.eye[0] > 0.25) eye = t; if (!head && g.head[0] > 0.215) head = t; if (!trunk && g.trunk > 0.086) trunk = t; }
    expect(eye).toBeLessThan(head); expect(head).toBeLessThan(trunk);
    const b = new Gaze(chance(9)), at: number[] = []; let shut = false; for (let t = 0; t < 120; t += 0.01) { b.step(0.01); if (b.blink > 0 && !shut) at.push(t); shut = b.blink > 0; }
    expect(at.length).toBeGreaterThan(24); for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeLessThan(5.3);
  });

  it('have bodies fine enough near by and light ones far away', () => {
    const n = ([0, 1, 2] as const).map((f) => [...build(f, 0).parts.values()].reduce((k, p) => k + p.idx.length / 3, 0)).sort((a, b) => a - b);
    expect(n[0]).toBeGreaterThan(200); expect(n[0]).toBeLessThan(800); expect(n[1]).toBeLessThan(3000); expect(n[2]).toBeGreaterThan(20000);
    // a woman leads as well; building her leaves nothing behind for those built after her
    const before = build(0, 0), her = build(0, 1, true), after = build(0, 0); expect(after.parts.get('skin')!.pos).toEqual(before.parts.get('skin')!.pos); expect(her.parts.get('skin')!.pos.every(Number.isFinite)).toBe(true); expect(her.parts.get('hair')!.pos.every(Number.isFinite)).toBe(true); expect(her.parts.get('skin')!.pos).not.toEqual(before.parts.get('skin')!.pos);
  });
});

it('soldiers differ in height by no more than five in a hundred', () => { const all = Array.from({ length: 50 }, (_, i) => sizeOf({ own: i / 50 })); expect(Math.min(...all)).toBeGreaterThanOrEqual(0.95); expect(Math.max(...all)).toBeLessThanOrEqual(1.05); expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(0.06); });
