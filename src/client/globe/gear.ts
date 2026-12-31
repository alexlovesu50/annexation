// What research adds to a sculpted model: the radar house and launch cells of an Aegis ship, the sixteen small tubes of
// a PAC-3 launcher, the eight long ones of THAAD on their truck. Drawn from simple solids in the same service paint.
import * as THREE from 'three';
import type { Player, UnitType } from '../../shared/types';
import { has } from '../../shared/tech';
import { miniBody, teamPaint } from './look';
import { axisOf, onSkin, type Skin } from './skins';

export type Gear = 'aegis' | 'pac3' | 'thaad';
/** What a nation's research has made of its units of a type. */
export function gearOf(p: Pick<Player, 'research' | 'tech'> | undefined, type: UnitType): Gear | undefined {
  if (type === 'destroyer' || type === 'cruiser') return has(p, 'aegis') ? 'aegis' : undefined;
  return type === 'sam' ? ([undefined, undefined, 'pac3', 'thaad'] as const)[Math.min(3, p?.tech?.sam ?? 0)] : undefined;
}

type V3 = [number, number, number];
/** Colour, roughness, how metallic, and what it is made of (armour plate, if not said). */
export type Coat = [number, number, number, Skin?];
export const GREY: Coat = [0x9aa5ac, 0.42, 0.6], DARK: Coat = [0x2b3036, 0.6, 0.4], FACE: Coat = [0xcdc6ae, 0.6, 0.05], LID: Coat = [0xadb3b1, 0.5, 0.35], OLIVE: Coat = [0x6b7050, 0.62, 0.35], SAND: Coat = [0xb59f74, 0.7, 0.1], STEEL: Coat = [0x555b5f, 0.38, 0.85], TEAM = null;

/** Solids collected into one mesh: service paint first, then what wears the owner's colour. */
export class Parts {
  private paint: number[][] = [[], [], [], [], []];
  private team: number[][] = [[], [], [], [], []];
  /** Everything added inside `f` is moved by `m`. */
  private at = new THREE.Matrix4();
  within(m: THREE.Matrix4, f: () => void) { const was = this.at; this.at = was.clone().multiply(m); f(); this.at = was; return this; }
  add(coat: Coat | null, g: THREE.BufferGeometry, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) {
    const s = g.index ? g.toNonIndexed() : g;
    s.applyMatrix4(this.at.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1))));
    const p = s.attributes.position.array, n = s.attributes.normal.array, [P, N, C, S, K] = coat ? this.paint : this.team, c = new THREE.Color();
    for (let i = 0; i < p.length; i += 3) {
      const t = Math.floor(i / 9) * 9; K.push(...onSkin([p[i], p[i + 1], p[i + 2]], axisOf([n[t] + n[t + 3] + n[t + 6], n[t + 1] + n[t + 4] + n[t + 7], n[t + 2] + n[t + 5] + n[t + 8]].map((x) => x / 3)), coat?.[3] ?? 'plate', 2.6));
      P.push(p[i], p[i + 1], p[i + 2]); N.push(n[i], n[i + 1], n[i + 2]);
      c.set(coat ? coat[0] : 0xffffff).multiplyScalar(0.84 + 0.18 * n[i + 1]); C.push(c.r, c.g, c.b); S.push(coat ? coat[1] : 0.5, coat ? coat[2] : 0.35);
    }
    return this;
  }
  box(coat: Coat | null, w: number, h: number, d: number, x: number, y: number, z: number, rot?: V3) { return this.add(coat, new THREE.BoxGeometry(w, h, d), [x, y, z], rot); }
  mesh() {
    const g = new THREE.BufferGeometry(), all = (i: number) => [...this.paint[i], ...this.team[i]], n = this.paint[0].length / 3, m = this.team[0].length / 3;
    (['position', 'normal', 'color', 'surf', 'skin'] as const).forEach((name, i) => g.setAttribute(name, new THREE.Float32BufferAttribute(all(i), i === 3 ? 2 : i === 4 ? 4 : 3)));
    g.setIndex(Array.from({ length: n + m }, (_, i) => i)); g.addGroup(0, n, 0); if (m) g.addGroup(n, m, 1);
    g.computeBoundingBox(); g.computeBoundingSphere();
    const o = new THREE.Mesh(g, [miniBody(), teamPaint]); o.castShadow = o.receiveShadow = true; return o;
  }
}

