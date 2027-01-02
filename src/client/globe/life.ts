// What lives in the towns and at the sites, seen only from near by: cars on the streets, people on the squares, stalls,
// trees and lamps, the small parts of the buildings and the soft shade round their feet. Of each kind of thing there is
// one mesh, drawn many times over in one call. From afar all of it is out of the picture and nothing here is worked out;
// where cars and people are follows from the time alone, so nothing needs to be caught up with on the way back down.
import * as THREE from 'three';
import { SKINS } from '../../shared/people';
import { fineMat, rng, type Lively, type Prop, type PropKind, type Road, type V3 } from './cities/kit';
import { prints } from './cities/streets';
import { lit, shine } from './glow';
import { LEAVES, leafage, treeShape, TREES, type TreeKind } from './trees';
import { riverMaterial, sheetOf } from './river';
import { onTouch } from './pace';

/** A place with life in it: where it stands, what belongs to it and what its people look like. */
export interface Haunt { at: THREE.Object3D; life: Lively; faces: number[]; small?: THREE.Mesh; shade?: THREE.Mesh; water?: THREE.Mesh; /** its trees as plain solids */ wood?: THREE.Object3D[] }
/** Everything in a building that has something to show; ask before its notes are written over. */
export function livesOf(o: THREE.Object3D): [THREE.Object3D, Lively][] {
  const l: [THREE.Object3D, Lively][] = []; o.traverse((c) => { if (c.userData.life) l.push([c, c.userData.life as Lively]); }); return l;
}

