// Preprocess real geography into compact per-territory profiles used by the battlefield generator.
//   .data/world_elevation.png   – CC BY-SA 4.0 height map (Avsa, from NASA Blue Marble topography + GEBCO bathymetry)
//   public/assets/earth/color.jpg – NASA Blue Marble (public domain), used for land cover
// Output: src/shared/terrain-profiles.json
// Usage: npx tsx scripts/build-terrain.ts
import fs from 'node:fs';
import zlib from 'node:zlib';
import jpeg from 'jpeg-js';
import { TILES } from '../src/shared/map';
import type { CoverName, TerrainProfile } from '../src/shared/battlefield';

const ELEV_PNG = '.data/world_elevation.png';
const COLOR_JPG = 'public/assets/earth/color.jpg';
const OUT = 'src/shared/terrain-profiles.json';

// ---------- streaming PNG decode, keeping one 8-bit channel ----------
function decodeGrayPng(file: string) {
  const buf = fs.readFileSync(file);
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), depth = buf[24], ctype = buf[25];
  if (depth !== 8 || buf[28] !== 0) throw new Error('need 8-bit non-interlaced PNG');
  const bpp = ({ 0: 1, 2: 3, 4: 2, 6: 4 } as Record<number, number>)[ctype];
  const idat: Buffer[] = [];
  for (let p = 8; p < buf.length;) {
    const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8);
    if (type === 'IDAT') idat.push(buf.subarray(p + 8, p + 8 + len));
    p += 12 + len;
  }
  const out = new Uint8Array(w * h);
  const stride = w * bpp;
  let prev = new Uint8Array(stride), cur = new Uint8Array(stride), row = 0, filled = -1, filter = 0;
  const inflate = zlib.inflateSync(Buffer.concat(idat), { chunkSize: 1 << 24 });
  for (let off = 0; row < h; row++) {
    filter = inflate[off++];
    cur.set(inflate.subarray(off, off + stride)); off += stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let x = cur[i];
      if (filter === 1) x += a; else if (filter === 2) x += b; else if (filter === 3) x += (a + b) >> 1;
      else if (filter === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); x += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = x & 255;
    }
    for (let x = 0; x < w; x++) out[row * w + x] = cur[x * bpp];
    [prev, cur] = [cur, prev];
    filled = row;
  }
  void filled;
  return { w, h, data: out };
}

console.time('elevation');
const E = decodeGrayPng(ELEV_PNG);
console.timeEnd('elevation');
const SEA = 0x8f / 255;
/** Grey value → metres: topography screen-blended over #8f8f8f (0…6400 m), bathymetry multiplied (0…−8000 m). */
const metres = (v: number) => {
  const f = v / 255;
  if (f >= SEA) return ((1 - (1 - f) / (1 - SEA)) * 6400);
  return -(1 - f / SEA) * 8000;
};
const elevAt = (lon: number, lat: number) => {
  const x = ((lon + 180) / 360) * E.w - 0.5, y = ((90 - lat) / 180) * E.h - 0.5;
  const x0 = Math.floor(x), y0 = Math.max(0, Math.min(E.h - 2, Math.floor(y))), fx = x - x0, fy = y - y0;
  const at = (i: number, j: number) => metres(E.data[j * E.w + ((i % E.w) + E.w) % E.w]);
  return at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
};

console.time('color');
const C = jpeg.decode(fs.readFileSync(COLOR_JPG), { useTArray: true, maxMemoryUsageInMB: 1024 });
console.timeEnd('color');
/** Blue Marble pixel → land-cover class (null = water). */
function classify(r: number, g: number, b: number): CoverName | null {
  // calibrated on sampled Blue Marble pixels (forest ≈ 45,62,15 · farmland ≈ 68,86,30 · steppe ≈ 155,132,90 · sand ≈ 245,225,170)
  const lum = 0.3 * r + 0.59 * g + 0.11 * b, sat = Math.max(r, g, b) - Math.min(r, g, b);
  if (b > g && b > r + 10) return null;
  if (lum > 200 && b >= r - 10) return 'snow';
  if (sat < 20 && lum >= 90) return 'rock';
  if (lum > 170 && r > b + 25) return 'desert';
  if (r > g * 1.35 && lum > 85) return 'desert';
  if (g > r) return lum + 40 * (r / g) < 92 ? 'forest' : 'farm';
  return lum < 60 ? 'forest' : 'open';
}

