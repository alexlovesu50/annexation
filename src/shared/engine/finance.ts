/** National finance, inflation, culture and stability.
 *  One turn is one quarter (4 turns = 1 year): interest rates and inflation are quoted per year.
 *  Money not spent stays in the treasury, where inflation eats it; gold and shares keep their value, and bonds borrow.
 *  A turn's purchases beyond the nation's output cost more and push prices up (rushOf).
 *  Money is counted to one decimal; the price level (1.00 at the start) scales every money cost and upkeep. */
import { energyFactor, energyInflation } from './energy';
import { societyFactor } from './society';
import { dragOf, propertyStrain, taxPrices, taxTurn, taxUnrest } from './taxes';
import { onPath } from '../paths';
import { rand } from '../rng';
import { TECH_BY_ID, canResearch, has, inResearch, learn, researchChance, researchCost, researchSlots, type TechId } from '../tech';
import type { Bond, Finance, GameState, Player, Sector } from '../types';
import { inAccord, inForce, relationOf, reserveHolder, worksCulture } from './worldrules';
import { SECTORS, sectorIndex, sectorTurn } from './sectors';
import { news } from './helpers';
import { activeHumans, buyingRoom, check, cityTotal, getPlayer, log, money, newId, pay, payNominal, priceOf, systemChat } from './helpers';

export const TURNS_PER_YEAR = 4;
export const BOND_TERM = 8;           // turns until a bond matures (two years)
export const GOLD_BASE = 10;          // money per tonne at par, in starting prices
export const STABILITY_BASE = 70;
export const INFLATION_TARGET = 2;    // percent a year
export const NEUTRAL_RATE = 3;        // policy rate that neither heats nor cools the economy
export const CULTURAL_COST = { dev: 14, iron: 1 };
/** Everyone wants the reserve currency, so it is dear: cheap loans for its issuer, but exports that cost more abroad. */
export const RESERVE_STRONG = 0.08;
const TRADE_FEE = 0.01;
export const feeOf = (p: Player) => (onPath(p, 'trade') ? 0 : TRADE_FEE);

export function finOf(p: Player): Finance {
  p.fin ??= { gdp: 0, prevGdp: 0, bonds: [], policyRate: NEUTRAL_RATE, currency: 100, gold: 0, stocks: {}, issuedThisTurn: 0 };
  p.fin.priceLevel ??= 1;
  p.fin.inflation ??= INFLATION_TARGET;
  return p.fin;
}
export const stabilityOf = (p: Player) => p.stability ?? STABILITY_BASE;
/** Raise or lower public order (5-100) and note why, for the chief of staff's report. */
export function steady(p: Player, d: number, why: string) {
  const was = stabilityOf(p);
  p.stability = Math.max(5, Math.min(100, was + d));
  blame(p, why, p.stability - was);
}
function blame(p: Player, why: string, d: number) {
  if (!d) return;
  const t = ((p.tally ??= {}).stability ??= {});
  t[why] = (t[why] ?? 0) + d;
}
export const debtOf = (p: Player) => money((p.fin?.bonds ?? []).reduce((a, b) => a + b.amount, 0));
export const inflationOf = (p: Player) => p.fin?.inflation ?? INFLATION_TARGET;
export const rateOf = (p: Player) => (has(p, 'central_bank') ? finOf(p).policyRate : NEUTRAL_RATE);
/** Local price of a tonne of gold: world price, your price level and your currency. */
export const goldPriceFor = (s: GameState, p: Player) => money((s.goldPrice ?? GOLD_BASE) * priceOf(p) * 100 / (p.fin?.currency ?? 100));
export const marketIndex = (s: GameState, id: string) => (id.includes('.') ? sectorIndex(s, id) : null) ?? s.markets?.[id] ?? 100;
export const defaulted = (s: GameState, p: Player) => (p.fin?.defaultedUntil ?? 0) > s.turn;
/** Nominal output (GDP in today's money). */
export const nominalGdp = (p: Player) => Math.max(5, finOf(p).gdp) * priceOf(p);
const round1 = money;
const round2 = (x: number) => Math.round(x * 100) / 100;

/** The world's interest rate: the average policy rate of the nations in play. */
export function worldRate(s: GameState) {
  const ns = s.players.filter((x) => x.alive && !x.isIndependent);
  return ns.length ? ns.reduce((a, x) => a + rateOf(x), 0) / ns.length : NEUTRAL_RATE;
}

/** Bonds sold this turn that are still owed: together they are one offering. */
export const offered = (p: Player) => { const ids = p.fin?.offer?.bonds ?? []; return ids.length ? finOf(p).bonds.filter((b) => ids.includes(b.id)) : []; };
const sum = (bs: { amount: number }[]) => bs.reduce((a, b) => a + b.amount, 0);

