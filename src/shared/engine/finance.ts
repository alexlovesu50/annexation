/** National finance, culture and stability.
 *  Development is spent or lost every turn, so a treasury stores value in gold or shares, and borrows by issuing bonds.
 *  Bond yields follow the economy, debt, stability, war, gold cover and how much is issued at once. */
import { rand } from '../rng';
import { TECH_BY_ID, canResearch, has, researchCost, researchSlots, type TechId } from '../tech';
import type { Finance, GameState, Player } from '../types';
import { activeHumans, check, cityTotal, getPlayer, log, newId, pay, systemChat } from './helpers';

export const BOND_TERM = 6;           // turns until a bond matures
export const GOLD_BASE = 10;          // development per tonne at par
export const STABILITY_BASE = 70;
export const CULTURAL_COST = { dev: 14, iron: 1 };
const TRADE_FEE = 0.01;

export function finOf(p: Player): Finance {
  p.fin ??= { gdp: 0, prevGdp: 0, bonds: [], policyRate: 3, currency: 100, gold: 0, stocks: {}, issuedThisTurn: 0 };
  return p.fin;
}
export const stabilityOf = (p: Player) => p.stability ?? STABILITY_BASE;
export const debtOf = (p: Player) => (p.fin?.bonds ?? []).reduce((a, b) => a + b.amount, 0);
export const goldPriceFor = (s: GameState, p: Player) => (s.goldPrice ?? GOLD_BASE) * 100 / (p.fin?.currency ?? 100);
export const marketIndex = (s: GameState, id: string) => s.markets?.[id] ?? 100;
export const defaulted = (s: GameState, p: Player) => (p.fin?.defaultedUntil ?? 0) > s.turn;
const round1 = (x: number) => Math.round(x * 10) / 10;

/** Yield (percent) this nation would pay on new bonds of `amount` now. The coupon is paid every turn. */
export function yieldQuote(s: GameState, p: Player, amount = 0) {
  const f = finOf(p);
  const gdp = Math.max(5, f.gdp);
  const debt = debtOf(p);
  const base = has(p, 'central_bank') ? f.policyRate - 0.5 : 4;
  const ratio = debt / (gdp * 3);
  const risk = 0.3 + 5 * Math.pow(ratio, 1.6);
  const stab = (STABILITY_BASE - stabilityOf(p)) / 12;
  const war = p.lastWarCost || s.battles.some((b) => b.attacker === p.id || b.defender === p.id) ? 0.75 : 0;
  const cover = debt > 0 ? (f.gold * (s.goldPrice ?? GOLD_BASE)) / debt : 0;
  const goldCut = Math.min(1.5, 1.2 * cover);
  const fx = (100 - f.currency) / 40;
  const size = 10 * Math.pow((f.issuedThisTurn + amount) / gdp, 2);
  const dflt = defaulted(s, p) ? 10 : 0;
  return round1(Math.min(45, Math.max(0.25, base + risk + stab + war - goldCut + fx + size + dflt)));
}
/** Coupon a bond pays each turn. */
export const coupon = (amount: number, rate: number) => Math.max(1, Math.round((amount * rate) / 100));

// ---------- actions (purchasing step) ----------
const inPurchase = (s: GameState) => check(s.phase === 'econ_purchase', 'Finance and research happen in the purchasing step');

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
  check(Number.isInteger(amount) && amount >= 1 && amount <= 200, 'Issue between 1 and 200');
  check(!defaulted(s, p), 'Investors will not lend to a nation that defaulted. Wait until your credit recovers.');
  const rate = yieldQuote(s, p, amount);
  const f = finOf(p);
  f.bonds.push({ id: newId(s, 'b'), amount, rate, issued: s.turn, due: s.turn + BOND_TERM });
  f.issuedThisTurn += amount;
  p.res.dev += amount;
  log(s, `${p.name} issued ${amount} in government bonds at ${rate}%.`);
}

export function repayBond(s: GameState, pid: string, bondId: string) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = finOf(p);
  const b = f.bonds.find((x) => x.id === bondId);
  check(b, 'No such bond');
  pay(p, { dev: b.amount }, 'repaying the bond');
  f.bonds = f.bonds.filter((x) => x.id !== bondId);
}

export function setPolicyRate(s: GameState, pid: string, rate: number) {
  inPurchase(s);
  const p = getPlayer(s, pid);
  check(has(p, 'central_bank'), 'Requires a Central Bank');
  check(Number.isFinite(rate) && rate >= 0 && rate <= 15, 'Rate between 0% and 15%');
  finOf(p).policyRate = round1(rate);
}

export function tradeGold(s: GameState, pid: string, tonnes: number) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = finOf(p);
  check(has(p, 'banking'), 'Requires Banking');
  check(Number.isInteger(tonnes) && tonnes !== 0, 'Whole tonnes');
  const price = goldPriceFor(s, p);
  if (tonnes > 0) {
    pay(p, { dev: Math.ceil(price * tonnes * (1 + TRADE_FEE)) }, 'gold');
    f.gold += tonnes;
  } else {
    check(f.gold >= -tonnes, 'Not that much gold in reserve');
    f.gold += tonnes;
    p.res.dev += Math.floor(price * -tonnes * (1 - TRADE_FEE));
  }
}

