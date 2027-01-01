// The infantry on the globe. Every stack is a squad like those on a battlefield (fsm.ts): at ease in peace, firing where
// a battle is on, running to where it is sent. The places come from globe/scene.ts as frames on the ground (x ahead,
// y up, z right); only men near enough to be made out move at all, the others keep the pose they have.
import * as THREE from 'three';
import { Bodies } from './bodies';
import { Squad, sizeOf, type Drive, type Man } from './fsm';
import { onTouch } from '../globe/pace';
import { lying } from './poses';

/** Below this many points a man is a speck, and nobody would see him breathe. */
const ALIVE = onTouch() ? 24 : 13;
export type Duty = 'rest' | 'fight' | 'run' | 'lifted';
interface Post {
  frame: THREE.Object3D; squad: Squad; color: string; tones: number[]; seats: number[]; tall: number; duty: Duty;
  /** How far it has run, and where it was then; the men think in a line, however the ground bends. */
  way: number; last: THREE.Vector3; fresh: boolean; shotAt: number;
  spots: { x: number; z: number; h: number; at: THREE.Matrix4; y: number; ahead: number; right: number }[];
}

export class Garrison {
  private posts = new Map<string, Post>(); private kept: Set<string> | null = null; private order = new Map<string, number>();

  /** `rise`: how far the ground at a place stands above the sphere of radius 1. */
  constructor(private rise: (p: THREE.Vector3) => number, readonly bodies = new Bodies()) {}
  get size() { return this.posts.size; }

  /** Everything on the map is put down anew: posts that are not named until `settled` are given up. */
  resettle() { this.kept = new Set(); }
  settled() { if (this.kept) for (const k of [...this.posts.keys()]) if (!this.kept.has(k) && !k.startsWith('>')) this.drop(k); this.kept = null; }
  /** A squad at `frame`, its men `tall` high. The same `key` goes on with the same men. */
  post(key: string, frame: THREE.Object3D, color: string, tones: number[], tall: number, duty: Duty) {
    this.kept?.add(key); let p = this.posts.get(key);
    if (p && p.color !== color) { this.drop(key); p = undefined; }
    if (!p) {
      const seed = [...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7), squad = new Squad(1, seed);
      const q: Post = { frame, squad, color, tones, seats: squad.men.map(() => this.bodies.seat()), tall, duty, way: 0, last: frame.position.clone(), fresh: true, shotAt: 0, spots: squad.men.map(() => ({ x: NaN, z: NaN, h: NaN, at: new THREE.Matrix4(), y: 0, ahead: 0, right: 0 })) };
      squad.onShot = (m) => this.shot(q, m); squad.settle(this.drive(q)); this.posts.set(key, (p = q));
    }
    Object.assign(p, { frame, tones, tall, duty, fresh: true }); p.last.copy(frame.position); for (const s of p.spots) s.x = NaN;
    return p;
  }
  /** Those who ran as `from` have arrived and stand down as `to`. */
  arrive(from: string, to: string) {
    const p = this.posts.get(from); if (!p) return; if (this.posts.has(to) || p.duty !== 'run') { this.drop(from); return; }
    for (const m of p.squad.men) m.x -= p.way; p.way = 0; p.squad.rebase(); this.posts.delete(from); this.posts.set(to, p);
  }
  drop(key: string) { const p = this.posts.get(key); if (p) { p.seats.forEach((s) => this.bodies.leave(s)); this.posts.delete(key); } }
  /** Something goes off within `r` of a place. */
  shock(at: THREE.Vector3, r: number) { for (const p of this.posts.values()) if (p.frame.position.distanceTo(at) < r) p.squad.shock(1); }

