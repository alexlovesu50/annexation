// Draws men, hundreds of them in a handful of calls. The joints of every man (poses.ts) go into one row of a texture, and
// the graphics card bends one shared body for each of them. Near men are drawn finely, far ones with a fraction of the
// corners. Who stands where is up to crew.ts (the battlefield) and garrison.ts (the globe).
import * as THREE from 'three';
import { SKINS } from '../../shared/people';
import { armour } from '../globe/finish';
import { livery } from '../globe/look';
import { lampColor } from '../globe/marks';
import { gently } from '../globe/steps';
import { onTouch } from '../globe/pace';
import { soldier } from './body';
import type { Man } from './fsm';
import { BONES, bones, muzzle } from './poses';

/** Sizes on the screen, in points, down to which each of the bodies is used; the last is for all below. */
const SIZES = [105, 44, 15];
const WIDE = BONES * 3;

let shapes: Promise<THREE.BufferGeometry[]> | null = null;
/** The bodies, made once, in small steps. */
export const loadSoldiers = () => (shapes ??= (async () => { const out: THREE.BufferGeometry[] = []; for (const f of [0, 1, 2, 3] as const) out.push(await gently(soldier(f))); return out; })());

const DECL = `#include <common>
  attribute vec3 joint; attribute vec3 seat; uniform highp sampler2D joints;
  mat4 jointOf(float b) { int x = int(b + 0.5) * 3, y = int(seat.x + 0.5);
    vec4 r = texelFetch(joints, ivec2(x, y), 0), s = texelFetch(joints, ivec2(x + 1, y), 0), t = texelFetch(joints, ivec2(x + 2, y), 0);
    return mat4(r.x, s.x, t.x, 0.0, r.y, s.y, t.y, 0.0, r.z, s.z, t.z, 0.0, r.w, s.w, t.w, 1.0); }`;
const BEND = 'mat4 bent = jointOf(joint.x); if (joint.z > 0.001) bent = bent * (1.0 - joint.z) + jointOf(joint.y) * joint.z;';


interface Nation { meshes: THREE.InstancedMesh[]; seats: THREE.InstancedBufferAttribute[]; mats: THREE.Material[]; n: number[] }

export class Bodies {
  readonly group = new THREE.Group();
  private nations = new Map<string, Nation>(); private shapes: THREE.BufferGeometry[] | null = null; private gone = false; private moved = false;
  private free: number[] = []; private rows = 0; private data = new Float32Array(0);
  private joints = { value: null as THREE.DataTexture | null };
  private depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  private flashes: { at: THREE.Vector3; way: THREE.Vector3; up: THREE.Vector3; age: number; turn: number }[] = []; private flash: THREE.InstancedMesh; private spots!: THREE.InstancedMesh; private spot = 0; private S = new THREE.Matrix4();
  /** Men and triangles drawn in the last frame, for measuring. */
  drawn = { men: 0, triangles: 0 };
  /** Resolves when men can be drawn. */
  readonly loaded: Promise<void>;

