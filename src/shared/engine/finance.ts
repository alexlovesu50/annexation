/** National finance, inflation, culture and stability.
 *  One turn is one quarter (4 turns = 1 year): interest rates and inflation are quoted per year.
 *  Development is spent or lost every turn, so a treasury stores value in gold or shares, and borrows by issuing bonds.
 *  Money is counted to one decimal; the price level (1.00 at the start) scales every development cost and upkeep. */
import { rand } from '../rng';
import { TECH_BY_ID, canResearch, has, researchCost, researchSlots, type TechId } from '../tech';
import type { Finance, GameState, Player } from '../types';
import { inForce, worksCulture } from './worldrules';
import { activeHumans, check, cityTotal, getPlayer, log, money, newId, pay, payNominal, priceOf, systemChat } from './helpers';

export const TURNS_PER_YEAR = 4;
export const BOND_TERM = 8;           // turns until a bond matures (two years)
export const GOLD_BASE = 10;          // development per tonne at par, in starting prices
export const STABILITY_BASE = 70;
export const INFLATION_TARGET = 2;    // percent a year
export const NEUTRAL_RATE = 3;        // policy rate that neither heats nor cools the economy
export const CULTURAL_COST = { dev: 14, iron: 1 };
const TRADE_FEE = 0.01;

export function finOf(p: Player): Finance {
  p.fin ??= { gdp: 0, prevGdp: 0, bonds: [], policyRate: NEUTRAL_RATE, currency: 100, gold: 0, stocks: {}, issuedThisTurn: 0 };
  p.fin.priceLevel ??= 1;
  p.fin.inflation ??= INFLATION_TARGET;
  return p.fin;
}
export const stabilityOf = (p: Player) => p.stability ?? STABILITY_BASE;
export const debtOf = (p: Player) => money((p.fin?.bonds ?? []).reduce((a, b) => a + b.amount, 0));
export const inflationOf = (p: Player) => p.fin?.inflation ?? INFLATION_TARGET;
export const rateOf = (p: Player) => (has(p, 'central_bank') ? finOf(p).policyRate : NEUTRAL_RATE);
/** Local price of a tonne of gold: world price, your price level and your currency. */
export const goldPriceFor = (s: GameState, p: Player) => money((s.goldPrice ?? GOLD_BASE) * priceOf(p) * 100 / (p.fin?.currency ?? 100));
export const marketIndex = (s: GameState, id: string) => s.markets?.[id] ?? 100;
export const defaulted = (s: GameState, p: Player) => (p.fin?.defaultedUntil ?? 0) > s.turn;
/** Nominal output (GDP in today's money). */
const nominalGdp = (p: Player) => Math.max(5, finOf(p).gdp) * priceOf(p);
const round1 = money;
const round2 = (x: number) => Math.round(x * 100) / 100;

/** Yield (percent a year) this nation would pay on new bonds of `amount` now. */
export function yieldQuote(s: GameState, p: Player, amount = 0) {
  const f = finOf(p);
  const gdp = nominalGdp(p) * TURNS_PER_YEAR;           // a year of output
  const debt = debtOf(p);
  const base = has(p, 'central_bank') ? f.policyRate - 0.5 : 4;
  const ratio = debt / gdp;                                // debt to annual GDP
  const risk = 0.3 + 4 * Math.pow(ratio, 1.6);
  const stab = (STABILITY_BASE - stabilityOf(p)) / 12;
  const war = p.lastWarCost || s.battles.some((b) => b.attacker === p.id || b.defender === p.id) ? 0.75 : 0;
  const cover = debt > 0 ? (f.gold * goldPriceFor(s, p)) / debt : 0;
  const goldCut = Math.min(1.5, 1.2 * cover);
  const fx = (100 - f.currency) / 40;
  const infl = Math.max(0, inflationOf(p) - INFLATION_TARGET) * 0.6;   // lenders want to be paid for inflation
  const size = 10 * Math.pow((f.issuedThisTurn + amount) / nominalGdp(p), 2);
  const backstop = Math.min(2, (6 * (f.creditSupport ?? 0)) / nominalGdp(p));
  const dflt = defaulted(s, p) ? 10 : 0;
  const politics = (inForce(s, 'sanctions', p.id) ? 2 : 0) + (inForce(s, 'condemn_aggression', p.id) ? 1.5 : 0);
  return round1(Math.min(45, Math.max(0.25, base + risk + stab + war - goldCut + fx + infl + size - backstop + dflt + politics)));
}
/** Interest a bond pays each turn (a quarter of the yearly rate). */
export const coupon = (amount: number, rate: number) => round2((amount * rate) / 100 / TURNS_PER_YEAR);