/** What a nation's bonds yield, split into the rate they start from and the premium lenders add.
 *  `apart`: debt to leave out (this turn's own offering, when more of it is priced); `currency`: the one it opened at. */
export function yieldParts(s: GameState, p: Player, apart = 0, currency = finOf(p).currency) {
  const f = finOf(p);
  const gdp = nominalGdp(p) * TURNS_PER_YEAR;           // a year of output
  const debt = Math.max(0, debtOf(p) - apart);
  // two-year bonds track the policy rate (and a little of the world's), plus a term premium; a central bank's credibility trims it
  const policy = 0.7 * rateOf(p) + 0.3 * worldRate(s) + 0.75 - (has(p, 'central_bank') ? 0.5 : 0);
  const ratio = debt / gdp;                                // debt to annual GDP
  const risk = 0.3 + 4 * Math.pow(ratio, 1.6);
  const stab = (STABILITY_BASE - stabilityOf(p)) / 12;
  const war = p.lastWarCost || s.battles.some((b) => b.attacker === p.id || b.defender === p.id) ? 0.75 : 0;
  const cover = debt > 0 ? reservesOf(s, p).total / debt : 0;               // gold and foreign assets behind the debt
  const goldCut = Math.min(1.5, 1.2 * cover);
  const fx = (100 - currency) / 40;
  const infl = Math.max(0, inflationOf(p) - INFLATION_TARGET) * 0.6;   // lenders want to be paid for inflation
  const backstop = Math.min(2, (6 * (f.creditSupport ?? 0)) / nominalGdp(p));
  const dflt = defaulted(s, p) ? 10 : 0;
  const politics = (inForce(s, 'sanctions', p.id) ? 2 : 0) + (inForce(s, 'condemn_aggression', p.id) ? 1.5 : 0) - (reserveHolder(s) === p.id ? 1 : inAccord(s, p.id) ? 0.5 : 0);
  const premium = risk + stab + war - goldCut + fx + infl - backstop + dflt + politics - (onPath(p, 'power') ? 1.5 : 0);
  return { policy: round2(policy), premium: round2(premium), fair: round1(Math.min(45, Math.max(0.25, policy + premium))) };
}

/** Yield (percent a year) this nation would pay on new bonds of `amount` now: the fair yield for 0, else the auction's clearing yield. */
export function yieldQuote(s: GameState, p: Player, amount = 0) {
  return amount > 0 ? bondAuction(s, p, amount).rate : yieldParts(s, p).fair;
}

/** Where this turn's offering starts from: as if none of it were sold yet, so that selling it in pieces changes nothing. */
export const offerParts = (s: GameState, p: Player) => yieldParts(s, p, sum(offered(p)), p.fin?.offer?.fx);

export type BondBidder = 'home' | 'market' | string;
export interface AuctionFill { by: BondBidder; amount: number; ask: number }

/** Who would lend to `p` now, how much and at what yield (the lowest they accept). */
export function bondBids(s: GameState, p: Player): AuctionFill[] {
  const f = finOf(p), fair = offerParts(s, p).fair, gdp = nominalGdp(p);
  const sold = f.offer?.home ?? f.issuedThisTurn, homeLeft = Math.max(0, 0.5 * gdp - sold);
  const bids: AuctionFill[] = [];
  // home savers: a first slice at the fair yield, a second only for more
  if (homeLeft > 0) {
    const a = Math.min(homeLeft, Math.max(0, 0.2 * gdp - sold));
    if (a > 0) bids.push({ by: 'home', amount: money(a), ask: round2(fair + 0.2) });
    if (homeLeft > a) bids.push({ by: 'home', amount: money(homeLeft - a), ask: round2(fair + 1.2) });
  }
  // other nations: friends lend cheaper, investors from high-rate countries want more
  if (!defaulted(s, p) && !onPath(p, 'self')) for (const q of s.players) {
    if (q.id === p.id || !q.alive || q.isIndependent || !has(q, 'banking')) continue;
    if (inForce(s, 'sanctions', p.id) || inForce(s, 'sanctions', q.id)) continue;
    const rel = relationOf(s, q.id, p.id);
    if (rel <= -30 || (q.fin?.shun?.[p.id] ?? -1) >= s.turn) continue;
    const bought = finOf(q).bondBoughtThisTurn ?? 0;
    let budget: number, ask: number;
    if (q.isBot) {
      budget = 0.3 * Math.max(0, q.res.dev + bought - 8) * (q.botStyle === 'merchant' ? 1.4 : 1) - bought;
      ask = fair + 0.6 - (rel / 100) * 1.5 + 0.3 * Math.max(0, rateOf(q) - rateOf(p));
    } else {
      const order = finOf(q).bondBid;
      if (!order) continue;
      budget = Math.min(order.budget - bought, q.res.dev);
      ask = Math.max(order.minYield, fair);
    }
    budget = money(Math.min(budget, q.res.dev));
    if (budget >= 0.5) bids.push({ by: q.id, amount: budget, ask: round2(ask) });
  }
  return bids.sort((a, b) => a.ask - b.ask);
}

