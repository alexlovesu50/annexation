// A speech in a full house, in the round: who sits where, what they are made of, how they are lit and where the camera is.
// The room is room.ts, a body person.ts, its movement rig.ts. Hall.tsx shows it, in the game and in the trailer.
import * as THREE from 'three';
import { onTouch } from '../globe/pace';
import { breathe } from '../globe/steps';
import { build, whole, type Cut, type Part } from './person';
import { Gaze, JOINTS, TALL, bones, chance, ease, guest, leading, rest, type Guest } from './rig';
import { DEEP, END, FLOOR, LECTERN, ROW, STAGE, TIERS, WIDE, room, seat, type Room } from './room';

export type Mode = 'waiting' | 'speaking' | 'thanks';
/** What goes on in the hall: nobody at the lectern yet; the leader speaks; the leader has spoken and the hall answers. */
export interface Act { mode: Mode; share: number; /** how loud the speaker is now, 0…1 */ voice?: () => number; /** seconds the picture will last; the cut to the hall comes in time */ secs?: number }
export interface Show extends Act { color: string; world: boolean; seed: number; skin: string; /** the leader is a woman */ woman?: boolean }

const TEXELS = JOINTS * 3;
const BONE = (row: string) => `uniform highp sampler2D joints; attribute vec3 joint; ${row === '0.0' ? '' : 'attribute float row;'}
  mat4 jointOf(float b) { int x = int(b + 0.5) * 3, y = int(${row} + 0.5); vec4 r = texelFetch(joints, ivec2(x, y), 0), s = texelFetch(joints, ivec2(x + 1, y), 0), t = texelFetch(joints, ivec2(x + 2, y), 0);
    return mat4(r.x, s.x, t.x, 0.0, r.y, s.y, t.y, 0.0, r.z, s.z, t.z, 0.0, r.w, s.w, t.w, 1.0); }`;
const BEND = 'mat4 bent = jointOf(joint.x); if (joint.z > 0.001) bent = bent * (1.0 - joint.z) + jointOf(joint.y) * joint.z;';
/** The bones of so many people, as a picture the graphics card can read. */
class Bones { data: Float32Array<ArrayBuffer>; tex: THREE.DataTexture; constructor(readonly n: number) { this.data = new Float32Array(n * TEXELS * 4); this.tex = new THREE.DataTexture(this.data, TEXELS, n, THREE.RGBAFormat, THREE.FloatType); } }
/** Teaches a material to bend with them. `tint`: everybody has colours of their own. */
function bending<T extends THREE.Material>(m: T, b: Bones, many: boolean, tint = false): T {
  const row = many ? 'row' : '0.0', alive = m.userData.alive as THREE.Color | undefined;
  m.onBeforeCompile = (s) => {
    s.uniforms.joints = { value: b.tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BONE(row)}${tint ? '\nattribute float slot; attribute vec3 own0, own1, own2; varying float vRough;' : ''}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${BEND}\nobjectNormal = mat3(bent) * objectNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${s.vertexShader.includes('<beginnormal_vertex>') ? '' : BEND}\ntransformed = (bent * vec4(transformed, 1.0)).xyz;`);
    // thin places let light through: where a face has more blood it glows a very little of its own (ears, nose, cheeks, lips)
    if (alive) { s.uniforms.alive = { value: alive }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 alive;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += alive * clamp(1.0 - vColor.g / max(vColor.r, 0.001), 0.0, 0.5);'); }
    if (tint) {
      s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= slot < 0.5 ? own0 : slot < 1.5 ? own1 : slot < 2.5 ? own2 : slot < 3.5 ? vec3(0.62, 0.62, 0.64) : vec3(0.02); vRough = slot < 0.5 ? 0.6 : slot < 1.5 ? 0.72 : slot < 3.5 ? 0.9 : 0.45;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRough;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRough;');
    }
  };
  m.customProgramCacheKey = () => `hall-${many}-${tint}-${!!m.userData.alive}`; return m;
}
const depthOf = (b: Bones, many: boolean) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = (s) => { s.uniforms.joints = { value: b.tex }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BONE(many ? 'row' : '0.0')}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND}\ntransformed = (bent * vec4(transformed, 1.0)).xyz;`); }; m.customProgramCacheKey = () => `hall-depth-${many}`; return m; };

