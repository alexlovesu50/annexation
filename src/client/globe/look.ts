// One look for everything that stands on the map: painted game pieces. Cities, facilities, monuments, vehicles and
// ships share a palette, a matt finish and the shade that gathers in their corners.
import * as THREE from 'three';
import { armour } from './finish';
import { facesOf, folkOf, SKINS } from '../../shared/people';
import { lampColor } from './marks';
import { atOnce } from './steps';
import { CityKit, cityMats, folded, geometryOf, parted, type Lively } from './cities/kit';
import { pave, round } from './cities/streets';

/** The paints. */
export const C = {
  white: 0xf4f2ea, pale: 0xe6e1d3, stone: 0xcfc7b4, concrete: 0xb9b7ae, steel: 0xaab4bf, iron: 0x7d8894, dark: 0x464d57, black: 0x2e333b,
  glass: 0x7fb4d6, solar: 0x3f68ad, water: 0x3b7fa6, foam: 0xe8f4f8, red: 0xc2503f, rust: 0xa8623f, brick: 0xb0714c, roof: 0x5d6873, wood: 0xa57c50,
  yellow: 0xe8b53c, gold: 0xe6bb4a, copper: 0x7dbba4, sand: 0xdcbd84, earth: 0x9c7a57, soil: 0x7c5c3f, ore: 0x7a6d6a,
  grass: 0x86ab57, meadow: 0x9cb56b, leaf: 0x6f9f47, wheat: 0xe0bf5c, olive: 0x8d9565, moss: 0x6f7a4e, tar: 0x565c63,
} as const;

type Shape = { body: THREE.BufferGeometry | null; wood: THREE.BufferGeometry | null; own: THREE.BufferGeometry | null; room: number; ground: number; life: Lively };
const shapes = new Map<string, Shape>();
/** A piece drawn with the modelling kit, its shape kept under `id`: one mesh in paint, one in the owner's colour. */
export function piece(id: string, color: string, draw: (k: CityKit) => void) {
  let s = shapes.get(id);
  if (!s) {
    const k = new CityKit(); draw(k);
    const tour = k.tour ? round(k) : null; if (tour) pave(k, tour, 0.0112, k.folk);
    const n = k.body.wild.length, whole = n + k.wood.wild.length ? geometryOf(k.all()) : null, [body, wood] = whole ? parted(whole, n) : [null, null];
    s = { body, wood, own: k.own.pos.length ? geometryOf(k.own) : null, room: k.room, ground: k.ground, life: { small: folded(k.close), grove: k.grove, shapes: [], room: k.room, roads: tour ? [{ p: tour, open: false }] : [], props: k.props, crowds: k.crowds, s: k.folk } };
    s.life.shapes = [whole, s.own].filter((g) => g !== null);
    shapes.set(id, s);
  }
  const g = new THREE.Group(), [body, own] = cityMats(color);
  const wood = s.wood && new THREE.Mesh(s.wood, body); if (wood) wood.userData.wood = true;
  for (const m of [s.body && new THREE.Mesh(s.body, body), wood, s.own && new THREE.Mesh(s.own, own)]) if (m) { m.castShadow = m.receiveShadow = true; g.add(m); }
  g.userData.room = s.room; g.userData.ground = s.ground;
  if (s.room) g.userData.life = s.life;
  return g;
}
/** The radius of the ground under a building, at the size it is drawn. */
export function roomUnder(o: THREE.Object3D): number { return o.scale.x * Math.max(o.userData.room ?? 0, ...o.children.map(roomUnder)); }

/** What the ground under a building is made of. */
export function groundUnder(o: THREE.Object3D): number | undefined { if (o.userData.room) return o.userData.ground; for (const c of o.children) { const g = groundUnder(c); if (g !== undefined) return g; } return undefined; }

/** The round site a building stands on: only its size and colour, the ground itself is laid by pools.ts. */
export function plot(k: CityKit, r: number, ground: number) { k.room = r; k.ground = ground; return k; }

