// Bots and society: borders, the press, mobilisation, tariffs (tit for tat), and spies against their rivals.
import { DIPLO, diploMarks, nearWin } from '../engine/victory';
import { irradiated } from '../engine/blast';
import { has } from '../tech';
import type { Action, GameState, MigrationPolicy, Player, PlantKind, PledgeKind, SpeechTheme } from '../types';
import { PLANTS, capacityOf, oilPlan, energyDemand, energyOf } from '../engine/energy';
import { activeHumans, priceOf } from '../engine/helpers';
import { alliesOf, inForce, relationOf } from '../engine/worldrules';
import { ownedEnrichment } from '../engine/economy';
import { canPay, contested, ownCities, unfriendlyOwners, withinCapitalReach } from '../engine/helpers';
import { ENRICHMENT_COST } from '../data';
import { OPS, cyberCost, opBlock, prepOf } from '../engine/intel';
import { affordable, fighting, spyIdeas } from '../spyideas';
import { tariffOn } from '../engine/trade';
import { VISIT_COST, moods, pledgeBlock, speechBlock, visitBlock, wanted } from '../engine/leader';

const PRESS: Record<string, number> = { dictator: 20, expansionist: 45 };
const BORDERS: Record<string, MigrationPolicy> = { merchant: 'open', dictator: 'closed' };

/** The leader: a speech every third turn when people grumble or a vote is near, promises the nation can keep, and state
 *  visits by the friendlier temperaments. Nobody who means to attack calls for peace. */
function leaderAction(s: GameState, p: Player, others: Player[]): Action | null {
  if (s.turn < 3 || p.ousted) return null;
  const q = p.soc!, l = q.leader, style = p.botStyle ?? 'neutral', gentle = style === 'neutral' || style === 'merchant';
  const uneasy = q.approval < 55 || q.nextElection - s.turn <= 2;
  if (uneasy && s.turn - (l?.speeches?.at(-1)?.turn ?? -9) >= 3 && !speechBlock(s, p, 'home')) {
    const m = moods(s, p), f = p.fin, sinking = !!f && f.prevGdp > 0 && f.gdp < f.prevGdp * 0.97;
    const say = (['economy', 'unity', 'strength', 'peace'] as SpeechTheme[]).filter((t) => t === 'peace' ? gentle : t === 'economy' ? !sinking || m.economy >= 1 : true).sort((a, b) => m[b] - m[a])[0];
    return { t: 'speech', theme: say, stage: 'home' };
  }
  if (uneasy && !l?.pledges?.length && !(l?.record ?? []).some((x) => !x.kept && s.turn - x.turn < 6)) {
    const kind = (['power', 'prices', 'food', 'growth'] as PledgeKind[]).find((k) => (k === 'growth' ? !!p.fin && p.fin.gdp > p.fin.prevGdp * 1.03 : wanted(s, p, k)) && !pledgeBlock(s, p, k));
    if (kind) return { t: 'pledge', kind };
  }
  if ((gentle || style === 'opportunist') && !p.ready && s.turn - (l?.visited ?? -9) >= 3 && p.res.dev >= (VISIT_COST.dev + 22) * priceOf(p)) {
    const host = others.filter((o) => o.alive && relationOf(s, p.id, o.id) > -20 && relationOf(s, p.id, o.id) < 60 && !visitBlock(s, p, o.id)).sort((a, b) => relationOf(s, p.id, a.id) - relationOf(s, p.id, b.id))[0];
    if (host) return { t: 'stateVisit', nation: host.id };
  }
  return null;
}