function picture(w: number, h: number, f: (c: CanvasRenderingContext2D, r: () => number) => void, seed = 1) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; f(cv.getContext('2d')!, chance(seed)); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
/** Strands of hair; the weave of worsted; the pores of skin. All as heights. */
const strands = () => picture(256, 256, (c, r) => { c.fillStyle = '#777'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { const x = r() * 256, l = r(); c.strokeStyle = `rgba(${l > 0.5 ? '255,255,255' : '0,0,0'},${0.12 + r() * 0.3})`; c.lineWidth = 0.6 + r() * 1.5; for (const d of [-256, 0, 256]) { c.beginPath(); c.moveTo(x + d, -4); c.bezierCurveTo(x + d + (r() - 0.5) * 14, 80, x + d + (r() - 0.5) * 14, 170, x + d, 260); c.stroke(); } } }, 3);
const weave = () => picture(64, 64, (c, r) => { for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const t = ((x + y) % 4) / 3, v = Math.round(90 + 90 * t + r() * 50); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, y, 1, 1); } }, 5);
const pores = () => picture(256, 256, (c, r) => { c.fillStyle = '#888'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 5200; i++) { const l = r(); c.fillStyle = `rgba(${l > 0.45 ? '255,255,255' : '0,0,0'},${0.05 + r() * 0.16})`; c.beginPath(); c.arc(r() * 256, r() * 256, 0.5 + r() * 1.3, 0, 7); c.fill(); } }, 9);
const glow = (stops: [number, string][]) => picture(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); stops.forEach(([k, v]) => g.addColorStop(k, v)); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });

const SKIN = ['#e6b996', '#d3a07a', '#b98158', '#8f5c39', '#64402a', '#f0c8ab'], HAIR = ['#1a1310', '#241a14', '#3a281b', '#4d3524', '#14100f', '#5f5650', '#8b8580', '#6a4526'], DRESS = ['#232a3b', '#2b2b30', '#3a2f2c', '#1d2a33', '#4a3f38', '#35293d', '#26382f', '#4b2a2c', '#5a5148', '#2b3550'];

/** What a scene of the same hall can use again: bodies are made once. */
let bodies: Promise<{ leader: ReturnType<typeof build>; woman: ReturnType<typeof build>; rows: THREE.BufferGeometry[]; far: THREE.BufferGeometry }> | null = null;
export const bodiesOf = () => (bodies ??= (async () => { const leader = build(0, 0); await breathe(); const woman = build(0, 1, true); await breathe(); const rows: THREE.BufferGeometry[] = []; for (const c of [0, 1, 2, 3] as Cut[]) { rows.push(whole(build(1, c))); await breathe(); } const far = whole(build(2, 0)); return { leader, woman, rows, far }; })());

interface Person extends Guest { at: THREE.Vector3; turn: number; row: number; tint: [THREE.Color, THREE.Color, THREE.Color]; cut: Cut; seat: number }

