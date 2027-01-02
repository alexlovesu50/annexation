// A small modelling kit for the cities: everything a city is made of ends up in one vertex-coloured mesh (walls take
// their windows from a shared texture) and a second one in the owner's colour, so a city costs two draws.
// Models stand on y = 0, look towards +Z (south, where the camera is), and are about 1 unit across.
import * as THREE from 'three';
import { KEPT } from '../../revive';
import { masonry, SPECIAL, type Special } from '../finish';
import { onFace, type Skin } from '../skins';
import { atOnce } from '../steps';

export type V3 = [number, number, number];
/** One corner of a ready-made triangle: where, which way it faces, its colour. */
export interface Corner { p: V3; n: V3; c: V3 }
/** Wall patterns: 1 office windows, 2 glass curtain, 3 flats with balconies, 4 old houses; 0 plain. */
export type Win = 0 | 1 | 2 | 3 | 4 | Special;
/** How large one pane, cell or stripe of a special surface is, across and up. */
const PIECE: Record<Special, [number, number]> = { glass: [0.022, 0.03], solar: [0.016, 0.016], metal: [1, 1], hazard: [0.014, 0.014], lamp: [1, 1], beacon: [1, 1] };
/** Small things that are the same everywhere and are drawn together, many at a time (life.ts). */
export type PropKind = 'lamp' | 'tree' | 'pine' | 'palm' | 'acacia' | 'car' | 'stall' | 'bench' | 'crate' | 'fence' | 'hedge';
export interface Prop { kind: PropKind; x: number; y: number; z: number; ry: number; s: number; /** its length, if that varies */ l?: number }
/** Where people gather: a place of radius `r`, and the spots there where one stops to look (and which way). */
export interface Crowd { x: number; z: number; r: number; n: number; at: { x: number; z: number; ry: number }[] }
const FLOOR = 0.024, BAY = 0.022, COLS = 8, FLOORS = 64;

export const rng = (seed: number) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const linear = new Map<number, V3>();
const lin = (hex: number) => { let c = linear.get(hex); if (!c) { const x = new THREE.Color(hex); c = [x.r, x.g, x.b]; linear.set(hex, c); } return c; };

/** Paints that stand for bare metal: they gleam. */
const METAL = new Set([0xaab4bf, 0x7d8894, 0xe6bb4a, 0xb8c0c8, 0xc3c9d2, 0xaab3bf]), BRIGHT: [number, number] = [64 * SPECIAL.metal + 1.5, 1.5];
/** The small parts of a building, kept folded up until somebody comes near. */
export interface Small { shape: THREE.BufferGeometry | null; make: () => Generator<unknown, THREE.BufferGeometry> }
/** What a site has to show from near by: small parts (made when first seen), the shapes that cast shade round their feet, and what moves there. */
export interface Road { p: V3[]; open: boolean }
export interface Lively { small: Small | null; /** its trees: they stand in for the plain ones of the model near by */ grove?: Prop[]; /** the surface of its river or bay */ water?: Sheet | null; shapes: THREE.BufferGeometry[]; room: number; /** first the one that runs round it, if any, then streets from end to end */ roads: Road[]; props: Prop[]; crowds: Crowd[]; /** how large people and cars are drawn here */ s: number; /** share of the usual traffic (1 if not given) */ traffic?: number }
/** Water between two banks: pairs of points across from each other, one after the other. */
export type Sheet = [V3, V3][];
/** A block with windows: how large, what kind of wall and its colour. */
export interface Block { m: Frame; w: number; h: number; d: number; win: number; hex: number }
export interface Frame { x: number; y: number; z: number; c: number; s: number; k: number }
export class Buf { pos: number[] = []; nor: number[] = []; col: number[] = []; uv: number[] = []; wild: boolean[] = []; }

