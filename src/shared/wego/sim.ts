// Realism v2 §3.2–3.3: WEGO battle. Both sides give orders, then a round of ROUND_S seconds resolves at once in
// STEPS fixed steps. Deterministic: all randomness comes from the battle's own seeded generator, state is plain JSON.
import { COVER_NAME, COVER_VALUE, Cover, generateBattlefield, type Battlefield } from '../battlefield';
import type { Unit, UnitType } from '../types';
import { isSea, TILES } from '../map';
import { AIR_STEPS, AIR_STRIKE, ARMS, BLAST_R, BOMB_R, DUEL, SEA_PASSES, WSTAT, type Magazine, type Tier, type Weapon, type WStat } from './stats';
import { antiAir, land, run, seaOrder, seaStep, spend, torpedoTime, type Arm, type Flight, type Minefield } from './naval';
import { joinSky, runSky, skyOrder, startSky, type Level } from './sky';

export const ROUND_S = 900;              // one round = 15 minutes of battle
export const STEPS = 40;
export const STEP_S = ROUND_S / STEPS;
export const MAX_ROUNDS = 8;

export type WSide = 'A' | 'D';
/** `charge`: how infantry on an assault covers the last stretch; not a speed to be ordered. */
export type Speed = 'fast' | 'normal' | 'careful' | 'charge';
export type Order =
  | { k: 'hold'; alt?: Level }          // in the air: patrol here
  | { k: 'dig' }
  | { k: 'retreat' }
  | { k: 'move'; to: [number, number]; speed?: Speed }
  | { k: 'assault'; to: [number, number] }
  | { k: 'overwatch'; bearing: number; arc?: number; range?: number }
  | { k: 'target'; id: string }
  | { k: 'fire'; at: [number, number] }
  | { k: 'smoke'; at: [number, number] }
  // ships
  | { k: 'salvo'; id: string }          // every anti-ship missile at one ship
  | { k: 'cruise'; at: [number, number]; id?: string }
  | { k: 'mine'; at: [number, number] }
  // in the air
  | { k: 'fly'; to: [number, number]; alt?: Level }
  | { k: 'escort'; id: string }
  | { k: 'evade'; alt?: Level }
  | { k: 'bomb'; alt?: Level };

/** What a unit is told to do in one word (see tasks.ts). */
export type Task = 'attack' | 'flank' | 'defend' | 'scout' | 'back' | 'leave';

export type WState = 'ok' | 'pinned' | 'routed' | 'gone' | 'dead';

export interface WUnit {
  id: string; owner: string; side: WSide; type: UnitType;
  x: number; y: number;          // metres from the field's north-west corner (x east, y south)
  facing: number;                // degrees clockwise from north
  str: number;                   // strength points 0..3
  supp: number;                  // suppression 0..1.2
  state: WState;
  dug: number;                   // entrenchment levels, +12% cover each
  order: Order;
  task?: Task | null;             // null: led by hand; missing: nobody has said anything yet
  path?: number[];               // remaining cells to walk
  pathKey?: string;
  moving: Speed | null;
  cd: number;                    // seconds until the next volley
  reveal: number;                // steps it stays easy to see after firing
  ambush: boolean;               // has not fired yet this battle (first-shot bonus)
  moved: boolean;                // moved during the last round
  mag?: Magazine;                // what a ship has left in its magazine
  mcd?: number;                  // seconds until its next missiles
  // in the air
  alt?: number;                  // metres above the ground
  msl?: number;                  // missiles left
  lock?: [string, number];       // whom it has in its sights, and for how many steps
  swing?: number;                // how fast it is turning, degrees a second, right positive
  brk?: [number, number, number]; // breaking off after a pass: steps left, heading, height
  post?: [number, number];       // the place it patrols
  through?: boolean;             // a bomber that reached its target
}

export interface WAir { id: string; owner: string; side: WSide; type: UnitType; alive: boolean; load?: number /* share of its weapons it still carries, 1 when missing */ }

export interface WEvent {
  s: number;                     // step in the round
  k: 'fire' | 'hit' | 'miss' | 'loss' | 'kill' | 'pinned' | 'rout' | 'gone' | 'impact' | 'blast' | 'smoke' | 'strike' | 'shotdown' | 'launch' | 'bombs' | 'flares' | 'pace' | 'stop' | 'lay' | 'boom' | 'duel';
  r?: number;                    // blast radius in metres ('blast', 'strike')
  a?: string; b?: string; x?: number; y?: number;
  n?: number;                    // strength lost at once, when more than one
  until?: number;                // step at which a missile or torpedo arrives ('launch', 'fire')
  w?: Arm;                       // the weapon, where it is not the plain gun
  i?: number;                    // number of a pack of missiles: what stops it ('stop', `n` 1 for a hit) names it
  pace?: Speed | null;           // how `a` moves from here on ('pace')
}

export interface WBattle {
  tile: number; from?: number; cities: number;
  shore?: boolean;                               // land by the sea with its coast on the field (every battle begun since 7.43)
  sky?: boolean;                                 // fought in the air (sky.ts)
  alts?: Record<string, number[]>;               // last round in the air, per unit: height for each step
  seed: number; rng: number;
  round: number;
  vis: number;                                   // visibility factor from time of day and weather (1 = clear day)
  visBy?: Partial<Record<WSide, number>>;        // per side, when satellite weather data softens the weather's effect
  recon?: WSide[];                               // sides with a low-orbit satellite passing over the battle
  flagship?: WSide[];                            // sides commanded from an aircraft carrier in the next sea
  attacker: string; defender: string;
  units: WUnit[];
  air: WAir[];
  orders: Record<WSide, Record<string, Order>>;
  pending: { side: WSide; at: [number, number]; round: number; str: number; src: string }[];
  smokes: { x: number; y: number; r: number; ttl: number }[];
  mines?: Minefield[];
  fly?: Flight[];                                // missiles and torpedoes on their way, within a round
  shots?: number;                                // how many packs of them there have been
  sm?: Partial<Record<WSide, Tier>>;             // whether a side's Aegis ships fire SM-2 or SM-6
  visible: Record<WSide, string[]>;              // enemy ids each side can see now
  intel: Record<WSide, Record<string, [number, number, number]>>; // last known x, y, round
  start: Record<WSide, number>;                  // starting strength, for morale and AI
  objective: [number, number];                   // centre of the defended position
  track: Record<string, number[]>;               // last round, per unit: x, y, facing for each step
  events: WEvent[];                              // last round
  seen?: Record<WSide, Record<string, number>>;  // last round, per side: the last step each enemy was seen
  hunt?: Partial<Record<WSide, number>>;         // rounds in a row a side has ended without knowing of any enemy
  report?: Partial<Record<WSide, [number, number, number]>>; // what scouts say of an enemy nobody sees: he is somewhere in this circle (x, y, radius)
  before?: Record<string, [number, WState]>;     // last round: strength and state at its start
  log: string[];
  result?: { winner: WSide; reason: string };
}

export interface WInput {
  tile: number; from?: number; cities?: number; seed: number; vis?: number;
  attacker: string; defender: string; flagship?: WSide[]; sky?: boolean; sm?: WBattle['sm'];
  units: (Pick<Unit, 'id' | 'owner' | 'type' | 'pos' | 'facing' | 'dig' | 'stance'> & { load?: number })[];
}

