// The seas: fish and offshore oil in sea territories, exclusive economic zones (EEZ) that overlap
// into disputes, merchant sea lanes between nations, and pirates who prey on unescorted shipping.
// Security is a choice: patrol alone, lean on allies, or vote an international task force.
import { TILES, isSea } from '../map';
import { rand } from '../rng';
import type { GameState, MarineKind, Player, SeaLane } from '../types';
import { check, getPlayer, log, money, newId, pay, priceOf, systemChat } from './helpers';
import { adjustRelation, alliesOf, inForce, relationOf, sanctioned } from './worldrules';

// ---------- what the seas hold (fixed geography, the same in every game) ----------
const OIL_SEAS: Record<string, number> = {
  'North Sea': 2, 'Gulf of Mexico': 2, 'Gulf of Mexico II': 2, 'Gulf of Mexico III': 1, 'Caspian Sea': 2, 'Arabian Sea': 1,
  'South China Sea': 1, 'South China Sea II': 1, 'South China Sea III': 1, 'Caribbean': 1, 'Bering Sea': 1, 'Sea of Okhotsk': 1,
  'East Sea': 1, 'Yellow Sea': 1, 'Mediterranean V': 1, 'Bay of Bengal': 1, 'South Atlantic II': 1, 'Gulf of Alaska': 1,
};
const RICH_FISH: Record<string, number> = {
  'Bering Sea': 3, 'Sea of Okhotsk': 3, 'North Sea': 3, 'East Sea': 3, 'Yellow Sea': 2, 'South China Sea': 2, 'Gulf of Alaska': 3,
  'North Atlantic': 3, 'Baltic Sea': 2, 'Bay of Bengal': 2, 'Arabian Sea': 2, 'Coral Sea': 2, 'Caribbean': 2, 'Mediterranean': 2,
};
/** Piracy hot spots and how bad they get when no one patrols (0-1). */
export const PIRATE_WATERS: Record<string, number> = {
  'Arabian Sea': 0.6, 'Arabian Sea II': 0.45, 'Red Sea': 0.5, 'Indian Ocean': 0.3, 'Bay of Bengal': 0.3, 'Bay of Bengal II': 0.25,
  'South China Sea': 0.35, 'South China Sea II': 0.4, 'South China Sea IV': 0.3, 'Caribbean': 0.3, 'Caribbean II': 0.25,
  'South Atlantic II': 0.35, 'Gulf of Mexico III': 0.15,
};
const hash = (n: number) => { let x = (n * 2654435761) >>> 0; x ^= x >>> 13; x = Math.imul(x, 1274126177) >>> 0; return (x ^ (x >>> 16)) / 4294967296; };
let coast: boolean[] | null = null;
const coastal = (t: number) => (coast ??= TILES.map((x) => x.kind === 'sea' && x.neighbors.some((n) => !isSea(n))))[t];

export interface MarineRes { fish: number; oil: number }
const marineCache = new Map<number, MarineRes>();
/** Fish stocks (0-3) and offshore oil fields (0-2) of a sea territory. */
export function marineOf(t: number): MarineRes {
  let m = marineCache.get(t);
  if (!m) {
    const T = TILES[t];
    if (T.kind !== 'sea') m = { fish: 0, oil: 0 };
    else {
      const h = hash(t);
      const fish = RICH_FISH[T.name] ?? (coastal(t) ? 1 + (h < 0.35 ? 1 : 0) : h < 0.25 ? 1 : 0);
      const oil = OIL_SEAS[T.name] ?? (coastal(t) && hash(t + 7919) < 0.12 ? 1 : 0);
      m = { fish: /Arctic|Southern/.test(T.name) && !RICH_FISH[T.name] ? Math.min(fish, 1) : fish, oil };
    }
    marineCache.set(t, m);
  }
  return m;
}

