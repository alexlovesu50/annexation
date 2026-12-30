// Draws the men of all squads on a field, hundreds of them in a handful of calls. The states come from fsm.ts, the joints
// from poses.ts; here the joints of every man go into one row of a texture, and the graphics card bends one shared body
// for each of them. Near men are drawn finely, far ones with a fraction of the corners.
import * as THREE from 'three';
import { SKINS } from '../../shared/people';
import { armour } from '../globe/finish';
import { livery } from '../globe/look';
import { lampColor } from '../globe/marks';
import { gently } from '../globe/steps';
import { onTouch } from '../globe/pace';
import { soldier } from './body';
import { Squad, type Drive, type Man } from './fsm';
import { BONES, bones, lying, muzzle } from './poses';

/** Size on the screen, in points, down to which a man is drawn finely, and simply; below it only his outline counts. */
const NEAR = 105, MIDDLE = 44;
const WIDE = BONES * 3;

let bodies: Promise<THREE.BufferGeometry[]> | null = null;
/** The three bodies, made once, in small steps. */
export const loadSoldiers = () => (bodies ??= (async () => { const out: THREE.BufferGeometry[] = []; for (const f of [0, 1, 2] as const) out.push(await gently(soldier(f))); return out; })());

const DECL = `#include <common>
  attribute vec3 joint; attribute vec3 seat; uniform highp sampler2D joints;
  mat4 jointOf(float b) { int x = int(b + 0.5) * 3, y = int(seat.x + 0.5);
    vec4 r = texelFetch(joints, ivec2(x, y), 0), s = texelFetch(joints, ivec2(x + 1, y), 0), t = texelFetch(joints, ivec2(x + 2, y), 0);
    return mat4(r.x, s.x, t.x, 0.0, r.y, s.y, t.y, 0.0, r.z, s.z, t.z, 0.0, r.w, s.w, t.w, 1.0); }`;
const BEND = 'mat4 bent = jointOf(joint.x); if (joint.z > 0.001) bent = bent * (1.0 - joint.z) + jointOf(joint.y) * joint.z;';

interface Unit { squad: Squad; drive: Drive; color: string; seats: number[]; tones: number[]; shown: boolean }
interface Nation { meshes: THREE.InstancedMesh[]; seats: THREE.InstancedBufferAttribute[]; mats: THREE.Material[] }

export class Crew {
  readonly group = new THREE.Group();
  private units = new Map<string, Unit>(); private nations = new Map<string, Nation>();
  private free: number[] = []; private rows = 0; private data = new Float32Array(0);
  private joints = { value: null as THREE.DataTexture | null };
  private shapes: THREE.BufferGeometry[] | null = null; private gone = false;
  private depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  private flashes: { at: THREE.Vector3; way: THREE.Vector3; age: number; turn: number }[] = []; private flash: THREE.InstancedMesh; private banks: THREE.InstancedMesh;
  /** Men and corners drawn in the last frame, for measuring. */
  drawn = { men: 0, corners: 0 };

