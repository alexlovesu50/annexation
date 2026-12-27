// AI use of the air-defense system: rules of engagement, research, airbases, radars, SAMs.
import { AIRBASE_COST, RADAR_COST, TECH_COSTS, TECH_MAX, UNITS } from '../data';
import { has } from '../tech';
import { bearing, distKm, techOf } from '../engine/airdefense';
import { canPay, ownCities } from '../engine/helpers';
import type { Action, AirPolicy, GameState, Player, TechTrack } from '../types';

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
  const research = (track: TechTrack): Action | null => {
    const tier = techOf(p, track);
    if (tier >= TECH_MAX[track] || p.techTurn?.[track] === s.turn) return null;
    return spare(TECH_COSTS[tier]) ? { t: 'buyTech', track } : null;
  };
  const ts = s.tiles[cap];
  const fighters = Object.values(s.units).filter((u) => u.owner === p.id && u.type === 'fighter').length;
  const sams = Object.values(s.units).filter((u) => u.owner === p.id && u.type === 'sam' && u.tile === cap).length;

  if (fighters > 0 && !(ts.airbases?.[p.id]) && canBuild(cap) && spare(AIRBASE_COST)) return { t: 'buy', item: 'airbase', tile: cap };
  const r1 = techOf(p, 'radar') === 0 ? research('radar') : null;
  if (r1) return r1;
  if (techOf(p, 'radar') > 0 && !ts.radars?.some((r) => r.owner === p.id) && canBuild(cap) && spare(RADAR_COST)) {
    return { t: 'buy', item: 'radar', tile: cap, facing: Math.round(threatBearing(s, p, cap)) };
  }
  if (keen < 0.5) return s.turn >= 5 && fighters + bombers(s, p) > 2 ? research('ecm') : null;
  if (s.turn >= 3 && techOf(p, 'sam') === 0) { const a = research('sam'); if (a) return a; }
  if (techOf(p, 'sam') > 0 && sams < (keen >= 0.9 ? 3 : 2) && canBuild(cap) && spare(UNITS.sam.cost)) return { t: 'buy', item: 'sam', tile: cap };
  // a neighbour with missiles: better batteries, up to THAAD
  if (s.turn >= 4 && sams > 0 && s.players.some((q) => q.id !== p.id && !q.isIndependent && (q.hasEnrichTech || has(q, 'srbm')))) { const a = research('sam'); if (a) return a; }
  if (fighters > 1 && techOf(p, 'avionics') === 0) { const a = research('avionics'); if (a) return a; }
  if (s.turn >= 6 && p.res.dev > 70) {
    for (const t of ['radar', 'sam', 'avionics'] as TechTrack[]) { const a = research(t); if (a) return a; }
  }
  return null;
}

function bombers(s: GameState, p: Player) {
  return Object.values(s.units).filter((u) => u.owner === p.id && u.type === 'bomber').length;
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