export const MARINE_COST: Record<MarineKind, { dev: number; iron: number; oil?: number }> = { fishery: { dev: 5, iron: 1 }, rig: { dev: 10, iron: 4, oil: 1 } };
export const MARINE_YIELD: Record<MarineKind, number> = { fishery: 2, rig: 3 };
export const MARINE_LABEL: Record<MarineKind, string> = { fishery: 'fishing fleet', rig: 'offshore oil rig' };
export const WARSHIPS = ['destroyer', 'cruiser', 'battleship', 'carrier'] as const;
export const LANE_COST = { dev: 8, iron: 2 };
export const MAX_LANES = 3;

// ---------- exclusive economic zones ----------
/** Nations whose coastal cities give them a claim to this sea (its EEZ). Two or more: disputed waters. */
export function eezClaimants(s: GameState, t: number): string[] {
  if (!isSea(t)) return [];
  const award = s.seaAwards?.[t];
  if (award && s.players.find((p) => p.id === award)?.alive) return [award];
  const out = new Set<string>();
  for (const n of TILES[t].neighbors) {
    if (isSea(n)) continue;
    for (const [o, c] of Object.entries(s.tiles[n].cities)) if (c > 0 && !getPlayerSafe(s, o)?.isIndependent) out.add(o);
  }
  return [...out];
}
const getPlayerSafe = (s: GameState, id: string) => s.players.find((p) => p.id === id);
export const disputed = (s: GameState, t: number) => eezClaimants(s, t).length >= 2;

/** Warships of each nation in a sea territory. */
function navies(s: GameState, t: number) {
  const m = new Map<string, number>();
  for (const u of Object.values(s.units)) if (u.tile === t && (WARSHIPS as readonly string[]).includes(u.type) && !u.battle) m.set(u.owner, (m.get(u.owner) ?? 0) + 1);
  return m;
}
/** Who keeps `owner` from working its facilities here: another nation with more warships on the spot (allies side with the owner).
 *  Under the Law of the Sea only a hostile navy blockades. */
export function blockadedBy(s: GameState, t: number, owner: string): string | null {
  const nv = navies(s, t);
  if (!nv.size) return null;
  const friends = new Set([owner, ...alliesOf(s, owner)]);
  const mine = [...nv].filter(([o]) => friends.has(o)).reduce((a, [, n]) => a + n, 0);
  const law = inForce(s, 'law_of_the_sea');
  let worst: string | null = null, most = mine;
  for (const [o, n] of nv) {
    if (friends.has(o) || n <= most) continue;
    if (law && relationOf(s, o, owner) > -50) continue;
    worst = o; most = n;
  }
  return worst;
}

// ---------- actions ----------
/** Put a fishing fleet or an oil rig to work in a sea territory: your EEZ (shared if disputed), or the high seas where your warships are. */
export function buildMarine(s: GameState, pid: string, tile: number, kind: MarineKind) {
  check(s.phase === 'econ_purchase', 'Sea facilities are built in the purchase phase');
  check(kind === 'fishery' || kind === 'rig', 'Unknown facility');
  check(TILES[tile] && isSea(tile), 'Pick a sea territory');
  const p = getPlayer(s, pid);
  const claim = eezClaimants(s, tile);
  const highSeas = claim.length === 0;
  check(claim.includes(pid) || (highSeas && (navies(s, tile).get(pid) ?? 0) > 0),
    highSeas ? 'On the high seas you need a warship there first' : 'Those waters are another nation\'s EEZ');
  const m = marineOf(tile), cap = kind === 'fishery' ? m.fish : m.oil;
  const ts = s.tiles[tile];
  const used = (ts.marine ?? []).filter((x) => x.kind === kind).length;
  check(cap > 0, kind === 'fishery' ? 'No fish stocks worth working here' : 'No offshore oil here');
  check(used < cap, `The ${kind === 'fishery' ? 'fish stocks' : 'oil fields'} here are fully worked (${used}/${cap})`);
  check(blockadedBy(s, tile, pid) === null, 'A stronger foreign navy controls these waters');
  pay(p, MARINE_COST[kind], `a ${MARINE_LABEL[kind]}`);
  (ts.marine ??= []).push({ owner: pid, kind });
  const rivals = claim.filter((o) => o !== pid);
  if (rivals.length && !inForce(s, 'law_of_the_sea')) {
    for (const o of rivals) adjustRelation(s, pid, o, -6, 'sea');
    log(s, `⚓ ${p.name} put a ${MARINE_LABEL[kind]} into the disputed waters of ${TILES[tile].name}, claimed also by ${rivals.map((o) => getPlayer(s, o).name).join(', ')}.`);
  } else log(s, `⚓ ${p.name} put a ${MARINE_LABEL[kind]} to work in ${TILES[tile].name}.`);
}