export function societyAction(s: GameState, p: Player): Action | null {
  if (!s.phase.startsWith('econ_') || !p.soc) return null;
  const q = p.soc, style = p.botStyle ?? 'neutral';
  const border: MigrationPolicy = q.foreign > 0.14 ? 'closed' : BORDERS[style] ?? 'managed';
  if (q.immigration !== border) return { t: 'setImmigration', policy: border };
  // a peaceful nation close to a diplomatic victory opens its press to the required level
  const press = (style === 'neutral' || style === 'merchant') && diploMarks(s, p).met >= 5 ? DIPLO.press : PRESS[style] ?? 70;
  if (Math.abs(q.press - press) > 5) return { t: 'setPress', level: press };
  const fought = s.battles.filter((b) => b.attacker === p.id || b.defender === p.id).length;
  if (!q.mobilised && fought >= 2) return { t: 'setMobilisation', on: true };
  if (q.mobilised && !fought && q.weariness < 10) return { t: 'setMobilisation', on: false };
  const others = activeHumans(s).filter((o) => o.id !== p.id);
  const lead = leaderAction(s, p, others);
  if (lead) return lead;
  for (const o of others) {
    const theirs = tariffOn(o, p.id), mine = tariffOn(p, o.id);
    const want = theirs >= 5 ? theirs : relationOf(s, p.id, o.id) < -40 && (style === 'dictator' || style === 'expansionist') ? 15 : 0;
    if (want !== mine) return { t: 'setTariff', nation: o.id, rate: want };
  }
  if (s.phase !== 'econ_purchase' || p.ready) return null;
  const dev = p.res.dev, k = priceOf(p);
  // power: keep enough plants for demand and its growth; once oil-free power is known, lean on it against oil shocks
  const e = energyOf(p);
  const plantFor = (kind: PlantKind) => (!PLANTS[kind].tech || has(p, PLANTS[kind].tech!)) && dev >= PLANTS[kind].cost.dev * k + 6 && p.res.iron >= PLANTS[kind].cost.iron;
  // reactors count as fuelled by the enrichment income (a stock spent on bombs does not mean they need replacing)
  const enr = ownedEnrichment(s, p.id), x = oilPlan(s, p);
  const need = energyDemand(p) * 1.2 + 2, cap = capacityOf(s, p) - x.nuclear + Math.min(e.plants.nuclear, enr * 2 + Math.floor(p.res.uranium)) * 12;
  const oilFree = e.plants.renewable + e.plants.nuclear, thermal = e.plants.thermal;
  if (cap < need || (oilFree < thermal / 2 && dev >= 60 * k)) {
    // nuclear: one enrichment center fuels two plants; build the centers once the physics is known
    if (plantFor('nuclear') && (enr * 2 > e.plants.nuclear || p.res.uranium >= 4)) return { t: 'buildPlant', kind: 'nuclear' };
    if (p.hasEnrichTech && has(p, 'nuclear_power') && !inForce(s, 'nuclear_test_ban') && enr * 2 <= e.plants.nuclear) {
      if (canPay(p, ENRICHMENT_COST) && dev >= ENRICHMENT_COST.dev * k + 10) {
        const tile = s.tiles.findIndex((t, i) => ownCities(s, i, p.id) > 0 && !irradiated(s, i) && !contested(s, i) && unfriendlyOwners(s, i, p.id, true).length === 0
          && withinCapitalReach(s, p, i) && t.placedThisTurn < ownCities(s, i, p.id));
        if (tile >= 0) return { t: 'buy', item: 'enrichment', tile };
      }
    }
    if (plantFor('renewable')) return { t: 'buildPlant', kind: 'renewable' };
    if (cap < need && plantFor('thermal')) return { t: 'buildPlant', kind: 'thermal' };
  }
  const i = p.intel;
  if (has(p, 'computing') && (i?.cyber ?? 0) < (i?.ops?.some((x) => x.by) ? 2 : 1) && dev >= cyberCost(i?.cyber ?? 0).dev * k + 20 && p.res.iron >= 3)
    return { t: 'cyberDefense' };
  if (p.ousted) return null;
  const spies = spyAction(s, p);
  if (spies) return spies;
  if ((i?.opsTurn === s.turn ? i.opsCount ?? 0 : 0) + (i?.plans?.filter((x) => x.since === s.turn).length ?? 0) >= 1 || dev < 25 * k) return null;
  const rival = [...others].sort((a, b) => relationOf(s, p.id, a.id) - relationOf(s, p.id, b.id))[0];
  if (!rival || relationOf(s, p.id, rival.id) > -10) return null;
  // against the nation it likes least: at once in war, well prepared in peace; the bold temperaments work boldly
  const war = fighting(s, p.id, rival.id), idea = affordable(s, p, spyIdeas(s, p).filter((x) => x.nation === rival.id && (x.why !== 'more' || war)), 15, !war);
  if (!idea) return null;
  const how = idea.op === 'network' ? undefined : p.botStyle === 'dictator' || p.botStyle === 'expansionist' ? 'bold' as const : p.botStyle === 'neutral' || p.botStyle === 'merchant' ? 'quiet' as const : 'normal' as const;
  return idea.op === 'network' || war ? { t: 'spyOp', nation: idea.nation, op: idea.op, style: how } : { t: 'prepareOp', nation: idea.nation, op: idea.op, style: how };
}
/** What is prepared is carried out when it is as good as it gets, or sooner when a rival is about to win; and the guards go
 *  where somebody was noticed, else to what this nation has most to lose. */
function spyAction(s: GameState, p: Player): Action | null {
  const i = p.intel, near = nearWin(s, p.id);
  for (const x of i?.plans ?? []) {
    const t = s.players.find((q) => q.id === x.target);
    if (!t?.alive || alliesOf(s, p.id).includes(x.target)) return { t: 'dropOp', id: x.id };
    if ((i!.nets[t.id] ?? 0) < OPS[x.op].net) return { t: 'dropOp', id: x.id };   // its agents are gone
    const n = prepOf(s, x), hurry = near?.id === x.target && near.held >= 3;
    if (n >= 1 && (n >= 2 || hurry) && !opBlock(s, p, t, x.op)) return { t: 'runOp', id: x.id };
  }
  const seen = i?.hints?.filter((h) => h.turn >= s.turn - 1).at(-1)?.place, hold = Object.entries(s.victoryTrack?.hold ?? {}).some(([k, n]) => n > 0 && k === p.id + ':science');
  const place = seen ?? (hold ? 'labs' : (s.victoryTrack?.econ[p.id] ?? 0) > 0 ? 'banks' : null);
  return place && i?.guard?.place !== place && (i?.guard?.turn ?? -1) < s.turn ? { t: 'guard', place } : null;
}
