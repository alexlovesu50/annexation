// Builds the people of the hall: a head with brow, sockets, nose and jaw, hair in strands, a suit with lapels and cuffs, hands with fingers,
// shoes on their soles. Every corner knows the two bones that carry it (rig.ts). `fine`: 0 the leader, 1 the rows, 2 the balconies.
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { BIND, CHIN, HEAD, J } from './rig';

export type Part = 'skin' | 'hair' | 'cloth' | 'shirt' | 'tie' | 'leather' | 'sole' | 'metal' | 'eye';
type C3 = [number, number, number];
interface Corner { at: C3; j: C3; /** light and tint of the colour of its part */ c?: C3; uv?: [number, number] }
const mix = (a: number, b: number, k: number) => a + (b - a) * k, clamp = (x: number) => Math.max(0, Math.min(1, x)), ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
/** Soft patches, −1…1: nothing is of one colour all over. */
const patch = (x: number, y: number, z: number, k: number) => (Math.sin(x * k + 1.3 * Math.sin(y * k * 0.7)) + Math.sin(y * k * 1.3 + 1.7 * Math.sin(z * k * 0.9)) + Math.sin(z * k * 1.1 + 2.1 * Math.sin(x * k * 0.8))) / 3;
const bell = (x: number, s: number) => Math.exp(-0.5 * (x / s) ** 2);
/** A smooth line through points that are given by rising x. */
function curve(k: readonly (readonly number[])[], n: number, x: number): number {
  let i = 0; while (i < k.length - 2 && x > k[i + 1][0]) i++; const [a, b] = [k[i], k[i + 1]], t = clamp((x - a[0]) / (b[0] - a[0])), p = k[Math.max(0, i - 1)], q = k[Math.min(k.length - 1, i + 2)], h = b[0] - a[0];
  const ma = ((b[n] - p[n]) / (b[0] - p[0] || 1)) * h, mb = ((q[n] - a[n]) / (q[0] - a[0] || 1)) * h; return (2 * t ** 3 - 3 * t * t + 1) * a[n] + (t ** 3 - 2 * t * t + t) * ma + (3 * t * t - 2 * t ** 3) * b[n] + (t ** 3 - t * t) * mb;
}

class Maker {
  parts = new Map<Part, { pos: number[]; nor: number[]; uv: number[]; col: number[]; joint: number[]; idx: number[] }>();
  /** A sheet of `nu` by `nv` fields; `wrap`: it closes on itself along u. u × v points outwards. */
  sheet(part: Part, nu: number, nv: number, f: (u: number, v: number) => Corner, wrap = true, turn = false) {
    let g = this.parts.get(part); if (!g) this.parts.set(part, (g = { pos: [], nor: [], uv: [], col: [], joint: [], idx: [] }));
    const base = g.pos.length / 3, P: Vector3[] = [], w = nu + 1, I: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, c = f(wrap && i === nu ? 0 : u, j / nv); P.push(new Vector3(...c.at)); g.pos.push(...c.at); g.joint.push(...c.j); g.col.push(...(c.c ?? [1, 1, 1])); g.uv.push(...(c.uv ?? [u, j / nv])); if (wrap && i === nu) g.uv[g.uv.length - 2] += c.uv ? 1 : 0; }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; I.push(...(turn ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); }
    const N = P.map(() => new Vector3()), e = new Vector3(), h = new Vector3();
    for (let k = 0; k < I.length; k += 3) { const [a, b, c] = [I[k], I[k + 1], I[k + 2]]; e.subVectors(P[b], P[a]).cross(h.subVectors(P[c], P[a])); N[a].add(e); N[b].add(e); N[c].add(e); }
    if (wrap) for (let j = 0; j <= nv; j++) { const a = N[j * w], b = N[j * w + nu]; a.add(b); b.copy(a); }
    for (const end of [0, nv]) { const first = P[end * w]; if (P.slice(end * w, end * w + w).every((p) => p.distanceTo(first) < 1e-5)) { const sum = new Vector3(); for (let i = 0; i < w; i++) sum.add(N[end * w + i]); for (let i = 0; i < w; i++) N[end * w + i].copy(sum); } }   // a tip
    if (part === 'cloth' || part === 'skin') P.forEach((p, i) => { const k = (base + i) * 3, d = part === 'cloth' ? (1 + 0.09 * patch(p.x, p.y, p.z, 21)) * (p.y < 1.1 ? 0.82 + 0.18 * clamp(p.y / 1.1) : 1) : 1 + 0.035 * patch(p.x, p.y, p.z, 70); for (let q = 0; q < 3; q++) g.col[k + q] *= d; });
    for (const n of N) { n.normalize(); g.nor.push(n.x, n.y, n.z); } for (const i of I) g.idx.push(base + i);
  }
  /** A limb through rings that lie across it, closed at both ends. Ring: middle, half widths (sideways, ahead), bones, light. */
  limb(part: Part, seg: number, rings: { at: C3; x: number; z: number; j: C3; l?: number }[], opt: { dent?: (a: number, k: number) => number; square?: number } = {}) {
    const R = [{ ...rings[0], x: 0, z: 0 }, ...rings, { ...rings[rings.length - 1], x: 0, z: 0 }], n = R.length - 1, D = new Vector3(), S = new Vector3(), A = new Vector3(), e = opt.square ?? 1;
    const up = R[n].at[1] >= R[0].at[1];
    this.sheet(part, seg, n, (u, v) => {
      const k = Math.round(v * n), r = R[k], a = R[Math.max(1, k - 1)].at, b = R[Math.min(n - 1, k + 1)].at, th = u * Math.PI * 2, s = Math.sin(th), c = Math.cos(th);
      D.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (D.lengthSq() < 1e-12) D.set(0, 1, 0); D.normalize(); if (D.y < 0) D.negate(); S.set(1, 0, 0).addScaledVector(D, -D.x).normalize(); A.crossVectors(S, D); if (A.z < 0) A.negate();
      const w = opt.dent && r.x ? opt.dent(th, k - 1) : 1, x = Math.sign(s) * Math.abs(s) ** e * r.x * w, z = Math.sign(c) * Math.abs(c) ** e * r.z * w, l = r.l ?? 1;
      return { at: [r.at[0] + S.x * x + A.x * z, r.at[1] + S.y * x + A.y * z, r.at[2] + S.z * x + A.z * z], j: r.j, c: [l, l, l], uv: [u * 2, r.at[1] * 3] };
    }, true, !up);
  }
  /** A rounded lump. `shape` may bend it. */
  lump(part: Part, seg: number, at: C3, r: C3, j: C3, shape?: (p: Vector3) => void, l = 1) {
    const p = new Vector3(); this.sheet(part, seg, Math.max(3, seg >> 1), (u, v) => { const th = u * Math.PI * 2, ph = v * Math.PI, s = Math.sin(ph); p.set(Math.sin(th) * s, -Math.cos(ph), Math.cos(th) * s); shape?.(p); return { at: [at[0] + p.x * r[0], at[1] + p.y * r[1], at[2] + p.z * r[2]], j, c: [l, l, l] }; });
  }
  geometry(part: Part): BufferGeometry {
    const g = this.parts.get(part)!, b = new BufferGeometry(); for (const [n, a, s] of [['position', g.pos, 3], ['normal', g.nor, 3], ['uv', g.uv, 2], ['color', g.col, 3], ['joint', g.joint, 3]] as const) b.setAttribute(n, new Float32BufferAttribute(a, s));
    b.setIndex(g.idx); return b;
  }
}

