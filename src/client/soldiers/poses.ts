// From the state of a man (fsm.ts) to the joints of his body. A pose is a row of numbers: how the hips and the chest
// lean, where the feet stand, how the rifle is held. Rows can be mixed in any share, so one stance flows into the next;
// only then are knees and elbows bent so that the feet stay on the ground and the hands on the rifle. No three.js here.
// Lengths in heights of a man; x ahead, y up, z to his right.
import type { Man } from './fsm';

export const BONES = 15;
export const B = { hips: 0, waist: 1, chest: 2, head: 3, thighL: 4, shinL: 5, footL: 6, thighR: 7, shinR: 8, footR: 9, armL: 10, foreL: 11, armR: 12, foreR: 13, rifle: 14 } as const;
type V = [number, number, number];
/** The body as it is modelled (body.ts): standing, arms held a little away. */
const ARM_OUT = 0.6;
export const BIND = {
  hips: [0, 0.53, 0] as V, waist: [0, 0.6, 0] as V, chest: [0, 0.7, 0] as V, neck: [0, 0.832, 0] as V,
  hip: [0, 0.515, 0.052] as V, shoulder: [0, 0.795, 0.112] as V, thigh: 0.238, shin: 0.232, upper: 0.155, fore: 0.172, ankle: 0.045,
  armDir: [0, -Math.cos(ARM_OUT), Math.sin(ARM_OUT)] as V,
  /** Pistol grip, fore-end and muzzle along the rifle. */
  hold: 0.155, muzzle: 0.35,
};

// ---------- poses ----------
const KEYS = [
  'x', 'y', 'z', 'lean', 'tip', 'turn',               // the hips: place, bent forward, tilted to the right, turned to the right
  'bend', 'chest', 'twist',                           // bent forward at the waist and the chest, the chest turned to the right
  'nod', 'look', 'cock',                              // the head, against the ground: down, right, tilted
  'lx', 'ly', 'lz', 'lp', 'lt', 'rx', 'ry', 'rz', 'rp', 'rt',   // ankles, toes down, toes out
  'kl', 'kr',                                         // where the knees point: to the right of straight ahead
  'gx', 'gy', 'gz', 'gp', 'gw', 'gr',                 // the grip of the rifle, from the right shoulder; muzzle up, right, rolled
  'el', 'er', 'flat',                                 // elbows out; how much of him lies along the ground
] as const;
type Key = (typeof KEYS)[number];
const K = Object.fromEntries(KEYS.map((k, i) => [k, i])) as Record<Key, number>, N = KEYS.length;
type Pose = Float32Array;
const pose = (p: Partial<Record<Key, number>>, from?: Pose): Pose => { const a = from ? from.slice() : new Float32Array(N); for (const k in p) a[K[k as Key]] = p[k as Key]!; return a; };

/** On his feet, the rifle at the shoulder. */
const AIM_UP = pose({ x: 0, y: 0.5, lean: 0.1, turn: 0.35, bend: 0.06, chest: 0.06, twist: 0.3, nod: 0.2, look: 0, cock: 0.26, lx: 0.13, ly: 0.045, lz: -0.07, lt: 0.05, rx: -0.13, ry: 0.045, rz: 0.08, rt: 0.6,
  kl: 0.1, kr: 0.5, gx: 0.15, gy: 0.034, gz: -0.05, gp: 0, gw: 0, el: 0.3, er: 0.85 });