export class CityKit {
  body = new Buf(); own = new Buf();
  /** What comes into sight only from near by. */
  close = new Buf();
  /** Trees as plain solids, for a distance; and where each of them stands. */
  wood = new Buf(); grove: Prop[] = [];
  water: Sheet | null = null;
  props: Prop[] = []; crowds: Crowd[] = [];
  /** Size of people and cars; how far out a service road runs round the site, as a part of its radius (0: none). */
  folk = 1.45; tour = 0;
  private to = this.body;
  /** Every block with windows, in its own frame: what its roof and ground floor get (civic.ts). */
  blocks: Block[] = [];
  /** Everything drawn so far; `back` takes away what came after. */
  mark() { const len = (b: Buf) => b.wild.length; return { b: len(this.body), o: len(this.own), c: len(this.close), w: len(this.wood), grove: this.grove.length, blocks: this.blocks.length, props: this.props.length, crowds: this.crowds.length }; }
  back(to: ReturnType<CityKit['mark']>) {
    for (const [b, n] of [[this.body, to.b], [this.own, to.o], [this.close, to.c], [this.wood, to.w]] as const) { b.pos.length = b.nor.length = b.col.length = n * 3; b.uv.length = n * 2; b.wild.length = n; }
    this.grove.length = to.grove; this.blocks.length = to.blocks; this.props.length = to.props; this.crowds.length = to.crowds;
  }
  /** Everything in paint, its trees last. */
  all() { const a = new Buf(), b = this.body, w = this.wood; for (const k of ['pos', 'nor', 'col', 'uv'] as const) a[k] = b[k].concat(w[k]); a.wild = b.wild.concat(w.wild); return a; }
  /** How high the body reaches from that mark on. */
  height(from: number) { let y = 0; for (let i = from * 3 + 1; i < this.body.pos.length; i += 3) y = Math.max(y, this.body.pos[i]); return y; }
  /** Smoke and fire have been over it. */
  soot(from: number, q: number) { const c = this.body.col; for (let i = from * 3; i < c.length; i++) c[i] *= q; }
  within(m: Frame, f: () => void) { const was = this.m; this.m = m; f(); this.m = was; return this; }
  private m: Frame = { x: 0, y: 0, z: 0, c: 1, s: 0, k: 1 };
  /** Up to this height a model stands in the shade of its neighbours (near 0 for a part that hangs in the air). */
  dusk = 0.1;
  /** Radius of the plot it stands on. */
  room = 0;
  /** Colour of the ground there. */
  ground = 0;
  /** What is being drawn is a mountain, not a building. */
  private wild = false;
  constructor(public rnd: () => number = rng(1)) {}