// ---------- the head ----------
/** Height from chin to crown (0…1): half the width, how far ahead, how far back. */
const SKULL = [
  [0, 0.024, 0.058, -0.012], [0.05, 0.036, 0.0795, -0.022], [0.12, 0.0475, 0.0835, -0.036], [0.21, 0.057, 0.0845, -0.056], [0.33, 0.0645, 0.0845, -0.074], [0.43, 0.0695, 0.0835, -0.087], [0.52, 0.0725, 0.0835, -0.096], [0.6, 0.0742, 0.0865, -0.1005],
  [0.7, 0.0745, 0.0865, -0.1005], [0.8, 0.0705, 0.0775, -0.094], [0.88, 0.06, 0.0605, -0.0785], [0.94, 0.0445, 0.041, -0.056], [0.98, 0.027, 0.021, -0.033], [0.995, 0.0135, 0.008, -0.0175], [1, 0, -0.005, -0.005],
] as const;
const MID = -0.005;
/** A woman is being built: softer brow and jaw, smaller nose, fuller lips, a narrower trunk. Set by `build` for as long as it runs. */
let lady = false;
/** The bare skull without its features. */
function skull(th: number, h: number, grow = 0): C3 {
  const s = Math.sin(th), c = Math.cos(th), w = curve(SKULL, 1, h), f = curve(SKULL, 2, h), b = curve(SKULL, 3, h), e = 0.94, slim = lady ? 1 - 0.1 * ease((0.42 - h) / 0.34) - 0.015 : 1; grow *= Math.sqrt(clamp((1 - h) / 0.05));
  return [Math.sign(s) * Math.abs(s) ** e * (w * slim + grow), CHIN + h * HEAD, c > 0 ? MID + (f - MID + grow) * c ** e : MID - (MID - b + grow) * (-c) ** e];
}
const even = (v: number) => (v < 0.86 ? (v / 0.86) * 0.9 : 1 - 0.1 * (1 - (v - 0.86) / 0.14) ** 2);
/** More rows where there is more to see: mouth, nose and eyes. */
const DENSE = [[0, 0.14, 8], [0.14, 0.27, 30], [0.27, 0.62, 40], [0.62, 0.9, 14]].flatMap(([a, b, n]) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / n)).concat(Array.from({ length: 11 }, (_, i) => 1 - 0.1 * (1 - i / 10) ** 2)), rows = (v: number) => DENSE[Math.round(v * (DENSE.length - 1))];
/** A face: what stands out of the skull or lies in it, and how much light and blood each place has. */
export function face(th: number, h: number): Corner {
  const at = skull(th, h), x = at[0], ax = Math.abs(x), front = clamp(Math.cos(th) * 1.6); let z = 0, l = 1, red = 0;
  const b = (px: number, ph: number, sx: number, sh: number) => bell(ax - px, sx) * bell(h - ph, sh);
  // nose: a ridge that grows to its tip and ends at once below it, with its wings
  const down = clamp((0.545 - h) / 0.175), tip = mix(0.0045, 0.0185, down ** 1.35) * (lady ? 0.84 : 1), under = ease((h - 0.306) / 0.072), slim = mix(0.0064, 0.0108, down) * (lady ? 0.86 : 1), soft = lady ? 0.3 : 1, full = lady ? 1.1 : 1;
  z += tip * Math.exp(-((ax / slim) ** 1.55) * 0.62) * ease((0.6 - h) / 0.06) * under; z += 0.0065 * bell(ax, 0.0072) * bell(h - 0.368, 0.024); z += 0.007 * b(0.0122, 0.352, 0.0046, 0.02) * under;
  const socket = b(0.032, 0.503, 0.0175, 0.042); z -= 0.0102 * socket; z -= 0.004 * b(0.0165, 0.53, 0.006, 0.03);
  z += soft * (0.0052 * b(0.029, 0.592, 0.017, 0.024) + 0.0022 * b(0, 0.6, 0.012, 0.03)); z += 0.0062 * b(0.0465, 0.415, 0.014, 0.05); z -= 0.0042 * b(0.042, 0.25, 0.012, 0.055);
  const wide = clamp(1 - (ax / 0.0255) ** 2), lip = h - 0.011 * clamp(ax / 0.026) ** 2;   // the corners of the mouth turn up a little
   z += full * (0.0036 * bell(lip - 0.2285, 0.0135) * (1 - 0.25 * bell(ax, 0.003)) + 0.0046 * bell(lip - 0.1845, 0.016)) * wide; z -= 0.0034 * bell(lip - 0.2085, 0.0052) * clamp(1 - (ax / 0.028) ** 2);
  z -= 0.0045 * b(0, 0.143, 0.018, 0.016); z += 0.0045 * b(0, 0.07, 0.014, 0.034); z -= 0.0016 * bell(ax, 0.0028) * bell(h - 0.275, 0.03); z -= 0.0026 * bell(ax - (0.0225 + (0.34 - h) * 0.055), 0.0034) * bell(h - 0.29, 0.045) * soft;
  const lips = (bell(lip - 0.2285, 0.013) + bell(lip - 0.187, 0.017)) * wide * front, line = bell(lip - 0.2085, 0.0048) * clamp(1 - (ax / 0.027) ** 4) * front;
  l -= (lady ? 0.27 : 0.36) * socket * front + 0.26 * b(0.0078, 0.327, 0.0032, 0.007) * front + 0.14 * b(0, 0.145, 0.018, 0.016) * front + 0.1 * clamp((0.06 - h) / 0.06) + 0.12 * bell(ax - (0.0225 + (0.34 - h) * 0.055), 0.0034) * bell(h - 0.29, 0.045) * front * soft; l -= 0.72 * line;
  red = (lady ? 0.66 : 0.56) * clamp(lips * 1.4) + 0.13 * b(0.044, 0.38, 0.016, 0.06) * front + 0.14 * bell(ax, 0.012) * bell(h - 0.37, 0.035) * front;
  const jaw = ease((0.2085 - lip) / 0.006) * clamp(Math.cos(th) * 1.5 + 0.25) * ease((h + 0.1) / 0.1);
  return { at: [x, at[1], at[2] + z * front], j: jaw > 0 ? [J.head, J.jaw, jaw] : [J.head, J.head, 0], c: [l, l * (1 - red), l * (1 - red * 0.92)] };
}
function headOf(m: Maker, fine: number) {
  const [nu, nv] = [[104, DENSE.length - 1], [16, 12], [8, 6]][fine], near = fine === 0;
  // the corners crowd together in front, where the face is
  m.sheet('skin', nu, nv, (u, v) => { const th = (u - 0.5) * Math.PI * 2, t = near ? th - 0.52 * Math.sin(th) : th; return near ? face(t, rows(v)) : { at: skull(t, even(v)), j: [J.head, J.head, 0], c: [1, 1, 1] }; });
  if (fine === 1) { m.lump('skin', 6, [0, CHIN + 0.37 * HEAD, 0.09], [0.011, 0.02, 0.014], [J.head, J.head, 0]); }
  const thin = lady ? 0.86 : 1;
  m.limb('skin', [28, 10, 6][fine], [{ at: [0, 1.44, -0.014], x: 0.066, z: 0.06, j: [J.chest, J.chest, 0], l: 0.75 }, { at: [0, 1.485, -0.012], x: 0.053, z: 0.054, j: [J.chest, J.neck, 0.5], l: 0.72 }, { at: [0, 1.525, -0.009], x: 0.0515, z: 0.0535, j: [J.neck, J.neck, 0], l: 0.78 }, { at: [0, 1.57, -0.013], x: 0.0535, z: 0.056, j: [J.neck, J.head, 0.5], l: 0.68 }, { at: [0, 1.625, -0.022], x: 0.053, z: 0.05, j: [J.head, J.head, 0], l: 0.66 }].map((r) => ({ ...r, x: r.x * thin, z: r.z * thin, j: r.j as C3, at: r.at as C3 })));
  if (fine < 2) for (const k of [1, -1]) {   // ears: a shell with a rim
    m.sheet('skin', near ? 20 : 8, near ? 9 : 4, (u, v) => { const th = u * Math.PI * 2, r = Math.sin(Math.PI * clamp(v * 0.94)) ** 0.8, rim = near ? bell(v - 0.52, 0.16) * 0.004 - bell(v - 0.86, 0.2) * 0.006 : 0, y = Math.cos(th) * r * 0.0275 * (Math.cos(th) < 0 ? 0.92 : 1), z = Math.sin(th) * r * 0.015; return { at: [k * (0.0715 + 0.007 * v + rim + Math.max(0, -z) * 0.42), CHIN + 0.445 * HEAD + y, -0.008 + z + y * -0.16], j: [J.head, J.head, 0], c: [mix(1, 0.72, clamp((v - 0.7) * 3)), mix(0.86, 0.5, clamp((v - 0.7) * 3)), mix(0.82, 0.45, clamp((v - 0.7) * 3))] }; }, true, k < 0);
  }
  if (!near) return;
  for (const [k, E, L] of [[1, J.eyeL, J.lidL], [-1, J.eyeR, J.lidR]] as const) {
    const [ex, ey, ez] = [BIND.eye[0] * k, BIND.eye[1], BIND.eye[2] - 0.0016], r = 0.0138, iris = 0.42;
    m.sheet('eye', 28, 16, (u, v) => { const th = u * Math.PI * 2, a = v < 0.5 ? v * 2 * iris * 1.02 : iris + (v - 0.5) * 2 * 1.5, s = Math.sin(a), bulge = a < iris ? 0.0006 : 0, d = a / iris, c: C3 = d < 0.42 ? [0.012, 0.01, 0.01] : d < 1.01 ? [0.16 * mix(0.55, 1.1, d * d), 0.085 * mix(0.5, 1.1, d * d), 0.04] : [0.5, 0.45, 0.42].map((q) => q * (1 - 0.5 * clamp((a - iris) / 0.9))) as C3; return { at: [ex + Math.sin(th) * s * r, ey + Math.cos(th) * s * r, ez + Math.cos(a) * (r + bulge)], j: [E, E, 0], c }; });
    // lids: two shells round the ball; the upper one comes down in a blink
    const lid = (from: number, to: number, R: number, bone: number, l0: number) => m.sheet('skin', 18, lady ? 12 : 7, (u, v) => { const yaw = (u - 0.5) * 2.5, arch = from + (to - from) * v, e = mix(arch, -0.02 + Math.sign(arch) * 0.015, 0.96 * clamp(Math.abs(yaw) / 1.02) ** 2.3 * (1 - v) ** 3) , c = Math.cos(e), l = mix(lady && bone === L ? 0.03 : l0, 0.86, clamp(lady ? v * 3.4 - 0.12 : v * 3)); return { at: [ex + Math.sin(yaw) * c * R, ey + Math.sin(e) * R - Math.sin(yaw) * k * 0.0012, ez + Math.cos(yaw) * c * R], j: [bone, bone, 0], c: [l, l * 0.9, l * 0.87] }; }, false, to < from);
    lid(0.25, 1.45, r * 1.075, L, 0.16); lid(-0.29, -1.35, r * 1.05, J.head, 0.6);
    // the brow: short hairs along the bone
    m.sheet('hair', 14, 3, (u, v) => { const x = 0.0125 + u * 0.036, h = (lady ? 0.6 : 0.588) + (lady ? 0.034 : 0.024) * Math.sin(u * 2.3 + 0.25) - 0.014 * u, w = (lady ? 0.0085 : 0.0125) * (0.25 + 0.75 * Math.sin(Math.PI * Math.min(1, u * 0.78 + 0.22)) ** 0.8) * (v - 0.5) * 2, th = Math.asin(clamp(x / 0.0742)), q = face(k * th, h + w); return { at: [k * x, q.at[1], q.at[2] + 0.0016 * Math.sin(Math.PI * v) + 0.0004], j: [J.head, J.head, 0], c: [0.9, 0.9, 0.9], uv: [v * 0.1, u] }; }, false, k < 0);
  }
}

