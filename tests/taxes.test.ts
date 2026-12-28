import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { moneyOutput, startEconomicPhase } from '../src/shared/engine/economy';
import { finOf, inflationDrivers } from '../src/shared/engine/finance';
import { PLANS, STANDARD, TAX, TAX_IDS, taxDragTo, taxMood, taxShares, taxTake, taxUnrest, taxesOf } from '../src/shared/engine/taxes';
import { taxPlanFor } from '../src/shared/bot/government';
import type { GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

const me = (s: GameState) => s.players.find((p) => p.id === 'p1')!;
const set = (s: GameState, rates: Record<string, unknown>) => applyAction(s, 'p1', { t: 'setTaxes', rates } as never);

describe('taxes', () => {
  it('collect at the usual rates what the cities make', () => {
    const p = me(setupTwoPlayer());
    p.stability = 70; finOf(p).prevGdp = 0;
    expect(taxTake(p)).toBeCloseTo(1, 6);
  });
  it('bring in less with every point, and nothing more past the peak', () => {
    const p = me(setupTwoPlayer());
    for (const id of TAX_IDS) {
      const at = (r: number) => taxTake(p, { ...STANDARD, [id]: r }), top = TAX[id].top;
      expect(at(top / 2) - at(0)).toBeGreaterThan(at(top) - at(top / 2));
      expect(at(TAX[id].max)).toBeCloseTo(at(Math.min(top, TAX[id].max)), 6);
    }
    expect(taxTake(p, PLANS.low)).toBeLessThan(1);
    expect(taxTake(p, PLANS.war)).toBeGreaterThan(taxTake(p, PLANS.high));
  });
  it('count from the next income, which is the taxes', () => {
    let s = setupTwoPlayer();
    const r = set(s, { income: 30 });
    if (!r.ok) throw new Error(r.error);
    s = r.state;
    const p = me(s), was = p.res.dev;
    expect(taxesOf(p).income).toBe(30);
    const out = moneyOutput(s, p), want = out * taxTake(p);
    startEconomicPhase(s);
    const got = TAX_IDS.reduce((a, id) => a + finOf(p).taxed![id], 0);
    expect(got).toBeGreaterThan(out);
    expect(Math.abs(got - want)).toBeLessThan(want * 0.3);   // the base follows growth and calm
    expect(p.res.dev).toBeGreaterThan(was);
    expect(finOf(p).taxWas!.income).toBe(30);
  });
  it('on sales and food follow what families borrow; the others do not', () => {
    const p = me(setupTwoPlayer()), f = finOf(p), t = { ...STANDARD, food: 5 };
    f.creditGrowth = 0.01; const usual = taxShares(p, t);
    f.creditGrowth = 0.03; const more = taxShares(p, t);
    f.creditGrowth = -0.02; const less = taxShares(p, t);
    for (const id of TAX_IDS) {
      const shop = id === 'goods' || id === 'food';
      expect(more[id] / usual[id]).toBeCloseTo(shop ? 1.06 : 1, 6);
      expect(less[id] / usual[id]).toBeCloseTo(shop ? 0.91 : 1, 6);
    }
  });
  it('refuse rates that make no sense', () => {
    const s = setupTwoPlayer();
    for (const bad of [{ income: 51 }, { income: -1 }, { income: NaN }, { income: '20' }, { window: 5 }, { constructor: 5 }]) expect(set(s, bad).ok).toBe(false);
    const r = set(s, { fuel: 21, property: 1.3 });
    expect(r.ok && taxesOf(me(r.state))).toMatchObject({ fuel: 22, property: 1.25, income: 20 });
  });
  it('cost votes, growth, prices and calm', () => {
    const s = setupTwoPlayer(), p = me(s), f = finOf(p);
    expect(taxMood(p)).toBeCloseTo(0); expect(taxDragTo(STANDARD)).toBeCloseTo(0); expect(taxUnrest(p)).toBeCloseTo(0);
    f.tax = { ...PLANS.war };
    expect(taxMood(p)).toBeLessThan(-15);
    expect(inflationDrivers(s, p).taxes).toBeGreaterThan(2);
    const first = taxUnrest(p);
    f.taxWas = { ...f.tax };
    expect(first).toBeLessThan(taxUnrest(p));                  // the shock of the rise passes
    expect(taxUnrest(p)).toBeLessThan(0);                      // bread stays taxed
    expect(inflationDrivers(s, p).taxes).toBeCloseTo(0);
    expect(taxDragTo(PLANS.war)).toBeGreaterThan(0.04);
    expect(taxDragTo(PLANS.low)).toBeLessThan(0);
  });
  it('AI nations cut them when the public turns, and raise them in danger', () => {
    const s = setupTwoPlayer(), p = me(s);
    p.soc = { approval: 35, nextElection: 99 } as unknown as NonNullable<typeof p.soc>; p.stability = 70;
    expect(taxPlanFor(s, p, false)).toBe('low');
    p.soc!.approval = 70; p.res.dev = 1;
    expect(taxPlanFor(s, p, true)).toBe('war');
  });
});
