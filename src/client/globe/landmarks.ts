// The landmarks a nation can build (great works of architecture), one model each: made for this game out of simple
// solids, painted and merged like everything on the map (look.ts), one mesh in paint and one in the owner's colour.
// About 1 unit across, standing on a round plot on y=0, front towards +Z. The opera house is a sculpted model
// (public/assets/structures/opera).
import * as THREE from 'three';
import type { LandmarkId } from '../../shared/landmarks';
import { masonry, SPECIAL, type Special } from './finish';
import { cityMats, type Lively } from './cities/kit';
import { C, occlusion, piece, plot } from './look';
import { onFace, type Skin } from './skins';

const FINISH = {
  stone: C.stone, pale: 0xf3efe4, sand: C.sand, dark: C.dark, iron: 0x9a7452, steel: C.steel, glass: 0x8cc0de, gold: C.gold, copper: C.copper,
  red: C.red, roof: C.roof, grass: C.grass, water: C.water, brick: C.brick, clock: 0xffe2ae, own: 0xffffff,
  /** a window with rooms behind it, and a lamp */
  win: 0x7e97a6, lamp: 0xffcf8e,
} as const;
type Fin = keyof typeof FINISH;
/** The surface of each finish and how many squares of it go to one unit. */
const MADE: Record<Fin, [Skin, number]> = {
  stone: ['ashlar', 9], pale: ['ashlar', 7], sand: ['ashlar', 10], dark: ['paint', 4], iron: ['plate', 7], steel: ['plate', 5], glass: ['paint', 0], gold: ['paint', 5], copper: ['ribbed', 6],
  red: ['paint', 4], roof: ['tile', 10], grass: ['grass', 5], water: ['paint', 0], brick: ['brick', 9], clock: ['paint', 0], own: ['paint', 4], win: ['paint', 0], lamp: ['paint', 0],
};
/** Which of them are drawn as something special, and how large one pane is. */
const DRAWN: Partial<Record<Fin, Special>> = { glass: 'glass', win: 'glass', clock: 'lamp', lamp: 'lamp', gold: 'metal', steel: 'metal' }, PANE = 0.042;
let both: THREE.MeshStandardMaterial | null = null;
/** The paint of the cities, seen from both sides (shells and thin roofs). */
const paint = () => { if (!both) { both = masonry(cityMats('#fff')[0].clone()); both.side = THREE.DoubleSide; } return both; };
const owned = new Map<string, THREE.MeshStandardMaterial>();
const ownPaint = (c: string) => { let m = owned.get(c); if (!m) { m = masonry(cityMats(c)[1].clone(), true); m.side = THREE.DoubleSide; owned.set(c, m); } return m; };