/** Sell `amount` of new bonds: bids fill from the lowest yield up and every buyer gets the last accepted yield.
 *  Whatever nobody bids for goes to the open market at a steep and rising premium.
 *  What was sold earlier this turn counts: the bids it took are gone. */
export function bondAuction(s: GameState, p: Player, amount: number) {
  const fair = offerParts(s, p).fair, gdp = nominalGdp(p);
  const fills: AuctionFill[] = [];
  let left = amount, rate = fair;
  const bids = bondBids(s, p);
  const bid = sum(bids);
  for (const b of bids) {
    if (left <= 1e-9) break;
    const take = money(Math.min(left, b.amount));
    if (take <= 0) continue;
    fills.push({ by: b.by, amount: take, ask: b.ask });
    left = money(left - take); rate = b.ask;
  }
  if (left > 1e-9) {
    const ask = round2(fair + 2.5 + 10 * Math.pow(((finOf(p).offer?.market ?? 0) + left) / gdp, 2));
    fills.push({ by: 'market', amount: money(left), ask });
    rate = ask;
  }
  return { rate: round1(Math.min(45, Math.max(0.25, rate))), fair, fills, cover: round2(bid / Math.max(0.1, amount)) };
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
  check(!inResearch(p, tech), 'Already under way');
  check(canResearch(p, tech), `Research ${TECH_BY_ID[tech].requires.filter((r) => !has(p, r)).map((r) => TECH_BY_ID[r].name).join(' and ')} first`);
  check((p.projects?.length ?? 0) < researchSlots(p), `All ${researchSlots(p)} laboratories are busy`);
  check(tech !== 'enrichment' || !inForce(s, 'nuclear_test_ban'), 'The Non-Proliferation Treaty forbids enrichment');
  pay(p, researchCost(s, p, tech), TECH_BY_ID[tech].name);
  (p.projects ??= []).push({ tech, started: s.turn });
  log(s, `🔬 ${p.name} began researching ${TECH_BY_ID[tech].name}.`);
}
/** A second payment buys more people and night shifts: the project goes on as if it had run this many turns longer. */
export const RUSH_TURNS = 3;
export function rushResearch(s: GameState, pid: string, tech: TechId) {
  inPurchase(s);
  const p = getPlayer(s, pid), x = p.projects?.find((y) => y.tech === tech);
  check(x, 'Not under way');
  check(!x!.rush, 'Already hurried');
  pay(p, { dev: researchCost(s, p, tech).dev }, TECH_BY_ID[tech].name);
  x!.rush = true;
  log(s, `🔬 ${p.name} put more money into ${TECH_BY_ID[tech].name}.`);
}
/** Chance a project succeeds after `turns` turns: hurried work counts for more, export controls halve it. */
export const labChance = (s: GameState, p: Player, x: NonNullable<Player['projects']>[number], turns: number) =>
  Math.round(100 * researchChance(p, x.tech, turns + (x.rush ? RUSH_TURNS : 0)) * (inForce(s, 'tech_controls', p.id) ? 0.5 : 1)) / 100;
/** Stop a project to free its laboratory (the money spent is lost). */
export function cancelResearch(s: GameState, pid: string, tech: TechId) {
  inPurchase(s);
  const p = getPlayer(s, pid);
  check(inResearch(p, tech), 'Not under way');
  p.projects = p.projects!.filter((x) => x.tech !== tech);
}
/** Start of each turn: every project rolls for success, likelier the longer it has run. */
export function researchTurn(s: GameState) {
  for (const p of s.players) {
    if (!p.alive || !p.projects?.length) continue;
    for (const x of [...p.projects]) {
      if (has(p, x.tech)) { p.projects = p.projects.filter((y) => y !== x); continue; }   // got it another way (spies, a crisis)
      const turns = s.turn - x.started;
      if (x.tech === 'enrichment' && inForce(s, 'nuclear_test_ban')) continue;   // the treaty stops the work
      if (turns < 1 || (x.started >= 0 && rand(s) >= labChance(s, p, x, turns))) continue;
      p.projects = p.projects.filter((y) => y !== x);
      learn(p, x.tech);
      if (x.tech === 'enrichment') { s.enrichTechBuyers.push(p.id); systemChat(s, `☢ ${p.name} acquired Enrichment Technology.`); }
      log(s, `🔬 ${p.name} completed ${TECH_BY_ID[x.tech].name} after ${x.started < 0 ? s.turn : turns} turn${turns > 1 ? 's' : ''} of research.`);
      if (!p.isBot) systemChat(s, `🔬 Breakthrough: ${TECH_BY_ID[x.tech].name} is ready.`, [p.id]);
    }
  }
}