// ---------- actions (purchasing step) ----------
const inPurchase = (s: GameState) => check(s.phase === 'econ_purchase', 'Finance and research happen in the purchasing step');
const amountOk = (x: number, min: number, max: number) => Number.isFinite(x) && x >= min && x <= max && Math.abs(x * 10 - Math.round(x * 10)) < 1e-6;

export function research(s: GameState, pid: string, tech: TechId) {
  inPurchase(s);
  const p = getPlayer(s, pid);
  check(TECH_BY_ID[tech], 'Unknown technology');
  check(!has(p, tech), 'Already researched');
  check(canResearch(p, tech), `Research ${TECH_BY_ID[tech].requires.filter((r) => !has(p, r)).map((r) => TECH_BY_ID[r].name).join(' and ')} first`);
  check((p.researchedThisTurn ?? 0) < researchSlots(p), `At most ${researchSlots(p)} research a turn`);
  pay(p, researchCost(p, tech), TECH_BY_ID[tech].name);
  (p.research ??= []).push(tech);
  p.researchedThisTurn = (p.researchedThisTurn ?? 0) + 1;
  log(s, `${p.name} researched ${TECH_BY_ID[tech].name}.`);
}

export function issueBonds(s: GameState, pid: string, amount: number) {
  inPurchase(s);
  const p = getPlayer(s, pid);
  check(has(p, 'banking'), 'Requires Banking');
  check(amountOk(amount, 0.5, 500), 'Issue between 0.5 and 500');
  check(!defaulted(s, p), 'Investors will not lend to a nation that defaulted. Wait until your credit recovers.');
  const rate = yieldQuote(s, p, amount);
  const f = finOf(p);
  f.bonds.push({ id: newId(s, 'b'), amount: money(amount), rate, issued: s.turn, due: s.turn + BOND_TERM });
  f.issuedThisTurn = money(f.issuedThisTurn + amount);
  p.res.dev = money(p.res.dev + amount);
  log(s, `${p.name} issued ${money(amount)} in government bonds at ${rate}%.`);
}

export function repayBond(s: GameState, pid: string, bondId: string) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = finOf(p);
  const b = f.bonds.find((x) => x.id === bondId);
  check(b, 'No such bond');
  payNominal(p, { dev: b.amount }, 'repaying the bond');
  f.bonds = f.bonds.filter((x) => x.id !== bondId);
}

export function setPolicyRate(s: GameState, pid: string, rate: number) {
  inPurchase(s);
  const p = getPlayer(s, pid);
  check(has(p, 'central_bank'), 'Requires a Central Bank');
  check(Number.isFinite(rate) && rate >= 0 && rate <= 15, 'Rate between 0% and 15%');
  finOf(p).policyRate = round2(Math.round(rate * 4) / 4);
}

export function tradeGold(s: GameState, pid: string, tonnes: number) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = finOf(p);
  check(has(p, 'banking'), 'Requires Banking');
  check(amountOk(Math.abs(tonnes), 0.1, 1000), 'Trade at least 0.1 tonnes');
  const price = goldPriceFor(s, p);
  if (tonnes > 0) {
    payNominal(p, { dev: money(price * tonnes * (1 + TRADE_FEE)) }, 'gold');
    f.gold = round1(f.gold + tonnes);
  } else {
    check(f.gold + 1e-9 >= -tonnes, 'Not that much gold in reserve');
    f.gold = round1(f.gold + tonnes);
    p.res.dev = money(p.res.dev + price * -tonnes * (1 - TRADE_FEE));
  }
}