/** Hair to the chin with a parting at the side, in one piece from the crown to the tips; the ears lie under it. */
function bob(m: Maker) {
  const line = (th: number) => { const a = Math.abs(th + 0.08); return a < 0.5 ? 0.845 - 0.05 * (a / 0.5) ** 2 : a < 0.9 ? mix(0.795, 0.6, ease((a - 0.5) / 0.4)) : a < 1.12 ? mix(0.6, -0.02, ease((a - 0.9) / 0.22)) : mix(-0.02, -0.14, ease((a - 1.12) / 1.4)); };
  for (const inner of [false, true]) m.sheet(inner ? 'sole' : 'hair', 120, 40, (u, v) => {
    const th = (u - 0.5) * Math.PI * 2, s = Math.sin(th), c = Math.cos(th), h = 1 - (1 - line(th)) * (1 - v) ** 1.25, hang = ease((0.66 - h) / 0.5), tip = ease((0.16 - h) / 0.3), edge = ease(v / 0.05), part = bell(s * (1 - v) + 0.3, 0.05) * ease((h - 0.72) / 0.12) * (c > -0.2 ? 1 : 0.3);
    const lock = 0.0013 * Math.sin(th * 31 + h * 5) + 0.0008 * Math.sin(th * 67 - h * 9), grow = edge * (0.0125 + 0.011 * hang + 0.005 * bell(h - 0.72, 0.16) + lock - part * 0.006) + 0.001 - (inner ? 0.0035 : 0), p = skull(th, Math.min(1, Math.max(h, 0.56)), grow), in0 = 1 - 0.13 * tip;
    const l = (inner ? 0.07 : 1) * (1 - 0.4 * part) * mix(0.8, 1, edge) * (1 - 0.22 * tip) * (1 + 0.1 * Math.sin(th * 47 + h * 6));
    return { at: [p[0] * in0, CHIN + h * HEAD + edge * 0.013 * ease((h - 0.72) / 0.28), p[2] * in0 - 0.006 * hang], j: [J.head, J.head, 0], c: [l, l, l], uv: [u * 7, h * 1.3] };
  }, true, inner);
}
/** Hair: how it lies. 0 short with a parting, 1 long, 2 up in a knot, 3 cropped. */
export type Cut = 0 | 1 | 2 | 3;
function hairOf(m: Maker, cut: Cut, fine: number) {
  if (lady && !fine) return bob(m);
  const [nu, nv] = [[96, 30], [18, 8], [8, 4]][fine];
  /** Where it begins, by the way round the head: high over the brow, down before the ears, low on the neck. */
  const line = (th: number) => { const a = Math.abs(th); const front = 0.815 - 0.03 * bell(a - 0.62, 0.2) * -1; return a < 0.85 ? front : a < 1.22 ? mix(front, cut ? 0.5 : 0.53, ease((a - 0.85) / 0.37)) : a < 1.5 ? mix(cut ? 0.5 : 0.53, 0.6, ease((a - 1.22) / 0.14)) : a < 1.86 ? 0.6 : mix(0.6, cut === 1 ? 0.3 : 0.2, ease((a - 1.86) / 0.5)); };
  m.sheet('hair', nu, nv, (u, v) => {
    const th = (u - 0.5) * Math.PI * 2, h0 = line(th), h = v < 0.001 ? h0 : 1 - (1 - h0) * (1 - v) ** 1.35, a = Math.abs(th), top = ease((h - 0.55) / 0.35), side = clamp(1 - top);
    const part = cut === 0 || cut === 3 ? bell(Math.sin(th) * (1 - v) + 0.34, 0.07) * top : 0, thick = (cut === 3 ? 0.006 : cut === 1 ? 0.016 : 0.0125) * mix(cut ? 0.9 : 0.45, cut === 1 ? 1.25 : 1.2 - 0.5 * clamp(Math.cos(th) * 1.5), top) + (cut === 0 ? 0.006 * clamp(Math.cos(th)) * top * (1 - v * 0.6) * (Math.sin(th) > -0.34 ? 1 : 0.55) : 0);
    const edge = ease(v / (Math.abs(th) < 1 && !fine ? 0.2 : 0.12)), wave = fine ? 0 : 0.0011 * Math.sin(th * 37 + h * 22) + 0.0009 * Math.sin(th * 71 - h * 31), p = skull(th, Math.min(1, h), edge * (thick + wave - part * 0.007) + 0.0008), l = mix(0.55, 1, edge) * (1 - 0.35 * part) * (fine ? 1 : 1 + 0.16 * Math.sin(th * 53 + h * 9));
    return { at: [p[0], p[1] + edge * thick * ease((h - 0.75) / 0.25) * 1.1, p[2] + (a < 0.9 ? 0.001 : 0)], j: [J.head, J.head, 0], c: [l, l, l], uv: [u * 7, h * 1.3] };
  });
  if (cut === 1) m.sheet('hair', fine ? 14 : 60, fine ? 5 : 16, (u, v) => {   // down to the shoulders, open in front
    const th = Math.PI + (u - 0.5) * 3.9, s = Math.sin(th), c = Math.cos(th), y = CHIN + HEAD * mix(0.62, -0.42, v), w = 0.088 + 0.012 * Math.sin(v * 2.6) - 0.01 * v, l = mix(1, 0.72, v) * (fine ? 1 : 1 + 0.15 * Math.sin(th * 41)), b = clamp((v - 0.4) * 1.6);
    return { at: [s * w, y, -0.008 + c * (0.112 + 0.004 * Math.sin(v * 3)) - 0.012 * v], j: [J.head, J.chest, b * 0.7], c: [l, l, l], uv: [u * 6, v * 1.4] };
  }, false, true);
  if (cut === 2) m.lump('hair', [26, 9, 5][fine], [0, CHIN + 0.86 * HEAD, -0.108], [0.042, 0.039, 0.036], [J.head, J.head, 0], undefined, 0.92);
}

