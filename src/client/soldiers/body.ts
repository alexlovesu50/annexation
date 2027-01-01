// The soldier himself, built in code at the height of 1: one skin of cloth, webbing, leather and steel over the bones of
// poses.ts. Every corner knows the two bones that carry it (`joint`: first, second, share of the second), so knees,
// elbows and the waist bend without a seam. Painted like every other piece on the map (paintParts.ts, finish.ts).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { shading } from '../globe/look';
import { LAMP } from '../globe/lamps';
import { MADE, PAINT, type Part } from '../globe/paintParts';
import { axisOf, onSkin } from '../globe/skins';
import { face } from '../hall/person';
import { CHIN, HEAD } from '../hall/rig';
import { B, BIND } from './poses';

type V = readonly [number, number, number];
/** A ring of a limb: its middle, how thick it is ahead and to the side, and the bones that carry it. */
type Ring = [y: number, x: number, z: number, thickX: number, thickZ: number, first: number, second?: number, share?: number];

class Tailor {
  pos: number[] = []; nor: number[] = []; idx: number[] = []; joint: number[] = []; part: Part[] = []; own: number[] = []; /** light that a corner keeps in the hollows of a face */ dim: number[] = [];
  constructor(readonly seg: number) {}
  /** `own`: 1 in the nation's colour. */
  add(g: THREE.BufferGeometry, part: Part, bone: number | ((x: number, y: number, z: number) => [number, number, number]), own = 0) {
    const base = this.pos.length / 3, p = g.attributes.position, n = g.attributes.normal, i0 = g.index, dim = g.attributes.dim;
    for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)] as [number, number, number]; this.pos.push(...v); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); this.dim.push(dim ? dim.getX(i) : 1); this.joint.push(...(typeof bone === 'number' ? [bone, bone, 0] : bone(...v))); }
    const count = i0 ? i0.count : p.count; for (let i = 0; i < count; i++) this.idx.push(base + (i0 ? i0.getX(i) : i));
    for (let t = 0; t < count / 3; t++) { this.part.push(part); this.own.push(own); }
    g.dispose();
  }
  /** A closed sleeve through rings, each lying across the way to the next. */
  sleeve(rings: Ring[], part: Part, more?: (k: number, a: number) => number) {
    const S = this.seg, P: number[] = [], I: number[] = [], J: [number, number, number][] = [], c = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3(), front = new THREE.Vector3();
    const mid = (k: number) => new THREE.Vector3(rings[k][1], rings[k][0], rings[k][2]);
    rings.forEach((r, k) => {
      c.copy(mid(k)); d.copy(mid(Math.min(rings.length - 1, k + 1))).sub(mid(Math.max(0, k - 1))).normalize(); front.set(1, 0, 0).addScaledVector(d, -d.x).normalize(); side.crossVectors(front, d).normalize(); if (side.z < 0) side.negate();
      for (let s = 0; s < S; s++) { const a = (s / S) * Math.PI * 2, w = more?.(k, a) ?? 1; P.push(...c.clone().addScaledVector(front, Math.cos(a) * r[3] * w).addScaledVector(side, Math.sin(a) * r[4] * w).toArray()); J.push([r[5], r[6] ?? r[5], r[7] ?? 0]); }
    });
    const up = rings[0][0] < rings[rings.length - 1][0];
    for (let k = 0; k < rings.length - 1; k++) for (let s = 0; s < S; s++) { const a = k * S + s, b = k * S + ((s + 1) % S), e = a + S, f = b + S; I.push(...(up ? [a, e, b, b, e, f] : [a, b, e, b, f, e])); }
    for (const [k, turn] of [[0, up], [rings.length - 1, !up]] as const) { const m = P.length / 3; P.push(...mid(k).toArray()); J.push(J[k * S]); for (let s = 0; s < S; s++) I.push(...(turn ? [m, k * S + s, k * S + ((s + 1) % S)] : [m, k * S + ((s + 1) % S), k * S + s])); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    let i = 0; this.add(g, part, () => J[i++]);
  }
  box(at: V, size: V, part: Part, bone: number, turn: V = [0, 0, 0], round = 0.25, own = 0) {
    const g = this.seg < 12 ? new THREE.BoxGeometry(...size) : new RoundedBoxGeometry(...size, 1, Math.min(...size) * round);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1))); this.add(g, part, bone, own);
  }
  /** A face with brow, sockets, nose, cheekbones and jaw, the same that the leader has (hall/person.ts), up to under the helmet. */
  face(low: number, tall: number, ahead: number, bone: number) {
    const nu = 30, nv = 24, P: number[] = [], D: number[] = [], I: number[] = [], k = tall / HEAD;
    for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) { const u = (i / nu - 0.5) * Math.PI * 2, c = face(u - 0.5 * Math.sin(u), (j / nv) * 0.8); P.push(c.at[2] * k + ahead, low + (c.at[1] - CHIN) * k, c.at[0] * k); D.push(c.c![0] * (1 - 0.35 * (1 - c.c![0]))); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * nu + i, b = j * nu + ((i + 1) % nu); I.push(a, a + nu, b, b, a + nu, b + nu); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('dim', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I); g.computeVertexNormals(); this.add(g, 'skin', bone);
  }
  /** A round bar from `a` to `b`. */
  bar(a: V, b: V, r0: number, r1: number, part: Part, bone: number, sides = Math.max(5, this.seg - 3)) {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), g = new THREE.CylinderGeometry(r1, r0, d.length(), sides);
    g.applyMatrix4(new THREE.Matrix4().compose(A.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(1, 1, 1))); this.add(g, part, bone);
  }
  ball(at: V, r: V, part: Part, bone: number, from = 0, to = Math.PI, own = 0, bend?: (v: THREE.Vector3) => void) {
    const g = new THREE.SphereGeometry(1, this.seg + 2, Math.max(3, Math.round(((to - from) / Math.PI) * (this.seg - 1))), 0, Math.PI * 2, from, to - from), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); bend?.(v); p.setXYZ(i, v.x * r[0] + at[0], v.y * r[1] + at[1], v.z * r[2] + at[2]); } g.computeVertexNormals();
    this.add(g, part, bone, own);
  }
}

