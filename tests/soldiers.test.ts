// The men of an infantry squad: their states, their bodies, and the charge that both the rules and the picture know.
import { describe, expect, it } from 'vitest';
import { FORMATION, KNEEL, LIE_BELOW, LOW, PRONE, REACT, STAND, Squad, type Drive } from '../src/client/soldiers/fsm';
import { B, BIND, BONES, bones, muzzle } from '../src/client/soldiers/poses';
import { driveOf, menOf } from '../src/client/soldiers/field';
import { fieldOf, CHARGE, createWego, runRound, setOrders, stat, STEP_S } from '../src/shared/wego/sim';
import { openView, paceOf, wegoView } from '../src/shared/wego/view';
import { planOrders } from '../src/shared/wego/ai';

const still: Drive = { x: 0, z: 0, heading: 0, move: 'hold', cover: 0, pinned: false, men: 4 };
const squad = (d: Partial<Drive> = {}, seed = 5) => { const s = new Squad(1, seed); s.settle({ ...still, ...d }); return s; };
/** Lets time pass; `v`: how fast the squad goes ahead. */
const pass = (s: Squad, sec: number, d: Partial<Drive> = {}, v = 0, x0 = 0, each?: () => void) => { let x = x0; for (let t = 0; t < sec; t += 1 / 60) { x += v / 60; s.update(1 / 60, { ...still, ...d, x }); each?.(); } return x; };

