// The people in the hall: their bones, and how they breathe, look about, clap and thank. Metres; a figure looks along +z, its left is +x.
// The proportions are those of a grown person of seven and a half heads. Nothing of how they are drawn is here (person.ts).
import { Matrix4, Quaternion, Vector3 } from 'three';

export const TALL = 1.78, HEAD = TALL / 7.5, CHIN = TALL - HEAD;
export const J = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, jaw: 5, eyeL: 6, eyeR: 7, lidL: 8, lidR: 9, armL: 10, foreL: 11, handL: 12, armR: 13, foreR: 14, handR: 15, thighL: 16, shinL: 17, footL: 18, thighR: 19, shinR: 20, footR: 21 } as const;
export const JOINTS = 22;
type P3 = readonly [number, number, number];
const OUT = 0.2;
/** The body as it is modelled: standing, arms a little away from it. Left side; the right one is its mirror image. */
export const BIND = {
  hips: [0, 0.95, 0] as P3, spine: [0, 1.06, 0] as P3, chest: [0, 1.22, -0.005] as P3, neck: [0, 1.475, -0.012] as P3, head: [0, 1.565, -0.006] as P3, jaw: [0, CHIN + 0.36 * HEAD, 0.005] as P3,
  eye: [0.0315, CHIN + 0.5 * HEAD, 0.0606] as P3, shoulder: [0.168, 1.392, -0.01] as P3, hip: [0.092, 0.9, 0] as P3,
  upper: 0.285, fore: 0.25, thigh: 0.415, shin: 0.405, ankle: 0.08, arm: [Math.sin(OUT), -Math.cos(OUT), 0] as P3,
};

export interface Hand { /** where the wrist is, in the frame of the chest (or of the floor) */ at: [number, number, number]; /** which way fingers and palm point */ fingers: P3; palm: P3; floor?: boolean }
export interface Pose {
  /** 0 standing, 1 seated. */ sit: number; /** weight on the left (+) or right foot, in metres */ sway: number;
  /** bent forward at hips and back; the trunk turned to the left */ lean: number; bend: number; turn: number;
  /** the head against the world: to the left, down, tilted */ look: number; nod: number; tilt: number;
  /** the eyes against the head */ eyeX: number; eyeY: number; /** 0 open, 1 shut */ blink: number; /** 0…1 */ mouth: number; breath: number; left: Hand; right: Hand;
}
/** Arms hanging, or hands in the lap. */
const HANG: Hand = { at: [0.235, 0.862, 0.045], fingers: [0.02, -1, 0.14], palm: [-1, 0, -0.1], floor: true }, LAP: Hand = { at: [0.1, 0.66, 0.3], fingers: [-0.25, -0.2, 1], palm: [0, -1, -0.1], floor: true };
export const flip = (h: Hand): Hand => ({ at: [-h.at[0], h.at[1], h.at[2]], fingers: [-h.fingers[0], h.fingers[1], h.fingers[2]], palm: [-h.palm[0], h.palm[1], h.palm[2]], floor: h.floor });
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mix3 = (a: P3, b: P3, k: number): [number, number, number] => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
export const ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
export const rest = (sit = 0): Pose => ({ sit, sway: 0, lean: 0, bend: 0, turn: 0, look: 0, nod: 0, tilt: 0, eyeX: 0, eyeY: 0, blink: 0, mouth: 0, breath: 0, left: sit > 0.5 ? LAP : HANG, right: flip(sit > 0.5 ? LAP : HANG) });