/** Marching, the rifle across the chest with the muzzle low. */
const CARRY = pose({ x: 0, y: 0.503, lean: 0.07, bend: 0.03, nod: 0.05, lx: 0, ly: 0.045, lz: -0.055, lt: -0.08, rx: 0, ry: 0.045, rz: 0.055, rt: 0.08, kl: -0.05, kr: 0.05, gx: 0.085, gy: -0.115, gz: -0.05, gp: -0.55, gw: -0.68, gr: 0.1, el: 0.5, er: 0.6 });
/** At a run, bent forward, the rifle low in both hands. */
const RUSH = pose({ y: 0.475, lean: 0.36, bend: 0.12, chest: 0.05, twist: 0.12, nod: 0.02, gx: 0.115, gy: -0.165, gz: -0.045, gp: 0.02, gw: -0.32, gr: 0.05, el: 0.35, er: 0.7 }, CARRY);
/** On the right knee, the rifle at the shoulder. */
const KNEE = pose({ x: -0.02, y: 0.3, lean: 0.12, turn: 0.4, bend: 0.12, chest: 0.05, twist: 0.32, nod: 0.2, cock: 0.27, lx: 0.2, ly: 0.045, lz: -0.09, lt: -0.1, rx: -0.2, ry: 0.075, rz: 0.075, rp: 1.25, rt: 0.15,
  kl: -0.1, kr: 0.45, gx: 0.15, gy: 0.034, gz: -0.05, el: 0.1, er: 0.7 });
/** Down on his heel behind a bank, head and rifle just over it. */
const CROUCH = pose({ x: -0.05, y: 0.195, lean: 0.4, bend: 0.22, chest: 0.05, twist: 0.3, nod: 0.2, cock: 0.27, lx: 0.16, lz: -0.12, rx: -0.2, ry: 0.07, kl: -0.35, kr: 0.6, el: 0.3 }, KNEE);
/** Flat behind the rifle, propped on the elbows. */
const FLAT = pose({ x: -0.12, y: 0.075, lean: 1.4, turn: 0.1, bend: -0.2, chest: -0.22, twist: 0.05, nod: 0.1, cock: 0.12, lx: -0.58, ly: 0.05, lz: -0.13, lp: 2.75, lt: -0.5, rx: -0.57, ry: 0.05, rz: 0.17, rp: 2.75, rt: 0.5,
  kl: -0.3, kr: 0.3, gx: 0.15, gy: 0.005, gz: -0.045, el: 0.5, er: 0.9, flat: 1 });
/** Heads down: pressed to the ground, or curled up behind the bank. */
const PINNED = pose({ y: 0.062, lean: 1.52, bend: -0.03, chest: 0.02, nod: 1.0, cock: 0.35, lx: -0.52, lz: -0.16, rx: -0.47, rz: 0.2, kl: -3, kr: 3, gx: 0.13, gy: -0.035, gz: -0.06, gp: 0.03, gw: -0.1, el: 0.9, er: 1 }, FLAT);
const CURLED = pose({ x: -0.03, y: 0.19, lean: 0.6, turn: 0.2, bend: 0.34, chest: 0.26, twist: 0.1, nod: 1.0, cock: 0.1, gx: 0.06, gy: -0.13, gz: -0.08, gp: 0.95, gw: -0.35, el: 0.2, er: 0.3 }, CROUCH);
/** Lying where he fell. */
const FALLEN = pose({ x: -0.06, y: 0.065, lean: 1.5, tip: 0.28, turn: 0.3, bend: 0.02, chest: 0.04, twist: -0.15, nod: 1.45, look: 0.7, cock: 0.3, lx: -0.46, lz: -0.2, rx: -0.34, rz: 0.24, kl: -3, kr: 3, gx: 0.19, gy: -0.045, gz: 0.1, gp: 0.02, gw: 0.55, gr: 1.4, el: 1, er: 1 }, FLAT);
const LEVELS = [AIM_UP, KNEE, CROUCH, FLAT];

const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
const mix = (a: Pose, b: Pose, w: number) => { if (w > 0) for (let i = 0; i < N; i++) a[i] += (b[i] - a[i]) * w; };
const TAU = Math.PI * 2, at = new Float32Array(N), pin = new Float32Array(N);

/** One foot in its stride: `f` 0…1 round the cycle, on the ground for the first `down` of it. Ahead, up, toes down. */
function foot(f: number, down: number, long: number, lift: number): V {
  if (f < down) { const t = f / down; return [long * (0.5 - t), 0, t < 0.12 ? -0.3 * (1 - t / 0.12) : t > 0.7 ? 0.75 * ((t - 0.7) / 0.3) ** 2 : 0]; }
  const t = (f - down) / (1 - down), s = smooth(t);
  return [long * (s - 0.5), lift * Math.sin(Math.PI * Math.min(1, t * 1.12)), 0.75 * (1 - t) ** 1.5 + lift * 5 * Math.sin(Math.PI * t) * (1 - t) - 0.3 * t * t];
}