describe('the state machine of a soldier', () => {
  it('takes the stance that the state and the height of the cover ask for', () => {
    for (const [d, tactic, stance] of [[{}, 'alert', KNEEL], [{ cover: LIE_BELOW - 0.05 }, 'cover', PRONE], [{ cover: LIE_BELOW + 0.1 }, 'cover', LOW], [{ pinned: true }, 'suppressed', PRONE], [{ pinned: true, cover: 0.5 }, 'suppressed', LOW]] as [Partial<Drive>, string, number][]) {
      const s = squad(); pass(s, 3, d); for (const m of s.men) { expect(m.tactic).toBe(tactic); expect(m.stance).toBe(stance); }
    }
    const s = squad(); pass(s, 2, { move: 'march' }, 0.8); for (const m of s.men) { expect(m.tactic).toBe('march'); expect(m.stance).toBe(STAND); }
    const c = squad(); pass(c, 2, { move: 'charge' }, 1.2); for (const m of c.men) { expect(m.tactic).toBe('charge'); expect(m.run).toBe(1); }
  });

  it('lets every man react after 0.05 to 0.25 seconds of his own', () => {
    const at: number[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const s = squad({}, seed), t0 = s.now, seen = new Set<number>();
      for (let t = 0; t < 0.4; t += 1 / 240) { s.update(1 / 240, { ...still, pinned: true }); for (const m of s.men) if (m.order.pinned && !seen.has(m.i)) { seen.add(m.i); at.push(s.now - t0); } }
      expect(seen.size).toBe(4);
    }
    expect(Math.min(...at)).toBeGreaterThanOrEqual(REACT[0] - 1e-6); expect(Math.max(...at)).toBeLessThanOrEqual(REACT[1] + 0.015);
    expect(new Set(at.map((t) => t.toFixed(3))).size).toBeGreaterThan(20);   // not like robots
  });

  it('passes from stance to stance without a jump', () => {
    const s = squad({ move: 'march' }); let x = pass(s, 1, { move: 'march' }, 0.8); const last = s.men.map((m) => m.stance), out = new Float32Array(BONES * 12); let head = NaN, most = 0;
    const look = () => { s.men.forEach((m, i) => { expect(Math.abs(m.stance - last[i])).toBeLessThan(0.12); last[i] = m.stance; }); bones(s.men[0], out, 0); const y = out[B.head * 12 + 7] + out[B.head * 12 + 5] * BIND.neck[1]; if (!Number.isNaN(head)) most = Math.max(most, Math.abs(y - head)); head = y; };
    pass(s, 3, { cover: 0.3, x }, 0, x, look); expect(s.men[0].stance).toBe(PRONE); expect(most).toBeLessThan(0.05);
    x = pass(s, 2, { move: 'march' }, 0.8, x, look); expect(s.men[0].stance).toBe(STAND); expect(most).toBeLessThan(0.05);
  });

  it('keeps the formation, and steps faster the faster it goes', () => {
    const steps = (v: number) => { const s = squad({ move: 'march' }); const x = pass(s, 4, { move: 'march' }, v), m = s.men[0]; let n = 0, was = m.phase; pass(s, 3, { move: 'march' }, v, x, () => { if (m.phase < was - 0.5) n++; was = m.phase; });
      s.men.forEach((q, i) => { const [a, r] = FORMATION.march[i]; expect(Math.abs(q.x - (x + 3 * v) - a)).toBeLessThan(0.3); expect(Math.abs(q.z - r)).toBeLessThan(0.15); }); return n; };
    const slow = steps(0.5), quick = steps(1.1); expect(slow).toBeGreaterThan(1); expect(quick).toBeGreaterThan(slow);
  });

  it('fires in the stance it is in, with a flash and a kick for every round', () => {
    for (const [d, stance] of [[{}, KNEEL], [{ cover: 0.3 }, PRONE], [{ cover: 0.5 }, LOW]] as [Partial<Drive>, number][]) {
      const s = squad(d); let shots = 0, kick = 0; s.onShot = (m) => { shots++; expect(m.stance).toBe(stance); }; s.fire(0.2);
      pass(s, 1.5, d, 0, 0, () => { kick = Math.max(kick, ...s.men.map((m) => m.kick)); }); expect(shots).toBeGreaterThanOrEqual(12); expect(kick).toBeGreaterThan(0.7); for (const m of s.men) { expect(m.tactic).toBe('combat'); expect(m.heading).toBeCloseTo(0.2, 1); }
    }
    const s = squad({ pinned: true }); let shots = 0; s.onShot = () => shots++; s.fire(0); pass(s, 1, { pinned: true }); expect(shots).toBe(0);
  });

  it('ducks when a shell bursts, and gets up again', () => {
    const s = squad(); s.shock(1); pass(s, 0.8); for (const m of s.men) { expect(m.tactic).toBe('suppressed'); expect(m.pin).toBeGreaterThan(0.5); }
    pass(s, 6); for (const m of s.men) { expect(m.tactic).toBe('alert'); expect(m.pin).toBe(0); expect(m.stance).toBe(KNEEL); }
  });

  it('shows no more men on their feet than the unit has strength', () => {
    expect([3, 2, 1, 0].map(menOf)).toEqual([4, 3, 2, 0]);
    const s = squad(); pass(s, 2, { men: 2 }); expect(s.men.map((m) => m.tactic)).toEqual(['alert', 'alert', 'down', 'down']); expect(s.men[3].fall).toBe(1);
  });
});

