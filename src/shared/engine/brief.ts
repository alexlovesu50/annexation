/** What a nation's chief of staff reports at the start of a turn: the nation's own figures a turn ago and now, and what moved
 *  them. Filled from the running tallies kept by `steady` (stability) and `adjustRelation` (relations). No rules here. */
import type { BriefFigures, GameState, Player } from '../types';
import { finOf, inflationOf, stabilityOf } from './finance';
import { activeHumans, cityTotal } from './helpers';
import { relationOf } from './worldrules';

const r1 = (x: number) => Math.round(x * 10) / 10;
function figures(s: GameState, p: Player): BriefFigures {
  return {
    stability: Math.round(stabilityOf(p)), inflation: r1(inflationOf(p)), approval: Math.round(p.soc?.approval ?? 50), weariness: Math.round(p.soc?.weariness ?? 0),
    cities: cityTotal(s, p.id), gdp: r1(finOf(p).gdp),
    rel: Object.fromEntries(activeHumans(s).filter((x) => x.id !== p.id).map((x) => [x.id, relationOf(s, p.id, x.id)])),
  };
}
/** Closes the books of the turn that has just ended (called once, at the end of the start-of-turn processing). */
export function briefTurn(s: GameState) {
  for (const p of activeHumans(s)) {
    const now = figures(s, p), tally = p.tally ?? {}, relWhy: Record<string, Record<string, number>> = {};
    for (const [k, why] of Object.entries(s.relWhy ?? {})) {
      const [a, b] = k.split('|');
      if (a === p.id) relWhy[b] = why; else if (b === p.id) relWhy[a] = why;
    }
    const tidy = (x: Record<string, number> = {}) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, r1(v)]).filter(([, v]) => v));
    p.brief = { turn: s.turn, was: p.brief?.now ?? now, now, why: tidy(tally.stability), push: tidy(tally.prices), relWhy };
    p.tally = undefined;
  }
  s.relWhy = undefined;
}