export class HallScene {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(26, 1.6, 0.3, 60); readonly renderer: THREE.WebGLRenderer;
  private room!: Room; private people: Person[] = []; private crowd!: Bones; private lead = new Bones(1); private leader = new THREE.Group(); private gaze: Gaze; private made: { dispose(): void }[] = [];
  private dust!: THREE.Points; private beams: THREE.Mesh[] = []; private flashes: { s: THREE.Sprite; at: number }[] = []; private t = 0; private loud = 0; private near = 0; private light = onTouch(); private cast: THREE.SpotLight[] = []; private frame = 0;
  /** A phone: fewer people, smaller shadows. */ get small() { return this.light; }
  private constructor(canvas: HTMLCanvasElement, private show: Show) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.gaze = new Gaze(chance(show.seed + 11));
    const r = this.renderer; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = true;
    this.scene.background = new THREE.Color(0x05070d); this.scene.fog = new THREE.Fog(0x0a0c14, 16, 46);
  }
  /** In steps, so that nothing else stands still meanwhile. */
  static async open(canvas: HTMLCanvasElement, show: Show, gone: () => boolean): Promise<HallScene | null> {
    const b = await bodiesOf(); if (gone()) return null;
    const h = new HallScene(canvas, show); try {
      h.weave = h.keep(weave()); h.room = room(show.color, show.world, show.seed, h.light, h.weave); h.scene.add(h.room.group); await breathe(); h.lights(); h.sky(); await breathe(); h.step(show.woman ? b.woman : b.leader); h.fill(b.rows, b.far); await breathe(); h.air();
      h.play(show); h.resize(); h.leader.visible = true; await h.renderer.compileAsync(h.scene, h.camera); if (gone()) { h.dispose(); return null; } h.play(show); h.update(0); return h;
    } catch (e) { h.dispose(); throw e; }
  }
  private keep<T extends { dispose(): void }>(x: T) { this.made.push(x); return x; }

  private lights() {
    const s = this.scene, K = new THREE.Color(0xffdcb6), head = new THREE.Vector3(0, STAGE + 1.35, LECTERN);
    // two warm lamps on the balconies, crossing on the leader; the one on the right leads
    this.room.lamps.forEach((p, i) => { const l = new THREE.SpotLight(K, i ? 300 : 84, 0, 0.15, 0.55, 2); l.position.copy(p); l.target.position.copy(head); l.castShadow = i === 1 || !this.light; l.shadow.mapSize.setScalar(this.light ? 1024 : 2048); l.shadow.camera.near = 6; l.shadow.camera.far = 20; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.012; l.shadow.radius = 3; s.add(l, l.target); if (l.castShadow) this.cast.push(l); });
    // from behind and above: a thin bright edge on hair and shoulders, which lifts the leader off the curtain
    for (const [x, c, k] of [[-2.6, 0xffe0b8, 46], [2.9, 0xa9c6ff, 40]] as const) { const l = new THREE.SpotLight(c, k, 0, 0.3, 0.7, 2); l.position.set(x, 6.4, LECTERN - 3.4); l.target.position.set(0, STAGE + 1.5, LECTERN); s.add(l, l.target); }
    // the stage gives its light back to the hall: this is what edges the heads of those who sit before it
    const back = new THREE.SpotLight(0xffd2a0, 620, 0, 1.15, 0.9, 1.6); back.position.set(0, 5.6, -2.2); back.target.position.set(0, 1.2, 12); s.add(back, back.target);
    const wash = new THREE.SpotLight(0xffd0a0, 170, 0, 1.25, 0.8, 2); wash.position.set(0, 8.1, -1.2); wash.target.position.set(0, 2.2, -5.4); s.add(wash, wash.target);
    const up = new THREE.PointLight(0xffb878, 70, 0, 2); up.position.set(0, 8.6, 7); s.add(up);   // what the lamps of the house give together
    s.add(new THREE.HemisphereLight(0x7f9bd6, 0x2a1a12, 0.75));
    const cool = new THREE.DirectionalLight(0x9db6ea, 0.8); cool.position.set(-8, 10, 12); s.add(cool);
  }
  /** What shines on polish, brass and eyes: a dark hall with its lamps. */
  private sky() {
    const s = new THREE.Scene(), g = new THREE.BoxGeometry(1, 1, 1), put = (c: number, k: number, x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
    put(0x1a1a24, 0.5, 0, 0, 0, 40, 24, 50); for (const k of [-1, 1]) { put(0xffc98e, 26, k * 11, 6, 9, 1.1, 1.1, 1.1); for (const y of [1, 4]) put(0xffb673, 2.4, k * 13, y, 6, 0.3, 0.35, 26); put(0x7ea2e8, 1.6, k * 15, 9, 4, 0.3, 3, 24); } put(0xffd0a0, 1.1, 0, 2, -12, 16, 8, 0.4);
    const p = new THREE.PMREMGenerator(this.renderer), t = p.fromScene(s, 0.02); this.scene.environment = t.texture; this.scene.environmentIntensity = 0.42; this.keep(t); p.dispose(); g.dispose(); s.traverse((o) => ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose());
  }

  /** The leader steps up. */
  private step(m: ReturnType<typeof build>) {
    const q = this.show, skin = ((c) => c.lerp(new THREE.Color().setScalar(c.r * 0.3 + c.g * 0.59 + c.b * 0.11), 0.17))(new THREE.Color(q.skin)), hair = this.keep(strands()), cloth = this.keep(this.weave.clone()), pore = this.keep(pores()); hair.repeat.set(1, 1); cloth.repeat.set(26, 26); cloth.needsUpdate = true; pore.repeat.set(7, 7);
    const P = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ vertexColors: true, ...o });
    const of: Record<Part, THREE.MeshPhysicalMaterial> = {
      // light goes into skin and comes out warmer: a red sheen where it falls off
      skin: P({ color: skin, roughness: 0.66, metalness: 0, bumpMap: pore, bumpScale: 1.1, sheen: 0.55, sheenColor: skin.clone().multiply(new THREE.Color(1, 0.42, 0.3)), sheenRoughness: 0.55, specularIntensity: 0.55 }),
      hair: P({ color: 0x2a1c14, roughness: 0.46, bumpMap: hair, bumpScale: q.woman ? 1.2 : 2.2, sheen: 0.5, sheenColor: new THREE.Color(0x7a5638), sheenRoughness: 0.35 }),
      cloth: P({ color: 0x1b2233, roughness: 0.9, bumpMap: cloth, bumpScale: 3, sheen: 0.6, sheenColor: new THREE.Color(0x1c2231), sheenRoughness: 0.8 }), shirt: P({ color: 0xe9e6df, roughness: 0.88, bumpMap: cloth, bumpScale: 0.3 }), tie: P({ color: new THREE.Color(q.world ? '#2f62a8' : q.color).multiplyScalar(0.8), roughness: 0.5, sheen: 0.5, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.35 }),
      leather: P({ color: 0x15100e, roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.3 }), sole: P({ color: 0x0b0908, roughness: 0.95 }), metal: P({ color: 0xe2bd70, metalness: 0.9, roughness: 0.25 }), eye: P({ color: 0xffffff, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03 }),
    };
    of.skin.userData.alive = skin.clone().multiply(new THREE.Color(0.3, 0.06, 0.035));
    const depth = this.keep(depthOf(this.lead, false));
    for (const part of m.parts.keys()) { const o = new THREE.Mesh(this.keep(m.geometry(part)), this.keep(bending(of[part], this.lead, false))); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.customDepthMaterial = depth; this.leader.add(o); }
    this.leader.position.set(0, STAGE, LECTERN); this.leader.visible = q.mode !== 'waiting'; this.scene.add(this.leader);
    // where the shoes meet the boards
    const spot = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(0.72, 0.56)), this.keep(new THREE.MeshBasicMaterial({ map: this.keep(glow([[0, 'rgba(0,0,0,.75)'], [0.5, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,0)']])), transparent: true, depthWrite: false }))); spot.rotation.x = -Math.PI / 2; spot.position.set(0, 0.004, 0.06); this.leader.add(spot);
  }

  /** Everybody else. Each has a seed: height, pace, colours, and when they rise. */
  private fill(shapes: THREE.BufferGeometry[], far: THREE.BufferGeometry) {
    const q = this.show, r = chance(q.seed + 3), list: Person[] = [], rows = this.light ? 9 : 13, chairs: THREE.Matrix4[] = [], M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
    const tint = (): Person['tint'] => [new THREE.Color(SKIN[Math.floor(r() * SKIN.length)]), new THREE.Color(HAIR[Math.floor(r() * HAIR.length)]), new THREE.Color(DRESS[Math.floor(r() * DRESS.length)]).multiplyScalar(0.8 + r() * 0.5)];
    for (let row = 0; row < rows; row++) { const z = ROW(row), y = FLOOR(z), half = this.light ? 9 : 14; for (let i = -half; i <= half; i++) {
      const x = (i + (row % 2) * 0.5) * 0.61; if (Math.abs(x) > 7.5 || (Math.abs(x) > 5.2 && Math.abs(x) < 6)) continue; const turn = Math.PI + Math.atan2(-x, z - LECTERN) * -0.7;   // the rows bend round the stage
      const at = new THREE.Vector3(x, y, z + Math.abs(x) ** 2 * -0.012); chairs.push(M.compose(at, Q.setFromEuler(E.set(0, turn, 0)), S.set(1, 1, 1)).clone());
      if (r() < 0.045) continue; const c = r(); list.push({ at, turn, row, tint: tint(), cut: c < 0.46 ? 0 : c < 0.72 ? 1 : c < 0.84 ? 2 : 3, seat: 0, size: 0.95 + r() * 0.1, pace: 0.9 + r() * 0.2, from: r() * 40, up: Infinity, beat: 2.5 + r() * 1.3, way: 'chest', look: 0 });
    } }
    this.people = list; list.forEach((p, i) => (p.seat = i)); this.crowd = new Bones(list.length); this.keep(this.crowd.tex); this.keep(this.lead.tex);
    const paint = this.keep(bending(new THREE.MeshStandardMaterial({ vertexColors: true }), this.crowd, true, true)), depth = this.keep(depthOf(this.crowd, true));
    const people = (shape: THREE.BufferGeometry, who: { at: THREE.Vector3; turn: number; size: number; tint: Person['tint']; seat: number }[], m: THREE.Material, d: THREE.Material, cast: boolean) => {
      if (!who.length) return; const g = new THREE.BufferGeometry(); g.setIndex(shape.index); for (const k in shape.attributes) g.setAttribute(k, shape.attributes[k]);
      const o = new THREE.InstancedMesh(g, m, who.length), own = [0, 1, 2].map(() => new Float32Array(who.length * 3)), row = new Float32Array(who.length);
      who.forEach((p, i) => { o.setMatrixAt(i, M.compose(p.at, Q.setFromEuler(E.set(0, p.turn, 0)), S.setScalar(p.size))); p.tint.forEach((c, k) => c.toArray(own[k], i * 3)); row[i] = p.seat; });
      own.forEach((a, k) => g.setAttribute('own' + k, new THREE.InstancedBufferAttribute(a, 3))); g.setAttribute('row', new THREE.InstancedBufferAttribute(row, 1)); o.frustumCulled = false; o.castShadow = cast; o.receiveShadow = false; o.customDepthMaterial = d; this.scene.add(o); this.keep(o); this.keep(g);
    };
    shapes.forEach((g, c) => people(g, list.filter((p) => p.cut === c), paint, depth, false));
    // the balconies: a few poses shared by all who sit there
    const few = (this.few = new Bones(12)); this.keep(few.tex); const high: { at: THREE.Vector3; turn: number; size: number; tint: Person['tint']; seat: number }[] = [];
    for (const y of TIERS) for (const s of [-1, 1]) for (const deep of this.light ? [0] : [0, 1]) for (let z = 2.2; z < END - 3; z += 0.66) if (r() < 0.9) high.push({ at: new THREE.Vector3(s * (WIDE - DEEP + 0.55 + deep * 0.75), y - 0.42 + deep * 0.3, z + r() * 0.12), turn: Math.atan2(-s * WIDE * 0.8, LECTERN - z), size: 0.95 + r() * 0.1, tint: tint(), seat: Math.floor(r() * 12) });
    people(far, high, this.keep(bending(new THREE.MeshStandardMaterial({ vertexColors: true }), few, true, true)), this.keep(depthOf(few, true)), false);
    const velvet = new THREE.InstancedMesh(this.keep(seat(this.light)), this.keep(new THREE.MeshPhysicalMaterial({ color: 0x6b1a20, roughness: 0.9, sheen: this.light ? 0 : 0.6, sheenColor: new THREE.Color(0xc05058), sheenRoughness: 0.5 })), chairs.length); chairs.forEach((m, i) => velvet.setMatrixAt(i, m)); velvet.frustumCulled = false; this.scene.add(velvet); this.keep(velvet);
  }
  private few!: Bones;

  /** Another scene of the same evening begins. */
  play(act: Act) {
    const q = Object.assign(this.show, { voice: undefined, secs: undefined }, act), r = chance(q.seed + 5), n = q.mode === 'thanks' ? Math.round(this.people.length * q.share) : 0; this.t = 0; this.leader.visible = q.mode !== 'waiting';
    // the front rises first and the rest after it, as many as the speech deserved
    const order = this.people.map((p) => ({ p, o: r() + p.row * 0.05 })).sort((a, b) => a.o - b.o);
    order.forEach(({ p }, i) => { const k = r(); p.up = i < n ? 0.35 + (i / Math.max(1, n)) ** 1.25 * 1.7 + p.row * 0.11 : Infinity; p.way = i < n ? (k < 0.16 ? 'high' : k < 0.21 ? 'phone' : 'chest') : k < 0.25 + 0.4 * (1 - q.share) ? 'hands-down' : 'chest'; });
    this.flashes.forEach((f, i) => { f.at = q.mode === 'thanks' && q.share > 0.3 && i < 5 + q.share * 5 ? 0.7 + i * 0.7 + r() * 0.5 : Infinity; });
    this.pose(0, 0); this.aim(0);
  }

  /** Dust in the two beams, and the press at the foot of the stage. */
  private air() {
    const r = chance(this.show.seed + 7), to = new THREE.Vector3(0, STAGE + 1.2, LECTERN), dots: number[] = [];
    for (const from of this.room.lamps) {
      const way = to.clone().sub(from), l = way.length() + 1.2, g = new THREE.CylinderGeometry(0.1, 1.28, l, 24, 1, true); g.translate(0, -l / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), way.clone().normalize())); g.translate(from.x, from.y, from.z);
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0.1 } }, vertexShader: 'varying vec3 n, e; varying vec2 u; void main() { u = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform float k; varying vec3 n, e; varying vec2 u; void main() { float f = abs(dot(normalize(n), normalize(e))); gl_FragColor = vec4(vec3(1.0, 0.8, 0.55) * k * f * f * mix(0.25, 1.0, u.y * u.y) * smoothstep(0.0, 0.16, u.y), 1.0); }' });
      const b = new THREE.Mesh(this.keep(g), this.keep(m)); b.frustumCulled = false; this.scene.add(b); this.beams.push(b);
      const lamp = new THREE.Sprite(this.keep(new THREE.SpriteMaterial({ map: this.keep(glow([[0, 'rgba(255,248,232,1)'], [0.16, 'rgba(255,226,176,.7)'], [0.5, 'rgba(255,196,120,.12)'], [1, 'rgba(255,190,110,0)']])), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))); lamp.position.copy(from); lamp.scale.setScalar(1.5); this.scene.add(lamp);
      for (let i = 0; i < 110; i++) { const k = r(), w = 0.1 + k * 1.1, p = from.clone().addScaledVector(way, k); dots.push(p.x + (r() - 0.5) * w, p.y + (r() - 0.5) * w, p.z + (r() - 0.5) * w); }
    }
    const halo = new THREE.BufferGeometry().setFromPoints(this.room.bulbs); this.scene.add(new THREE.Points(this.keep(halo), this.keep(new THREE.PointsMaterial({ size: 0.95, map: this.keep(glow([[0, 'rgba(255,226,180,.9)'], [0.14, 'rgba(255,196,124,.4)'], [0.5, 'rgba(255,170,90,.09)'], [1, 'rgba(255,160,80,0)']])), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3)); this.dust = new THREE.Points(this.keep(g), this.keep(new THREE.PointsMaterial({ size: 0.028, map: this.keep(glow([[0, 'rgba(255,240,212,1)'], [1, 'rgba(255,230,190,0)']])), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }))); this.scene.add(this.dust);
    { const m = this.keep(glow([[0, 'rgba(240,246,255,1)'], [0.2, 'rgba(214,228,255,.5)'], [1, 'rgba(200,220,255,0)']])); for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(this.keep(new THREE.SpriteMaterial({ map: m, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))); s.position.set((r() - 0.5) * 9, 1.05 + r() * 0.4, 1.5 + r() * 0.6); s.visible = false; this.scene.add(s); this.flashes.push({ s, at: Infinity }); } }
  }

  /** One picture after another: the leader near by, then the house. Low over the front rows, never through a head. */
  private aim(t: number) {
    const q = this.show, c = this.camera, k = 1 - Math.exp(-t / 7), lens = (fov: number) => { if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); } };
    const close = q.mode === 'speaking' || (q.mode === 'thanks' && t < this.cutAt());
    if (close) { const d = q.mode === 'speaking' ? t * 0.045 : t * 0.16, a = -0.17 + (q.mode === 'speaking' ? 0.1 * Math.sin(t * 0.09) : t * 0.012); lens(11); c.position.set(Math.sin(a) * (9.4 - Math.min(1.6, d)), 2.62, LECTERN + Math.cos(a) * (9.4 - Math.min(1.6, d))); c.lookAt(0, STAGE + 1.42, LECTERN); }
    else { const u = q.mode === 'thanks' ? 1 - Math.exp(-(t - this.cutAt()) / 6) : k; lens(44); c.position.set(0.8 * (1 - u), 5.7 - u * 0.6, 18.2 - u * 3.6); c.lookAt(0, 3.7 - u * 0.5, LECTERN); }
    this.near = close ? 1 : 0;
  }
  private cutAt() { const q = this.show; return q.share <= 0.2 ? 2.2 : Math.min(4.9, (q.secs ?? 99) * 0.55); }

  private pose(t: number, dt: number) {
    const q = this.show, end = 6 + q.share * 9;
    if (q.mode !== 'waiting') { if (q.mode === 'thanks' && t < 2.4) this.gaze.at(0.32 * Math.sin(t * 1.3), -0.02); this.gaze.step(dt, q.mode === 'speaking' ? 0.6 : 0.4); this.voice += (Math.min(1, q.voice?.() ?? 0) - this.voice) * (1 - Math.exp(-dt / 0.09)); bones(leading(t, q.mode === 'speaking' ? 'speak' : 'thank', q.share, this.voice, this.gaze), this.lead.data); this.lead.tex.needsUpdate = true; }
    this.loud = q.mode === 'thanks' ? ease(t / 0.5) * (1 - ease((t - end) / 2.5)) : 0;
    // those far back and those out of the picture move every other time
    const half = this.frame++ % 2; for (const p of this.people) if (dt === 0 || p.row < 4 || p.seat % 2 === half) bones(guest(p, t, this.loud), this.crowd.data, p.seat * TEXELS * 4); this.crowd.tex.needsUpdate = true;
    if (dt === 0 || half) { for (let i = 0; i < 12; i++) bones(this.loud > 0.01 ? guest({ size: 1, pace: 0.9 + i * 0.017, from: i * 3.1, up: Infinity, beat: 2.6 + (i % 5) * 0.25, way: 'chest', look: 0 }, t, this.loud) : rest(1), this.few.data, i * TEXELS * 4); this.few.tex.needsUpdate = true; }
  }
  private voice = 0; /** one weave for every cloth there is */ private weave!: THREE.Texture;
  update(dt: number) {
    this.t += dt; const t = this.t; this.room.time.value += dt; this.pose(t, dt); this.aim(t);
    this.dust.position.set(Math.sin(t * 0.13) * 0.2, Math.sin(t * 0.17) * 0.12, Math.cos(t * 0.11) * 0.16); this.beams.forEach((b, i) => { ((b.material as THREE.ShaderMaterial).uniforms.k.value = (this.show.mode === 'waiting' ? 0.07 : 0.1) * (1 + 0.05 * Math.sin(t * 0.9 + i * 2))); });
    for (const f of this.flashes) { const k = 1 - (t - f.at) / 0.14; f.s.visible = k > 0 && k <= 1; if (f.s.visible) { f.s.scale.setScalar(this.near ? 1.1 : 2.2); f.s.material.opacity = k; } }
    this.renderer.render(this.scene, this.camera);
  }
  /** For those who want nothing to move: the picture it all comes to. */
  still() { this.t = this.show.mode === 'thanks' ? 7.5 : 1; this.pose(this.t, 0); this.update(0); }
  get time() { return this.t; }
  /** When nothing moves any more that anyone would miss. */
  get over() { return this.show.mode === 'thanks' && this.t > 11 + this.show.share * 9; }
  resize() { const c = this.renderer.domElement, w = c.clientWidth || 640, h = c.clientHeight || 400; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.light ? 1.6 : 2)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  dispose() { this.room?.dispose(); this.made.forEach((x) => x.dispose()); this.cast.forEach((l) => l.shadow.dispose()); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
void TALL;