/** Sea route between two nations' coasts (through sea territories only), shortest first. */
export function lanePath(s: GameState, a: string, b: string): number[] | null {
  const ports = (pid: string) => {
    const out = new Set<number>();
    s.tiles.forEach((ts, t) => { if ((ts.cities[pid] ?? 0) > 0) for (const n of TILES[t].neighbors) if (isSea(n)) out.add(n); });
    return out;
  };
  const from = ports(a), to = ports(b);
  if (!from.size || !to.size) return null;
  const prev = new Map<number, number>();
  let frontier = [...from];
  for (const t of frontier) prev.set(t, -1);
  let hit = -1;
  for (const t of frontier) if (to.has(t)) { hit = t; break; }
  while (hit < 0 && frontier.length) {
    const next: number[] = [];
    for (const t of frontier) for (const n of TILES[t].neighbors) {
      if (!isSea(n) || prev.has(n)) continue;
      prev.set(n, t); next.push(n);
      if (to.has(n) && hit < 0) hit = n;
    }
    frontier = next;
  }
  if (hit < 0) return null;
  const path: number[] = [];
  for (let t = hit; t !== -1; t = prev.get(t)!) path.unshift(t);
  return path;
}

export function establishLane(s: GameState, pid: string, to: string) {
  check(s.phase === 'econ_purchase', 'Sea lanes are opened in the purchase phase');
  const p = getPlayer(s, pid), q = getPlayer(s, to);
  check(q.id !== pid && q.alive && !q.isIndependent, 'Pick another nation');
  check((p.lanes ?? []).length < MAX_LANES, `At most ${MAX_LANES} sea lanes`);
  check(!(p.lanes ?? []).some((l) => l.to === to), `You already ship to ${q.name}`);
  check(!sanctioned(s, pid) && !sanctioned(s, to), 'Sanctions stop the trade');
  check(relationOf(s, pid, to) > -20, `${q.name} will not open its ports to you`);
  const path = lanePath(s, pid, to);
  check(path, `No sea route between your coasts and ${q.name}'s`);
  pay(p, LANE_COST, 'a merchant fleet');
  (p.lanes ??= []).push({ id: newId(s, 'lane'), to, path: path!, est: s.turn });
  adjustRelation(s, pid, to, 4, 'trade');
  log(s, `🚢 ${p.name} opened a sea lane to ${q.name} (${path!.length} sea territories).`);
}
export function closeLane(s: GameState, pid: string, laneId: string) {
  const p = getPlayer(s, pid);
  const l = (p.lanes ?? []).find((x) => x.id === laneId);
  check(l, 'No such sea lane');
  p.lanes = p.lanes!.filter((x) => x.id !== laneId);
  log(s, `${p.name} closed its sea lane to ${getPlayer(s, l!.to).name}.`);
}

// ---------- protection ----------
/** Is this stretch of the lane escorted? Your warships, your allies', or — with an international task force in force — anyone's. */
export function escorted(s: GameState, owner: string, t: number) {
  const nv = navies(s, t);
  if (!nv.size) return false;
  if (inForce(s, 'maritime_task_force')) return true;
  const friends = new Set([owner, ...alliesOf(s, owner)]);
  return [...nv.keys()].some((o) => friends.has(o));
}
export const piracyAt = (s: GameState, t: number) => s.piracy?.[t] ?? (PIRATE_WATERS[TILES[t].name] ?? 0) * 0.6;
/** Chance a lane loses a ship to pirates this turn. */
export function laneRisk(s: GameState, owner: string, lane: SeaLane) {
  let safe = 1;
  for (const t of lane.path) {
    const pr = piracyAt(s, t);
    if (pr <= 0) continue;
    safe *= 1 - pr * 0.45 * (escorted(s, owner, t) ? 0.15 : 1);
  }
  return 1 - safe;
}
/** Money a lane earns its owner (and its partner, half) a turn. */
export const laneIncome = (s: GameState, lane: SeaLane) => 3 * (inForce(s, 'free_trade') ? 1.5 : 1) * (1 + Math.min(0.5, lane.path.length / 20));

