// Map and unit helpers shared by the AI modules.
import { TILES, isLand, isSea } from '../map';
import type { GameState, Player, Unit } from '../types';
import { domainOf, movesLeft, reachLeft, ownCities, unfriendlyOwners, unitsAt, withinCapitalReach } from '../engine/helpers';
import { findPath } from '../engine/military';
import { VALUE } from './personality';

export const coastal = (t: number) => TILES[t].neighbors.some((n) => isSea(n));
export const sourceCount = (s: GameState, t: number) => s.tiles[t].sources.grain + s.tiles[t].sources.iron + s.tiles[t].sources.oil;

/** Can `u` get to `dest` this turn without oil boosts (and without ending on a disembark, unless allowed)? */
export function reach(s: GameState, u: Unit, dest: number, budget = movesLeft(u), allowDisembark = false) {
  const path = findPath(s, u, dest);
  return !!path && (allowDisembark || !path.unloadAll) && (path.unloadAll || path.cost <= Math.min(budget, reachLeft(u)));
}

/** Fighting value of unfriendly land/air units on a tile. */
export function defenseOf(s: GameState, tile: number, pid: string) {
  let v = 0;
  for (const o of unfriendlyOwners(s, tile, pid, true)) for (const u of unitsAt(s, tile, o)) if (!u.raid && domainOf(u.type) !== 'sea') v += VALUE[u.type];
  return v;
}

/** Land distance from every land tile to the nearest seed tile. */
export function landDistance(seeds: Iterable<number>): Map<number, number> {
  const dist = new Map<number, number>();
  let frontier: number[] = [];
  for (const t of seeds) if (isLand(t) && !dist.has(t)) { dist.set(t, 0); frontier.push(t); }
  for (let d = 1; frontier.length; d++) {
    const next: number[] = [];
    for (const t of frontier) for (const n of TILES[t].neighbors) {
      if (!isLand(n) || dist.has(n)) continue;
      dist.set(n, d);
      next.push(n);
    }
    frontier = next;
  }
  return dist;
}

/** Land tiles where a target nation has cities or units. */
export function targetTiles(s: GameState, isTgt: (o: string) => boolean): number[] {
  const out: number[] = [];
  for (let t = 0; t < s.tiles.length; t++) {
    if (!isLand(t)) continue;
    if (Object.entries(s.tiles[t].cities).some(([o, n]) => n > 0 && isTgt(o)) || unitsAt(s, t).some((u) => isTgt(u.owner))) out.push(t);
  }
  return out;
}

/** Land units free to move, leaving the cheapest unit on each own city tile (two on the capital). */
export function movableUnits(s: GameState, p: Player, nonCombat = false): Unit[] {
  const keepHome = new Set<string>();
  const byTile = new Map<number, Unit[]>();
  for (const u of Object.values(s.units)) {
    if (u.owner !== p.id || domainOf(u.type) !== 'land' || u.carriedBy) continue;
    if (u.type === 'sam' || u.type === 'aaa') { keepHome.add(u.id); continue; } // air defense stays put
    if (!byTile.has(u.tile)) byTile.set(u.tile, []);
    byTile.get(u.tile)!.push(u);
  }
  for (const [tile, list] of byTile) {
    if (!ownCities(s, tile, p.id)) continue;
    const keep = tile === p.capitalTile ? 2 : 1;
    [...list].sort((a, b) => VALUE[a.type] - VALUE[b.type]).slice(0, keep).forEach((u) => keepHome.add(u.id));
  }
  return Object.values(s.units).filter((u) => u.owner === p.id && domainOf(u.type) === 'land' && !u.carriedBy && !u.battle && !u.raid
    && isLand(u.tile) && movesLeft(u) > 0 && withinCapitalReach(s, p, u.tile) && !keepHome.has(u.id) && u.id !== p.capitalGeneral
    && !(nonCombat && u.fought));
}