  constructor() {
    this.grow(64);
    this.depth.onBeforeCompile = (s) => { s.uniforms.joints = this.joints; s.vertexShader = s.vertexShader.replace('#include <common>', DECL).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND}\ntransformed = (bent * vec4(transformed, 1.0)).xyz;`); };
    this.depth.customProgramCacheKey = () => 'soldiers-depth';
    this.flash = new THREE.InstancedMesh(flame(), new THREE.MeshBasicMaterial({ map: glare(), color: new THREE.Color(3.2, 2.1, 1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 96);
    this.flash.count = 0; this.flash.frustumCulled = false; this.flash.userData.glows = true; this.flash.raycast = () => {}; this.group.add(this.flash);
    this.room(64);
    this.loaded = loadSoldiers().then((s) => { if (!this.gone) this.shapes = s; });
  }
  get ready() { return !!this.shapes; }

  /** A row for a man's joints, and back again. */
  seat() { if (!this.free.length) this.grow(this.rows * 2); return this.free.pop()!; }
  leave(seat: number) { this.free.push(seat); }
  /** Works out a man's joints; the ground rises by `ahead` and `right` under him. */
  pose(m: Man, seat: number, ahead = 0, right = 0) { bones(m, this.data, seat * WIDE * 4, ahead, right); this.moved = true; }
  /** Where his muzzle is, in his own frame. */
  muzzle(seat: number) { return muzzle(this.data, seat * WIDE * 4, [0, 0, 0]); }
  /** The flash of one shot at a place, towards `way`; it goes out by itself. */
  spark(at: THREE.Vector3, way: THREE.Vector3, up: THREE.Vector3, turn: number) { this.flashes.push({ at, way, up, age: 0, turn }); }

  /** Which body suits a man so many points high. */
  fineness(size: number) { const s = onTouch() ? size * 0.7 : size, i = SIZES.findIndex((q) => s > q); return i < 0 ? SIZES.length : i; }
  /** A frame begins: `need`: the most men of each nation. */
  begin(need: Map<string, number>) { for (const n of this.nations.values()) n.n.fill(0); for (const [color, k] of need) this.nation(color, k); this.drawn = { men: 0, triangles: 0 }; this.spot = 0; let all = 0; for (const k of need.values()) all += k; if (all > this.spots.instanceMatrix.count) this.room(all * 2); }
  /** Where he touches the ground it is a little darker: a soft shade that the sun's own shadow is too coarse for. */
  private room(n: number) {
    const old = this.spots as THREE.InstancedMesh | undefined, m = new THREE.InstancedMesh(old?.geometry ?? new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), old?.material ?? new THREE.MeshBasicMaterial({ map: shade(), color: 0, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), n);
    if (old) { this.group.remove(old); old.dispose(); } m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.userData.glows = true; m.raycast = () => {}; this.group.add(m); this.spots = m;
  }
  put(color: string, fine: number, at: THREE.Matrix4, seat: number, tone: number) { const n = this.nations.get(color)!, i = n.n[fine]++; n.meshes[fine].setMatrixAt(i, at); n.seats[fine].setXYZ(i, seat, tone, 1 + 0.98 * own(seat)); this.drawn.men++;
    if (fine < 3) { const o = seat * WIDE * 4, y = this.data[o + 5] * 0.53 + this.data[o + 7], low = Math.max(0, Math.min(1, (0.42 - y) / 0.3)), e = this.S.copy(at).elements, a = 0.46 + 0.62 * low, b = 0.4 + 0.1 * low; for (let k = 0; k < 3; k++) { e[12 + k] += e[4 + k] * 0.012 - e[k] * 0.1 * low; e[k] *= a; e[8 + k] *= b; } this.spots.setMatrixAt(this.spot++, this.S); }
  }
  /** `tall`: height of a man, for the flashes. */
  end(dt: number, tall: number) {
    for (const n of this.nations.values()) n.meshes.forEach((m, f) => { m.count = n.n[f]; m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = n.seats[f].needsUpdate = true; this.drawn.triangles += (m.count * m.geometry.index!.count) / 3; } });
    if (this.moved) { this.joints.value!.needsUpdate = true; this.moved = false; }
    this.spots.count = this.spot; this.spots.visible = this.spot > 0; if (this.spot) this.spots.instanceMatrix.needsUpdate = true;
    let k = 0; this.flashes = this.flashes.filter((f) => f.age < 0.055).slice(-96); const M = new THREE.Matrix4(), R = new THREE.Matrix4(), side = new THREE.Vector3(), s3 = new THREE.Vector3();
    for (const f of this.flashes) { const s = tall * (0.34 + 0.12 * Math.sin(f.turn * 7)) * (1 - f.age / 0.09); this.flash.setMatrixAt(k++, M.makeBasis(f.way, f.up, side.crossVectors(f.way, f.up)).multiply(R.makeRotationX(f.turn)).scale(s3.set(s, s, s)).setPosition(f.at)); f.age += dt; }
    this.flash.count = k; this.flash.visible = k > 0; if (k) this.flash.instanceMatrix.needsUpdate = true;
  }
  /** Makes what men of this colour are drawn with, for building programs ahead of time. */
  prepare(color: string) { if (this.shapes) this.nation(color, 1); }

  /** Teaches the joints to a material that a whole scene is drawn with; everything that is no soldier stays as it is. */
  bend(m: THREE.Material) {
    m.onBeforeCompile = (s) => {
      s.uniforms.joints = this.joints; s.vertexShader = s.vertexShader.replace('#include <common>', DECL).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nmat4 bent = mat4(1.0); if (seat.z > 0.5) { bent = jointOf(joint.x); if (joint.z > 0.001) bent = bent * (1.0 - joint.z) + jointOf(joint.y) * joint.z; }\nobjectNormal = mat3(bent) * objectNormal;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (bent * vec4(transformed, 1.0)).xyz;');
    };
    m.customProgramCacheKey = () => 'soldiers-normal'; m.needsUpdate = true;
  }
  private grow(rows: number) {
    const data = new Float32Array(rows * WIDE * 4); data.set(this.data); for (let i = rows - 1; i >= this.rows; i--) this.free.push(i);
    this.data = data; this.rows = rows; this.joints.value?.dispose();
    const t = (this.joints.value = new THREE.DataTexture(data, WIDE, rows, THREE.RGBAFormat, THREE.FloatType)); t.needsUpdate = true;
  }
  /** Gives a mesh back, but not the corners it shares with those of the other nations. */
  private shed(m: THREE.InstancedMesh) { const g = m.geometry; for (const k of Object.keys(g.attributes)) if (k !== 'seat') g.deleteAttribute(k); g.setIndex(null); g.dispose(); m.dispose(); }
  private nation(color: string, need: number): Nation {
    let n = this.nations.get(color);
    if (n && n.seats[0].count >= need) return n;
    const room = Math.max(16, need, (n?.seats[0].count ?? 0) * 2); if (n) for (const m of n.meshes) { this.group.remove(m); this.shed(m); }
    const mats = n?.mats ?? [this.paint(color)], seats: THREE.InstancedBufferAttribute[] = [];
    const meshes = this.shapes!.map((shape) => {
      const g = new THREE.BufferGeometry(); g.setIndex(shape.index); for (const k in shape.attributes) g.setAttribute(k, shape.attributes[k]);
      const seat = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3); seat.setUsage(THREE.DynamicDrawUsage); g.setAttribute('seat', seat); seats.push(seat);
      const m = new THREE.InstancedMesh(g, mats[0], room); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = this.depth; m.raycast = () => {};
      this.group.add(m); return m;
    });
    this.nations.set(color, (n = { meshes, seats, mats, n: meshes.map(() => 0) })); return n;
  }
  private paint(color: string) {
    const m = armour(new THREE.MeshStandardMaterial({ vertexColors: true }), lampColor(color), livery(color), SKINS.map((c) => new THREE.Color(c).multiplyScalar(0.8))), dress = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      dress.call(m, s, r); s.uniforms.joints = this.joints;
      s.vertexShader = s.vertexShader.replace('#include <common>', DECL).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${BEND}\nobjectNormal = mat3(bent) * objectNormal;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (bent * vec4(transformed, 1.0)).xyz;')
        .replace('#include <color_vertex>', '#include <color_vertex>\nif (band.w < 0.001) vColor.rgb *= mix(vec3(0.84, 0.85, 0.88), vec3(1.14, 1.1, 1.02), seat.z - 1.0);')   // washed more or less often
        .replace('#include <project_vertex>', 'if (band.w >= 8.0) vBand.w += 8.0 * seat.y;\n#include <project_vertex>');
    };
    m.customProgramCacheKey = () => 'soldiers'; return m;
  }

  dispose() {
    this.gone = true; for (const n of this.nations.values()) { for (const m of n.meshes) this.shed(m); for (const m of n.mats) m.dispose(); }
    this.spots.geometry.dispose(); ((m) => { m.map?.dispose(); m.dispose(); })(this.spots.material as THREE.MeshBasicMaterial); this.spots.dispose();
    this.flash.geometry.dispose(); (this.flash.material as THREE.MeshBasicMaterial).map?.dispose(); (this.flash.material as THREE.Material).dispose(); this.flash.dispose(); this.joints.value?.dispose(); this.depth.dispose(); this.nations.clear();
  }
}

/** A number of its own for every seat, 0…1. */
const own = (seat: number) => { const s = Math.sin(seat * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); };
function shade() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [k, a] of [[0, 0.95], [0.35, 0.62], [0.7, 0.16], [1, 0]]) g.addColorStop(k, `rgba(255,255,255,${a})`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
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
