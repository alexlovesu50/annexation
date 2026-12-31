import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { jointed, JOINTS, pieces, shares, supple } from '../src/client/globe/limbs';
import { elevation, GIVE, Rig, room, springs } from '../src/client/globe/rig';
import { setDown } from '../src/client/lie';
import { aimOf, loft } from '../src/client/laying';

/** A tank of plain boxes where the sculpt has its parts: hull, turret, gun, and a road wheel and a track on each side. */
function boxes() {
  const L = 1, H = 0.34, W = 0.46, at: number[] = [], index: number[] = [];
  const box = (u0: number, u1: number, h0: number, h1: number, s0: number, s1: number) => {
    const g = new THREE.BoxGeometry((u1 - u0) * L, (h1 - h0) * H, ((s1 - s0) * W) / 2, 8).translate(((u0 + u1) / 2 - 0.5) * L, ((h0 + h1) / 2) * H, ((s0 + s1) * W) / 4), n = at.length / 3;
    at.push(...g.attributes.position.array); index.push(...Array.from(g.index!.array, (i) => i + n));
  };
  box(0, 0.78, 0.2, 0.52, -1, 1); box(0.22, 0.62, 0.55, 0.77, -0.6, 0.7); box(0.6, 1, 0.58, 0.67, 0, 0.1); box(0.3, 0.3001, 0.77, 1, 0, 0.01);
  for (const s of [-1, 1]) { box(0.05, 0.74, 0, 0.36, Math.min(s * 0.55, s * 0.9), Math.max(s * 0.55, s * 0.9)); box(0.3, 0.38, 0.03, 0.2, Math.min(s * 0.5, s * 0.8), Math.max(s * 0.5, s * 0.8)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(at.length), 3)); g.setIndex(index);
  const w = new THREE.Group(); w.add(new THREE.Mesh(g, [new THREE.MeshBasicMaterial()])); return w;
}
const all = <T>(g: Generator<unknown, T>) => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
const tank = () => { const m = supple(all(jointed(boxes(), 'tank')) as THREE.Object3D); m.updateMatrixWorld(true); return m; };
const mesh = (m: THREE.Object3D, n: string) => m.getObjectByName(n + 'Mesh') as THREE.Mesh, UP = new THREE.Vector3(0, 1, 0);

describe('vehicles taken apart', () => {
  it('loses no triangle and moves nothing', () => {
    const whole = boxes(), m = tank(), n = (['hull', 'turret', 'gun'] as const).map((x) => mesh(m, x).geometry.index!.count);
    expect(n.reduce((a, b) => a + b)).toBe((whole.children[0] as THREE.Mesh).geometry.index!.count); expect(Math.min(...n)).toBeGreaterThan(0);
    const a = new THREE.Box3().setFromObject(whole), b = new THREE.Box3().setFromObject(m);
    expect(a.min.distanceTo(b.min)).toBeLessThan(1e-5); expect(a.max.distanceTo(b.max)).toBeLessThan(1e-5);
  });
  it('knows pieces by their touching corners', () => { expect(new Set(pieces([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 5, 5, 5, 6, 5, 5, 5, 6, 5], [0, 1, 2, 3, 4, 5, 6, 7, 8])).size).toBe(2); });
  it('shares the ground out between three places', () => { for (const x of [-1, 0, 0.3, 0.5, 0.9, 2]) expect(shares(x, [0, 0.5, 1]).reduce((a, b) => a + b)).toBeCloseTo(1); expect(shares(0.25, [0, 0.5, 1])).toEqual([0.5, 0.5, 0]); });
});

describe('turret and gun', () => {
  it('points where it is told, at no more than its speed', () => {
    const m = tank(), r = Rig.of(m)!, way = new THREE.Vector3(-0.3, 0, -1), out = new THREE.Vector3();
    r.aim(way, 0, UP, 0.1); expect(Math.abs(r.yaw)).toBeCloseTo(0.15);
    for (let i = 0; i < 40; i++) r.aim(way, 0.2, UP, 0.1);
    expect(r.facing(out).angleTo(way)).toBeLessThan(1e-3); expect(Math.asin(r.bore(out).y)).toBeCloseTo(0.2, 2);
    expect(Math.hypot(out.x, out.z) && Math.atan2(out.z, out.x)).toBeCloseTo(Math.atan2(way.z, way.x), 2);
  });
  it('keeps the gun level while the hull tips, whichever way it looks', () => {
    for (const [tip, turn] of [[0.2, 0], [-0.1, 0], [0.12, 1], [0.12, 2.4]]) {
      const m = tank(), g = new THREE.Group(); g.add(m); m.rotation.z = tip; g.updateMatrixWorld(true);
      const r = Rig.of(m)!, out = new THREE.Vector3(); r.face(new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn)), 0.08, UP);
      if (Math.cos(turn) * tip < 0.15) expect(Math.asin(r.bore(out).y)).toBeCloseTo(0.08, 2); else expect(r.pitch).toBeCloseTo(-0.12, 2);   // 0.2 up, 0.08 wanted
    }
    expect(elevation({ x: 0, y: 1, z: 0 }, 1, 0.3)).toBeCloseTo(0.3);
  });
  it('lifts the muzzle out of a bank', () => {
    const r = Rig.of(tank())!, out = new THREE.Vector3(), over = (p: THREE.Vector3) => p.y - (p.x > 0.4 ? 0.3 : 0);
    r.face(null, 0, UP, over); expect(over(r.muzzle(out))).toBeGreaterThan(0.03);
  });
  it('keeps the circle round a turned gun small', () => {
    for (const type of Object.keys(JOINTS)) for (let a = -3; a <= 3; a += 0.25) { const c = room(type, 1, a, 0.2); expect(c.r).toBeLessThan(0.63); expect(c.r).toBeGreaterThan(0.3); }
  });
});

