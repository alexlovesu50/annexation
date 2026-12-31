// Realism v2 §3.1: deterministic battlefields built from each territory's real geography.
// Pure and shared — the server (battle engine) and the client (rendering) build the exact same field.
import { TILES, isSea } from './map';
import realProfiles from './terrain-profiles.json';

export const FIELD_N = 96;          // cells per side
export const CELL_M = 125;          // metres per cell → 12 km square

export const Cover = { Water: 0, Open: 1, Farm: 2, Forest: 3, Urban: 4, Desert: 5, Wetland: 6, Snow: 7, Rock: 8, Road: 9 } as const;
export const COVER_NAME = ['water', 'open', 'farm', 'forest', 'urban', 'desert', 'wetland', 'snow', 'rock', 'road'] as const;
export type CoverName = (typeof COVER_NAME)[number];

/** Movement cost multiplier (1 = open ground, Infinity = impassable for ground units). */
export const MOVE_COST: Record<CoverName, number> = { water: Infinity, open: 1, farm: 1.2, forest: 2, urban: 1.6, desert: 1.3, wetland: 3, snow: 2.2, rock: 2.6, road: 0.6 };
/** Protection from fire, 0..1. */
export const COVER_VALUE: Record<CoverName, number> = { water: 0, open: 0, farm: 0.1, forest: 0.45, urban: 0.6, desert: 0, wetland: 0.15, snow: 0.05, rock: 0.35, road: 0 };

/** Real-world summary of a territory, from preprocessing (scripts/build-terrain.ts). */
export interface TerrainProfile {
  elev: number[];                                // 8×8 metres, row-major from the north-west corner
  cover: Partial<Record<CoverName, number>>;     // fractions of the land area
  coast?: number;                                // bearing toward the sea if the area touches it
  rough?: number;                                // std-dev of elevation within ~40 km (metres): local ruggedness the coarse grid smooths out
}

export interface Battlefield {
  tile: number;
  n: number;
  cell: number;
  height: Float32Array;     // metres, n×n
  cover: Uint8Array;        // Cover, n×n
  entry: { side: 'N' | 'E' | 'S' | 'W'; bearing: number } | null;
  cities: number;
  profile: 'data' | 'estimated';
}

