// Generates src/shared/mapdata.json: territories based on real countries.
// Big countries are split into regions (k-means + Voronoi), oceans into Voronoi sea zones.
// Each land territory gets a size class (city capacity), a deposit type and a richness.
// Run: npm run gen:map
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';
import { geoEquirectangular, geoPath } from 'd3-geo';
import { Delaunay } from 'd3-delaunay';
import pc from 'polygon-clipping';
import type { MapData, MapTile, SizeClass, SourceKey } from '../src/shared/types';

type Pt = [number, number];
type Ring = Pt[];
type Poly = Ring[];
type Multi = Poly[];

const require = createRequire(import.meta.url);
const countries = JSON.parse(readFileSync(require.resolve('world-atlas/countries-110m.json'), 'utf8'));
const features: any[] = (feature(countries, countries.objects.countries) as any).features;

// ---------- projection (equirectangular pixel space, cut at the Bering strait) ----------
const K = 6; // px per degree
const LON0 = -169, LAT_TOP = 78, LAT_BOT = -57;
const W = 360 * K, H = (LAT_TOP - LAT_BOT) * K;
const proj = geoEquirectangular().rotate([-(LON0 + 180), 0]).scale((K * 180) / Math.PI)
  .translate([W / 2, LAT_TOP * K]).clipExtent([[0, 0], [W, H]]);
const toPath = geoPath(proj);
const lonOf = (x: number) => ((x / K + LON0 + 540) % 360) - 180;
const latOf = (y: number) => LAT_TOP - y / K;
const TARGET_LAND = 230;

// deterministic rng
let seed = 1337;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- geometry helpers ----------
function parsePath(d: string): Ring[] {
  const rings: Ring[] = [];
  for (const part of d.split('M').filter(Boolean)) {
    const pts = part.replace(/Z/g, '').split('L').map((p) => p.split(',').map(Number) as Pt).filter((p) => p.length === 2 && p.every(Number.isFinite));
    if (pts.length >= 3) rings.push(pts);
  }
  return rings;
}
const ringArea = (r: Ring) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a / 2); };
const polyArea = (p: Poly) => ringArea(p[0]) - p.slice(1).reduce((s, h) => s + ringArea(h), 0);
const multiArea = (m: Multi) => m.reduce((s, p) => s + polyArea(p), 0);
function inRing(pt: Pt, r: Ring) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inPoly = (pt: Pt, p: Poly) => inRing(pt, p[0]) && !p.slice(1).some((h) => inRing(pt, h));
const inMulti = (pt: Pt, m: Multi) => m.some((p) => inPoly(pt, p));
function bbox(m: Multi) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of m) for (const [x, y] of p[0]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1 };
}
function centroid(m: Multi): Pt {
  let cx = 0, cy = 0, a = 0;
  for (const p of m) for (const r of [p[0]]) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
      cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f; a += f;
    }
  }
  return a ? [cx / (3 * a), cy / (3 * a)] : m[0][0][0];
}
function samplePoints(m: Multi, n: number): Pt[] {
  const b = bbox(m);
  const out: Pt[] = [];
  for (let tries = 0; out.length < n && tries < n * 200; tries++) {
    const p: Pt = [b.x0 + rnd() * (b.x1 - b.x0), b.y0 + rnd() * (b.y1 - b.y0)];
    if (inMulti(p, m)) out.push(p);
  }
  return out;
}
function segDist(p: Pt, a: Pt, b: Pt) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
/** Interior point far from the edges of the largest polygon (cheap pole of inaccessibility). */
function labelPoint(m: Multi): Pt {
  const big = [...m].sort((a, b) => polyArea(b) - polyArea(a))[0];
  const b = bbox([big]);
  let best: Pt = centroid([big]), bestD = inPoly(best, big) ? 0.001 : -1;
  const N = 24;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const p: Pt = [b.x0 + ((b.x1 - b.x0) * i) / N, b.y0 + ((b.y1 - b.y0) * j) / N];
    if (!inPoly(p, big)) continue;
    let d = Infinity;
    for (const r of big) for (let k = 0, l = r.length - 1; k < r.length; l = k++) d = Math.min(d, segDist(p, r[l], r[k]));
    if (d > bestD) { bestD = d; best = p; }
  }
  return best;
}
const key = (p: Pt) => `${Math.round((p[0] >= W - 0.01 ? 0 : p[0]) * 20)},${Math.round(p[1] * 20)}`;