/** May this nation sell bonds at all? */
export const issuable = (s: GameState, p: Player) => has(p, 'banking') && !defaulted(s, p) && !onPath(p, 'self');
export function issueBonds(s: GameState, pid: string, amount: number) {
  inPurchase(s);
  const p = getPlayer(s, pid);
  check(has(p, 'banking'), 'Requires Banking');
  check(amountOk(amount, 0.5, 500), 'Issue between 0.5 and 500');
  check(!defaulted(s, p), 'Investors will not lend to a nation that defaulted. Wait until your credit recovers.');
  const auc = bondAuction(s, p, amount);
  const rate = auc.rate;
  const f = finOf(p);
  const held: Record<string, number> = {}, heldFx: Record<string, number> = {};
  let home = 0;
  const offer = (f.offer ??= { bonds: [], home: 0, market: 0, fx: f.currency });
  // bonds of one turn are one offering: borrowing more now lifts the rate of what was borrowed earlier this turn
  for (const b of offered(p)) b.rate = Math.max(b.rate, rate);
  for (const x of auc.fills) {
    if (x.by === 'home' || x.by === 'market') { home += x.amount; offer[x.by] = money(offer[x.by] + x.amount); continue; }
    const q = getPlayer(s, x.by), fq = finOf(q);
    q.res.dev = money(q.res.dev - x.amount);
    fq.bondBoughtThisTurn = money((fq.bondBoughtThisTurn ?? 0) + x.amount);
    held[q.id] = money((held[q.id] ?? 0) + x.amount);
    heldFx[q.id] = finOf(p).currency / fq.currency;
    capitalFlow(s, q, p, x.amount);
    if (!q.isBot) systemChat(s, `🏦 Your standing order bought ${x.amount} of ${p.name}'s bonds at ${rate}%.`, [q.id]);
  }
  f.bonds.push({ id: newId(s, 'b'), amount: money(amount), rate, issued: s.turn, due: s.turn + BOND_TERM, ...(Object.keys(held).length ? { held, heldFx } : {}) });
  offer.bonds.push(f.bonds.at(-1)!.id);
  f.issuedThisTurn = money(f.issuedThisTurn + Math.min(amount, home));
  p.res.dev = money(p.res.dev + amount);
  const buyers = Object.entries(held).map(([id, a]) => `${getPlayer(s, id).name} ${a}`);
  if (amount >= f.gdp * 0.3) news(s, { kind: 'bonds', a: p.id, n: money(amount), m: rate, tone: -0.5 });
  log(s, `🏦 ${p.name} sold ${money(amount)} in government bonds at ${rate}% (bid-to-cover ${auc.cover}${buyers.length ? `; abroad: ${buyers.join(', ')}` : ''}).`);
}

export function repayBond(s: GameState, pid: string, bondId: string) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = finOf(p);
  const b = f.bonds.find((x) => x.id === bondId);
  check(b, 'No such bond');
  payNominal(p, { dev: b.amount }, 'repaying the bond');
  payHolders(s, b, 1, pid);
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
    payNominal(p, { dev: money(price * tonnes * (1 + feeOf(p))) }, 'gold');
    f.gold = round1(f.gold + tonnes);
  } else {
    check(f.gold + 1e-9 >= -tonnes, 'Not that much gold in reserve');
    f.gold = round1(f.gold + tonnes);
    p.res.dev = money(p.res.dev + price * -tonnes * (1 - feeOf(p)));
  }
}

/** Money moving between two nations' currencies (and price levels). */
export const fx = (from: Player, to: Player) => (finOf(from).currency / finOf(to).currency) * (priceOf(to) / priceOf(from));
/** Buying pushes a market up, selling pushes it down: big orders against a small economy move it most. */
function impact(s: GameState, nation: Player, value: number, sector?: Sector) {
  const k = Math.max(-0.12, Math.min(0.12, ((sector ? 1.5 : 0.4) * value) / nominalGdp(nation)));
  s.markets ??= {};
  const secs = nation.fin?.sectors;
  if (sector && secs?.[sector]) {
    secs[sector]!.idx = round1(Math.max(5, secs[sector]!.idx * (1 + k)));
    s.markets[nation.id] = round1(Math.max(5, marketIndex(s, nation.id) * (1 + k / SECTORS.length)));
    return;
  }
  for (const sec of SECTORS) if (secs?.[sec]) secs[sec]!.idx = round1(Math.max(5, secs[sec]!.idx * (1 + k)));
  s.markets[nation.id] = round1(Math.max(5, marketIndex(s, nation.id) * (1 + k)));
}

