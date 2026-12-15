// Bots at sea: open a merchant lane to a friendly nation, and work the fish and oil of their own EEZ.
import { TILES, isSea } from '../map';
import type { Action, GameState, Player } from '../types';
import { LANE_COST, MARINE_COST, MAX_LANES, blockadedBy, eezClaimants, lanePath, marineOf } from '../engine/maritime';
import { relationOf, sanctioned } from '../engine/worldrules';
import { foodNeed } from '../engine/food';

export function maritimeAction(s: GameState, p: Player): Action | null {
  if (s.log.some((l) => l.startsWith(`[T${s.turn}] ⚓ ${p.name}`) || l.startsWith(`[T${s.turn}] 🚢 ${p.name}`))) return null;   // one a turn
  // 1. a sea lane to the friendliest reachable nation
  const lanes = p.lanes ?? [];
  if (lanes.length < Math.min(2, MAX_LANES) && p.res.dev >= LANE_COST.dev + 20 && p.res.iron >= LANE_COST.iron + 4 && !sanctioned(s, p.id)) {
    const best = s.players.filter((q) => q.id !== p.id && q.alive && !q.isIndependent && !sanctioned(s, q.id) && !lanes.some((l) => l.to === q.id) && relationOf(s, p.id, q.id) > 0)
      .sort((a, b) => relationOf(s, p.id, b.id) - relationOf(s, p.id, a.id))
      .find((q) => lanePath(s, p.id, q.id));
    if (best) return { t: 'establishLane', to: best.id };
  }
  // 2. a fishing fleet or an oil rig in its own, undisputed waters
  const hungry = p.res.grain < foodNeed(s, p.id) * 2;
  for (const kind of (p.res.oil < 20 && !hungry ? ['rig', 'fishery'] : ['fishery', 'rig']) as ('rig' | 'fishery')[]) {
    const c = MARINE_COST[kind];
    if (p.res.dev < c.dev + (hungry && kind === 'fishery' ? 2 : 16) || p.res.iron < c.iron + 3 || p.res.oil < (c.oil ?? 0)) continue;
    for (const t of TILES) {
      if (!isSea(t.id)) continue;
      const claim = eezClaimants(s, t.id);
      if (claim.length !== 1 || claim[0] !== p.id) continue;
      const m = marineOf(t.id), cap = kind === 'fishery' ? m.fish : m.oil;
      if ((s.tiles[t.id].marine ?? []).filter((x) => x.kind === kind).length >= cap || blockadedBy(s, t.id, p.id)) continue;
      return { t: 'buildMarine', tile: t.id, kind };
    }
  }
  return null;
}