/** The mixture of poses a man is in now. */
export function mixed(m: Man): Pose {
  const s = Math.max(0, Math.min(3, m.stance)), k = Math.min(2, Math.floor(s));
  at.set(LEVELS[k]); mix(at, LEVELS[k + 1], smooth(s - k));
  const up = 1 - smooth(s);                                              // the share of him that is on his feet
  const carry = (1 - smooth(m.aim)) * up; mix(at, CARRY, carry);
  const run = smooth(m.run) * up; mix(at, RUSH, run * (1 - 0.4 * smooth(m.aim)));
  const walk = smooth(m.walk) * up;
  if (walk > 0.001) {
    const down = 0.6 - 0.22 * run, long = m.stride * down, lift = 0.055 + 0.13 * run, l = foot(m.phase, down, long, lift), r = foot((m.phase + 0.5) % 1, down, long, lift), a = m.phase * TAU;
    // while he fires on the move his feet follow the ground, not the blade of his stance
    for (const [f, x, y, z, p, side] of [[l, K.lx, K.ly, K.lz, K.lp, -1], [r, K.rx, K.ry, K.rz, K.rp, 1]] as const) {
      at[x] += (f[0] - 0.015 - at[x]) * walk; at[y] += (0.045 + f[1] + Math.max(0, f[2]) * 0.055 - at[y]) * walk; at[z] += (side * (0.05 - 0.02 * run) - at[z]) * walk; at[p] += (f[2] - at[p]) * walk;
    }
    const bob = (0.011 + 0.017 * run) * walk;
    at[K.y] += bob * Math.cos(2 * a - 0.5 * TAU * down) - (0.012 + 0.015 * run) * walk; at[K.z] -= 0.013 * Math.sin(a) * walk * (1 - run); at[K.tip] -= 0.035 * Math.sin(a) * walk;
    const swing = (0.1 + 0.12 * run) * walk * Math.cos(a); at[K.turn] += swing; at[K.twist] -= swing * 1.7;
    at[K.gy] += bob * 0.7 * Math.sin(2 * a); at[K.gw] += swing * 0.5; at[K.gp] += 0.03 * walk * Math.sin(2 * a + 1);
  }
  const stoop = smooth(m.stoop) * up; if (stoop > 0) { at[K.y] -= 0.075 * stoop; at[K.lean] += 0.2 * stoop; at[K.bend] += 0.12 * stoop; at[K.gp] += 0.25 * stoop; at[K.nod] -= 0.05 * stoop; }

  const down = smooth(m.pin);
  if (down > 0) { pin.set(CURLED); mix(pin, PINNED, smooth(s - 2)); mix(at, pin, down * smooth(s / 2 + 0.25)); at[K.nod] += 0.5 * down * up; at[K.bend] += 0.3 * down * up; }
  if (m.fall > 0) mix(at, FALLEN, smooth(m.fall));

  // breath, eyes that wander along the front with the rifle a little behind them, and the kick of a shot
  const live = 1 - smooth(m.fall), calm = live * (1 - 0.6 * down), b = Math.sin(m.breath);
  at[K.chest] += b * (0.012 + 0.02 * run) * live; at[K.gy] += b * 0.0022 * live; at[K.gp] += b * 0.007 * calm; at[K.y] += b * 0.0012 * live;
  const eyes = m.look * calm * (1 - 0.35 * smooth(s - 2)), late = m.trail * calm * (1 - 0.35 * smooth(s - 2)); at[K.look] += eyes; at[K.twist] += late * 0.3; at[K.gw] += late * 0.3; at[K.nod] += Math.sin(m.breath * 0.37 + m.own * 9) * 0.03 * calm;
  // at rest the weight goes from one foot to the other
  const shift = Math.sin(m.breath * 0.46 + m.own * 6) * live * (1 - at[K.flat]) * (1 - walk) * (0.35 + 0.65 * up); at[K.z] += 0.012 * shift; at[K.tip] += 0.035 * shift; at[K.y] -= 0.003 * Math.abs(shift);
  if (down > 0 && live > 0) at[K.nod] += Math.sin(m.breath * 5) * 0.025 * down;
  const kick = m.kick * live; at[K.gx] -= 0.022 * kick; at[K.gp] += 0.05 * kick; at[K.gy] += 0.004 * kick; at[K.chest] -= 0.05 * kick * (1 - 0.6 * at[K.flat]); at[K.nod] -= 0.03 * kick;
  // no two men stand quite alike
  const o = (m.own - 0.5) * live; at[K.turn] += o * 0.16; at[K.y] += o * 0.012 * (1 - at[K.flat]); at[K.gw] += o * 0.05 * (1 - m.aim); at[K.cock] += o * 0.1; at[K.lz] -= Math.abs(o) * 0.03; at[K.nod] += o * 0.08;
  return at;
}