// ---------- deterministic randomness ----------
export function rnd(b: WBattle) {
  b.rng = (b.rng + 0x6d2b79f5) >>> 0;
  let t = b.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const gauss = (b: WBattle) => (rnd(b) + rnd(b) + rnd(b) - 1.5) * 1.41;

// ---------- geometry ----------
export const fieldOf = (b: Pick<WBattle, 'tile' | 'from' | 'cities' | 'shore'>) => generateBattlefield(b.tile, { from: b.from, cities: b.cities, shore: b.shore });
export const fieldSize = (f: Battlefield) => f.n * f.cell;
export const angleDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
export const bearing = (ax: number, ay: number, bx: number, by: number) => ((Math.atan2(bx - ax, -(by - ay)) * 180) / Math.PI + 360) % 360;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
export const cellIdx = (f: Battlefield, x: number, y: number) => {
  const i = Math.max(0, Math.min(f.n - 1, Math.floor(x / f.cell))), j = Math.max(0, Math.min(f.n - 1, Math.floor(y / f.cell)));
  return j * f.n + i;
};
const cellCenter = (f: Battlefield, k: number): [number, number] => [((k % f.n) + 0.5) * f.cell, (Math.floor(k / f.n) + 0.5) * f.cell];
export function heightAt(f: Battlefield, x: number, y: number) {
  const gx = Math.max(0, Math.min(f.n - 1.001, x / f.cell - 0.5)), gy = Math.max(0, Math.min(f.n - 1.001, y / f.cell - 0.5));
  const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j, h = f.height, n = f.n;
  const a = h[j * n + i], c = h[j * n + i + 1], d = h[(j + 1) * n + i], e = h[(j + 1) * n + i + 1];
  return a + (c - a) * fx + (d - a) * fy + (a - c - d + e) * fx * fy;
}
export const coverAt = (f: Battlefield, x: number, y: number) => COVER_VALUE[COVER_NAME[f.cover[cellIdx(f, x, y)]]];
/** Aircraft have no place in the table for ground and sea: what they can do is in sky.ts. */
const ALOFT: WStat = { speed: [0, 0, 0], armour: [0, 0, 0], spot: 0, size: 1 };
export const stat = (u: { type: UnitType }): WStat => WSTAT[u.type] ?? ALOFT;
export const active = (u: WUnit) => u.state === 'ok' || u.state === 'pinned';
const present = (u: WUnit) => u.state !== 'dead' && u.state !== 'gone';

/** Concealment of a unit where it stands: terrain plus its own digging. */
/** How hard a unit is to see where it stands: terrain, a little from digging (spoil and camouflage). */
export const concealment = (f: Battlefield, u: WUnit) => Math.min(0.85, coverAt(f, u.x, u.y) + 0.05 * u.dug);
/** How well a unit is protected from fire once seen: terrain plus its own digging. */
export const protection = (f: Battlefield, u: WUnit) => Math.min(0.85, coverAt(f, u.x, u.y) + 0.08 * u.dug);

/** How much a climb (metres up per metre forward) slows a unit down. */
const climbing = (up: number) => 1 + Math.max(0, up) * 8;
/** Metres per second for a unit type entering a cell. 0 = impassable. */
export function cellSpeed(st: WStat, f: Battlefield, k: number) {
  const [road, open, forest] = st.speed, c = f.cover[k];
  if (st.naval) return c === Cover.Water ? open / 3.6 : 0;
  const kmh = c === Cover.Road ? road : c === Cover.Open ? open : c === Cover.Farm ? open * 0.9 : c === Cover.Desert ? open * 0.85
    : c === Cover.Forest ? forest : c === Cover.Urban ? (st.foot ? open : open * 0.5) : c === Cover.Wetland ? forest * 0.6
    : c === Cover.Snow ? forest * 0.8 : c === Cover.Rock ? forest * 0.7 : 0;
  return kmh / 3.6;
}

/** Edge each side falls back to: the attacker's entry edge, the defender's opposite one. */
export function homeEdge(f: Battlefield, side: WSide) {
  const e = f.entry?.side ?? 'S';
  const opp = { N: 'S', S: 'N', E: 'W', W: 'E' } as const;
  return side === 'A' ? e : opp[e];
}
function edgePoint(f: Battlefield, side: WSide, x: number, y: number): [number, number] {
  const S = fieldSize(f), m = f.cell / 2;
  switch (homeEdge(f, side)) {
    case 'N': return [x, m];
    case 'S': return [x, S - m];
    case 'E': return [S - m, y];
    default: return [m, y];
  }
}
/** Metres from each cell of water to the nearest land. */
const rooms = new WeakMap<Battlefield, Float32Array>();
function room(f: Battlefield) {
  const kept = rooms.get(f); if (kept) return kept;
  const n = f.n, d = new Float32Array(n * n).fill(1e6);
  for (let k = 0; k < d.length; k++) if (f.cover[k] !== Cover.Water) d[k] = 0;
  const look = (i: number, j: number, a: number, b: number) => { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < n && y < n) d[j * n + i] = Math.min(d[j * n + i], d[y * n + x] + (a && b ? 1.414 : 1) * f.cell); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (const [a, b] of [[-1, 0], [0, -1], [-1, -1], [1, -1]]) look(i, j, a, b);
  for (let j = n; j--;) for (let i = n; i--;) for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) look(i, j, a, b);
  rooms.set(f, d); return d;
}
/** The waters of a field that a ship can use: wide enough for its whole hull, and all one sea (no river, no lake behind a narrow). */
const seaways = new WeakMap<Battlefield, Map<number, Uint8Array>>();
function seaway(f: Battlefield, berth: number) {
  let of = seaways.get(f); if (!of) seaways.set(f, (of = new Map()));
  const kept = of.get(berth); if (kept) return kept;
  const d = room(f), n = f.n, no = new Uint16Array(d.length); let sea = 0, most = 0;
  for (let s = 0, c = 0; s < d.length; s++) {
    if (no[s] || d[s] < berth + f.cell) continue;
    const todo = [s]; no[s] = ++c; let size = 0;
    while (todo.length) { const k = todo.pop()!, i = k % n; size++; for (const [q, ok] of [[k - 1, i > 0], [k + 1, i < n - 1], [k - n, k >= n], [k + n, k < d.length - n]] as [number, boolean][]) if (ok && !no[q] && d[q] >= berth + f.cell) { no[q] = c; todo.push(q); } }
    if (size > most) { most = size; sea = c; }
  }
  const out = Uint8Array.from(no, (c) => +(c > 0 && c === sea)); of.set(berth, out); return out;
}
/** Whether a unit can stay in a cell: a ship needs water round its whole hull. */
const fits = (f: Battlefield, st: WStat, k: number) => (st.naval ? seaway(f, st.berth!)[k] > 0 : cellSpeed(st, f, k) > 0);
/** The nearest cell a unit can stay in; for a ship in narrow waters, the middle of the widest there is. -1: none at all. */
function nearest(f: Battlefield, st: WStat, x: number, y: number, free: (x: number, y: number) => boolean = () => true) {
  let best = -1, bd = Infinity, wide = -1;
  for (let k = 0; k < f.cover.length; k++) if (fits(f, st, k) && free(...cellCenter(f, k))) { const [cx, cy] = cellCenter(f, k), d = Math.hypot(cx - x, cy - y); if (d < bd) { bd = d; best = k; } }
  if (best >= 0 || !st.naval) return best;
  const d = room(f); for (let k = 0; k < d.length; k++) if (d[k] > 0 && (wide < 0 || d[k] > d[wide])) wide = k;
  return wide;
}
const atEdge = (f: Battlefield, u: WUnit) => {
  const S = fieldSize(f), m = f.cell * 1.2, st = stat(u), out = edgePoint(f, u.side, u.x, u.y);
  // where its edge of the field is sea for an army, or land for a ship, it is out once it has come as near as it can
  if (!fits(f, st, cellIdx(f, ...out))) { const k = nearest(f, st, ...out); if (k >= 0) { const [x, y] = cellCenter(f, k); return Math.hypot(x - u.x, y - u.y) < m; } }
  switch (homeEdge(f, u.side)) { case 'N': return u.y < m; case 'S': return u.y > S - m; case 'E': return u.x > S - m; default: return u.x < m; }
};