export function invest(s: GameState, pid: string, nation: string, dev: number, sector?: Sector) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = finOf(p);
  check(has(p, 'stock_exchange'), 'Requires a Stock Exchange');
  const target = getPlayer(s, nation);
  check(target.alive && !target.isIndependent, 'That market is closed');
  check(amountOk(dev, 0.5, 1000), 'Invest at least 0.5');
  check(nation === pid || !inForce(s, 'sanctions', nation), 'Sanctions forbid investing there');
  check(nation === pid || !onPath(p, 'self'), 'A self-reliant nation does not buy shares abroad');
  check(!sector || (SECTORS.includes(sector) && target.fin?.sectors?.[sector]), 'No such sector yet');
  payNominal(p, { dev }, 'shares');
  const key = sector ? `${nation}.${sector}` : nation;
  const local = dev * fx(p, target) * (1 - feeOf(p));   // in their money
  f.stocks[key] = round2((f.stocks[key] ?? 0) + (local * 100) / marketIndex(s, key));
  impact(s, target, local, sector);
  capitalFlow(s, p, target, dev);
  if (nation === pid) { f.supportThisTurn = money((f.supportThisTurn ?? 0) + dev); }
}

export function divest(s: GameState, pid: string, key: string, shares: number) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = finOf(p);
  const held = f.stocks[key] ?? 0;
  check(shares > 0 && shares <= held + 1e-9, 'You do not hold that many shares');
  const [nation, sector] = key.split('.') as [string, Sector | undefined];
  const target = getPlayer(s, nation);
  const local = (shares * marketIndex(s, key)) / 100;
  f.stocks[key] = round2(held - shares);
  if (f.stocks[key] <= 0) delete f.stocks[key];
  p.res.dev = money(p.res.dev + (local / fx(p, target)) * (1 - feeOf(p)));
  impact(s, target, -local, sector);
  capitalFlow(s, p, target, -local / fx(p, target));
}
/** What shares are worth in your own money. */
export const holdingValue = (s: GameState, me: Player, key: string, shares: number) => {
  const target = s.players.find((x) => x.id === key.split('.')[0]);
  return money(((shares * marketIndex(s, key)) / 100) / (target ? fx(me, target) : 1));
};

/** A standing order to buy other nations' new bonds: up to `budget` a turn, only at `minYield` or more. Budget 0 cancels it. */
export function setBondBid(s: GameState, pid: string, budget: number, minYield: number) {
  const p = getPlayer(s, pid);
  check(has(p, 'banking'), 'Requires Banking');
  check(Number.isFinite(budget) && budget >= 0 && budget <= 1000 && Number.isFinite(minYield) && minYield >= 0 && minYield <= 30, 'Budget 0-1000, yield 0-30%');
  const f = finOf(p);
  if (budget < 0.5) delete f.bondBid;
  else f.bondBid = { budget: money(budget), minYield: round2(minYield) };
}
export const foreignHeld = (b: Bond) => money(Object.values(b.held ?? {}).reduce((a, x) => a + x, 0));
/** Pay foreign holders their share: `frac` of principal (1 at maturity or repayment). */
function payHolders(s: GameState, b: Bond, frac: number, issuer?: string) {
  for (const [id, a] of Object.entries(b.held ?? {})) {
    const q = s.players.find((x) => x.id === id);
    if (!q) continue;
    const r = issuer ? heldRatio(s, b, id, issuer) : 1;
    q.res.dev = money(q.res.dev + a * frac * r);
    const iss = issuer ? s.players.find((x) => x.id === issuer) : undefined;
    if (iss && frac >= 1) capitalFlow(s, q, iss, -a * r);      // the money comes home
  }
}
/** Money leaving for (+) or coming back from (−) another nation's assets: the buyer's currency weakens a little, the other's strengthens. */
export function capitalFlow(s: GameState, from: Player, to: Player, amount: number) {
  if (from.id === to.id || !amount) return;
  const ff = finOf(from), ft = finOf(to);
  const kf = Math.max(-0.05, Math.min(0.05, (0.15 * amount) / nominalGdp(from)));
  const kt = Math.max(-0.05, Math.min(0.05, (0.1 * amount) / nominalGdp(to)));
  ff.currency = round1(Math.max(40, Math.min(180, ff.currency * (1 - kf))));
  ft.currency = round1(Math.max(40, Math.min(180, ft.currency * (1 + kt))));
  ff.fxFlow = round2((ff.fxFlow ?? 0) - amount);
}
/** What a held bond is worth now in the holder's money: face value, moved by how the two currencies changed since purchase. */
export function heldRatio(s: GameState, b: Bond, holder: string, issuer: string) {
  const h = s.players.find((x) => x.id === holder), i = s.players.find((x) => x.id === issuer);
  if (!h || !i) return 1;
  const now = finOf(i).currency / finOf(h).currency;
  return round2(now / (b.heldFx?.[holder] ?? now));
}
/** Foreign reserves: gold, other nations' bonds and foreign shares, in your money. */
export function reservesOf(s: GameState, p: Player) {
  const f = finOf(p);
  const gold = money(f.gold * goldPriceFor(s, p));
  let bonds = 0;
  for (const h of bondHoldings(s, p.id)) bonds += h.amount * heldRatio(s, h.bond, p.id, h.issuer);
  let stocks = 0;
  for (const [key, n] of Object.entries(f.stocks)) if (key.split('.')[0] !== p.id && n > 0) stocks += holdingValue(s, p, key, n);
  return { gold, bonds: money(bonds), stocks: money(stocks), total: money(gold + bonds + stocks) };
}