// ---------- the bones ----------
/** Turned right by `y`, bent forward by `l`, tipped right by `t`: three rows of a matrix. */
function turned(y: number, l: number, t: number, o: Float32Array) {
  const cy = Math.cos(y), sy = Math.sin(y), cl = Math.cos(l), sl = Math.sin(l), ct = Math.cos(t), st = Math.sin(t);
  // columns: ahead, up, right
  const ax = cl, ay = -sl, ux = sl * ct, uy = cl * ct, uz = st, rx = -sl * st, ry = -cl * st, rz = ct;
  o[0] = cy * ax; o[1] = cy * ux - sy * uz; o[2] = cy * rx - sy * rz; o[3] = ay; o[4] = uy; o[5] = ry; o[6] = sy * ax; o[7] = sy * ux + cy * uz; o[8] = sy * rx + cy * rz;
}
const times = (a: Float32Array, b: Float32Array, o: Float32Array) => { for (let i = 0; i < 9; i += 3) for (let j = 0; j < 3; j++) o[i + j] = a[i] * b[j] + a[i + 1] * b[3 + j] + a[i + 2] * b[6 + j]; };
const apply = (m: Float32Array, x: number, y: number, z: number, o: V) => { o[0] = m[0] * x + m[1] * y + m[2] * z; o[1] = m[3] * x + m[4] * y + m[5] * z; o[2] = m[6] * x + m[7] * y + m[8] * z; };
/** A frame from a direction and the side to which the joint points. */
function framed(d: V, p: V, o: Float32Array) {
  const k = d[0] * p[0] + d[1] * p[1] + d[2] * p[2]; let x = p[0] - d[0] * k, y = p[1] - d[1] * k, z = p[2] - d[2] * k; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
  o[0] = d[0]; o[1] = x; o[2] = d[1] * z - d[2] * y; o[3] = d[1]; o[4] = y; o[5] = d[2] * x - d[0] * z; o[6] = d[2]; o[7] = z; o[8] = d[0] * y - d[1] * x;
}
const flip = (m: Float32Array) => { const o = new Float32Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = m[j * 3 + i]; return o; };
const F = () => new Float32Array(9), hips = F(), waist = F(), chest = F(), head = F(), gun = F(), r1 = F(), r2 = F();
// how the limbs lie in the model, undone
const LEG0 = flip((() => { const o = F(); framed([0, -1, 0], [1, 0, 0], o); return o; })());
const ARM0 = [-1, 1].map((s) => { const o = F(); framed([0, BIND.armDir[1], s * BIND.armDir[2]], [-1, 0, 0], o); return flip(o); });