  private drive(p: Post): Drive { return { x: p.way, z: 0, heading: 0, move: p.duty === 'run' ? 'run' : 'hold', cover: 0, pinned: false, men: 4, ease: p.duty === 'rest', close: true }; }
  private v = new THREE.Vector3(); private e = new THREE.Vector3(); private u = new THREE.Vector3(); private s = new THREE.Vector3(); private X = new THREE.Vector3(); private Y = new THREE.Vector3(); private Z = new THREE.Vector3();
  /** Height of the ground above the middle of the frame, `x` ahead and `z` right of it. */
  private under(p: Post, x: number, z: number) {
    const at = p.frame.position; this.v.copy(at).addScaledVector(this.e, x).addScaledVector(this.s, z); const flat = this.v.length(), r = at.length();
    return p.duty === 'lifted' ? 0 : 1 + this.rise(this.v.divideScalar(flat)) - flat + (r - 1 - this.rise(this.X.copy(at).divideScalar(r)));
  }
  private axes(p: Post) { const q = p.frame.quaternion; this.e.set(1, 0, 0).applyQuaternion(q); this.u.set(0, 1, 0).applyQuaternion(q); this.s.set(0, 0, 1).applyQuaternion(q); }
  /** A man's own frame, on the globe. */
  private stand(p: Post, m: Man) {
    const s = p.spots[m.i], x = (m.x - p.way) * p.tall, z = m.z * p.tall, c = Math.cos(m.heading), i = Math.sin(m.heading);
    if (!(Math.abs(s.x - x) < p.tall * 0.02 && Math.abs(s.z - z) < p.tall * 0.02) || p.duty === 'run') {
      const d = p.tall * 0.35, cap = (n: number) => Math.max(-0.6, Math.min(0.6, n)); s.x = x; s.z = z; s.y = this.under(p, x, z);
      const gx = (this.under(p, x + d, z) - this.under(p, x - d, z)) / (2 * d), gz = (this.under(p, x, z + d) - this.under(p, x, z - d)) / (2 * d); s.ahead = cap(gx * c + gz * i); s.right = cap(gz * c - gx * i); s.h = NaN;
    }
    return s;
  }
  private lay(p: Post, m: Man, s: Post['spots'][number]) {
    const c = Math.cos(m.heading), i = Math.sin(m.heading), f = lying(), T = p.tall * sizeOf(m);
    this.X.set(0, 0, 0).addScaledVector(this.e, c).addScaledVector(this.s, i).addScaledVector(this.u, s.ahead * f).normalize(); this.Z.set(0, 0, 0).addScaledVector(this.e, -i).addScaledVector(this.s, c).addScaledVector(this.u, s.right * f);
    this.Y.crossVectors(this.Z, this.X).normalize(); this.Z.crossVectors(this.X, this.Y); s.at.makeBasis(this.X, this.Y, this.Z); const e = s.at.elements; for (let k = 0; k < 11; k++) e[k] *= T;
    this.v.copy(p.frame.position).addScaledVector(this.e, s.x).addScaledVector(this.s, s.z).addScaledVector(this.u, s.y); e[12] = this.v.x; e[13] = this.v.y; e[14] = this.v.z; s.h = m.heading;
  }
  private shot(p: Post, m: Man) { const s = p.spots[m.i], b = this.bodies.muzzle(p.seats[m.i]), at = new THREE.Vector3(b[0], b[1], b[2]).applyMatrix4(s.at); this.bodies.spark(at, new THREE.Vector3().setFromMatrixColumn(s.at, 0).normalize(), new THREE.Vector3().setFromMatrixColumn(s.at, 1).normalize(), m.own * 6 + m.rounds); }

  private now = 0; private view = new THREE.Frustum(); private pv = new THREE.Matrix4(); private ball = new THREE.Sphere();
  /** Men whose joints were worked out in the last frame, for measuring. */
  alive = 0;
  update(dt: number, camera: THREE.PerspectiveCamera, high: number) {
    if (!this.bodies.ready) return;
    this.now += dt; this.alive = 0; this.view.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.order.clear(); for (const p of this.posts.values()) this.order.set(p.color, (this.order.get(p.color) ?? 0) + p.seats.length); this.bodies.begin(this.order);
    const scale = high / (2 * Math.tan((camera.fov * Math.PI) / 360)), eye = camera.position; let tall = 0;
    for (const p of this.posts.values()) {
      const at = p.frame.position; if (p.duty === 'run') { p.way += p.last.distanceTo(at) / p.tall; p.last.copy(at); }
      this.ball.center.copy(at); this.ball.radius = p.tall * 3;
      if (at.dot(eye) < 0.97 || !this.view.intersectsSphere(this.ball)) { if (p.duty === 'run') p.squad.settle(this.drive(p)); continue; }   // behind the horizon, or off the screen
      const size = (p.tall * scale) / Math.max(1e-4, eye.distanceTo(at)), fine = this.bodies.fineness(size), live = size > ALIVE; tall = Math.max(tall, p.tall); this.axes(p);
      if (live) { p.squad.update(dt, this.drive(p)); if (p.duty === 'fight' && this.now > p.shotAt) { if (p.shotAt) p.squad.fire((Math.random() - 0.5) * 0.7); p.shotAt = this.now + 1 + Math.random() * 3; } }
      else if (p.fresh) p.squad.settle(this.drive(p));
      for (const m of p.squad.men) {
        if (m.gone) continue; const s = this.stand(p, m), seat = p.seats[m.i];
        if (live || p.fresh || p.duty === 'run') { this.bodies.pose(m, seat, s.ahead, s.right); this.lay(p, m, s); this.alive++; }
        this.bodies.put(p.color, fine, s.at, seat, p.tones[m.i % p.tones.length] ?? 0);
      }
      p.fresh = false;
    }
    this.bodies.end(dt, tall);
  }
  dispose() { this.posts.clear(); this.bodies.dispose(); }
}