/** Bonds of other nations that `pid` holds. */
export function bondHoldings(s: GameState, pid: string) {
  const out: { issuer: string; bond: Bond; amount: number }[] = [];
  for (const q of s.players) for (const b of q.fin?.bonds ?? []) { const a = b.held?.[pid]; if (a) out.push({ issuer: q.id, bond: b, amount: a }); }
  return out;
}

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
  const domestic = money(f.bonds.reduce((a, b) => a + b.amount - foreignHeld(b), 0));
  check(domestic + 1e-9 >= amount, `The central bank can only buy back bonds held at home (${domestic})`);
  let left = amount;
  for (const b of [...f.bonds].sort((a, c) => c.rate - a.rate)) {
    if (left <= 0) break;
    const take = Math.min(b.amount - foreignHeld(b), left);
    if (take <= 0) continue;
    b.amount = money(b.amount - take); left = money(left - take);
  }
  f.bonds = f.bonds.filter((b) => b.amount > 0);
  f.qeThisTurn = money((f.qeThisTurn ?? 0) + amount);
  log(s, `${p.name}'s central bank bought back ${money(amount)} of government bonds with new money.`);
}

// ---------- income modifiers ----------
/** Multiplier on (real) money income: technology, the policy rate and public order. */
export function devMultiplier(p: Player) {
  const st = stabilityOf(p);
  return (1 + (has(p, 'industrialization') ? 0.1 : 0)) * (1 + (NEUTRAL_RATE - rateOf(p)) * 0.015) * (st >= 50 ? 1 : 0.6 + 0.008 * st) * societyFactor(p) * energyFactor(p) * (1 - dragOf(p));
}
export const grainMultiplier = (p: Player) => 1 + (has(p, 'green_revolution') ? 0.2 : 0);
export const ironMultiplier = (p: Player) => 1 + (has(p, 'metallurgy') ? 0.15 : 0);

export function culturePerTurn(s: GameState, p: Player) {
  let c = Math.floor(cityTotal(s, p.id) / 8) + (has(p, 'printing') ? 1 : 0);
  for (const t of s.tiles) c += (t.cultural?.[p.id] ?? 0) * 2;
  c += worksCulture(p);
  if (has(p, 'broadcasting')) c *= 1.5;
  if (has(p, 'internet')) c *= 1.5;
  if (onPath(p, 'culture')) c *= 1.5;
  if (onPath(p, 'power')) c *= 0.5;
  return Math.floor(c);
}

/** What moved inflation this turn, for the Nation tab (percentage points a year). */
export function inflationDrivers(s: GameState, p: Player) {
  const f = finOf(p);
  const gdp = nominalGdp(p);
  const growth = f.prevGdp > 0 ? (f.gdp - f.prevGdp) / f.prevGdp : 0;
  return {
    rate: -0.6 * (rateOf(p) - NEUTRAL_RATE),
    borrowing: (8 * f.issuedThisTurn) / gdp,
    money: (14 * (f.qeThisTurn ?? 0)) / gdp,
    war: p.lastWarCost || s.battles.some((b) => b.attacker === p.id || b.defender === p.id) ? 0.8 : 0,
    currency: onPath(p, 'self') ? 0 : (100 - f.currency) / 25,
    boom: Math.max(0, growth) * 3,
    credit: Math.max(-0.5, Math.min(1.5, ((f.creditGrowth ?? 0) - (f.livingLoans ?? 0)) * 15)),   // households borrowing to spend more (not to get by)
    energy: onPath(p, 'self') ? 0 : energyInflation(s, p) / 2,
    rush: Math.min(4, 5 * Math.max(0, (f.spent ?? 0) / buyingRoom(p) - 1)),                 // buying more than the economy can make
    tariffs: f.trade && f.trade.m > 0 ? Math.min(2, (f.trade.tariffRev / f.trade.m) * 5) : 0,
    taxes: taxPrices(p),                                                                      // a new tax on the till, once
  };
}