// ---------- from a pose to the bones ----------
const q = Array.from({ length: 5 }, () => new Quaternion()), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const v = () => new Vector3(), hips = v(), spine = v(), chest = v(), neck = v(), head = v(), a = v(), t = v(), d = v(), p = v(), mid = v(), end = v(), d1 = v(), d2 = v(), s = v(), tmp = v();
const M = new Matrix4(), F = new Matrix4(), R = new Matrix4();
/** Turned to the left, bent forward, tilted to the left. */
const turned = (o: Quaternion, yaw: number, fwd: number, tilt: number) => o.setFromAxisAngle(Y, yaw).multiply(q[4].setFromAxisAngle(X, fwd)).multiply(q[4].setFromAxisAngle(Z, -tilt));
/** A frame: `dir` first, `pole` straightened against it. */
const framed = (o: Matrix4, dir: Vector3, pole: Vector3) => { const y = s.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(); return o.makeBasis(dir, y, tmp.crossVectors(dir, y)); };
const bindArm = (k: number) => new Vector3(k * BIND.arm[0], BIND.arm[1], 0);
const ARM0 = [1, -1].map((k) => framed(new Matrix4(), bindArm(k), new Vector3(0, 0, -1)).clone().transpose()), HAND0 = [1, -1].map((k) => framed(new Matrix4(), bindArm(k), new Vector3(-k, 0, 0)).clone().transpose()), LEG0 = framed(new Matrix4(), new Vector3(0, -1, 0), new Vector3(0, 0, 1)).clone().transpose();
function put(out: Float32Array, o: number, m: Matrix4, from: P3, to: Vector3, grow = 1) {
  const e = m.elements;
  for (let i = 0; i < 3; i++) { const k = o + i * 4, x = e[i] * grow, y = e[4 + i] * grow, z = e[8 + i] * grow; out[k] = x; out[k + 1] = y; out[k + 2] = z; out[k + 3] = to.getComponent(i) - (x * from[0] + y * from[1] + z * from[2]); }
}
/** Two bones from `a` to `t`, the joint between them towards `p`. */
function reach(l1: number, l2: number) {
  d.copy(t).sub(a); const far = d.length() || 1e-6, l = Math.max(Math.abs(l1 - l2) + 0.01, Math.min((l1 + l2) * 0.998, far)); d.divideScalar(far);
  const along = (l * l + l1 * l1 - l2 * l2) / (2 * l), off = Math.sqrt(Math.max(0, l1 * l1 - along * along)); p.addScaledVector(d, -p.dot(d)).normalize();
  mid.copy(a).addScaledVector(d, along).addScaledVector(p, off); end.copy(a).addScaledVector(d, l); d1.copy(mid).sub(a).divideScalar(l1); d2.copy(end).sub(mid).divideScalar(l2);
}
/** Writes the bones of a figure that stands at the origin: twelve numbers each, from `o` on. */
export function bones(w: Pose, out: Float32Array, o = 0) {
  const at = (b: number) => o + b * 12, [qh, qs, qc, qx] = q, sit = w.sit;
  // the hip under which the weight rests stands higher; the trunk makes up for it above
  hips.set(w.sway, mix(BIND.hips[1], 0.56, sit) - Math.abs(w.sway) * 0.12, -Math.sin(w.lean) * 0.12); turned(qh, w.turn * 0.25, w.lean, w.sway * 1.6); M.makeRotationFromQuaternion(qh); put(out, at(J.hips), M, BIND.hips, hips);
  spine.set(0, BIND.spine[1] - BIND.hips[1], 0).applyQuaternion(qh).add(hips); turned(qs, w.turn * 0.35, w.bend * 0.5, -w.sway * 2).premultiply(qh); M.makeRotationFromQuaternion(qs); put(out, at(J.spine), M, BIND.spine, spine);
  chest.set(0, BIND.chest[1] - BIND.spine[1], BIND.chest[2]).applyQuaternion(qs).add(spine); chest.y += w.breath * 0.0025; turned(qc, w.turn * 0.4, w.bend * 0.5 - w.breath * 0.012, -w.sway * 0.8).premultiply(qs); M.makeRotationFromQuaternion(qc); put(out, at(J.chest), M, BIND.chest, chest, 1 + w.breath * 0.007);
  neck.set(0, BIND.neck[1] - BIND.chest[1], BIND.neck[2] - BIND.chest[2]).applyQuaternion(qc).add(chest);
  turned(qx, w.look, w.nod, w.tilt); q[4].copy(qc).slerp(qx, 0.5); M.makeRotationFromQuaternion(q[4]); put(out, at(J.neck), M, BIND.neck, neck);
  head.set(0, BIND.head[1] - BIND.neck[1], BIND.head[2] - BIND.neck[2]).applyQuaternion(q[4]).add(neck); M.makeRotationFromQuaternion(qx); put(out, at(J.head), M, BIND.head, head);
  const onHead = (b: P3, k = 1) => tmp.set(b[0] * k - BIND.head[0], b[1] - BIND.head[1], b[2] - BIND.head[2]).applyQuaternion(qx).add(head);
  put(out, at(J.jaw), R.makeRotationX(w.mouth * 0.13).premultiply(M), BIND.jaw, onHead(BIND.jaw));
  for (const [k, e, l] of [[1, J.eyeL, J.lidL], [-1, J.eyeR, J.lidR]] as const) {
    const b: P3 = [BIND.eye[0] * k, BIND.eye[1], BIND.eye[2]];
    turned(q[3].clone(), 0, 0, 0); R.makeRotationY(w.eyeX).multiply(F.makeRotationX(w.eyeY)).premultiply(M); put(out, at(e), R, b, onHead(b));
    R.makeRotationX(w.blink * 0.78 + w.eyeY * 0.6).premultiply(M); put(out, at(l), R, b, onHead(b));
  }
  for (const [i, k, h, A, B, H] of [[0, 1, w.left, J.armL, J.foreL, J.handL], [1, -1, w.right, J.armR, J.foreR, J.handR]] as const) {
    a.set(k * BIND.shoulder[0], BIND.shoulder[1] - BIND.chest[1] + w.breath * 0.003, BIND.shoulder[2] - BIND.chest[2]).applyQuaternion(qc).add(chest);
    t.set(h.at[0], h.at[1], h.at[2]); if (h.floor) { if (sit < 0.5) t.x += w.sway; } else t.sub(tmp.set(...BIND.chest)).applyQuaternion(qc).add(chest);
    p.set(k * 0.55, -1, -0.55); reach(BIND.upper, BIND.fore);
    framed(F, d1, s.copy(p).negate().clone()); const bendTo = p.clone(); framed(F, d1, bendTo); put(out, at(A), M.multiplyMatrices(F, ARM0[i]), [k * BIND.shoulder[0], BIND.shoulder[1], BIND.shoulder[2]], a);
    framed(F, d2, bendTo); put(out, at(B), M.multiplyMatrices(F, ARM0[i]), [k * (BIND.shoulder[0] + BIND.arm[0] * BIND.upper), BIND.shoulder[1] + BIND.arm[1] * BIND.upper, BIND.shoulder[2]], mid);
    const l = BIND.upper + BIND.fore; d.set(...h.fingers).normalize(); p.set(...h.palm); if (!h.floor) { d.applyQuaternion(qc); p.applyQuaternion(qc); }
    framed(F, d, p.clone()); put(out, at(H), M.multiplyMatrices(F, HAND0[i]), [k * (BIND.shoulder[0] + BIND.arm[0] * l), BIND.shoulder[1] + BIND.arm[1] * l, BIND.shoulder[2]], end);
  }
  for (const [k, A, B, H] of [[1, J.thighL, J.shinL, J.footL], [-1, J.thighR, J.shinR, J.footR]] as const) {
    a.set(k * BIND.hip[0], BIND.hip[1] - BIND.hips[1], 0).applyQuaternion(qh).add(hips); t.set(k * mix(0.1, 0.13, sit), BIND.ankle, mix(-0.01, 0.36, sit)); p.set(k * 0.12, 0.1, 1); reach(BIND.thigh, BIND.shin);
    const to = p.clone(); framed(F, d1, to); put(out, at(A), M.multiplyMatrices(F, LEG0), [k * BIND.hip[0], BIND.hip[1], 0], a); framed(F, d2, to); put(out, at(B), M.multiplyMatrices(F, LEG0), [k * BIND.hip[0], BIND.hip[1] - BIND.thigh, 0], mid);
    M.makeRotationY(k * 0.16); put(out, at(H), M, [k * BIND.hip[0], BIND.ankle, 0], end);   // flat on the floor whatever the leg does
  }
}
/** Where a point of the model comes to, by one bone. */
export const through = (out: Float32Array, o: number, bone: number, b: P3): [number, number, number] => { const k = o + bone * 12; return [0, 1, 2].map((i) => out[k + i * 4] * b[0] + out[k + i * 4 + 1] * b[1] + out[k + i * 4 + 2] * b[2] + out[k + i * 4 + 3]) as [number, number, number]; };