/** Money moving between two nations' currencies (and price levels). */
const fx = (from: Player, to: Player) => (finOf(from).currency / finOf(to).currency) * (priceOf(to) / priceOf(from));
/** Buying pushes a market up, selling pushes it down: big orders against a small economy move it most. */
function impact(s: GameState, nation: Player, value: number) {
  const k = Math.max(-0.12, Math.min(0.12, (0.4 * value) / nominalGdp(nation)));
  s.markets ??= {};
  s.markets[nation.id] = round1(Math.max(10, marketIndex(s, nation.id) * (1 + k)));
}

export function invest(s: GameState, pid: string, nation: string, dev: number) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = finOf(p);
  check(has(p, 'stock_exchange'), 'Requires a Stock Exchange');
  const target = getPlayer(s, nation);
  check(target.alive && !target.isIndependent, 'That market is closed');
  check(amountOk(dev, 0.5, 1000), 'Invest at least 0.5');
  check(nation === pid || !inForce(s, 'sanctions', nation), 'Sanctions forbid investing there');
  payNominal(p, { dev }, 'shares');
  const local = dev * fx(p, target) * (1 - TRADE_FEE);   // in their money
  f.stocks[nation] = round2((f.stocks[nation] ?? 0) + (local * 100) / marketIndex(s, nation));
  impact(s, target, local);
  if (nation === pid) { f.supportThisTurn = money((f.supportThisTurn ?? 0) + dev); }
}

export function divest(s: GameState, pid: string, nation: string, shares: number) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = finOf(p);
  const held = f.stocks[nation] ?? 0;
  check(shares > 0 && shares <= held + 1e-9, 'You do not hold that many shares');
  const target = getPlayer(s, nation);
  const local = (shares * marketIndex(s, nation)) / 100;
  f.stocks[nation] = round2(held - shares);
  if (f.stocks[nation] <= 0) delete f.stocks[nation];
  p.res.dev = money(p.res.dev + (local / fx(p, target)) * (1 - TRADE_FEE));
  impact(s, target, -local);
}
/** What shares are worth in your own money. */
export const holdingValue = (s: GameState, me: Player, nation: string, shares: number) => {
  const target = s.players.find((x) => x.id === nation);
  return money(((shares * marketIndex(s, nation)) / 100) / (target ? fx(me, target) : 1));
};

/** Back the credit market: lowers your bond yields while it lasts (fades by half each turn) and steadies the public. */
export function creditSupport(s: GameState, pid: string, dev: number) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = finOf(p);
  check(has(p, 'central_bank'), 'Requires a Central Bank');
  check(amountOk(dev, 0.5, 1000), 'At least 0.5');
  payNominal(p, { dev }, 'credit support');
  f.creditSupport = money((f.creditSupport ?? 0) + dev);
  f.supportThisTurn = money((f.supportThisTurn ?? 0) + dev);
}

/** The central bank buys back government bonds with newly created money: debt falls, but prices rise and the currency weakens. */
export function quantitativeEasing(s: GameState, pid: string, amount: number) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = finOf(p);
  check(has(p, 'central_bank'), 'Requires a Central Bank');
  check(amountOk(amount, 0.5, 1000), 'At least 0.5');
  const cap = money(nominalGdp(p) * 0.5 - (f.qeThisTurn ?? 0));
  check(amount <= cap + 1e-9, `The central bank can buy at most ${Math.max(0, cap)} this turn (half a quarter's output)`);
  check(debtOf(p) + 1e-9 >= amount, 'Not that much debt to buy back');
  let left = amount;
  for (const b of [...f.bonds].sort((a, c) => c.rate - a.rate)) {
    if (left <= 0) break;
    const take = Math.min(b.amount, left);
    b.amount = money(b.amount - take); left = money(left - take);
  }
  f.bonds = f.bonds.filter((b) => b.amount > 0);
  f.qeThisTurn = money((f.qeThisTurn ?? 0) + amount);
  log(s, `${p.name}'s central bank bought back ${money(amount)} of government bonds with new money.`);
}

// ---------- income modifiers ----------
/** Multiplier on (real) development income: technology, the policy rate and public order. */
export function devMultiplier(p: Player) {
  const st = stabilityOf(p);
  return (1 + (has(p, 'industrialization') ? 0.1 : 0)) * (1 + (NEUTRAL_RATE - rateOf(p)) * 0.015) * (st >= 50 ? 1 : 0.6 + 0.008 * st);
}
export const grainMultiplier = (p: Player) => 1 + (has(p, 'green_revolution') ? 0.2 : 0);
export const ironMultiplier = (p: Player) => 1 + (has(p, 'metallurgy') ? 0.15 : 0);