// ---------- the banks ----------
/** Commercial banks lend at the policy rate plus a spread that widens with risk: unrest, heavy household debt, default. */
export function bankRates(s: GameState, p: Player) {
  const f = finOf(p), gdpYear = nominalGdp(p) * TURNS_PER_YEAR;
  const hhRatio = (f.household ?? 0.6 * gdpYear) / Math.max(1, gdpYear);
  const spread = 1.5 + Math.max(0, STABILITY_BASE - stabilityOf(p)) * 0.03 + Math.max(0, hhRatio - 0.8) * 2 + Math.max(0, (f.delinq ?? 0) - 2) * 0.3 + (defaulted(s, p) ? 3 : 0);
  return { lend: round2(rateOf(p) + spread), deposit: round2(Math.max(0, rateOf(p) - 0.5)), spread: round2(spread) };
}
/** Quarters of a slump banks go on lending through before they hold back. */
export const BANK_PATIENCE = 3;
/** Banks hold back new loans: the slump drags on, or too many families are behind. */
export const banksTight = (p: Player) => (p.fin?.slump ?? 0) > BANK_PATIENCE || (p.fin?.delinq ?? 0) > 4;
/** One quarter of household credit: cheap loans and a growing economy make families borrow. When the economy shrinks they
 *  borrow too, to get by, until the slump drags on and the banks hold back. Heavy repayments make them fall behind. */
