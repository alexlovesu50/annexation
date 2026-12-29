/** The world's money. Nobody votes for it: it emerges. Each nation's money has a share of what the world keeps and trades in,
 *  and the share drifts, turn by turn, toward its pull:
 *  - backing: the gold behind it (what opens the door while the world has no common money yet);
 *  - use: how much of the world's trade is with this nation (the heaviest pull once a common money is settled, and a
 *    must for the crown: money that trade does not run on never becomes the world's);
 *  - a safe place: its bonds held abroad;
 *  - all of it times trust: calm at home, steady prices, debts and wars it can carry.
 *  Money draws money (everyone uses what everyone uses), and habit keeps the leader ahead: it changes slowly, until a shock.
 *  From half the world's money on, it is the reserve currency. */
import type { GameState, Player } from '../types';
import { GOLD_BASE, STABILITY_BASE, TURNS_PER_YEAR, debtOf, defaulted, finOf, foreignHeld, inflationOf, nominalGdp, stabilityOf } from './finance';
import { activeHumans, log, news, priceOf } from './helpers';
import { accordOf, inForce, reserveHolder } from './worldrules';

export const RESERVE_AT = 50;       // percent of the world's money that makes a reserve currency
export const RESERVE_TWO = 65;      // with only two nations left, one always has half
export const RESERVE_LOST = 38;     // the leader keeps its standing down to here
const DRIFT = 0.12, SHOCK = 0.3, HABIT = 1.35, ACCORD = 0.6;
const WEIGHTS = { young: { gold: 0.35, trade: 0.35, bonds: 0.1, size: 0.2 }, settled: { gold: 0.1, trade: 0.45, bonds: 0.25, size: 0.2 } };
export type Pull = keyof typeof WEIGHTS.young;
export const PULLS: Pull[] = ['gold', 'trade', 'bonds', 'size'];
/** To take the crown a nation must also carry at least its equal part of the world's trade (0 to 1). */
export const tradeNeed = (n: number) => 1 / Math.max(1, n);
export const tradesEnough = (part: number, n: number) => part >= tradeNeed(n) - 0.005;
export const reserveAt = (n: number) => (n <= 2 ? RESERVE_TWO : RESERVE_AT);

/** How far the world trusts a nation to look after its money (0.1 to 1.2), and what eats at it. */
export function trustOf(s: GameState, p: Player) {
  const ratio = debtOf(p) / Math.max(1, nominalGdp(p) * TURNS_PER_YEAR), infl = inflationOf(p);
  const war = s.battles.some((b) => b.attacker === p.id || b.defender === p.id);
  const cuts = {
    calm: Math.max(0, (STABILITY_BASE - stabilityOf(p)) / 100),
    prices: Math.min(0.6, Math.max(0, Math.abs(infl - 2) - 1.5) * 0.06),
    debt: Math.min(0.5, Math.max(0, ratio - 0.6) * 0.5),
    war: (war ? 0.1 : 0) + (p.warDebt ? 0.2 : 0),
    default: defaulted(s, p) ? 0.7 : 0,
    sanctions: inForce(s, 'sanctions', p.id) ? 0.4 : 0,
  };
  const good = Math.max(0, (stabilityOf(p) - STABILITY_BASE) / 150);
  const value = Math.max(0.1, Object.values(cuts).reduce((a, x) => a * (1 - Math.min(0.9, x)), 1 + good));
  return { value, cuts };
}

