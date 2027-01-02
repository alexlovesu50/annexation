// The woods of the earth, seen from near by. Where trees stand follows from the place alone: the land is laid out in
// small squares, and each square always grows the same trees, where the photograph of the earth is green. The squares in
// sight are planted a few in every frame; all trees of one kind and shape are drawn in one call, the near ones in full,
// those far off as a few flat pieces. Nothing grows on the sites of buildings, where units stand, or along a frontier.
import * as THREE from 'three';
import { KEPT } from '../revive';
import { TILES } from '../../shared/map';
import { loadEarth } from './assets';
import { lonLatToVec, mapX, mapY, pickTile } from './geo';
import { onTouch } from './pace';
import { RISE, rise } from './terrain';
import { LEAVES, leafage, treeShape, TREES, type Detail } from './trees';

/** What the woods have to know of a territory: its own flat map, and how far a point of it lies from the frontier. */
export interface Plain { flat(v: THREE.Vector3): { x: number; y: number }; room: { x0: number; y0: number; step: number; nx: number; ny: number; clear: Float32Array } }
export interface Spot { x: number; y: number; r: number; rim?: number }

const SIDE = 16, GAP = 0.0017, CELL = SIDE * GAP, ROWS = Math.floor(Math.PI / CELL);
/** How tall a tree is, in radii of the earth, and how far from a frontier it keeps. */
const TALL = 0.0022, SHY = 0.0024;
/** The woods show below this height above the ground, and are full-grown at the second. */
const FROM = 0.3, FULL = 0.17;
/** How near a tree is drawn in full, and in its middle shape; how far off the last ones stand. */
const NEAR = 0.052, MIDDLE = 0.115, FAR = 0.33;

/** The land as the photograph shows it, small: what may grow at a place. 0 nothing … 255 thick wood. */
let green: { w: number; h: number; d: Uint8Array } | null = null, coming: Promise<void> | null = null;
/** How thickly trees stand, told from the colour of the ground (linear), as the ground itself is told (ground.ts). */
export function woodAt(r: number, g: number, b: number): number {
  if (b > Math.max(r, g) * 1.02 + 0.004) return 0;   // water
  const l = r * 0.3 + g * 0.59 + b * 0.11, lush = Math.max(0, Math.min(1, (g - Math.max(r * 0.96, b) + 0.004) / 0.017)), shut = 1 - Math.max(0, Math.min(1, (l - 0.05) / 0.07));
  return lush * (0.12 + 0.88 * shut);
}
function look() {
  return coming ??= loadEarth().then(({ color }) => {
    if (!color) { coming = null; return; }
    const w = onTouch() ? 1024 : 2048, h = w / 2, cv = document.createElement('canvas'); cv.width = w; cv.height = 64;
    const c = cv.getContext('2d', KEPT)!, d = new Uint8Array(w * h), lin = Float32Array.from({ length: 256 }, (_, i) => { const x = i / 255; return x < 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    // in strips, so that the page is not held up
    let y = 0; return new Promise<void>((done) => { const strip = () => {
      c.drawImage(color, 0, (y * color.height) / h, color.width, (64 * color.height) / h, 0, 0, w, 64); const p = c.getImageData(0, 0, w, 64).data;
      for (let i = 0; i < w * 64; i++) d[y * w + i] = woodAt(lin[p[i * 4]], lin[p[i * 4 + 1]], lin[p[i * 4 + 2]]) * 255;
      y += 64; if (y < h) setTimeout(strip, 4); else { cv.width = 0; green = { w, h, d }; done(); }
    }; strip(); });
  });
}

const hash = (a: number, b: number, c: number) => { let q = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 974711)) | 0; q = Math.imul(q ^ (q >>> 13), 1274126177); return ((q ^ (q >>> 16)) >>> 0) / 4294967296; };
/** Woods and clearings: soft noise over the ground. */
const patch = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), s = (t: number) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j); return (hash(i, j, 5) * (1 - u) + hash(i + 1, j, 5) * u) * (1 - v) + (hash(i, j + 1, 5) * (1 - u) + hash(i + 1, j + 1, 5) * u) * v; };

interface Square { mid: THREE.Vector3; n: number; at: Float32Array; dye: Float32Array; kind: Uint8Array; tile: Int16Array; flat: Float32Array; free: Uint8Array; rev: number }
const TINT = TREES.map((k) => LEAVES[k].map((h) => new THREE.Color(h)));

