// AI nations do not watch a rival win: they borrow to overtake it in science or culture, sell off its bonds, send saboteurs.
import { cultureLeader, dumpOf, festivalOf } from '../engine/comeback';
import { debtOf, finOf, issuable, nominalGdp, yieldQuote } from '../engine/finance';
import { canPay, money, priceOf } from '../engine/helpers';
import { OPS, opBlock } from '../engine/intel';
import { CULTURE_LEAD, TECH_WIN } from '../engine/victory';
import { alliesOf } from '../engine/worldrules';
import { TECH, canResearch, researchCost, researchSlots, techCount } from '../tech';
import { PATHS } from '../paths';
import type { Action, GameState, Player, SpyOp } from '../types';

export type Road = 'military' | 'econ' | 'culture' | 'diplo' | 'science' | 'sphere' | 'hub' | 'endure';
/** The rival whose victory is being counted down, furthest first (or one about to reach the scientific one). */
export function nearWin(s: GameState, me: string): { id: string; road: Road; held: number } | null {
  const t = s.victoryTrack, found: { id: string; road: Road; held: number }[] = [];
  for (const [k, n] of Object.entries(t?.hold ?? {})) if (n > 0) { const i = k.lastIndexOf(':'); found.push({ id: k.slice(0, i), road: k.slice(i + 1) as Road, held: n }); }
  for (const [id, n] of Object.entries(t?.econ ?? {})) if (n > 0) found.push({ id, road: 'econ', held: n });
  const live = (id: string) => id !== me && s.players.some((x) => x.id === id && x.alive && !x.isIndependent);
  const best = found.filter((x) => live(x.id)).sort((a, b) => b.held - a.held)[0];
  if (best) return best;
  const wise = s.players.filter((x) => live(x.id) && techCount(x) >= TECH_WIN - 3 && (!x.path || PATHS[x.path].roads.includes('science'))).sort((a, b) => techCount(b) - techCount(a))[0];
  return wise ? { id: wise.id, road: 'science', held: 0 } : null;
}

/** Money for the race: new debt once a turn, as long as lenders are not asking the earth. */
function borrow(s: GameState, p: Player, need: number): Action | null {
  const f = finOf(p), gdp = nominalGdp(p);
  if (need <= 0 || f.issuedThisTurn > 0 || !issuable(s, p)) return null;
  for (const k of [2.5, 1.5, 0.8]) {
    const amount = money(Math.min(500, Math.max(5, Math.min(need, gdp * k))));
    if (debtOf(p) + amount <= gdp * 6 && yieldQuote(s, p, amount) <= 20) return { t: 'issueBonds', amount };
  }
  return null;
}

/** In the purchasing step, before anything else is bought. */
export function comebackAction(s: GameState, p: Player): Action | null {
  if (p.ousted) return null;
  const near = nearWin(s, p.id);
  if (!near) return null;
  const o = s.players.find((x) => x.id === near.id)!, px = priceOf(p), friend = alliesOf(s, p.id).includes(o.id);
  const spy = (ops: SpyOp[]): Action | null => {
    if (friend) return null;
    for (const op of ops) {
      if (op === 'network' && (p.intel?.nets[o.id] ?? 0) >= 1) continue;
      if (!opBlock(s, p, o, op) && p.res.dev >= OPS[op].dev * px + 5) return { t: 'spyOp', nation: o.id, op };
    }
    return null;
  };
  if (near.road === 'science') {
    const act = spy(['hinder', 'network']);
    if (act) return act;
    const gap = techCount(o) - techCount(p);
    if (!near.held || gap < 0 || gap > 12) return null;            // the race itself, and its debts, only once the count runs
    const free = Math.max(0, researchSlots(p) - (p.projects?.length ?? 0));
    const list = TECH.filter((t) => t.id !== 'enrichment' && canResearch(p, t.id)).map((t) => ({ id: t.id, c: researchCost(s, p, t.id) })).sort((a, b) => a.c.dev - b.c.dev);
    const fit = free ? list.find((x) => canPay(p, x.c)) : undefined;
    if (fit) return { t: 'research', tech: fit.id };
    const slow = p.projects?.find((x) => !x.rush && x.started >= 0);
    if (slow && canPay(p, { dev: researchCost(s, p, slow.tech).dev })) return { t: 'rushResearch', tech: slow.tech };
    const want = list.slice(0, free).reduce((a, x) => a + x.c.dev * 2, 0) + (p.projects ?? []).filter((x) => !x.rush).reduce((a, x) => a + researchCost(s, p, x.tech).dev, 0);
    return borrow(s, p, want * px - p.res.dev);
  }
  if (near.road === 'culture') {
    // the one closest behind has the best chance of breaking the lead
    const second = s.players.filter((x) => x.alive && !x.isIndependent && x.id !== o.id).sort((a, b) => (b.culture ?? 0) - (a.culture ?? 0))[0];
    const f = festivalOf(s, p);
    if (friend || second?.id !== p.id || cultureLeader(s)?.id !== o.id || f.block || (p.culture ?? 0) * CULTURE_LEAD > (o.culture ?? 0)) return null;
    return canPay(p, f.cost) ? { t: 'holdFestival' } : borrow(s, p, f.cost.dev * 2.5 * px - p.res.dev);
  }
  if (near.road === 'econ') return !friend && dumpOf(s, p, o.id).face > 0 ? { t: 'dumpBonds', nation: o.id } : spy(['cyber_bank']);
  if (near.road === 'endure' || near.road === 'diplo') return spy(['meddle', 'network']);
  return null;
}
