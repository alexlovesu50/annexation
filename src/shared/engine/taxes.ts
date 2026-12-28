// Taxes (design: the treasury lives on them). The cities make the nation's output; the state takes its share through
// six taxes, each with a rate of its own. At the standard rates the take is what the treasury has always collected.
// A higher rate brings in more, but less and less with every point (people find ways round it), and each tax has its
// own price: votes, growth, prices, energy use or household debts. New rates count from the next income.
import type { GameState, Player, TaxId } from '../types';
import { check, getPlayer, log, news } from './helpers';

export const TAX_IDS: TaxId[] = ['income', 'company', 'goods', 'food', 'fuel', 'property'];
/** std: the usual rate; top: past it a higher rate brings in nothing more; share: its part of the usual take
 *  (food has no usual take: its share is what 10% brings); vote: approval points a point of rate costs. */
export const TAX: Record<TaxId, { std: number; max: number; step: number; top: number; share: number; vote: number }> = {
  income: { std: 20, max: 50, step: 1, top: 42, share: 0.34, vote: 0.55 },
  company: { std: 20, max: 50, step: 1, top: 35, share: 0.22, vote: 0.1 },
  goods: { std: 10, max: 30, step: 1, top: 25, share: 0.22, vote: 0.8 },
  food: { std: 0, max: 15, step: 1, top: 18, share: 0.06, vote: 1.2 },
  fuel: { std: 20, max: 60, step: 2, top: 50, share: 0.08, vote: 0.15 },
  property: { std: 1, max: 4, step: 0.25, top: 3, share: 0.14, vote: 6 },
};
export type TaxRates = Record<TaxId, number>;
const rates = (f: (id: TaxId) => number) => Object.fromEntries(TAX_IDS.map((id) => [id, f(id)])) as TaxRates;
export const STANDARD: TaxRates = rates((id) => TAX[id].std);
export type TaxPlan = 'low' | 'standard' | 'high' | 'war';
export const PLANS: Record<TaxPlan, TaxRates> = {
  low: { income: 16, company: 14, goods: 8, food: 0, fuel: 16, property: 1 },
  standard: STANDARD,
  high: { income: 26, company: 24, goods: 13, food: 0, fuel: 30, property: 1.25 },
  war: { income: 32, company: 28, goods: 16, food: 3, fuel: 40, property: 1.75 },
};
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const r2 = (x: number) => Math.round(x * 100) / 100;

/** The rates in force from the next income, and those the last income was collected at. */
export const taxesOf = (p: Player): TaxRates => p.fin?.tax ?? STANDARD;
export const taxesWere = (p: Player): TaxRates => p.fin?.taxWas ?? STANDARD;

const curve = (id: TaxId, r: number) => { const x = Math.min(r, TAX[id].top); return x * (1 - x / (2 * TAX[id].top)); };
/** What families spend out of new loans moves the tills: 1 when their loans grow at the usual 1% a quarter. */
export const loanSpending = (p: Player) => 1 + clamp(3 * ((p.fin?.creditGrowth ?? 0.01) - 0.01), -0.15, 0.15);
/** What there is to tax, against a usual quarter: company profits follow growth, shopping follows a calm public and its loans. */
function base(p: Player, id: TaxId) {
  const f = p.fin;
  if (id === 'company') return f && f.prevGdp > 0 ? clamp(1 + 2 * ((f.gdp - f.prevGdp) / f.prevGdp), 0.75, 1.25) : 1;
  if (id === 'goods' || id === 'food') return clamp((p.stability ?? 70) / 70, 0.7, 1.1) * loanSpending(p);
  return 1;
}
/** Each tax's take as a part of the nation's money output. */
export function taxShares(p: Player, t = taxesOf(p)): TaxRates {
  return rates((id) => TAX[id].share * base(p, id) * (curve(id, t[id]) / curve(id, TAX[id].std || 10)));
}
export const taxTake = (p: Player, t = taxesOf(p)) => { const x = taxShares(p, t); return TAX_IDS.reduce((a, id) => a + x[id], 0); };

