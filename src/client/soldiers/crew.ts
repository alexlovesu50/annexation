// The men of all squads on a battlefield: their states come from fsm.ts, their joints from poses.ts, and bodies.ts draws
// them; here each finds his place on the ground.
import * as THREE from 'three';
import { Bodies } from './bodies';
import { Squad, sizeOf, type Drive, type Man } from './fsm';
import { lying } from './poses';

interface Unit { squad: Squad; drive: Drive; color: string; seats: number[]; tones: number[]; shown: boolean }

export class Crew {
  readonly group = new THREE.Group();
  readonly bodies = new Bodies();
  private units = new Map<string, Unit>(); private banks: THREE.InstancedMesh; private waiting = true;

  /** `ground`: height of the field at a place. `prepare`: has the graphics card build what is needed before it is shown. */
  constructor(private ground: (x: number, z: number) => number, readonly tall: number, prepare?: (o: THREE.Object3D) => Promise<unknown>) {
    this.banks = new THREE.InstancedMesh(parapet(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 64);
    this.banks.count = 0; this.banks.frustumCulled = false; this.banks.castShadow = this.banks.receiveShadow = true; this.group.add(this.banks, this.bodies.group);
    void this.bodies.loaded.then(async () => { const first = [...this.units.values()][0]?.color; if (prepare && first && this.bodies.ready) { this.bodies.prepare(first); await prepare(this.group); } this.waiting = false; });
  }
  get ready() { return this.bodies.ready && !this.waiting; }
  bend(m: THREE.Material) { this.bodies.bend(m); }

  /** `tones`: which skin each of the men has (people.ts). */
  add(id: string, color: string, tones: number[], drive: Drive, size = 4) {
    const seed = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7), squad = new Squad(this.tall, seed, size), u: Unit = { squad, drive, color, tones, shown: true, seats: squad.men.map(() => this.bodies.seat()) };
    squad.onShot = (m) => this.bodies.spark(this.out(m, this.bodies.muzzle(u.seats[m.i])), new THREE.Vector3(Math.cos(m.heading), 0, Math.sin(m.heading)), UP, m.own * 6 + m.rounds);
    squad.settle(drive); this.units.set(id, u); return squad;
  }
  has(id: string) { return this.units.has(id); }
  drop(id: string) { const u = this.units.get(id); if (u) { u.seats.forEach((s) => this.bodies.leave(s)); this.units.delete(id); } }
  drive(id: string, d: Drive, shown = true) { const u = this.units.get(id); if (u) { if (shown && !u.shown) u.squad.settle(d); u.drive = d; u.shown = shown; } }
  settle() { for (const u of this.units.values()) u.squad.settle(u.drive); }
  /** They fire at something in that direction. */
  fire(id: string, heading: number) { this.units.get(id)?.squad.fire(heading); }
  shock(id: string, power: number) { this.units.get(id)?.squad.shock(power); }
  /** A burst at a place: everybody within `r` ducks. */
  blast(x: number, z: number, r: number, power = 1) { for (const u of this.units.values()) { const d = Math.hypot(u.drive.x - x, u.drive.z - z); if (d < r) u.squad.shock(power * (1 - (d / r) * 0.6)); } }

  /** From a man's own frame to the field. */
  private frame = new THREE.Matrix4(); private X = new THREE.Vector3(); private Y = new THREE.Vector3(); private Z = new THREE.Vector3();
  private seatOf(m: Man, ahead: number, right: number, flat: number) {
    const c = Math.cos(m.heading), s = Math.sin(m.heading), a = ahead * flat, r = right * flat, T = this.tall * sizeOf(m);
    this.X.set(c, a, s).normalize(); this.Z.set(-s, r, c); this.Y.crossVectors(this.Z, this.X).normalize(); this.Z.crossVectors(this.X, this.Y);
    this.frame.makeBasis(this.X, this.Y, this.Z); const e = this.frame.elements; for (let i = 0; i < 11; i++) e[i] *= T; e[12] = m.x; e[13] = this.ground(m.x, m.z); e[14] = m.z; return this.frame;
  }
  private out(m: Man, v: readonly number[]) { const c = Math.cos(m.heading), s = Math.sin(m.heading), T = this.tall * sizeOf(m); return new THREE.Vector3(m.x + (c * v[0] - s * v[2]) * T, this.ground(m.x, m.z) + v[1] * T, m.z + (s * v[0] + c * v[2]) * T); }