/** Writes a bone: turned by `m`, so that the point `from` of the model comes to `to`. */
function put(out: Float32Array, o: number, m: Float32Array, from: V, to: V) {
  for (let i = 0; i < 3; i++) { const k = o + i * 4, a = i * 3; out[k] = m[a]; out[k + 1] = m[a + 1]; out[k + 2] = m[a + 2]; out[k + 3] = to[i] - (m[a] * from[0] + m[a + 1] * from[1] + m[a + 2] * from[2]); }
}
const mid: V = [0, 0, 0], end: V = [0, 0, 0], d1: V = [0, 0, 0], d2: V = [0, 0, 0];
/** Bends a limb of two parts so that it reaches from `a` to `t` with its joint towards `p`. Leaves the joint in `mid`, the end in `end`. */
function reach(a: V, t: V, l1: number, l2: number, p: V) {
  let x = t[0] - a[0], y = t[1] - a[1], z = t[2] - a[2]; const far = Math.hypot(x, y, z) || 1e-6, d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min((l1 + l2) * 0.997, far)); x /= far; y /= far; z /= far;
  const along = (d * d + l1 * l1 - l2 * l2) / (2 * d), off = Math.sqrt(Math.max(0, l1 * l1 - along * along)), k = x * p[0] + y * p[1] + z * p[2];
  let px = p[0] - x * k, py = p[1] - y * k, pz = p[2] - z * k; const l = Math.hypot(px, py, pz) || 1; px /= l; py /= l; pz /= l;
  mid[0] = a[0] + x * along + px * off; mid[1] = a[1] + y * along + py * off; mid[2] = a[2] + z * along + pz * off;
  end[0] = a[0] + x * d; end[1] = a[1] + y * d; end[2] = a[2] + z * d;
  for (let i = 0; i < 3; i++) { d1[i] = (mid[i] - a[i]) / l1; d2[i] = (end[i] - mid[i]) / l2; }
  p[0] = px; p[1] = py; p[2] = pz;
}
/** Knees and elbows lie on the ground, not in it. */
function above(a: V, floor: number) {
  if (mid[1] >= floor) return; mid[1] = floor; const l = Math.hypot(mid[0] - a[0], mid[1] - a[1], mid[2] - a[2]) || 1, k = Math.hypot(end[0] - mid[0], end[1] - mid[1], end[2] - mid[2]) || 1;
  for (let i = 0; i < 3; i++) { d1[i] = (mid[i] - a[i]) / l; d2[i] = (end[i] - mid[i]) / k; }
}
const pw: V = [0, 0, 0], pc: V = [0, 0, 0], pn: V = [0, 0, 0], a: V = [0, 0, 0], t: V = [0, 0, 0], pole: V = [0, 0, 0], sR: V = [0, 0, 0], grip: V = [0, 0, 0], tmp: V = [0, 0, 0];

/** The bones of a man in his own frame, twelve numbers each, from `o` on in `out`. The ground rises by `ahead` and
 *  `right` under him: standing he keeps upright and his feet find it; lying, he lies along it (crew.ts tips him). */