// ---------- path finding (A*, time-optimal over the nav grid) ----------
export function findPath(f: Battlefield, st: WStat, from: number, to: number): number[] | null {
  const n = f.n, N = n * n;
  if (!fits(f, st, to)) { // snap a target it cannot stay on to the nearest place it can
    const best = nearest(f, st, ...cellCenter(f, to));
    if (best < 0) return null;
    to = best;
  }
  const wide = st.naval ? room(f) : null, berth = (st.berth ?? 0) + f.cell, way = st.naval && fits(f, st, from) ? seaway(f, st.berth!) : null;   // one caught in a narrow may leave it, none goes in
  if (from === to) return [];
  const g = new Float64Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const vmax = st.speed[0] / 3.6, tx = to % n, ty = Math.floor(to / n);
  const h = (k: number) => (Math.hypot((k % n) - tx, Math.floor(k / n) - ty) * f.cell) / vmax;
  const heap: number[] = [], key: number[] = [];
  const push = (k: number, v: number) => {
    heap.push(k); key.push(v);
    let i = heap.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (key[p] <= key[i]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; [key[p], key[i]] = [key[i], key[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], lk = key.pop()!, lh = heap.pop()!;
    if (heap.length) {
      heap[0] = lh; key[0] = lk;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && key[l] < key[m]) m = l;
        if (r < heap.length && key[r] < key[m]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; [key[m], key[i]] = [key[i], key[m]]; i = m;
      }
    }
    return top;
  };
  g[from] = 0; push(from, h(from));
  while (heap.length) {
    const k = pop();
    if (k === to) break;
    if (closed[k]) continue;
    closed[k] = 1;
    const i = k % n, j = Math.floor(k / n);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const a = i + di, c = j + dj;
      if (a < 0 || c < 0 || a >= n || c >= n) continue;
      const q = c * n + a, v = cellSpeed(st, f, q);
      if (!v || closed[q] || (way && !way[q]) || (wide && di && dj && (!wide[k + di] || !wide[k + dj * n]))) continue;   // no ship cuts a corner of land
      const d = (di && dj ? Math.SQRT2 : 1) * f.cell, climb = Math.max(0, f.height[q] - f.height[k]) / d;
      const ng = g[k] + (d / v) * (1 + climb * 8) * (wide && wide[q] < berth ? 1 + (40 * (berth - wide[q])) / berth : 1);
      if (ng < g[q]) { g[q] = ng; came[q] = k; push(q, ng + h(q)); }
    }
  }
  if (came[to] < 0) return null;
  const path: number[] = [];
  for (let k = to; k !== from; k = came[k]) path.push(k);
  return path.reverse();
}

// ---------- line of sight and spotting ----------
/** Metres that woods and houses stand above the ground, hiding what is behind them. */
export const HIDES_BEHIND: Partial<Record<number, number>> = { [Cover.Forest]: 18, [Cover.Urban]: 14 };
export function lineOfSight(f: Battlefield, smokes: WBattle['smokes'], ax: number, ay: number, bx: number, by: number) {
  const d = Math.hypot(bx - ax, by - ay), steps = Math.ceil(d / (f.cell / 2));
  const ha = heightAt(f, ax, ay) + 3, hb = heightAt(f, bx, by) + 3;
  for (let k = 1; k < steps; k++) {
    const t = k / steps, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, along = t * d;
    let ground = heightAt(f, x, y);
    if (along > 150 && d - along > 150) ground += HIDES_BEHIND[f.cover[cellIdx(f, x, y)]] ?? 0; // units at a wood's edge see out of it
    if (ground > ha + (hb - ha) * t) return false;
    for (const s of smokes) if (Math.hypot(x - s.x, y - s.y) < s.r) return false;
  }
  return true;
}
const MOVE_SEEN: Record<Speed, number> = { fast: 1, normal: 0.9, careful: 0.7, charge: 1 };
/** Closer than this nobody stays hidden, unless something stands between them (submarines excepted). */
const CLOSE = 350;
/** Every round without a trace of the enemy, the search gets more thorough: units see this much farther. */
const HUNT = 0.35, HUNT_MAX = 4;
/** How far `o` can spot `e`, in metres (§3.3). */
export function spotRange(b: WBattle, f: Battlefield, o: WUnit, e: WUnit) {
  const r = stat(o).spot * (stat(e).sub && !stat(o).asw ? 0.3 : 1) * (0.4 + 0.6 * stat(e).size) * (1 - concealment(f, e)) * (e.moving ? MOVE_SEEN[e.moving] : stat(e).naval && !stat(e).sub ? 1 : 0.6) * (e.reveal > 0 ? 2.5 : 1) * (o.moving && !stat(o).naval ? (o.moving === 'careful' ? 0.85 : 0.65) : 1) * (b.visBy?.[o.side] ?? b.vis)
    * (1 + HUNT * Math.min(HUNT_MAX, b.hunt?.[o.side] ?? 0));
  return stat(e).naval ? r : Math.max(CLOSE, r);
}
/** At the end of a round: a side on land that knows of no enemy searches harder, and its scouts say roughly where he must be.
 *  The circle shrinks the longer the search lasts. At sea ships see far enough without. */
function scoutReports(b: WBattle) {
  if (isSea(b.tile)) return;
  b.report = {}; b.hunt ??= {};
  for (const side of ['A', 'D'] as WSide[]) {
    const foes = b.units.filter((u) => u.side !== side && active(u) && !stat(u).naval), own = b.units.filter((u) => u.side === side && active(u));
    const known = foes.some((e) => b.visible[side].includes(e.id) || b.seen?.[side][e.id] !== undefined);
    b.hunt[side] = known ? 0 : (b.hunt[side] ?? -1) + 1;
    if (known || !foes.length || !own.length) continue;
    const mx = own.reduce((a, u) => a + u.x, 0) / own.length, my = own.reduce((a, u) => a + u.y, 0) / own.length;
    const e = foes.reduce((a, u) => (Math.hypot(u.x - mx, u.y - my) < Math.hypot(a.x - mx, a.y - my) ? u : a));
    const r = Math.max(400, 1000 - 200 * b.hunt[side]!);
    // off by a different amount each round, without touching the dice of the battle
    const h = (Math.imul(b.seed ^ (b.round * 7919) ^ (side === 'A' ? 31 : 97), 2654435761) >>> 0) / 2 ** 32, ang = h * 2 * Math.PI, off = r * 0.75 * ((h * 97) % 1);
    b.report[side] = [Math.round(e.x + Math.sin(ang) * off), Math.round(e.y + Math.cos(ang) * off), r];
  }
}
/** A low-orbit satellite overhead: enemy units in the open are spotted for the coming round's planning. */
export function satRecon(b: WBattle, f: Battlefield = fieldOf(b)) {
  for (const side of b.recon ?? []) for (const e of b.units) {
    if (e.side === side || !present(e) || coverAt(f, e.x, e.y) + 0.05 * e.dug > 0.2) continue;
    if (!b.visible[side].includes(e.id)) b.visible[side].push(e.id);
    b.intel[side][e.id] = [Math.round(e.x), Math.round(e.y), b.round];
    if (b.seen) b.seen[side][e.id] = STEPS;
  }
}
/** Aircraft over the field spot from above: enemies in the open, and anything moving outside thick cover. Not at night or in bad weather; never submarines. */
export function airSees(b: WBattle, f: Battlefield, side: WSide, e: WUnit) {
  if (!b.air.some((a) => a.side === side && a.alive) || (b.visBy?.[side] ?? b.vis) < 0.45 || stat(e).sub) return false;
  const c = concealment(f, e);
  return c < 0.2 || (!!e.moving && c < 0.5) || e.reveal > 0 && c < 0.5;
}
function updateSpotting(b: WBattle, f: Battlefield, step = STEPS) {
  for (const side of ['A', 'D'] as WSide[]) {
    const eyes = b.units.filter((u) => u.side === side && present(u));
    const seen: string[] = [];
    for (const e of b.units) {
      if (e.side === side || !present(e)) continue;
      if (airSees(b, f, side, e) || eyes.some((o) => { const d = dist(o, e); return d <= spotRange(b, f, o, e) && lineOfSight(f, b.smokes, o.x, o.y, e.x, e.y); })) {
        seen.push(e.id);
        if (b.seen) b.seen[side][e.id] = step;
        b.intel[side][e.id] = [Math.round(e.x), Math.round(e.y), b.round];
      }
    }
    b.visible[side] = seen;
  }
}

