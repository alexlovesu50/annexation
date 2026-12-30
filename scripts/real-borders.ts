// Redraws the inner frontiers of the biggest countries along real states, provinces and federal subjects
// (scripts/data/admin1.json: Natural Earth 1:50m, public domain). gen:map cuts these countries into straight-edged
// pieces; here each piece becomes the group of states named below. Coasts, foreign frontiers, the number of territories
// and their ids stay, so saved games go on. Run after gen:map (npm run gen:map does).
import { readFileSync, writeFileSync } from 'node:fs';
import pc from 'polygon-clipping';
import type { MapData, MapTile } from '../src/shared/types';

type Pt = [number, number]; type Ring = Pt[]; type Poly = Ring[]; type Multi = Poly[];
const file = new URL('../src/shared/mapdata.json', import.meta.url);
const map: MapData = JSON.parse(readFileSync(file, 'utf8'));
const admin: { c: string; n: string; g: Multi }[] = JSON.parse(readFileSync(new URL('./data/admin1.json', import.meta.url), 'utf8'));

/** Territory -> its states. A state listed with several territories is larger than any of them: it is shared out by the
 *  nearest of the given points (lon, lat), with an uneven line like a district's. '*' takes what no other lists. */
const GROUPS: Record<string, Record<string, string[] | { of: string; at: [number, number] } | (string | { of: string; at: [number, number] })[]>> = {
  USA: {
    California: ['California', 'Nevada', 'Oregon', 'Washington', 'Idaho'],
    Colorado: ['Colorado', 'Wyoming', 'Montana', 'Utah', 'Arizona', 'New Mexico'],
    Texas: ['Texas', 'Oklahoma', 'Arkansas', 'Louisiana', 'Mississippi'],
    Iowa: ['Iowa', 'Minnesota', 'Wisconsin', 'North Dakota', 'South Dakota', 'Nebraska', 'Kansas', 'Missouri'],
    Kentucky: ['Kentucky', 'Tennessee', 'Illinois', 'Indiana', 'Ohio', 'Michigan', 'West Virginia', 'Alabama', 'Georgia', 'Florida', 'South Carolina'],
    'New York': ['*'],
    Alaska: [{ of: 'Alaska', at: [-146.5, 65] }], 'Western Alaska': [{ of: 'Alaska', at: [-159.5, 63.5] }],
  },
  Canada: {
    'British Columbia': ['British Columbia'], Yukon: ['Yukon'], 'Northwest Territories': ['Northwest Territories'], Nunavut: ['Nunavut'],
    Saskatchewan: ['Saskatchewan', 'Alberta'], Manitoba: ['Manitoba'], Ontario: ['Ontario'], Quebec: ['Québec'],
    Labrador: ['Newfoundland and Labrador'], 'New Brunswick': ['New Brunswick', 'Nova Scotia', 'Prince Edward Island'],
  },
  Russia: {
    Moscow: ['*'],
    Volgograd: ['Adygey', 'Karachay-Cherkess', 'Ingush', 'Kabardin-Balkar', 'North Ossetia', "Stavropol'", 'Rostov', 'Volgograd', 'Belgorod', 'Krasnodar', 'Mordovia', 'Penza', 'Tambov', 'Voronezh', "Astrakhan'", 'Chuvash', 'Kalmyk', 'Saratov', "Ul'yanovsk", 'Chechnya', 'Dagestan', 'Crimea', 'Sevastopol'],
    Karelia: ['Karelia', 'Murmansk'],
    Komi: ['Komi', 'Nenets', "Arkhangel'sk", 'Kirov'],
    Perm: ["Perm'", 'Bashkortostan', 'Chelyabinsk', 'Udmurt', 'Mariy-El', 'Tatarstan', 'Samara', 'Orenburg'],
    'Khanty-Mansi': ['Khanty-Mansiy', "Tyumen'", 'Kurgan', 'Sverdlovsk'],
    Yamal: ['Yamal-Nenets'],
    Novosibirsk: ['Novosibirsk', 'Tomsk', 'Omsk', 'Altay', 'Gorno-Altay', 'Kemerovo'],
    Krasnoyarsk: ['Khakass', 'Tuva', { of: 'Krasnoyarsk', at: [94, 56.5] }],
    Evenkia: [{ of: 'Krasnoyarsk', at: [98, 64] }], Norilsk: [{ of: 'Krasnoyarsk', at: [95, 73] }],
    Irkutsk: ['Irkutsk', 'Buryat'], Amur: ['Amur', 'Chita'], Khabarovsk: ['Khabarovsk', "Primor'ye", 'Yevrey'],
    Mirny: [{ of: 'Sakha (Yakutia)', at: [112, 66] }], Yakutsk: [{ of: 'Sakha (Yakutia)', at: [129, 66] }], Oymyakon: [{ of: 'Sakha (Yakutia)', at: [146, 67] }],
    Magadan: ['Maga Buryatdan'], Kamchatka: ['Kamchatka'], Chukotka: ['Chukchi Autonomous Okrug'],
  },
  Brazil: {   // the five official regions
    Amazonas: ['Amazonas', 'Acre', 'Rondônia', 'Roraima'], 'Pará': ['Pará', 'Amapá', 'Tocantins'], 'Mato Grosso': ['Mato Grosso', 'Mato Grosso do Sul', 'Goiás', 'Distrito Federal'],
    'São Paulo': ['São Paulo', 'Paraná', 'Santa Catarina', 'Rio Grande do Sul', 'Rio de Janeiro', 'Minas Gerais', 'Espírito Santo'], Bahia: ['*'],
  },
  India: {
    'West Bengal': ['West Bengal', 'Odisha', 'Jharkhand', 'Bihar', 'Sikkim', 'Assam', 'Meghalaya', 'Tripura', 'Mizoram', 'Manipur', 'Nagaland', 'Arunachal Pradesh'], Delhi: ['*'],
  },
  Australia: { 'Western Australia': ['Western Australia'], 'Northern Territory': ['Northern Territory'], 'South Australia': ['South Australia'], Queensland: ['Queensland'], 'New South Wales': ['*'] },
  China: {
    Heilongjiang: ['Heilongjiang', 'Jilin', 'Liaoning'], Beijing: ['Beijing', 'Tianjin', 'Hebei', 'Shanxi', 'Inner Mongol'], Xinjiang: ['Xinjiang'], Tibet: ['Xizang'],
    Qinghai: ['Qinghai', 'Gansu', 'Ningxia', 'Shaanxi'], Sichuan: ['Sichuan', 'Chongqing', 'Guizhou', 'Yunnan', 'Guangxi', 'Guangdong', 'Hainan'], Shanghai: ['*'],
  },
};

