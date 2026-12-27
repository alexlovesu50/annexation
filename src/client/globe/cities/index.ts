// Builds a city: streets and water, houses in the local style, the famous buildings of the place, and the owner's
// colours on it. Shapes are kept and shared between cities of the same style and size.
import * as THREE from 'three';
import { coarse } from '../coarse';
import { onTouch } from '../pace';
import { CityKit, cityMats, geometryOf, rng } from './kit';
import { SIGHTS } from './sights';
import { HOUSES, STYLES, type CityStyle, type StyleId } from './styles';

export { styleOf } from './styles';
/** City radius for a number of cities on a territory (about the footprint of the old skylines). */
export const cityRadius = (n: number) => 0.27 + Math.min(0.24, n * 0.028);
/** The ground it takes up. */
export const cityRoom = (n: number) => cityRadius(step(n)) * 1.16;
const VARIANTS = 3;
const step = (n: number) => (n <= 6 ? n : n <= 8 ? 8 : n <= 10 ? 10 : 12);

export function buildCity(id: StyleId, n: number, capital: boolean, variant: number) {
  const st: CityStyle = STYLES[id], r = rng(variant * 977 + id.length * 31 + id.charCodeAt(0) * 7 + 5), k = new CityKit(r);
  const R = cityRadius(n), grow = Math.min(1, (n - 1) / 6), q = 0.66 + 0.34 * grow, up = 1 + Math.max(0, n - 6) * 0.055;   // past its natural size a city grows upwards
  const free: { x: number; z: number; r: number }[] = [];
  const WATER = 0x3b7fa6;
  const inWater = (x: number, z: number, m = 0) => (st.water === 'river' ? Math.abs(z - river(x)) < 0.034 + m : st.water === 'bay' ? z > R * 0.8 - m : false);
  const river = (x: number) => R * 0.44 + Math.sin(x * 7 + variant) * 0.022;
  if (st.water === 'river') {
    const m = 10; for (let i = 0; i < m; i++) { const a = -R * 1.05 + (i * 2.1 * R) / m, b = a + (2.1 * R) / m, wide = (x: number) => 0.026 * Math.sqrt(Math.max(0, 1 - (x / (R * 1.06)) ** 4)), w = wide(a), v = wide(b); const e = (x: number) => Math.min(1, Math.sqrt(Math.max(0, 1 - (x / (R * 1.13)) ** 2))) > 0.35; if (e((a + b) / 2)) k.face(WATER, [[a, 0.0115, river(a) + w], [b, 0.0115, river(b) + v], [b, 0.0115, river(b) - v], [a, 0.0115, river(a) - w]]); }
    for (const x of [-0.45, 0.12, 0.62]) if (Math.abs(x) * R < R) { const X = x * R; k.box(0xc9c4b6, 0.016, 0.006, 0.072, X, 0.014, river(X)); for (const z of [-0.014, 0.014]) k.box(0x9b968a, 0.012, 0.014, 0.006, X, 0, river(X) + z); }
  } else if (st.water === 'bay') {
    const E = R * 1.13, z0 = R * 0.8, a0 = Math.asin(z0 / E), pts: [number, number, number][] = []; for (let i = 0; i <= 10; i++) { const a = Math.PI - a0 - ((Math.PI - 2 * a0) * i) / 10; pts.push([Math.cos(a) * E, 0.0115, Math.sin(a) * E]); }
    k.face(WATER, pts); k.box(0xb8b3a6, Math.sqrt(E * E - z0 * z0) * 1.9, 0.006, 0.01, 0, 0.008, z0);
    for (const x of [-0.42, 0.18]) k.box(0xa39c8c, 0.012, 0.004, 0.05, x * R, 0.0115, z0 + 0.026);
    k.at(R * 0.12, R * 0.98, () => { k.box(0xf4f4f0, 0.034, 0.006, 0.011, 0, 0.012); k.box(0xe9e9e4, 0.014, 0.007, 0.008, -0.004, 0.018); }, 0.4);
  }
  // famous buildings first; everything else keeps clear of them
  for (const [s, from, x, z, room] of st.sights) {
    if (n < from) continue;
    // a wide range or an island may stand on the edge; the rest within the walls
    const X = x * R, Z = z * R;
    k.at(X, Z, () => SIGHTS[s](k), 0, q, 0.008);
    free.push({ x: X, z: Z, r: room * q });
  }
  if (capital) {   // the seat of government, domed in the nation's colour
    const X = 0.36 * R, Z = st.water ? 0.12 * R : 0.62 * R; let at = { x: X, z: Z };
    for (let i = 0; i < 40 && (free.some((f) => Math.hypot(f.x - at.x, f.z - at.z) < f.r + 0.075) || inWater(at.x, at.z, 0.03)); i++) { const a = i * 2.4, d = R * (0.25 + i * 0.016); at = { x: Math.sin(a) * d, z: Math.cos(a) * d }; }
    k.at(at.x, at.z, () => {
      k.box(0xe9e3d3, 0.15, 0.012, 0.09); k.box(0xf6f2e8, 0.13, 0.042, 0.055, 0, 0.012, -0.008, 4); for (let i = 0; i < 6; i++) k.cyl(0xffffff, 0.004, 0.0035, 0.04, -0.03 + i * 0.012, 0.012, 0.028, 6);
      k.gable(0xf6f2e8, 0.02, 0.016, 0.078, 0, 0.052, 0.022, Math.PI / 2); k.cyl(0xf6f2e8, 0.025, 0.025, 0.018, 0, 0.054, -0.008, 12);
      k.mine(() => k.dome(0xffffff, 0.026, 0, 0.072, -0.008, 1.05, 12)); k.flag(0, 0.096, -0.008, 0.9);
    }, 0, 1, 0.008);
    free.push({ x: at.x, z: at.z, r: 0.085 });
  }
  // where the houses stand
  const lots: [number, number, number][] = [];
  if (st.lay === 'grid') {
    const c = 0.079, m = Math.ceil(R / c); for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) lots.push([i * c, j * c, 0]);
  } else if (st.lay === 'rings') {
    lots.push([0, 0, 0]); for (let ring = 1; ring * 0.078 < R; ring++) { const rad = ring * 0.078, m = Math.floor((2 * Math.PI * rad) / 0.08); for (let i = 0; i < m; i++) { const a = (i * 2 * Math.PI) / m + ring * 0.4; lots.push([Math.sin(a) * rad, Math.cos(a) * rad, a]); } }
  } else {
    const m = Math.round((R / 0.0405) ** 2); for (let i = 0; i < m; i++) { const d = R * Math.sqrt((i + 0.4) / m), a = i * 2.39996 + variant * 2; lots.push([Math.sin(a) * d, Math.cos(a) * d, Math.round(r() * 3) * 0.25 - 0.35]); }
  }
  const dense = 0.8 + 0.2 * grow, nf = 0.42 + 0.58 * grow;
  for (const [x, z, ry] of lots) {
    const d = Math.hypot(x, z);
    if (d > R * 0.98 || inWater(x, z, 0.022) || free.some((f) => Math.hypot(f.x - x, f.z - z) < f.r + 0.026)) continue;
    if (r() > dense) { if (st.tree) { k.plate(0x6f9a4e, 0.06, 0.06, x, z, 0.0105, ry); for (let i = 0; i < 3; i++) k.tree(st.tree, x + (r() - 0.5) * 0.045, z + (r() - 0.5) * 0.045, 1.1); } continue; }
    const mid = 1 - d / R, h = 0.07 + st.tall * up * nf * mid ** 1.25 * (0.5 + r() * 0.75);
    const kinds = mid > 0.42 - 0.12 * grow ? st.core : st.edge, kind = kinds[Math.floor(r() * kinds.length)];
    const roofed = kind === 'gable' || kind === 'tiled';
    k.plate(st.lot, 0.07, 0.066, x, z, 0.0105, ry);
    k.at(x, z, () => HOUSES[kind](k, h, roofed ? st.roofs ?? [0x7a4b3a, 0x5a5450] : st.walls), ry, 1, 0.009);
    if (h > 0.26 && r() < 0.45) k.flag(x, h * (kind === 'office' ? 0.75 : 0.96), z, 0.7);
  }
  // trees along the edge of the town
  const wood = Math.round((st.trees ?? 0) * (10 + 14 * grow));
  if (st.tree) for (let i = 0; i < wood; i++) { const a = i * 2.4 + 0.7, d = R * (0.97 + r() * 0.12), x = Math.sin(a) * d, z = Math.cos(a) * d; if (!inWater(x, z, 0.012) && !free.some((f) => Math.hypot(f.x - x, f.z - z) < f.r * 0.8)) k.tree(st.tree, x, z, 0.8 + r() * 0.7); }
  return { body: geometryOf(k.body), own: geometryOf(k.own), triangles: (k.body.pos.length + k.own.pos.length) / 9 };
}

