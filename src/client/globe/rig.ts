// Moves the joints of a vehicle (limbs.ts): the turret swings round to where it aims, the gun keeps its angle to the
// horizon however the hull tips, and wheels and tracks follow the ground under them.
import * as THREE from 'three';
import { capped, type Slope } from '../lie';
import { JOINTS } from './limbs';

/** Radians a second: the turret, and the gun up and down. */
const TURN = 1.5, LIFT = 1.1;
/** How far the running gear gives way, up and down, in lengths of the model. */
export const GIVE = { up: 0.03, down: 0.045 };
/** Tracks and wheels hold on to slopes as steep as this. */
const STEEP = Math.tan((52 * Math.PI) / 180);
/** Clear of the ground under the floor. */
const BELLY = 0.05;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), toward = (x: number, to: number, d: number) => (Math.abs(to - x) <= d ? to : x + Math.sign(to - x) * d);

/** The angle of a gun to its hull that points it `rise` above the horizon. `up`: the way up, as the hull sees it; the gun looks `yaw` to the left. */
export function elevation(up: { x: number; y: number; z: number }, yaw: number, rise: number) {
  const a = Math.cos(yaw) * up.x - Math.sin(yaw) * up.z, h = Math.hypot(a, up.y) || 1;
  return Math.asin(Math.max(-1, Math.min(1, Math.sin(rise) / h))) - Math.atan2(a, up.y);
}
/** Six heights of the ground over the plane the hull lies on, in lengths of the model → how far to raise the hull, and how far each part of the running gear goes up or down. */
export function springs(over: number[], belly = 0) {
  const lift = Math.max(0, belly, Math.max(...over) - GIVE.up);
  return { lift, give: over.map((r) => Math.max(-GIVE.down, Math.min(GIVE.up, r - lift))) };
}

export class Rig {
  private turrets: THREE.Object3D[] = []; private guns: THREE.Object3D[] = []; private hulls: THREE.Mesh[] = [];
  private gear?: { at: number[]; side: number };
  private spec = { rest: 0, low: 0, high: 0, reach: 0 }; private long = 0;
  yaw = 0; pitch = 0;
  private q = new THREE.Quaternion(); private u = new THREE.Vector3(); private d = new THREE.Vector3(); private p = new THREE.Vector3();
  private constructor(readonly model: THREE.Object3D) {
    model.traverse((o) => {
      if (o.name === 'turret') { this.turrets.push(o); Object.assign(this.spec, o.userData); } else if (o.name === 'gun') { this.guns.push(o); this.long = o.userData.long; }
      if (o.userData.gear) this.gear = o.userData.gear; if ((o as THREE.Mesh).morphTargetInfluences?.length === 6) this.hulls.push(o as THREE.Mesh);
    });
    this.pitch = this.spec.rest;
  }
  /** The joints of a model, if it has any. */
  static of(model: THREE.Object3D) { const r = new Rig(model); return r.turrets.length || r.hulls.length ? r : null; }
  get rest() { return this.spec.rest; }
  get armed() { return this.guns.length > 0; }
  /** From the middle of the turret to the muzzle, and from the middle of the model to that of the turret. */
  get reach() { return this.spec.reach; }
  get seat() { return this.turrets[0]?.position.x ?? 0; }

