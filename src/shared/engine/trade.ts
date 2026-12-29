// Everyday trade between nations (design: trade balance). Goods flow every turn by a gravity rule: big
// economies on good terms trade most. A cheap currency sells more abroad, a tariff keeps goods out (and earns
// a little, and raises prices). Exports, imports and income from foreign assets make the current account,
// which in turn moves the currency.
import { onPath } from '../paths';
import { UNITS } from '../data';
import type { Deal, GameState, Player, SeaLane, TradeBundle } from '../types';
import { activeHumans, check, getPlayer, log, money, news, priceOf } from './helpers';
import { TURNS_PER_YEAR, bondHoldings, coupon, finOf, foreignHeld, nominalGdp } from './finance';
import { adjustRelation, inForce, relationOf, sanctioned } from './worldrules';

const r2 = (x: number) => Math.round(x * 100) / 100;
export const MAX_TARIFF = 60;
export const tariffOn = (p: Player, from: string) => p.tariffs?.[from] ?? 0;

const sails = (s: GameState, l: SeaLane) => (l.suspendedUntil ?? -1) < s.turn;   // pirates shut a lane for a turn

/** What `a` sells to `b` in a turn (in real money), and why. */
export function exportsTo(s: GameState, a: Player, b: Player) {
  const fa = finOf(a), fb = finOf(b);
  if (fa.gdp <= 0 || fb.gdp <= 0) return 0;
  const base = 0.05 * Math.sqrt(fa.gdp * fb.gdp);
  const rel = relationOf(s, a.id, b.id);
  const relK = rel > -30 ? 1 + rel / 200 : 0.4;
  const war = s.battles.some((x) => (x.attacker === a.id && x.defender === b.id) || (x.attacker === b.id && x.defender === a.id)) ? 0.2 : 1;
  const sanc = sanctioned(s, a.id) || sanctioned(s, b.id) ? 0.1 : 1;
  const lane = (a.lanes ?? []).some((l) => l.to === b.id && sails(s, l)) || (b.lanes ?? []).some((l) => l.to === a.id && sails(s, l)) ? 1.3 : 1;
  const price = (fb.currency / fa.currency) ** 1.1;            // a weak currency makes your goods cheap abroad
  const t = tariffOn(b, a.id) * (inForce(s, 'free_trade') ? 0.5 : 1);
  const path = (onPath(a, 'trade') ? 1.25 : 1) * (onPath(a, 'self') || onPath(b, 'self') ? 0.4 : 1);
  return Math.max(0, base * relK * war * sanc * lane * price * path * (1 - t / 100) ** 1.5);
}

// ---------- direct deals ----------
const isEmpty = (b: TradeBundle) => !Object.values(b.res ?? {}).some((n) => n! > 0) && !b.units?.length && !b.cities?.length;
/** Note the goods of an accepted offer (call before they change hands). A gift is aid, not trade. */
export function noteDeal(s: GameState, a: string, b: string, give: TradeBundle, take: TradeBundle) {
  if (isEmpty(give) || isEmpty(take)) return;
  const goods: Deal['goods'] = {};
  for (const [side, k] of [[give, 1], [take, -1]] as const) {
    for (const g of ['grain', 'iron', 'oil', 'uranium'] as const) if (side.res?.[g]) goods[g] = (goods[g] ?? 0) + k * side.res[g]!;
    for (const id of side.units ?? []) { const c = UNITS[s.units[id].type].cost; goods.arms = (goods.arms ?? 0) + k * (c.dev + c.grain + c.iron + c.oil); }
  }
  if (Object.keys(goods).length) (s.dealLog ??= []).push({ turn: s.turn, a, b, goods });
}
/** Goods `p` traded by direct offers, a turn, over the last year. Goods that only went there and back again cancel out. */
export function dealsOf(s: GameState, p: Player) {
  const net: Record<string, number> = {}, price: Record<string, number> = { grain: 1, iron: 1, oil: s.oilPrice ?? 1.2, uranium: 3, arms: 1 };
  for (const d of s.dealLog ?? []) if ((d.a === p.id || d.b === p.id) && d.turn >= s.turn - TURNS_PER_YEAR)
    for (const [g, n] of Object.entries(d.goods)) { const k = (d.a === p.id ? d.b : d.a) + ':' + g; net[k] = (net[k] ?? 0) + (d.a === p.id ? n! : -n!); }
  return Object.entries(net).reduce((a, [k, n]) => a + Math.abs(n) * price[k.slice(k.lastIndexOf(':') + 1)], 0) / TURNS_PER_YEAR;
}
/** How much of the world's trade runs through a nation: everyday exports and imports, and its direct deals. */
export const tradeVolume = (p: Player) => { const t = p.fin?.trade; return t ? t.x + t.m + (t.deals ?? 0) : 0; };