/** `fine`: 0 seen from close by, 1 further off, 2 small, 3 a few points on the screen. */
export function* soldier(fine: 0 | 1 | 2 | 3): Generator<void, THREE.BufferGeometry> {
  const t = new Tailor([12, 7, 5, 4][fine]), near = fine === 0, far = fine >= 2, dot = fine === 3, H = BIND.hip[2], hip = BIND.hip[1], knee = hip - BIND.thigh;
  // trunk
  t.sleeve([[0.455, 0, 0, 0.05, 0.062, B.hips], [0.485, 0, 0, 0.068, 0.088, B.hips], [0.53, 0, 0, 0.071, 0.092, B.hips], [0.58, 0.003, 0, 0.063, 0.082, B.hips, B.waist, 0.5], [0.635, 0.004, 0, 0.066, 0.084, B.waist],
    [0.69, 0.004, 0, 0.073, 0.095, B.waist, B.chest, 0.5], [0.75, 0.002, 0, 0.074, 0.105, B.chest], [0.795, -0.004, 0, 0.062, 0.1, B.chest], [0.825, -0.004, 0, 0.042, 0.06, B.chest], [0.842, 0, 0, 0.034, 0.036, B.chest, B.head, 0.4]], 'cloth');
  if (!far) t.sleeve([[0.822, 0, 0, 0.034, 0.036, B.chest], [0.85, 0.004, 0, 0.03, 0.031, B.chest, B.head, 0.5], [0.875, 0.008, 0, 0.032, 0.032, B.head]], 'skin');
  // the collar, turned up, with an edge that can be seen
  if (near) t.sleeve([[0.812, -0.002, 0, 0.05, 0.056, B.chest], [0.846, 0.001, 0, 0.042, 0.045, B.chest], [0.85, 0.001, 0, 0.0405, 0.0435, B.chest], [0.848, 0.001, 0, 0.036, 0.038, B.chest]], 'cloth');
  // armour vest over it, belt, pouches, pack
  if (!dot) t.sleeve([[0.612, 0.004, 0, 0.077, 0.095, B.waist], [0.66, 0.004, 0, 0.084, 0.1, B.waist, B.chest, 0.3], [0.72, 0.004, 0, 0.089, 0.107, B.chest], [0.77, 0.001, 0, 0.082, 0.1, B.chest], [0.807, -0.003, 0, 0.062, 0.076, B.chest]], 'web');
  if (!far) {
    t.sleeve([[0.538, 0, 0, 0.078, 0.099, B.hips], [0.566, 0, 0, 0.076, 0.096, B.hips]], 'leather');
    for (const z of [-0.056, 0, 0.056]) { t.box([0.09, 0.655, z], [0.03, 0.068, 0.046], 'web', B.waist); if (near) t.box([0.093, 0.682, z], [0.03, 0.02, 0.048], 'tube', B.waist); }
    t.box([0.084, 0.745, -0.045], [0.022, 0.04, 0.05], 'web', B.chest); t.box([0.082, 0.75, 0.05], [0.026, 0.05, 0.03], 'rubber', B.chest);
    if (near) { t.bar([0.076, 0.77, 0.056], [0.066, 0.86, 0.075], 0.003, 0.002, 'rubber', B.chest, 5); t.box([0.05, 0.555, 0.105], [0.05, 0.085, 0.024], 'rubber', B.hips, [0, 0, 0.06]); t.box([-0.02, 0.545, -0.104], [0.07, 0.06, 0.03], 'web', B.hips); t.box([-0.07, 0.545, -0.045], [0.034, 0.06, 0.06], 'web', B.hips); }
  }
  t.box([-0.105, 0.735, 0], [0.062, 0.15, 0.135], 'web', B.chest, [0, 0, 0.05], 0.4);
  if (!far) { t.box([-0.142, 0.7, 0], [0.03, 0.07, 0.1], 'tube', B.chest, [0, 0, 0.05], 0.4); t.bar([-0.105, 0.825, -0.075], [-0.105, 0.825, 0.075], 0.022, 0.022, 'tube', B.chest); }
  yield;
  for (const s of [-1, 1] as const) {
    const [, dy, dz0] = BIND.armDir, dz = dz0 * s, sy = BIND.shoulder[1], sz = BIND.shoulder[2] * s, U = BIND.upper, on = (l: number, tx: number, tz: number, a: number, b?: number, w?: number): Ring => [sy + dy * l, 0, sz + dz * l, tx, tz, a, b, w];
    const [arm, fore] = s < 0 ? [B.armL, B.foreL] : [B.armR, B.foreR], [thigh, shin, foot] = s < 0 ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR];
    // arms: the shoulder is shared with the chest, the elbow by both halves
    t.sleeve([on(-0.045, 0.034, 0.03, B.chest, arm, 0.2), on(-0.015, 0.047, 0.043, B.chest, arm, 0.55), on(0.03, 0.044, 0.041, arm), on(0.08, 0.037, 0.036, arm), on(U - 0.03, 0.033, 0.032, arm), on(U, 0.034, 0.032, arm, fore, 0.5), on(U + 0.03, 0.032, 0.03, fore), on(U + 0.07, 0.03, 0.028, fore), on(U + 0.118, 0.023, 0.022, fore)], 'cloth');
    // the nation's colour round the arm
    t.sleeve(far ? [on(0.0, 0.054, 0.052, arm), on(0.085, 0.047, 0.045, arm)] : [on(0.022, 0.049, 0.0455, arm), on(0.062, 0.0435, 0.042, arm)], 'helmet');   // broader from afar, or it would be lost
    if (!dot) t.sleeve([on(U + 0.112, 0.018, 0.016, fore), on(U + 0.135, 0.023, 0.017, fore), on(U + 0.162, 0.026, 0.019, fore), on(U + 0.183, 0.02, 0.016, fore)], 'skin');
    if (near) { t.sleeve([on(U + 0.099, 0.0265, 0.0255, fore), on(U + 0.116, 0.026, 0.025, fore)], 'web'); const w = on(U + 0.15, 0, 0, fore); t.bar([0.02, w[0] + 0.012, w[2] - 0.006 * s], [0.032, w[0] - 0.02, w[2] - 0.012 * s], 0.0075, 0.006, 'skin', fore, 6); }
    // legs
    const z = H * s, leg = (y: number, tx: number, tz: number, a: number, b?: number, w?: number, x = 0): Ring => [y, x, z, tx, tz, a, b, w];
    t.sleeve([leg(0.535, 0.058, 0.04, B.hips), leg(0.495, 0.064, 0.05, B.hips, thigh, 0.5), leg(0.45, 0.061, 0.052, thigh), leg(0.38, 0.053, 0.047, thigh), leg(knee + 0.035, 0.044, 0.041, thigh), leg(knee, 0.044, 0.04, thigh, shin, 0.5, 0.003), leg(knee - 0.035, 0.042, 0.038, shin), leg(0.19, 0.044, 0.039, shin, shin, 0, -0.006), leg(0.13, 0.037, 0.034, shin), leg(0.105, 0.034, 0.032, shin)], 'cloth');
    if (!far) t.box([0.036, knee - 0.002, z], [0.026, 0.066, 0.056], 'rubber', shin, [0, 0, 0], 0.42);
    if (near) t.sleeve([leg(0.128, 0.038, 0.035, shin), leg(0.113, 0.042, 0.039, shin), leg(0.1, 0.04, 0.037, shin), leg(0.098, 0.034, 0.032, shin)], 'cloth');   // trousers gathered over the boots
    if (near) t.box([0.004, 0.42, z + 0.054 * s], [0.055, 0.075, 0.022], 'web', thigh);
    // boots
    if (!dot) t.sleeve([leg(0.135, 0.033, 0.031, shin), leg(0.09, 0.03, 0.028, shin), leg(0.055, 0.032, 0.028, shin, foot, 0.7), leg(0.03, 0.034, 0.028, foot)], 'boots');
    t.box([0.032, 0.021, z], [0.142, 0.036, 0.055], 'boots', foot, [0, 0, 0], 0.48); if (!far) { t.box([0.032, 0.006, z], [0.148, 0.012, 0.058], 'rubber', foot, [0, 0, 0], 0.2); t.ball([0.035, 0.04, z], [0.045, 0.024, 0.026], 'boots', foot, 0, Math.PI / 2); }
  }
  yield;
  // head: a jaw that narrows, a nose, ears under the straps; then the helmet
  const h = 0.91; if (near) t.face(h - 0.063, 0.127, 0.008, B.head); else t.ball([0.008, h, 0], [0.05, 0.062, 0.042], 'skin', B.head, 0, Math.PI, 0, (v) => { if (v.y < 0) { v.z *= 1 + v.y * 0.32; v.x += (v.x > 0 ? 0.13 : 0.1) * -v.y; } });
  if (!far) {
    if (!near) t.box([0.059, h - 0.012, 0], [0.018, 0.024, 0.013], 'skin', B.head, [0, 0, 0.35], 0.45); for (const s of [-1, 1]) t.box([0.004, h - 0.006, 0.0425 * s], [0.018, 0.028, 0.009], 'skin', B.head, [0, 0, 0], 0.45);
    if (near) for (const s of [-1, 1]) t.bar([0.018, h + 0.01, 0.046 * s], [0.036, h - 0.058, 0.014 * s], 0.0034, 0.0034, 'web', B.head, 4);
  }
  t.ball([-0.004, h + 0.022, 0], far ? [0.08, 0.076, 0.072] : [0.069, 0.065, 0.06], 'helmet', B.head, 0, 1.62, 1, (v) => { if (v.y < 0.35 && v.x < 0.4) v.y -= 0.24 * Math.min(1, (0.35 - v.y) / 0.35) * Math.min(1, (0.4 - v.x) / 0.5); });
  if (!far) { t.ball([-0.004, h + 0.02, 0], [0.0725, 0.05, 0.063], 'web', B.head, 1.36, 1.6, 0, (v) => { if (v.x < 0.4) v.y -= 0.31 * Math.min(1, (0.4 - v.x) / 0.5); }); t.box([0.067, h + 0.05, 0], [0.014, 0.022, 0.024], 'rubber', B.head, [0, 0, 0.35]); if (near) for (const s of [-1, 1]) t.box([-0.004, h + 0.03, 0.062 * s], [0.045, 0.012, 0.008], 'rubber', B.head); }
  // rifle: its grip at the origin
  const R = B.rifle; if (dot) t.box([0.08, 0.01, 0], [0.44, 0.034, 0.024], 'rifle', R); else { t.box([0.03, 0.013, 0], [0.13, 0.03, 0.019], 'rifle', R); t.box([0.15, 0.014, 0], [0.12, 0.026, 0.023], 'rifle', R); t.bar([0.2, 0.014, 0], [0.33, 0.014, 0], 0.0058, 0.0052, 'gun', R, near ? 8 : 5);
  t.box([-0.11, 0.004, 0], [0.09, 0.036, 0.017], 'rifle', R, [0, 0, 0.09]); t.box([0.045, -0.034, 0], [0.026, 0.07, 0.014], 'rubber', R, [0, 0, 0.18]); }
  if (!far) {
    t.bar([0.322, 0.014, 0], [0.35, 0.014, 0], 0.0085, 0.0085, 'rifle', R, 6); t.bar([-0.075, 0.014, 0], [-0.03, 0.014, 0], 0.0085, 0.0085, 'gun', R, 6); t.box([-0.007, -0.022, 0], [0.019, 0.05, 0.014], 'rubber', R, [0, 0, -0.3]);
    t.bar([0.005, 0.043, 0], [0.065, 0.043, 0], 0.012, 0.0135, 'rifle', R); t.box([0.034, 0.031, 0], [0.02, 0.012, 0.012], 'gun', R); if (near) { t.bar([0.0645, 0.043, 0], [0.0665, 0.043, 0], 0.0105, 0.0105, 'glass', R); t.box([0.196, 0.034, 0], [0.008, 0.022, 0.006], 'gun', R); t.box([0.15, 0.014, 0.0145], [0.06, 0.012, 0.01], 'gun', R); }
  }
  yield;

  const pos = new Float32Array(t.pos), nor = new Float32Array(t.nor), light = yield* shading(pos, nor, t.idx);
  // a corner shared by two parts is doubled, so that colours meet in a sharp line; joint and light go with it
  const out = { position: [] as number[], normal: [] as number[], color: [] as number[], surf: [] as number[], skin: [] as number[], band: [] as number[], joint: [] as number[] }, index: number[] = [], known = new Map<string, number>(), col = new THREE.Color(), n = new THREE.Vector3();
  const corner = (i: number, part: Part, own: number, side: number) => {
    const key = `${i},${part},${side}`; let k = known.get(key);
    if (k === undefined) {
      known.set(key, (k = out.position.length / 3)); const p = i * 3, bare = part === 'skin', lit = bare ? 0.55 + 0.45 * light[i] : 0.34 + 0.72 * light[i], v = lit * t.dim[i] * (0.94 + 0.1 * nor[p + 1]), [on, m] = MADE[part];
      out.position.push(pos[p], pos[p + 1], pos[p + 2]); out.normal.push(nor[p], nor[p + 1], nor[p + 2]); out.joint.push(t.joint[p], t.joint[p + 1], t.joint[p + 2]);
      col.set(PAINT[part][0]).multiplyScalar(v); out.color.push(col.r, col.g, col.b); out.surf.push(PAINT[part][1], bare ? 0.12 : PAINT[part][2]);
      out.band.push(...(bare ? [1, 1, 1, 8 + v / 2] : own || part === 'helmet' ? [1, 1, 1, v / 2] : [0, 0, 0, 0])); out.skin.push(...onSkin(pos.subarray(p, p + 3), side, on, m * 0.75));
    }
    return k;
  };
  for (let q = 0; q < t.idx.length; q += 3) {
    const [a, b, c] = [t.idx[q], t.idx[q + 1], t.idx[q + 2]]; n.set(nor[a * 3] + nor[b * 3] + nor[c * 3], nor[a * 3 + 1] + nor[b * 3 + 1] + nor[c * 3 + 1], nor[a * 3 + 2] + nor[b * 3 + 2] + nor[c * 3 + 2]);
    const side = axisOf([n.x, n.y, n.z]), part = t.part[q / 3], own = t.own[q / 3]; index.push(corner(a, part, own, side), corner(b, part, own, side), corner(c, part, own, side));
  }
  // the lamp on the crown, by which his nation is told at night
  const top = 0.998; const lamp = new THREE.OctahedronGeometry(fine ? 0.013 : 0.01), lp = lamp.attributes.position, ln = lamp.attributes.normal;
  for (let i = 0; i < lp.count; i++) { index.push(out.position.length / 3); out.position.push(lp.getX(i) - 0.004, lp.getY(i) + top, lp.getZ(i)); out.normal.push(ln.getX(i), ln.getY(i), ln.getZ(i)); out.joint.push(B.head, B.head, 0); out.color.push(0.2, 0.2, 0.2); out.surf.push(LAMP.team, 1.7); out.band.push(0, 0, 0, 0); out.skin.push(...onSkin([0, 0, 0], 1, 'paint', 0)); }
  const g = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['surf', 2], ['skin', 4], ['band', 4], ['joint', 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(out[name], size));
  g.setIndex(index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.2);
  return g;
}
