/** AI nations run their science and treasury: research by temperament, borrow in danger,
 *  keep a cash reserve, and put what is beyond it in gold or shares (inflation eats idle cash). */
import { inForce, relationOf } from '../engine/worldrules';
import { milPower } from '../engine/victory';
import { PATH_FROM, type PathId } from '../paths';
import type { Action, BotStyle, GameState, Player } from '../types';
import { TECH, canResearch, has, researchCost, researchSlots, type TechId } from '../tech';
import { canBuildCultural, CULTURAL_COST, INFLATION_TARGET, NEUTRAL_RATE, debtOf, finOf, goldPriceFor, inflationOf, marketIndex, stabilityOf, yieldQuote } from '../engine/finance';
import { canPay, contested, money, ownCities, priceOf } from '../engine/helpers';
import { styleOf, whim } from './personality';
import { airWish } from './air';
import { irradiated } from '../engine/blast';
import { PLANS, TAX_IDS, taxesOf, taxesWere, type TaxPlan } from '../engine/taxes';

const PRIORITY: Record<BotStyle, TechId[]> = {
  expansionist: ['industrialization', 'metallurgy', 'power_grid', 'banking', 'central_bank', 'rocketry', 'srbm', 'electromagnetism', 'composite_armor', 'radio', 'solid_rocket_motors', 'guided_missiles', 'naval_engineering'],
  dictator: ['metallurgy', 'industrialization', 'power_grid', 'banking', 'central_bank', 'rocketry', 'srbm', 'solid_rocket_motors', 'mrbm', 'irbm', 'electromagnetism', 'radio', 'guided_missiles', 'composite_armor', 'naval_engineering'],
  merchant: ['banking', 'industrialization', 'power_grid', 'stock_exchange', 'central_bank', 'printing', 'green_revolution', 'fine_arts', 'naval_engineering', 'rocketry', 'scientific_method', 'computing', 'metallurgy', 'enrichment', 'nuclear_power'],
  neutral: ['printing', 'banking', 'philosophy', 'electromagnetism', 'radio', 'industrialization', 'power_grid', 'rocketry', 'fine_arts', 'scientific_method', 'central_bank', 'renewable_energy', 'computing', 'metallurgy', 'enrichment', 'nuclear_power'],
  opportunist: ['banking', 'industrialization', 'electromagnetism', 'power_grid', 'scientific_method', 'radio', 'rocketry', 'computing', 'metallurgy', 'enrichment', 'nuclear_power', 'central_bank', 'stock_exchange'],
};

/** Enrichment is dear and alarming: only for a nation that has power stations to feed. */
const wantsAtom = (s: GameState, p: Player) => has(p, 'power_grid') && has(p, 'computing') && !inForce(s, 'nuclear_test_ban') && p.res.dev >= researchCost(s, p, 'enrichment').dev * priceOf(p) + 25;

/** Early in the purchasing step: raise money when threatened, research, steer the central bank. */
export function governmentFirst(s: GameState, p: Player, threatened: boolean): Action | null {
  { const path = pathFor(s, p); if (path) return { t: 'choosePath', path }; }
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
  // taxes: looked at every fourth turn, or at once when the streets or the borders are in trouble
  if ((s.turn + (p.seat ?? 0)) % 4 === 0 || threatened || (p.soc?.approval ?? 55) < 42) {
    const plan = PLANS[taxPlanFor(s, p, threatened)], now = taxesOf(p), was = taxesWere(p);
    if (TAX_IDS.every((id) => now[id] === was[id]) && TAX_IDS.some((id) => plan[id] !== now[id])) return { t: 'setTaxes', rates: plan };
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
    // research only from a surplus: armies first when danger is near. The air war comes first where it can be paid, but never holds up the rest
    const pays = (id: TechId, keep: number) => { const c = researchCost(s, p, id); return canPay(p, c) && p.res.dev - c.dev * px >= keep * px; };
    const air = airWish(s, p);
    if (air && pays(air, threatened ? 8 : 6)) return { t: 'research', tech: air };
    const next = [...PRIORITY[styleOf(p)], ...TECH.map((t) => t.id)].find((id) => id !== air && canResearch(p, id) && (id !== 'enrichment' || wantsAtom(s, p)));
    if (next && pays(next, threatened ? 14 : 4)) return { t: 'research', tech: next };
    // what it wants most may lack iron or oil for a long time: with money to spare, another line goes on meanwhile
    const other = TECH.find((t) => t.id !== next && t.id !== 'enrichment' && canResearch(p, t.id) && pays(t.id, 25));
    if (other) return { t: 'research', tech: other.id };
  }
  return null;
}