export function invest(s: GameState, pid: string, nation: string, dev: number) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = finOf(p);
  check(has(p, 'stock_exchange'), 'Requires a Stock Exchange');
  const target = getPlayer(s, nation);
  check(target.alive && !target.isIndependent, 'That market is closed');
  check(Number.isInteger(dev) && dev >= 1, 'Invest at least 1');
  pay(p, { dev }, 'shares');
  f.stocks[nation] = round1((f.stocks[nation] ?? 0) + (dev * (1 - TRADE_FEE) * 100) / marketIndex(s, nation));
}

export function divest(s: GameState, pid: string, nation: string, shares: number) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = finOf(p);
  const held = f.stocks[nation] ?? 0;
  check(shares > 0 && shares <= held + 1e-9, 'You do not hold that many shares');
  f.stocks[nation] = round1(held - shares);
  if (f.stocks[nation] <= 0) delete f.stocks[nation];
  p.res.dev += Math.floor((shares * marketIndex(s, nation) * (1 - TRADE_FEE)) / 100);
}
export const holdingValue = (s: GameState, nation: string, shares: number) => Math.floor((shares * marketIndex(s, nation)) / 100);

// ---------- income modifiers ----------
/** Multiplier on development income: technology, the policy rate and public order. */
export function devMultiplier(p: Player) {
  const rate = has(p, 'central_bank') ? finOf(p).policyRate : 3;
  const st = stabilityOf(p);
  return (1 + (has(p, 'industrialization') ? 0.1 : 0)) * (1 + (3 - rate) * 0.015) * (st >= 50 ? 1 : 0.6 + 0.008 * st);
}
export const grainMultiplier = (p: Player) => 1 + (has(p, 'green_revolution') ? 0.2 : 0);
export const ironMultiplier = (p: Player) => 1 + (has(p, 'metallurgy') ? 0.15 : 0);

export function culturePerTurn(s: GameState, p: Player) {
  let c = Math.floor(cityTotal(s, p.id) / 8) + (has(p, 'printing') ? 1 : 0);
  for (const t of s.tiles) c += (t.cultural?.[p.id] ?? 0) * 2;
  if (has(p, 'broadcasting')) c *= 1.5;
  if (has(p, 'internet')) c *= 1.5;
  return Math.floor(c);
}

// ---------- the turn ----------
/** Runs after income is collected: coupons and maturities, culture, stability, currency, markets, gold. */
export function financeTurn(s: GameState) {
  const nations = activeHumans(s);
  // world gold price: rises in wartime, drifts back to its base in peace
  const fights = s.battles.length;
  const g = s.goldPrice ?? GOLD_BASE;
  s.goldPrice = round1(Math.max(4, g + (GOLD_BASE - g) * 0.15 + fights * 0.25 + (rand(s) - 0.5) * 0.6));
  s.markets ??= {};
  for (const p of nations) {
    const f = finOf(p);
    f.issuedThisTurn = 0;
    p.researchedThisTurn = 0;
    // 1. coupons, then bonds that mature
    let due = 0;
    for (const b of f.bonds) due += coupon(b.amount, b.rate);
    f.lastCoupon = due;
    if (due > 0) {
      if (p.res.dev >= due) p.res.dev -= due;
      else defaultOn(s, p, due);
    }
    for (const b of [...f.bonds]) {
      if (b.due > s.turn) continue;
      if (p.res.dev >= b.amount) { p.res.dev -= b.amount; f.bonds = f.bonds.filter((x) => x !== b); continue; }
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
    const rate = has(p, 'central_bank') ? f.policyRate : 3;
    let st = stabilityOf(p);
    // drifts toward a calm level that culture raises (up to +20)
    const calm = STABILITY_BASE + Math.min(20, (p.culture ?? 0) / 12);
    st += (calm - st) * (0.1 + (has(p, 'philosophy') ? 0.05 : 0));
    st -= lost * 4; st += Math.min(3, gained);
    st -= Math.max(0, Math.abs(rate - 3) - 3) * 1.5;
    if (p.warDebt) st -= 2;
    if (p.capitalGeneral) st -= 5;
    p.stability = Math.round(Math.max(5, Math.min(100, st)));
    // 4. currency
    const debt = debtOf(p), gdp = Math.max(5, f.gdp);
    const cover = debt > 0 ? (f.gold * s.goldPrice) / debt : f.gold * s.goldPrice / gdp;
    const target = 100 * (1 + 0.03 * (rate - 3) + Math.min(0.3, 0.25 * cover) - 0.25 * (debt / (gdp * 3)) + (p.stability - STABILITY_BASE) / 250 - (defaulted(s, p) ? 0.25 : 0));
    f.currency = round1(Math.max(40, Math.min(180, f.currency * 0.6 + target * 0.4)));
    // 5. the national stock market
    const growth = f.prevGdp > 0 ? (f.gdp - f.prevGdp) / f.prevGdp : 0;
    const idx = marketIndex(s, p.id);
    const move = Math.max(-0.12, Math.min(0.12, growth * 0.4)) + (p.stability - 65) / 1000 - 0.008 * (rate - 3) - 0.04 * lost + 0.015 * Math.min(3, gained)
      + (100 - idx) / 2000 + (rand(s) - 0.5) * 0.04;
    s.markets[p.id] = round1(Math.max(10, idx * (1 + Math.max(-0.35, Math.min(0.2, move)))));
    f.lastYield = yieldQuote(s, p);
  }
  for (const p of s.players) if (!p.alive && s.markets[p.id]) s.markets[p.id] = round1(s.markets[p.id] * 0.3);
}

function defaultOn(s: GameState, p: Player, due: number) {
  const f = finOf(p);
  p.res.dev = 0;
  for (const b of f.bonds) b.amount = Math.ceil(b.amount / 2);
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