  /** `ground`: height of the field at a place. `prepare`: has the graphics card build what is needed before it is shown. */
  constructor(private ground: (x: number, z: number) => number, readonly tall: number, prepare?: (o: THREE.Object3D) => Promise<unknown>) {
    this.grow(64);
    this.depth.onBeforeCompile = (s) => { s.uniforms.joints = this.joints; s.vertexShader = s.vertexShader.replace('#include <common>', DECL).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND}\ntransformed = (bent * vec4(transformed, 1.0)).xyz;`); };
    this.depth.customProgramCacheKey = () => 'soldiers-depth';
    this.flash = new THREE.InstancedMesh(flame(), new THREE.MeshBasicMaterial({ map: glare(), color: new THREE.Color(3.2, 2.1, 1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 96);
    this.banks = new THREE.InstancedMesh(parapet(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 64);
    for (const m of [this.flash, this.banks]) { m.count = 0; m.frustumCulled = false; this.group.add(m); }
    this.banks.castShadow = this.banks.receiveShadow = true; this.flash.userData.glows = true;
    void loadSoldiers().then(async (s) => {
      if (this.gone) return; const first = [...this.units.values()][0]?.color; this.shapes = s;
      if (prepare && first) { this.nation(first, 1); this.waiting = true; await prepare(this.group); this.waiting = false; }
    });
  }
  private waiting = false;
  get ready() { return !!this.shapes && !this.waiting; }

  /** `tones`: which skin each of the men has (people.ts). */
  add(id: string, color: string, tones: number[], drive: Drive, size = 4) {
    const seed = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7), squad = new Squad(this.tall, seed, size);
    const u: Unit = { squad, drive, color, tones, shown: true, seats: squad.men.map(() => { if (!this.free.length) this.grow(this.rows * 2); return this.free.pop()!; }) };
    squad.onShot = (m) => { const v = muzzle(this.data, u.seats[m.i] * WIDE * 4, [0, 0, 0]); this.flashes.push({ at: this.out(m, v, new THREE.Vector3()), way: new THREE.Vector3(Math.cos(m.heading), 0, Math.sin(m.heading)), age: 0, turn: m.own * 6 + m.rounds }); };
    squad.settle(drive); this.units.set(id, u); return squad;
  }
  /** Teaches the joints to a material that a whole scene is drawn with; everything that is no soldier stays as it is. */
  bend(m: THREE.Material) {
    m.onBeforeCompile = (s) => {
      s.uniforms.joints = this.joints; s.vertexShader = s.vertexShader.replace('#include <common>', DECL).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nmat4 bent = mat4(1.0); if (seat.z > 0.5) { bent = jointOf(joint.x); if (joint.z > 0.001) bent = bent * (1.0 - joint.z) + jointOf(joint.y) * joint.z; }\nobjectNormal = mat3(bent) * objectNormal;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (bent * vec4(transformed, 1.0)).xyz;');
    };
    m.customProgramCacheKey = () => 'soldiers-normal'; m.needsUpdate = true;
  }
  has(id: string) { return this.units.has(id); }
  drop(id: string) { const u = this.units.get(id); if (u) { this.free.push(...u.seats); this.units.delete(id); } }
  drive(id: string, d: Drive, shown = true) { const u = this.units.get(id); if (u) { if (shown && !u.shown) u.squad.settle(d); u.drive = d; u.shown = shown; } }
  settle() { for (const u of this.units.values()) u.squad.settle(u.drive); }
  /** They fire at something in that direction. */
  fire(id: string, heading: number) { this.units.get(id)?.squad.fire(heading); }
  shock(id: string, power: number) { this.units.get(id)?.squad.shock(power); }
  /** A burst at a place: everybody within `r` ducks. */
  blast(x: number, z: number, r: number, power = 1) { for (const u of this.units.values()) { const d = Math.hypot(u.drive.x - x, u.drive.z - z); if (d < r) u.squad.shock(power * (1 - (d / r) * 0.6)); } }

  private grow(rows: number) {
    const data = new Float32Array(rows * WIDE * 4); data.set(this.data); for (let i = rows - 1; i >= this.rows; i--) this.free.push(i);
    this.data = data; this.rows = rows; this.joints.value?.dispose();
    const t = (this.joints.value = new THREE.DataTexture(data, WIDE, rows, THREE.RGBAFormat, THREE.FloatType)); t.needsUpdate = true;
  }
  private nation(color: string, need: number): Nation {
    let n = this.nations.get(color);
    if (n && n.seats[0].count >= need) return n;
    const room = Math.max(16, need, (n?.seats[0].count ?? 0) * 2); if (n) for (const m of n.meshes) { this.group.remove(m); m.geometry.dispose(); m.dispose(); }
    const mats = n?.mats ?? [this.paint(color)], seats: THREE.InstancedBufferAttribute[] = [];
    const meshes = this.shapes!.map((shape) => {
      const g = new THREE.BufferGeometry(); g.setIndex(shape.index); for (const k in shape.attributes) g.setAttribute(k, shape.attributes[k]);
      const seat = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3); seat.setUsage(THREE.DynamicDrawUsage); g.setAttribute('seat', seat); seats.push(seat);
      const m = new THREE.InstancedMesh(g, mats[0], room); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = this.depth; m.raycast = () => {};
      this.group.add(m); return m;
    });
    this.nations.set(color, (n = { meshes, seats, mats })); return n;
  }
  private paint(color: string) {
    const m = armour(new THREE.MeshStandardMaterial({ vertexColors: true }), lampColor(color), livery(color), SKINS.map((c) => new THREE.Color(c).multiplyScalar(0.8))), dress = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      dress.call(m, s, r); s.uniforms.joints = this.joints;
      s.vertexShader = s.vertexShader.replace('#include <common>', DECL).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${BEND}\nobjectNormal = mat3(bent) * objectNormal;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (bent * vec4(transformed, 1.0)).xyz;')
        .replace('#include <project_vertex>', 'if (band.w >= 8.0) vBand.w += 8.0 * seat.y;\n#include <project_vertex>');
    };
    m.customProgramCacheKey = () => 'soldiers'; return m;
  }

  /** From a man's own frame to the field. */
  private frame = new THREE.Matrix4(); private X = new THREE.Vector3(); private Y = new THREE.Vector3(); private Z = new THREE.Vector3();
  private seatOf(m: Man, ahead: number, right: number, flat: number) {
    const c = Math.cos(m.heading), s = Math.sin(m.heading), a = ahead * flat, r = right * flat, T = this.tall;
    this.X.set(c, a, s).normalize(); this.Z.set(-s, r, c); this.Y.crossVectors(this.Z, this.X).normalize(); this.Z.crossVectors(this.X, this.Y);
    this.frame.makeBasis(this.X, this.Y, this.Z); const e = this.frame.elements; for (let i = 0; i < 11; i++) e[i] *= T; e[12] = m.x; e[13] = this.ground(m.x, m.z); e[14] = m.z; return this.frame;
  }
  private out(m: Man, v: readonly number[], o: THREE.Vector3) { const c = Math.cos(m.heading), s = Math.sin(m.heading), T = this.tall; return o.set(m.x + (c * v[0] - s * v[2]) * T, this.ground(m.x, m.z) + v[1] * T, m.z + (s * v[0] + c * v[2]) * T); }

  private turn = 0; private count = new Map<string, number[]>(); private view = new THREE.Frustum(); private pv = new THREE.Matrix4(); private ball = new THREE.Sphere();
  /** Lets `dt` seconds pass and lays everything out for a screen `high` points high. */
  update(dt: number, camera: THREE.PerspectiveCamera, high: number) {
    for (const u of this.units.values()) if (u.shown) u.squad.update(dt, u.drive);
    if (!this.ready) return;
    this.turn++; this.count.clear(); this.drawn = { men: 0, corners: 0 };
    this.view.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const T = this.tall, need = new Map<string, number>(); for (const u of this.units.values()) need.set(u.color, (need.get(u.color) ?? 0) + u.seats.length);
    const scale = (high / (2 * Math.tan((camera.fov * Math.PI) / 360))) * (onTouch() ? 0.7 : 1), eye = camera.position; let bank = 0;
    for (const [color, n] of need) this.nation(color, n);
    for (const u of this.units.values()) {
      if (!u.shown) continue;
      const n = this.nations.get(u.color)!, c = this.count.get(u.color) ?? this.count.set(u.color, [0, 0, 0]).get(u.color)!;
      for (const m of u.squad.men) {
        if (m.gone) continue;
        const y = this.ground(m.x, m.z); this.ball.center.set(m.x, y + T * 0.5, m.z); this.ball.radius = T * 2.5;   // with room for his shadow
        if (!this.view.intersectsSphere(this.ball)) continue;
        const size = (T * scale) / Math.max(0.01, eye.distanceTo(this.ball.center)), fine = size > NEAR ? 0 : size > MIDDLE ? 1 : 2, seat = u.seats[m.i], co = Math.cos(m.heading), si = Math.sin(m.heading), d = T * 0.3;
        const gx = (this.ground(m.x + d, m.z) - this.ground(m.x - d, m.z)) / (2 * d), gz = (this.ground(m.x, m.z + d) - this.ground(m.x, m.z - d)) / (2 * d), ahead = Math.max(-0.7, Math.min(0.7, gx * co + gz * si)), right = Math.max(-0.7, Math.min(0.7, gz * co - gx * si));
        // the joints of men who are mere dots are worked out in turns
        if (fine < 2 || (this.turn + seat) % 2 === 0 || m.fall > 0) bones(m, this.data, seat * WIDE * 4, ahead, right);
        const i = c[fine]++; n.meshes[fine].setMatrixAt(i, this.seatOf(m, ahead, right, lying())); n.seats[fine].setXYZ(i, seat, u.tones[m.i % u.tones.length] ?? 0, 1); this.drawn.men++;
      }
      const o = u.squad.men[0].order;
      if (o.cover > 0 && u.drive.dug && bank < 64) {   // the bank they threw up in front of them
        const dv = u.drive, a = dv.heading, x = dv.x + Math.cos(a) * T * 0.62, z = dv.z + Math.sin(a) * T * 0.62;
        this.frame.makeRotationY(-a).scale(this.X.set(T, T * o.cover * 0.92, T)).setPosition(dv.x, (this.ground(x, z) + this.ground(dv.x, dv.z)) / 2, dv.z); this.banks.setMatrixAt(bank++, this.frame);
      }
    }
    for (const [color, n] of this.nations) { const c = this.count.get(color); n.meshes.forEach((m, f) => { m.count = c?.[f] ?? 0; m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = n.seats[f].needsUpdate = true; this.drawn.corners += m.count * m.geometry.attributes.position.count; } }); }
    this.joints.value!.needsUpdate = true;
    this.banks.count = bank; this.banks.visible = bank > 0; if (bank) this.banks.instanceMatrix.needsUpdate = true;

    // the flash of each shot: there for a blink
    let k = 0; this.flashes = this.flashes.filter((f) => f.age < 0.055).slice(-96);
    for (const f of this.flashes) {
      const s = T * (0.34 + 0.12 * Math.sin(f.turn * 7)) * (1 - f.age / 0.09); this.X.copy(f.way); this.Z.set(-f.way.z, 0, f.way.x); this.Y.set(0, 1, 0);
      this.frame.makeBasis(this.X, this.Y, this.Z).multiply(this.pv.makeRotationX(f.turn)).scale(this.X.set(s, s, s)).setPosition(f.at); this.flash.setMatrixAt(k++, this.frame); f.age += dt;
    }
    this.flash.count = k; this.flash.visible = k > 0; if (k) this.flash.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.gone = true; for (const n of this.nations.values()) { for (const m of n.meshes) { m.geometry.dispose(); m.dispose(); } for (const m of n.mats) m.dispose(); }
    for (const m of [this.flash, this.banks]) { m.geometry.dispose(); (m.material as THREE.MeshBasicMaterial).map?.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
    this.joints.value?.dispose(); this.depth.dispose(); this.units.clear(); this.nations.clear();
  }
}

/** A tongue of flame, seen from the side and from the front. */
function flame() {
  const g = new THREE.BufferGeometry(), p: number[] = [], t: number[] = [], i: number[] = [];
  for (const [ay, az] of [[1, 0], [0, 1]]) { const b = p.length / 3; for (const [x, w] of [[-0.1, -0.26], [0.95, -0.26], [0.95, 0.26], [-0.1, 0.26]]) { p.push(x, w * ay, w * az); t.push((x + 0.1) / 1.05, w / 0.52 + 0.5); } i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const b = p.length / 3; for (const [y, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(0.05, y * 0.24, z * 0.24); t.push(0.22 + y * 0.2, 0.5 + z * 0.48); } i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(i); return g;
}
function glare() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 32; const x = c.getContext('2d')!; x.scale(1, 0.5);
  const g = x.createRadialGradient(14, 32, 0, 14, 32, 30); g.addColorStop(0, '#fff'); g.addColorStop(0.3, 'rgba(255,220,150,.9)'); g.addColorStop(1, 'rgba(255,120,30,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.globalCompositeOperation = 'lighter'; const l = x.createLinearGradient(10, 0, 62, 0); l.addColorStop(0, 'rgba(255,220,160,.8)'); l.addColorStop(1, 'rgba(255,110,30,0)'); x.fillStyle = l; x.beginPath(); x.moveTo(10, 20); x.quadraticCurveTo(40, 24, 62, 32); x.quadraticCurveTo(40, 40, 10, 44); x.fill();
  const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; return m;
}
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
