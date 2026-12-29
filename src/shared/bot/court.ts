// Bots and the International Court: answer cases brought against them, carry out (or defy) rulings,
// hire lawyers when the case is close, and bring strong cases against nations they don't get on with.
import type { Action, GameState, Player } from '../types';
import { COUNSEL_COST, FILING_COST, casesOf, courtClaims, courtOdds, shouldComply, winChance } from '../engine/court';
import { relationOf } from '../engine/worldrules';

export function courtResponse(s: GameState, p: Player): Action | null {
  for (const c of casesOf(s)) {
    if (c.vs === p.id && c.status === 'pending') return { t: shouldComply(s, p, c) ? 'complyRuling' : 'defyRuling', id: c.id };
    if (c.status !== 'filed') continue;
    const mine = c.by === p.id ? 'by' : c.vs === p.id ? 'vs' : null;
    if (!mine) continue;
    const w = winChance(courtOdds(s, c));
    if (mine === 'vs' && c.accepted === undefined) {
      const accept = w < 0.75 || relationOf(s, p.id, c.by) >= -20;
      return { t: 'answerCase', id: c.id, accept };
    }
    const close = mine === 'by' ? w > 0.25 && w < 0.9 : w > 0.1 && w < 0.75;
    if (close && !c.counsel[mine] && (mine === 'by' || c.accepted) && p.res.dev >= COUNSEL_COST.dev + 20) return { t: 'hireCounsel', id: c.id };
  }
  return null;
}

export function fileCaseAction(s: GameState, p: Player): Action | null {
  if (p.ousted || s.phase !== 'econ_purchase' || p.res.dev < FILING_COST.dev + 20) return null;
  if (casesOf(s).some((c) => c.by === p.id && c.status === 'filed')) return null;
  let best: Action | null = null, bestW = 0.72;
  for (const c of courtClaims(s, p.id)) {
    const rel = relationOf(s, p.id, c.vs);
    if (rel >= (c.kind === 'maritime' ? 0 : 30)) continue;
    const w = winChance(courtOdds(s, { merit: c.merit, counsel: {} }));
    if (w > bestW) { bestW = w; best = { t: 'fileCase', kind: c.kind, vs: c.vs, tile: c.tile, evidence: c.evidence }; }
  }
  return best;
}