type V3 = [number, number, number];
/** Collects solids by material. */
export class Kit {
  private by = new Map<Fin, THREE.BufferGeometry[]>();
  add(f: Fin, g: THREE.BufferGeometry, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
    flat.deleteAttribute('uv');
    if (DRAWN[f] === 'glass' && !flat.attributes.pane) {   // panes counted off along the face
      const p = flat.attributes.position, uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
      for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); n.copy(b).sub(a).cross(c.clone().sub(a)).normalize(); [a, b, c].forEach((v, j) => { const [s, t] = onFace([v.x, v.y, v.z], n.toArray(), 'paint', 1 / PANE); uv[(i + j) * 2] = s + 20; uv[(i + j) * 2 + 1] = t + 20; }); }
      flat.setAttribute('pane', new THREE.BufferAttribute(uv, 2));
    }
    const l = this.by.get(f); if (l) l.push(flat); else this.by.set(f, [flat]);
    return this;
  }
  /** A block standing on `y`. */
  box(f: Fin, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d), many = (l: number) => Math.max(1, Math.round(l / PANE)), at = this.panes++ * 7;
    return this.add(f, DRAWN[f] === 'glass' ? this.paned(g, (i) => { const side = Math.floor(i / 6); return side < 2 ? [many(d), many(h), at] : side < 4 ? [many(w), many(d), at] : [many(w), many(h), at]; }) : g, [x, y + h / 2, z], [0, ry, 0]);
  }
  private panes = 0;
  /** Whole panes on every side of a shape that has its own measure (`uv`). */
  private paned(g: THREE.BufferGeometry, count: (corner: number) => [number, number, number]) {
    const o = g.toNonIndexed(), uv = o.attributes.uv, out = new Float32Array(uv.count * 2);
    for (let i = 0; i < uv.count; i++) { const [a, b, from] = count(i); out[i * 2] = 1 + (from % 17) + uv.getX(i) * Math.min(a, 40); out[i * 2 + 1] = 1 + (from % 23) + uv.getY(i) * b; }
    o.setAttribute('pane', new THREE.BufferAttribute(out, 2)); return o;
  }
  cyl(f: Fin, r1: number, r2: number, h: number, x = 0, y = 0, z = 0, n = 20) { const g = new THREE.CylinderGeometry(r2, r1, h, n); return this.add(f, DRAWN[f] === 'glass' ? this.paned(g, () => [Math.round((r1 * 6.28) / PANE), Math.max(1, Math.round(h / PANE)), 3]) : g, [x, y + h / 2, z]); }
  cone(f: Fin, r: number, h: number, x = 0, y = 0, z = 0, n = 16, ry = 0) { return this.add(f, new THREE.ConeGeometry(r, h, n), [x, y + h / 2, z], [0, ry, 0]); }
  dome(f: Fin, r: number, x = 0, y = 0, z = 0, tall = 1) { return this.add(f, new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), [x, y, z], [0, 0, 0], [1, tall, 1]); }
  ball(f: Fin, r: number, x: number, y: number, z: number, s: V3 = [1, 1, 1]) { return this.add(f, new THREE.SphereGeometry(r, 16, 12), [x, y, z], [0, 0, 0], s); }
  /** A bar from one point to another. */
  bar(f: Fin, a: V3, b: V3, t: number, n = 4) {
    const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), g = new THREE.CylinderGeometry(t / 2, t / 2, d.length(), n).toNonIndexed();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.add(f, g, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
  }
  /** Outline in the x–y plane, `d` deep along z, starting at z. */
  slab(f: Fin, pts: [number, number][], d: number, z = 0, holes: [number, number][][] = []) {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
    return this.add(f, new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), [0, 0, z]);
  }
  lathe(f: Fin, pts: [number, number][], n = 28, y = 0) { return this.add(f, new THREE.LatheGeometry(pts.map(([x, h]) => new THREE.Vector2(x, h)), n), [0, y, 0]); }
  ring(f: Fin, r: number, t: number, at: V3, rot: V3 = [0, 0, 0], n = 40) { return this.add(f, new THREE.TorusGeometry(r, t, 6, n), at, rot); }
  /** Everything in one mesh, corners shaded; a second one for the owner's colour. */
  shapes() {
    const P: number[] = [], N: number[] = [], col: number[] = [], own: boolean[] = [], skin: number[] = [], uv: number[] = [], c = new THREE.Color(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (const [f, l] of this.by) for (const g of l) {
      const p = g.attributes.position.array, n = g.attributes.normal.array; c.set(FINISH[f]);
      for (let t = 0; t < p.length; t += 9) {
        e1.set(p[t + 3] - p[t], p[t + 4] - p[t + 1], p[t + 5] - p[t + 2]); e2.set(p[t + 6] - p[t], p[t + 7] - p[t + 1], p[t + 8] - p[t + 2]); const face = e1.cross(e2).normalize().toArray();
        for (let q = 0; q < 9; q += 3) skin.push(...onFace([p[t + q], p[t + q + 1], p[t + q + 2]], face, ...MADE[f]));
      }
      const on = DRAWN[f], pane = g.attributes.pane;
      for (let i = 0; i < p.length / 3; i++) { if (on === 'glass') uv.push(64 * SPECIAL.glass + pane.getX(i), pane.getY(i)); else if (on) uv.push(64 * SPECIAL[on] + 1.5, 1.5); else uv.push(0.004, 0.002); }
      for (let i = 0; i < p.length; i += 3) { P.push(p[i], p[i + 1], p[i + 2]); N.push(n[i], n[i + 1], n[i + 2]); col.push(c.r, c.g, c.b); own.push(f === 'own'); }
    }
    const light = occlusion(new Float32Array(P), new Float32Array(N), own.map((_, i) => i));
    const part = (mine: boolean) => {
      const g = new THREE.BufferGeometry(), pick = own.flatMap((o, i) => (o === mine ? [i] : []));
      const arr = (src: number[], k = (_: number) => 1) => new THREE.Float32BufferAttribute(pick.flatMap((i) => [src[i * 3] * k(i), src[i * 3 + 1] * k(i), src[i * 3 + 2] * k(i)]), 3);
      g.setAttribute('position', arr(P)); g.setAttribute('normal', arr(N)); g.setAttribute('color', arr(col, (i) => 0.45 + 0.58 * light[i]));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(pick.flatMap((i) => [uv[i * 2], uv[i * 2 + 1]]), 2));
      g.setAttribute('skin', new THREE.Float32BufferAttribute(pick.flatMap((i) => skin.slice(i * 4, i * 4 + 4)), 4));
      g.computeBoundingSphere(); return g;
    };
    let r = 0; for (let i = 0; i < P.length; i += 3) if (P[i + 1] < 0.1) r = Math.max(r, Math.hypot(P[i], P[i + 2]));
    return { body: part(false), own: part(true), r };
  }
}
export const around = (n: number, f: (a: number, i: number) => void, from = 0) => { for (let i = 0; i < n; i++) f(from + (i * Math.PI * 2) / n, i); };
/** An arch-shaped opening: straight sides up to `h`, then a half circle. */
export const archway = (cx: number, w: number, h: number): [number, number][] => {
  const r = w / 2, p: [number, number][] = [[cx - r, 0], [cx - r, h]];
  for (let i = 1; i < 12; i++) { const a = Math.PI - (i * Math.PI) / 12; p.push([cx + Math.cos(a) * r, h + Math.sin(a) * r]); }
  p.push([cx + r, h], [cx + r, 0]);
  return p;
};