function kmeans(m: Multi, k: number): Pt[] {
  const pts = samplePoints(m, Math.max(200, k * 80));
  let seeds = pts.slice(0, k).map((p) => [...p] as Pt);
  // spread initial seeds (farthest point)
  seeds = [pts[0]];
  while (seeds.length < k) {
    let far = pts[0], fd = -1;
    for (const p of pts) { const d = Math.min(...seeds.map((s) => Math.hypot(s[0] - p[0], s[1] - p[1]))); if (d > fd) { fd = d; far = p; } }
    seeds.push(far);
  }
  for (let it = 0; it < 12; it++) {
    const sx = new Array(k).fill(0), sy = new Array(k).fill(0), n = new Array(k).fill(0);
    for (const p of pts) {
      let bi = 0, bd = Infinity;
      seeds.forEach((s, i) => { const d = (s[0] - p[0]) ** 2 + (s[1] - p[1]) ** 2; if (d < bd) { bd = d; bi = i; } });
      sx[bi] += p[0]; sy[bi] += p[1]; n[bi]++;
    }
    seeds = seeds.map((s, i) => (n[i] ? [sx[i] / n[i], sy[i] / n[i]] : s));
  }
  return seeds;
}

function voronoiSplit(m: Multi, seeds: Pt[], bounds: [number, number, number, number]): Poly[] {
  if (seeds.length === 1) return m;
  const vor = Delaunay.from(seeds).voronoi(bounds);
  const out: Poly[] = [];
  seeds.forEach((_, i) => {
    const cell = vor.cellPolygon(i) as unknown as Ring;
    if (!cell) return;
    const res = pc.intersection([cell] as any, m as any) as unknown as Multi;
    out.push(...res);
  });
  return out;
}

// ---------- land ----------
const SHORT: Record<string, string> = {
  'United States of America': 'USA', 'Dem. Rep. Congo': 'DR Congo', 'Central African Rep.': 'C. African Rep.',
  'Bosnia and Herz.': 'Bosnia', 'Dominican Rep.': 'Dominican Rep.', 'United Kingdom': 'UK', 'S. Sudan': 'South Sudan',
  'Eq. Guinea': 'Eq. Guinea', 'Solomon Is.': 'Solomon Is.', 'Falkland Is.': 'Falklands', 'Fr. S. Antarctic Lands': 'Kerguelen',
  'W. Sahara': 'W. Sahara', "Côte d'Ivoire": 'Ivory Coast', 'Timor-Leste': 'East Timor', 'N. Cyprus': 'N. Cyprus',
};

interface Piece { kind: 'land' | 'sea'; country: string; geom: Multi; area: number; dead?: boolean }
const pieces: Piece[] = [];

const countryGeoms: { name: string; geom: Multi }[] = [];
for (const f of features) {
  const name = f.properties?.name as string;
  if (!name || name === 'Antarctica') continue;
  const d = toPath(f);
  if (!d) continue;
  const rings = parsePath(d);
  if (!rings.length) continue;
  const geom = (pc.xor as any)(...rings.map((r) => [r])) as Multi;
  if (geom.length) countryGeoms.push({ name: SHORT[name] ?? name, geom });
}
const landUnion = (pc.union as any)(...countryGeoms.map((c) => c.geom)) as Multi;
const totalLand = multiArea(landUnion);
const At = totalLand / TARGET_LAND;

for (const c of countryGeoms) {
  for (const part of c.geom) {
    const a = polyArea(part);
    // split only big landmasses, into regions of ~2.2x the average so sizes vary (S..XL)
    const k = a >= 3 * At ? Math.round(a / (2.2 * At)) : 1;
    const polys = k > 1 ? voronoiSplit([part], kmeans([part], k), [0, 0, W, H]) : [part];
    for (const p of polys) pieces.push({ kind: 'land', country: c.name, geom: [p], area: polyArea(p) });
  }
}