describe('the body', () => {
  const pos = (o: Float32Array, b: number, p: readonly number[]) => [0, 1, 2].map((i) => o[b * 12 + i * 4] * p[0] + o[b * 12 + i * 4 + 1] * p[1] + o[b * 12 + i * 4 + 2] * p[2] + o[b * 12 + i * 4 + 3]);
  it('has both hands on the rifle and no foot in the ground in any state', () => {
    for (const [d, v] of [[{}, 0], [{ cover: 0.3 }, 0], [{ cover: 0.5 }, 0], [{ pinned: true }, 0], [{ pinned: true, cover: 0.5 }, 0], [{ move: 'march' }, 0.8], [{ move: 'charge' }, 1.3], [{ move: 'creep' }, 0.5], [{ men: 0 }, 0]] as [Partial<Drive>, number][]) {
      const s = squad(d), out = new Float32Array(BONES * 12), l = BIND.upper + BIND.fore; let x = pass(s, 2, d, v);
      for (let k = 0; k < 12; k++) {
        x = pass(s, 0.08, d, v, x);
        for (const m of s.men) {
          bones(m, out, 0); expect(out.every(Number.isFinite)).toBe(true);
          const grip = pos(out, B.rifle, [0, 0, 0]), hold = pos(out, B.rifle, [BIND.hold, 0, 0]);
          if (d.men !== 0) for (const [b, side, at] of [[B.foreR, 1, grip], [B.foreL, -1, hold]] as const) { const hand = pos(out, b, [0, BIND.shoulder[1] + BIND.armDir[1] * l, side * (BIND.shoulder[2] + BIND.armDir[2] * l)]); expect(Math.hypot(...hand.map((q, i) => q - at[i])), JSON.stringify([d, m.i, side])).toBeLessThan(0.06); }
          for (const [b, side] of [[B.footL, -1], [B.footR, 1]] as const) expect(pos(out, b, [0, BIND.ankle, side * BIND.hip[2]])[1]).toBeGreaterThan(0.03);
          expect(muzzle(out, 0, [0, 0, 0])[1]).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe('the charge', () => {
  const battle = (seed: number) => createWego({ tile: 120, seed, attacker: 'p1', defender: 'p2', units: [...[1, 2, 3, 4, 5].map((i) => ({ id: 'u' + i, owner: 'p1', type: 'infantry' as const })), ...[6, 7, 8].map((i) => ({ id: 'u' + i, owner: 'p2', type: 'infantry' as const }))] });
  it('is half as fast again as the march, only close to an enemy, and is seen by both sides', () => {
    let charges = 0, fastest = 0, march = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const b = battle(seed);
      while (!b.result && b.round <= 8) {
        setOrders(b, 'A', planOrders(b, 'A', 'dictator')); setOrders(b, 'D', planOrders(b, 'D')); const from = Object.fromEntries(b.units.map((u) => [u.id, [u.x, u.y]])); runRound(b);
        for (const v of [openView(b), wegoView(b, 'D')]) for (const u of v.units) { if (u.side !== 'A') continue;
          for (let t = 0; t < (v.track[u.id]?.length ?? 0) / 3; t++) if (paceOf(v, u, t) === 'charge') { charges++; expect(driveOf(v, fieldOf(b), u, t, true, { x: 0, z: 0, facing: 90 }).move).toMatch(/charge|run/); } }
        for (const u of b.units) { let p = from[u.id]; const q = b.track[u.id]; if (!q) continue; for (let t = 0; t < q.length / 3; t++) { const n = [q[t * 3], q[t * 3 + 1]], d = Math.hypot(n[0] - p[0], n[1] - p[1]), pace = paceOf(b, u, t); if (pace === 'charge') fastest = Math.max(fastest, d); if (pace === 'normal') march = Math.max(march, d); p = n; } }
      }
    }
    expect(charges).toBeGreaterThan(10); expect(fastest / march).toBeGreaterThan(1.35); expect(fastest / march).toBeLessThan(1.65);
    expect(CHARGE.from).toBeLessThanOrEqual(stat({ type: 'infantry' }).weapon!.range); expect(STEP_S).toBeGreaterThan(0);
  }, 60_000);

  it('does not tell how a unit moved once it was out of sight', () => {
    for (let seed = 1; seed <= 6; seed++) { const b = battle(seed); setOrders(b, 'A', planOrders(b, 'A', 'dictator')); setOrders(b, 'D', planOrders(b, 'D')); runRound(b); const v = wegoView(b, 'D'); for (const e of v.events) if (e.k === 'pace' && b.units.find((u) => u.id === e.a)!.side === 'A' && !b.visible.D.includes(e.a!)) expect(e.s).toBeLessThanOrEqual(b.seen!.D[e.a!]); }
  });
});
