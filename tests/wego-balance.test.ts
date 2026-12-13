// Realism v2 M7: balance and personality guarantees for WEGO battles (small samples; scripts/wego-balance.ts for the full report).
import { describe, expect, it } from 'vitest';
import { run } from '../scripts/wego-balance';

const MIX = { infantry: 4, tank: 1, mech: 1, artillery: 1 } as const;
const X15 = { infantry: 6, tank: 2, mech: 1, artillery: 2 } as const;
const X2 = { infantry: 8, tank: 2, mech: 2, artillery: 2 } as const;

describe('WEGO balance (realism v2 M7)', () => {
  it('attack success rises with the force ratio, and an even attack on a prepared defence usually fails', () => {
    const r1 = run(MIX, MIX, {}, undefined, 3), r15 = run(X15, MIX, {}, undefined, 3), r2 = run(X2, MIX, {}, undefined, 3);
    expect(r1.win).toBeLessThan(0.35);
    expect(r15.win).toBeGreaterThan(r1.win);
    expect(r2.win).toBeGreaterThan(0.45);
    expect(r2.win).toBeGreaterThanOrEqual(r15.win - 0.1);
    expect(r2.lossD).toBeGreaterThan(r1.lossD);
  }, 120_000);

  it('personalities fight differently: cautious ones withdraw and lose less, aggressive ones push faster', () => {
    const merchant = run(X15, MIX, { A: 'merchant' }, undefined, 3);
    const dictator = run(X15, MIX, { A: 'dictator' }, undefined, 3);
    expect(merchant.withdrew).toBeGreaterThan(dictator.withdrew);
    expect(dictator.rounds).toBeLessThan(merchant.rounds);
    expect(dictator.lossA).toBeGreaterThan(merchant.lossA);
  }, 120_000);

  it('armour beats light vehicles, and tanks are not a free win against infantry of equal cost', () => {
    const tvm = run({ tank: 3 }, { mech: 3 }, {}, undefined, 3);
    const tvi = run({ tank: 3 }, { infantry: 12 }, {}, undefined, 3);
    expect(tvm.win).toBeGreaterThan(0.6);
    expect(tvi.win).toBeLessThan(0.6);
  }, 120_000);
});