export function bones(m: Man, out: Float32Array, o: number, ahead = 0, right = 0) {
  const p = mixed(m), stand = 1 - p[K.flat], at3 = (b: number) => o + b * 12;
  turned(p[K.turn], p[K.lean], p[K.tip], hips);
  const hp: V = [p[K.x], p[K.y], p[K.z]]; put(out, at3(B.hips), hips, BIND.hips, hp);
  apply(hips, 0, BIND.waist[1] - BIND.hips[1], 0, pw); for (let i = 0; i < 3; i++) pw[i] += hp[i];
  turned(p[K.twist] * 0.4, p[K.bend], 0, r1); times(hips, r1, waist); put(out, at3(B.waist), waist, BIND.waist, pw);
  apply(waist, 0, BIND.chest[1] - BIND.waist[1], 0, pc); for (let i = 0; i < 3; i++) pc[i] += pw[i];
  turned(p[K.twist] * 0.6, p[K.chest], 0, r1); times(waist, r1, chest); put(out, at3(B.chest), chest, BIND.chest, pc);
  apply(chest, 0, BIND.neck[1] - BIND.chest[1], 0, pn); for (let i = 0; i < 3; i++) pn[i] += pc[i];
  turned(p[K.look], p[K.nod], p[K.cock], head); put(out, at3(B.head), head, BIND.neck, pn);

  for (const side of [-1, 1] as const) {
    const q = side < 0 ? K.lx : K.rx, first = side < 0 ? B.thighL : B.thighR;
    apply(hips, BIND.hip[0], BIND.hip[1] - BIND.hips[1], side * BIND.hip[2], a); for (let i = 0; i < 3; i++) a[i] += hp[i];
    t[0] = p[q]; t[2] = p[q + 2]; t[1] = p[q + 1] + (ahead * t[0] + right * t[2]) * stand;
    apply(hips, 1, 0, side < 0 ? p[K.kl] : p[K.kr], pole);
    reach(a, t, BIND.thigh, BIND.shin, pole); above(a, 0.042 - (1 - p[K.flat]));
    framed(d1, pole, r1); times(r1, LEG0, r2); put(out, at3(first), r2, [0, BIND.hip[1], side * BIND.hip[2]], a);
    framed(d2, pole, r1); times(r1, LEG0, r2); put(out, at3(first + 1), r2, [0, BIND.hip[1] - BIND.thigh, side * BIND.hip[2]], mid);
    turned(p[q + 4], p[q + 3] - Math.atan(ahead) * stand * (p[q + 3] < 1 ? 1 : 0), 0, r1); put(out, at3(first + 2), r1, [0, BIND.ankle, side * BIND.hip[2]], end);
  }

  // the rifle hangs from the right shoulder; both hands go to it
  apply(chest, 0, BIND.shoulder[1] - BIND.chest[1], BIND.shoulder[2], sR); for (let i = 0; i < 3; i++) sR[i] += pc[i];
  turned(p[K.gw], -p[K.gp], p[K.gr], gun);
  grip[0] = sR[0] + p[K.gx]; grip[1] = Math.max(0.05 * p[K.flat], sR[1] + p[K.gy]); grip[2] = sR[2] + p[K.gz]; put(out, at3(B.rifle), gun, [0, 0, 0], grip);
  for (const side of [1, -1] as const) {
    if (side > 0) { a[0] = sR[0]; a[1] = sR[1]; a[2] = sR[2]; t[0] = grip[0]; t[1] = grip[1]; t[2] = grip[2]; apply(gun, -0.008, -0.022, 0, tmp); }
    else { apply(chest, 0, BIND.shoulder[1] - BIND.chest[1], -BIND.shoulder[2], a); for (let i = 0; i < 3; i++) a[i] += pc[i]; t[0] = grip[0]; t[1] = grip[1]; t[2] = grip[2]; apply(gun, BIND.hold, -0.006, 0, tmp); }
    for (let i = 0; i < 3; i++) t[i] += tmp[i];
    pole[0] = -0.35; pole[1] = -1; pole[2] = side * (side < 0 ? p[K.el] : p[K.er]);
    reach(a, t, BIND.upper, BIND.fore, pole);
    above(a, 0.03);
    const first = side < 0 ? B.armL : B.armR, A = ARM0[side < 0 ? 0 : 1], l = BIND.upper;
    framed(d1, pole, r1); times(r1, A, r2); put(out, at3(first), r2, [0, BIND.shoulder[1], side * BIND.shoulder[2]], a);
    framed(d2, pole, r1); times(r1, A, r2); put(out, at3(first + 1), r2, [0, BIND.shoulder[1] + BIND.armDir[1] * l, side * (BIND.shoulder[2] + BIND.armDir[2] * l)], mid);
  }
}
/** Where the muzzle is, from bones written at `o`. */
export function muzzle(out: Float32Array, o: number, v: V) { const k = o + B.rifle * 12, l = BIND.muzzle; for (let i = 0; i < 3; i++) v[i] = out[k + i * 4] * l + out[k + i * 4 + 1] * 0.012 + out[k + i * 4 + 3]; return v; }
/** How much of him lies along the ground, after `bones`. */
export const lying = () => at[K.flat];