// ---------- deterministic noise ----------
function hash32(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Smooth value noise in [0,1] with `oct` octaves. */
function fbm(seed: number, oct: number) {
  const perm = new Uint8Array(512), r = rng(seed);
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const val = (x: number, y: number) => perm[(perm[x & 255] + y) & 511] / 255;
  const s = (t: number) => t * t * (3 - 2 * t);
  const noise = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = s(x - xi), yf = s(y - yi);
    const a = val(xi, yi), b = val(xi + 1, yi), c = val(xi, yi + 1), d = val(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
  return (x: number, y: number) => {
    let sum = 0, amp = 1, f = 1, norm = 0;
    for (let o = 0; o < oct; o++) { sum += noise(x * f, y * f) * amp; norm += amp; amp *= 0.5; f *= 2; }
    return sum / norm;
  };
}

// ---------- profiles ----------
const latOf = (y: number) => 78 - y / 6;
const lonOf = (x: number) => -169 + x / 6;

/** Rough geography when no preprocessed data is available. Recognisable, not exact. */
export function estimateProfile(tile: number): TerrainProfile {
  const t = TILES[tile];
  const lat = latOf(t.y), alat = Math.abs(lat), lon = lonOf(t.x);
  const mountainous = t.mountains.length / Math.max(1, t.neighbors.length);
  const base = t.desolate && alat < 40 ? 400 : 150;
  const relief = 200 + mountainous * 2600;
  const r = rng(hash32('profile' + tile));
  const elev = Array.from({ length: 64 }, () => base + r() * relief);
  const cover: TerrainProfile['cover'] = {};
  if (alat > 66) Object.assign(cover, { snow: 0.6, open: 0.3, rock: 0.1 });
  else if (t.desolate && alat < 40) Object.assign(cover, { desert: 0.75, rock: 0.15, open: 0.1 });
  else if (t.desolate) Object.assign(cover, { open: 0.5, forest: 0.25, wetland: 0.15, rock: 0.1 });
  else if (alat < 15 && (lon < -35 || lon > 90 || (lon > 5 && lon < 35))) Object.assign(cover, { forest: 0.65, farm: 0.15, wetland: 0.1, open: 0.1 });
  else if (alat > 50) Object.assign(cover, { forest: 0.5, farm: 0.25, open: 0.15, wetland: 0.1 });
  else Object.assign(cover, { farm: 0.5, open: 0.2, forest: 0.25, wetland: 0.05 });
  if (mountainous > 0.3) { cover.rock = (cover.rock ?? 0) + 0.15; cover.forest = (cover.forest ?? 0) + 0.1; }
  const sea = t.neighbors.find((n) => isSea(n));
  return { elev, cover, coast: sea !== undefined ? bearing(t.x, t.y, TILES[sea].x, TILES[sea].y) : undefined };
}

function bearing(x0: number, y0: number, x1: number, y1: number) {
  return ((Math.atan2(x1 - x0, -(y1 - y0)) * 180) / Math.PI + 360) % 360;
}
const sideOf = (b: number): 'N' | 'E' | 'S' | 'W' => (['N', 'E', 'S', 'W'] as const)[Math.round(b / 90) % 4];

/** Which way the sea lies from a land area that touches it: where the attack comes from, if it comes over the sea; else
 *  to the side of the fighting rather than behind either army. */
function seaward(tile: number, from?: number): number | undefined {
  const t = TILES[tile], way = (n: number) => bearing(t.x, t.y, TILES[n].x, TILES[n].y), seas = t.neighbors.filter((n) => isSea(n));
  if (!seas.length) return undefined;
  if (from === undefined || from === tile) return way(seas[0]);
  if (isSea(from)) return way(from);
  const aside = (n: number) => Math.abs(Math.cos(((way(n) - way(from)) * Math.PI) / 180));
  return way(seas.reduce((a, b) => (aside(b) < aside(a) - 1e-9 ? b : a)));
}

let profiles: Record<number, TerrainProfile> = realProfiles as unknown as Record<number, TerrainProfile>;
/** Install preprocessed profiles (from public data or a bundled JSON). */
export function setTerrainProfiles(p: Record<number, TerrainProfile>) { profiles = p; cache.clear(); }
export const hasProfile = (tile: number) => !!profiles[tile];

// ---------- generator ----------
const cache = new Map<string, Battlefield>();

/**
 * Build the battlefield for a land territory. `from` is the tile the attack came from (sets the entry edge);
 * `cities` is how many cities stand there (urban blocks). `shore`: land by the sea has its coast on the field, with
 * room for the ships that take part (battles begun before 7.43 go on without it).
 */
export function generateBattlefield(tile: number, opts: { from?: number; cities?: number; shore?: boolean } = {}): Battlefield {
  const key = `${tile}|${opts.from ?? ''}|${opts.cities ?? 0}|${profiles[tile] ? 1 : 0}${opts.shore ? '|s' : ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (isSea(tile)) { const sea = seaField(tile, opts.from); cache.set(key, sea); return sea; }
  const prof = profiles[tile] ?? estimateProfile(tile);
  const n = FIELD_N, seed = hash32('field' + tile);
  const height = new Float32Array(n * n), cover = new Uint8Array(n * n);
  const detail = fbm(seed, 5), ridge = fbm(seed ^ 0x9e3779b9, 4), mix = fbm(seed ^ 0x85ebca6b, 4), wet = fbm(seed ^ 0xc2b2ae35, 3);

  // relief: bilinear macro grid + fractal detail scaled by local relief
  const E = prof.elev, en = Math.round(Math.sqrt(E.length));
  const minE = Math.min(...E), maxE = Math.max(...E), relief = Math.max(30, maxE - minE, (prof.rough ?? 0) * 2.2);
  const macro = (u: number, v: number) => {
    const x = u * (en - 1), y = v * (en - 1), x0 = Math.min(en - 2, Math.floor(x)), y0 = Math.min(en - 2, Math.floor(y));
    const fx = x - x0, fy = y - y0, at = (i: number, j: number) => E[j * en + i];
    return at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / (n - 1), v = j / (n - 1);
    const rd = 1 - Math.abs(ridge(u * 3, v * 3) * 2 - 1);
    height[j * n + i] = macro(u, v) + (detail(u * 6, v * 6) - 0.5) * relief * 0.6 + rd * rd * relief * 0.35;
  }

  // coast: sea fills the edge toward the water
  const seaMask = new Uint8Array(n * n);
  const coast = opts.shore ? seaward(tile, opts.from) : prof.coast, line = opts.shore ? 0.27 : 0.36;
  if (coast !== undefined) {
    const a = (coast * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const d = ((i / (n - 1) - 0.5) * dx + (j / (n - 1) - 0.5) * dy) + (detail(i / 12, j / 12) - 0.5) * 0.18;
      if (d > line) { seaMask[j * n + i] = 1; height[j * n + i] = Math.min(height[j * n + i], minE) - 5 - (d - line) * 120; }
      else if (opts.shore && d > line - 0.16) { const q = (d - line) / 0.16 + 1, h = height[j * n + i]; height[j * n + i] = h + (minE + 3 - h) * q * q; }   // the land comes down to the sea
    }
  }

  // river: follow the steepest descent from the highest edge cell
  const river = new Uint8Array(n * n);
  if ((prof.cover.wetland ?? 0) + (prof.cover.farm ?? 0) + (prof.cover.forest ?? 0) > 0.35 && rng(seed)() < 0.75) {
    let best = -Infinity, ci = 0, cj = 0;
    for (let k = 0; k < n; k++) for (const [i, j] of [[k, 0], [k, n - 1], [0, k], [n - 1, k]]) {
      const h = height[j * n + i] + rng(seed + k)() * relief * 0.2;
      if (h > best && !seaMask[j * n + i]) { best = h; ci = i; cj = j; }
    }
    const lr = rng(seed ^ 77);
    for (let step = 0; step < n * 3; step++) {
      river[cj * n + ci] = 1;
      if (ci > 0) river[cj * n + ci - 1] = 1;
      if (seaMask[cj * n + ci] || ci <= 0 || cj <= 0 || ci >= n - 1 || cj >= n - 1) { if (step > n / 3) break; }
      let ni = ci, nj = cj, nh = Infinity;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = ci + di, jj = cj + dj;
        if (ii < 0 || jj < 0 || ii >= n || jj >= n || river[jj * n + ii]) continue;
        const h = height[jj * n + ii] + lr() * relief * 0.04;
        if (h < nh) { nh = h; ni = ii; nj = jj; }
      }
      if (nh === Infinity) break;
      ci = ni; cj = nj;
    }
    for (let k = 0; k < n * n; k++) if (river[k]) height[k] -= 6;
  }

  // land cover: thresholds on noise so the area fractions match the profile
  const order: CoverName[] = ['forest', 'farm', 'open', 'desert', 'wetland', 'rock', 'snow'];
  const total = order.reduce((a, c) => a + (prof.cover[c] ?? 0), 0) || 1;
  const cuts: [CoverName, number][] = [];
  let acc = 0;
  // noise field biased so forest climbs the hills and farmland keeps to the flats; cut by quantiles so area shares match the data
  const mval = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) mval[j * n + i] = mix(i / 14, j / 14) * 0.85 + detail(i / 4, j / 4) * 0.15 - ((height[j * n + i] - minE) / relief) * 0.12;
  const sorted = Float32Array.from(mval).sort();
  for (const c of order) { acc += (prof.cover[c] ?? 0) / total; cuts.push([c, sorted[Math.min(sorted.length - 1, Math.floor(acc * (sorted.length - 1)))]]); }
  if (cuts.length) cuts[cuts.length - 1][1] = Infinity;
  const snowLine = Math.max(minE + relief * 0.82, 2600);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    if (seaMask[k] || river[k]) { cover[k] = Cover.Water; continue; }
    const h = height[k];
    const sx = i > 0 && i < n - 1 ? (height[k + 1] - height[k - 1]) / (2 * CELL_M) : 0;
    const sy = j > 0 && j < n - 1 ? (height[k + n] - height[k - n]) / (2 * CELL_M) : 0;
    const slope = Math.hypot(sx, sy);
    const m = mval[k];
    let c: CoverName = cuts.find(([, x]) => m <= x)?.[0] ?? 'open';
    if (c === 'wetland' && wet(i / 10, j / 10) < 0.45) c = 'open';
    if (slope > 0.5) c = 'rock';
    if (h > snowLine) c = 'snow';
    cover[k] = COVER_NAME.indexOf(c);
  }
  // riverbanks are wetter
  for (let k = 0; k < n * n; k++) if (river[k]) for (const d of [-n, n, -1, 1, -2, 2]) {
    const q = k + d;
    if (q >= 0 && q < n * n && cover[q] !== Cover.Water && wet(q % n / 6, Math.floor(q / n) / 6) > 0.62) cover[q] = Cover.Wetland;
  }

  // towns: one block cluster per city on the flattest dry ground near the middle, linked by roads
  const cities = Math.min(8, opts.cities ?? 0);
  const towns: [number, number][] = [];
  const tr = rng(seed ^ 0x1234);
  for (let c = 0; c < cities; c++) {
    let best = Infinity, bi = n / 2, bj = n / 2;
    for (let tries = 0; tries < 60; tries++) {
      const i = 10 + Math.floor(tr() * (n - 20)), j = 10 + Math.floor(tr() * (n - 20)), k = j * n + i;
      if (cover[k] === Cover.Water || cover[k] === Cover.Rock) continue;
      const flat = Math.abs(height[k + 1] - height[k - 1]) + Math.abs(height[k + n] - height[k - n]);
      const crowd = towns.some(([a, b]) => Math.hypot(a - i, b - j) < 14) ? 1e4 : 0;
      const score = flat + Math.hypot(i - n / 2, j - n / 2) * 0.6 + crowd;
      if (score < best) { best = score; bi = i; bj = j; }
    }
    towns.push([bi, bj]);
    const rad = 2 + Math.floor(tr() * 3);
    for (let dj = -rad; dj <= rad; dj++) for (let di = -rad; di <= rad; di++) {
      const i = bi + di, j = bj + dj;
      if (i < 0 || j < 0 || i >= n || j >= n || Math.hypot(di, dj) > rad + 0.3) continue;
      if (cover[j * n + i] !== Cover.Water) cover[j * n + i] = Cover.Urban;
    }
  }
  const road = (a: [number, number], b: [number, number]) => {
    let [i, j] = a;
    while (i !== b[0] || j !== b[1]) {
      if (Math.abs(b[0] - i) > Math.abs(b[1] - j)) i += Math.sign(b[0] - i); else j += Math.sign(b[1] - j);
      const k = j * n + i;
      if (cover[k] !== Cover.Urban && cover[k] !== Cover.Water) cover[k] = Cover.Road;
    }
  };
  for (let c = 1; c < towns.length; c++) road(towns[c - 1], towns[c]);

  // entry edge faces the attacker's origin
  let entry: Battlefield['entry'] = null;
  if (opts.from !== undefined && opts.from !== tile) {
    const t = TILES[tile], f = TILES[opts.from];
    const b = bearing(t.x, t.y, f.x, f.y);
    entry = { side: sideOf(b), bearing: b };
    if (towns.length) road(towns[0], entry.side === 'N' ? [towns[0][0], 0] : entry.side === 'S' ? [towns[0][0], n - 1] : entry.side === 'E' ? [n - 1, towns[0][1]] : [0, towns[0][1]]);
  }

  const field: Battlefield = { tile, n, cell: CELL_M, height, cover, entry, cities, profile: profiles[tile] ? 'data' : 'estimated' };
  cache.set(key, field);
  if (cache.size > 24) cache.delete(cache.keys().next().value!);
  return field;
}

/** Open water for a naval battle; a strip of coast along the edge facing the nearest land, if any. */
function seaField(tile: number, from?: number): Battlefield {
  const n = FIELD_N, seed = hash32('sea' + tile), t = TILES[tile];
  const height = new Float32Array(n * n).fill(-30), cover = new Uint8Array(n * n); // all Cover.Water
  const detail = fbm(seed, 4), land = t.neighbors.find((x) => !isSea(x));
  if (land !== undefined) {
    const a = (bearing(t.x, t.y, TILES[land].x, TILES[land].y) * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const d = (i / (n - 1) - 0.5) * dx + (j / (n - 1) - 0.5) * dy + (detail(i / 10, j / 10) - 0.5) * 0.16;
      if (d > 0.42) { const k = j * n + i; height[k] = 3 + (d - 0.42) * 260 + detail(i / 4, j / 4) * 25; cover[k] = detail(i / 6 + 9, j / 6) > 0.62 ? Cover.Forest : detail(i / 5, j / 5 + 4) > 0.7 ? Cover.Rock : Cover.Open; }
    }
  }
  let entry: Battlefield['entry'] = null;
  if (from !== undefined && from !== tile) { const b = bearing(t.x, t.y, TILES[from].x, TILES[from].y); entry = { side: sideOf(b), bearing: b }; }
  return { tile, n, cell: CELL_M, height, cover, entry, cities: 0, profile: 'estimated' };
}

/** Map a unit's in-territory position (realism v2 §1) to a battlefield cell. */
export function cellOfPos(pos: { u: number; v: number } | undefined, n = FIELD_N): [number, number] {
  const u = pos?.u ?? 0.5, v = pos?.v ?? 0.5;
  return [Math.max(0, Math.min(n - 1, Math.round(u * (n - 1)))), Math.max(0, Math.min(n - 1, Math.round(v * (n - 1))))];
}
