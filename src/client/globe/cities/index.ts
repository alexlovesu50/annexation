// Builds a city: streets and water, houses in the local style, the famous buildings of the place, and the owner's
// colours on it. Shapes are kept and shared between cities of the same style and size.
import * as THREE from 'three';
import { coarser } from '../coarse';
import { atOnce } from '../steps';
import { onTouch } from '../pace';
import { CityKit, cityMats, folded, geometryOf, parted, rng, shaped, type Lively, type Sheet, type V3 } from './kit';
import { CIVIC, dress, market, relief } from './civic';
import { pave, streets } from './streets';
import { camp, craters, fateOf, garden, heap, jib, mast, ruin, site } from './ruins';
import type { TownScar } from '../../../shared/engine/scars';
import type { Animated } from '../facilities';
import { SIGHTS } from './sights';
import { HOUSES, STYLES, type CityStyle, type StyleId } from './styles';

export { styleOf } from './styles';
/** City radius for a number of cities on a territory (about the footprint of the old skylines). */
export const cityRadius = (n: number) => 0.27 + Math.min(0.24, n * 0.028);
/** The ground it takes up. */
export const cityRoom = (n: number) => cityRadius(step(n)) * 1.16;
const VARIANTS = 3;
/** How much wider than a lane the great streets are. */
const AVENUE = 0.024;
/** The height of the water near by, just above the painted one that is seen from afar. */
export const LEVEL = 0.0121;
/** Where bridges cross a river, in radii of the town. */
const BRIDGES = [-0.45, 0.12, 0.62];
const step = (n: number) => (n <= 6 ? n : n <= 8 ? 8 : n <= 10 ? 10 : 12);