// ---------- setup ----------
/** Ships on the water, clear of the shore and of each other; everything else on dry land. */
const placeOn = (f: Battlefield, type: UnitType, x: number, y: number, there: WUnit[]): [number, number] => {
  const st = WSTAT[type]!, free = (px: number, py: number) => !st.naval || there.every((u) => !stat(u).naval || Math.hypot(u.x - px, u.y - py) >= (stat(u).berth! + st.berth!) * 0.9);
  if (fits(f, st, cellIdx(f, x, y)) && (isSea(f.tile) || free(x, y))) return [x, y];
  let k = nearest(f, st, x, y, free); if (k < 0 || !fits(f, st, k)) k = nearest(f, st, x, y); return k < 0 ? [x, y] : cellCenter(f, k);
};

/** A third nation's unit joins a side mid-battle (realism v2 §6.2): aircraft fly strikes, artillery fires from that side's rear edge. It fights under the side's commander. */
export function addSupport(b: WBattle, u: { id: string; owner: string; type: UnitType }, side: WSide, load = 1) {
  if (b.units.some((x) => x.id === u.id) || b.air.some((x) => x.id === u.id)) return;
  if (b.sky) { joinSky(b, u, side, load); return; }
  if (AIR_STRIKE[u.type]) { b.air.push({ id: u.id, owner: u.owner, side, type: u.type, alive: true, ...(load < 1 ? { load } : {}) }); return; }
  if (!WSTAT[u.type]) return;
  const f = fieldOf(b), S = fieldSize(f);
  const n = b.units.filter((x) => x.side === side).length;
  const [ex, ey] = edgePoint(f, side, S * (0.3 + ((n * 0.618) % 1) * 0.4), S * (0.3 + ((n * 0.618) % 1) * 0.4));
  const [x, y] = placeOn(f, u.type, ex, ey, b.units);
  b.units.push({ id: u.id, owner: u.owner, side, type: u.type, x, y, facing: bearing(x, y, b.objective[0], b.objective[1]), str: 3, supp: 0, state: 'ok', dug: 0, order: { k: 'hold' }, moving: null, cd: 0, reveal: 0, ambush: true, moved: false, ...armed(u.type) });
  if (isSea(b.tile) || !WSTAT[u.type]!.naval) b.start[side] += 3; // ships offshore do not count toward holding the ground
  b.log.push(`R${b.round}: ${u.type} ${u.id} joins the ${side === 'A' ? 'attack' : 'defence'} in support`);
}

const armed = (type: UnitType) => { const a = ARMS[type]; return a && Object.keys(a.mag).length ? { mag: { ...a.mag } } : {}; };
/** Infantry walks a kilometre a round: it starts closer than what drives, or it would never arrive. */
const FOOT_START = 4300;
export function createWego(inp: WInput): WBattle {
  const b: WBattle = {
    tile: inp.tile, from: inp.from, cities: inp.cities ?? 0, ...(!isSea(inp.tile) && TILES[inp.tile].neighbors.some((n) => isSea(n)) ? { shore: true } : {}), seed: inp.seed, rng: inp.seed >>> 0, round: 1, vis: inp.vis ?? 1,
    attacker: inp.attacker, defender: inp.defender, units: [], air: [], orders: { A: {}, D: {} }, pending: [], smokes: [],
    visible: { A: [], D: [] }, intel: { A: {}, D: {} }, start: { A: 0, D: 0 }, objective: [6000, 6000], track: {}, events: [], log: [], ...(inp.flagship?.length ? { flagship: inp.flagship } : {}), ...(inp.sm?.A || inp.sm?.D ? { sm: inp.sm } : {}),
  };
  if (inp.sky) { startSky(b, inp); return b; }
  const f = fieldOf(b), S = fieldSize(f);
  const into = (f.entry?.bearing ?? 180) + 180;
  const naval = isSea(inp.tile);
  // defenders with no position of their own (ships) form a line across the line of attack, 600 m apart
  const loose = inp.units.filter((u) => u.owner !== inp.attacker && !u.pos && WSTAT[u.type]);
  const across = ((into + 90) * Math.PI) / 180;
  // the field is centred on the defence (§3.1): defenders keep their layout, squeezed into a ~3 km position
  const defs = inp.units.filter((u) => u.owner !== inp.attacker && u.pos);
  const mu = defs.length ? defs.reduce((a, u) => a + u.pos!.u, 0) / defs.length : 0.5, mv = defs.length ? defs.reduce((a, u) => a + u.pos!.v, 0) / defs.length : 0.5;
  let ai = 0;
  for (const u of inp.units) {
    const side: WSide = u.owner === inp.attacker ? 'A' : 'D';
    if (AIR_STRIKE[u.type]) { b.air.push({ id: u.id, owner: u.owner, side, type: u.type, alive: true, ...((u.load ?? 1) < 1 ? { load: u.load } : {}) }); continue; }
    if (!WSTAT[u.type]) continue;
    let x: number, y: number, facing: number, dug = 0;
    if (side === 'D') {
      const p = u.pos ?? { u: 0.5, v: 0.5 };
      x = S / 2 + (p.u - mu) * S * 0.25; y = S / 2 + (p.v - mv) * S * 0.25;
      const li = loose.indexOf(u);
      if (li >= 0) {
        const off = (li - (loose.length - 1) / 2) * 600, back = WSTAT[u.type]?.weapon ? 0 : 2500; // carriers and transports sit behind the screen
        const ib = (into * Math.PI) / 180;
        x = S / 2 + Math.sin(across) * off + Math.sin(ib) * back; y = S / 2 - Math.cos(across) * off - Math.cos(ib) * back;
      }
      facing = u.facing ?? (f.entry?.bearing ?? 180);
      dug = Math.min(3, (u.dig ?? 0) + (u.stance === 'entrenched' ? 1 : 0));
    } else {
      const i = ai++, along = (0.25 + ((i * 0.618) % 1) * 0.5) * S, depth = (naval ? 1500 : WSTAT[u.type]!.foot ? FOOT_START : 3200) + (i % 3) * 300; // start line ~2 km from the defence
      const e = homeEdge(f, 'A');
      x = e === 'E' ? S - depth : e === 'W' ? depth : along;
      y = e === 'S' ? S - depth : e === 'N' ? depth : along;
      facing = into % 360;
    }
    [x, y] = placeOn(f, u.type, x, y, b.units);
    b.units.push({ id: u.id, owner: u.owner, side, type: u.type, x, y, facing, str: 3, supp: 0, state: 'ok', dug, order: { k: 'hold' }, moving: null, cd: 0, reveal: 0, ambush: true, moved: false, ...armed(u.type) });
  }
  for (const u of b.units) b.start[u.side] += 3;
  const defs2 = b.units.filter((u) => u.side === 'D');
  b.objective = defs2.length ? [Math.round(defs2.reduce((q, u) => q + u.x, 0) / defs2.length), Math.round(defs2.reduce((q, u) => q + u.y, 0) / defs2.length)] : [S / 2, S / 2];
  updateSpotting(b, f);
  scoutReports(b);
  return b;
}