/** A block of vertical launch cells let into the deck, seen from above as a grid of pale lids. */
function cells(k: Parts, x: number, y: number, nx: number, nz: number, a: number) {
  k.box(DARK, nx * a + 0.006, 0.012, nz * a + 0.006, x, y, 0);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.box(LID, a * 0.8, 0.003, a * 0.8, x + (i - (nx - 1) / 2) * a, y + 0.0072, (j - (nz - 1) / 2) * a);
}
/** The eight-sided radar house round the foot of the mast: a flat array on each of the four sides that look out between
 *  bow, stern and beam. `r` at the foot, `t` at the top. */
function radarHouse(k: Parts, x: number, y: number, r: number, t: number, h: number) {
  const flat = Math.cos(Math.PI / 8), lean = Math.atan2((r - t) * flat, h), slope = Math.hypot((r - t) * flat, h), mid = ((r + t) / 2) * flat;
  k.add(GREY, new THREE.CylinderGeometry(t, r, h, 8, 1, false, Math.PI / 8).toNonIndexed(), [x, y + h / 2, 0]);
  k.add(DARK, new THREE.CylinderGeometry(t * 1.04, t * 1.04, 0.012, 8, 1, false, Math.PI / 8), [x, y + h, 0]); k.add(TEAM, new THREE.CylinderGeometry(t * 0.8, t * 0.92, 0.014, 8, 1, false, Math.PI / 8), [x, y + h + 0.012, 0]);
  const wide = Math.min(slope * 0.44, ((r + t) / 2) * 0.4);
  for (const s of [1, 3, 5, 7]) {
    const turn = new THREE.Matrix4().makeTranslation(x, y + h / 2, 0).multiply(new THREE.Matrix4().makeRotationY((s * Math.PI) / 4)).multiply(new THREE.Matrix4().makeTranslation(mid, 0, 0)).multiply(new THREE.Matrix4().makeRotationZ(lean));
    const plate = (coat: Coat, q: number, d: number) => { const g = new THREE.CylinderGeometry(q, q, d, 8, 1, false, Math.PI / 8); g.rotateZ(-Math.PI / 2); k.add(coat, g, [0.002, 0, 0]); };
    k.within(turn, () => { plate(DARK, wide * 1.08, 0.006); plate(FACE, wide * 0.96, 0.01); });
  }
}
/** A launcher leaning back on its pivot: x runs along the tubes, y up from them. */
const leaning = (x: number, y: number, angle: number) => new THREE.Matrix4().makeTranslation(x, y, 0).multiply(new THREE.Matrix4().makeRotationZ(angle));

/** The model without the triangles that `gone` tells away. */
function without(root: THREE.Object3D, gone: (x: number, y: number) => boolean) {
  const c = root.clone(true), v = new THREE.Vector3();
  c.updateMatrixWorld(true);
  c.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const g = m.geometry.clone(), pos = g.attributes.position, idx = g.index!, out: number[] = [], groups = g.groups.length ? [...g.groups] : [{ start: 0, count: idx.count, materialIndex: 0 }];
    g.clearGroups();
    for (const gr of groups) {
      const from = out.length;
      for (let t = gr.start; t < gr.start + gr.count; t += 3) {
        let x = 0, y = 0;
        for (let q = 0; q < 3; q++) { v.fromBufferAttribute(pos, idx.getX(t + q)).applyMatrix4(m.matrixWorld); x += v.x / 3; y += v.y / 3; }
        if (!gone(x, y)) out.push(idx.getX(t), idx.getX(t + 1), idx.getX(t + 2));
      }
      g.addGroup(from, out.length - from, gr.materialIndex);
    }
    g.setIndex(out); g.computeBoundingBox(); g.computeBoundingSphere(); m.geometry = g;
  });
  return c;
}
const group = (...l: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...l); return g; };