/** Once a turn, before the treasury: trade flows, tariff revenue, the current account. */
export function tradeTurn(s: GameState) {
  const all = activeHumans(s);
  if (s.dealLog) s.dealLog = s.dealLog.filter((d) => d.turn >= s.turn - TURNS_PER_YEAR);
  for (const p of all) {
    const f = finOf(p);
    const partners: Record<string, { x: number; m: number }> = {};
    let x = 0, m = 0, rev = 0;
    for (const q of all) {
      if (q.id === p.id) continue;
      const out = exportsTo(s, p, q), inn = exportsTo(s, q, p);
      partners[q.id] = { x: r2(out), m: r2(inn) };
      x += out; m += inn;
      rev += inn * tariffOn(p, q.id) / 100 * (inForce(s, 'free_trade') ? 0.5 : 1);
    }
    // income from abroad: coupons on foreign bonds in, coupons on our debt held abroad out
    let inc = 0;
    for (const h of bondHoldings(s, p.id)) inc += coupon(h.amount, h.bond.rate) / priceOf(p);
    for (const b of f.bonds) inc -= coupon(foreignHeld(b), b.rate) / priceOf(p);
    // oil bought and sold on the world market counts too
    const el = p.energy?.last;
    if (el) { x += el.revenue / priceOf(p); m += el.cost / priceOf(p); }
    const nx = x - m;
    // direct deals count for at most as much as the everyday trade: two friends cannot swap their way to the top
    const deals = r2(Math.min(x + m, dealsOf(s, p)));
    f.trade = { x: r2(x), m: r2(m), nx: r2(nx), tariffRev: r2(rev), income: r2(inc), ca: r2(nx + inc), partners, ...(deals > 0 ? { deals } : {}) };
    p.res.dev = money(p.res.dev + (0.15 * x + 0.05 * m + rev) * priceOf(p));
    (f.tradeHist ??= []).push({ turn: s.turn, x: r2(x), m: r2(m), ca: r2(nx + inc) });
    if (f.tradeHist.length > 40) f.tradeHist.splice(0, f.tradeHist.length - 40);
    if (nominalGdp(p) > 0 && Math.abs(nx) / f.gdp >= 0.08) news(s, { kind: 'trade', a: p.id, n: r2(nx), tone: nx > 0 ? 1 : -1 });
    // standing tariffs keep souring relations a little
    for (const [id, t] of Object.entries(p.tariffs ?? {})) if (t >= 10) adjustRelation(s, p.id, id, -Math.round(t / 10), 'tariff');
  }
}

export function setTariff(s: GameState, pid: string, nation: string, rate: number) {
  check(s.phase.startsWith('econ_'), 'Tariffs are set in the economic phase');
  check(nation !== pid, 'Choose another nation');
  check(Number.isFinite(rate) && rate >= 0 && rate <= MAX_TARIFF, `Tariffs run from 0 to ${MAX_TARIFF}%`);
  const p = getPlayer(s, pid), o = getPlayer(s, nation);
  check(o.alive && !o.isIndependent, 'That nation is gone');
  const was = tariffOn(p, nation), now = Math.round(rate);
  if (was === now) return;
  (p.tariffs ??= {})[nation] = now;
  if (!now) delete p.tariffs[nation];
  if (now > was) adjustRelation(s, pid, nation, -Math.round((now - was) / 2), 'tariff');
  else adjustRelation(s, pid, nation, Math.round((was - now) / 4), 'tariff');
  log(s, `🚢 ${p.name} ${now > was ? 'raised' : 'cut'} its tariff on ${o.name} to ${now}%.`);
  news(s, { kind: 'tariff', a: pid, b: nation, n: now, m: was, tone: now > was ? -1 : 1 });
}