// ---------- the small things: +Z is ahead, y = 0 the ground ----------
/** What a corner is: painted as it is, in the thing's own colour, skin, headlight, tail light, lamp. */
const PLAIN = 0, DYED = 1, SKIN = 2, HEAD = 3, TAIL = 4, LAMP = 5;
class Solid {
  pos: number[] = []; nor: number[] = []; col: number[] = []; part: number[] = [];
  /** `swing`, `hip`: a limb that swings about the height `hip`, forwards first (1) or backwards (−1). */
  add(g: THREE.BufferGeometry, hex: number, kind = PLAIN, x = 0, y = 0, z = 0, swing = 0, hip = 0, flat = true) {
    const o = g.index ? g.toNonIndexed() : g; o.translate(x, y, z); if (flat) o.computeVertexNormals();
    const p = o.attributes.position, n = o.attributes.normal, c = new THREE.Color(hex);
    for (let i = 0; i < p.count; i++) { this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); this.col.push(c.r, c.g, c.b); this.part.push(kind, swing, hip); }
    o.dispose(); return this;
  }
  /** A block standing on `y`; `t` narrows its top. */
  box(hex: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, kind = PLAIN, t = 1, swing = 0, hip = 0) {
    const g = new THREE.BoxGeometry(w, h, d); if (t !== 1) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * t); p.setZ(i, p.getZ(i) * t); } }
    return this.add(g, hex, kind, x, y + h / 2, z, swing, hip);
  }
  geometry() {
    const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', this.pos], ['normal', this.nor], ['color', this.col], ['part', this.part]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
    return g;
  }
}
const ball = (r: number, d = 1) => new THREE.IcosahedronGeometry(r, d), tube = (a: number, b: number, h: number, n = 6) => new THREE.CylinderGeometry(b, a, h, n);
type Kind = PropKind | 'truck' | 'man' | `${TreeKind}~`;   // ~ the same tree with fewer leaves, for the towns further off
const DRAW: Record<Exclude<Kind, TreeKind | `${TreeKind}~`>, (s: Solid) => void> = {
  car: (s) => {
    s.box(0xffffff, 0.0058, 0.0019, 0.0132, 0, 0.0008, 0, DYED, 0.96).box(0x1c2632, 0.0052, 0.0017, 0.0072, 0, 0.0027, -0.0006, PLAIN, 0.84).box(0xffffff, 0.0042, 0.0004, 0.0056, 0, 0.0043, -0.0006, DYED);
    for (const x of [-1, 1]) { for (const z of [-0.004, 0.004]) s.box(0x15171a, 0.0008, 0.0021, 0.0023, x * 0.0027, 0, z); s.box(0xfff6df, 0.0014, 0.0007, 0.0004, x * 0.0019, 0.0016, 0.0066, HEAD).box(0xff2a1c, 0.0014, 0.0007, 0.0004, x * 0.0019, 0.0018, -0.0066, TAIL); }
  },
  truck: (s) => {
    s.box(0xffffff, 0.0064, 0.0062, 0.0046, 0, 0.0012, 0.0078, DYED, 0.94).box(0x1c2632, 0.0062, 0.0022, 0.0006, 0, 0.0044, 0.01).box(0xe6e3da, 0.0068, 0.0076, 0.0146, 0, 0.0014, -0.0026).box(0x3a3e44, 0.0056, 0.0012, 0.02, 0, 0.0008, 0);
    for (const x of [-1, 1]) { for (const z of [-0.0072, -0.0042, 0.0072]) s.box(0x15171a, 0.001, 0.0026, 0.0027, x * 0.003, 0, z); s.box(0xfff6df, 0.0014, 0.0008, 0.0004, x * 0.0021, 0.0016, 0.0101, HEAD).box(0xff2a1c, 0.0014, 0.0008, 0.0004, x * 0.0023, 0.002, -0.0101, TAIL); }
  },
  man: (s) => {   // 0.0078 tall
    for (const x of [-1, 1]) s.box(0x3b4150, 0.00095, 0.0036, 0.0011, x * 0.00062, 0, 0, PLAIN, 1, x, 0.0036).box(0xffffff, 0.0007, 0.0028, 0.0009, x * 0.00158, 0.0034, 0, DYED, 1, -x * 0.7, 0.006);
    s.add(tube(0.00125, 0.00105, 0.0029, 7), 0xffffff, DYED, 0, 0.0048, 0, 0, 0, false).add(ball(0.00098), 0xffffff, SKIN, 0, 0.0071, 0, 0, 0, false).add(new THREE.SphereGeometry(0.00106, 7, 4, 0, 6.2832, 0, 1.5), 0x2c211b, PLAIN, 0, 0.00722, -0.00012, 0, 0, false);
  },
  stall: (s) => {
    s.box(0x9a7650, 0.0155, 0.0036, 0.0036, 0, 0, 0.0026).box(0xc9ad83, 0.0165, 0.0004, 0.0046, 0, 0.0036, 0.0026);
    for (const x of [-1, 1]) for (const z of [-0.0042, 0.0048]) s.box(0x7a5c3f, 0.0006, z < 0 ? 0.0116 : 0.0096, 0.0006, x * 0.0078, 0, z);
    [0xd8642f, 0x7fae3c, 0xd9b23a, 0xb23a3a, 0xe9dfc8].forEach((c, i) => s.box(c, 0.0025, 0.0011, 0.003, (i - 2) * 0.003, 0.004, 0.0026).add(ball(0.0008, 0), c, PLAIN, (i - 2) * 0.003 + 0.0005, 0.0053, 0.003));
    for (let i = 0; i < 6; i++) {   // the striped roof, and the flounce along its edge
      const x = (i - 2.5) * 0.003, k = i % 2 ? PLAIN : DYED, r = new THREE.BoxGeometry(0.003, 0.0004, 0.0112); r.rotateX(0.2); s.add(r, i % 2 ? 0xf6f1e4 : 0xffffff, k, x, 0.0108, 0.0008); s.box(i % 2 ? 0xf6f1e4 : 0xffffff, 0.003, 0.0015, 0.0003, x, 0.0082, 0.0062, k);
    }
  },
  lamp: (s) => { s.box(0x4a5058, 0.0016, 0.001, 0.0016).add(tube(0.0005, 0.00034, 0.021, 5), 0x59616b, PLAIN, 0, 0.0105, 0).box(0x59616b, 0.0004, 0.0004, 0.0052, 0, 0.0207, 0.0024).box(0x59616b, 0.0013, 0.0005, 0.0026, 0, 0.0207, 0.005).box(0xffe2b0, 0.0011, 0.0004, 0.0023, 0, 0.0203, 0.005, LAMP); },
  bench: (s) => { s.box(0x8a6644, 0.0072, 0.0004, 0.0019, 0, 0.0018, 0).box(0x8a6644, 0.0072, 0.0015, 0.0003, 0, 0.0025, -0.001); for (const x of [-1, 1]) s.box(0x4a5058, 0.0004, 0.0018, 0.0017, x * 0.003); },
  crate: (s) => { s.box(0xa57c50, 0.0036, 0.003, 0.0036).box(0x8f6a43, 0.0032, 0.0028, 0.0032, 0.0038, 0, 0.0008).box(0xb58d5e, 0.0028, 0.0024, 0.0028, 0.0008, 0.003, 0.0002).add(tube(0.0013, 0.0013, 0.0036, 8), 0x5b7486, PLAIN, -0.0012, 0.0018, 0.004); },
  fence: (s) => { for (const y of [0.0018, 0.0036]) s.box(0xcfc2a6, 1, 0.0005, 0.0004, 0, y); for (let i = 0; i <= 8; i++) s.box(0xb9a988, 0.02, 0.0048, 0.0008, i / 8 - 0.5); },
  hedge: (s) => { s.box(0xffffff, 0.013, 0.0042, 0.0036, 0, 0, 0, DYED, 0.86); },
};
/** How many of each there may be at once, and what throws a shadow. */
const MOST: Record<keyof typeof DRAW, [number, number]> = { car: [340, 90], truck: [50, 14], man: [260, 70], stall: [60, 24], lamp: [420, 90], bench: [90, 24], crate: [90, 24], fence: [40, 12], hedge: [70, 20] };
const CASTS = new Set<Kind>(['car', 'truck', 'man', 'stall', 'lamp', 'hedge']);
/** How high a street tree of size 1 is. */
const HIGH: Record<TreeKind, number> = { tree: 0.027, pine: 0.027, palm: 0.027, acacia: 0.022 };
const isTree = (k: string): k is TreeKind => (TREES as string[]).includes(k);