/** Sixteen tubes in four packs, on the trailer of the older launcher. */
function pac3() {
  const k = new Parts(), L = 0.7, a = 0.062;
  k.within(leaning(-0.47, 0.25, 0.61), () => {
    for (const z of [-0.1, 0.1]) k.box(OLIVE, L * 0.98, 0.022, 0.022, L / 2, 0, z);
    for (const x of [0.08, 0.36, 0.62]) k.box(OLIVE, 0.026, 0.018, 0.27, x, 0, 0);
    for (const p of [0, 1]) for (const z of [-1, 1]) {
      const y = 0.013 + a + p * (a * 2 + 0.012), cz = z * (a + 0.004);
      k.box(OLIVE, L, a * 2, a * 2, L / 2, y, cz);
      for (const x of [0.03, 0.22, 0.45, L - 0.05]) k.box(x > 0.5 ? TEAM : OLIVE, 0.022, a * 2 + 0.012, a * 2 + 0.006, x, y, cz);
      k.box(DARK, 0.006, a * 1.9, a * 1.9, L + 0.002, y, cz);
      for (const u of [-1, 1]) for (const w of [-1, 1]) k.add(FACE, new THREE.CylinderGeometry(a * 0.36, a * 0.42, 0.02, 12), [L + 0.01, y + (u * a) / 2, cz + (w * a) / 2], [0, 0, -Math.PI / 2]);
    }
  });
  return k.mesh();
}
/** Eight long tubes, four abreast, raised at the back of the truck. */
function thaad() {
  const k = new Parts(), L = 0.66, r = 0.034, step = 0.074;
  k.within(leaning(-0.44, 0.23, 0.87), () => {
    k.box(OLIVE, L * 0.8, 0.02, step * 4, L * 0.42, 0, 0);
    for (const x of [0.06, 0.32, 0.56]) k.box(STEEL, 0.03, step * 2 + 0.02, step * 4 + 0.022, x, 0.012 + step, 0);
    for (let i = 0; i < 4; i++) for (const p of [0, 1]) {
      const y = 0.012 + step * (p + 0.5), z = (i - 1.5) * step, tube = (coat: Coat | null, q: number, from: number, to: number) => k.add(coat, new THREE.CylinderGeometry(q, q, to - from, 14), [(from + to) / 2, y, z], [0, 0, -Math.PI / 2]);
      tube(SAND, r, 0, L); tube(DARK, r * 1.08, 0, 0.02); tube(TEAM, r * 1.07, L - 0.075, L - 0.045); tube(DARK, r * 1.08, L - 0.018, L); tube(FACE, r * 0.8, L, L + 0.008);
    }
  });
  // the rams that hold it up, and the box of the power unit behind the cab
  for (const z of [-0.1, 0.1]) { const a = new THREE.Vector3(0.12, 0.2, z), b = new THREE.Vector3(-0.17, 0.52, z), d = b.clone().sub(a); k.add(STEEL, new THREE.CylinderGeometry(0.011, 0.015, d.length(), 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())), a.clone().add(b).multiplyScalar(0.5).toArray()); }
  k.box(OLIVE, 0.12, 0.07, 0.2, 0.17, 0.27, 0);
  return k.mesh();
}
/** Numbers of the two hulls, in lengths of the ship: the radar house round the mast, launch cells fore and aft. */
const HULL = {
  destroyer: { x: 0.052, y: 0.148, r: 0.086, t: 0.042, h: 0.094, fore: [0.25, 0.1125], aft: [-0.305, 0.13], cell: 0.0155 },
  cruiser: { x: 0.108, y: 0.124, r: 0.08, t: 0.04, h: 0.09, fore: [0.236, 0.0615], aft: [-0.268, 0.0795], cell: 0.0155 },
} as const;
function aegis(type: 'destroyer' | 'cruiser', length: number) {
  const k = new Parts(), h = HULL[type];
  k.within(new THREE.Matrix4().makeScale(length, length, length), () => {
    radarHouse(k, h.x, h.y, h.r, h.t, h.h);
    cells(k, h.fore[0], h.fore[1], 4, 6, h.cell); cells(k, h.aft[0], h.aft[1], 4, 6, h.cell);
  });
  return k.mesh();
}

/** The model of a unit with its gear, at each level of detail; null while a part of it is still on its way. */
export function fitted(type: UnitType, gear: Gear, lods: THREE.Object3D[], length: number, truck: THREE.Object3D | null): THREE.Object3D[] | null {
  if (gear === 'aegis') { const m = aegis(type as 'destroyer' | 'cruiser', length); return lods.map((l) => group(l.clone(true), m.clone())); }
  if (gear === 'pac3') { const m = pac3(); return lods.map((l) => {
    const g = group(without(l, (x, y) => x < 0.17 && y > 0.225 + 0.7 * (x + 0.47))), t = g.getObjectByName('turret'), tubes = m.clone();
    if (t) { tubes.position.sub(t.position); t.add(tubes); } else g.add(tubes);   // they turn with the launcher
    return g;
  }); }
  if (!truck) return null;
  const bare = group(without(truck, (x, y) => (x < 0.12 && y > (x < -0.4 ? 0.21 : 0.232)) || (x < 0.34 && y > 0.285) || y > 0.42), thaad());
  bare.scale.setScalar(length); return [group(bare)];
}