  /** Draw a part in the owner's colour. */
  mine(f: () => void) { const was = this.to; this.to = this.own; f(); this.to = was; return this; }
  /** Draw a part that shows only from near by. */
  fine(f: () => void) { const was = this.to; this.to = this.close; f(); this.to = was; return this; }
  /** Put up one of the small things that are drawn together. */
  prop(kind: PropKind, x: number, z: number, ry = 0, s = 1, y = 0.009, l?: number) {
    const m = this.m; this.props.push({ kind, x: m.x + (x * m.c + z * m.s) * m.k, y: m.y + y * m.k, z: m.z + (-x * m.s + z * m.c) * m.k, ry: ry + Math.atan2(m.s, m.c), s: s * m.k, l: l === undefined ? undefined : l * m.k });
    return this;
  }
  /** A place where people walk about. */
  crowd(x: number, z: number, r: number, n: number, at: [number, number, number][] = []) {
    const m = this.m, to = (a: number, b: number) => ({ x: m.x + (a * m.c + b * m.s) * m.k, z: m.z + (-a * m.s + b * m.c) * m.k });
    this.crowds.push({ ...to(x, z), r: r * m.k, n, at: at.map(([a, b, ry]) => ({ ...to(a, b), ry: ry + Math.atan2(m.s, m.c) })) });
    return this;
  }
  /** Draw a part moved, turned and scaled. */
  at(x: number, z: number, f: () => void, ry = 0, k = 1, y = 0) {
    const o = this.m, c = Math.cos(ry), s = Math.sin(ry);
    this.m = { x: o.x + (x * o.c + z * o.s) * o.k, y: o.y + y * o.k, z: o.z + (-x * o.s + z * o.c) * o.k, c: o.c * c - o.s * s, s: o.s * c + o.c * s, k: o.k * k };
    f(); this.m = o; return this;
  }
  private v(p: V3, n: V3, c: V3, u: number, w: number) {
    const m = this.m, b = this.to, y = m.y + p[1] * m.k;
    b.pos.push(m.x + (p[0] * m.c + p[2] * m.s) * m.k, y, m.z + (-p[0] * m.s + p[2] * m.c) * m.k);
    b.nor.push(n[0] * m.c + n[2] * m.s, n[1], -n[0] * m.s + n[2] * m.c);
    const shade = (b !== this.body && b !== this.wood) || this.dusk < 1e-5 ? 1 : 0.58 + 0.42 * Math.max(0, Math.min(1, y / this.dusk));   // the streets between the houses lie in shadow
    b.col.push(c[0] * shade, c[1] * shade, c[2] * shade); b.uv.push(u, w); b.wild.push(this.wild);
  }
  /** A ready-made shape, `s` times its size. */
  solid(corners: Corner[], s = 1) { this.wild = true; for (const { p, n, c } of corners) this.v([p[0] * s, p[1] * s, p[2] * s], n, c, 0.004, 0.002); this.wild = false; return this; }
  /** Heaps of stone and earth: no tiles or walls on them. */
  heap(f: () => void) { this.wild = true; f(); this.wild = false; return this; }
  /** A flat face, counter-clockwise from outside. */
  face(hex: number, p: V3[], uv?: [number, number][]) {
    const [a, b, c] = p, e: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n: V3 = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
    const col = lin(hex), bare = METAL.has(hex);
    for (let i = 1; i < p.length - 1; i++) for (const j of [0, i, i + 1]) this.v(p[j], n, col, uv ? uv[j][0] : bare ? BRIGHT[0] : 0.004, uv ? uv[j][1] : bare ? BRIGHT[1] : 0.002);
    return this;
  }
  private pane(win: Win, w: number, h: number): [number, number][] | undefined {
    if (!win) return undefined;
    if (typeof win === 'string') {
      const [a, b] = PIECE[win], k = this.m.k, u = 64 * SPECIAL[win] + 1 + Math.floor(this.rnd() * 20), nu = win === 'glass' || win === 'solar' ? Math.max(1, Math.round((w * k) / a)) : (w * k) / a, nv = win === 'glass' || win === 'solar' ? Math.max(1, Math.round((h * k) / b)) : (h * k) / b, v = Math.floor(this.rnd() * 20);
      return [[u, v], [u + Math.min(40, nu), v], [u + Math.min(40, nu), v + nv], [u, v + nv]];
    }
    const c = Math.max(1, Math.min(COLS, Math.round((w * this.m.k) / BAY))), f = Math.max(1, Math.min(FLOORS - 2, Math.round((h * this.m.k) / FLOOR)));
    const c0 = Math.floor(this.rnd() * (COLS - c + 1)), f0 = 1 + Math.floor(this.rnd() * (FLOORS - 1 - f));
    const u0 = (win - 1 + c0 / COLS) / 4, u1 = (win - 1 + (c0 + c) / COLS) / 4, v0 = f0 / FLOORS, v1 = (f0 + f) / FLOORS;
    return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  }
  /** A block standing on `y`; `t` narrows its top. */
  box(hex: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, win: Win = 0, o: { ry?: number; t?: number; td?: number; roof?: number } = {}) {
    return this.at(x, z, () => {
      const a = w / 2, b = d / 2, A = a * (o.t ?? 1), B = b * (o.td ?? o.t ?? 1);
      const lo: V3[] = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b]], hi: V3[] = [[-A, h, B], [A, h, B], [A, h, -B], [-A, h, -B]];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face(hex, [lo[i], lo[j], hi[j], hi[i]], this.pane(win, i % 2 ? d : w, h)); }
      if (A > 0.001) this.face(o.roof ?? hex, hi, typeof win === 'string' && win !== 'glass' && !o.roof ? this.pane(win, w, d) : undefined);
      if (win && typeof win === 'number' && !o.t) this.blocks.push({ m: this.m, w, h, d, win, hex });
    }, o.ry ?? 0, 1, y);
  }
  /** Turned shape from [radius, height] pairs; round when n is large. */
  lathe(hex: number, prof: [number, number][], n = 10, x = 0, y = 0, z = 0, win: Win = 0, o: { rot?: number; flat?: boolean; sx?: number; sz?: number; open?: boolean } = {}) {
    const col = lin(hex), bare = METAL.has(hex), flat = o.flat ?? n < 7, sx = o.sx ?? 1, sz = o.sz ?? 1;
    return this.at(x, z, () => {
      const uv = win ? this.pane(win, COLS * BAY, prof[prof.length - 1][1] - prof[0][1]) : undefined;
      for (let i = 0; i < prof.length - 1; i++) {
        const [r0, y0] = prof[i], [r1, y1] = prof[i + 1], L = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / L, nr = (y1 - y0) / L;
        const top = prof[prof.length - 1][1], bot = prof[0][1], V = (q: number) => (uv ? uv[0][1] + ((q - bot) / (top - bot || 1)) * (uv[2][1] - uv[0][1]) : bare ? BRIGHT[1] : 0.002);
        for (let k = 0; k < n; k++) {
          const a = (o.rot ?? 0) + (k * 2 * Math.PI) / n, b = (o.rot ?? 0) + ((k + 1) * 2 * Math.PI) / n, mid = (a + b) / 2;
          const P = (r: number, q: number, g: number): V3 => [Math.sin(g) * r * sx, q, Math.cos(g) * r * sz], N = (g: number): V3 => [Math.sin(g) * nr, ny, Math.cos(g) * nr];
          const na = N(flat ? mid : a), nb = N(flat ? mid : b), U = (s: number) => (uv ? uv[0][0] + ((k + s) / n) * (uv[1][0] - uv[0][0]) : bare ? BRIGHT[0] : 0.004);
          const p: [V3, V3, number, number][] = [[P(r0, y0, a), na, U(0), V(y0)], [P(r0, y0, b), nb, U(1), V(y0)], [P(r1, y1, b), nb, U(1), V(y1)], [P(r1, y1, a), na, U(0), V(y1)]];
          for (const j of r0 < 1e-4 ? [0, 2, 3] : r1 < 1e-4 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) this.v(p[j][0], p[j][1], col, p[j][2], p[j][3]);
        }
      }
      const [rt, yt] = prof[prof.length - 1];
      if (rt > 0.002 && !o.open) this.face(hex, Array.from({ length: n }, (_, k): V3 => { const a = (o.rot ?? 0) + (k * 2 * Math.PI) / n; return [Math.sin(a) * rt * sx, yt, Math.cos(a) * rt * sz]; }));
    }, 0, 1, y);
  }
  cyl(hex: number, r1: number, r2: number, h: number, x = 0, y = 0, z = 0, n = 10, win: Win = 0) { return this.lathe(hex, [[r1, 0], [r2, h]], n, x, y, z, win); }
  /** A four-sided spire, its sides square to the block below. */
  spire(hex: number, w: number, h: number, x = 0, y = 0, z = 0, ry = 0) { return this.box(hex, w, h, w, x, y, z, 0, { t: 0.001, ry }); }
  dome(hex: number, r: number, x = 0, y = 0, z = 0, tall = 1, n = 10, win: Win = 0) { return this.lathe(hex, [0, 0.3, 0.58, 0.82, 1].map((q, i): [number, number] => [i === 4 ? 0 : Math.cos((q * Math.PI) / 2) * r, Math.sin((q * Math.PI) / 2) * r * tall]), n, x, y, z, win); }
  onion(hex: number, r: number, x = 0, y = 0, z = 0, n = 8) { return this.lathe(hex, [[r * 0.7, 0], [r * 1.05, r * 0.55], [r * 0.85, r * 1.15], [r * 0.3, r * 1.75], [0, r * 2.5]], n, x, y, z); }
  ball(hex: number, r: number, x: number, y: number, z: number, n = 9) { return this.lathe(hex, [[0, -r], [r * 0.7, -r * 0.7], [r, 0], [r * 0.7, r * 0.7], [0, r]], n, x, y, z); }
  /** Pitched roof, the ridge along x. */
  gable(hex: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0, end = hex) {
    return this.at(x, z, () => {
      const a = w / 2, b = d / 2;
      this.face(hex, [[-a, 0, b], [a, 0, b], [a, h, 0], [-a, h, 0]]).face(hex, [[a, 0, -b], [-a, 0, -b], [-a, h, 0], [a, h, 0]]);
      this.face(end, [[a, 0, b], [a, 0, -b], [a, h, 0]]).face(end, [[-a, 0, -b], [-a, 0, b], [-a, h, 0]]);
    }, ry, 1, y);
  }
  /** Hipped roof with a ridge `r` (0–1) as long as the house; `curl` gives it the swept eaves of East Asia. */
  hip(hex: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0, r = 0.5, curl = false) {
    return this.at(x, z, () => {
      const ring = (a: number, b: number, q: number): V3[] => [[-a, q, b], [a, q, b], [a, q, -b], [-a, q, -b]];
      const steps = curl ? [ring(w / 2, d / 2, 0), ring(w * (0.25 + r * 0.17), d * 0.24, h * 0.36), ring((w / 2) * r, 0, h)] : [ring(w / 2, d / 2, 0), ring((w / 2) * r, 0, h)];
      for (let s = 0; s < steps.length - 1; s++) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face(hex, [steps[s][i], steps[s][j], steps[s + 1][j], steps[s + 1][i]]); }
    }, ry, 1, y);
  }
  /** A square bar from one point to another. */
  bar(hex: number, a: V3, b: V3, t: number) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(0, 1, 0).cross(d);
    if (s.lengthSq() < 1e-6) s.set(1, 0, 0); s.normalize();
    const q = d.clone().cross(s), h = t / 2, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const P = (o: V3, [i, j]: number[]): V3 => [o[0] + (s.x * i + q.x * j) * h, o[1] + (s.y * i + q.y * j) * h, o[2] + (s.z * i + q.z * j) * h];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face(hex, [P(a, C[i]), P(a, C[j]), P(b, C[j]), P(b, C[i])]); }
    return this;
  }
  /** A convex outline in the x–y plane made `d` thick, centred on z. */
  slab(hex: number, pts: [number, number][], d: number, x = 0, y = 0, z = 0, ry = 0) {
    return this.at(x, z, () => {
      const b = d / 2, n = pts.length;
      this.face(hex, pts.map(([p, q]): V3 => [p, q, b])).face(hex, [...pts].reverse().map(([p, q]): V3 => [p, q, -b]));
      for (let i = 0; i < n; i++) { const [p, q] = pts[i], [r, s] = pts[(i + 1) % n]; this.face(hex, [[r, s, b], [p, q, b], [p, q, -b], [r, s, -b]]); }
    }, ry, 1, y);
  }
  /** An arch in the x–y plane: `r` inner radius, legs `leg` high, `t` thick. */
  arc(hex: number, r: number, leg: number, t: number, d: number, x = 0, y = 0, z = 0, n = 8, tall = 1) {
    const pt = (R: number, i: number): [number, number] => { const a = Math.PI - (i * Math.PI) / n; return [Math.cos(a) * R, leg + Math.sin(a) * R * tall]; };
    if (leg > 0) for (const s of [-1, 1]) this.box(hex, t, leg, d, x + s * (r + t / 2), y, z);
    for (let i = 0; i < n; i++) this.slab(hex, [pt(r, i), pt(r, i + 1), pt(r + t, i + 1), pt(r + t, i)], d, x, y, z);
    return this;
  }
  /** The low slab a building stands on, a little wider than its walls. */
  base(w: number, d: number, x = 0, z = 0, ry = 0, hex = 0xa9a79f) { return this.box(hex, w + 0.022, 0.006, d + 0.022, x, 0.008, z, 0, { ry, t: 0.985 }); }
  /** Something flat on the ground. */
  plate(hex: number, w: number, d: number, x = 0, z = 0, y = 0.01, ry = 0) { return this.at(x, z, () => this.face(hex, [[-w / 2, y, d / 2], [w / 2, y, d / 2], [w / 2, y, -d / 2], [-w / 2, y, -d / 2]]), ry); }
  disc(hex: number, r: number, x = 0, z = 0, y = 0.01, n = 14, sx = 1) { return this.face(hex, Array.from({ length: n }, (_, i): V3 => { const a = (i * 2 * Math.PI) / n; return [x + Math.sin(a) * r * sx, y, z + Math.cos(a) * r]; })); }
  /** Round ground whose colour runs from ring to ring: [radius, colour] pairs from the middle outwards. */
  pad(rings: [number, number][], y = 0.01, sx = 1, sz = 1, n = 28) {
    const was = this.dusk; this.dusk = 1e-6;
    for (let i = 0; i < rings.length - 1; i++) {
      const [r0, h0] = rings[i], [r1, h1] = rings[i + 1], c0 = lin(h0), c1 = lin(h1), up: V3 = [0, 1, 0];
      for (let k = 0; k < n; k++) {
        const a = (k * 2 * Math.PI) / n, b = ((k + 1) * 2 * Math.PI) / n, P = (r: number, g: number): V3 => [Math.sin(g) * r * sx, y, Math.cos(g) * r * sz];
        const q: [V3, V3][] = [[P(r1, a), c1], [P(r1, b), c1], [P(r0, b), c0], [P(r0, a), c0]];
        for (const j of r0 < 1e-4 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) this.v(q[j][0], up, q[j][1], 0.004, 0.002);
      }
    }
    this.dusk = was; return this;
  }
  tree(kind: 'round' | 'pine' | 'palm' | 'acacia', x: number, z: number, s = 1) {
    const was = this.to; if (was === this.body) this.to = this.wood;
    this.at(x, z, () => {
      if (was === this.body) { const m = this.m; this.grove.push({ kind: kind === 'round' ? 'tree' : kind, x: m.x, y: m.y, z: m.z, ry: (x * 917 + z * 1371) % 6.28, s: (HIGH[kind] * m.k) }); }
      if (kind === 'pine') this.lathe(0x2c4a30, [[0.02, 0.006], [0.013, 0.032], [0.016, 0.03], [0.008, 0.054], [0.01, 0.052], [0, 0.076]], 7);
      else if (kind === 'round') { const c = this.rnd() < 0.5 ? 0x3f6230 : 0x4d7038; this.box(0x5a4632, 0.004, 0.016, 0.004); this.lathe(c, [[0.006, 0.01], [0.02, 0.02], [0.022, 0.032], [0.012, 0.045], [0, 0.049]], 7, 0, 0, 0, 0, { flat: false }); this.ball(c, 0.012, 0.012, 0.03, 0.008, 6); }
      else if (kind === 'acacia') { this.box(0x6b5136, 0.006, 0.035, 0.006); this.lathe(0x6d8f3c, [[0.03, 0.034], [0.024, 0.044], [0, 0.048]], 6); }
      else {
        this.box(0x8a6b46, 0.006, 0.06, 0.006);
        for (let i = 0; i < 5; i++) { const a = i * 1.2566 + this.rnd(), c = Math.cos(a), q = Math.sin(a), l = 0.034; this.face(0x4d9440, [[0, 0.063, 0], [c * l - q * 0.009, 0.05, q * l + c * 0.009], [c * l + q * 0.009, 0.05, q * l - c * 0.009]]).face(0x3c7a34, [[0, 0.063, 0], [c * l + q * 0.009, 0.05, q * l - c * 0.009], [c * l - q * 0.009, 0.05, q * l + c * 0.009]]); }
      }
    }, 0, s);
    this.to = was; return this;
  }
  flag(x: number, y: number, z: number, s = 1) {
    this.box(0xdfe4ea, 0.005 * s, 0.09 * s, 0.005 * s, x, y, z);
    return this.mine(() => { this.box(0xffffff, 0.05 * s, 0.03 * s, 0.005 * s, x + 0.027 * s, y + 0.058 * s, z); });
  }
}