/** Lattice iron tower on four curved legs. */
function ironTower(k: Kit) {
  k.box('stone', 0.92, 0.03, 0.92);
  const w = (h: number) => 0.4 * (1 - h / 1.75) ** 2.6 + 0.012;   // half-width at height h
  const H = [0.03, 0.14, 0.26, 0.38, 0.5, 0.64, 0.8, 0.98, 1.18, 1.4];
  const C: [number, number][] = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (let i = 0; i < H.length - 1; i++) {
    const a = H[i], b = H[i + 1], wa = w(a), wb = w(b), t = 0.05 - i * 0.0035;
    for (const [x, z] of C) k.bar('iron', [x * wa, a, z * wa], [x * wb, b, z * wb], t);
    if (i < 1) continue;
    C.forEach(([x, z], j) => {
      const [x2, z2] = C[(j + 1) % 4];
      k.bar('iron', [x * wa, a, z * wa], [x2 * wb, b, z2 * wb], 0.016);
      k.bar('iron', [x2 * wa, a, z2 * wa], [x * wb, b, z * wb], 0.016);
    });
  }
  for (const [x, z] of C) k.box('stone', 0.15, 0.07, 0.15, x * 0.38, 0.02, z * 0.38);
  // arches between the feet, and the two platforms
  for (const s of [0, 1, 2, 3]) {
    const pts: V3[] = []; for (let i = 0; i <= 10; i++) { const a = (i * Math.PI) / 10; const u = Math.cos(a) * 0.3, y = 0.05 + Math.sin(a) * 0.24; pts.push(s % 2 ? [(s === 1 ? 1 : -1) * 0.31, y, u] : [u, y, (s ? 1 : -1) * 0.31]); }
    for (let i = 0; i < 10; i++) k.bar('iron', pts[i], pts[i + 1], 0.028);
  }
  k.box('iron', w(0.38) * 2.5, 0.05, w(0.38) * 2.5, 0, 0.36); k.box('gold', w(0.38) * 2.55, 0.012, w(0.38) * 2.55, 0, 0.41);
  k.box('iron', w(0.64) * 2.8, 0.045, w(0.64) * 2.8, 0, 0.62);
  k.box('iron', 0.09, 0.05, 0.09, 0, 1.38); k.dome('iron', 0.035, 0, 1.43); k.cyl('steel', 0.008, 0.004, 0.2, 0, 1.45, 0, 6);
  k.box('own', 0.11, 0.05, 0.006, 0.055, 1.58, 0);
}
/** Triumphal arch with a great passage and two small ones. */
function arch(k: Kit) {
  k.box('stone', 1, 0.03, 0.62);
  k.slab('stone', [[-0.44, 0], [-0.44, 0.62], [0.44, 0.62], [0.44, 0]], 0.36, -0.18, [archway(0, 0.27, 0.27), archway(-0.29, 0.12, 0.16), archway(0.29, 0.12, 0.16)]);
  for (const s of [-1, 1]) {
    for (const x of [-0.4, -0.19, 0.19, 0.4]) { k.cyl('pale', 0.022, 0.02, 0.5, x, 0.08, s * 0.205, 12); k.box('pale', 0.06, 0.05, 0.06, x, 0.03, s * 0.205); k.box('pale', 0.055, 0.025, 0.055, x, 0.58, s * 0.205); }
    for (const x of [-0.29, 0.29]) k.ring('pale', 0.045, 0.008, [x, 0.36, s * 0.182]);
    k.box('gold', 0.34, 0.045, 0.01, 0, 0.71, s * 0.186);
  }
  k.box('pale', 0.96, 0.04, 0.47, 0, 0.605); k.box('stone', 0.84, 0.15, 0.36, 0, 0.645); k.box('pale', 0.9, 0.03, 0.42, 0, 0.795);
  // chariot on top
  k.box('copper', 0.14, 0.05, 0.09, 0, 0.825, -0.04);
  for (const x of [-0.075, -0.025, 0.025, 0.075]) { k.ball('copper', 0.024, x, 0.9, 0.06, [0.8, 0.9, 1.9]); k.bar('copper', [x, 0.9, 0.09], [x, 0.95, 0.12], 0.022); for (const z of [0.03, 0.09]) k.bar('copper', [x, 0.825, z], [x, 0.89, z], 0.01); }
  k.cyl('copper', 0.03, 0.015, 0.11, 0, 0.87, -0.04, 8); k.ball('copper', 0.016, 0, 1, -0.04);
  k.bar('gold', [0.04, 0.87, -0.04], [0.04, 1.1, -0.04], 0.008); k.box('own', 0.1, 0.06, 0.006, 0.09, 1.04, -0.04);
}
/** Domed basilica with a colonnaded front, four towers and a gilded lantern. */
function basilica(k: Kit) {
  k.box('stone', 0.92, 0.03, 1); k.box('pale', 0.62, 0.3, 0.62, 0, 0.03, -0.08); k.box('pale', 0.84, 0.24, 0.3, 0, 0.03, -0.1); k.box('roof', 0.64, 0.02, 0.64, 0, 0.33, -0.08);
  for (let i = 0; i < 4; i++) k.box('stone', 0.42 - i * 0.02, 0.016, 0.3 - i * 0.03, 0, 0.03 + i * 0.016, 0.33 - i * 0.012);
  for (let i = 0; i < 6; i++) k.cyl('pale', 0.018, 0.016, 0.2, -0.16 + i * 0.064, 0.09, 0.38, 12);
  k.box('pale', 0.4, 0.035, 0.2, 0, 0.29, 0.31); k.slab('pale', [[-0.21, 0], [0.21, 0], [0, 0.09]], 0.2, 0.21); k.add('roof', new THREE.BoxGeometry(0.02, 0.01, 0.01), [0, 0.42, 0.3]);
  k.cyl('pale', 0.225, 0.215, 0.16, 0, 0.35, -0.08, 32); around(16, (a) => k.cyl('stone', 0.012, 0.012, 0.13, Math.cos(a) * 0.232, 0.36, -0.08 + Math.sin(a) * 0.232, 8)); k.cyl('stone', 0.245, 0.245, 0.02, 0, 0.5, -0.08, 32);
  k.dome('copper', 0.22, 0, 0.52, -0.08, 1.15);
  around(12, (a) => { for (let i = 0; i < 6; i++) { const p = (i * Math.PI) / 12, q = ((i + 1) * Math.PI) / 12, f = (t: number): V3 => [Math.cos(a) * 0.223 * Math.cos(t), 0.52 + Math.sin(t) * 0.257, -0.08 + Math.sin(a) * 0.223 * Math.cos(t)]; k.bar('pale', f(p), f(q), 0.009); } });
  k.cyl('pale', 0.045, 0.04, 0.09, 0, 0.765, -0.08, 12); k.dome('gold', 0.045, 0, 0.855, -0.08, 1.3); k.cyl('gold', 0.005, 0.003, 0.08, 0, 0.91, -0.08, 6);
  for (const [x, z] of [[-0.36, 0.2], [0.36, 0.2], [-0.36, -0.36], [0.36, -0.36]]) { k.box('pale', 0.11, 0.42, 0.11, x, 0.03, z); k.box('stone', 0.13, 0.02, 0.13, x, 0.45, z); k.cyl('pale', 0.04, 0.04, 0.07, x, 0.47, z, 8); k.dome('copper', 0.044, x, 0.54, z, 1.3); k.cyl('gold', 0.004, 0.002, 0.05, x, 0.59, z, 6); }
  k.box('own', 0.09, 0.17, 0.006, -0.105, 0.1, 0.425); k.box('own', 0.09, 0.17, 0.006, 0.105, 0.1, 0.425);
}
/** Stepped great pyramid with a smooth gilded cap and two small ones. */
function pyramid(k: Kit) {
  const n = 17; for (let i = 0; i < n; i++) { const w = 0.72 * (1 - i / (n + 1)); k.box(i % 4 === 3 ? 'stone' : 'sand', w, 0.031, w, -0.06, 0.015 + i * 0.03, -0.06); }
  k.cone('gold', 0.055, 0.055, -0.06, 0.525, -0.06, 4, Math.PI / 4);
  for (const [x, z, s] of [[0.4, 0.2, 0.2], [0.4, -0.08, 0.17]]) for (let i = 0; i < 6; i++) k.box('sand', s * (1 - i / 7), s * 0.115, s * (1 - i / 7), x, 0.015 + i * s * 0.11, z);
  // the gate and a causeway with two seated lions
  k.box('stone', 0.12, 0.08, 0.05, -0.06, 0.015, 0.31); k.box('dark', 0.05, 0.055, 0.052, -0.06, 0.015, 0.312); k.box('stone', 0.1, 0.012, 0.2, -0.06, 0.012, 0.42);
  for (const x of [-0.16, 0.04]) { k.box('stone', 0.05, 0.03, 0.13, x, 0.015, 0.43); k.ball('stone', 0.024, x, 0.065, 0.42, [0.8, 0.9, 1.8]); k.ball('stone', 0.022, x, 0.095, 0.465); }
  k.bar('steel', [0.2, 0.01, 0.42], [0.2, 0.24, 0.42], 0.01); k.box('own', 0.12, 0.07, 0.006, 0.26, 0.165, 0.42);
}
/** Gothic clock tower with four lit faces. */
function clockTower(k: Kit) {
  k.box('stone', 0.62, 0.025, 0.62); k.box('stone', 0.46, 0.2, 0.3, 0.02, 0.025, -0.12); k.slab('roof', [[-0.24, 0], [0.24, 0], [0.2, 0.09], [-0.2, 0.09]], 0.3, -0.27);
  k.box('sand', 0.2, 0.86, 0.2, 0, 0.025, 0.06);
  for (const y of [0.24, 0.44, 0.64]) k.box('stone', 0.215, 0.016, 0.215, 0, y, 0.06);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const u = -0.066 + i * 0.044; for (const y of [0.27, 0.47]) { k.box('dark', 0.016, 0.14, 0.006, u, y, 0.06 + s * 0.101); k.box('dark', 0.006, 0.14, 0.016, s * 0.101, y, 0.06 + u); } }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box('stone', 0.03, 0.9, 0.03, x * 0.1, 0.025, 0.06 + z * 0.1);
  k.box('stone', 0.26, 0.22, 0.26, 0, 0.88, 0.06); k.box('gold', 0.275, 0.014, 0.275, 0, 1.1, 0.06); k.box('gold', 0.27, 0.012, 0.27, 0, 0.88, 0.06);
  for (const [dx, dz, ry] of [[0, 1, 0], [0, -1, 0], [1, 0, Math.PI / 2], [-1, 0, Math.PI / 2]]) {
    const c: V3 = [dx * 0.132, 0.99, 0.06 + dz * 0.132];
    k.add('clock', new THREE.CylinderGeometry(0.085, 0.085, 0.008, 28), c, [Math.PI / 2, 0, ry ? Math.PI / 2 : 0]); k.ring('gold', 0.087, 0.008, c, [0, ry, 0]);
    const e: V3 = [dx * 0.139, 0.99, 0.06 + dz * 0.139]; k.bar('dark', e, [e[0], 1.05, e[2]], 0.01); k.bar('dark', e, [e[0] + (dz ? 0.038 : 0), 0.965, e[2] + (dx ? 0.038 : 0)], 0.012);
  }
  k.box('dark', 0.22, 0.09, 0.22, 0, 1.112, 0.06); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { k.cone('gold', 0.022, 0.12, x * 0.115, 1.11, 0.06 + z * 0.115, 6); }
  k.cone('roof', 0.175, 0.3, 0, 1.2, 0.06, 4, Math.PI / 4); k.cyl('gold', 0.012, 0.004, 0.13, 0, 1.48, 0.06, 6); k.box('own', 0.1, 0.055, 0.006, 0.05, 1.55, 0.06);
}
/** Robed colossus holding up a torch, on a tall pedestal. */
function colossus(k: Kit) {
  around(8, (a) => k.box('stone', 0.36, 0.05, 0.16, Math.cos(a) * 0.23, 0, Math.sin(a) * 0.23, -a)); k.cyl('stone', 0.36, 0.34, 0.06, 0, 0, 0, 8);
  k.box('sand', 0.34, 0.07, 0.34, 0, 0.05); k.add('stone', new THREE.CylinderGeometry(0.17, 0.21, 0.36, 4), [0, 0.3, 0], [0, Math.PI / 4, 0]); k.box('sand', 0.29, 0.03, 0.29, 0, 0.48); k.box('gold', 0.14, 0.05, 0.008, 0, 0.27, 0.142);
  // robe, folds, torso, head
  k.lathe('copper', [[0.105, 0], [0.1, 0.1], [0.082, 0.24], [0.07, 0.34], [0.078, 0.42], [0.06, 0.49], [0.026, 0.52], [0, 0.525]], 20, 0.51);
  around(9, (a) => k.bar('copper', [Math.cos(a) * 0.106, 0.51, Math.sin(a) * 0.106], [Math.cos(a) * 0.066, 0.86, Math.sin(a) * 0.066], 0.022, 5));
  k.bar('copper', [-0.07, 0.97, 0.04], [0.075, 0.72, 0.075], 0.035, 6);
  k.cyl('copper', 0.02, 0.02, 0.05, 0, 1.02, 0, 8); k.ball('copper', 0.042, 0, 1.095, 0.005, [0.9, 1.15, 1]); k.cyl('copper', 0.047, 0.05, 0.018, 0, 1.11, 0, 12);
  around(7, (a) => k.bar('copper', [Math.cos(a) * 0.045, 1.125, Math.sin(a) * 0.02], [Math.cos(a) * 0.105, 1.125 + Math.sin(a) * 0.075, 0], 0.009), 0.13);
  // torch arm and tablet arm
  k.bar('copper', [0.062, 0.98, 0], [0.12, 1.12, 0.01], 0.04, 7); k.bar('copper', [0.12, 1.12, 0.01], [0.13, 1.27, 0.015], 0.032, 7); k.cyl('copper', 0.014, 0.032, 0.06, 0.13, 1.27, 0.015, 10); k.cone('gold', 0.03, 0.085, 0.13, 1.325, 0.015, 8);
  k.bar('copper', [-0.065, 0.96, 0.01], [-0.09, 0.83, 0.05], 0.04, 7); k.bar('copper', [-0.09, 0.83, 0.05], [-0.045, 0.83, 0.1], 0.034, 7); k.add('copper', new THREE.BoxGeometry(0.075, 0.115, 0.018), [-0.06, 0.88, 0.1], [-0.2, -0.3, 0.15]);
  k.box('own', 0.1, 0.12, 0.006, 0, 0.33, 0.158);
}
/** Five-storey pagoda in lacquered red with sweeping roofs. */
function pagoda(k: Kit) {
  k.box('stone', 0.8, 0.05, 0.8); k.box('stone', 0.66, 0.04, 0.66, 0, 0.05); for (let i = 0; i < 3; i++) k.box('stone', 0.2, 0.03, 0.08, 0, i * 0.03, 0.43 - i * 0.04);
  let y = 0.09;
  for (let i = 0; i < 5; i++) {
    const w = 0.44 - i * 0.055, h = 0.13 - i * 0.008, r = w * 0.98;
    k.box('pale', w * 0.86, h, w * 0.86, 0, y);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-0.33, -1], [0.33, -1], [-0.33, 1], [0.33, 1], [-1, -0.33], [-1, 0.33], [1, -0.33], [1, 0.33]]) k.box('red', 0.022, h, 0.022, x * w * 0.44, y, z * w * 0.44);
    k.box('red', w * 1.02, 0.014, w * 1.02, 0, y + 0.02); k.box('red', w * 1.05, 0.02, w * 1.05, 0, y + h - 0.016);
    // the roof: a wide flat eave under a steeper one, corners turned up
    k.add('roof', new THREE.CylinderGeometry(w * 0.52, r, 0.05, 4), [0, y + h + 0.027, 0], [0, Math.PI / 4, 0]); k.add('roof', new THREE.CylinderGeometry(w * 0.3, w * 0.54, 0.045, 4), [0, y + h + 0.07, 0], [0, Math.PI / 4, 0]);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const q = r * 0.7; k.bar('gold', [x * q * 0.86, y + h + 0.012, z * q * 0.86], [x * q * 1.08, y + h + 0.045, z * q * 1.08], 0.016); }
    y += h + 0.082;
  }
  k.cyl('gold', 0.03, 0.02, 0.03, 0, y, 0, 10); k.cyl('gold', 0.007, 0.004, 0.24, 0, y, 0, 6); for (let i = 0; i < 5; i++) k.ring('gold', 0.026 - i * 0.003, 0.005, [0, y + 0.06 + i * 0.03, 0], [Math.PI / 2, 0, 0], 14);
  k.box('own', 0.1, 0.075, 0.006, 0, 0.115, 0.2);
}
/** Observation wheel by the water. */
function wheel(k: Kit) {
  k.box('stone', 0.9, 0.03, 0.44); k.box('water', 0.9, 0.012, 0.16, 0, 0.022, 0.2);
  const cy = 0.6, R = 0.46;
  for (const z of [-0.035, 0.035]) { k.ring('steel', R, 0.011, [0, cy, z], [0, 0, 0], 64); k.ring('steel', R * 0.93, 0.006, [0, cy, z], [0, 0, 0], 64); }
  around(32, (a) => { const p: V3 = [Math.cos(a) * R, cy + Math.sin(a) * R, -0.035], q: V3 = [p[0], p[1], 0.035]; k.bar('steel', p, q, 0.008); });
  around(16, (a, i) => { k.bar('steel', [0, cy, (i % 2 ? 1 : -1) * 0.05], [Math.cos(a) * R * 0.93, cy + Math.sin(a) * R * 0.93, 0], 0.006); k.ball(i % 4 ? 'glass' : 'own', 0.03, Math.cos(a) * (R + 0.045), cy + Math.sin(a) * (R + 0.045), 0, [1.25, 0.85, 1.1]); }, Math.PI / 16);
  k.add('dark', new THREE.CylinderGeometry(0.035, 0.035, 0.16, 16), [0, cy, 0], [Math.PI / 2, 0, 0]);
  for (const x of [-0.24, 0.24]) k.bar('pale', [x, 0.02, -0.17], [0, cy, -0.075], 0.035, 8);
  for (const x of [-0.3, 0.3]) k.bar('steel', [x, 0.03, 0.1], [0, cy, 0.075], 0.014, 6);
  k.box('glass', 0.3, 0.06, 0.09, 0, 0.03, -0.02); k.box('pale', 0.33, 0.012, 0.12, 0, 0.09, -0.02);
}
/** Tapering glass skyscraper with a needle. */
function needle(k: Kit) {
  k.cyl('stone', 0.42, 0.42, 0.025, 0, 0, 0, 40); k.cyl('water', 0.36, 0.36, 0.008, 0, 0.022, 0, 40); k.cyl('stone', 0.24, 0.24, 0.03, 0, 0.01, 0, 6);
  // three wings stepping back in turn around a core
  const tiers = 8;
  for (let w = 0; w < 3; w++) { const a = (w * Math.PI * 2) / 3 + Math.PI / 2; for (let i = 0; i < tiers; i++) { const r = 0.2 * (1 - i / (tiers + 0.5)), y0 = i ? 0.04 + (i * 0.115) + w * 0.038 - 0.115 : 0.04, y1 = 0.04 + (i + 1) * 0.115 + w * 0.038; const x = Math.cos(a) * r * 0.55, z = Math.sin(a) * r * 0.55; k.cyl('glass', 0.062, 0.06, y1 - y0, Math.cos(a) * r, y0, Math.sin(a) * r, 14); k.box('glass', r * 1.1, y1 - y0, 0.1, x, y0, z, -a); k.cyl('steel', 0.066, 0.066, 0.008, Math.cos(a) * r, y1, Math.sin(a) * r, 14); } }
  k.cyl('glass', 0.075, 0.06, 1.05, 0, 0.04, 0, 6); for (let i = 0; i < 12; i++) k.cyl('steel', 0.078, 0.078, 0.006, 0, 0.12 + i * 0.08, 0, 6);
  k.cyl('steel', 0.045, 0.03, 0.14, 0, 1.09, 0, 10); k.cyl('own', 0.034, 0.03, 0.03, 0, 1.2, 0, 10); k.cyl('steel', 0.02, 0.003, 0.4, 0, 1.22, 0, 8);
}
/** Suspension bridge over a strait. */
function bridge(k: Kit) {
  k.box('water', 1.3, 0.012, 0.4); for (const x of [-0.62, 0.62]) { k.box('grass', 0.12, 0.05, 0.42, x); k.box('stone', 0.12, 0.13, 0.17, x * 0.97); }
  k.box('red', 1.3, 0.022, 0.13, 0, 0.145); k.box('dark', 1.3, 0.006, 0.1, 0, 0.167); for (const z of [-0.066, 0.066]) for (let i = 0; i < 26; i++) k.bar('red', [-0.65 + i * 0.05, 0.12, z], [-0.6 + i * 0.05, 0.15, z], 0.007);
  for (const x of [-0.32, 0.32]) { k.box('stone', 0.09, 0.05, 0.22, x); for (const z of [-0.075, 0.075]) k.box('red', 0.034, 0.56, 0.026, x, 0.04, z); for (const y of [0.24, 0.36, 0.47, 0.57]) k.box('red', 0.028, 0.026, 0.15, x, y, 0); k.box('own', 0.004, 0.06, 0.1, x + 0.018, 0.49, 0); }
  const cable = (z: number) => {
    const Y = (x: number) => (Math.abs(x) <= 0.32 ? 0.2 + 0.39 * (x / 0.32) ** 2 : 0.59 - ((Math.abs(x) - 0.32) / 0.33) * 0.42);
    for (let i = 0; i < 26; i++) { const a = -0.65 + i * 0.05, b = a + 0.05; k.bar('red', [a, Y(a), z], [b, Y(b), z], 0.013, 6); if (i) k.bar('steel', [a, 0.16, z], [a, Y(a), z], 0.004); }
  };
  cable(-0.072); cable(0.072);
}
/** Great stadium: an oval bowl under a ring roof. */
function stadium(k: Kit) {
  const oval: V3 = [1.25, 1, 1]; k.add('stone', new THREE.CylinderGeometry(0.42, 0.42, 0.02, 48), [0, 0.01, 0], [0, 0, 0], oval);
  const L = (f: Fin, pts: [number, number][]) => k.add(f, new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 48), [0, 0, 0], [0, 0, 0], oval);
  L('own', [[0.2, 0.04], [0.27, 0.1]]); L('pale', [[0.27, 0.1], [0.275, 0.13], [0.34, 0.21], [0.36, 0.21]]); L('steel', [[0.36, 0.21], [0.39, 0.12], [0.375, 0.02]]);
  L('pale', [[0.24, 0.27], [0.3, 0.292], [0.4, 0.255], [0.4, 0.247], [0.3, 0.283], [0.24, 0.262]]);
  around(40, (a) => { const c = Math.cos(a), s = Math.sin(a); k.bar('pale', [c * 0.38 * 1.25, 0.02, s * 0.38], [c * 0.4 * 1.25, 0.25, s * 0.4], 0.012); if (Math.round(a * 10) % 2) k.bar('steel', [c * 0.4 * 1.25, 0.25, s * 0.4], [c * 0.24 * 1.25, 0.265, s * 0.24], 0.006); });
  k.add('grass', new THREE.CylinderGeometry(0.2, 0.2, 0.012, 48), [0, 0.03, 0], [0, 0, 0], oval); k.box('pale', 0.3, 0.003, 0.006, 0, 0.036, 0.09); k.box('pale', 0.3, 0.003, 0.006, 0, 0.036, -0.09); k.box('pale', 0.006, 0.003, 0.18, 0, 0.036); k.box('pale', 0.006, 0.003, 0.18, -0.15, 0.036); k.box('pale', 0.006, 0.003, 0.18, 0.15, 0.036); k.ring('pale', 0.035, 0.002, [0, 0.038, 0], [Math.PI / 2, 0, 0], 24);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { k.bar('steel', [x * 0.42, 0.02, z * 0.33], [x * 0.42, 0.46, z * 0.33], 0.014, 6); k.box('clock', 0.075, 0.05, 0.012, x * 0.42, 0.44, z * 0.325, x * z * 0.7); }
}
/** Marble temple on a stepped base, colonnade all round. */
function temple(k: Kit) {
  for (let i = 0; i < 3; i++) k.box('stone', 0.66 - i * 0.035, 0.028, 1 - i * 0.035, 0, i * 0.028);
  k.box('pale', 0.34, 0.26, 0.62, 0, 0.084); k.box('dark', 0.09, 0.19, 0.008, 0, 0.084, 0.311);
  const col = (x: number, z: number) => { k.cyl('pale', 0.027, 0.021, 0.26, x, 0.084, z, 12); k.box('pale', 0.058, 0.016, 0.058, x, 0.344, z); };
  for (let i = 0; i < 6; i++) for (const z of [-0.43, 0.43]) col(-0.255 + i * 0.102, z);
  for (let i = 1; i < 9; i++) for (const x of [-0.255, 0.255]) col(x, -0.43 + i * 0.0956);
  k.box('pale', 0.6, 0.032, 0.95, 0, 0.36); k.box('own', 0.605, 0.03, 0.955, 0, 0.392); k.box('pale', 0.63, 0.014, 0.98, 0, 0.422);
  k.slab('pale', [[-0.3, 0], [0.3, 0], [0, 0.12]], 0.93, -0.465);
  for (const s of [-1, 1]) { const l = Math.hypot(0.32, 0.128); k.add('red', new THREE.BoxGeometry(l, 0.014, 0.99), [s * 0.16, 0.436 + 0.068, 0], [0, 0, -s * Math.atan2(0.128, 0.32)]); }
  for (const z of [-0.47, 0.47]) { k.ball('gold', 0.02, 0, 0.585, z); for (const x of [-0.31, 0.31]) k.ball('gold', 0.015, x, 0.45, z); }
}
/** Stand-in for the opera house until its sculpted model has loaded. */
function opera(k: Kit) {
  k.box('brick', 1, 0.07, 0.56); k.box('stone', 0.94, 0.03, 0.5, 0, 0.07);
  for (const [z, s] of [[-0.12, 1], [0.14, 0.78]]) for (const [x, h] of [[-0.22, 0.24], [-0.02, 0.36], [0.2, 0.26]]) k.add('pale', new THREE.SphereGeometry(h * s, 14, 10, 0, Math.PI, 0, Math.PI / 2), [x, 0.1, z], [0, -Math.PI / 2, 0.25], [0.55, 1, 0.8]);
}

