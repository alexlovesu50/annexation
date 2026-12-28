import { describe, expect, it } from 'vitest';
import { banksTight, financeTurn, finOf, inflationDrivers } from '../src/shared/engine/finance';
import type { GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

/** One quarter in which the economy moves by `g`. */
function quarter(s: GameState, g: number) {
  const p = s.players.find((x) => x.id === 'p1')!, f = finOf(p);
  f.prevGdp = 100; f.gdp = 100 * (1 + g); s.turn++;
  p.stability = 70;
  const was = f.household ?? 0;
  financeTurn(s);
  return { p, f, was };
}

describe('household loans in a downturn', () => {
  it('grow when the economy shrinks, more than in a flat quarter, and do not heat prices', () => {
    const a = setupTwoPlayer(), b = setupTwoPlayer();
    quarter(a, 0); quarter(b, 0);
    const flat = quarter(a, 0), bad = quarter(b, -0.06);
    expect(bad.f.household!).toBeGreaterThan(bad.was);
    expect(bad.f.creditGrowth!).toBeGreaterThan(flat.f.creditGrowth!);
    expect(bad.f.livingLoans!).toBeGreaterThan(0.01);
    expect(inflationDrivers(b, bad.p).credit).toBeLessThanOrEqual(inflationDrivers(a, flat.p).credit + 0.01);
    expect(bad.f.delinq!).toBeGreaterThan(flat.f.delinq!);
  });
  it('shrink once the slump drags on and banks hold back, and recover with growth', () => {
    const s = setupTwoPlayer();
    quarter(s, 0);
    const g: number[] = [];
    for (let i = 0; i < 6; i++) g.push(quarter(s, -0.04).f.creditGrowth!);
    expect(g[0]).toBeGreaterThan(0);
    expect(g[2]).toBeGreaterThan(0);
    expect(g[5]).toBeLessThan(0);
    const p = s.players.find((x) => x.id === 'p1')!;
    expect(banksTight(p)).toBe(true);
    const up = quarter(s, 0.04);
    expect(up.f.slump).toBe(0);
    expect(up.f.livingLoans).toBe(0);
    expect(up.f.creditGrowth!).toBeGreaterThan(0);
  });
});