export class Woods {
  readonly group = new THREE.Group();
  private readonly light = onTouch();
  private far = { value: new THREE.Vector2(FAR, 0) };
  private mat: THREE.MeshStandardMaterial;
  private meshes: (THREE.InstancedMesh | null)[][];   // by kind, by detail
  private squares = new Map<number, Square>(); private wanted: number[] = []; private rev = 0;
  private from = new THREE.Vector3(9, 9, 9); private way = new THREE.Vector3(); private planted = 0; private stale = true;
  private frustum = new THREE.Frustum(); private m = new THREE.Matrix4(); private ball = new THREE.Sphere();
  /** Fewer on a machine that has to work hard (pace.ts). */
  share = 1;

  /** `over`: the picture of the nations and the fog; `plain`: the flat map of a territory; `taken`: what stands there. */
  constructor(over: THREE.Texture, private plain: (t: number) => Plain, private taken: (t: number) => Spot[]) {
    this.mat = leafage({ value: over }, this.far);
    const most = this.light ? [0, 260, 1500] : [500, 2600, 9500];
    this.meshes = TREES.map((k, q) => [0, 1, 2].map((d) => {
      const n = Math.round(most[d] * [1, 1, 0.5, 0.35][q]); if (!n) return null;
      const g = treeShape(k, d as Detail, 1); g.setAttribute('dye', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
      const o = new THREE.InstancedMesh(g, this.mat, n); o.count = 0; o.frustumCulled = false; o.raycast = () => {}; o.receiveShadow = true; o.castShadow = d < 2 && !this.light; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(o); return o;
    }));
    void look();
  }

  /** Buildings or units stand elsewhere now. */
  settle() { this.rev++; this.stale = true; }

  /** Which square of the earth a point lies in, and the square itself by its number. */
  private static key(j: number, i: number) { return j * 8192 + i; }
  private static wide(j: number) { return Math.max(1, Math.round((2 * Math.PI * Math.cos((j + 0.5) * CELL - Math.PI / 2)) / CELL)); }

  private plant(key: number): Square {
    const j = Math.floor(key / 8192), i = key % 8192, n = Woods.wide(j), la0 = j * CELL - Math.PI / 2, dl = (2 * Math.PI) / n, deg = 180 / Math.PI, { w, h, d } = green!;
    const mid = lonLatToVec((i + 0.5) * dl * deg - 180, (la0 + CELL / 2) * deg), at: number[] = [], dye: number[] = [], kind: number[] = [], tile: number[] = [], flat: number[] = [];
    const p = new THREE.Vector3(), up = new THREE.Vector3(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), M = new THREE.Matrix4(); let t: number | null = null;
    for (let a = 0; a < SIDE; a++) for (let b = 0; b < SIDE; b++) {
      const id = a * SIDE + b, r1 = hash(key, id, 1), r2 = hash(key, id, 2), r3 = hash(key, id, 3), la = (la0 + ((a + 0.1 + r1 * 0.8) / SIDE) * CELL) * deg, lo = (i + (b + 0.1 + r2 * 0.8) / SIDE) * dl * deg - 180;
      if (la < -56 || la > 72) continue;
      const wood = d[Math.min(h - 1, Math.floor(((90 - la) / 180) * h)) * w + Math.min(w - 1, Math.floor(((lo + 180) / 360) * w))] / 255; if (wood < 0.05) continue;
      const open = patch(lo * 2.1, la * 2.1) * 0.6 + patch(lo * 7.3 + 9, la * 7.3) * 0.4;   // clearings, and thickets on the meadows
      if (wood * 1.25 + (open - 0.5) * 1.1 < r3 * 0.95) continue;
      lonLatToVec(lo, la, 1, p);
      const tall = rise(p) / RISE; if (tall > 0.5 - Math.abs(la) * 0.004) continue;   // above the tree line
      t = this.tileAt(p, t); if (t === null || TILES[t].kind !== 'land') continue;
      const g = this.plain(t), f = g.flat(p); if (inside(g, f.x, f.y) < SHY) continue;
      const hot = Math.abs(la), dry = wood < 0.35, k = hot > 54 || tall > 0.24 ? (r1 * 0.7 + r2 * 0.3 < 0.16 ? 0 : 1) : hot > 42 ? (open + r1 * 0.5 > 0.84 ? 1 : 0) : hot < 24 ? (dry ? 3 : r2 < 0.12 ? 2 : 0) : dry && hot < 34 ? 3 : r2 < 0.1 ? 1 : 0;
      const s = TALL * (0.68 + 0.5 * r3 + 0.25 * r1) * [1, 1.18, 1.05, 0.62][k] * (hot > 60 ? 0.78 : 1) * (wood < 0.3 ? 0.85 : 1);
      up.copy(p); q.setFromUnitVectors(UP, up).multiply(turn.setFromAxisAngle(UP, r1 * 40)); size.set(s * (0.9 + r2 * 0.25), s, s * (0.9 + r2 * 0.25));
      M.compose(p.multiplyScalar(1 + tall * RISE - 0.00012), q, size); at.push(...M.elements);
      const c = TINT[k][Math.floor(r2 * 97) % TINT[k].length], v = 0.66 + 0.3 * r1 + 0.16 * open; dye.push(c.r * v * (1 + 0.14 * (r3 - 0.5)), c.g * v, c.b * v * 0.96, 1); kind.push(k); tile.push(t); flat.push(f.x, f.y);
    }
    return { mid: mid.multiplyScalar(1 + rise(mid)), n: kind.length, at: new Float32Array(at), dye: new Float32Array(dye), kind: new Uint8Array(kind), tile: new Int16Array(tile), flat: new Float32Array(flat), free: new Uint8Array(kind.length), rev: -1 };
  }
  /** The territory a place belongs to; most often the one of its neighbour. */
  private tileAt(p: THREE.Vector3, last: number | null): number | null {
    if (last !== null) { const f = this.plain(last).flat(p); if (inside(this.plain(last), f.x, f.y) > 0) return last; }
    return pickTile(mapX(THREE.MathUtils.radToDeg(Math.atan2(p.z, -p.x)) - 180), mapY(THREE.MathUtils.radToDeg(Math.asin(p.y))));
  }
  /** Where nothing has been built and no unit stands. */
  private clear(s: Square) {
    s.rev = this.rev; let t = -1, l: Spot[] = [];
    for (let i = 0; i < s.n; i++) { if (s.tile[i] !== t) l = this.taken((t = s.tile[i])); const x = s.flat[i * 2], y = s.flat[i * 2 + 1]; s.free[i] = l.some((o) => (x - o.x) ** 2 + (y - o.y) ** 2 < (o.r * 1.04 + (o.rim ?? 0) + 0.0013) ** 2) ? 0 : 1; }
  }

  /** Every frame, before the picture is drawn. `dist`: how far the eye of the map is from the middle of the earth. */
  update(view: THREE.PerspectiveCamera, dist: number) {
    const u = Math.max(0, Math.min(1, (FROM - (dist - 1)) / (FROM - FULL))), grown = green ? u * u * (3 - 2 * u) : 0, eye = view.position;
    this.far.value.y = grown; this.group.visible = grown > 0.02; if (!this.group.visible) return;
    const now = performance.now(), ahead = WAY.set(0, 0, -1).applyQuaternion(view.quaternion), reach = this.light ? 0.2 : FAR; this.far.value.x = reach;
    const moved = this.from.distanceTo(eye) > (dist - 1) * 0.04 || this.way.distanceTo(ahead) > 0.05;
    if (moved || this.stale) this.survey(view, reach);
    let fresh = 0;
    for (const till = now + (this.light ? 1.5 : 2.5); this.wanted.length && performance.now() < till;) { const k = this.wanted.pop()!; if (!this.squares.has(k)) { this.squares.set(k, this.plant(k)); fresh++; } }
    if (fresh) this.pending = true;
    if (moved || this.stale || (this.pending && (now - this.planted > 180 || !this.wanted.length))) { this.from.copy(eye); this.way.copy(ahead); this.stale = this.pending = false; this.planted = now; this.lay(eye, reach); }
  }
  private pending = false; private seen: number[] = [];

  /** The squares in sight, the nearest last in the list of those still to be planted. */
  private survey(view: THREE.PerspectiveCamera, reach: number) {
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
    const eye = view.position, s = WAY2.copy(eye).normalize(), la = Math.asin(s.y) + Math.PI / 2, lo = (Math.atan2(s.z, -s.x) + 2 * Math.PI) % (2 * Math.PI), want: [number, number][] = []; this.seen = [];
    for (let j = Math.max(0, Math.floor((la - reach) / CELL)), J = Math.min(ROWS, Math.floor((la + reach) / CELL)); j <= J; j++) {
      const n = Woods.wide(j), dl = (2 * Math.PI) / n, mid = Math.floor(lo / dl), half = Math.min(n >> 1, Math.ceil(reach / CELL) + 1), y = (j + 0.5) * CELL - Math.PI / 2;
      for (let o = -half; o <= half; o++) {
        const i = (((mid + o) % n) + n) % n, a = (i + 0.5) * dl, c = Math.cos(y), p = this.ball.center.set(-Math.cos(a) * c, Math.sin(y), Math.sin(a) * c), d = p.distanceTo(eye);
        if (d > reach + CELL) continue;
        this.ball.radius = CELL * 0.75 + RISE; if (!this.frustum.intersectsSphere(this.ball)) continue;
        const k = Woods.key(j, i); this.seen.push(k); if (!this.squares.has(k)) want.push([k, d]);
      }
    }
    this.wanted = want.sort((a, b) => b[1] - a[1]).map(([k]) => k);
    if (this.squares.size > 1600) { const keep = new Set(this.seen); for (const k of this.squares.keys()) if (!keep.has(k)) this.squares.delete(k); }
  }
  /** Hands every tree in sight to the mesh of its kind and its distance. */
  private lay(eye: THREE.Vector3, reach: number) {
    for (const l of this.meshes) for (const o of l) if (o) o.count = 0;
    const near = NEAR, mid = MIDDLE, L = this.light, share = this.share;
    const list = this.seen.map((k) => this.squares.get(k)).filter((s): s is Square => !!s?.n).map((s) => ({ s, d: s.mid.distanceTo(eye) })).sort((a, b) => a.d - b.d);
    for (const { s, d: far } of list) {
      if (s.rev !== this.rev) this.clear(s);
      for (let i = 0; i < s.n; i++) {
        if (!s.free[i]) continue; const o = i * 16, a = s.at;
        // far off fewer trees do, and where the machine is slow
        if (share < 1 && ((i * 37) % 100) / 100 >= share) continue;
        const d = far < 0.24 ? Math.hypot(a[o + 12] - eye.x, a[o + 13] - eye.y, a[o + 14] - eye.z) : far; if (d > reach) continue;
        const l = this.meshes[s.kind[i]]; let e = d < near && !L ? 0 : d < (L ? 0.1 : mid) ? 1 : 2, mesh = l[e];
        while (e < 2 && (!mesh || mesh.count >= mesh.instanceMatrix.count)) mesh = l[++e];
        if (!mesh || mesh.count >= mesh.instanceMatrix.count) continue;
        const c = mesh.count++; (mesh.instanceMatrix.array as Float32Array).set(a.subarray(o, o + 16), c * 16); (mesh.geometry.attributes.dye.array as Float32Array).set(s.dye.subarray(i * 4, i * 4 + 4), c * 4);
      }
    }
    for (const l of this.meshes) for (const o of l) if (o) {
      o.visible = o.count > 0; const dye = o.geometry.attributes.dye as THREE.InstancedBufferAttribute;
      for (const [b, w] of [[o.instanceMatrix, 16], [dye, 4]] as const) { b.clearUpdateRanges(); b.addUpdateRange(0, o.count * w); b.needsUpdate = true; }
    }
  }
  /** How many stand there now (for checks). */
  get count() { return this.meshes.map((l) => l.map((o) => o?.count ?? 0)); }
  dispose() { for (const l of this.meshes) for (const o of l) { o?.geometry.dispose(); o?.dispose(); } this.mat.dispose(); this.squares.clear(); }
}
const UP = new THREE.Vector3(0, 1, 0), WAY = new THREE.Vector3(), WAY2 = new THREE.Vector3();
/** How far inside the territory a point of its flat map lies (negative: outside), read off its grid. */
function inside({ room: r }: Plain, x: number, y: number): number {
  const u = (x - r.x0) / r.step, v = (y - r.y0) / r.step, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= r.nx - 1 || j >= r.ny - 1) return -1;
  const a = u - i, b = v - j, c = r.clear, k = j * r.nx + i; return (c[k] * (1 - a) + c[k + 1] * a) * (1 - b) + (c[k + r.nx] * (1 - a) + c[k + r.nx + 1] * a) * b;
}
