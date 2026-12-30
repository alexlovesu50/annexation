// Which operations are worth ordering now, and why: shown in the intelligence tab, and what AI nations go by.
import { OPS, canPrepare, opBlock, stealable } from './engine/intel';
import { milPower, nearWin } from './engine/victory';
import { activeHumans, priceOf } from './engine/helpers';
import { alliesOf, relationOf } from './engine/worldrules';
import { has } from './tech';
import type { GameState, Player, SpyOp } from './types';

export type Why = 'science' | 'econ' | 'shaky' | 'war' | 'radar' | 'tech' | 'vote' | 'strong' | 'agents' | 'more';
/** `opens`: the operation this one makes possible. `n`: the figure in the reason. */
export interface Idea { nation: string; op: SpyOp; why: Why; n?: number; opens?: SpyOp; w: number }

/** Fighting now, or within the last two turns. */
export const fighting = (s: GameState, a: string, b: string) => s.battles.some((x) => (x.attacker === a && x.defender === b) || (x.attacker === b && x.defender === a))
  || (s.news ?? []).some((n) => n.kind === 'battle' && n.turn >= s.turn - 2 && ((n.a === a && n.b === b) || (n.a === b && n.b === a)));
/** The best first, at most one of a kind for each nation. Built only from what the nation itself can see. */
export function spyIdeas(s: GameState, p: Player): Idea[] {
  const out: Idea[] = [], near = nearWin(s, p.id), allies = new Set(alliesOf(s, p.id)), i = p.intel;
  const others = activeHumans(s).filter((x) => x.id !== p.id);
  const strongest = [...others].filter((x) => !allies.has(x.id)).sort((a, b) => milPower(s, b.id) - milPower(s, a.id))[0];
  for (const t of others) {
    const net = i?.nets[t.id] ?? 0, rel = relationOf(s, p.id, t.id), war = fighting(s, p.id, t.id), sour = Math.max(0, -rel) / 10 - (allies.has(t.id) ? 60 : 0);   // friends come last
    const busy = (op: SpyOp) => i?.plans?.some((x) => x.op === op && x.target === t.id) || i?.ops?.some((x) => !x.by && x.ok && x.op === op && x.target === t.id && x.turn === s.turn);   // prepared, or done this turn
    const add = (op: SpyOp, why: Why, w: number, n?: number) => {
      if (busy(op) || (OPS[op].cyber && !has(p, 'computing'))) return;
      if (net < OPS[op].net) out.push({ nation: t.id, op: 'network', why, n, opens: op, w: w - 4 });     // the way there first
      else out.push({ nation: t.id, op, why, n, w });
    };
    if (near?.id === t.id) {
      const w = 90 + near.held * 2 - (allies.has(t.id) ? 60 : 0);
      if (near.road === 'science') add('hinder', 'science', w);
      else if (near.road === 'econ') add('cyber_bank', 'econ', w);
      else if (near.road === 'diplo' || near.road === 'endure') add('meddle', 'shaky', w);
    }
    if (war) { if ((i?.watch?.[t.id] ?? -1) < s.turn) add('watch', 'war', 70 + sour); add('cyber_air', 'radar', 60 + sour); add('cyber_grid', 'war', 58 + sour); }
    const list = stealable(p, t).length;
    if (list) add('steal_tech', 'tech', 40 + Math.min(12, list) + sour, list);
    if (rel <= -20 && t.soc && t.soc.nextElection - s.turn <= 2 && t.soc.nextElection > s.turn) add('meddle', 'vote', 52 + sour, t.soc.nextElection - s.turn);
    if (t.id === strongest?.id && !war && (i?.watch?.[t.id] ?? -1) < s.turn) add('watch', 'strong', 34 + sour);
    if (net === 0) out.push({ nation: t.id, op: 'network', why: 'agents', w: 24 + sour });
    else if (net < 3) out.push({ nation: t.id, op: 'network', why: 'more', n: net, w: 18 + sour });
  }
  const seen = new Set<string>();
  return out.sort((a, b) => b.w - a.w).filter((x) => { const k = x.nation + x.op; if (seen.has(k)) return false; seen.add(k); return true; });
}

/** For the AI: the best idea it can afford now. */
export function affordable(s: GameState, p: Player, ideas: Idea[], spare: number, later: boolean) {
  return ideas.find((x) => { const t = s.players.find((q) => q.id === x.nation)!; return p.res.dev >= OPS[x.op].dev * priceOf(p) + spare && !opBlock(s, p, t, x.op, later && canPrepare(x.op) ? 'prepare' : null); });
}
