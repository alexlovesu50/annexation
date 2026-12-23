// Bots and society: borders, the press, mobilisation, tariffs (tit for tat), and spies against their rivals.
import { DIPLO, diploMarks } from '../engine/victory';
import { irradiated } from '../engine/blast';
import { has } from '../tech';
import type { Action, GameState, MigrationPolicy, Player, PlantKind } from '../types';
import { PLANTS, capacityOf, oilPlan, energyDemand, energyOf } from '../engine/energy';
import { activeHumans, priceOf } from '../engine/helpers';
import { inForce, relationOf } from '../engine/worldrules';
import { ownedEnrichment } from '../engine/economy';
import { canPay, contested, ownCities, unfriendlyOwners, withinCapitalReach } from '../engine/helpers';
import { ENRICHMENT_COST, ENRICH_TECH_COSTS } from '../data';
import { OPS, cyberCost, opBlock } from '../engine/intel';
import { tariffOn } from '../engine/trade';

const PRESS: Record<string, number> = { dictator: 20, expansionist: 45 };
const BORDERS: Record<string, MigrationPolicy> = { merchant: 'open', dictator: 'closed' };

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
    // nuclear: one enrichment center fuels two plants; buy the technology and centers once the physics is known
    if (plantFor('nuclear') && (enr * 2 > e.plants.nuclear || p.res.uranium >= 4)) return { t: 'buildPlant', kind: 'nuclear' };
    if (has(p, 'nuclear_power') && !inForce(s, 'nuclear_test_ban') && enr * 2 <= e.plants.nuclear) {
      if (!p.hasEnrichTech) {
        const c = ENRICH_TECH_COSTS[Math.min(s.enrichTechBuyers.length, ENRICH_TECH_COSTS.length - 1)];
        if (canPay(p, c) && dev >= c.dev * k + 25) return { t: 'buyEnrichTech' };
      } else if (canPay(p, ENRICHMENT_COST) && dev >= ENRICHMENT_COST.dev * k + 10) {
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
  if ((i?.opsTurn === s.turn ? i.opsCount ?? 0 : 0) >= 1 || dev < 25 * k) return null;
  const rival = [...others].sort((a, b) => relationOf(s, p.id, a.id) - relationOf(s, p.id, b.id))[0];
  if (!rival || relationOf(s, p.id, rival.id) > -10) return null;
  const atWar = s.battles.some((b) => (b.attacker === p.id && b.defender === rival.id) || (b.attacker === rival.id && b.defender === p.id));
  const plan = atWar ? ['cyber_grid', 'watch', 'network'] as const
    : (rival.research?.length ?? 0) > (p.research?.length ?? 0) ? ['network', 'steal_tech'] as const : ['network'] as const;
  for (const op of plan) {
    if (op === 'network' && (i?.nets[rival.id] ?? 0) >= 1 && plan.length > 1 && !atWar) continue;
    if (!opBlock(s, p, rival, op) && dev >= OPS[op].dev * k + 15) return { t: 'spyOp', nation: rival.id, op };
  }
  return null;
}