// ---------- geometry ----------
const project = ([lon, lat]: Pt): Pt => [((((lon + 169) % 360) + 360) % 360) * 6, (78 - lat) * 6];
const ringArea = (r: Ring) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a / 2); };
const polyArea = (p: Poly) => ringArea(p[0]) - p.slice(1).reduce((s, h) => s + ringArea(h), 0);
const areaOf = (m: Multi) => m.reduce((s, p) => s + polyArea(p), 0);
// (corners are kept on a fine grid: the clipper loses its way among corners a hair apart)
const fine = (m: Multi): any => m.map((p) => p.map((r) => r.map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4] as Pt))).filter((p) => ringArea(p[0]) > 1e-4);
const union = (...m: Multi[]) => pc.union(...(m.map(fine).filter((x) => x.length) as [any])) as unknown as Multi;
const cut = (a: Multi, b: Multi) => pc.difference(fine(a), fine(b)) as unknown as Multi;
const meet = (a: Multi, b: Multi) => pc.intersection(fine(a), fine(b)) as unknown as Multi;
const ringsOf = (path: string): Ring[] => path.split('M').filter(Boolean).map((x) => x.replace(/Z/g, '').split('L').map((q) => q.split(',').map(Number) as Pt));
const geomOf = (t: MapTile) => (pc.xor as any)(...ringsOf(t.path).map((r) => [r])) as Multi;
const inRing = (p: Pt, r: Ring) => { let odd = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd; return odd; };
const segDist = (p: Pt, a: Pt, b: Pt) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const edgeDist = (p: Pt, m: Multi) => { let d = Infinity; for (const poly of m) for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) d = Math.min(d, segDist(p, r[j], r[i])); return d; };
function labelPoint(m: Multi): Pt {
  const big = [...m].sort((a, b) => polyArea(b) - polyArea(a))[0], xs = big[0].map((p) => p[0]), ys = big[0].map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), N = 30;
  let best: Pt = big[0][0], d0 = -1;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const p: Pt = [x0 + ((x1 - x0) * i) / N, y0 + ((y1 - y0) * j) / N];
    if (!inRing(p, big[0]) || big.slice(1).some((h) => inRing(p, h))) continue;
    const d = edgeDist(p, [big]); if (d > d0) { d0 = d; best = p; }
  }
  return best;
}
let seed = 2026;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** An uneven line from a to b. */
function uneven(a: Pt, b: Pt, sway: number): Pt[] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l < 3) return [a];
  const k = (rnd() - 0.5) * sway * l, m: Pt = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / l) * k, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / l) * k];
  return [...uneven(a, m, sway * 0.95), ...uneven(m, b, sway * 0.95)];
}
/** The side of the midline between p and its rival q that is p's. The same line for both. */
const halves = new Map<string, Multi>();
function half(p: Pt, q: Pt): Multi {
  const id = [p, q].join(';');
  if (!halves.has(id)) {
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (q[0] - p[0]) / l, ny = (q[1] - p[1]) / l, F = 400;
    const a: Pt = [mx - ny * F, my + nx * F], b: Pt = [mx + ny * F, my - nx * F];
    // cut into spans first, so that the line strays only a little from the middle
    const line: Pt[] = []; for (let k = 0; k < 16; k++) line.push(...uneven([a[0] + ((b[0] - a[0]) * k) / 16, a[1] + ((b[1] - a[1]) * k) / 16], [a[0] + ((b[0] - a[0]) * (k + 1)) / 16, a[1] + ((b[1] - a[1]) * (k + 1)) / 16], 0.32)); line.push(b);
    halves.set(id, [[[...line, [b[0] - nx * 900, b[1] - ny * 900], [a[0] - nx * 900, a[1] - ny * 900]]]]);
    halves.set([q, p].join(';'), [[[...line, [b[0] + nx * 900, b[1] + ny * 900], [a[0] + nx * 900, a[1] + ny * 900]]]]);
  }
  return halves.get(id)!;
}