// ---------- sea ----------
const ocean = pc.difference([[[0, 0], [W, 0], [W, H], [0, H], [0, 0]]] as any, landUnion as any) as unknown as Multi;
const As = At * 2.4;
const sp = Math.sqrt(As);
const seaSeeds: Pt[] = [];
for (let gy = 0; gy * sp < H; gy++) for (let gx = 0; gx * sp < W; gx++) {
  const p: Pt = [(gx + 0.5 + (rnd() - 0.5) * 0.5) * sp, (gy + 0.5 + (rnd() - 0.5) * 0.5) * sp];
  if (p[0] < W && p[1] < H && inMulti(p, ocean)) seaSeeds.push(p);
}
const inlandSeas: [number, number][] = [
  [4, 39], [17, 36], [27, 34.5], [15, 43], [34, 43.5], [51, 42], [50.5, 38.5], [19, 57], [21, 61.5], [38, 20], [51, 27], [-86, 60], [-90, 25],
  [135, 40], [148, 53], [122, 37], [3, 56], [-3, 46], [-80, 26], [-64, 15], [120, 13], [112, 14], [128, 33], [-170 + 360, 60],
];
for (const [lon, lat] of inlandSeas) {
  const p = proj([lon, lat]) as Pt;
  if (p && inMulti(p, ocean) && !seaSeeds.some((s) => Math.hypot(s[0] - p[0], s[1] - p[1]) < sp * 0.45)) seaSeeds.push(p);
}
for (const p of voronoiSplit(ocean, seaSeeds, [0, 0, W, H])) pieces.push({ kind: 'sea', country: '', geom: [p], area: polyArea(p) });

// ---------- merge slivers ----------
function vertexOwners() {
  const map = new Map<string, Set<number>>();
  pieces.forEach((pc0, i) => {
    if (pc0.dead) return;
    for (const poly of pc0.geom) for (const ring of poly) for (const pt of ring) {
      const k = key(pt);
      if (!map.has(k)) map.set(k, new Set());
      map.get(k)!.add(i);
    }
  });
  return map;
}
function sharedCounts(map: Map<string, Set<number>>, i: number) {
  const counts = new Map<number, number>();
  for (const poly of pieces[i].geom) for (const ring of poly) for (const pt of ring) {
    for (const j of map.get(key(pt)) ?? []) if (j !== i) counts.set(j, (counts.get(j) ?? 0) + 1);
  }
  return counts;
}
function mergeSmall(kind: 'land' | 'sea', minArea: number) {
  const map = vertexOwners();
  const order = pieces.map((p, i) => i).filter((i) => pieces[i].kind === kind && !pieces[i].dead && pieces[i].area < minArea)
    .sort((a, b) => pieces[a].area - pieces[b].area);
  for (const i of order) {
    const p = pieces[i];
    if (p.dead || p.area >= minArea) continue;
    const counts = sharedCounts(map, i);
    let target = -1, best = 1;
    for (const [j, n] of counts) {
      const q = pieces[j];
      if (q.dead || q.kind !== kind || (kind === 'land' && q.country !== p.country)) continue;
      if (n > best) { best = n; target = j; }
    }
    if (target < 0 && kind === 'land') {
      // same-country piece nearby (islands close to the mainland)
      const c = centroid(p.geom);
      let bd = 12 * K;
      pieces.forEach((q, j) => {
        if (j === i || q.dead || q.kind !== 'land' || q.country !== p.country) return;
        const d = Math.hypot(...(centroid(q.geom).map((v, t) => v - c[t]) as Pt));
        if (d < bd) { bd = d; target = j; }
      });
    }
    if (target < 0) {
      if (kind === 'sea' || p.area < At * 0.01) p.dead = true; // isolated speck
      continue;
    }
    const q = pieces[target];
    q.geom = pc.union(q.geom as any, p.geom as any) as unknown as Multi;
    q.area = multiArea(q.geom);
    p.dead = true;
    for (const poly of p.geom) for (const ring of poly) for (const pt of ring) {
      const s = map.get(key(pt)); if (s) { s.delete(i); s.add(target); }
    }
  }
}
mergeSmall('land', At * 0.12);
mergeSmall('sea', As * 0.18);