/** `scar`: what the war has left of it, and how the rebuilding goes. */
export const buildCity = (...a: Parameters<typeof cityWork>) => atOnce(cityWork(...a));
/** The same in steps. */
function* cityWork(id: StyleId, n: number, capital: boolean, variant: number, scar: TownScar | null = null) {
  const st: CityStyle = STYLES[id], r = rng(variant * 977 + id.length * 31 + id.charCodeAt(0) * 7 + 5), k = new CityKit(r);
  const R = cityRadius(n), grow = Math.min(1, (n - 1) / 6), q = 0.66 + 0.34 * grow, up = 1 + Math.max(0, n - 6) * 0.055;   // past its natural size a city grows upwards
  const free: { x: number; z: number; r: number }[] = [];
  const WATER = 0x3b7fa6;
  const inWater = (x: number, z: number, m = 0) => (st.water === 'river' ? Math.abs(z - river(x)) < 0.034 + m && Math.abs(x) < R * 0.99 + m : st.water === 'bay' ? z > R * 0.8 - m : false);
  const river = (x: number) => R * 0.44 + Math.sin(x * 7 + variant) * 0.022;
  if (st.water === 'river') {
    const m = 10; for (let i = 0; i < m; i++) { const a = -R * 0.98 + (i * 1.96 * R) / m, b = a + (1.96 * R) / m, wide = (x: number) => 0.0008 + 0.026 * Math.sqrt(Math.max(0, 1 - (x / (R * 0.98)) ** 6)), w = wide(a), v = wide(b); const e = (x: number) => Math.min(1, Math.sqrt(Math.max(0, 1 - (x / (R * 1.13)) ** 2))) > 0.35; if (e((a + b) / 2)) k.face(WATER, [[a, 0.0115, river(a) + w], [b, 0.0115, river(b) + v], [b, 0.0115, river(b) - v], [a, 0.0115, river(a) - w]]); }
    const sheet: Sheet = [], E = R * 0.99; for (let i = 0; i <= 28; i++) { const x = -E + (i * 2 * E) / 28, w = Math.max(0.0004, 0.0008 + 0.026 * Math.sqrt(Math.max(0, 1 - (x / (R * 0.98)) ** 6))); sheet.push([[x, LEVEL, river(x) - w], [x, LEVEL, river(x) + w]]); } k.water = sheet;
    for (const x of BRIDGES) { const X = x * R; k.box(0xc9c4b6, 0.026, 0.006, 0.084, X, 0.0145, river(X)); for (const s of [-1, 1]) k.box(0xdad5c6, 0.0016, 0.004, 0.084, X + s * 0.0122, 0.0205, river(X)); for (const z of [-0.014, 0.014]) k.box(0x9b968a, 0.022, 0.0145, 0.006, X, 0, river(X) + z); }
  } else if (st.water === 'bay') {
    const E = R * 1.13, z0 = R * 0.8, a0 = Math.asin(z0 / E), pts: [number, number, number][] = []; for (let i = 0; i <= 10; i++) { const a = Math.PI - a0 - ((Math.PI - 2 * a0) * i) / 10; pts.push([Math.cos(a) * E, 0.0115, Math.sin(a) * E]); }
    k.water = Array.from({ length: 29 }, (_, i) => { const x = Math.cos(a0) * E * (i / 14 - 1) * 0.998; return [[x, LEVEL, z0], [x, LEVEL, Math.max(z0, Math.sqrt(Math.max(0, E * E - x * x)))]] as [V3, V3]; });
    k.face(WATER, pts); k.box(0xb8b3a6, Math.sqrt(E * E - z0 * z0) * 1.9, 0.006, 0.01, 0, 0.008, z0);
    for (const x of [-0.42, 0.18]) k.box(0xa39c8c, 0.012, 0.004, 0.05, x * R, 0.0115, z0 + 0.026);
    k.at(R * 0.12, R * 0.98, () => { k.box(0xf4f4f0, 0.034, 0.006, 0.011, 0, 0.012); k.box(0xe9e9e4, 0.014, 0.007, 0.008, -0.004, 0.018); }, 0.4);
  }
  // famous buildings first; everything else keeps clear of them
  for (const [s, from, x, z, room] of st.sights) {
    if (n < from) continue;
    yield;
    // a wide range or an island may stand on the edge; the rest within the walls
    const X = x * R, Z = z * R;
    const from0 = k.mark().b; k.at(X, Z, () => SIGHTS[s](k), 0, q, 0.008);
    if (scar && scar.ruin > 0.3) k.soot(from0, scar.mood === 'build' ? 0.75 : 0.42);   // it stands, but the fire was all round it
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
  /** The next clear place from a wish outwards, or none. */
  const clear = (x: number, z: number, need: number) => {
    for (let i = 0; i < 70; i++) { const a = i * 2.4, d = i * 0.009, X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if (Math.hypot(X, Z) < R * 0.97 - need && !inWater(X, Z, need + 0.012) && !free.some((f) => Math.hypot(f.x - X, f.z - Z) < f.r + need)) { free.push({ x: X, z: Z, r: need }); return { x: X, z: Z }; } }
    return null;
  };
  // the market: on the water if there is any, or towards the front of the town
  const square = n > 1 ? 0.062 : 0.048, fair = clear(-0.12 * R, st.water === 'bay' ? R * 0.8 - square - 0.03 : R * 0.6, square + 0.008);
  if (fair) k.at(fair.x, fair.z, () => market(k, square), 0, 1, 0.008);
  if (scar && scar.mood !== 'build' && scar.ruin > 0.2) { k.props = k.props.filter((p) => p.kind !== 'stall' && p.kind !== 'crate'); k.crowds = []; }   // nobody sells anything today; it is the first thing to come back
  for (const [i, c] of CIVIC.entries()) { if (n < c.from) continue; yield; const a = 2.2 + i * 2.1 + variant, at = clear(Math.sin(a) * R * 0.5, Math.cos(a) * R * 0.45, c.room); if (at) k.at(at.x, at.z, () => c.draw(k), 0, 1, 0.002); }
  // where the houses stand
  const lots: [number, number, number][] = [];
  if (st.lay === 'grid') {
    const c = 0.079, m = Math.ceil(R / c); for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) lots.push([i * c + (i > 0 ? AVENUE : 0) - AVENUE / 2, j * c + (j > 0 ? AVENUE : 0) - AVENUE / 2, 0]);   // two avenues cross in the middle
  } else if (st.lay === 'rings') {
    lots.push([0, 0, 0]); for (let ring = 1; ring * 0.078 < R; ring++) { const rad = ring * 0.078 + (ring > 1 ? AVENUE * 0.7 : 0), m = Math.floor((2 * Math.PI * rad) / 0.08); for (let i = 0; i < m; i++) { const a = (i * 2 * Math.PI) / m + ring * 0.4; lots.push([Math.sin(a) * rad, Math.cos(a) * rad, a]); } }
  } else {
    const m = Math.round((R / 0.0405) ** 2); for (let i = 0; i < m; i++) { const e = R * Math.sqrt((i + 0.4) / m), d = e < R * 0.5 ? e * 0.92 : e + AVENUE * 0.8, a = i * 2.39996 + variant * 2; lots.push([Math.sin(a) * d, Math.cos(a) * d, Math.round(r() * 3) * 0.25 - 0.35]); }
  }
  const built: { x: number; z: number; r: number }[] = [...free];
  // the lots from the worst hit to the spared ones: round two places where the bombs fell, with some luck
  const hash = (x: number, z: number) => { const v = Math.sin(x * 917.3 + z * 1371.7 + variant * 3.1) * 43758.5453; return v - Math.floor(v); };
  const hits: [number, number][] = [[(hash(1, 2) - 0.5) * 0.7 * R, (0.1 + hash(3, 4) * 0.3) * R], [(hash(5, 6) - 0.5) * R, -(0.1 + hash(7, 8) * 0.4) * R]];
  const order = new Map<string, number>(), name = (x: number, z: number) => x.toFixed(4) + z.toFixed(4); let worst = '';
  if (scar) { const l = lots.filter(([x, z]) => Math.hypot(x, z) < R * 0.98 - 0.012 && !inWater(x, z, 0.022) && !free.some((f) => Math.hypot(f.x - x, f.z - z) < f.r + 0.026)).map(([x, z]): [string, number] => [name(x, z), Math.min(...hits.map(([a, b]) => Math.hypot(a - x, b - z))) / R + hash(x, z) * 0.55]).sort((a, b) => a[1] - b[1]); l.forEach(([w], i) => order.set(w, i / l.length)); const [a, b] = hits[0]; worst = lots.filter(([x, z]) => order.has(name(x, z)) && z > -0.1 * R).sort((p, q) => Math.hypot(a - p[0], b - p[1]) - Math.hypot(a - q[0], b - q[1])).map(([x, z]) => name(x, z))[0] ?? l[0]?.[0] ?? ''; }
  const plumes: V3[] = [], cranes: V3[] = [], tall: V3[] = [];
  const dense = 0.8 + 0.2 * grow, nf = 0.42 + 0.58 * grow;
  for (const [x, z, ry] of lots) {
    yield;
    const d = Math.hypot(x, z);
    if (d > R * 0.98 - 0.012 || inWater(x, z, st.water === 'bay' ? 0.046 : 0.022) || free.some((f) => Math.hypot(f.x - x, f.z - z) < f.r + 0.026)) continue;
    if (st.water === 'river' && Math.abs(z - river(x)) < 0.105 && BRIDGES.some((b) => Math.abs(x - b * R) < 0.047)) continue;   // the way to a bridge
    built.push({ x, z, r: 0.0365 });
    const here = name(x, z), start = k.mark(), [fate, done] = scar ? fateOf(order.get(here) ?? 1, scar.ruin, scar.mood, hash(z, x), here === worst) : ['whole', 1] as const;
    if (r() > dense) { if (st.tree) { k.plate(0x6f9a4e, 0.06, 0.06, x, z, 0.0105, ry); for (let i = 0; i < 3; i++) k.tree(st.tree, x + (r() - 0.5) * 0.045, z + (r() - 0.5) * 0.045, 1.1); } if (fate === 'garden') { k.back(start); k.at(x, z, () => garden(k), 0, 1, 0.0115); } continue; }
    const mid = 1 - d / R, h = 0.07 + st.tall * up * nf * mid ** 1.25 * (0.5 + r() * 0.75);
    const kinds = mid > 0.42 - 0.12 * grow ? st.core : st.edge, kind = kinds[Math.floor(r() * kinds.length)];
    const roofed = kind === 'gable' || kind === 'tiled';
    k.plate(st.lot, 0.07, 0.066, x, z, 0.0122, ry).fine(() => k.box(0xb5b2a8, 0.0705, 0.0036, 0.0665, x, 0.0085, z, 0, { ry }));   // the pavement, with its kerb
    k.at(x, z, () => HOUSES[kind](k, h, roofed ? st.roofs ?? [0x7a4b3a, 0x5a5450] : st.walls), ry, 1, 0.0115);
    if (h > 0.26 && r() < 0.45) k.flag(x, h * (kind === 'office' ? 0.75 : 0.96), z, 0.7);
    if (fate === 'whole') continue;
    // the same lot after the war: what stood here is taken away, and the dice of the rest of the town stay as they fell
    const high = Math.min(h, k.height(start.b) - 0.0115), dice = k.rnd, hot = scar!.mood === 'burn', own = rng(Math.floor(hash(x, z) * 1e6)), wall = (roofed ? [0xd8cdb8, 0xe2d6bf] : st.walls)[Math.floor(hash(z, x + 1) * (roofed ? 2 : st.walls.length))];
    k.back(start); k.rnd = own;
    k.at(x, z, () => { if (fate === 'ruin') ruin(k, high, wall, hot); else if (fate === 'heap') heap(k, wall, hot); else if (fate === 'camp') camp(k); else if (fate === 'garden') garden(k); else if (site(k, high, wall, done)) tall.push([x, high * done, z]); }, ry, 1, 0.0115);
    if (fate === 'ruin' || fate === 'heap') plumes.push([x, 0.03, z]);
    k.rnd = dice;
  }
  if (scar && scar.ruin > 0.2) craters(k, hits.filter(([x, z]) => !inWater(x, z, 0.03)), 0.05, scar.mood === 'burn');
  // a crane over each of the tallest new houses, clear of one another
  for (const [x, y, z] of tall.sort((a, b) => b[1] - a[1])) { if (cranes.length > 1 || cranes.some((c) => Math.hypot(c[0] - x, c[2] - z) < 0.17)) continue; const h = y + 0.075; k.at(x - 0.031, z - 0.028, () => mast(k, h), 0, 1, 0.0115); cranes.push([x - 0.031, h + 0.0155, z - 0.028]); }
  // trees along the edge of the town
  const edge = Math.round((st.trees ?? 0) * (10 + 14 * grow));
  if (st.tree) for (let i = 0; i < edge; i++) { const a = i * 2.4 + 0.7, d = Math.max(R + 0.05, R * (1.05 + r() * 0.08)), x = Math.sin(a) * d, z = Math.cos(a) * d; if (!inWater(x, z, 0.012) && !free.some((f) => Math.hypot(f.x - x, f.z - z) < f.r * 0.8)) k.tree(st.tree, x, z, 0.62 + r() * 0.42); }
  // streets: once round the town, and through the middle of it
  yield;
  const find = streets(Math.max(R * 1.16, R + 0.05), built, (x, z) => inWater(x, z, 0.004) && !(st.water === 'river' && BRIDGES.some((b) => Math.abs(x - b * R) < 0.0085)));
  const O = R + 0.03, mid = AVENUE / 2 + 0.0395 - AVENUE / 2, on = (a: number): [number, number] => [Math.sin(a) * O, Math.cos(a) * O], ring = find.round(O), arc = ring ? null : find.part(O);
  const ways = n < 2 ? [] : st.lay === 'grid' ? [find.across([mid, O], [mid, -O]), find.across([-O, mid], [O, mid])] : [find.across(on(0.5), on(3.6)), n > 3 ? find.across(on(1.9), on(5.1)) : null];
  const over = (x: number, z: number) => { if (st.water !== 'river') return 0; const t = Math.max(0, Math.min(1, (0.066 - Math.abs(z - river(x))) / 0.026)); return 0.0108 * t * t * (3 - 2 * t); };   // up onto a bridge
  const road = [ring, arc, ...ways].flatMap((p) => (p ? [{ p: p.map(([x, z]): V3 => [x, over(x, z), z]), open: p !== ring }] : []));
  for (const [o, { p, open }] of road.entries()) {
    yield;
    const side = pave(k, p, 0.0102 + o * 0.0002, 1, open), m = p.length;
    for (let i = 0; i < m; i += 7) { const [u, v, x, z, y] = side[i], s = i % 2 ? 1 : -1; if (y > 0.0125) continue; k.prop('lamp', x + u * s * 0.0135, z + v * s * 0.0135, Math.atan2(-u * s, -v * s), 1, 0.009); }
    if (o === 0 && st.tree) for (let i = 3; i < m; i += 5) { const [u, v, x, z, y] = side[i], out = u * x + v * z > 0 ? 1 : -1; if (y < 0.0125 && !inWater(x + u * out * 0.021, z + v * out * 0.021, 0.008)) k.prop(st.tree === 'pine' || st.tree === 'palm' ? st.tree : 'tree', x + u * out * 0.021, z + v * out * 0.021, i, 1.3); }
  }
  yield; dress(k); yield;
  const whole = yield* shaped(k.all()), [body, wood] = parted(whole, k.body.wild.length), blocks = k.blocks;
  return { whole, body, wood, grove: k.grove, water: k.water, own: yield* shaped(k.own), close: folded(k.close, () => relief(blocks, onTouch())), triangles: (whole.attributes.position.array.length + k.own.pos.length) / 9, small: k.close.pos.length / 9, roads: road, props: k.props, crowds: k.crowds, r: R, cranes, plumes: plumes.filter((_, i) => i % Math.max(1, Math.ceil(plumes.length / 6)) === 0) };
}