/** Give orders for a side's units. Units without a new order keep their last one. */
export function setOrders(b: WBattle, side: WSide, orders: Record<string, Order>) {
  for (const [id, o] of Object.entries(orders)) {
    const u = b.units.find((x) => x.id === id && x.side === side), ok = u && (b.sky ? skyOrder(b, u, o) : seaOrder(b, u, o));
    if (ok) b.orders[side][id] = ok;
  }
}

// ---------- combat ----------
/** Under someone's command: a general close by, the flagship of the fleet (an aircraft carrier) anywhere on this field, or one in the next sea. */
export const commanded = (b: WBattle, u: WUnit) => !!b.flagship?.includes(u.side) || b.units.some((g) => g.side === u.side && g.type === 'carrier' && active(g)) || nearGeneral(b, u);
const nearGeneral = (b: WBattle, u: WUnit) => b.units.some((g) => g.side === u.side && active(g) && stat(g).aura && dist(g, u) <= stat(g).aura!);

export function loseStrength(b: WBattle, e: WUnit, s: number, src?: string, w?: Arm) {
  const ship = !!stat(e).naval; // a big crew and damage control: ships are shaken far less than troops
  e.str -= 1; e.supp = Math.min(1.2, e.supp + (ship ? 0.2 : 0.4));
  if (e.str <= 0) { e.state = 'dead'; b.events.push({ s, k: 'kill', a: src, b: e.id, ...(w && w !== 'gun' ? { w } : {}) }); b.log.push(`R${b.round}: ${e.type} ${e.id} destroyed`); return; }
  b.events.push({ s, k: 'loss', a: src, b: e.id, ...(w && w !== 'gun' ? { w } : {}) });
  if (e.supp >= 1 && e.state !== 'routed') {
    const p = (e.str === 1 ? 0.5 : 0.2) * (commanded(b, e) ? 0.5 : 1) * (e.dug > 0 ? 0.6 : 1) * (ship ? 0.5 : 1);
    if (rnd(b) < p) { e.state = 'routed'; e.path = undefined; e.pathKey = undefined; b.events.push({ s, k: 'rout', b: e.id }); b.log.push(`R${b.round}: ${e.type} ${e.id} routs`); }
  }
}

/** Armour facing the shot: front ±45°, side, rear. */
export function armourFacing(e: WUnit, fromX: number, fromY: number) {
  const a = angleDiff(bearing(e.x, e.y, fromX, fromY), e.facing);
  return stat(e).armour[a <= 45 ? 0 : a <= 135 ? 1 : 2];
}
/** Chance that a hit costs a strength point. */
export const pierce = (armour: number, pen: number, soft: number) => (armour === 0 ? soft : pen > armour ? 1 : pen > armour * 0.7 ? 0.5 : 0);
function penetrates(b: WBattle, armour: number, pen: number, soft: number) {
  const c = pierce(armour, pen, soft);
  return c >= 1 ? true : c <= 0 ? false : rnd(b) < c;
}
/** Chance to hit a unit of this size at `r` metres, before cover, movement and nerves. */
export const aim = (w: Weapon, r: number, size: number) => w.acc * (1 - 0.7 * (r / w.range) ** 2) * (r < 250 ? 1.8 : 1) * (0.4 + 0.6 * size);
/** How much depth charges gain close in; farther off a rocket carries a light torpedo there (ASROC). */
export const depthCharge = (r: number) => (r < 1500 ? 2.2 : 0.9);
export const DC_PEN = 200;
/** Anti-ship missiles go out in pairs. */
export const strikeShots = (type: UnitType, naval: boolean) => (naval && type === 'fighter' ? 2 : AIR_STRIKE[type]!.shots);

/** Metres above its target from which a unit fires with an advantage. */
export const HIGH_GROUND = 20;
function shoot(b: WBattle, f: Battlefield, u: WUnit, e: WUnit, s: number, blind = false) {
  const w = stat(u).weapon!, r = dist(u, e), high = heightAt(f, u.x, u.y) - heightAt(f, e.x, e.y) > HIGH_GROUND;
  const dc = !!stat(e).sub && !!stat(u).asw; // depth charges and ASW torpedoes: deadly close in, poor at a distance
  const how: Arm = !stat(u).naval ? 'gun' : dc ? (r < 1500 ? 'dc' : 'asroc') : stat(u).sub || (w.atRange && r <= w.atRange && stat(e).naval) ? 'torp' : 'gun';
  // what swims or is thrown takes its time: it is not let go when it could not arrive within the round
  const until = how === 'torp' ? s + torpedoTime(r) : how === 'dc' ? s + 2 : how === 'asroc' ? s + 2 + Math.ceil(r / 2500) : s;
  if (until >= STEPS) return;
  const cov = protection(f, e) * (high ? 0.7 : 1);
  const firstShot = u.ambush && u.order.k === 'overwatch' ? 1.3 : 1; // a prepared ambush
  // cover already hides the target from spotting; once seen it only partly protects
  const p = aim(w, r, stat(e).size) * (1 - cov * 0.7) * (u.moving ? (stat(u).naval ? 0.8 : 0.5) : 1) * (e.moving === 'charge' ? CHARGE.dodge : e.moving ? 0.8 : 1)
    * (1 - u.supp * 0.5) * firstShot * (high ? 1.15 : 1) * (u.state === 'pinned' ? 0.4 : 1) * (0.4 + 0.2 * u.str) * (blind ? 0.3 : 1)
    * (dc ? depthCharge(r) : 1);
  u.ambush = false; u.reveal = 6; u.cd = w.rof;
  if (u.moving === null) u.facing = rotateToward(u.facing, bearing(u.x, u.y, e.x, e.y), 60);
  b.events.push({ s, k: 'fire', a: u.id, b: e.id, ...(how === 'gun' ? {} : { w: how, until }) });
  // the target's side now knows roughly where the fire came from
  if (!b.visible[e.side].includes(u.id)) b.visible[e.side].push(u.id);
  if (b.seen) b.seen[e.side][u.id] = s;
  b.intel[e.side][u.id] = [Math.round(u.x), Math.round(u.y), b.round];
  const pen = dc ? DC_PEN : w.atRange && r > w.atRange ? w.far ?? 10 : w.pen;
  if (until > s) run(b, u, e, how, until, p, pen, w.soft); else land(b, u.id, e, p, pen, w.soft, s, [u.x, u.y]);
}
const rotateToward = (from: number, to: number, max: number) => {
  const d = ((to - from + 540) % 360) - 180;
  return (from + Math.max(-max, Math.min(max, d)) + 360) % 360;
};

