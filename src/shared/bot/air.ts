// AI use of the air-defense system: rules of engagement, research, airbases, radars, SAMs.
import { AIRBASE_COST, RADAR_COST, TECH_MAX, UNITS } from '../data';
import { TECH_BY_ID, canResearch, has, inResearch, type TechId } from '../tech';
import { bearing, distKm, techOf } from '../engine/airdefense';
import { canPay, ownCities } from '../engine/helpers';
import type { Action, AirPolicy, GameState, Player, TechTrack, UnitType } from '../types';

export function desiredPolicy(p: Player): AirPolicy {
  switch (p.botStyle) {
    case 'expansionist': case 'opportunist': return 'free';
    case 'dictator': return p.botMemory?.mood === 'hostile' ? 'free' : 'tight';
    default: return 'tight';
  }
}

export function policyAction(p: Player): Action | null {
  const want = desiredPolicy(p);
  return (p.airPolicy ?? 'tight') === want ? null : { t: 'setAirPolicy', policy: want };
}

/** How much of the build budget goes to air defense, by personality. */
const DEFENSIVE: Record<string, number> = { neutral: 1, merchant: 0.9, dictator: 0.7, opportunist: 0.5, expansionist: 0.3 };

/**
 * One air-defense purchase if the nation can spare it, else null.
 * `canBuild(tile)` says whether the tile can still place an item this turn.
 */
export function airDefensePurchase(s: GameState, p: Player, canBuild: (tile: number) => boolean): Action | null {
  if (s.turn < 2 || p.capitalTile === null) return null;
  const cap = p.capitalTile;
  const keen = DEFENSIVE[p.botStyle ?? 'opportunist'] ?? 0.5;
  const reserve = 4 + (1 - keen) * 16; // keep this much money for the army
  const spare = (cost: { dev: number }) => canPay(p, cost) && p.res.dev - cost.dev >= reserve;
  const ts = s.tiles[cap];
  const fighters = Object.values(s.units).filter((u) => u.owner === p.id && u.type === 'fighter').length;
  const sams = Object.values(s.units).filter((u) => u.owner === p.id && u.type === 'sam' && u.tile === cap).length;

  if (fighters > 0 && !(ts.airbases?.[p.id]) && canBuild(cap) && spare(AIRBASE_COST)) return { t: 'buy', item: 'airbase', tile: cap };
  if (techOf(p, 'radar') > 0 && !ts.radars?.some((r) => r.owner === p.id) && canBuild(cap) && spare(RADAR_COST)) {
    return { t: 'buy', item: 'radar', tile: cap, facing: Math.round(threatBearing(s, p, cap)) };
  }
  if (keen < 0.5) return null;
  if (techOf(p, 'sam') > 0 && sams < (keen >= 0.9 ? 3 : 2) && canBuild(cap) && spare(UNITS.sam.cost)) return { t: 'buy', item: 'sam', tile: cap };
  return null;
}

/** The air-war technology this nation would research next, or what that needs first; null: something else may go first. */
export function airWish(s: GameState, p: Player): TechId | null {
  if (p.capitalTile === null || s.turn < (has(p, 'industrialization') ? 2 : 6)) return null;   // factories first
  const keen = DEFENSIVE[p.botStyle ?? 'opportunist'] ?? 0.5;
  const own = Object.values(s.units).filter((u) => u.owner === p.id), n = (t: UnitType) => own.filter((u) => u.type === t).length;
  const next = (track: TechTrack) => (techOf(p, track) < TECH_MAX[track] ? toward(p, `${track}_${techOf(p, track) + 1}` as TechId) : null);
  if (techOf(p, 'radar') === 0) return next('radar');
  if (keen < 0.5) return s.turn >= 5 && n('fighter') + n('bomber') > 2 ? next('ecm') : null;
  if (s.turn >= 3 && techOf(p, 'sam') === 0) return next('sam');
  // a neighbour with missiles: better batteries, up to THAAD
  if (s.turn >= 4 && n('sam') > 0 && s.players.some((q) => q.id !== p.id && !q.isIndependent && (q.hasEnrichTech || has(q, 'srbm')))) { const a = next('sam'); if (a) return a; }
  if (n('fighter') > 1 && techOf(p, 'avionics') === 0) return next('avionics');
  if (s.turn >= 6 && p.res.dev > 70) for (const t of ['radar', 'sam', 'avionics'] as TechTrack[]) { const a = next(t); if (a) return a; }
  return null;
}
/** The first step on the way to a technology that can be started now (null while one of them is in the laboratory). */
function toward(p: Player, id: TechId): TechId | null {
  if (inResearch(p, id)) return null;
  if (canResearch(p, id)) return id;
  for (const r of TECH_BY_ID[id].requires) if (!has(p, r)) return toward(p, r);
  return null;
}

/** Bearing from `from` to the nearest rival city (where an air threat comes from). */
function threatBearing(s: GameState, p: Player, from: number) {
  let best = -1, bestD = Infinity;
  s.tiles.forEach((ts, t) => {
    for (const [o, n] of Object.entries(ts.cities)) {
      if (!n || o === p.id) continue;
      const other = s.players.find((x) => x.id === o);
      if (!other || other.isIndependent || ownCities(s, t, p.id)) continue;
      const d = distKm(from, t);
      if (d < bestD) { bestD = d; best = t; }
    }
  });
  return best < 0 ? 0 : bearing(from, best);
}