// ---------- the sculpted models ----------
const mini = armour(new THREE.MeshStandardMaterial({ vertexColors: true }));
mini.name = 'part:body';
export const miniBody = () => mini;
/** Stands for the owner's colour in a model as it is kept; every copy gets its own (`miniOwn`). */
export const teamPaint = armour(new THREE.MeshStandardMaterial({ vertexColors: true }));
teamPaint.name = 'part:team';
const owned = new Map<string, THREE.MeshStandardMaterial>(), washed = new Map<string, THREE.MeshStandardMaterial>();
/** Both sides are drawn: flags, rails and thin plates are single sheets, more so in the lighter models for a distance. */
const finish = (color: THREE.Color, mark?: THREE.Color, own?: THREE.Color, folk?: THREE.Color[]) => { const m = armour(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide }), mark, own, folk); m.color.copy(color); return m; };
/** Markings in the owner's colour: dull military paint, not plastic. */
export const livery = (color: string) => new THREE.Color(color).lerp(new THREE.Color(0x5a5650), 0.18).multiplyScalar(0.5);
export function miniOwn(color: string) {
  let m = owned.get(color);
  if (!m) { m = finish(livery(color)); owned.set(color, m); }
  return m;
}
/** The rest of the paint, with a breath of the owner's colour in it, and the skins of its people (people.ts).
 *  `supple`: for a shape that gives way (limbs.ts): one material on both kinds would be worked out anew at each change. */
export function miniWash(color: string, faces?: number[], supple = false) {
  const key = color + (faces ?? '') + (supple ? '~' : ''); let m = washed.get(key);
  if (!m) { const c = new THREE.Color(color), l = Math.max(0.2, c.r * 0.3 + c.g * 0.59 + c.b * 0.11); m = finish(new THREE.Color(1, 1, 1).lerp(c.multiplyScalar(0.6 / l), 0.12), lampColor(color), livery(color), (faces ?? facesOf(folkOf({ color }), '')).map((i) => new THREE.Color(SKINS[i]).multiplyScalar(0.8))); washed.set(key, m); }
  return m;
}

/** How much light reaches each point of a model (1 open … 0 buried): shade gathers in corners, under hulls and
 *  between wheels. The model is filled into a coarse grid of cubes, and each point looks around itself in it. */
export const occlusion = (pos: Float32Array, nor: Float32Array, idx: ArrayLike<number>) => atOnce(shading(pos, nor, idx));
export function* shading(pos: Float32Array, nor: Float32Array, idx: ArrayLike<number>) {
  const N = 44, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) { const a = i % 3; if (pos[i] < lo[a]) lo[a] = pos[i]; if (pos[i] > hi[a]) hi[a] = pos[i]; }
  const cell = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-6) / N, dim = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / cell) + 1);
  const grid = new Uint8Array(dim[0] * dim[1] * dim[2]);
  const at = (x: number, y: number, z: number) => {
    const i = Math.floor((x - lo[0]) / cell), j = Math.floor((y - lo[1]) / cell), l = Math.floor((z - lo[2]) / cell);
    return i < 0 || j < 0 || l < 0 || i >= dim[0] || j >= dim[1] || l >= dim[2] ? -1 : (l * dim[1] + j) * dim[0] + i;
  };
  for (let t = 0; t < idx.length; t += 3) {
    if (t % 768 === 0) yield;
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    const e = Math.max(Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]), Math.hypot(pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]));
    const n = Math.min(24, Math.ceil(e / cell) + 1);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, w = 1 - u - v, g = at(pos[a] * w + pos[b] * u + pos[c] * v, pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v, pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v);
      if (g >= 0) grid[g] = 1;
    }
  }
  const D = 26, dirs = Array.from({ length: D }, (_, i) => { const y = 1 - (2 * i + 1) / D, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const out = new Float32Array(pos.length / 3);
  for (let i = 0; i < out.length; i++) {
    if (i % 256 === 0) yield;
    const p = i * 3, nx = nor[p], ny = nor[p + 1], nz = nor[p + 2];
    let dark = 0, all = 0;
    for (const [x, y, z] of dirs) {
      const w = x * nx + y * ny + z * nz;
      if (w < 0.15) continue;
      all += w;
      for (let s = 1.8; s < 9; s += 1.2) {
        const X = pos[p] + (nx * 0.9 + x * s) * cell, Y = pos[p + 1] + (ny * 0.9 + y * s) * cell, Z = pos[p + 2] + (nz * 0.9 + z * s) * cell;
        const g = at(X, Y, Z);
        if (Y < lo[1] || (g >= 0 && grid[g])) { dark += w * (1 - (s - 1.8) / 9); break; }
      }
    }
    out[i] = all ? 1 - dark / all : 1;
  }
  return out;
}