/** Who `u` would shoot at now, or undefined. */
export function pickTarget(b: WBattle, u: WUnit): WUnit | undefined {
  const w = stat(u).weapon;
  if (!w) return undefined;
  let cands = b.visible[u.side].map((id) => b.units.find((x) => x.id === id)!).filter((e) => present(e) && dist(u, e) <= w.range && (!stat(e).sub || !!stat(u).asw));
  const o = u.order;
  if (o.k === 'overwatch') cands = cands.filter((e) => angleDiff(bearing(u.x, u.y, e.x, e.y), o.bearing) <= (o.arc ?? 120) / 2 && dist(u, e) <= (o.range ?? w.range));
  if (o.k === 'target' || o.k === 'salvo') { const t = cands.find((e) => e.id === o.id); if (t) return t; }
  let best: WUnit | undefined, score = -1;
  for (const e of cands) {
    const arm = stat(e).armour[1], useful = arm === 0 ? w.soft : w.pen > arm * 0.7 ? 1 : 0.15;
    const sc = (useful * (e.state === 'routed' ? 0.3 : 1)) / (dist(u, e) + 200);
    if (sc > score) { score = sc; best = e; }
  }
  return best;
}

/** A barrage lands: shells fall around the aim point and everything within BLAST_R is shaken and may be hit — friend or foe. */
function impact(b: WBattle, f: Battlefield, m: WBattle['pending'][number], s: number) {
  const shells = m.str * 4;
  for (let k = 0; k < shells; k++) b.events.push({ s: s + (k % 3), k: 'impact', a: m.src, x: Math.round(m.at[0] + gauss(b) * BLAST_R * 0.5), y: Math.round(m.at[1] + gauss(b) * BLAST_R * 0.5) });
  b.events.push({ s, k: 'blast', a: m.src, x: Math.round(m.at[0]), y: Math.round(m.at[1]), r: BLAST_R });
  let caught = 0, hurt = 0;
  for (const e of b.units) {
    if (!present(e) || stat(e).sub) continue;
    const d = Math.hypot(e.x - m.at[0], e.y - m.at[1]);
    if (d > BLAST_R) continue;
    const near = 1 - d / BLAST_R;
    caught++;
    e.supp = Math.min(1.2, e.supp + 0.25 + 0.5 * near);
    const p = (0.25 + 0.5 * near) * (m.str / 3) * (0.5 + 0.5 * stat(e).size) * (1 - protection(f, e) * 0.6);
    if (rnd(b) < p && penetrates(b, stat(e).armour[2], 60, 0.85)) { loseStrength(b, e, s + 1, m.src); hurt++; }
    else b.events.push({ s: s + 1, k: 'hit', a: m.src, b: e.id });
  }
  b.log.push(`R${b.round}: barrage from ${m.src} — ${caught ? `${caught} unit${caught > 1 ? 's' : ''} caught in the blast, ${hurt} lost strength` : 'fell on empty ground'}`);
}

/** Fighters go for the enemy's aircraft: bombers first, each its own as far as there are enough. Both sides at once. */
function duels(b: WBattle, s: number) {
  const met = new Set<string>(), down: [WAir, WAir][] = [], count = new Map<string, number>();
  for (const a of b.air) {
    if (!a.alive || a.type !== 'fighter') continue;
    const t = b.air.filter((x) => x.alive && x.side !== a.side).sort((p, q) => (count.get(p.id) ?? 0) - (count.get(q.id) ?? 0) || +(q.type === 'bomber') - +(p.type === 'bomber') || (p.id < q.id ? -1 : 1))[0];
    if (!t) continue;
    count.set(t.id, (count.get(t.id) ?? 0) + 1); met.add(a.id);
    const hit = rnd(b) < DUEL[t.type as keyof typeof DUEL];
    b.events.push({ s, k: 'duel', a: a.id, b: t.id, ...(hit ? { n: 1 } : {}) });
    if (hit) down.push([a, t]);
  }
  for (const [a, t] of down) if (t.alive) { t.alive = false; b.events.push({ s, k: 'shotdown', a: a.id, b: t.id }); b.log.push(`R${b.round}: ${t.type} ${t.id} shot down by ${a.type}`); }
  return met;
}

/** One load of bombs, or a fighter's weapons, comes down on `t` and, from a bomber, on whoever stands round it. */
function bomb(b: WBattle, f: Battlefield, a: WAir, t: WUnit, area: boolean, s: number) {
  const spec = AIR_STRIKE[a.type]!, victims = area ? b.units.filter((e) => present(e) && !stat(e).sub && Math.hypot(e.x - t.x, e.y - t.y) <= BOMB_R) : [t];
  let hurt = 0;
  for (const v of victims) {
    let lost = false;
    // flown from far away, part of the bomb load stayed at home to make room for fuel
    const full = strikeShots(a.type, !!stat(v).naval) * (a.load ?? 1), sure = Math.floor(full);
    const shots = full > sure ? sure + (rnd(b) < full - sure ? 1 : 0) : sure;
    for (let k = 0; k < shots && present(v); k++) {
      v.supp = Math.min(1.2, v.supp + 0.2);
      const p = spec.acc * stat(v).size * (1 - protection(f, v) * 0.5) * (v === t ? 1 : 0.6);
      if (rnd(b) < p && penetrates(b, stat(v).armour[2], stat(v).naval ? spec.shipPen : spec.pen, spec.soft)) { loseStrength(b, v, s + 2, a.id); lost = true; }
    }
    if (lost) hurt++; else b.events.push({ s: s + 2, k: 'miss', a: a.id, b: v.id });
  }
  return { victims: victims.length, hurt };
}

/** `busy`: fighters with enemy aircraft to see to. A bomber at sea comes over once with all it has, but is shot at three
 *  times. */
function airStrikes(b: WBattle, f: Battlefield, s: number, naval: boolean, busy: Set<string>) {
  for (const a of b.air) {
    const when: readonly number[] = naval ? AIR_STEPS[a.type as 'fighter'] : AIR_STEPS.land, over = !naval || a.type !== 'bomber' || s === when[1];
    if (!a.alive || !when.includes(s) || (naval && s === when[0] && busy.has(a.id))) continue;
    const targets = b.visible[a.side].map((id) => b.units.find((x) => x.id === id)!).filter(present);
    if (!targets.length) continue;
    targets.sort((p, q) => stat(q).armour[0] - stat(p).armour[0] || (p.id < q.id ? -1 : 1));
    const t = targets[0];
    for (const g of b.units) {
      const aa = antiAir(b, g);
      if (!aa || g.side === a.side || !active(g) || dist(g, t) > aa.range) continue;
      spend(g, aa.w);
      if (rnd(b) < aa.pk * (g.str / 3) * (naval && a.type === 'bomber' && s === when[0] ? 0.5 : 1)) { a.alive = false; b.events.push({ s, k: 'shotdown', a: g.id, b: a.id, ...(aa.w === 'sm2' || aa.w === 'sm6' ? { w: aa.w } : {}) }); b.log.push(`R${b.round}: ${a.type} ${a.id} shot down by ${g.type}`); break; }
    }
    if (!a.alive || !over) continue;
    const area = a.type === 'bomber', loads = area && naval ? SEA_PASSES : 1, runs = new Map<WUnit, number>();
    let aim: WUnit | undefined = t; const before = b.events.length;
    for (let load = 0; load < loads; load++) {
      // what is left when a ship has gone down is for the next one near it
      if (load && !present(aim)) aim = targets.filter((x) => present(x) && dist(x, t) < 3000).sort((p, q) => dist(p, t) - dist(q, t))[0];
      if (!aim) break;
      const at: WUnit = aim, first = !runs.has(at); runs.set(at, (runs.get(at) ?? 0) + 1);
      const hit = bomb(b, f, a, at, area, s);
      if (first || hit.hurt) b.log.push(`R${b.round}: ${a.type} ${a.id} strikes ${at.type} ${at.id}${hit.victims > 1 ? ` and ${hit.victims - 1} more nearby` : ''} — ${hit.hurt ? `${hit.hurt} hit` : 'missed'}`);
    }
    b.events.splice(before, 0, ...[...runs].map(([at, n]): WEvent => ({ s, k: 'strike', a: a.id, b: at.id, x: Math.round(at.x), y: Math.round(at.y), r: area ? BOMB_R : 60, ...(n > 1 ? { n } : {}) })));
  }
}