export function culturePerTurn(s: GameState, p: Player) {
  let c = Math.floor(cityTotal(s, p.id) / 8) + (has(p, 'printing') ? 1 : 0);
  for (const t of s.tiles) c += (t.cultural?.[p.id] ?? 0) * 2;
  c += worksCulture(p);
  if (has(p, 'broadcasting')) c *= 1.5;
  if (has(p, 'internet')) c *= 1.5;
  return Math.floor(c);
}

/** What moved inflation this turn, for the Policy tab (percentage points a year). */
export function inflationDrivers(s: GameState, p: Player) {
  const f = finOf(p);
  const gdp = nominalGdp(p);
  const growth = f.prevGdp > 0 ? (f.gdp - f.prevGdp) / f.prevGdp : 0;
  return {
    rate: -0.6 * (rateOf(p) - NEUTRAL_RATE),
    borrowing: (8 * f.issuedThisTurn) / gdp,
    money: (14 * (f.qeThisTurn ?? 0)) / gdp,
    war: p.lastWarCost || s.battles.some((b) => b.attacker === p.id || b.defender === p.id) ? 0.8 : 0,
    currency: (100 - f.currency) / 25,
    boom: Math.max(0, growth) * 3,
  };
}

// ---------- the turn ----------
/** Runs after income is collected: inflation, coupons and maturities, culture, stability, currency, markets, gold. */
export function financeTurn(s: GameState) {
  const nations = activeHumans(s);
  // world gold price: rises in wartime, drifts back to its base in peace
  const fights = s.battles.length;
  const g = s.goldPrice ?? GOLD_BASE;
  s.goldPrice = round1(Math.max(4, g + (GOLD_BASE - g) * 0.15 + fights * 0.25 + (rand(s) - 0.5) * 0.6));
  s.markets ??= {};
  for (const p of nations) {
    const f = finOf(p);
    // 0. inflation (yearly %): last turn's rate, borrowing, money creation, war and the currency push it; it moves gradually
    const d = inflationDrivers(s, p);
    const push = INFLATION_TARGET + d.rate + d.borrowing + d.money + d.war + d.currency + d.boom;
    f.inflation = round2(Math.max(-3, Math.min(40, 0.6 * inflationOf(p) + 0.4 * push)));
    f.priceLevel = Math.round(priceOf(p) * (1 + f.inflation / 100 / TURNS_PER_YEAR) * 10000) / 10000;
    f.issuedThisTurn = 0; f.qeThisTurn = 0;
    const support = f.supportThisTurn ?? 0;
    f.supportThisTurn = 0;
    f.creditSupport = money((f.creditSupport ?? 0) / 2);
    p.researchedThisTurn = 0;
    // 1. coupons, then bonds that mature
    let due = 0;
    for (const b of f.bonds) due += coupon(b.amount, b.rate);
    due = round2(due);
    f.lastCoupon = due;
    if (due > 0) {
      if (p.res.dev + 1e-9 >= due) p.res.dev = money(p.res.dev - due);
      else defaultOn(s, p, due);
    }
    for (const b of [...f.bonds]) {
      if (b.due > s.turn) continue;
      if (p.res.dev + 1e-9 >= b.amount) { p.res.dev = money(p.res.dev - b.amount); f.bonds = f.bonds.filter((x) => x !== b); continue; }
      // cannot repay: rolled over at a distressed rate
      const rate = round1(yieldQuote(s, p, b.amount) + 2);
      b.rate = rate; b.issued = s.turn; b.due = s.turn + BOND_TERM;
      p.stability = Math.max(5, stabilityOf(p) - 3);
      systemChat(s, `A bond of ${b.amount} matured and could not be repaid: rolled over at ${rate}%.`, [p.id]);
    }
    // 2. culture
    p.culturePerTurn = culturePerTurn(s, p);
    p.culture = (p.culture ?? 0) + p.culturePerTurn;
    // 3. stability
    const cities = cityTotal(s, p.id);
    const lost = Math.max(0, (f.lastCities ?? cities) - cities), gained = Math.max(0, cities - (f.lastCities ?? cities));
    f.cityLoss = lost; f.lastCities = cities;
    const rate = rateOf(p);
    let st = stabilityOf(p);
    // drifts toward a calm level that culture raises (up to +20)
    const calm = STABILITY_BASE + Math.min(20, (p.culture ?? 0) / 12);
    st += (calm - st) * (0.1 + (has(p, 'philosophy') ? 0.05 : 0));
    st -= lost * 4; st += Math.min(3, gained);
    st -= Math.max(0, Math.abs(rate - NEUTRAL_RATE) - 3) * 1.5;
    st -= Math.max(0, f.inflation - 3) * 0.8 + Math.max(0, -f.inflation) * 1.2;   // rising prices (or falling ones) anger people
    st += Math.min(2, (support / nominalGdp(p)) * 6);                                 // propping up markets calms nerves
    if (p.warDebt) st -= 2;
    if (p.capitalGeneral) st -= 5;
    p.stability = Math.round(Math.max(5, Math.min(100, st)));
    // 4. currency
    const debt = debtOf(p), gdpYear = nominalGdp(p) * TURNS_PER_YEAR;
    const cover = (f.gold * goldPriceFor(s, p)) / Math.max(debt, gdpYear / 4);
    const target = 100 * (1 + 0.03 * (rate - NEUTRAL_RATE) - 0.02 * (f.inflation - INFLATION_TARGET) + Math.min(0.3, 0.25 * cover)
      - 0.25 * (debt / gdpYear) + (p.stability - STABILITY_BASE) / 250 - (defaulted(s, p) ? 0.25 : 0));
    f.currency = round1(Math.max(40, Math.min(180, f.currency * 0.6 + target * 0.4)));
    // 5. the national stock market (in nominal terms: it also rises with prices)
    const growth = f.prevGdp > 0 ? (f.gdp - f.prevGdp) / f.prevGdp : 0;
    const idx = marketIndex(s, p.id);
    const move = Math.max(-0.12, Math.min(0.12, growth * 0.4)) + (p.stability - 65) / 1000 - 0.008 * (rate - NEUTRAL_RATE) - 0.04 * lost + 0.015 * Math.min(3, gained)
      + f.inflation / 400 + (100 - idx / priceOf(p)) / 2000 + (rand(s) - 0.5) * 0.04;
    s.markets[p.id] = round1(Math.max(10, idx * (1 + Math.max(-0.35, Math.min(0.2, move)))));
    f.lastYield = yieldQuote(s, p);
  }
  for (const p of s.players) if (!p.alive && s.markets[p.id]) s.markets[p.id] = round1(s.markets[p.id] * 0.3);
  // price history for the charts (one point a turn, last 60)
  s.marketHistory ??= {};
  for (const p of s.players) {
    if (p.isIndependent || s.markets[p.id] === undefined) continue;
    const h = (s.marketHistory[p.id] ??= []);
    h.push(s.markets[p.id]);
    if (h.length > 60) h.splice(0, h.length - 60);
  }
  s.goldHistory = [...(s.goldHistory ?? []), s.goldPrice].slice(-60);
}

function defaultOn(s: GameState, p: Player, due: number) {
  const f = finOf(p);
  p.res.dev = 0;
  for (const b of f.bonds) b.amount = money(b.amount / 2);
  f.defaultedUntil = s.turn + 5;
  p.stability = Math.max(5, stabilityOf(p) - 20);
  f.currency = round1(f.currency * 0.8);
  s.markets ??= {};
  s.markets[p.id] = round1(marketIndex(s, p.id) * 0.7);
  log(s, `💸 ${p.name} could not pay ${due} in bond interest and defaulted. Its debts were cut in half; lenders shut it out for 5 turns.`);
  systemChat(s, `💸 Default: interest of ${due} could not be paid. Half your debt was written off, but stability, currency and markets crashed, and no one will lend to you for 5 turns.`, [p.id]);
}

/** Cultural center (museum, theatre) on an own uncontested city tile. */
export function canBuildCultural(s: GameState, p: Player, tile: number) {
  return has(p, 'fine_arts') && (s.tiles[tile].cultural?.[p.id] ?? 0) < Math.min(3, s.tiles[tile].cities[p.id] ?? 0);
}