/** Each nation's part of the world's gold, trade, bonds abroad and output (0 to 1), its trust, and where its share is heading. */
export function moneyPull(s: GameState) {
  const all = activeHumans(s), holder = reserveHolder(s), w = holder || s.reserve?.since ? WEIGHTS.settled : WEIGHTS.young;
  const raw: Record<Pull, (p: Player) => number> = {
    gold: (p) => finOf(p).gold,
    trade: (p) => (finOf(p).trade?.x ?? 0) + (finOf(p).trade?.m ?? 0),
    bonds: (p) => finOf(p).bonds.reduce((a, b) => a + foreignHeld(b), 0) / priceOf(p),
    size: (p) => finOf(p).gdp,
  };
  // a tonne of gold, or one small bond, is not a mountain just because nobody else has any: a quarter of a turn's output must back it
  const world = all.reduce((a, p) => a + finOf(p).gdp, 0) * 0.25, least: Record<Pull, number> = { gold: world / GOLD_BASE, trade: 0, bonds: world, size: 0 };
  const sum = Object.fromEntries(PULLS.map((k) => [k, all.reduce((a, p) => a + raw[k](p), 0)])) as Record<Pull, number>;
  const accord = accordOf(s), friends = accord ? all.filter((p) => accord.members?.includes(p.id)).length / Math.max(1, all.length - 1) : 0;
  const rows = all.map((p) => {
    const part = Object.fromEntries(PULLS.map((k) => [k, sum[k] + least[k] > 0 ? (raw[k](p) + least[k] / all.length) / (sum[k] + least[k]) : 1 / all.length])) as Record<Pull, number>;
    const trust = trustOf(s, p);
    const pull = PULLS.reduce((a, k) => a + w[k] * part[k], 0) * trust.value * (p.id === holder ? HABIT : 1) * (accord?.target === p.id ? 1 + ACCORD * friends : 1);
    return { p, part, trust, pull };
  });
  const net = rows.reduce((a, r) => a + r.pull ** 2, 0) || 1;   // money draws money
  return rows.map((r) => ({ ...r, goal: (100 * r.pull ** 2) / net }));
}

const r1 = (x: number) => Math.round(x * 10) / 10;

/** Once a turn, after the treasuries: shares drift, and a new money may rise or the old one fall. */
export function reserveTurn(s: GameState) {
  const rows = moneyPull(s);
  if (!rows.length) return;
  const fresh = !s.reserve, st = (s.reserve ??= { share: {} }), accord = accordOf(s);
  if (fresh) {
    for (const r of rows) st.share[r.p.id] = s.turn <= 1 ? 100 / rows.length : r.goal;
    // games begun when the Assembly still named the reserve currency: its issuer keeps it
    const named = accord && rows.find((r) => r.p.id === accord.target);
    if (named) st.share[named.p.id] = Math.max(st.share[named.p.id], (reserveAt(rows.length) + 5) / 100 * rows.reduce((a, r) => a + (r === named ? 0 : st.share[r.p.id]), 0) / (1 - (reserveAt(rows.length) + 5) / 100));
  }
  const was = Object.fromEntries(rows.map((r) => [r.p.id, st.share[r.p.id] ?? 0]));
  for (const r of rows) if (!fresh) st.share[r.p.id] = was[r.p.id] + (r.goal - was[r.p.id]) * (r.trust.value < 0.5 && r.goal < was[r.p.id] ? SHOCK : DRIFT);
  const total = rows.reduce((a, r) => a + st.share[r.p.id], 0) || 1, share: Record<string, number> = {};
  for (const r of rows) share[r.p.id] = r1((100 * st.share[r.p.id]) / total);
  st.share = share; st.was = was;
  // the crown: taken at half by a nation the world trades with, held until it slips below RESERVE_LOST or another money overtakes it
  const able = (id: string) => share[id] >= reserveAt(rows.length) && (fresh || tradesEnough(rows.find((r) => r.p.id === id)!.part.trade, rows.length));
  const old = st.holder, top = rows.map((r) => r.p.id).sort((a, b) => share[b] - share[a])[0];
  const keeps = !!old && (share[old] ?? 0) >= Math.max(RESERVE_LOST, rows.length <= 2 ? RESERVE_AT : 0) && (top === old || !able(top));
  const now = keeps ? old : able(top) ? top : undefined;
  if (now === old) return;
  st.holder = now;
  if (now) st.since = s.turn;
  const name = (id?: string) => s.players.find((x) => x.id === id)?.name ?? '?';
  if (now) { log(s, `💱 The world now keeps its savings in the money of ${name(now)}: it is the reserve currency.`); news(s, { kind: 'reserve', a: now, b: old, tone: 2 }); }
  else { log(s, `💱 The money of ${name(old)} is no longer the reserve currency.`); news(s, { kind: 'reserve', a: old!, tone: -2, tag: 'lost' }); }
}