  /** Lets `dt` seconds of aiming pass; true once it points there. `way`: where to, in the world (nothing: straight ahead).
   *  `rise`: angle over the horizon. `up`: away from the ground. `above`: how high a place in the world is over the ground: the gun is kept out of it. */
  aim(way: THREE.Vector3 | null, rise: number, up: THREE.Vector3, dt: number, above?: (p: THREE.Vector3) => number) {
    const t = this.turrets[0]; if (!t) return true;
    t.parent!.updateWorldMatrix(true, false); t.parent!.getWorldQuaternion(this.q).invert();
    const v = this.u.copy(up).applyQuaternion(this.q); let to = 0;
    if (way) { const d = this.d.copy(way).applyQuaternion(this.q); if (Math.hypot(d.x, d.z) > 1e-4 * d.length()) to = Math.atan2(-d.z, d.x); else to = this.yaw; }
    this.yaw = wrap(this.yaw + toward(0, wrap(to - this.yaw), TURN * dt)); let done = Math.abs(wrap(to - this.yaw)) < 1e-3;
    for (const x of this.turrets) x.rotation.y = this.yaw;
    if (this.guns.length) {
      let e = Math.max(this.spec.low, Math.min(this.spec.high, elevation(v, this.yaw, rise)));
      if (above) for (let k = 0; k < 12 && e < this.spec.high && above(this.point(e)) < this.long * 0.09 * t.getWorldScale(this.d).x; k++) e = Math.min(this.spec.high, e + 0.05);
      this.pitch = toward(this.pitch, e, LIFT * dt); done &&= Math.abs(e - this.pitch) < 1e-3;
      for (const g of this.guns) g.rotation.z = this.pitch - this.spec.rest;
    }
    return done;
  }
  /** Where the muzzle would be with the gun at `e`, in the world. */
  private point(e: number) { const g = this.guns[0].position, t = this.turrets[0], x = g.x + Math.cos(e) * this.long, c = Math.cos(this.yaw), s = Math.sin(this.yaw); return this.p.set(t.position.x + c * x + s * g.z, t.position.y + g.y + Math.sin(e) * this.long, t.position.z - s * x + c * g.z).applyMatrix4(t.parent!.matrixWorld); }
  muzzle(out: THREE.Vector3) { this.turrets[0].parent!.updateWorldMatrix(true, false); return out.copy(this.point(this.pitch)); }
  /** The way the gun points, in the world. */
  bore(out: THREE.Vector3) { this.muzzle(out); const near = this.guns[0].getWorldPosition(new THREE.Vector3()); return out.sub(near).normalize(); }
  /** Where the turret looks, in the world, and to have it look there at once. */
  facing(out: THREE.Vector3) { const t = this.turrets[0]; if (!t) return out.set(0, 0, 0); t.parent!.updateWorldMatrix(true, false); return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).transformDirection(t.parent!.matrixWorld); }
  face(way: THREE.Vector3 | null, rise: number, up: THREE.Vector3, above?: (p: THREE.Vector3) => number) { this.aim(way, rise, up, 1e3, above); }

  /** It gives way to the ground under it. */
  get sprung() { return !!this.gear && this.hulls.length > 0; }
  /** Lays the running gear on the ground. `h`: height of the ground, `x` ahead and `z` right of the model's middle, in the
   *  measure of the world. Returns the plane the hull lies on. */
  lie(h: (x: number, z: number) => number): Slope {
    const g = this.gear!, k = this.model.scale.x, xs = g.at.map((x) => x * k), w = g.side * k, at = [-w, w].flatMap((z) => xs.map((x) => h(x, z)));
    const mid = (xs[0] + xs[1] + xs[2]) / 3, y = at.reduce((a, v) => a + v, 0) / 6, long = xs.reduce((a, x) => a + (x - mid) ** 2, 0) * 2;
    const s = capped({ y, x: at.reduce((a, v, i) => a + v * (xs[i % 3] - mid), 0) / long, z: at.reduce((a, v, i) => a + v * (i < 3 ? -w : w), 0) / (6 * w * w) }, STEEP);
    // a bump between the tracks must not come up through the floor
    const belly = Math.max(...xs.map((x) => h(x, 0) - (y + s.x * (x - mid)))) / k - BELLY, { lift, give } = springs(at.map((v, i) => (v - (y + s.x * (xs[i % 3] - mid) + s.z * (i < 3 ? -w : w))) / k), belly);
    for (const m of this.hulls) give.forEach((x, i) => { m.morphTargetInfluences![i] = x; });
    return { y: y - s.x * mid + lift * k, x: s.x, z: s.z };
  }
}

/** How far a vehicle with its turret at `yaw` and its gun at `rise` reaches: the smallest circle round it, in its own measure. */
export function room(type: string, length: number, yaw: number, rise: number) {
  const J = JOINTS[type], still = { x: 0, z: 0, r: length / 2 }; if (!J?.hull || !J.pivot) return still;
  const x = (u: number) => (u - 0.5) * length, t = x(J.at[0]), long = (J.pivot[0] - J.at[0] + (J.tip! - J.pivot[0]) * Math.cos(rise)) * length, w = length * 0.15;
  const p = [[x(J.hull[0]), w], [x(J.hull[0]), -w], [x(J.hull[1]), w], [x(J.hull[1]), -w], [t + Math.cos(yaw) * long, -Math.sin(yaw) * long]];
  let best = { x: 0, z: 0, r: Infinity };
  const look = (a: number, b: number) => { const r = Math.max(...p.map(([q, s]) => Math.hypot(q - a, s - b))); if (r < best.r - 1e-9) best = { x: a, z: b, r }; };
  for (let i = 0; i < 5; i++) for (let j = 0; j < i; j++) {
    look((p[i][0] + p[j][0]) / 2, (p[i][1] + p[j][1]) / 2);
    for (let k = 0; k < j; k++) { const [[a, b], [c, d], [e, f]] = [p[i], p[j], p[k]], D = 2 * (a * (d - f) + c * (f - b) + e * (b - d)); if (Math.abs(D) > 1e-9) look(((a * a + b * b) * (d - f) + (c * c + d * d) * (f - b) + (e * e + f * f) * (b - d)) / D, ((a * a + b * b) * (e - c) + (c * c + d * d) * (a - e) + (e * e + f * f) * (c - a)) / D); }
  }
  return best;
}
