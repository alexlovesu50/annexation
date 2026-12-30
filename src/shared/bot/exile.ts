// AI governments in exile, and AI nations that find a piece of an exile's homeland in their hands.
import type { Action, GameState, Player } from '../types';
import { EXILE_COST, exileBlock, footholds, liberateBlock, occupierOf, refuges, returnCost, unrestNeed } from '../engine/exile';
import { ownCities, unitsAt } from '../engine/helpers';
import { allied, relationOf } from '../engine/worldrules';
import { styleOf, whim } from './personality';

export function exileAction(s: GameState, p: Player): Action | null {
  if (!p.exile || p.ready || s.phase !== 'econ_purchase') return null;
  return deed(s, p) ?? { t: 'setReady', ready: true };
}
function deed(s: GameState, p: Player): Action | null {
  const e = p.exile!;
  if (e.fresh) {
    // enough left to fight with: stay; otherwise gather strength abroad
    const at = refuges(s, p)[0];
    return at !== undefined && ownCities(s, at, p.id) >= 3 && !exileBlock(s, p, 'interim', at) ? { t: 'exile', op: 'interim', tile: at } : { t: 'exile', op: 'abroad' };
  }
  const can = (op: 'home' | 'resist' | 'voice' | 'intel', tile?: number) => !exileBlock(s, p, op, tile);
  const home = footholds(s, p).sort((a, b) => ownCities(s, b, p.id) - ownCities(s, a, p.id))[0];
  if (home !== undefined && can('home', home)) return { t: 'exile', op: 'home', tile: home };
  // with a place to go to, backing is saved up for the way home
  const spare = e.power - (home !== undefined ? returnCost(e) : 0);
  if (spare < EXILE_COST.resist) return null;
  const soldiers = (t: number) => unitsAt(s, t).filter((u) => u.owner !== p.id).length;
  const at = e.home.filter((t) => can('resist', t)).sort((a, b) => (unrestNeed(s, a, p.id) - (e.unrest[a] ?? 0)) - (unrestNeed(s, b, p.id) - (e.unrest[b] ?? 0)) || soldiers(a) - soldiers(b) || ownCities(s, b, occupierOf(s, b, p.id)!.id) - ownCities(s, a, occupierOf(s, a, p.id)!.id))[0];
  if (at !== undefined && whim(p.id, s.turn, 'exile', at) < 0.8) return { t: 'exile', op: 'resist', tile: at };
  if (e.power >= 4 && can('voice')) return { t: 'exile', op: 'voice' };
  return can('intel') && e.power > 6 ? { t: 'exile', op: 'intel' } : null;
}

/** Peaceful nations that are fond of the exiles give a small piece of their homeland back. */
export function liberateAction(s: GameState, p: Player): Action | null {
  const style = styleOf(p);
  if (s.phase !== 'econ_purchase' || style === 'expansionist' || style === 'dictator') return null;
  for (const x of s.players) {
    if (!x.exile || x.alive || x.exile.by === p.id) continue;
    if (!allied(s, p.id, x.id) && relationOf(s, p.id, x.id) < (style === 'opportunist' ? 60 : 35)) continue;
    const tile = x.exile.home.find((t) => !liberateBlock(s, p, t, x.id) && ownCities(s, t, p.id) <= 6);
    if (tile !== undefined && whim(p.id, s.turn, 'free', tile) < 0.4) return { t: 'liberate', tile, to: x.id };
  }
  return null;
}