/** Shapes of scarred towns: each is seen for a turn or two only, and given back once no town looks like that any more. */
const inUse = new Set<string>(); let arms: THREE.BufferGeometry | null = null;
const draw = (f: (k: CityKit) => void) => { const k = new CityKit(rng(3)); k.dusk = 1e-6; f(k); return k.body; };
export function forgetScars() {
  for (const [key, s] of shapes) if (key.split('|').length > 4 && !inUse.has(key)) { for (const g of [s.whole, s.body, s.wood, s.own, ...s.far, s.close?.shape]) g?.dispose(); shapes.delete(key); }
  inUse.clear();
}
const shapes = new Map<string, ReturnType<typeof buildCity> & { far: [THREE.BufferGeometry, THREE.BufferGeometry] }>();
const FAR = onTouch() ? 0.6 : 1.1;
/** A city of `n` in the style of its territory, in the owner's colour. */
export function* cityModel(style: StyleId, n: number, color: string, capital: boolean, seed: number, scar: TownScar | null = null, anim?: Animated) {
  const m = step(n), v = seed % VARIANTS, key = `${style}|${m}|${capital ? 1 : 0}|${v}` + (scar ? `|${scar.ruin}${scar.mood}` : '');
  let s = shapes.get(key);
  if (!s) { const b = yield* cityWork(style, m, capital, v, scar); s = { ...b, far: [yield* coarser(b.whole, 46), yield* coarser(b.own, 46)] }; shapes.set(key, s); }
  if (scar) inUse.add(key);
  const g = new THREE.Group(), [body, own] = cityMats(color);
  const near = new THREE.Group(), far = new THREE.Group(), lod = new THREE.LOD();
  const solid = [new THREE.Mesh(s.body, body), new THREE.Mesh(s.own, own)]; if (s.wood) { const w = new THREE.Mesh(s.wood, body); w.userData.wood = true; solid.push(w); }
  for (const m of solid) { m.userData.solid = true; m.castShadow = m.receiveShadow = true; }
  near.add(...solid); far.add(new THREE.Mesh(s.far[0], body), new THREE.Mesh(s.far[1], own));
  g.add(lod.addLevel(near), lod.addLevel(far, FAR)); g.userData.ground = STYLES[style].ground; g.userData.life = { small: s.close, grove: s.grove, water: s.water, shapes: [s.whole, s.own], room: cityRadius(m) * 1.16, roads: s.roads, props: s.props, crowds: s.crowds, s: 1, traffic: scar ? (scar.mood === 'build' ? 1 - 0.6 * scar.ruin : 0.12) : 1 } satisfies Lively;
  if (anim) {
    s.cranes.forEach(([x, y, z], i) => { const arm = new THREE.Mesh((arms ??= geometryOf(draw(jib))), body); arm.position.set(x, y, z); arm.rotation.y = i * 2.3 + 0.6; near.add(arm); anim.swing.push({ obj: arm, from: i * 2.3 + 0.6, ph: i * 1.7 }); });
    if (scar && scar.ruin && scar.mood !== 'build' || scar && scar.ruin > 0.5) s.plumes.forEach(([x, y, z], i) => { const hot = scar!.mood === 'burn'; if (!hot && i % 3) return; const o = new THREE.Object3D(); o.position.set(x, y, z); g.add(o); anim.smoke.push({ obj: o, steam: false, size: hot ? 0.13 : 0.07, rate: hot ? 2 : 0.7, thick: hot ? 0.55 : 0.2, due: Math.random(), far: hot }); });
  }
  return g;
}