// ---------- the new pieces ----------
const land = map.tiles.filter((t) => t.kind === 'land');
const perUnit = land.reduce((s, t) => s + areaOf(geomOf(t)), 0) / land.reduce((s, t) => s + t.area, 0);
const oldRings = new Map(map.tiles.map((t) => [t.id, ringsOf(t.path)]));
const fresh = new Map<number, Multi>();
for (const [country, plan] of Object.entries(GROUPS)) {
  const states = new Map(admin.filter((a) => a.c === country).map((a) => [a.n, union(...a.g.map((p) => [p.map((r) => r.map(project))]))]));
  const tiles = Object.keys(plan).map((n) => { const t = land.find((x) => x.name === `${country} — ${n}`); if (!t) throw new Error(`no territory ${country} — ${n}`); return t; });
  const parts = Object.values(plan).map((x) => x as (string | { of: string; at: [number, number] })[]);
  const named = new Set(parts.flat().map((x) => (typeof x === 'string' ? x : x.of)));
  for (const n of named) if (n !== '*' && !states.has(n)) throw new Error(`no state ${n}`);
  const shares = parts.flat().filter((x): x is { of: string; at: [number, number] } => typeof x !== 'string');
  const wanted = parts.map((list) => union(...list.flatMap((x) => {
    if (x === '*') return [...states].filter(([n]) => !named.has(n)).map(([, g]) => g);
    if (typeof x === 'string') return [states.get(x)!];
    const here = project(x.at);
    return [shares.filter((o) => o !== x && o.of === x.of).reduce((g, o) => meet(g, half(here, project(o.at))), states.get(x.of)!)];
  })));
  // hairline cracks between the old pieces are closed
  let rest = union(...tiles.map(geomOf)).map((p) => [p[0], ...p.slice(1).filter((h) => ringArea(h) > 1)]);
  const got = wanted.map((w) => { const g = meet(rest, w); rest = cut(rest, w); return g; });
  // the coast here is coarser than the states': strips beyond them, and specks, go to the territory they lie against longest
  const loose = [...rest];
  got.forEach((g, k) => { got[k] = g.filter((p) => { const keep = polyArea(p) > 1.5 || g.length === 1; if (!keep) loose.push(p); return keep; }); });
  // (a long strip along several of them is shared out in short lengths)
  const near2 = (p: Poly) => got.filter((g) => p[0].some((q) => edgeDist(q, g) < 0.02)).length > 1;
  const bits = loose.flatMap((p) => {
    const x = p[0].map((q) => q[0]), y = p[0].map((q) => q[1]), x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y), out: Multi = [];
    if (Math.max(x1 - x0, y1 - y0) < 3 || !near2(p)) return [p];
    for (let i = x0; i < x1; i += 1.5) for (let j = y0; j < y1; j += 1.5) out.push(...meet([p], [[[[i, j], [i + 1.5, j], [i + 1.5, j + 1.5], [i, j + 1.5], [i, j]]]]));
    return out;
  });
  const base = got.slice(), add: Multi[] = got.map(() => []);
  for (const p of bits) {
    let best = -1, most = 0, near = -1, dist = Infinity;
    base.forEach((g, k) => {
      let touch = 0, d = Infinity;
      for (let i = 0; i < p[0].length; i++) { const a = p[0][i], b = p[0][(i + 1) % p[0].length], m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], e = edgeDist(m, g); d = Math.min(d, e); if (e < 0.02) touch += Math.hypot(b[0] - a[0], b[1] - a[1]); }
      if (touch > most) { most = touch; best = k; } if (d < dist) { dist = d; near = k; }
    });
    add[best >= 0 ? best : near].push(p);
  }
  add.forEach((a, k) => { if (a.length) got[k] = union(got[k], ...a.map((p): Multi => [p])); });
  tiles.forEach((t, k) => { if (!got[k].length) throw new Error('nothing left of ' + t.name); fresh.set(t.id, got[k]); });
}

