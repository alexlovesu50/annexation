// What the treasury can expect at the start of the next turn: every regular flow of money, in and out, as things stand.
// Nothing here changes the game; the flows themselves are in economy, trade, energy, finance, maritime, assembly and paths.
// Dice (pirates, epidemics, crises) and what others will do cannot be known, so it is an estimate.
import { UNITS } from '../data';
import type { GameState, Player, TaxId } from '../types';
import { accordDue, assemblyOf } from './assembly';
import { moneyOutput } from './economy';
import { TURNS_PER_YEAR, bondHoldings, coupon, finOf, fx, heldRatio, nominalGdp } from './finance';
import { foodNeed } from './food';
import { activeHumans, getPlayer, money, priceOf, upkeepBill } from './helpers';
import { laneIncome, laneRisk } from './maritime';
import { onPath } from '../paths';
import { TAX_IDS, taxShares } from './taxes';
import { exportsTo, tariffOn } from './trade';
import { inForce, tourismOf } from './worldrules';

export type FlowId = 'taxes' | 'trade' | 'tariffs' | 'lanes' | 'oilsold' | 'tourism' | 'coupons' | 'matured' | 'bankers' | 'tribute' | 'world'
  | 'army' | 'fuel' | 'interest' | 'repay' | 'oilbought' | 'worldcost' | 'tributepaid' | 'warcost' | 'damage' | 'hunger';
export type ArmyPart = 'land' | 'sea' | 'air' | 'missile';
/** One line of the budget; `parts` splits it further (each tax, each branch of the forces). */
export interface Flow { id: FlowId; v: number; parts?: { id: TaxId | ArmyPart; v: number; n?: number }[] }
export interface Budget { income: Flow[]; spend: Flow[]; in: number; out: number; net: number; /** oil the units burn from the store */ oil: number }