// ---------- movement ----------
const SPEED_MULT: Record<Speed, number> = { fast: 1, normal: 0.75, careful: 0.55, charge: 0.75 * 1.5 };
/** Infantry on an assault charges when it sees an enemy within this many metres: half as fast again as it marches, bent
 *  low and harder to hit (`dodge`), without halting for its shots, which are as poor as anybody's on the move. Close to
 *  the enemy it stops and fires; under heavy fire (`nerve`) the charge ends and it goes on in bounds. */
export const CHARGE = { from: 500, to: 150, dodge: 0.6, nerve: 0.7 } as const;
function destination(b: WBattle, f: Battlefield, u: WUnit): { to: [number, number]; speed: Speed } | null {
  if (u.state === 'routed' || u.order.k === 'retreat') return { to: edgePoint(f, u.side, u.x, u.y), speed: 'fast' };
  if (u.order.k === 'move') return { to: u.order.to, speed: u.order.speed ?? 'normal' };
  if (u.order.k === 'assault') {
    const w = stat(u).weapon;
    // fire and movement: halt to shoot when the gun is ready, close in while reloading, stop on top of the enemy
    const seen = b.visible[u.side].map((id) => b.units.find((x) => x.id === id)!).filter((e) => present(e) && e.state !== 'routed');
    if (w && seen.some((e) => dist(u, e) <= (stat(u).naval ? (w.atRange ?? w.range) * 0.7 : stat(u).foot ? CHARGE.to : 450))) return null; // vehicles and ships keep a stand-off distance
    if (w && stat(u).foot && u.supp < CHARGE.nerve && seen.some((e) => dist(u, e) <= CHARGE.from)) return { to: u.order.to, speed: 'charge' };
    if (w && u.cd <= 0 && seen.some((e) => dist(u, e) <= w.range)) return null;
    return { to: u.order.to, speed: 'normal' };
  }
  return null;
}
/** Where a move really ends: the point asked for, or the middle of the last cell it can stand on (a ship sent inland stops at the coast). */
const endOf = (f: Battlefield, k: number, to: [number, number]): [number, number] => {
  const S = fieldSize(f) - 1, p: [number, number] = [Math.max(1, Math.min(S, to[0])), Math.max(1, Math.min(S, to[1]))];
  return cellIdx(f, ...p) === k ? p : cellCenter(f, k);
};
/** The way a unit would take and the seconds it needs, if nothing stops it; null when there is none. */
export function wayOf(f: Battlefield, u: WUnit, to: [number, number], speed: Speed = 'normal'): { pts: [number, number][]; time: number } | null {
  const st = stat(u), path = findPath(f, st, cellIdx(f, u.x, u.y), cellIdx(f, to[0], to[1]));
  if (!path) return null;
  const pts: [number, number][] = [[u.x, u.y]]; let time = 0;
  path.forEach((k, i) => {
    const [x, y] = pts[pts.length - 1], p = i === path.length - 1 ? endOf(f, k, to) : cellCenter(f, k), seg = Math.hypot(p[0] - x, p[1] - y);
    if (seg < 0.5) return;
    time += seg / (cellSpeed(st, f, k) / climbing((heightAt(f, ...p) - heightAt(f, x, y)) / seg)) / SPEED_MULT[speed]; pts.push(p);
  });
  return { pts, time };
}
function moveStep(b: WBattle, f: Battlefield, u: WUnit) {
  u.moving = null;
  if (u.state === 'pinned') return;
  const d = destination(b, f, u);
  if (!d) return;
  const st = stat(u), key = `${Math.round(d.to[0])},${Math.round(d.to[1])}`;
  if (u.pathKey !== key) { u.path = findPath(f, st, cellIdx(f, u.x, u.y), cellIdx(f, d.to[0], d.to[1])) ?? []; u.pathKey = key; }
  let budget = STEP_S * SPEED_MULT[d.speed];
  while (budget > 0 && u.path && u.path.length) {
    const k = u.path[0], [tx, ty] = u.path.length === 1 ? endOf(f, k, d.to) : cellCenter(f, k);
    const seg = Math.hypot(tx - u.x, ty - u.y);
    if (seg < 0.5) { u.path.shift(); continue; }
    const v = cellSpeed(st, f, k) / climbing((heightAt(f, tx, ty) - heightAt(f, u.x, u.y)) / seg), t = seg / v;
    u.facing = bearing(u.x, u.y, tx, ty);
    u.moving = d.speed; u.moved = true;
    if (t <= budget) { u.x = tx; u.y = ty; u.path.shift(); budget -= t; } else { const q = budget / t; u.x += (tx - u.x) * q; u.y += (ty - u.y) * q; budget = 0; }
  }
  if (u.moving) u.dug = 0;
  if (u.path && !u.path.length && (u.order.k === 'move' || u.order.k === 'assault') && u.state !== 'routed') { u.order = { k: 'hold' }; u.pathKey = undefined; }
}

