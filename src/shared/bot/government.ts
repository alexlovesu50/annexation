/** AI nations run their science and treasury: research by temperament, borrow in danger,
 *  keep leftover development in gold or shares (it would be lost at the end of the turn). */
import { inForce } from '../engine/worldrules';
import type { Action, BotStyle, GameState, Player } from '../types';
import { TECH, canResearch, has, researchCost, researchSlots, type TechId } from '../tech';
import { canBuildCultural, CULTURAL_COST, INFLATION_TARGET, NEUTRAL_RATE, debtOf, finOf, goldPriceFor, inflationOf, marketIndex, stabilityOf, yieldQuote } from '../engine/finance';
import { canPay, contested, money, ownCities, priceOf } from '../engine/helpers';
import { styleOf } from './personality';
import { irradiated } from '../engine/blast';

const PRIORITY: Record<BotStyle, TechId[]> = {
  expansionist: ['industrialization', 'metallurgy', 'power_grid', 'banking', 'central_bank', 'rocketry', 'srbm', 'electromagnetism', 'composite_armor', 'radio', 'guided_missiles', 'naval_engineering'],
  dictator: ['metallurgy', 'industrialization', 'power_grid', 'banking', 'central_bank', 'rocketry', 'srbm', 'solid_rocket_motors', 'mrbm', 'irbm', 'electromagnetism', 'radio', 'guided_missiles', 'banking', 'composite_armor', 'naval_engineering', 'radar_theory'],
  merchant: ['banking', 'industrialization', 'power_grid', 'stock_exchange', 'central_bank', 'printing', 'green_revolution', 'fine_arts', 'naval_engineering', 'rocketry', 'scientific_method', 'computing', 'nuclear_power'],
  neutral: ['printing', 'banking', 'philosophy', 'electromagnetism', 'radio', 'radar_theory', 'industrialization', 'power_grid', 'rocketry', 'fine_arts', 'scientific_method', 'central_bank', 'renewable_energy', 'computing', 'nuclear_power'],
  opportunist: ['banking', 'industrialization', 'electromagnetism', 'power_grid', 'scientific_method', 'radio', 'rocketry', 'computing', 'nuclear_power', 'metallurgy', 'central_bank', 'stock_exchange'],
};

/** Early in the purchasing step: raise money when threatened, research, steer the central bank. */
export function governmentFirst(s: GameState, p: Player, threatened: boolean): Action | null {
  const f = finOf(p);
  const px = priceOf(p), need = money(12 * px);
  if (threatened && p.res.dev < need) {
    if (f.gold > 0) return { t: 'tradeGold', tonnes: -Math.min(f.gold, Math.max(0.1, Math.ceil(((need - p.res.dev) / (goldPriceFor(s, p) * 0.99)) * 10 + 1) / 10)) };
    const held = Object.entries(f.stocks).find(([, n]) => n > 0);
    if (held) return { t: 'divest', nation: held[0], shares: held[1] };
    const amt = money(10 * px);
    if (has(p, 'banking') && (p.fin?.defaultedUntil ?? 0) <= s.turn && f.issuedThisTurn === 0
      && yieldQuote(s, p, amt) < 9 && debtOf(p) + amt <= Math.max(amt, f.gdp * px * 2)) return { t: 'issueBonds', amount: amt };
  }
  if (has(p, 'central_bank')) {
    // a simple rule: lean against inflation, defend a weak currency
    const infl = inflationOf(p);
    let want = NEUTRAL_RATE + 1.5 * (infl - INFLATION_TARGET) + Math.max(0, 95 - f.currency) / 8 - (!threatened && stabilityOf(p) > 65 && infl < 2.5 ? 0.5 : 0);
    want = Math.round(Math.max(0, Math.min(12, want)) * 4) / 4;
    if (Math.abs(f.policyRate - want) >= 0.5) return { t: 'setPolicyRate', rate: want };
    // heavy interest while prices are calm: buy back the dearest bonds with new money
    const cap = money(Math.max(5, f.gdp) * px * 0.5 - (f.qeThisTurn ?? 0));
    const debt = debtOf(p);
    if (debt > f.gdp * px * 3 && infl < 2.5 && cap >= 1 && !f.qeThisTurn) return { t: 'quantitativeEasing', amount: money(Math.min(debt, cap)) };
    // a falling market and nervous public: steady them
    if (stabilityOf(p) < 50 && !f.supportThisTurn && p.res.dev > need) return { t: 'creditSupport', dev: money(Math.min(p.res.dev - need, 6 * px)) };
  }
  if ((p.projects?.length ?? 0) < researchSlots(p)) {
    const order = [...PRIORITY[styleOf(p)], ...TECH.map((t) => t.id)];
    const next = order.find((id) => canResearch(p, id));
    if (next) {
      const c = researchCost(p, next);
      // research only from a surplus: armies first when danger is near
      if (canPay(p, c) && p.res.dev - c.dev * px >= (threatened ? 14 : 4) * px) return { t: 'research', tech: next };
    }
  }
  return null;
}

/** End of the purchasing step: culture, repay dear debt, then store what is left. */
export function governmentLast(s: GameState, p: Player, threatened: boolean): Action | null {
  const f = finOf(p);
  const style = styleOf(p);
  if (style === 'neutral' || style === 'merchant') {
    const tile = s.tiles.findIndex((t, i) => ownCities(s, i, p.id) > 0 && !irradiated(s, i) && !contested(s, i) && t.placedThisTurn < ownCities(s, i, p.id) && canBuildCultural(s, p, i));
    if (tile >= 0 && canPay(p, CULTURAL_COST)) return { t: 'buy', item: 'cultural', tile };
  }
  if (!threatened) {
    const dear = [...f.bonds].sort((a, b) => b.rate - a.rate).find((b) => p.res.dev >= b.amount + 4 * priceOf(p));
    if (dear) return { t: 'repayBond', bondId: dear.id };
  }
  // reserves are bought only in calm times (in danger the money goes to armies)
  if (threatened) return null;
  if (has(p, 'stock_exchange') && (style === 'merchant' || style === 'opportunist') && p.res.dev >= 6 * priceOf(p)) {
    const markets = s.players.filter((x) => x.alive && !x.isIndependent && (x.id === p.id || !inForce(s, 'sanctions', x.id)));
    const best = markets.sort((a, b) => (stabilityOf(b) + marketIndex(s, b.id) / 10) - (stabilityOf(a) + marketIndex(s, a.id) / 10))[0];
    if (best) return { t: 'invest', nation: best.id, dev: Math.max(0.5, Math.floor(p.res.dev * 5) / 10) };
  }
  if (has(p, 'banking')) {
    const t = Math.floor((p.res.dev / (goldPriceFor(s, p) * 1.01)) * 10) / 10;
    if (t >= 0.5) return { t: 'tradeGold', tonnes: t };
  }
  return null;
}