// ---------- the turn ----------
export function maritimeTurn(s: GameState) {
  const nations = s.players.filter((p) => p.alive && !p.isIndependent);
  // 1. pirates: they grow where no one patrols and shrink under patrols (faster with a task force)
  s.piracy ??= {};
  const tf = inForce(s, 'maritime_task_force');
  for (let t = 0; t < TILES.length; t++) {
    const base = PIRATE_WATERS[TILES[t].name];
    if (!base) continue;
    const cur = piracyAt(s, t);
    const patrols = navies(s, t).size;
    const next = patrols ? cur - (tf ? 0.25 : 0.15) * patrols : cur + 0.05 + rand(s) * 0.04;
    s.piracy[t] = Math.round(Math.max(0, Math.min(Math.min(0.85, base * 1.4), next)) * 100) / 100;
  }
  // 2. sea facilities: work unless blockaded; disputes sour relations
  const friction = new Set<string>();
  s.tiles.forEach((ts, t) => {
    if (!ts.marine?.length) return;
    ts.marine = ts.marine.filter((m) => nations.some((p) => p.id === m.owner));
    const claim = eezClaimants(s, t);
    for (const m of ts.marine) {
      const p = getPlayer(s, m.owner);
      const by = blockadedBy(s, t, m.owner);
      if (by) { (p.marineBlocked ??= []).push(t); continue; }
      if (m.kind === 'fishery') p.res.grain += MARINE_YIELD.fishery; else p.res.oil += MARINE_YIELD.rig;
      if (!inForce(s, 'law_of_the_sea')) for (const o of claim) if (o !== m.owner && !friction.has(m.owner + o + t)) { friction.add(m.owner + o + t); adjustRelation(s, m.owner, o, -1, 'sea'); }
    }
  });
  // 3. merchant shipping: income, and pirate attacks on unescorted stretches
  for (const p of nations) {
    p.lanes = (p.lanes ?? []).filter((l) => { const q = s.players.find((x) => x.id === l.to); return q?.alive && !sanctioned(s, p.id) && !sanctioned(s, l.to); });
    for (const l of p.lanes) {
      if ((l.suspendedUntil ?? -1) >= s.turn) continue;
      const q = getPlayer(s, l.to);
      if (rand(s) < laneRisk(s, p.id, l)) {
        const where = [...l.path].sort((a, b) => piracyAt(s, b) * (escorted(s, p.id, b) ? 0.15 : 1) - piracyAt(s, a) * (escorted(s, p.id, a) ? 0.15 : 1))[0];
        const ransom = money(Math.min(p.res.dev, 3 * priceOf(p)));
        p.res.dev = money(p.res.dev - ransom);
        l.suspendedUntil = s.turn + 1;
        l.attacks = (l.attacks ?? 0) + 1;
        log(s, `☠ Pirates seized a ${p.name} merchant ship bound for ${q.name} in ${TILES[where].name}. Ransom ${ransom}; the lane is shut next turn.`);
        systemChat(s, `☠ Pirates hit ${p.name}'s shipping in ${TILES[where].name}. Escort your sea lanes.`);
        continue;
      }
      const inc = laneIncome(s, l);
      p.res.dev = money(p.res.dev + inc * priceOf(p));
      q.res.dev = money(q.res.dev + (inc / 2) * priceOf(q));
    }
  }
}

/** Reset per-turn notes before the turn's maritime update. */
export function clearMarineNotes(s: GameState) { for (const p of s.players) p.marineBlocked = undefined; }
export type { Player };