const live = pieces.filter((p) => !p.dead);
// land first, then sea
live.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'land' ? -1 : 1));

// ---------- adjacency ----------
const vmap = new Map<string, Set<number>>();
live.forEach((p, i) => { for (const poly of p.geom) for (const ring of poly) for (const pt of ring) { const k = key(pt); if (!vmap.has(k)) vmap.set(k, new Set()); vmap.get(k)!.add(i); } });
const shared = new Map<string, Pt[]>();
for (const [k, owners] of vmap) {
  const list = [...owners];
  if (list.length < 2) continue;
  const [x, y] = k.split(',').map((v) => Number(v) / 20);
  for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const pk = `${Math.min(list[a], list[b])}-${Math.max(list[a], list[b])}`;
    if (!shared.has(pk)) shared.set(pk, []);
    shared.get(pk)!.push([x, y]);
  }
}
const neighbors = live.map(() => new Set<number>());
const borderPts = new Map<string, Pt[]>();
for (const [pk, pts] of shared) {
  if (pts.length < 2) continue;
  const [a, b] = pk.split('-').map(Number);
  neighbors[a].add(b); neighbors[b].add(a);
  borderPts.set(pk, pts);
}
// east-west wrap: tiles touching x=0 and x=W with overlapping latitude
const edgeRange = (p: Piece, side: 'L' | 'R') => {
  const ys = p.geom.flatMap((poly) => poly[0]).filter(([x]) => (side === 'L' ? x < 0.05 : x > W - 0.05)).map(([, y]) => y);
  return ys.length >= 2 ? [Math.min(...ys), Math.max(...ys)] : null;
};
live.forEach((a, i) => {
  const ra = edgeRange(a, 'R');
  if (!ra) return;
  live.forEach((b, j) => {
    const lb = edgeRange(b, 'L');
    if (!lb || a.kind !== b.kind) return;
    if (Math.min(ra[1], lb[1]) - Math.max(ra[0], lb[0]) > 1) { neighbors[i].add(j); neighbors[j].add(i); }
  });
});

// ---------- attributes ----------
const deserts: [number, number, number, number][] = [
  [16, 31, -15, 33], [15, 30, 38, 56], [38, 46, 92, 112], [-31, -19, 119, 142], [36, 44, 56, 66], [-27, -18, 15, 24], [25, 33, 55, 70],
];
const ranges: [number, number, number, number][] = [
  [26, 40, 66, 100], [43, 48.5, 4, 17], [33, 62, -128, -104], [-45, 10, -80, -63], [48, 66, 52, 64], [39, 45, 38, 50], [30, 40, 44, 60],
  [40, 52, 72, 92], [-45, -35, 168, 179],
];
const inBox = (lat: number, lon: number, b: number[]) => lat >= b[0] && lat <= b[1] && lon >= b[2] && lon <= b[3];

const HOT: [SourceKey, number, number, number][] = [
  // type, lon, lat, radius(deg)
  ['oil', 50, 27, 13], ['oil', 50, 40, 8], ['oil', 72, 61, 12], ['oil', -97, 30, 8], ['oil', -66, 8, 7], ['oil', 6, 5, 6], ['oil', 18, 28, 9],
  ['oil', 3, 58, 6], ['oil', -114, 56, 8], ['oil', -150, 69, 8], ['oil', 55, 46, 8], ['oil', 5, 30, 8], ['oil', 110, -2, 8], ['oil', -93, 19, 6], ['oil', 13, -10, 6],
  ['iron', 118, -22, 11], ['iron', -44, -19, 8], ['iron', -50, -6, 7], ['iron', 33, 48, 6], ['iron', 37, 51, 6], ['iron', 20, 67, 7], ['iron', 118, 40, 9],
  ['iron', 85, 21, 8], ['iron', -92, 47, 8], ['iron', -66, 53, 8], ['iron', 60, 57, 9], ['iron', 24, -27, 8], ['iron', 68, 52, 7], ['iron', 7, 51, 4], ['iron', 105, 60, 10],
  ['grain', -95, 41, 13], ['grain', -105, 51, 9], ['grain', 32, 49, 8], ['grain', 42, 51, 9], ['grain', 2, 47, 7], ['grain', -62, -34, 9], ['grain', 78, 28, 10],
  ['grain', 115, 35, 10], ['grain', 102, 15, 8], ['grain', 31, 28, 4], ['grain', 146, -34, 8], ['grain', -55, -13, 9], ['grain', 71, 30, 6], ['grain', 17, 52, 7], ['grain', 90, 24, 5],
];

