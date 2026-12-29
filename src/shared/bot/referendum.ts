// Bots and referendums: allow a vote they expect to win (or for a close friend), and call one where a
// neighbouring territory looks ready to join.
import { TILES } from '../map';
import type { Action, GameState, Player } from '../types';
import { REFERENDUM_COST, REFERENDUM_CULTURE, referendumBlock, referendumOdds } from '../engine/referendum';
import { relationOf } from '../engine/worldrules';

export function answerReferendumAction(s: GameState, p: Player): Action | null {
  const r = (s.referendums ?? []).find((x) => x.owner === p.id && x.status === 'asked');
  if (!r) return null;
  const { yes } = referendumOdds(s, r.by, r.tile);
  return { t: 'answerReferendum', id: r.id, allow: !p.ousted && (yes < 0.42 || relationOf(s, p.id, r.by) >= 60) };
}

export function callReferendumAction(s: GameState, p: Player): Action | null {
  if (p.ousted) return null;
  if ((p.culture ?? 0) < REFERENDUM_CULTURE || p.res.dev < REFERENDUM_COST.dev + 10) return null;
  if ((s.referendums ?? []).some((r) => r.by === p.id)) return null;
  let best = -1, bestYes = 0.6;
  for (const t of TILES) {
    if (t.kind !== 'land' || referendumBlock(s, p.id, t.id)) continue;
    const { yes } = referendumOdds(s, p.id, t.id);
    if (yes > bestYes) { bestYes = yes; best = t.id; }
  }
  return best >= 0 ? { t: 'callReferendum', tile: best } : null;
}