export const LANDMARKS: Record<LandmarkId, (k: Kit) => void> = { iron_tower: ironTower, opera, arch, basilica, pyramid, clock_tower: clockTower, colossus, pagoda, wheel, needle, bridge, stadium, temple };
/** The ground each one stands on. */
const GROUND: Partial<Record<LandmarkId, number>> = { pyramid: C.sand, bridge: C.water, wheel: C.grass, needle: 0xc4bda9, stadium: C.grass, iron_tower: C.meadow, temple: 0xb9b27f, pagoda: C.meadow, colossus: C.water, arch: 0xc4bda9, basilica: 0xc4bda9, clock_tower: C.grass, opera: C.water };
const built = new Map<string, ReturnType<Kit['shapes']>>();
/** A model drawn with the kit, its shape kept under `id`; `r` is how far it reaches on the ground. */
export function erect(id: string, draw: (k: Kit) => void, color: string) {
  let s = built.get(id);
  if (!s) { const k = new Kit(); draw(k); s = k.shapes(); built.set(id, s); }
  const model = new THREE.Group();
  for (const m of [new THREE.Mesh(s.body, paint()), new THREE.Mesh(s.own, ownPaint(color))]) { m.castShadow = m.receiveShadow = true; model.add(m); }
  model.userData.life = { small: null, shapes: [s.body, s.own], room: s.r, roads: [], props: [], crowds: [], s: 1.9 } satisfies Lively;
  return { model, r: s.r };
}
/** A landmark with its flags and trim in the owner's colour. */
export function buildLandmark(id: LandmarkId, color: string) {
  const g = new THREE.Group(), { model: on, r: foot } = erect(id, LANDMARKS[id], color), r = foot * 1.04;
  on.position.y = 0.006; g.add(on, landmarkPlot(id, r, color));
  g.scale.setScalar(Math.min(1, 0.6 / r));
  return g;
}
export const landmarkPlot = (id: LandmarkId, r: number, color: string) => piece(`plot:${id}`, color, (k) => { plot(k, r, GROUND[id] ?? C.meadow); });