// ---------- territory geometry ----------
const lonOf = (x: number) => -169 + x / 6, latOf = (y: number) => 78 - y / 6;
const mapX = (lon: number) => (lon + 169) * 6, mapY = (lat: number) => (78 - lat) * 6;
function rings(path: string) {
  return path.split('M').filter(Boolean).map((part) => part.replace(/Z/g, '').split('L').map((p) => p.split(',').map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite)) as [number, number][]);
}
function inside(rs: [number, number][][], x: number, y: number) {
  let c = false;
  for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const KM_PER_DEG = 111.32;

const profiles: Record<number, TerrainProfile & { rough: number }> = {};
for (const t of TILES) {
  if (t.kind !== 'land') continue;
  const lon0 = lonOf(t.x), lat0 = latOf(t.y), cosL = Math.max(0.15, Math.cos((lat0 * Math.PI) / 180));
  // 12 km battle box at the territory's anchor, 8×8 samples
  const half = 6 / KM_PER_DEG;
  const elev: number[] = [];
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const lat = lat0 + half - (j / 7) * 2 * half, lon = lon0 - half / cosL + (i / 7) * 2 * half / cosL;
    elev.push(Math.round(elevAt(lon, lat)));
  }
  // regional ruggedness: spread of elevation within 40 km, which the coarse data smooths out locally
  const reg: number[] = [];
  for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++) reg.push(elevAt(lon0 + (i * 4 / KM_PER_DEG) / cosL, lat0 + (j * 4) / KM_PER_DEG));
  const mean = reg.reduce((a, x) => a + x, 0) / reg.length;
  const rough = Math.round(Math.sqrt(reg.reduce((a, x) => a + (x - mean) ** 2, 0) / reg.length));
  // coast: direction of sea cells within 8 km of the box edge
  let sx = 0, sy = 0, seaN = 0;
  for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
    if (Math.hypot(i, j) > 6.5) continue;
    if (elevAt(lon0 + (i * 1.6 / KM_PER_DEG) / cosL, lat0 + (j * 1.6) / KM_PER_DEG) < -2) { sx += i; sy += j; seaN++; }
  }
  const coast = seaN >= 3 && Math.hypot(sx, sy) > 0 ? Math.round(((Math.atan2(sx, sy) * 180) / Math.PI + 360) % 360) : undefined;
  // land cover: territory pixels near the anchor, closer ones weigh more
  const rs = rings(t.path);
  const tally: Partial<Record<CoverName, number>> = {};
  let total = 0;
  const R = 350; // km
  const dLat = R / KM_PER_DEG, dLon = dLat / cosL;
  const px0 = Math.floor(((lon0 - dLon + 180) / 360) * C.width), px1 = Math.ceil(((lon0 + dLon + 180) / 360) * C.width);
  const py0 = Math.max(0, Math.floor(((90 - lat0 - dLat) / 180) * C.height)), py1 = Math.min(C.height - 1, Math.ceil(((90 - lat0 + dLat) / 180) * C.height));
  for (let py = py0; py <= py1; py++) for (let pxr = px0; pxr <= px1; pxr++) {
    const px = ((pxr % C.width) + C.width) % C.width;
    const lon = ((pxr + 0.5) / C.width) * 360 - 180, lat = 90 - ((py + 0.5) / C.height) * 180;
    if (!inside(rs, mapX(lon), mapY(lat))) continue;
    const d = Math.hypot((lon - lon0) * cosL, lat - lat0) * KM_PER_DEG;
    if (d > R) continue;
    const k = (py * C.width + px) * 4;
    const c = classify(C.data[k], C.data[k + 1], C.data[k + 2]);
    if (!c) continue;
    const wgt = 1 / (1 + d / 60);
    tally[c] = (tally[c] ?? 0) + wgt; total += wgt;
  }
  const cover: Partial<Record<CoverName, number>> = {};
  if (total > 0) for (const [k, v] of Object.entries(tally)) if (v / total >= 0.02) cover[k as CoverName] = Math.round((v / total) * 100) / 100;
  // flat lowlands with vegetation hold some wetland; snow above the snow line
  const lowFlat = mean < 60 && rough < 40;
  if (lowFlat && (cover.forest ?? 0) + (cover.farm ?? 0) > 0.4) cover.wetland = Math.round(((cover.wetland ?? 0) + 0.08) * 100) / 100;
  profiles[t.id] = { elev, cover, rough, ...(coast !== undefined ? { coast } : {}) };
}
fs.writeFileSync(OUT, JSON.stringify(profiles));
console.log(`${Object.keys(profiles).length} profiles → ${OUT} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
for (const re of [/Egypt/, /Brazil — North/, /Nepal|India — North|China — Southwest/, /Greenland/, /Netherlands|Belgium/, /Russia — Central|Siberia/, /United States.*Midwest|Iowa|Kansas/, /Australia — Central|Australia — West/]) {
  const t = TILES.find((x) => x.kind === 'land' && re.test(x.name));
  if (!t) continue;
  const p = profiles[t.id];
  console.log(t.name.padEnd(28), 'elev', Math.min(...p.elev), '…', Math.max(...p.elev), 'rough', p.rough, p.coast !== undefined ? `coast ${p.coast}°` : '', JSON.stringify(p.cover));
}