function sizeOf(rel: number): SizeClass { return rel < 0.5 ? 'S' : rel < 1.1 ? 'M' : rel < 2 ? 'L' : 'XL'; }
const CAP: Record<SizeClass, number> = { S: 2, M: 4, L: 6, XL: 8 };

const fmt = (m: Multi) => m.map((poly) => poly.map((r) => 'M' + r.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L') + 'Z').join('')).join('');

const tiles: MapTile[] = live.map((p, id) => {
  const [x, y] = labelPoint(p.geom);
  const lon = lonOf(x), lat = latOf(y);
  const rel = p.area / At;
  const size = sizeOf(rel);
  const t: MapTile = {
    id, x: +x.toFixed(1), y: +y.toFixed(1), kind: p.kind, desolate: false, name: p.country, country: p.country || undefined,
    path: fmt(p.geom), area: +rel.toFixed(2), size, cap: CAP[size], neighbors: [...neighbors[id]].sort((a, b) => a - b), mountains: [],
  };
  if (p.kind === 'land') {
    t.desolate = lat > 62 || lat < -50 || p.country === 'Greenland' || deserts.some((b) => inBox(lat, lon, b));
    if (t.desolate) t.cap = 1;
    let bestType: SourceKey | null = null, bestScore = 0;
    for (const [type, hl, ht, r] of HOT) {
      const dl = Math.min(Math.abs(lon - hl), 360 - Math.abs(lon - hl));
      const sc = 1 - Math.hypot(dl * Math.cos((lat * Math.PI) / 180), lat - ht) / r;
      if (sc > bestScore) { bestScore = sc; bestType = type; }
    }
    if (bestType) {
      t.deposit = bestType;
      t.richness = Math.min(3, 1 + Math.round(bestScore * 2.4));
    } else {
      const desert = deserts.some((b) => inBox(lat, lon, b));
      t.deposit = desert ? (rnd() < 0.6 ? 'oil' : 'iron') : Math.abs(lat) < 52 ? (rnd() < 0.65 ? 'grain' : rnd() < 0.5 ? 'iron' : 'oil') : (rnd() < 0.6 ? 'iron' : 'oil');
      t.richness = 1;
    }
  }
  return t;
});

// mountains on land borders inside range boxes
const mountainMarks: { x: number; y: number }[] = [];
for (const [pk, pts] of borderPts) {
  const [a, b] = pk.split('-').map(Number);
  if (tiles[a].kind !== 'land' || tiles[b].kind !== 'land') continue;
  const mid = pts[Math.floor(pts.length / 2)];
  const lat = latOf(mid[1]), lon = lonOf(mid[0]);
  if (!ranges.some((bx) => inBox(lat, lon, bx))) continue;
  if (((a * 73856093) ^ (b * 19349663)) % 100 > 75) continue;
  tiles[a].mountains.push(b); tiles[b].mountains.push(a);
  mountainMarks.push({ x: +mid[0].toFixed(1), y: +mid[1].toFixed(1) });
}

// ---------- names ----------
const byCountry = new Map<string, MapTile[]>();
for (const t of tiles) if (t.kind === 'land') { if (!byCountry.has(t.name)) byCountry.set(t.name, []); byCountry.get(t.name)!.push(t); }
const WINDS = ['East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest', 'North', 'Northeast'];
for (const [name, list] of byCountry) {
  if (list.length === 1) continue;
  const xs = list.map((t) => t.x), ys = list.map((t) => t.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const hw = (Math.max(...xs) - Math.min(...xs)) / 2 || 1, hh = (Math.max(...ys) - Math.min(...ys)) / 2 || 1;
  const used = new Map<string, number>();
  for (const t of list) {
    const dx = (t.x - cx) / hw, dy = (t.y - cy) / hh;
    let suffix = Math.hypot(dx, dy) < 0.35 ? 'Central' : WINDS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
    const n = (used.get(suffix) ?? 0) + 1;
    used.set(suffix, n);
    if (n > 1) suffix += ` ${n}`;
    t.name = `${name} — ${suffix}`;
  }
}
function seaName(lon: number, lat: number) {
  const z: [string, number, number, number, number][] = [
    ['Mediterranean', 30, 46, -6, 37], ['Black Sea', 40, 47.5, 27, 42], ['Caspian Sea', 36, 48, 46, 56], ['Baltic Sea', 53, 66, 9, 31],
    ['North Sea', 50, 62, -5, 9], ['Red Sea', 12, 30, 32, 44], ['Persian Gulf', 23, 31, 47, 57], ['Hudson Bay', 51, 66, -96, -76],
    ['Gulf of Mexico', 18, 31, -98, -80], ['Caribbean', 8, 22, -88, -60], ['Sea of Japan', 33, 52, 127, 142], ['Sea of Okhotsk', 44, 62, 135, 160],
    ['South China Sea', 0, 24, 99, 121], ['Bay of Bengal', 5, 23, 79, 95], ['Arabian Sea', 5, 25, 50, 78], ['Yellow Sea', 30, 41, 117, 127],
    ['Bering Sea', 52, 66, 160, 200], ['Gulf of Alaska', 50, 62, -160, -130], ['Coral Sea', -30, -8, 145, 165], ['Tasman Sea', -47, -30, 148, 175],
  ];
  const l2 = lon < LON0 ? lon + 360 : lon;
  for (const [n, a, b, c, d] of z) if (lat >= a && lat <= b && ((lon >= c && lon <= d) || (l2 >= c && l2 <= d))) return n;
  if (lat > 66) return 'Arctic Ocean';
  if (lat < -45) return 'Southern Ocean';
  if (lon > -75 && lon < 20) return lat > 0 ? 'North Atlantic' : 'South Atlantic';
  if (lon >= 20 && lon < 120 && lat < 25) return 'Indian Ocean';
  return lat > 0 ? 'North Pacific' : 'South Pacific';
}
const seaCount = new Map<string, number>();
const roman = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X', ' XI', ' XII', ' XIII', ' XIV', ' XV'];
for (const t of tiles) {
  if (t.kind !== 'sea') continue;
  const base = seaName(lonOf(t.x), latOf(t.y));
  const n = (seaCount.get(base) ?? 0) + 1;
  seaCount.set(base, n);
  t.name = base + (roman[n - 1] ?? ` ${n}`);
  t.size = sizeOf(t.area / 2.4);
  t.cap = 0;
}

const data: MapData = { width: W, height: H, mountainMarks, tiles };
writeFileSync(new URL('../src/shared/mapdata.json', import.meta.url), JSON.stringify(data));
const land = tiles.filter((t) => t.kind === 'land');
const bySize = (s: SizeClass) => land.filter((t) => t.size === s && !t.desolate).length;
const isolated = tiles.filter((t) => t.neighbors.length === 0).map((t) => t.name);
console.log(`territories: ${tiles.length} (${land.length} land, ${tiles.length - land.length} sea); desolate ${land.filter((t) => t.desolate).length}; ` +
  `sizes S${bySize('S')} M${bySize('M')} L${bySize('L')} XL${bySize('XL')}; mountains ${mountainMarks.length}; isolated: ${isolated.join(', ') || 'none'}`);
console.log(`deposits: grain ${land.filter((t) => t.deposit === 'grain').length}, iron ${land.filter((t) => t.deposit === 'iron').length}, oil ${land.filter((t) => t.deposit === 'oil').length}; rich(3) ${land.filter((t) => t.richness === 3).length}`);