// ---------- rounding, and the same corners on both sides of every frontier ----------
const round = (r: Ring): Ring => { const q = r.map(([x, y]): Pt => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]); return q.filter((p, i) => { const o = q[(i + 1) % q.length]; return p[0] !== o[0] || p[1] !== o[1]; }); };
const rings = new Map<number, Ring[]>(map.tiles.map((t) => [t.id, (fresh.get(t.id)?.flat() ?? oldRings.get(t.id)!).map(round).filter((r) => r.length >= 3 && (ringArea(r) > 0.02 || !fresh.has(t.id)))]));
const boxes = new Map([...rings].map(([id, rs]) => { const p = rs.flat(), x = p.map((q) => q[0]), y = p.map((q) => q[1]); return [id, [Math.min(...x) - 1, Math.min(...y) - 1, Math.max(...x) + 1, Math.max(...y) + 1]] as const; }));
const close = (a: number, b: number) => { const p = boxes.get(a)!, q = boxes.get(b)!; return p[0] < q[2] && p[2] > q[0] && p[1] < q[3] && p[3] > q[1]; };
const touched = map.tiles.filter((t) => fresh.has(t.id) || [...fresh.keys()].some((f) => close(f, t.id)));
for (const t of touched) {
  const others = touched.filter((o) => o.id !== t.id && (fresh.has(o.id) || fresh.has(t.id)) && close(o.id, t.id)).flatMap((o) => rings.get(o.id)!.flat());
  if (!others.length) continue;
  rings.set(t.id, rings.get(t.id)!.map((r) => r.flatMap((a, i) => {
    const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), on = new Map<string, [number, Pt]>();
    for (const p of others) {
      if (p[0] < Math.min(a[0], b[0]) - 0.1 || p[0] > Math.max(a[0], b[0]) + 0.1 || p[1] < Math.min(a[1], b[1]) - 0.1 || p[1] > Math.max(a[1], b[1]) + 0.1) continue;
      const f = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l);
      if (f * l > 0.05 && (1 - f) * l > 0.05 && segDist(p, a, b) < 0.09) on.set(p.join(), [f, p]);
    }
    return [a, ...[...on.values()].sort((x, y) => x[0] - y[0]).map(([, p]) => p)];
  })));
}