describe('tracks on the ground', () => {
  const half = 0.5;
  /** How far the underside of the tracks is from the ground, over the length that touches it. */
  const gaps = (h: (x: number, z: number) => number, turn = 0) => {
    const m = tank(), lie = new THREE.Group(); lie.add(m); m.rotation.y = turn; const r = Rig.of(m)!; setDown(lie, 'tank', h, turn, half, r); lie.updateMatrixWorld(true);
    const s = mesh(m, 'hull'), v = new THREE.Vector3(), out: number[] = [];
    for (let i = 0; i < s.geometry.attributes.position.count; i++) { v.fromBufferAttribute(s.geometry.attributes.position, i); if (v.y > 0.001 || v.x < -0.36 || v.x > 0.14) continue; s.getVertexPosition(i, v).applyMatrix4(s.matrixWorld); out.push(v.y - h(v.x, v.z)); }
    return out;
  };
  it('lies flat on a slope, whichever way it stands', () => { for (const t of [0, 1, 2.5]) for (const g of gaps((x, z) => 0.3 * x - 0.15 * z + 0.02, t)) expect(Math.abs(g)).toBeLessThan(0.012); });
  it('follows a hump and a hollow', () => { for (const k of [-0.25, 0.25]) for (const g of gaps((x) => k * (x + 0.1) ** 2)) expect(Math.abs(g)).toBeLessThan(0.012); });
  it('rises where the ground is too rough to give way', () => {
    const { lift, give } = springs([0.1, 0, 0, 0, 0, 0]); expect(lift).toBeCloseTo(0.1 - GIVE.up); expect(give[0]).toBeCloseTo(GIVE.up); expect(give[1]).toBeCloseTo(-GIVE.down); expect(springs([0, 0, 0, 0, 0, 0], 0.02).lift).toBeCloseTo(0.02);
  });
});

describe('whom to aim at', () => {
  const unit = (id: string, side: 'A' | 'D', type: string, x: number, y: number, order: unknown = { k: 'hold' }) => ({ id, side, type, x, y, order, state: 'ok', str: 3, facing: 0 });
  const W = (o: object = {}) => ({ round: 3, units: [unit('t', 'A', 'tank', 0, 0), unit('g', 'A', 'artillery', 0, 100), unit('near', 'D', 'tank', 500, 0), unit('far', 'D', 'tank', 0, 900)], pending: [], intel: { A: {}, D: {} }, ...o }) as never;
  const o = (x: object = {}) => ({ t: 0, playing: false, my: 'A', at: (u: { x: number; y: number }) => [u.x, u.y], shown: () => true, fires: [], ahead: 3, ...x }) as never, u = (w: never, i: number) => (w as { units: never[] }).units[i];
  it('the nearest enemy in sight, and it does not waver', () => {
    const w = W(); expect(aimOf(w, u(w, 0), o())?.id).toBe('near'); expect(aimOf(w, u(w, 0), o({ shown: (e: { id: string }) => e.id === 'far' }))?.id).toBe('far');
    expect(aimOf(w, u(w, 1), o())?.arc).toBe(true); expect(aimOf(w, u(w, 0), o({ shown: () => false }))).toBeNull();
  });
  it('before a shot, its target', () => { const w = W(), fires = [{ s: 10, k: 'fire', a: 't', b: 'far' }]; expect(aimOf(w, u(w, 0), o({ playing: true, t: 8, fires }))?.id).toBe('far'); expect(aimOf(w, u(w, 0), o({ playing: true, t: 2, fires }))?.id).toBe('near'); });
  it('orders and shells of its own side only', () => {
    const w = W({ pending: [{ src: 'g', side: 'A', at: [7, 7] }, { src: 'near', side: 'D', at: [9, 9] }] }); expect(aimOf(w, u(w, 1), o())?.at).toEqual([7, 7]); expect(aimOf(w, u(w, 2), o())?.at).toEqual([0, 0]);
    expect(aimOf(w, u(w, 0), o({ draft: { t: { k: 'target', id: 'far' } } }))?.id).toBe('far');
  });
  it('where one was last seen', () => { const w = W({ intel: { A: { far: [0, 900, 2], near: [500, 0, -4] }, D: {} } }); expect(aimOf(w, u(w, 0), o({ shown: () => false }))?.at).toEqual([0, 900]); });
  it('farther means higher', () => { expect(loft(8000)).toBeGreaterThan(loft(2000)); });
});
