// AI use of conventional ballistic missiles: keep a small arsenal, fire at the richest enemy stack in range.
import type { Action, GameState, Player } from '../types';
import { has } from '../tech';
import { TILES, tilesWithin } from '../map';
import { canPay, ownCities, priceOf, unitsAt } from '../engine/helpers';
import { bound } from '../engine/worldrules';
import { irradiated, jammed } from '../engine/blast';
import { MISSILES, MISSILE_KINDS, MISSILES_PER_TILE, missileVictims, missilesOf } from '../engine/missiles';
import { VALUE, isTarget, styleOf } from './personality';

/** Purchasing step: hawks keep up to four missiles (two for others), the longest-range kind they can afford. */
export function missileBuyAction(s: GameState, p: Player): Action | null {
  const style = styleOf(p);
  const want = style === 'dictator' || style === 'expansionist' ? 4 : style === 'opportunist' ? 2 : 1;
  if (missilesOf(s, p.id).length >= want) return null;
  const kind = [...MISSILE_KINDS].reverse().find((k) => has(p, MISSILES[k].tech) && canPay(p, MISSILES[k].cost));
  if (!kind) return null;
  if (p.res.dev - MISSILES[kind].cost.dev * priceOf(p) < 14 * priceOf(p)) return null;   // troops and upkeep first
  const home = p.capitalTile !== null && ownCities(s, p.capitalTile, p.id) > 0 ? p.capitalTile : s.tiles.findIndex((_, t) => ownCities(s, t, p.id) > 0);
  if (home < 0 || irradiated(s, home) || missilesOf(s, p.id).filter((m) => m.tile === home).length >= MISSILES_PER_TILE) return null;
  return { t: 'buyMissile', tile: home, kind };
}

/** Military turn: fire one missile at the most valuable enemy stack it can reach (worth at least a tank). */
export function missileFireAction(s: GameState, p: Player): Action | null {
  if (s.icbm) return null;
  let best: { a: Action; v: number } | null = null;
  for (const m of missilesOf(s, p.id)) {
    if (jammed(s, m.tile)) continue;
    for (const [t] of tilesWithin(m.tile, Math.min(MISSILES[m.kind].range, 60))) {
      if (TILES[t].kind === 'sea' && m.kind === 'SRBM') continue;
      for (const o of missileVictims(s, p.id, t)) {
        if (!isTarget(s, p, o) || bound(s, p.id, o)) continue;
        // the pad of a nation whose scientific victory is being counted: nothing is worth more
        if ((s.victoryTrack?.hold?.[o + ':science'] ?? 0) > 0 && s.players.find((x) => x.id === o)?.space?.pad === t) return { t: 'fireMissile', missileId: m.id, target: t, aim: 'pad', victim: o };
        const v = unitsAt(s, t, o).filter((u) => u.type !== 'submarine').map((u) => VALUE[u.type]).sort((a, b) => b - a).slice(0, MISSILES[m.kind].kills).reduce((a, x) => a + x, 0);
        if (v >= 3 && (!best || v > best.v)) best = { a: { t: 'fireMissile', missileId: m.id, target: t, aim: 'units', victim: o }, v };
      }
    }
  }
  return best?.a ?? null;
}