const PAINT = [0xe9e8e4, 0xe9e8e4, 0xb9bec4, 0x34383e, 0x34383e, 0x7f2f28, 0x274a6e, 0xc99a2e, 0x2f6b62, 0x8a8f96], CLOTH = [0xd9c39a, 0xe8dcc4, 0x9dc0dc, 0x7fa8c9, 0xcf9a2f, 0xe2b84f, 0xe58468, 0xd8694f, 0x9fae86, 0xb6704f, 0x5b7a9a, 0xf0ebe0];
const TENT = [0xb8432f, 0x2f6f8f, 0xcf8f24, 0x4d7a52, 0x8a3f5c, 0xc9643a];

/** One material for all of them. `dye`: its own colour and, for people, which skin (w); `act`: how far limbs swing now. */
function paint() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.02, side: THREE.DoubleSide });
  const skins = SKINS.map((c) => new THREE.Color(c).multiplyScalar(0.8));
  m.onBeforeCompile = (s) => {
    s.uniforms.skinTones = { value: skins };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 part; attribute vec4 dye; attribute float act; uniform vec3 skinTones[${skins.length}]; varying float vPart;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vPart = part.x; if (part.x > 0.5 && part.x < 1.5) vColor *= dye.rgb; else if (part.x > 1.5 && part.x < 2.5) vColor = skinTones[clamp(int(dye.w + 0.5), 0, ${skins.length - 1})];`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (part.y != 0.0) { float w = act * part.y, y = transformed.y - part.z; transformed.y = part.z + y * cos(w) - transformed.z * sin(w); transformed.z = transformed.z * cos(w) - y * sin(w); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= live) discard;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vPart > 2.5) totalEmissiveRadiance = diffuseColor.rgb * (vPart < 3.5 ? 1.5 : vPart < 4.5 ? 1.1 : 1.3) * live;');
    lit(m, s);
  };
  m.customProgramCacheKey = () => 'life';
  return m;
}

/** The soft shade a building leaves on the ground round its walls: its outline, blurred. One picture for every shape. */
const shades = new WeakMap<Lively, THREE.MeshBasicMaterial>(), square = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
function* shadeOf(l: Lively) {
  let m = shades.get(l); if (m) return m;
  const n = 128; let a = new Float32Array(n * n);
  for (const g of l.shapes) { const on = prints(g.attributes.position.array, l.room, n, FLOOR + 0.006, FLOOR + 0.02); for (let i = 0; i < a.length; i++) if (on[i]) a[i] = 1; yield; }
  const r = Math.max(1, Math.round((0.011 * l.s * n) / (2 * l.room)));
  for (let pass = 0; pass < 4; pass++) {   // along x, then along z, twice over
    const b = new Float32Array(n * n), step = pass % 2 ? n : 1, over = pass % 2 ? 1 : n;
    for (let q = 0; q < n; q++) for (let i = 0; i < n; i++) { let s = 0; for (let d = -r; d <= r; d++) s += a[q * over + Math.max(0, Math.min(n - 1, i + d)) * step]; b[q * over + i * step] = s / (2 * r + 1); }
    a = b; yield;
  }
  const d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[((n - 1 - j) * n + i) * 4 + 3] = Math.min(1, a[j * n + i] * 1.5) * Math.min(1, Math.max(0, (1 - Math.hypot(i / (n / 2) - 1, j / (n / 2) - 1)) * 8)) * 255;
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  m = dark(t); shades.set(l, m); return m;
}
const dark = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ color: 0, map, transparent: true, depthWrite: false, opacity: 0 });
const FLOOR = 0.0132;

// ---------- who goes where ----------
interface Rider { kind: 'car' | 'truck' | 'man'; way: Way; from: number; speed: number; off: number; size: number; base: THREE.Matrix4; slot: number; beat: number }
interface Way { p: V3[]; at: Float32Array; long: number; /** 0 at its ends, where cars join the traffic of another street */ free: number[] | null }
interface Leg { x: number; z: number; X: number; Z: number; ry: number; t: number; wait: number }
interface Walker { legs: Leg[]; all: number; from: number; size: number; base: THREE.Matrix4; slot: number; beat: number }
const ways = new WeakMap<Road, Way>();
function wayOf(road: Road): Way {
  let w = ways.get(road); if (w) return w;
  const m = road.p.length, p = road.open ? [...road.p, ...road.p.slice(1, -1).reverse()] : road.p;   // there, and back on the other side
  const at = new Float32Array(p.length + 1); for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; at[i + 1] = at[i] + Math.hypot(b[0] - a[0], b[2] - a[2]); }
  const free = road.open ? p.map((_, i) => Math.max(0, Math.min(1, (Math.min(i, Math.abs(m - 1 - i), p.length - i) - 1) / 2))) : null;
  w = { p, at, long: at[p.length], free }; ways.set(road, w); return w;
}
const spot: V3 = [0, 0, 0]; let seen = 1;
/** The point `s` along a way. */
function along(w: Way, s: number): V3 {
  s = ((s % w.long) + w.long) % w.long;
  let lo = 0, hi = w.p.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (w.at[m] <= s) lo = m; else hi = m; }
  const a = w.p[lo], b = w.p[(lo + 1) % w.p.length], u = (s - w.at[lo]) / (w.at[lo + 1] - w.at[lo] || 1);
  if (w.free) seen = w.free[lo] + (w.free[(lo + 1) % w.p.length] - w.free[lo]) * u; else seen = 1;
  spot[0] = a[0] + (b[0] - a[0]) * u; spot[1] = a[1] + (b[1] - a[1]) * u; spot[2] = a[2] + (b[2] - a[2]) * u; return spot;
}

/** Where life begins to show and where all of it does, in heights above the ground. */
const FROM = 0.3, FULL = 0.17;

export class Life {
  readonly group = new THREE.Group();
  private mat = paint(); private leaf = leafage(); private wet: THREE.Material;
  private kinds = {} as Record<Kind, THREE.InstancedMesh>;
  private haunts: Haunt[] = []; private near: Haunt[] = []; private key = '';
  private riders: Rider[] = []; private walkers: Walker[] = [];
  private looked = -1; private stale = true;
  /** Those whose trees are all up. */ private grown = new Set<Haunt>();
  private readonly light = onTouch();
  /** How near we are: 0 … 1. */
  live = 0;

  /** `mirror`: what the water of the towns shows (seaMirror.ts). */
  constructor(mirror: Record<string, { value: unknown }>) {
    this.wet = riverMaterial(mirror);
    const pool = new THREE.Mesh(sheetOf([[[0, 0, 0], [0, 0, 0]], [[0, 0, 0], [0, 0, 0]]]), this.wet); pool.receiveShadow = true; pool.raycast = () => {}; this.group.add(pool);
    for (const k of TREES) for (const d of [0, 1] as const) {
      const most = this.light ? (d ? 120 : 0) : d ? 900 : 620; if (!most) continue;
      const g = treeShape(k, d), dye = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); g.setAttribute('dye', dye); g.setAttribute('act', new THREE.InstancedBufferAttribute(new Float32Array(most), 1));
      const m = new THREE.InstancedMesh(g, this.leaf, most); m.count = 0; m.frustumCulled = false; m.raycast = () => {}; m.receiveShadow = true; m.castShadow = !this.light; this.kinds[(d ? `${k}~` : k) as Kind] = m; this.group.add(m);
    }
    for (const k of Object.keys(DRAW) as (keyof typeof DRAW)[]) {
      const s = new Solid(); DRAW[k](s); const g = s.geometry(), most = MOST[k][this.light ? 1 : 0];
      const dye = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4), act = new THREE.InstancedBufferAttribute(new Float32Array(most), 1);
      g.setAttribute('dye', dye); g.setAttribute('act', act);
      const m = new THREE.InstancedMesh(g, this.mat, most); m.count = 0; m.frustumCulled = false; m.raycast = () => {}; m.receiveShadow = true; m.castShadow = CASTS.has(k) && !this.light;
      if (k === 'car' || k === 'truck' || k === 'man') { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); act.setUsage(THREE.DynamicDrawUsage); }
      this.kinds[k] = m; this.group.add(m);
    }
    // so that the programs of the small parts and of the shade are built with the others
    const seed = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2], ['skin', 4]] as const) seed.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(n * 3), n));
    const one = new THREE.Mesh(seed, fineMat()); one.receiveShadow = true; one.raycast = () => {}; this.group.add(one);
    const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
    const spot = new THREE.Mesh(seed, dark(none)); spot.raycast = () => {}; this.group.add(spot);
  }

  /** The buildings were put up anew. */
  settle(h: Haunt[]) { for (const o of this.near) this.leave(o); this.near = []; this.coming = []; this.haunts = h; this.key = ''; this.stale = true; }

  /** Those whose small parts are still to be made, a little in every frame, so that no frame waits for them. */
  private coming: Haunt[] = []; private work: Generator<unknown, void> | null = null;
  private leave(h: Haunt) { for (const m of [h.small, h.shade, h.water]) if (m) m.visible = false; for (const w of h.wood ?? []) w.visible = true; }
  /** All towns that have water. */
  get ports() { return this.haunts.filter((h) => h.life.water); }
  /** The towns on a river or a bay that are near now, the nearest first. */
  get waters() { return this.near.filter((h) => h.water?.visible); }
  private *come(h: Haunt) {
    if (!h.small && h.life.small) { const g = yield* h.life.small.make(); h.small = new THREE.Mesh(g, fineMat()); h.small.receiveShadow = true; h.small.raycast = () => {}; h.at.add(h.small); h.small.updateMatrixWorld(true); }
    if (!h.shade && h.life.shapes.length) { const m = yield* shadeOf(h.life); h.shade = new THREE.Mesh(square, m); h.shade.scale.set(h.life.room, 1, h.life.room); h.shade.position.y = h.life.s === 1.9 ? 0.0045 : FLOOR; h.shade.renderOrder = 2; h.shade.raycast = () => {}; h.at.add(h.shade); h.shade.updateMatrixWorld(true); }
    if (!h.water && h.life.water) { h.water = new THREE.Mesh(sheetOf(h.life.water), this.wet); h.water.receiveShadow = true; h.water.raycast = () => {}; h.water.renderOrder = 1; h.at.add(h.water); h.water.updateMatrixWorld(true); }
    const here = this.near.includes(h); for (const m of [h.small, h.shade, h.water]) if (m) m.visible = here;
  }

  /** Every frame. `dist`: how far the eye is from the middle of the earth; `on`: the spot on the ground it looks at. */
  update(time: number, dist: number, on: THREE.Vector3) {
    const h = dist - 1, was = this.live, u = Math.max(0, Math.min(1, (FROM - h) / (FROM - FULL))); this.live = shine.live.value = u * u * (3 - 2 * u); shine.clock.value = time;
    this.group.visible = this.live > 0;
    if (!this.live) { if (was) { for (const o of this.near) this.leave(o); this.near = []; this.coming = []; this.key = ''; } return; }
    if (this.stale || time - this.looked > 0.3 || !was) { this.stale = false; this.looked = time; this.choose(on, h); }
    for (const till = performance.now() + (this.light ? 2.5 : 3); performance.now() < till;) { if (!this.work) { const next = this.coming.shift(); if (!next) break; this.work = this.come(next); } if (this.work.next().done) this.work = null; }
    // the trees of its model make way for real ones while nobody can tell them apart
    for (const o of this.near) for (const w of o.wood ?? []) w.visible = !this.grown.has(o) || this.live < 0.5;
    for (const o of this.near) if (o.shade) (o.shade.material as THREE.MeshBasicMaterial).opacity = 0.5 * this.live;
    this.move(time);
  }

  /** The places nearest to where we look. */
  private choose(on: THREE.Vector3, h: number) {
    const reach = Math.max(0.05, h * 0.75), at = new THREE.Vector3();
    const l = this.haunts.map((o) => ({ o, d: at.setFromMatrixPosition(o.at.matrixWorld).distanceTo(on) })).filter((x) => x.d < reach).sort((a, b) => a.d - b.d).slice(0, this.light ? 5 : 16).map((x) => x.o);
    const key = l.map((o) => o.at.id).sort().join();
    if (key === this.key) return;
    this.key = key; for (const o of this.near) if (!l.includes(o)) this.leave(o);
    this.near = l; this.coming = [...l];
    this.people(l);
  }

  private put(k: Kind, m: THREE.Matrix4, dye: number, tone = 0) {
    const o = this.kinds[k]; if (o.count >= o.instanceMatrix.count) return -1;
    const i = o.count++, c = tint.setHex(dye); o.setMatrixAt(i, m); (o.geometry.attributes.dye as THREE.InstancedBufferAttribute).setXYZW(i, c.r, c.g, c.b, tone); (o.geometry.attributes.act as THREE.InstancedBufferAttribute).setX(i, 0); return i;
  }
  /** Puts everything that stands still in its place, and tells everybody where to go. */
  private people(l: Haunt[]) {
    for (const k of Object.keys(this.kinds) as Kind[]) this.kinds[k].count = 0;
    this.riders = []; this.walkers = []; this.grown.clear();
    for (const [no, haunt] of l.entries()) {
      const { at, life, faces } = haunt;
      const base = at.matrixWorld, r = rng(Math.round(life.room * 9973) + life.props.length * 31 + (at.id % 7)), any = <T,>(a: T[]) => a[Math.floor(r() * a.length)], face = () => faces[Math.floor(r() * 4)] ?? 2;
      const stand = (p: Prop, k: Kind, dye: number) => this.put(k, local.compose(where.set(p.x, p.y, p.z), turn.setFromAxisAngle(UP, p.ry), size.set(p.l ?? p.s, p.s, p.s)).premultiply(base), dye);
      const tree = (p: Prop, high: number) => { const k = p.kind as TreeKind, r2 = r(), c = LEAVES[k][Math.floor(r2 * 97) % LEAVES[k].length]; let to: Kind = no < 3 && !this.light ? k : `${k}~`; if (this.kinds[to].count >= this.kinds[to].instanceMatrix.count) to = `${k}~`; this.put(to, local.compose(where.set(p.x, p.y, p.z), turn.setFromAxisAngle(UP, p.ry * 7 + r2 * 6), size.set(high * (0.94 + r2 * 0.2), high, high * (0.94 + r2 * 0.2))).premultiply(base), c); };
      // the trees of its model, if all of them find room (phones keep the plain ones)
      if (life.grove?.length && !this.light) { haunt.wood ??= woodOf(at); const room = (k: Kind) => this.kinds[k].instanceMatrix.count - this.kinds[k].count; if (TREES.every((k) => life.grove!.filter((p) => p.kind === k).length <= room(`${k}~`))) { this.grown.add(haunt); for (const p of life.grove) tree(p, p.s); } }
      for (const p of life.props) if (isTree(p.kind)) tree(p, p.s * HIGH[p.kind]); else stand(p, p.kind, p.kind === 'car' ? any(PAINT) : p.kind === 'stall' ? any(TENT) : p.kind === 'hedge' ? any(LEAVES.pine) : 0xffffff);
      // traffic: on the right, each lane at a pace of its own
      life.roads.forEach((road, q) => {
        const way = wayOf(road), yard = life.s !== 1, gap = (yard ? 0.75 : this.light ? 0.3 : 0.13) / (life.traffic ?? 1);
        for (const side of road.open ? [1] : [1, -1]) {
          const n = Math.max(1, Math.floor(way.long / gap)), speed = (0.026 + r() * 0.012) * life.s * side, first = r() * way.long;
          for (let i = 0; i < n; i++) { const kind = yard ? (i % 3 ? 'car' : 'truck') : r() < 0.13 ? 'truck' : 'car', slot = this.put(kind, base, any(PAINT)); if (slot >= 0) this.riders.push({ kind, way, from: first + ((i + r() * 0.5) * way.long) / n, speed, off: 0.0046 * life.s, size: life.s, base, slot, beat: 0 }); }
        }
        // and people on the pavement
        for (let i = 0, n = Math.floor(way.long / (this.light ? 0.5 : 0.22)); i < n && !yard; i++) { const slot = this.put('man', base, any(CLOTH), face()); if (slot >= 0) this.riders.push({ kind: 'man', way, from: r() * way.long, speed: (r() < 0.5 ? 1 : -1) * (0.0042 + r() * 0.002), off: 0.0111 + q * 0.0001, size: 0.92 + r() * 0.16, base, slot, beat: r() * 6 }); }
      });
      for (const c of life.crowds) {
        const high = life.props.length && c.r < 0.045 && c.at.length > 6 ? 0.0132 : 0.0125, fair = c.at.length > 6;
        for (let i = 0, n = this.light ? Math.ceil(c.n / 2) : c.n; i < n; i++) {
          // a round of four places: stalls to look at, or somewhere on the square
          const stops = Array.from({ length: 4 }, (_, j) => { const s = c.at.length && r() < (fair ? 0.72 : 0.5) ? c.at[(i * 3 + j * 5) % c.at.length] : null, a = r() * 6.283, d = Math.sqrt(0.2 + 0.8 * r()) * c.r; return s ? { x: s.x + (r() - 0.5) * 0.0035 * life.s, z: s.z + (r() - 0.5) * 0.0035 * life.s, ry: s.ry, wait: 4 + r() * 8 } : { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d, ry: r() * 6.283, wait: r() < 0.5 ? 0 : 1 + r() * 3 }; });
          const pace = (0.0042 + r() * 0.002) * life.s, legs: Leg[] = [];
          stops.forEach((a, j) => {
            const b = stops[(j + 1) % 4], pts = [[a.x, a.z]];
            if (fair) {   // round the fountain, not through it
              const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, u = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / (l * l))), px = a.x + dx * u - c.x, pz = a.z + dz * u - c.z, d = Math.hypot(px, pz), keep = c.r * 0.5;
              if (d < keep) { const [ox, oz] = d > 1e-4 ? [px / d, pz / d] : [-dz / l, dx / l]; pts.push([c.x + ox * keep, c.z + oz * keep]); }
            }
            pts.push([b.x, b.z]);
            for (let k = 0; k < pts.length - 1; k++) { const [x, z] = pts[k], [X, Z] = pts[k + 1]; legs.push({ x, z, X, Z, ry: a.ry, t: Math.hypot(X - x, Z - z) / pace, wait: k ? 0 : a.wait }); }
          });
          const slot = this.put('man', base, any(CLOTH), face()); if (slot < 0) break;
          const all = legs.reduce((q, g) => q + g.t + g.wait, 0); this.walkers.push({ legs, all, from: r() * all, size: life.s * (0.92 + r() * 0.16), base, slot, beat: high });
        }
        // behind every stall somebody sells
        if (fair) for (const p of life.props) if (p.kind === 'stall') this.put('man', local.compose(where.set(p.x - Math.sin(p.ry) * 0.0016, p.y, p.z - Math.cos(p.ry) * 0.0016), turn.setFromAxisAngle(UP, p.ry), size.setScalar(1)).premultiply(base), any(CLOTH), face());
      }
    }
    for (const m of Object.values(this.kinds)) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; m.geometry.attributes.dye.needsUpdate = true; m.geometry.attributes.act.needsUpdate = true; }
  }

  private move(time: number) {
    for (const r of this.riders) {
      const way = r.speed > 0 ? 1 : -1, s = r.from + time * r.speed, d = (r.kind === 'man' ? 0.003 : 0.0065) * r.size * way;
      let [x0, y0, z0] = along(r.way, s - d); const [x1, y1, z1] = along(r.way, s + d);
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1; x0 = (x0 + x1) / 2 - (dz / l) * r.off; z0 = (z0 + z1) / 2 + (dx / l) * r.off; y0 = (y0 + y1) / 2;
      where.set(x0, y0 + (r.kind === 'man' ? 0.0118 : 0.0106 + (r.size > 1 ? 0.0009 : 0)), z0); lean.set(-Math.atan2(y1 - y0, l / 2), Math.atan2(dx, dz), 0, 'YXZ');
      const m = this.kinds[r.kind]; m.setMatrixAt(r.slot, local.compose(where, turn.setFromEuler(lean), size.setScalar(r.size * Math.max(seen, 1e-3))).premultiply(r.base));
      if (r.kind === 'man') (m.geometry.attributes.act as THREE.InstancedBufferAttribute).setX(r.slot, Math.sin(time * 6.5 + r.beat) * 0.55);
    }
    const men = this.kinds.man, act = men.geometry.attributes.act as THREE.InstancedBufferAttribute;
    for (const w of this.walkers) {
      let t = (time + w.from) % w.all, i = 0; while (i < w.legs.length - 1 && t > w.legs[i].wait + w.legs[i].t) { t -= w.legs[i].wait + w.legs[i].t; i++; }
      const g = w.legs[i], go = Math.atan2(g.X - g.x, g.Z - g.z), walks = t > g.wait, u = walks ? Math.min(1, (t - g.wait) / (g.t || 1)) : 0;
      // they turn on the spot before they set off, and look about while they choose
      const last = w.legs[(i + w.legs.length - 1) % w.legs.length], came = Math.atan2(last.X - last.x, last.Z - last.z);
      const ry = walks || !g.wait ? go : t < 0.5 ? swing(came, g.ry, t / 0.5) : g.wait - t < 0.5 ? swing(g.ry, go, 1 - (g.wait - t) / 0.5) : g.ry + Math.sin(t * 0.9 + w.from) * 0.25;
      const step = Math.sin((time + w.from) * 6.5);
      where.set(g.x + (g.X - g.x) * u, w.beat + (walks ? Math.abs(step) * 0.00012 * w.size : 0), g.z + (g.Z - g.z) * u);
      men.setMatrixAt(w.slot, local.compose(where, turn.setFromAxisAngle(UP, ry), size.setScalar(w.size)).premultiply(w.base)); act.setX(w.slot, walks ? step * 0.55 : Math.sin(t * 1.3 + w.from) * 0.05);
    }
    men.instanceMatrix.needsUpdate = act.needsUpdate = true;
    for (const k of ['car', 'truck'] as const) this.kinds[k].instanceMatrix.needsUpdate = true;
  }

  dispose() { for (const m of Object.values(this.kinds)) { m.geometry.dispose(); m.dispose(); } this.mat.dispose(); this.leaf.dispose(); this.wet.dispose(); for (const h of this.haunts) h.water?.geometry.dispose(); }
}
const woodOf = (o: THREE.Object3D) => { const l: THREE.Object3D[] = []; o.traverse((c) => { if (c.userData.wood) l.push(c); }); return l; };
const UP = new THREE.Vector3(0, 1, 0), where = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), lean = new THREE.Euler(), local = new THREE.Matrix4(), tint = new THREE.Color();
/** From one heading to another the short way round. */
const swing = (a: number, b: number, u: number) => { const d = ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI; return a + d * u * u * (3 - 2 * u); };