// ---------- neighbours, mountains, labels ----------
const sides = new Map<string, number[]>();
for (const t of map.tiles) for (const r of rings.get(t.id)!) r.forEach((a, i) => { const b = r[(i + 1) % r.length], k = [a.join(), b.join()].sort().join(';'), l = sides.get(k); if (l) l.push(t.id); else sides.set(k, [t.id]); });
const shared = new Map<string, { length: number; pts: Pt[] }>();
for (const [k, ids] of sides) for (const a of ids) for (const b of ids) if (a < b) {
  const [p, q] = k.split(';').map((x) => x.split(',').map(Number) as Pt), e = shared.get(`${a}-${b}`) ?? { length: 0, pts: [] };
  e.length += Math.hypot(q[0] - p[0], q[1] - p[1]); e.pts.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); shared.set(`${a}-${b}`, e);
}
const said: string[] = [];
for (const t of map.tiles) for (const o of map.tiles) {
  if (o.id <= t.id || !(fresh.has(t.id) || fresh.has(o.id))) continue;
  const was = t.neighbors.includes(o.id), wrap = was && Math.abs(t.x - o.x) > map.width / 2, is = wrap || (shared.get(`${t.id}-${o.id}`)?.length ?? 0) > 0.6;
  if (was === is) continue;
  said.push(`${is ? '+' : '-'} ${t.name} / ${o.name}`);
  for (const [a, b] of [[t, o], [o, t]]) { a.neighbors = is ? [...a.neighbors, b.id].sort((x, y) => x - y) : a.neighbors.filter((x) => x !== b.id); if (!is) a.mountains = a.mountains.filter((x) => x !== b.id); }
}
const RANGES = [[26, 40, 66, 100], [43, 48.5, 4, 17], [33, 62, -128, -104], [-45, 10, -80, -63], [48, 66, 52, 64], [39, 45, 38, 50], [30, 40, 44, 60], [40, 52, 72, 92], [-45, -35, 168, 179]];
const wasRed = (m: { x: number; y: number }) => [...fresh.keys()].some((id) => edgeDist([m.x, m.y], [oldRings.get(id)!]) < 0.3);
map.mountainMarks = map.mountainMarks.filter((m) => !wasRed(m));
for (const t of map.tiles) for (const o of map.tiles) {
  if (o.id <= t.id || t.kind !== 'land' || o.kind !== 'land' || !(fresh.has(t.id) || fresh.has(o.id)) || !t.neighbors.includes(o.id)) continue;
  const pts = shared.get(`${t.id}-${o.id}`)?.pts; if (!pts) continue;
  const c: Pt = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length], mid = [...pts].sort((a, b) => Math.hypot(a[0] - c[0], a[1] - c[1]) - Math.hypot(b[0] - c[0], b[1] - c[1]))[0];
  const lon = mid[0] / 6 - 169, lat = 78 - mid[1] / 6, was = t.mountains.includes(o.id);
  // frontiers with other countries did not move: their mountains stay as they were
  const is = t.country !== o.country ? was : RANGES.some((b) => lat >= b[0] && lat <= b[1] && lon >= b[2] && lon <= b[3]) && ((t.id * 73856093) ^ (o.id * 19349663)) % 100 <= 75;
  if (is !== was) for (const [a, b] of [[t, o], [o, t]]) a.mountains = is ? [...a.mountains, b.id] : a.mountains.filter((x) => x !== b.id);
  if (is) map.mountainMarks.push({ x: +mid[0].toFixed(1), y: +mid[1].toFixed(1) });
}
/** Size class and city limit follow the area as in gen-map.ts; one that lands within a tenth of the line keeps what it had. */
const CLASSES = [['S', 0, 0.5, 2], ['M', 0.5, 1.1, 4], ['L', 1.1, 2, 6], ['XL', 2, Infinity, 8]] as const;
function resize(t: MapTile) {
  const now = CLASSES.find((c) => c[0] === t.size)!;
  if (t.area >= now[1] * 0.9 && t.area < now[2] * 1.1) return;
  const next = CLASSES.find((c) => t.area >= c[1] && t.area < c[2])!, cap = t.desolate ? t.cap : next[3];
  said.push(`  ${t.name}: ${t.size} -> ${next[0]}, cities ${t.cap} -> ${cap}`); t.size = next[0]; t.cap = cap;
}
for (const t of touched) t.path = rings.get(t.id)!.map((r) => 'M' + [...r, r[0]].map((p) => p.map((n) => n.toFixed(1)).join()).join('L') + 'Z').join('');
for (const [id, g] of fresh) { const t = map.tiles[id], [x, y] = labelPoint(g); t.x = +x.toFixed(1); t.y = +y.toFixed(1); t.area = +(areaOf(g) / perUnit).toFixed(2); resize(t); }
writeFileSync(file, JSON.stringify(map));
console.log(said.join('\n')); console.log(fresh.size, 'territories redrawn; now', [...fresh.keys()].map((i) => `${map.tiles[i].name.split(' — ')[1]} ${map.tiles[i].area}`).join(', '));