// ---------- the body ----------
/** Height: half the width, how far ahead, how far back. The coat from its hem to the collar. */
const COAT = [[0.79, 0.176, 0.122, -0.128], [0.88, 0.178, 0.125, -0.134], [0.98, 0.166, 0.117, -0.115], [1.07, 0.157, 0.113, -0.098], [1.17, 0.166, 0.121, -0.104], [1.27, 0.183, 0.128, -0.118], [1.35, 0.19, 0.122, -0.123], [1.41, 0.196, 0.106, -0.114], [1.442, 0.181, 0.086, -0.099], [1.472, 0.13, 0.066, -0.085], [1.492, 0.071, 0.052, -0.074]] as const;
/** The coat as it is cut for who wears it. */
const cutOf = (i: number, y: number) => { const v = curve(COAT, i, y); return !lady ? v : i === 1 ? v * (0.93 - 0.11 * bell(y - 1.1, 0.085)) : i === 2 ? v * (0.95 - 0.1 * bell(y - 1.08, 0.07)) + 0.02 * bell(y - 1.285, 0.055) : v * 0.93; };
const trunk = (y: number): C3 => (y < 1.0 ? [J.hips, J.spine, ease((y - 0.92) / 0.14)] : y < 1.14 ? [J.spine, J.chest, ease((y - 1.06) / 0.14) * 0.5] : [J.spine, J.chest, mix(0.5, 1, ease((y - 1.14) / 0.1))]);
function coat(x: number, y: number, back = false): number { const w = cutOf(1, y), f = cutOf(back ? 3 : 2, y), k = Math.max(0, 1 - Math.abs(x / w) ** 2.5) ** 0.44; return f * k; }