const towns = new Map<StyleId, { houses: THREE.BufferGeometry[]; blocks: THREE.BufferGeometry[]; sights: { shape: THREE.BufferGeometry; room: number }[]; paint: THREE.Material }>();
/** The pieces a town on the battlefield is put together from: a few houses, a few taller blocks and the famous
 *  buildings of the place, one shape each to be drawn many times over. */
export function townPieces(id: StyleId) {
  let t = towns.get(id);
  if (t) return t;
  const st: CityStyle = STYLES[id];
  const one = (seed: number, draw: (k: CityKit) => void) => { const k = new CityKit(rng(seed)); draw(k); return geometryOf(k.all()); };
  const row = (kinds: CityStyle['core'], h: (i: number) => number, seed: number) => Array.from({ length: 6 }, (_, i) => { const kind = kinds[i % kinds.length], roofed = kind === 'gable' || kind === 'tiled'; return one(seed + i, (k) => HOUSES[kind](k, h(i), roofed ? st.roofs ?? [0x7a4b3a, 0x5a5450] : st.walls)); });
  t = {
    houses: row(st.edge, () => 0.08, 11), blocks: row(st.core, (i) => 0.12 + ((st.tall + 0.1) * (i % 4)) / 5, 71),
    sights: st.sights.slice(0, 3).map(([s, , , , room], i) => ({ shape: one(5 + i, (k) => SIGHTS[s](k)), room })), paint: cityMats('#fff')[0],
  };
  towns.set(id, t); return t;
}