  private turn = 0; private view = new THREE.Frustum(); private pv = new THREE.Matrix4(); private ball = new THREE.Sphere();
  /** Lets `dt` seconds pass and lays everything out for a screen `high` points high. */
  update(dt: number, camera: THREE.PerspectiveCamera, high: number) {
    for (const u of this.units.values()) if (u.shown) u.squad.update(dt, u.drive);
    if (!this.ready) return;
    this.turn++; this.view.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const T = this.tall, need = new Map<string, number>(); for (const u of this.units.values()) need.set(u.color, (need.get(u.color) ?? 0) + u.seats.length);
    const scale = high / (2 * Math.tan((camera.fov * Math.PI) / 360)), eye = camera.position; let bank = 0; this.bodies.begin(need);
    for (const u of this.units.values()) {
      if (!u.shown) continue;
      for (const m of u.squad.men) {
        if (m.gone) continue;
        const y = this.ground(m.x, m.z); this.ball.center.set(m.x, y + T * 0.5, m.z); this.ball.radius = T * 2.5;   // with room for his shadow
        if (!this.view.intersectsSphere(this.ball)) continue;
        const fine = this.bodies.fineness((T * scale) / Math.max(0.01, eye.distanceTo(this.ball.center))), seat = u.seats[m.i], co = Math.cos(m.heading), si = Math.sin(m.heading), d = T * 0.3;
        const gx = (this.ground(m.x + d, m.z) - this.ground(m.x - d, m.z)) / (2 * d), gz = (this.ground(m.x, m.z + d) - this.ground(m.x, m.z - d)) / (2 * d), ahead = Math.max(-0.7, Math.min(0.7, gx * co + gz * si)), right = Math.max(-0.7, Math.min(0.7, gz * co - gx * si));
        this.bodies.pose(m, seat, ahead, right); this.bodies.put(u.color, fine, this.seatOf(m, ahead, right, lying()), seat, u.tones[m.i % u.tones.length] ?? 0);
      }
      const o = u.squad.men[0].order;
      if (o.cover > 0 && u.drive.dug && bank < 64) {   // the bank they threw up in front of them
        const dv = u.drive, a = dv.heading, x = dv.x + Math.cos(a) * T * 0.62, z = dv.z + Math.sin(a) * T * 0.62;
        this.frame.makeRotationY(-a).scale(this.X.set(T, T * o.cover * 0.92, T)).setPosition(dv.x, (this.ground(x, z) + this.ground(dv.x, dv.z)) / 2, dv.z); this.banks.setMatrixAt(bank++, this.frame);
      }
    }
    this.bodies.end(dt, T);
    this.banks.count = bank; this.banks.visible = bank > 0; if (bank) this.banks.instanceMatrix.needsUpdate = true;
  }

  dispose() { this.bodies.dispose(); this.banks.geometry.dispose(); (this.banks.material as THREE.Material).dispose(); this.banks.dispose(); this.units.clear(); }
}
const UP = new THREE.Vector3(0, 1, 0);

/** The bank of a dug-in squad, one man high at full scale: earth thrown up in a shallow arc, sandbags along its crest. */
function parapet() {
  const P: number[] = [], C: number[] = [], I: number[] = [], N = 28, prof: [number, number, number][] = [[-0.12, -0.3, 0.5], [-0.09, 0.62, 0.62], [0, 0.78, 0.85], [0.16, 0.6, 1], [0.5, -0.3, 0.8]], rnd = (i: number) => { const s = Math.sin(i * 127.1) * 43758.5; return s - Math.floor(s); };
  const at = (k: number) => { const z = (k / N - 0.5) * 3, end = Math.min(1, (1.5 - Math.abs(z)) * 3); return [0.6 - z * z * 0.12, z, Math.sqrt(Math.max(0, end))] as const; };
  for (let k = 0; k <= N; k++) { const [x, z, e] = at(k); prof.forEach(([dx, y, l], j) => { P.push(x + dx * (0.7 + 0.3 * e) + (rnd(k * 5 + j) - 0.5) * 0.05, y < 0 ? y : y * e + (rnd(k * 7 + j) - 0.5) * 0.07, z); const v = l * (0.8 + 0.4 * rnd(k * 3 + j)); C.push(0.16 * v, 0.115 * v, 0.07 * v); }); }
  const J = prof.length; for (let k = 0; k < N; k++) for (let j = 0; j < J - 1; j++) { const a = k * J + j, b = a + J; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const bag = new THREE.SphereGeometry(1, 7, 5), bp = bag.attributes.position, bi = bag.index!;
  for (let q = 0; q < 13; q++) for (const row of q % 2 ? [0] : [0, 1]) {
    const k = ((q + 0.5) / 13) * N, [x, z, e] = at(k), b = P.length / 3, s = 0.9 + rnd(q + row * 50) * 0.25, v = 0.75 + rnd(q * 3 + row) * 0.35; if (e < 0.7) continue;
    for (let i = 0; i < bp.count; i++) { const sq = (n: number) => Math.sign(n) * Math.abs(n) ** 0.7; P.push(x + 0.02 + sq(bp.getX(i)) * 0.075 * s, 0.76 * e + row * 0.17 + sq(bp.getY(i)) * 0.115, z + (row ? 0.09 : 0) + sq(bp.getZ(i)) * 0.125 * s); const l = v * (0.75 + 0.3 * bp.getY(i)); C.push(0.3 * l, 0.25 * l, 0.165 * l); }
    for (let i = 0; i < bi.count; i++) I.push(b + bi.getX(i));
  }
  bag.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