const shapes = new Map<string, ReturnType<typeof buildCity> & { far: [THREE.BufferGeometry, THREE.BufferGeometry] }>();
const FAR = onTouch() ? 0.6 : 1.1;
/** A city of `n` in the style of its territory, in the owner's colour. */
export function cityModel(style: StyleId, n: number, color: string, capital: boolean, seed: number) {
  const m = step(n), v = seed % VARIANTS, key = `${style}|${m}|${capital ? 1 : 0}|${v}`;
  let s = shapes.get(key);
  if (!s) { const b = buildCity(style, m, capital, v); s = { ...b, far: [coarse(b.body, 46), coarse(b.own, 46)] }; shapes.set(key, s); }
  const g = new THREE.Group(), [body, own] = cityMats(color);
  const near = new THREE.Group(), far = new THREE.Group(), lod = new THREE.LOD();
  near.add(new THREE.Mesh(s.body, body), new THREE.Mesh(s.own, own)); far.add(new THREE.Mesh(s.far[0], body), new THREE.Mesh(s.far[1], own));
  g.add(lod.addLevel(near), lod.addLevel(far, FAR)); g.userData.ground = STYLES[style].ground;
  return g;
}

const towns = new Map<StyleId, { houses: THREE.BufferGeometry[]; blocks: THREE.BufferGeometry[]; sights: { shape: THREE.BufferGeometry; room: number }[]; paint: THREE.Material }>();
/** The pieces a town on the battlefield is put together from: a few houses, a few taller blocks and the famous
 *  buildings of the place, one shape each to be drawn many times over. */
export function townPieces(id: StyleId) {
  let t = towns.get(id);
  if (t) return t;
  const st: CityStyle = STYLES[id];
  const one = (seed: number, draw: (k: CityKit) => void) => { const k = new CityKit(rng(seed)); draw(k); return geometryOf(k.body); };
  const row = (kinds: CityStyle['core'], h: (i: number) => number, seed: number) => Array.from({ length: 6 }, (_, i) => { const kind = kinds[i % kinds.length], roofed = kind === 'gable' || kind === 'tiled'; return one(seed + i, (k) => HOUSES[kind](k, h(i), roofed ? st.roofs ?? [0x7a4b3a, 0x5a5450] : st.walls)); });
  t = {
    houses: row(st.edge, () => 0.08, 11), blocks: row(st.core, (i) => 0.12 + ((st.tall + 0.1) * (i % 4)) / 5, 71),
    sights: st.sights.slice(0, 3).map(([s, , , , room], i) => ({ shape: one(5 + i, (k) => SIGHTS[s](k)), room })), paint: cityMats('#fff')[0],
  };
  towns.set(id, t); return t;
}