export function build(fine: 0 | 1 | 2, cut: Cut, woman = false): Maker { lady = woman; try { const m = made(fine, cut); if (!fine) dim(m); return m; } finally { lady = false; } }
/** Hands lie right under the lamps: a little darker than the face, or they look like gloves. */
function dim(m: Maker) { const g = m.parts.get('skin')!; for (let i = 0; i < g.joint.length; i += 3) if (g.joint[i] === J.handL || g.joint[i] === J.handR) for (let q = 0; q < 3; q++) g.col[i + q] *= 0.68; }
function made(fine: 0 | 1 | 2, cut: Cut): Maker {
  const m = new Maker(), near = fine === 0, S = [44, 12, 7][fine]; headOf(m, fine); hairOf(m, cut, fine);
  // the coat, with a seam down its back and folds at the waist
  const n = [34, 9, 4][fine], low = fine === 2 ? 1.0 : 0.79;
  m.sheet('cloth', S, n + 1, (u, v) => { const k = Math.min(n, Math.round(v * (n + 1))), th = (u - 0.5) * Math.PI * 2, y0 = mix(low, 1.492, k / n), last = v === 1 ? 0.86 : 1, y = y0, s = Math.sin(th), c = Math.cos(th), w = cutOf(1, y), f = cutOf(c > 0 ? 2 : 3, y), e = 0.86, fold = near ? 1 + 0.008 * Math.sin(y * 95 + s * 5) * bell(y - 1.05, 0.05) * Math.abs(s) - 0.018 * bell(s, 0.035) * (c < 0 ? 1 : 0) : 1, l = 1 - 0.28 * clamp((Math.abs(s) - 0.75) * 4) * clamp((1.34 - y) * 8) * 0.8;
    return { at: [Math.sign(s) * Math.abs(s) ** e * w * fold * last, y - 0.05 * clamp((y - 1.42) / 0.07) * clamp(c * 1.4), Math.abs(f) * Math.sign(c) * Math.abs(c) ** e * fold * last], j: trunk(y), c: [l, l, l], uv: [u * 6, y * 4] }; });
  // trousers and shoes, each shoe on its sole
  if (fine < 2) for (const k of [1, -1]) {
    const x = k * BIND.hip[0], T = k > 0 ? J.thighL : J.thighR, H = k > 0 ? J.shinL : J.shinR, F = k > 0 ? J.footL : J.footR, seg = near ? 24 : 8;
    m.limb('cloth', seg, [{ at: [x * 0.9, 0.95, 0], x: 0.07, z: 0.09, j: [J.hips, T, 0.3], l: 0.8 }, { at: [x, 0.84, 0], x: 0.078, z: 0.092, j: [J.hips, T, 0.8], l: 0.8 }, { at: [x, 0.66, 0.002], x: 0.076, z: 0.085, j: [T, T, 0], l: 0.85 }, { at: [x, 0.52, 0.004], x: 0.063, z: 0.07, j: [T, H, 0.2], l: 0.85 }, { at: [x, 0.455, 0.002], x: 0.061, z: 0.067, j: [T, H, 0.8], l: 0.85 }, { at: [x, 0.28, -0.006], x: 0.06, z: 0.066, j: [H, H, 0], l: 0.8 }, { at: [x, 0.075, 0], x: 0.054, z: 0.066, j: [H, H, 0], l: 0.7 }]);
    m.lump('leather', near ? 22 : 8, [x + k * 0.006, 0.052, 0.062], [0.046, 0.042, 0.142], [F, F, 0], (p) => { if (p.y < -0.3) p.y = -0.3; p.y *= 1 - 0.42 * clamp(p.z + 0.1); p.x *= 1 - 0.1 * clamp(-p.z); });
    if (near) m.sheet('sole', 26, 3, (u, v) => { const th = u * Math.PI * 2, r = v < 0.1 || v > 0.9 ? 0.93 : 1; return { at: [x + k * 0.006 + Math.sin(th) * 0.0485 * r, v * 0.03 + 0.008, 0.062 + Math.cos(th) * 0.147 * r], j: [F, F, 0] }; });
  }
  // sleeves, cuffs, hands
  for (const k of [1, -1]) {
    const A = k > 0 ? J.armL : J.armR, F = k > 0 ? J.foreL : J.foreR, H = k > 0 ? J.handL : J.handR, sh = BIND.shoulder, on = (l: number): C3 => [k * (sh[0] + BIND.arm[0] * l), sh[1] + BIND.arm[1] * l, sh[2]], U = BIND.upper, E = U + BIND.fore, seg = [30, 9, 5][fine];
    const arm = lady ? 0.88 : 1, ring = (l: number, x: number, z: number, j: C3, li = 1) => ({ at: on(l), x: x * arm, z: z * arm, j, l: li });
    const fold = near ? (a: number, i: number) => 1 + (i > 5 && i < 12 ? 0.03 : 0.008) * Math.sin(a * 2 + i * 2.3) : undefined;
    m.limb('cloth', seg, near
      ? [ring(-0.04, 0.022, 0.036, [J.chest, A, 0.1]), ring(-0.026, 0.042, 0.054, [J.chest, A, 0.25]), ring(0, 0.058, 0.067, [J.chest, A, 0.5]), ring(0.045, 0.061, 0.068, [J.chest, A, 0.85]), ring(0.1, 0.06, 0.066, [A, A, 0]), ring(0.17, 0.056, 0.061, [A, A, 0]), ring(0.22, 0.055, 0.059, [A, A, 0]), ring(U - 0.035, 0.054, 0.057, [A, F, 0.15]), ring(U - 0.012, 0.053, 0.056, [A, F, 0.4]), ring(U + 0.012, 0.0525, 0.055, [A, F, 0.6]), ring(U + 0.035, 0.0515, 0.053, [A, F, 0.85]), ring(U + 0.08, 0.05, 0.051, [F, F, 0]), ring(U + 0.15, 0.045, 0.046, [F, F, 0]), ring(E - 0.035, 0.0405, 0.042, [F, F, 0]), ring(E - 0.022, 0.0405, 0.042, [F, F, 0]), ring(E - 0.021, 0.036, 0.037, [F, F, 0], 0.4)]
      : [ring(-0.035, 0.044, 0.056, [J.chest, A, 0.25]), ring(0.02, 0.06, 0.067, [J.chest, A, 0.7]), ring(0.15, 0.057, 0.061, [A, A, 0]), ring(U, 0.053, 0.056, [A, F, 0.5]), ring(U + 0.1, 0.049, 0.05, [F, F, 0]), ring(E - 0.02, 0.041, 0.042, [F, F, 0])], { dent: fold });
    if (fine < 2) m.limb('shirt', near ? 24 : 6, [ring(E - 0.04, 0.033, 0.034, [F, F, 0]), ring(E - 0.006, 0.0335, 0.0345, [F, F, 0]), ring(E - 0.005, 0.03, 0.031, [F, F, 0], 0.6)]);
    // the hand in the line of the arm: thin across (x), broad along z, the thumb ahead
    const hand = (l: number, z: number, x = 0): C3 => { const p = on(E + l); return [p[0] + x * -k, p[1], p[2] + z]; }, j: C3 = [H, H, 0];
    if (!near) { m.limb('skin', fine === 1 ? 6 : 4, [{ at: on(E - 0.01), x: 0.021, z: 0.026, j }, { at: hand(0.05, 0.002), x: 0.017, z: 0.041, j }, { at: hand(0.1, 0), x: 0.014, z: 0.039, j }, { at: hand(0.172, 0), x: 0.009, z: 0.024, j }]); if (fine === 1) m.limb('skin', 4, [{ at: hand(0.03, 0.03), x: 0.011, z: 0.011, j }, { at: hand(0.085, 0.058, 0.01), x: 0.009, z: 0.009, j }]); continue; }
    m.limb('skin', 24, [{ at: on(E - 0.03), x: 0.022, z: 0.027, j: [F, H, 0.5], l: 0.8 }, { at: hand(0, 0), x: 0.0205, z: 0.0265, j, l: 0.95 }, { at: hand(0.03, 0.002), x: 0.0195, z: 0.036, j }, { at: hand(0.06, 0.001), x: 0.0175, z: 0.0405, j }, { at: hand(0.088, 0), x: 0.0145, z: 0.0405, j }, { at: hand(0.098, 0), x: 0.01, z: 0.037, j }], { square: 0.8 });
    [[0.0295, 0.072, 0.0092], [0.0102, 0.081, 0.0097], [-0.0092, 0.075, 0.0092], [-0.0275, 0.058, 0.008]].forEach(([z, l, r], i) => { const c = 0.004 + i * 0.0022, f = (q: number) => hand(0.086 + l * q, z * (1 + q * 0.1), c * 3.2 * q * q); m.limb('skin', 10, [0, 0.14, 0.42, 0.5, 0.76, 0.92, 0.985].map((q, n2) => ({ at: f(q), x: r * [1, 1, 0.95, 1, 0.9, 0.78, 0.45][n2], z: r * [1, 1, 0.94, 1, 0.9, 0.8, 0.45][n2], j, l: n2 === 0 ? 0.75 : 1 }))); m.lump('skin', 7, [f(0.9)[0] + k * r * 0.62, f(0.9)[1], f(0.9)[2]], [0.0022, 0.0062, r * 0.62], j, undefined, 1.16); });
    m.limb('skin', 12, [{ at: hand(0.012, 0.02, 0.004), x: 0.014, z: 0.014, j }, { at: hand(0.038, 0.041, 0.008), x: 0.0135, z: 0.0135, j }, { at: hand(0.064, 0.055, 0.011), x: 0.0112, z: 0.0112, j }, { at: hand(0.088, 0.063, 0.013), x: 0.0102, z: 0.0102, j }, { at: hand(0.101, 0.066, 0.014), x: 0.006, z: 0.006, j }]);
  }
  if (fine === 2) return m;
  // the collar of the shirt round the neck; a woman wears a blouse without one, in the nation's colour
  if (!lady) m.sheet('shirt', near ? 40 : 10, near ? 5 : 2, (u, v) => { const th = (u - 0.5) * Math.PI * 2, r = mix(0.0665, 0.0585, Math.min(1, v * 2)) + (v > 0.79 ? -0.003 : 0), y = mix(1.452, 1.526, Math.min(1, v * 1.25)) - 0.018 * clamp(Math.cos(th)) ** 2 + 0.006 * clamp(-Math.cos(th)); return { at: [Math.sin(th) * r, y, -0.012 + Math.cos(th) * r * 1.0], j: [J.chest, J.neck, 0.3 * v], c: [1, 1, 1] }; });
  if (!near) return m;
  // what shows between the lapels: shirt and tie, each a hair's breadth in front of the other
  const V = (y: number) => 0.062 * clamp((y - 1.15) / 0.32) ** 0.9, on = (x: number, y: number, lift: number): C3 => [x, y, coat(x, y) + lift];
  m.sheet(lady ? 'tie' : 'shirt', 12, 18, (u, v) => { const y = lady ? mix(1.15, 1.452 - 0.012 * (1 - (2 * u - 1) ** 2), v) : mix(1.15, 1.486, v), x = (u - 0.5) * 2 * (V(y) + 0.004) * (1 - 0.5 * clamp((y - 1.435) / 0.045)); return { at: on(x, y, 0.0022), j: trunk(y), c: [1, 1, 1].map((q) => q * (1 - 0.3 * bell(Math.abs(x) - V(y), 0.006))) as C3 }; }, false);
  if (lady) m.sheet('metal', 60, 7, (u, v) => { const th = u * Math.PI * 2, a = v * Math.PI * 2, c = Math.cos(th), r = 0.0605 + 0.0021 * Math.cos(a), y = 1.474 - 0.021 * clamp(c) ** 1.5 + 0.008 * clamp(-c) + 0.0021 * Math.sin(a); return { at: [Math.sin(th) * r, y, -0.011 + c * (r + 0.006 * clamp(c))], j: [J.chest, J.neck, 0.15] }; });   // a thin chain
  else m.sheet('tie', 8, 26, (u, v) => { const y = mix(1.145, 1.462, v), w = mix(0.034, 0.0145, v ** 0.7), x = (u - 0.5) * 2 * w, r = 1 - (2 * u - 1) ** 2; return { at: on(x, y, 0.0045 + 0.0055 * r ** 0.5), j: trunk(y), uv: [u * 0.5, v * 4], c: [1, 1, 1].map(() => 0.72 + 0.28 * r) as C3 }; }, false);
  if (!lady) m.lump('tie', 14, [0, 1.474, coat(0, 1.474) + 0.006], [0.0185, 0.0185, 0.0095], [J.chest, J.chest, 0], (p) => { p.x *= 0.78 + 0.28 * p.y; });
  for (const k of [1, -1]) {
    // collar leaf, lapel with its notch, a button, the breast pocket
    if (!lady) m.sheet('shirt', 6, 5, (u, v) => { const x = mix(0.007, 0.043, u), y = 1.492 + 0.016 * u - v * mix(0.046, 0.012, u); return { at: [k * x, y, coat(x, Math.min(1.47, y)) + mix(0.012, 0.018, u) + 0.004 * Math.sin(v * 3) - 0.018 * u * u], j: [J.chest, J.chest, 0] }; }, false, k > 0);
    m.sheet('cloth', 8, 30, (u, v) => { const y = mix(1.135, 1.455, v), notch = v > 0.8 ? mix(1, 0.62, clamp((0.05 - Math.abs(v - 0.86)) * 22)) : 1, w = mix(0.006, 0.058, ease(v / 0.72)) * notch, x = V(y) - 0.003 + u * w, roll = Math.sin(Math.PI * Math.min(1, u * 1.1)); return { at: on(k * x, y, 0.0042 + 0.004 * ease((v - 0.75) * 4) + 0.0058 * roll * ease(v * 5) + (u === 1 ? -0.0025 : 0)), j: trunk(y), c: [1, 1, 1].map(() => mix(0.72, 1.16, roll)) as C3, uv: [u, y * 4] }; }, false, k < 0);
  }
  m.lump('leather', 12, [0.006, 1.115, coat(0, 1.115) + 0.003], [0.0095, 0.0095, 0.0035], [J.spine, J.chest, 0.4]); m.lump('leather', 12, [0.007, 1.01, coat(0, 1.01) + 0.003], [0.0095, 0.0095, 0.0035], [J.hips, J.spine, 0.8]);
  m.sheet('cloth', 8, 3, (u, v) => { const x = mix(0.085, 0.14, u), y = 1.318 + v * 0.016 + u * 0.006; return { at: on(x, y, v > 0.1 && v < 0.9 ? 0.0035 : 0.0008), j: trunk(y), c: [0.8, 0.8, 0.8] }; }, false); m.sheet('shirt', 8, 3, (u, v) => { const x = mix(0.09, 0.135, u), y = 1.332 + v * mix(0.016, 0.01, Math.abs(u - 0.35)) + u * 0.006; return { at: on(x, y, 0.0025 + 0.002 * Math.sin(v * 3)), j: trunk(y) }; }, false);
  m.lump('metal', 14, [-0.088, 1.372, coat(0.088, 1.372) + 0.0115], [0.0085, 0.0085, 0.0025], [J.chest, J.chest, 0]);   // the pin on the lapel
  { const p = BIND.shoulder, l = BIND.upper + BIND.fore - 0.008; m.limb('metal', 20, [0, 0.011].map((d) => ({ at: [p[0] + BIND.arm[0] * (l + d), p[1] + BIND.arm[1] * (l + d), p[2]] as C3, x: 0.0262, z: 0.0305, j: [J.foreL, J.handL, 0.5] as C3 }))); }   // a watch
  return m;
}
/** All parts in one, for hundreds of people in one call: `slot` says whose colour a corner has. */
export const SLOT: Record<Part, number> = { skin: 0, hair: 1, cloth: 2, shirt: 3, tie: 3, leather: 4, sole: 4, metal: 4, eye: 4 };
export function whole(m: Maker): BufferGeometry {
  const o = { position: [] as number[], normal: [] as number[], uv: [] as number[], color: [] as number[], joint: [] as number[], slot: [] as number[] }, idx: number[] = [];
  for (const [part, g] of m.parts) { const base = o.position.length / 3; for (const [a, b] of [[o.position, g.pos], [o.normal, g.nor], [o.uv, g.uv], [o.color, g.col], [o.joint, g.joint]]) for (const x of b) a.push(x); for (let i = 0; i < g.pos.length / 3; i++) o.slot.push(SLOT[part]); for (const i of g.idx) idx.push(base + i); }
  const b = new BufferGeometry(); for (const [n, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['joint', 3], ['slot', 1]] as const) b.setAttribute(n, new Float32BufferAttribute(o[n], s)); b.setIndex(idx); return b;
}