// ---------- the leader ----------
export const chance = (seed: number) => { let n = seed | 0; return () => { n = (n + 0x6d2b79f5) | 0; let x = Math.imul(n ^ (n >>> 15), 1 | n); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
/** Eyes that go ahead, the head after them, the trunk last; and lids that fall every two to five seconds. */
export class Gaze {
  /** Where the eyes, the head and the trunk point now: to the left, and down. */
  eye: [number, number] = [0, 0]; head: [number, number] = [0, 0]; trunk = 0; blink = 0;
  private to: [number, number] = [0, 0]; private next = 1.2; private lid = 1.4; private now = 0;
  constructor(private r: () => number) {}
  /** Look there now. */
  at(x: number, y: number, hold = 2) { this.to = [x, y]; this.next = this.now + hold; }
  step(dt: number, wide = 0.55) {
    this.now += dt; const r = this.r;
    if (this.now >= this.next) { this.to = [(r() - 0.5) * 2 * wide, 0.05 + (r() - 0.5) * 0.16]; this.next = this.now + 1.6 + r() * 2.2; if (r() < 0.4) this.lid = Math.min(this.lid, this.now + 0.05); }
    const go = (from: number, to: number, s: number) => from + (to - from) * (1 - Math.exp(-dt / s));
    for (const i of [0, 1] as const) { this.eye[i] = go(this.eye[i], this.to[i], 0.045); this.head[i] = go(this.head[i], this.eye[i] * 0.86, 0.26); }
    this.trunk = go(this.trunk, this.head[0] * 0.4, 0.75);
    if (this.now >= this.lid + 0.17) this.lid = this.now + 2 + r() * 3;
    const k = (this.now - this.lid) / 0.17; this.blink = k > 0 && k < 1 ? Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 0.7 || 0 : 0;
  }
}
export type Act = 'speak' | 'thank';
/** Both hands on the edges of the lectern; an open hand that weighs a thought; one raised to the hall; one on the heart. */
const ON: Hand = { at: [0.245, 1.12, 0.33], fingers: [-0.35, -0.25, 1], palm: [-0.25, -1, -0.2], floor: true }, OPEN: Hand = { at: [0.27, 1.31, 0.35], fingers: [0.25, 0.28, 1], palm: [-0.5, 0.9, 0.1], floor: true };
const WAVE: Hand = { at: [0.36, 1.66, 0.2], fingers: [0.12, 1, 0.1], palm: [-0.12, 0, 1] }, HEART: Hand = { at: [0.045, 1.262, 0.186], fingers: [-0.93, 0.36, 0.05], palm: [0, -0.1, -1] };
const blend = (x: Hand, y: Hand, k: number): Hand => ({ at: mix3(x.at, y.at, k), fingers: mix3(x.fingers, y.fingers, k), palm: mix3(x.palm, y.palm, k), floor: x.floor });
/** A hand given in the frame of the chest, for mixing with those on the lectern: the chest hardly moves. */
const still = (h: Hand): Hand => ({ ...h, floor: true });
/** What the leader does `t` seconds after stepping up, to a hall of which `share` is on its feet. `voice`: how loud they speak, 0…1. */
export function leading(t: number, act: Act, share: number, voice: number, g: Gaze): Pose {
  const w = rest(); w.breath = Math.sin((t * Math.PI * 2) / 3.6); w.sway = 0.013 * Math.sin((t * Math.PI * 2) / 7.4) + 0.004 * Math.sin(t * 2.1); w.lean = 0.02; w.turn = g.trunk;
  w.look = g.head[0]; w.nod = g.head[1]; w.eyeX = Math.max(-0.42, Math.min(0.42, g.eye[0] - g.head[0])); w.eyeY = Math.max(-0.2, Math.min(0.2, g.eye[1] - g.head[1])); w.blink = g.blink; w.tilt = 0.03 * Math.sin(t * 0.6);
  w.left = ON; w.right = flip(ON);
  if (act === 'speak') {
    w.mouth = voice * (0.45 + 0.55 * Math.abs(Math.sin(t * 9.3) * Math.sin(t * 5.1 + 1))); w.nod += 0.035 * voice * Math.sin(t * 4.3); w.lean += 0.03 * voice;
    // every few words a hand goes along, now the right, now the left
    const k = (t / 5.2) % 1, up = ease(k / 0.16) * (1 - ease((k - 0.62) / 0.2)) * Math.min(1, voice * 2.4), beat = 0.018 * Math.sin(t * 6.1) * up, odd = Math.floor(t / 5.2) % 2, h = blend(ON, { ...OPEN, at: [OPEN.at[0], OPEN.at[1] + beat, OPEN.at[2]] }, up);
    if (odd) w.left = h; else w.right = flip(h);
    return w;
  }
  const warm = share > 0.2, up = warm ? ease((t - 0.45) / 0.65) * (1 - ease((t - 2.5) / 0.55)) : 0, heart = warm ? ease((t - 2.55) / 0.6) * (1 - ease((t - 6.2) / 0.8)) : 0, from = warm ? 3.3 : 1, bow = ease((t - from) / 0.8) * (1 - ease((t - from - 1.5) / 0.9)) * (warm ? 1 : 0.35);
  const wave = WAVE.at[0] + 0.035 * Math.sin(t * 5.6) * up; let h = blend(ON, still({ ...WAVE, at: [wave, WAVE.at[1], WAVE.at[2]], fingers: [0.12 + 0.16 * Math.sin(t * 5.6 - 0.5), 1, 0.1] }), up); h = blend(h, still(HEART), heart); w.right = flip(h);
  w.lean += bow * 0.3; w.bend = bow * 0.3; w.nod = mix(w.nod, 0.62, bow); w.look *= 1 - bow; w.turn *= 1 - bow; w.mouth = 0;
  if (bow > 0.02) { const b = bow * 0.11; w.right.at[1] -= b * heart; w.right.at[2] += bow * 0.17 * heart; }   // the hand stays on the heart as it goes down
  return w;
}

// ---------- the people ----------
export interface Guest {
  /** How tall against the rest (±5 %), how quick (0.9…1.1), and when their own clock begins. */ size: number; pace: number; from: number;
  /** When they rise; Infinity: not at all. */ up: number; /** claps a second */ beat: number; way: 'chest' | 'high' | 'phone' | 'hands-down'; look: number;
}
/** Somebody in the rows `t` seconds after the last word. `loud`: how much is being clapped at all, 0…1. */
export function guest(g: Guest, t: number, loud: number): Pose {
  const u = (t + g.from) * g.pace, k = ease((t - g.up) / (0.95 / g.pace)), w = rest(1 - k), i = Math.sin(u * 1.75);
  w.breath = i; w.sway = k * 0.016 * Math.sin(u * 0.85); w.lean = (1 - k) * -0.06 + 0.5 * Math.sin(Math.PI * k) * (k < 1 ? 1 : 0); w.look = g.look + 0.09 * Math.sin(u * 0.43) * Math.sin(u * 0.19 + 1); w.nod = -0.07 + 0.03 * Math.sin(u * 0.6); w.turn = g.look * 0.3;
  const on = g.way === 'hands-down' ? 0 : loud, rise = ease((t - g.up - 0.8) / 0.6);
  if (on <= 0.01) return w;
  if (g.way === 'phone' && rise > 0) { const h: Hand = { at: [0.055, 1.56, 0.31], fingers: [-0.1, 1, -0.05], palm: [-0.5, 0, 0.6], floor: false }; w.left = blend(still(HANG), still(h), rise * on); w.right = flip(w.left); w.nod = -0.12; return w; }
  const gap = 0.012 + 0.085 * (0.5 + 0.5 * Math.sin(u * g.beat * Math.PI * 2)) * on, high = g.way === 'high' ? rise : 0, drop = BIND.hips[1] - mix(BIND.hips[1], 0.56, w.sit);
  const at: [number, number, number] = [gap, mix(1.2, 1.79, high) - drop, mix(0.33, 0.14, high)], h: Hand = { at, fingers: [-0.1, mix(0.8, 1, high), mix(0.75, 0.1, high)], palm: [-1, 0, 0], floor: true };
  w.left = blend(w.left, h, on); w.right = flip(w.left); return w;
}
