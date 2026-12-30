// The men of an infantry squad: their states, their bodies, and the charge that both the rules and the picture know.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Bodies } from '../src/client/soldiers/bodies';
import { Garrison } from '../src/client/soldiers/garrison';
import { FORMATION, KNEEL, LIE_BELOW, LOW, PRONE, REACT, STAND, Squad, type Drive, type Man } from '../src/client/soldiers/fsm';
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

describe('the infantry on the globe', () => {
  const TALL = 0.0157, up = new THREE.Vector3(0.3, 0.5, 0.8).normalize(), hill = (p: THREE.Vector3) => 0.004 + 0.003 * Math.sin(p.x * 60) * Math.cos(p.y * 50);
  const east = new THREE.Vector3(0, 1, 0).cross(up).normalize();
  /** Sets a frame on the ground, facing along `way`. */
  const put = (o: THREE.Object3D, at: THREE.Vector3, way: THREE.Vector3) => { const u = at.clone().normalize(), x = way.clone().addScaledVector(u, -way.dot(u)).normalize(); o.position.copy(u).multiplyScalar(1.0003 + hill(u)); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, u, x.clone().cross(u))); return o; };
  const eye = (d: number, over = up) => { const c = new THREE.PerspectiveCamera(45, 1.6, 0.01, 20); c.position.copy(over).multiplyScalar(d); c.lookAt(0, 0, 0); c.updateMatrixWorld(); return c; };
  const make = () => {
    let next = 0, posed = 0; const out = new Float32Array(BONES * 12), men: { at: THREE.Matrix4; seat: number }[] = [];
    const bodies = { ready: true, seat: () => next++, leave() {}, pose(m: Man, _seat: number, ahead: number, right: number) { bones(m, out, 0, ahead, right); posed++; }, begin() { men.length = 0; posed = 0; }, put: (_: string, _f: number, at: THREE.Matrix4, seat: number) => men.push({ at: at.clone(), seat }), end() {}, fineness: () => 0, muzzle: () => [0, 1, 0], spark() {}, dispose() {} } as unknown as Bodies;
    return { g: new Garrison(hill, bodies), men, posed: () => posed };
  };
  const feet = (m: { at: THREE.Matrix4 }) => new THREE.Vector3().setFromMatrixPosition(m.at);

  it('stands on the ground, upright and within its own room, at rest and in battle', () => {
    for (const duty of ['rest', 'fight'] as const) {
      const { g, men } = make(), o = put(new THREE.Object3D(), up, east), cam = eye(1.15); g.post('1|a', o, '#f00', [0], TALL, duty);
      for (let i = 0; i < 240; i++) g.update(1 / 60, cam, 1000);
      expect(men.length).toBe(4);
      for (const m of men) {
        const p = feet(m), u = p.clone().normalize(); expect(Math.abs(p.length() - 1.0003 - hill(u))).toBeLessThan(TALL * 0.02);
        expect(new THREE.Vector3().setFromMatrixColumn(m.at, 1).normalize().dot(u)).toBeGreaterThan(0.998); expect(p.distanceTo(o.position)).toBeLessThan(TALL * 0.62);
      }
    }
  });

  it('runs with its frame, arrives with the same men and closes up', () => {
    const { g, men } = make(), o = new THREE.Object3D(), to = up.clone().addScaledVector(east, 0.12).normalize(), cam = eye(1.3, up.clone().add(to).normalize()); put(o, up, east); g.post('>1', o, '#f00', [0], TALL, 'run');
    let last: THREE.Vector3[] = [], most = 0;
    const step = () => { g.update(1 / 60, cam, 1000); const now = men.map(feet); now.forEach((p, i) => { if (last[i]) most = Math.max(most, p.distanceTo(last[i])); expect(p.distanceTo(o.position)).toBeLessThan(TALL * 2.6); }); last = now; };
    for (let i = 0; i <= 120; i++) { const p = up.clone().lerp(to, i / 120); put(o, p, to.clone().sub(up)); step(); }
    const seats = men.map((m) => m.seat); g.arrive('>1', '2|a'); const p = put(new THREE.Object3D(), to, to.clone().sub(up)); g.resettle(); g.post('2|a', p, '#f00', [0], TALL, 'rest'); g.settled(); o.position.copy(p.position);
    for (let i = 0; i < 240; i++) step();
    expect(men.map((m) => m.seat)).toEqual(seats); expect(g.size).toBe(1); expect(most).toBeLessThan(TALL * 0.2);   // nobody jumps
    for (const m of men) expect(feet(m).distanceTo(p.position)).toBeLessThan(TALL * 0.7);
  });

  it('costs nothing behind the horizon and little from afar', () => {
    const { g, men, posed } = make(); g.post('1|a', put(new THREE.Object3D(), up, east), '#f00', [0], TALL, 'rest');
    g.update(1 / 60, eye(1.5, up.clone().negate()), 1000); expect(men.length + posed()).toBe(0);
    g.update(1 / 60, eye(4), 300); expect(men.length).toBe(4); expect(posed()).toBe(4); g.update(1 / 60, eye(4), 300); expect(men.length).toBe(4); expect(posed()).toBe(0);
    g.resettle(); g.settled(); expect(g.size).toBe(0);
  });
});