// ---------- what they cost ----------
/** Approval points: what people hold against the rates (cuts please them less than rises anger them). */
export function taxMood(p: Player, t = taxesOf(p)) {
  const x = TAX_IDS.reduce((a, id) => a + TAX[id].vote * (t[id] - TAX[id].std), 0);
  const k = p.soc?.party === 'right' ? 1.25 : p.soc?.party === 'left' ? 0.8 : 1;
  return r2(clamp(x > 0 ? -x * k : -x * 0.8, -30, 10));
}
/** Output lost (or won, when negative) once business has got used to the rates. */
export function taxDragTo(t: TaxRates) {
  const x = 0.0025 * (t.company - 20) + 0.0015 * (t.income - 20) + 0.001 * (t.goods - 10) + 0.0005 * (t.fuel - 20);
  return clamp(x < 0 ? x * 2 : x, -0.12, 0.15);   // a light hand is worth more to business than a heavy one costs
}
export const dragOf = (p: Player) => p.fin?.taxDrag ?? 0;
/** Prices rise with a new tax on the till, once (points a year, the turn it comes in). */
export const taxPrices = (p: Player) => { const t = taxesOf(p), w = taxesWere(p); return 0.4 * (t.goods - w.goods) + 0.5 * (t.food - w.food) + 0.06 * (t.fuel - w.fuel); };
/** Energy use against the usual: dear fuel is saved. */
export const fuelThrift = (p: Player) => 1 - 0.004 * (taxesOf(p).fuel - TAX.fuel.std);
/** Household loans in arrears (percent) from a heavy property tax. */
export const propertyStrain = (p: Player) => Math.max(0, taxesOf(p).property - TAX.property.std) * 1.2;
/** How newcomers see the income tax. */
export const taxPull = (p: Player) => 1 - 0.006 * (taxesOf(p).income - TAX.income.std);
/** Stability a turn: bread taxed is never forgiven; a sudden rise brings people out once. */
export function taxUnrest(p: Player) {
  const t = taxesOf(p), w = taxesWere(p);
  const rise = TAX_IDS.reduce((a, id) => a + TAX[id].vote * Math.max(0, t[id] - w[id]), 0);
  return r2(-0.15 * t.food - Math.min(6, 0.35 * rise));
}

/** Once a turn, after the rates have been collected and felt: business adjusts, the papers write, the rates are old news. */
export function taxTurn(s: GameState, p: Player) {
  const f = p.fin!;
  const t = taxesOf(p), w = taxesWere(p);
  const d = r2(TAX_IDS.reduce((a, id) => a + TAX[id].vote * (t[id] - w[id]), 0));
  if (Math.abs(d) >= 2) {
    news(s, { kind: 'taxes', a: p.id, n: d, tone: d > 0 ? -1 : 1, tag: d > 0 ? 'up' : 'down' });
    log(s, d > 0 ? `🧾 ${p.name} raised taxes.` : `🧾 ${p.name} cut taxes.`);
  }
  f.taxDrag = Math.round((dragOf(p) + (taxDragTo(t) - dragOf(p)) * 0.25) * 10000) / 10000;
  f.taxWas = f.tax ? { ...f.tax } : undefined;
}

export function setTaxes(s: GameState, pid: string, want: Partial<TaxRates>) {
  check(s.phase.startsWith('econ_'), 'Taxes are set in the economic phase');
  check(!!want && typeof want === 'object', 'Unknown tax');
  const p = getPlayer(s, pid), f = p.fin;
  check(!!f, 'Unknown tax');
  const next = { ...taxesOf(p) };
  for (const [id, r] of Object.entries(want)) {
    check((TAX_IDS as string[]).includes(id), 'Unknown tax');
    const x = TAX[id as TaxId];
    check(typeof r === 'number' && Number.isFinite(r) && r >= 0 && r <= x.max, 'That tax rate is not allowed');
    next[id as TaxId] = Math.round((r as number) / x.step) * x.step;
  }
  f!.tax = next;
}