/** What to ask of the people: more in danger or debt while they still stand with the government, less before a vote it may lose. */
export function taxPlanFor(s: GameState, p: Player, threatened: boolean): TaxPlan {
  const style = styleOf(p), mood = p.soc?.approval ?? 55, vote = (p.soc?.nextElection ?? 99) - s.turn, calm = stabilityOf(p);
  if (mood < 42 || calm < 45 || (vote <= 2 && mood < 54 && style !== 'dictator')) return 'low';
  if (threatened && p.res.dev < 12 * priceOf(p)) return mood > 58 && calm > 60 ? 'war' : mood > 48 ? 'high' : 'standard';
  if (debtOf(p) > finOf(p).gdp * priceOf(p) * 2 && mood > 50) return 'high';
  if (style === 'merchant') return mood < 60 ? 'low' : 'standard';
  if (style === 'dictator' || style === 'expansionist') return mood > 56 && calm > 62 ? 'high' : 'standard';
  return 'standard';
}

/** What kind of country to become: temperament first, bent by how the nation stands in the world. */
function pathFor(s: GameState, p: Player): PathId | null {
  if (p.path || p.ousted || s.turn < PATH_FROM + Math.floor(whim(p.id, 'when') * 4)) return null;
  const others = s.players.filter((x) => x.alive && !x.isIndependent && x.id !== p.id);
  const liked = others.reduce((a, x) => a + relationOf(s, p.id, x.id), 0) / Math.max(1, others.length);
  const first = (f: (x: Player) => number) => others.every((x) => f(p) >= f(x));
  const alone = liked < -15 || inForce(s, 'sanctions', p.id), k = whim(p.id, s.id, p.capitalTile ?? 0, s.tiles.findIndex((t) => t.sources.oil > 0), 'path'); // differs from game to game
  switch (styleOf(p)) {
    case 'expansionist': return alone && k < 0.3 ? 'self' : 'power';
    case 'dictator': return alone && k < 0.6 ? 'self' : 'power';
    case 'merchant': return k < 0.8 ? 'trade' : 'culture';
    case 'neutral': return k < 0.6 ? 'culture' : k < 0.8 ? 'self' : 'trade';
    default: return first((x) => milPower(s, x.id)) ? 'power' : first((x) => x.fin?.gdp ?? 0) ? 'trade' : alone ? 'self' : 'culture';
  }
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
  // reserves are bought only in calm times (in danger the money goes to armies), with what is beyond a cash cushion:
  // half a turn's output, less when prices are running away
  // (in danger the cushion is a full turn's output: the war chest)
  const cash = money(Math.max(6, f.gdp * (threatened ? 1 : inflationOf(p) > 5 ? 0.2 : 0.5)) * priceOf(p)), idle = p.res.dev - cash;
  if (has(p, 'stock_exchange') && (style === 'merchant' || style === 'opportunist') && idle >= 6 * priceOf(p)) {
    const markets = s.players.filter((x) => x.alive && !x.isIndependent && (x.id === p.id || p.path !== 'self') && (x.id === p.id || !inForce(s, 'sanctions', x.id)));
    const best = markets.sort((a, b) => (stabilityOf(b) + marketIndex(s, b.id) / 10) - (stabilityOf(a) + marketIndex(s, a.id) / 10))[0];
    if (best) return { t: 'invest', nation: best.id, dev: Math.max(0.5, Math.floor(idle * 5) / 10) };
  }
  if (has(p, 'banking')) {
    const t = Math.floor((idle / (goldPriceFor(s, p) * 1.01)) * 10) / 10;
    if (t >= 0.5) return { t: 'tradeGold', tonnes: t };
  }
  return null;
}