// ---------- the round ----------
export function runRound(b: WBattle) {
  if (b.result) return;
  if (b.sky) { runSky(b); return; }
  const f = fieldOf(b);
  if (!b.objective) { // battles saved before M7
    const d = b.units.filter((u) => u.side === 'D');
    b.objective = d.length ? [d.reduce((a, u) => a + u.x, 0) / d.length, d.reduce((a, u) => a + u.y, 0) / d.length] : [6000, 6000];
  }
  b.events = []; b.track = {}; b.seen = { A: {}, D: {} };
  const naval = isSea(b.tile);
  b.before = Object.fromEntries(b.units.map((u) => [u.id, [u.str, u.state]]));
  for (const side of ['A', 'D'] as WSide[]) {
    for (const [id, o] of Object.entries(b.orders[side])) { const u = b.units.find((x) => x.id === id); if (u && active(u)) u.order = o; }
    b.orders[side] = {};
  }
  // a side that orders every unit back disengages in good order: the battle ends before the round is fought
  for (const side of ['A', 'D'] as WSide[]) {
    const act = b.units.filter((u) => u.side === side && active(u));
    if (act.length && act.every((u) => u.order.k === 'retreat')) {
      b.result = { winner: side === 'A' ? 'D' : 'A', reason: side === 'A' ? 'attacker withdrew' : 'defender withdrew' };
      for (const u of act) { u.state = 'gone'; b.events.push({ s: 0, k: 'gone', b: u.id }); }
      b.log.push(`Battle over: the ${side === 'A' ? 'attacker' : 'defender'} withdrew in good order`);
      b.round++;
      return;
    }
  }
  for (const u of b.units) {
    u.moved = false;
    if (!active(u) || !stat(u).indirect) continue;
    const o = u.order;
    if ((o.k === 'fire' || o.k === 'smoke') && Math.hypot(o.at[0] - u.x, o.at[1] - u.y) <= stat(u).indirect!.range) {
      if (o.k === 'smoke') { b.smokes.push({ x: o.at[0], y: o.at[1], r: 220, ttl: 30 }); b.events.push({ s: 2, k: 'smoke', a: u.id, x: o.at[0], y: o.at[1] }); }
      else b.pending.push({ side: u.side, at: o.at, round: b.round + 1, str: u.str, src: u.id }); // lands next round (§3.2)
      u.order = { k: 'hold' }; u.reveal = 8;
    }
  }
  const ships = b.units.some((u) => stat(u).naval), up = (side: WSide) => b.air.some((a) => a.alive && a.side === side); b.fly = undefined;
  const busy = new Set(up('A') && up('D') ? b.air.filter((a) => a.alive && a.type === 'fighter').map((a) => a.id) : []);
  for (let s = 0; s < STEPS; s++) {
    if (s % 2 === 0) updateSpotting(b, f, s);
    for (const u of b.units) if (present(u) && u.state !== 'dead') { const was = s ? u.moving : null; moveStep(b, f, u); if (u.moving !== was) b.events.push({ s, k: 'pace', a: u.id, pace: u.moving }); }
    if (s === 6) for (const m of b.pending.filter((p) => p.round === b.round)) impact(b, f, m, s);
    if (s === AIR_STEPS.duel && busy.size) duels(b, s);
    if (b.air.length) airStrikes(b, f, s, naval, busy);   // at sea, close to their carriers, fighters attack three times a round
    for (const u of b.units) {
      if (!active(u) || !stat(u).weapon || (stat(u).naval && f.cover[cellIdx(f, u.x, u.y)] !== Cover.Water)) continue;
      u.cd = Math.max(0, u.cd - STEP_S);
      if (u.cd > 0 || u.moving === 'fast') continue;
      const t = pickTarget(b, u);
      if (t) shoot(b, f, u, t, s);
      else if (!u.moving && u.order.k !== 'overwatch') {
        // suppressive fire into the spot an enemy was last seen in (this round or the last)
        const w = stat(u).weapon!;
        const sus = Object.entries(b.intel[u.side]).map(([id, v]) => ({ e: b.units.find((x) => x.id === id)!, v }))
          .filter(({ e, v }) => e && present(e) && e.state !== 'routed' && (!stat(e).sub || !!stat(u).asw) && b.round - v[2] <= 1 && Math.hypot(v[0] - u.x, v[1] - u.y) <= w.range && Math.hypot(v[0] - e.x, v[1] - e.y) < 150)
          .sort((p, q) => Math.hypot(p.v[0] - u.x, p.v[1] - u.y) - Math.hypot(q.v[0] - u.x, q.v[1] - u.y))[0];
        if (sus) shoot(b, f, u, sus.e, s, true);
      }
    }
    if (ships) seaStep(b, f, s);
    for (const u of b.units) {
      if (!present(u)) continue;
      u.reveal = Math.max(0, u.reveal - 1);
      u.supp = Math.max(0, u.supp - (commanded(b, u) ? 0.06 : 0.03));
      if (u.state === 'ok' && u.supp >= 1) { u.state = 'pinned'; b.events.push({ s, k: 'pinned', b: u.id }); }
      else if (u.state === 'pinned' && u.supp < 0.6) u.state = 'ok';
      if ((u.state === 'routed' || u.order.k === 'retreat') && atEdge(f, u)) { u.state = 'gone'; b.events.push({ s, k: 'gone', b: u.id }); b.log.push(`R${b.round}: ${u.type} ${u.id} left the field`); }
      (b.track[u.id] ??= []).push(Math.round(u.x), Math.round(u.y), Math.round(u.facing));
    }
    for (const sm of b.smokes) sm.ttl--;
    b.smokes = b.smokes.filter((sm) => sm.ttl > 0);
  }
  delete b.fly;
  b.pending = b.pending.filter((p) => p.round > b.round);
  for (const u of b.units) if (active(u) && !u.moved && u.order.k === 'dig' && !stat(u).naval) u.dug = Math.min(3, u.dug + 1);
  updateSpotting(b, f);
  satRecon(b, f);
  scoutReports(b);
  // a side still fights while it has guns, or a ship or unit on the field with its aircraft still flying (a carrier group)
  // (ships lending fire to a land battle cannot hold the ground)
  const fights = (u: WUnit) => active(u) && (naval || !stat(u).naval);
  const alive = (side: WSide) => b.units.some((u) => u.side === side && fights(u) && (stat(u).weapon || stat(u).indirect))
    || (b.units.some((u) => u.side === side && fights(u)) && b.air.some((a) => a.side === side && a.alive));
  const a = alive('A'), d = alive('D');
  if (!a) b.result = { winner: 'D', reason: b.units.some((u) => u.side === 'A' && u.state === 'gone') ? 'attacker withdrew' : 'attacker destroyed' };
  else if (!d) b.result = { winner: 'A', reason: b.units.some((u) => u.side === 'D' && u.state === 'gone') ? 'defender routed' : 'defender destroyed' };
  else {
    // an army whose fighting strength falls below 30% of what it started with breaks (§3.3 morale, side-wide)
    const ratio = (side: WSide) => sideStrength(b, side) / Math.max(1, b.start[side]);
    const ra = ratio('A'), rd = ratio('D');
    // the position: attackers on it and no defender left there
    const near = (side: WSide) => b.units.filter((u) => u.side === side && active(u) && (stat(u).weapon || stat(u).indirect) && Math.hypot(u.x - b.objective[0], u.y - b.objective[1]) < 1200).reduce((q, u) => q + u.str, 0);
    const took = !naval && near('A') >= 3 && near('D') === 0; // at sea there is no position to take: sink or drive off the enemy
    if (rd < 0.3 && rd <= ra) { b.result = { winner: 'A', reason: 'defence broke' }; breakSide(b, 'D'); }
    else if (ra < 0.3) { b.result = { winner: 'D', reason: 'attack broke' }; breakSide(b, 'A'); }
    else if (took && sideStrength(b, 'A') > sideStrength(b, 'D')) { b.result = { winner: 'A', reason: 'position taken' }; breakSide(b, 'D'); }
    else if (b.round >= MAX_ROUNDS) b.result = took ? { winner: 'A', reason: 'position taken' } : { winner: 'D', reason: 'defender held out' };
  }
  if (b.result) b.log.push(`Battle over: ${b.result.winner === 'A' ? 'attacker' : 'defender'} wins (${b.result.reason})`);
  b.round++;
}

/** Remaining strength of each unit after the battle (0 = destroyed). Routed units that left the field survive. */
export const survivors = (b: WBattle) => Object.fromEntries([...b.units.map((u) => [u.id, u.state === 'dead' ? 0 : u.str] as const), ...b.air.map((a) => [a.id, a.alive ? 3 : 0] as const)]);

/** The losing side falls back: everything still on the field counts as routed and leaves. */
function breakSide(b: WBattle, side: WSide) { for (const u of b.units) if (u.side === side && active(u)) u.state = 'routed'; }

export const sideStrength = (b: WBattle, side: WSide) => b.units.filter((u) => u.side === side && active(u) && (isSea(b.tile) || !stat(u).naval)).reduce((a, u) => a + u.str, 0);