export function budgetOf(s: GameState, pid: string): Budget {
  const p = getPlayer(s, pid), f = finOf(p), k = priceOf(p), all = activeHumans(s), next = s.turn + 1;
  const income: Flow[] = [], spend: Flow[] = [];
  const add = (to: Flow[], id: FlowId, v: number, parts?: Flow['parts']) => { if (v >= 0.05) to.push({ id, v: money(v), ...(parts ? { parts } : {}) }); };

  // the cities' output, taxed
  const made = moneyOutput(s, p), share = taxShares(p);
  const taxes = TAX_IDS.map((id) => ({ id, v: money(made * share[id]) })).filter((x) => x.v >= 0.05);
  add(income, 'taxes', made * TAX_IDS.reduce((a, id) => a + share[id], 0), taxes);

  // trade: what firms abroad pay into the treasury, and the duty on what comes in
  let x = 0, m = 0, duty = 0;
  for (const q of all) if (q.id !== pid) {
    const inn = exportsTo(s, q, p);
    x += exportsTo(s, p, q); m += inn; duty += inn * tariffOn(p, q.id) / 100 * (inForce(s, 'free_trade') ? 0.5 : 1);
  }
  const el = p.energy?.last, sold = p.energy?.sell ? el?.revenue ?? 0 : 0, bought = el?.cost ?? 0;
  add(income, 'trade', (0.15 * x + 0.05 * m) * k + 0.15 * sold + 0.05 * bought);
  add(income, 'tariffs', duty * k);
  let ships = 0;
  for (const q of all) for (const l of q.lanes ?? []) if ((q.id === pid || l.to === pid) && (l.suspendedUntil ?? -1) < next) ships += laneIncome(s, l) * (1 - laneRisk(s, q.id, l)) * (q.id === pid ? 1 : 0.5);
  add(income, 'lanes', ships * k);
  add(income, 'oilsold', sold);
  add(income, 'tourism', tourismOf(s, p) * k);
  let coupons = 0, matured = 0;
  for (const h of bondHoldings(s, pid)) {
    const r = heldRatio(s, h.bond, pid, h.issuer);
    coupons += coupon(h.amount, h.bond.rate) * r;
    if (h.bond.due <= next) matured += h.amount * r;
  }
  add(income, 'coupons', coupons); add(income, 'matured', matured);
  if (onPath(p, 'trade')) add(income, 'bankers', 0.01 * Math.min(p.res.dev, nominalGdp(p) * TURNS_PER_YEAR));
  if (onPath(p, 'power')) add(income, 'tribute', p.tribute ?? 0);

  // what the World Assembly pays out and asks for
  let got = 0, given = 0;
  for (const r of assemblyOf(s).active) {
    if (r.until < next) continue;
    if (r.kind === 'world_expo' && r.target === pid) got += 2 * k;
    if (r.kind === 'reforestation') given += 1.5 * k;
    if (r.kind === 'pandemic_preparedness') given += k;
    if (r.kind === 'reserve_currency') {
      const host = all.find((q) => q.id === r.target), members = all.filter((q) => r.members?.includes(q.id)), due = host && members.length ? accordDue(host, r.share) : 0;
      if (host?.id === pid) given += due; else if (host && r.members?.includes(pid)) got += (due / members.length) * fx(host, p);
    }
    if (r.kind === 'development_fund') {
      const order = [...all].sort((a, b) => finOf(b).gdp - finOf(a).gdp), half = Math.floor(order.length / 2), at = order.findIndex((q) => q.id === pid);
      const fee = (q: Player) => finOf(q).gdp * priceOf(q) * 0.04;
      if (at < half) given += fee(p); else if (at >= order.length - half) got += order.slice(0, half).reduce((a, q) => a + fee(q), 0) / Math.max(1, half);
    }
  }
  add(income, 'world', got);

  // the forces: pay for every branch, and fuel the store cannot cover
  const bill = upkeepBill(s, pid), branch: Record<ArmyPart, { v: number; n: number }> = { land: { v: 0, n: 0 }, sea: { v: 0, n: 0 }, air: { v: 0, n: 0 }, missile: { v: 0, n: 0 } };
  for (const u of Object.values(s.units)) if (u.owner === pid) { const b = branch[UNITS[u.type].domain]; b.v += UNITS[u.type].upkeep; b.n++; }
  for (const n of Object.values(s.nukes)) if (n.owner === pid) { branch.missile.v += 4; branch.missile.n++; }
  const raw = Object.values(branch).reduce((a, b) => a + b.v, 0) || 1;
  add(spend, 'army', bill.pay, (Object.keys(branch) as ArmyPart[]).filter((id) => branch[id].v > 0).map((id) => ({ id, v: money(branch[id].v / raw * bill.pay), n: branch[id].n })));
  add(spend, 'fuel', bill.importDev);
  add(spend, 'interest', f.bonds.reduce((a, b) => a + coupon(b.amount, b.rate), 0));
  add(spend, 'repay', f.bonds.filter((b) => b.due <= next).reduce((a, b) => a + b.amount, 0));
  add(spend, 'oilbought', bought);
  add(spend, 'worldcost', given);
  add(spend, 'tributepaid', p.tributePaid ?? 0);
  add(spend, 'warcost', p.warDebt ?? 0);
  add(spend, 'damage', p.pendingDevLoss * k);
  const need = foodNeed(s, pid), short = need - p.res.grain - (f.lastIncome?.grain ?? 0);
  if (need > 0 && short > 0) add(spend, 'hunger', Math.min(p.res.dev, nominalGdp(p)) * 0.3 * Math.min(1, short / need));

  const sum = (l: Flow[]) => money(l.reduce((a, b) => a + b.v, 0));
  const ins = sum(income), out = sum(spend);
  return { income: income.sort((a, b) => b.v - a.v), spend: spend.sort((a, b) => b.v - a.v), in: ins, out, net: money(ins - out), oil: bill.oil };
}