function bankTurn(s: GameState, p: Player) {
  const f = finOf(p), gdpYear = nominalGdp(p) * TURNS_PER_YEAR;
  const growth = f.prevGdp > 0 ? Math.max(-0.3, Math.min(0.3, (f.gdp - f.prevGdp) / f.prevGdp)) : 0;
  const r = bankRates(s, p);
  const h0 = f.household ?? round1(0.6 * gdpYear);
  f.slump = growth < -0.01 ? (f.slump ?? 0) + 1 : growth > 0.01 ? 0 : Math.max(0, (f.slump ?? 0) - 1);
  const long = Math.max(0, f.slump - BANK_PATIENCE);
  f.livingLoans = Math.round(0.35 * Math.max(0, -growth) * Math.max(0, 1 - 0.4 * long) * 10000) / 10000;
  const g = Math.max(-0.04, Math.min(0.06, 0.01 + 0.006 * (NEUTRAL_RATE + 1.5 - r.lend) + 0.3 * Math.max(0, growth) + f.livingLoans
    - Math.min(0.03, 0.012 * long) - Math.max(0, (f.delinq ?? 0) - 4) * 0.004));
  f.household = round1(h0 * (1 + g) * (1 + (f.inflation ?? INFLATION_TARGET) / 400));
  f.creditGrowth = round2(g * 100) / 100;
  const dsr = (f.household * (r.lend / 100 + 0.05)) / Math.max(1, gdpYear);   // interest plus principal against a year's income
  f.delinq = round2(Math.max(0.3, Math.min(25, 0.6 + Math.max(0, dsr - 0.05) * 30 + Math.max(0, -growth) * 30 + (stabilityOf(p) < 40 ? 1 : 0) + propertyStrain(p))));
  f.lendRate = r.lend; f.depositRate = r.deposit;
  f.bankHist = [...(f.bankHist ?? []), { turn: s.turn, policy: round2(rateOf(p)), lend: r.lend, bond: yieldParts(s, p).fair, gov: round2((100 * debtOf(p)) / Math.max(1, gdpYear)), hh: round2((100 * f.household) / Math.max(1, gdpYear)) }].slice(-40);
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
    (p.tally ??= {}).prices = d;
    const push = INFLATION_TARGET + d.rate + d.borrowing + d.money + d.war + d.currency + d.boom + d.credit + d.rush + d.energy + d.tariffs + d.taxes;
    f.inflation = round2(Math.max(-3, Math.min(40, 0.6 * inflationOf(p) + 0.4 * push)));
    f.priceLevel = Math.round(priceOf(p) * (1 + f.inflation / 100 / TURNS_PER_YEAR) * 10000) / 10000;
    f.issuedThisTurn = 0; delete f.offer; f.spent = 0; f.qeThisTurn = 0; f.bondBoughtThisTurn = 0;
    const support = f.supportThisTurn ?? 0;
    f.supportThisTurn = 0;
    f.creditSupport = money((f.creditSupport ?? 0) / 2);
    p.researchedThisTurn = 0;
    // 1. a trading neutral's bankers put its treasury to work (up to a year's output); coupons, then bonds that mature
    if (onPath(p, 'trade')) p.res.dev = money(p.res.dev + 0.01 * Math.min(p.res.dev, nominalGdp(p) * TURNS_PER_YEAR));
    let due = 0;
    for (const b of f.bonds) due += coupon(b.amount, b.rate);
    due = round2(due);
    f.lastCoupon = due;
    if (due > 0) {
      if (p.res.dev + 1e-9 >= due) {
        p.res.dev = money(p.res.dev - due);
        for (const b of f.bonds) for (const [id, a] of Object.entries(b.held ?? {})) { const q = s.players.find((x) => x.id === id); if (q) q.res.dev = money(q.res.dev + coupon(a, b.rate) * heldRatio(s, b, id, p.id)); }
      } else defaultOn(s, p, due);
    }
    for (const b of [...f.bonds]) {
      if (b.due > s.turn) continue;
      if (p.res.dev + 1e-9 >= b.amount) { p.res.dev = money(p.res.dev - b.amount); payHolders(s, b, 1, p.id); f.bonds = f.bonds.filter((x) => x !== b); continue; }
      // cannot repay: rolled over at a distressed rate
      const rate = round1(yieldQuote(s, p, b.amount) + 2);
      b.rate = rate; b.issued = s.turn; b.due = s.turn + BOND_TERM;
      steady(p, -3, 'debt');
      systemChat(s, `A bond of ${b.amount} matured and could not be repaid: rolled over at ${rate}%.`, [p.id]);
    }
    // 1b. the banks: lending and deposit rates, household loans, delinquencies
    bankTurn(s, p);
    // 2. culture
    p.culturePerTurn = culturePerTurn(s, p);
    p.culture = (p.culture ?? 0) + p.culturePerTurn;
    // 3. stability
    const cities = cityTotal(s, p.id);
    const lost = Math.max(0, (f.lastCities ?? cities) - cities), gained = Math.max(0, cities - (f.lastCities ?? cities));
    f.cityLoss = lost; f.lastCities = cities;
    const rate = rateOf(p);
    let st = stabilityOf(p);
    const add = (d: number, why: string) => { st += d; blame(p, why, d); };
    // drifts toward a calm level that culture raises (up to +20)
    const calm = STABILITY_BASE + (onPath(p, 'self') ? 5 : 0) + Math.min(20, (p.culture ?? 0) / 12);
    add((calm - st) * (0.1 + (has(p, 'philosophy') ? 0.05 : 0)), 'calm');
    add(-lost * 4, 'lost'); add(Math.min(3, gained), 'gained');
    add(-Math.max(0, Math.abs(rate - NEUTRAL_RATE) - 3) * 1.5, 'rate');
    add(-(Math.max(0, f.inflation - 3) * 0.8 + Math.max(0, -f.inflation) * 1.2), 'prices');   // rising prices (or falling ones) anger people
    add(Math.min(2, (support / nominalGdp(p)) * 6), 'support');                               // propping up markets calms nerves
    add(-Math.max(0, (f.delinq ?? 0) - 3) * 0.8, 'loans');                                     // families falling behind on loans
    if (p.warDebt) add(-2, 'supplies');
    if (p.capitalGeneral) add(-5, 'capital');
    add(taxUnrest(p), 'taxes');
    p.stability = Math.round(Math.max(5, Math.min(100, st)));
    // 4. currency
    const debt = debtOf(p), gdpYear = nominalGdp(p) * TURNS_PER_YEAR;
    const res = reservesOf(s, p);
    const cover = res.total / Math.max(debt, gdpYear / 4);
    const target = 100 * (1 + 0.03 * (rate - NEUTRAL_RATE) - 0.02 * (f.inflation - INFLATION_TARGET) + Math.min(0.3, 0.25 * cover)
      - 0.25 * (debt / gdpYear) + (p.stability - STABILITY_BASE) / 250 - (defaulted(s, p) ? 0.25 : 0) + (reserveHolder(s) === p.id ? RESERVE_STRONG : 0)
      + Math.max(-0.12, Math.min(0.12, 0.5 * (f.trade?.ca ?? 0) / Math.max(1, f.gdp))));   // a current-account surplus lifts the currency
    // a central bank with big reserves sells them to slow a fall (up to half of it)
    const cushion = target < f.currency ? Math.min(0.5, res.total / Math.max(1, gdpYear)) : 0;
    f.currency = round1(Math.max(40, Math.min(180, f.currency + (target - f.currency) * 0.4 * (1 - cushion))));
    f.fxFlow = 0;
    // 5. the national stock market (in nominal terms: it also rises with prices)
    //    (by sector: each sector's earnings and valuation; the index is their weighted mix)
    s.markets[p.id] = round1(Math.max(5, sectorTurn(s, p, { rate, neutral: NEUTRAL_RATE, inflation: f.inflation, lost })));
    f.lastYield = yieldQuote(s, p);
    taxTurn(s, p);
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
  for (const b of f.bonds) { b.amount = money(b.amount / 2); for (const k of Object.keys(b.held ?? {})) b.held![k] = money(b.held![k] / 2); }
  f.defaultedUntil = s.turn + 5;
  news(s, { kind: 'default', a: p.id, tone: -2 });
  steady(p, -20, 'default');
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