/** How high a tree of the kit is. */
const HIGH = { round: 0.055, pine: 0.078, palm: 0.074, acacia: 0.05 };

/** What a face is made of, told from its colour (linear), the way it looks and its windows; and how many squares of that
 *  surface go to one unit. */
function madeOf(r: number, g: number, b: number, ny: number, win: number, wild: boolean, thin: boolean): [Skin, number] {
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), sat = hi > 0 ? (hi - lo) / hi : 0, flat = ny > 0.97, slope = ny > 0.12 && !flat;
  if (wild) return lo > 0.45 ? ['snow', 2.2] : ['rock', 2.6];
  if (win > 16) return Math.floor((win - 1) / 256) === SPECIAL.metal ? (thin ? ['paint', 5] : ['plate', 7]) : ['paint', 0];
  if (thin) return ['paint', 5];                                                    // girders, posts, rails
  if (win) return win === 2 ? ['paint', 0] : win === 4 && sat > 0.45 ? ['brick', 17] : win === 4 ? ['ashlar', 13] : ['concrete', 12];
  if (g === hi && sat > 0.3) return ['leaf', 9];
  if (b === hi && sat > 0.45) return ['paint', 0];                                  // water and glass
  if (flat) return r === hi && sat > 0.55 ? ['soil', 6] : hi < 0.12 ? ['pave', 6] : ['concrete', 9];
  if (slope) return sat > 0.3 || hi < 0.25 ? ['tile', 16] : ['ribbed', 9];
  if (r === hi && sat > 0.55) return g > r * 0.55 || g < r * 0.22 ? ['paint', 4] : ['brick', 17];   // gold and red paint, or a brick wall
  if (lo > 0.6) return ['paint', 4];                                               // plaster
  return b >= r ? ['ribbed', 9] : ['ashlar', 11];
}
export const geometryOf = (b: Buf) => atOnce(shaped(b));
/** Two shapes out of one: what comes before corner `n`, and the rest (null if there is none). They share their corners on the graphics card. */
export function parted(g: THREE.BufferGeometry, n: number): [THREE.BufferGeometry, THREE.BufferGeometry | null] {
  const all = g.attributes.position.count, part = (from: number, count: number) => { const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) o.setAttribute(k, a); o.boundingSphere = g.boundingSphere; o.setDrawRange(from, count); return o; };
  return [part(0, n), n < all ? part(n, all - n) : null];
}
/** The same in steps. */
export function* shaped(b: Buf): Generator<unknown, THREE.BufferGeometry> {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  g.setAttribute('skin', new THREE.BufferAttribute(yield* skinned(b), 4));
  g.computeBoundingSphere();
  return g;
}
/** Puts a surface on every face, in steps. */
function* skinned(b: { pos: ArrayLike<number>; col: ArrayLike<number>; uv: ArrayLike<number>; wild: ArrayLike<boolean | number> }, k255 = 1) {
  const skin = new Float32Array((b.pos.length / 3) * 4), P = b.pos, U = new THREE.Vector3(), V = new THREE.Vector3(); let s = 0;
  for (let t = 0; t < P.length; t += 9) {
    if (t % 1800 === 1791) yield;
    U.set(P[t + 3] - P[t], P[t + 4] - P[t + 1], P[t + 5] - P[t + 2]); V.set(P[t + 6] - P[t], P[t + 7] - P[t + 1], P[t + 8] - P[t + 2]);
    const long = Math.max(U.length(), V.length(), Math.hypot(U.x - V.x, U.y - V.y, U.z - V.z)), thin = U.clone().cross(V).length() < long * 0.021;
    const n = U.cross(V).normalize().toArray(), i = t / 3, [on, k] = madeOf(b.col[t] * k255, b.col[t + 1] * k255, b.col[t + 2] * k255, n[1], b.uv[i * 2 + 1] > 0.01 || b.uv[i * 2 + 5] > 0.01 ? Math.floor(((b.uv[i * 2] + b.uv[i * 2 + 2] + b.uv[i * 2 + 4]) / 3) * 4) + 1 : 0, !!b.wild[i], thin);
    for (let c = 0; c < 9; c += 3) { const q = onFace([P[t + c], P[t + c + 1], P[t + c + 2]], n, on, k); for (let j = 0; j < 4; j++) skin[s++] = q[j]; }
  }
  return skin;
}
/** Folds small parts up tightly; their geometry is made when it is first wanted. */
/** `late`: more of them, worked out only then. */
export function folded(b: Buf, late?: () => Buf): Small | null {
  if (!b.pos.length && !late) return null;
  const fold = (b: Buf) => ({ pos: new Float32Array(b.pos), nor: Int8Array.from(b.nor, (x) => Math.round(x * 127)), col: Uint16Array.from(b.col, (x) => Math.round(Math.min(1, x) * 65535)), uv: new Float32Array(b.uv), wild: Uint8Array.from(b.wild, Number) });
  const kept = fold(b);
  const small: Small = { shape: null, *make() {
    if (small.shape) return small.shape;
    let f = kept;
    if (late) { const m = fold(late()); yield; const join = <T extends Float32Array | Int8Array | Uint16Array | Uint8Array>(a: T, b: T): T => { const o = new (a.constructor as new (n: number) => T)(a.length + b.length); o.set(a); o.set(b, a.length); return o; }; f = { pos: join(f.pos, m.pos), nor: join(f.nor, m.nor), col: join(f.col, m.col), uv: join(f.uv, m.uv), wild: join(f.wild, m.wild) }; yield; }
    const skin = yield* skinned(f, 1 / 65535), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(f.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(f.nor, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(f.col, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(f.uv, 2)); g.setAttribute('skin', new THREE.BufferAttribute(skin, 4));
    g.computeBoundingSphere(); return (small.shape = g);
  } };
  return small;
}

/** The wall patterns side by side, once as paint and once as the lights behind the windows. Row 0 of the first is plain. */
function walls() {
  const W = 512, H = 1024, cw = W / 4 / COLS, fh = H / FLOORS, r = rng(7);
  const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c.getContext('2d', KEPT)!; };
  const day = make(), night = make();
  day.fillStyle = '#fff'; day.fillRect(0, 0, W, H);
  night.fillStyle = '#000'; night.fillRect(0, 0, W, H);
  for (let f = 1; f < FLOORS; f++) for (let c = 0; c < COLS * 4; c++) {
    const kind = Math.floor(c / COLS), x = c * cw, y = H - (f + 1) * fh, lit = r();
    const [px, py, pw, ph] = [[3, 4, cw - 6, fh - 8], [1, 1, cw - 2, fh - 3], [1, 5, cw - 2, fh - 9], [5, 3, cw - 10, fh - 6]][kind];
    day.fillStyle = kind === 1 ? `rgb(${120 + r() * 40},${145 + r() * 40},${170 + r() * 40})` : kind === 2 ? '#8b95a3' : '#5e6a7c';
    day.fillRect(x + px, y + py, pw, ph);
    if (kind === 2) { day.fillStyle = '#d8dade'; day.fillRect(x, y + fh - 5, cw, 3); }
    if (kind === 1 && r() < 0.12) { day.fillStyle = '#dcecf6'; day.fillRect(x + px, y + py, pw, ph); }
    if (lit > (kind === 1 ? 0.62 : 0.52)) {
      const a = 0.35 + (lit - 0.5) * 1.1;
      night.fillStyle = kind === 1 && r() < 0.4 ? `rgba(190,220,255,${a * 0.8})` : `rgba(255,${190 + Math.floor(r() * 40)},120,${a})`;
      night.fillRect(x + px, y + py, pw, ph);
    }
  }
  return [day, night].map((c) => { const t = new THREE.CanvasTexture(c.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
}
let bodyMat: THREE.MeshStandardMaterial | null = null;
const owned = new Map<string, THREE.MeshStandardMaterial>();
export function cityMats(color: string) {
  if (!bodyMat) { const [map, lights] = walls(); bodyMat = masonry(new THREE.MeshStandardMaterial({ vertexColors: true, map, emissive: 0xffffff, emissiveMap: lights, emissiveIntensity: 0.22, metalness: 0.05 })); }
  let own = owned.get(color);
  if (!own) { own = masonry(new THREE.MeshStandardMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0x6f6a64), 0.3).multiplyScalar(0.62), vertexColors: true, metalness: 0.05 }), true); owned.set(color, own); }
  return [bodyMat, own] as const;
}
let smallMat: THREE.MeshStandardMaterial | null = null;
/** The paint of everything that comes into sight only from near by. */
export function fineMat() { if (!smallMat) { smallMat = masonry(cityMats('#fff')[0].clone(), false, true); smallMat.side = THREE.DoubleSide; } return smallMat; }
