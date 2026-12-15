import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { TILES, isSea } from '../src/shared/map';
import type { Action, GameState } from '../src/shared/types';
import { addUnit } from '../src/shared/engine/helpers';
import { debtOf, financeTurn, finOf, inflationDrivers, yieldQuote } from '../src/shared/engine/finance';
import { canPay, upkeepOf } from '../src/shared/engine/helpers';
import { missileDefense } from '../src/shared/engine/airdefense';
import { setupTwoPlayer } from './helpers';

const must = (s: GameState, pid: string, a: Action) => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(`${a.t}: ${r.error}`); return r.state; };
const me = (s: GameState) => s.players.find((p) => p.id === 'p1')!;

describe('science tree', () => {
  it('needs prerequisites; a project takes turns and succeeds more often the longer it runs', async () => {
    const { researchTurn } = await import('../src/shared/engine/finance');
    const { researchChance } = await import('../src/shared/tech');
    let s = setupTwoPlayer();
    me(s).res.dev = 200; me(s).res.iron = 50; me(s).res.oil = 50;
    expect(applyAction(s, 'p1', { t: 'research', tech: 'radio' }).ok).toBe(false);     // needs electromagnetism
    s = must(s, 'p1', { t: 'research', tech: 'electromagnetism' });
    expect(me(s).research ?? []).not.toContain('electromagnetism');                    // not yet: it is in the lab
    expect(me(s).projects).toHaveLength(1);
    expect(applyAction(s, 'p1', { t: 'research', tech: 'electromagnetism' }).ok).toBe(false);
    expect(researchChance(me(s), 'electromagnetism', 3)).toBeGreaterThan(researchChance(me(s), 'electromagnetism', 1));
    researchTurn(s);                                                                    // same turn: no roll yet
    expect(me(s).research ?? []).not.toContain('electromagnetism');
    for (let i = 0; i < 12 && !(me(s).research ?? []).includes('electromagnetism'); i++) { s.turn++; researchTurn(s); }
    expect(me(s).research).toContain('electromagnetism');
    expect(me(s).projects).toHaveLength(0);
  });
});

describe('treasury', () => {
  it('bonds pay coupons; big issues cost more; gold lowers yields', () => {
    let s = setupTwoPlayer();
    const p = me(s);
    p.research = ['banking']; p.res.dev = 50; finOf(p).gdp = 30;
    const small = yieldQuote(s, p, 5), big = yieldQuote(s, p, 60);
    expect(big).toBeGreaterThan(small + 3);
    s = must(s, 'p1', { t: 'issueBonds', amount: 20 });
    expect(me(s).res.dev).toBe(70);
    expect(debtOf(me(s))).toBe(20);
    const before = yieldQuote(s, me(s));
    me(s).fin!.gold = 10;
    expect(yieldQuote(s, me(s))).toBeLessThan(before);
    // next turn: coupon is paid out of income
    me(s).res.dev = 10;
    financeTurn(s);
    expect(me(s).res.dev).toBeLessThan(10);
    expect(me(s).fin!.lastCoupon).toBeGreaterThan(0);
  });

  it('a nation that cannot pay interest defaults', () => {
    const s = setupTwoPlayer();
    const p = me(s);
    p.research = ['banking'];
    finOf(p).bonds.push({ id: 'b1', amount: 100, rate: 20, issued: 0, due: 99 });
    p.res.dev = 0;
    financeTurn(s);
    expect(debtOf(p)).toBe(50);
    expect(p.fin!.defaultedUntil).toBeGreaterThan(s.turn);
    expect(p.stability).toBeLessThan(60);
  });
});

describe('Aegis', () => {
  it('SM-3 ships near the path can shoot down a nuclear missile', () => {
    const s = setupTwoPlayer();
    const sea = TILES.findIndex((t, i) => isSea(i) && t.neighbors.some((n) => TILES[n].kind === 'land'));
    const target = TILES[sea].neighbors.find((n) => TILES[n].kind === 'land')!;
    s.players.find((p) => p.id === 'p2')!.research = ['aegis', 'sm2', 'sm3'];
    addUnit(s, 'destroyer', 'p2', sea); addUnit(s, 'cruiser', 'p2', sea);
    let hits = 0;
    for (let i = 0; i < 40; i++) { s.rngState = (s.rngState ?? 1) + i * 7919; if (missileDefense(s, 'p1', target, target)) hits++; }
    expect(hits).toBeGreaterThan(10);   // two 40% shots: about 64%
    expect(hits).toBeLessThan(40);
  });
});

describe('inflation and the central bank', () => {
  it('prices rise with inflation; high inflation unsettles people', () => {
    const s = setupTwoPlayer();
    const p = me(s);
    const f = finOf(p);
    const up0 = upkeepOf(s, 'p1');
    f.priceLevel = 1.5;
    expect(upkeepOf(s, 'p1')).toBeCloseTo(up0 * 1.5, 0);
    p.res.dev = 10;
    expect(canPay(p, { dev: 8 })).toBe(false);          // 8 in starting prices is 12 now
    // a steady 2% inflation for a year raises prices about 2%
    f.priceLevel = 1; f.inflation = 2; p.stability = 70;
    for (let i = 0; i < 4; i++) { p.res.dev = 100; financeTurn(s); }
    expect(f.priceLevel).toBeGreaterThan(1.015);
    expect(f.priceLevel).toBeLessThan(1.04);
    const calm = p.stability!;
    f.inflation = 9;
    financeTurn(s);
    expect(p.stability!).toBeLessThan(calm);
  });

  it('borrowing heavily and printing money heat prices; QE cuts debt; credit support lowers yields', () => {
    let s = setupTwoPlayer();
    const p = me(s);
    p.research = ['banking', 'central_bank']; p.res.dev = 50; finOf(p).gdp = 30;
    const calm = inflationDrivers(s, p);
    s = must(s, 'p1', { t: 'issueBonds', amount: 30 });
    expect(inflationDrivers(s, me(s)).borrowing).toBeGreaterThan(calm.borrowing + 5);
    const y0 = yieldQuote(s, me(s));
    s = must(s, 'p1', { t: 'creditSupport', dev: 10 });
    expect(yieldQuote(s, me(s))).toBeLessThan(y0);
    s = must(s, 'p1', { t: 'quantitativeEasing', amount: 10 });
    expect(debtOf(me(s))).toBe(20);
    expect(inflationDrivers(s, me(s)).money).toBeGreaterThan(1);
    expect(applyAction(s, 'p1', { t: 'quantitativeEasing', amount: 10 }).ok).toBe(false);   // half a turn's output at most
  });

  it('big share purchases lift the market; decimals are kept', () => {
    let s = setupTwoPlayer();
    const p = me(s);
    p.research = ['banking', 'stock_exchange']; p.res.dev = 50.5;
    const before = s.markets?.p2 ?? 100;
    s = must(s, 'p1', { t: 'invest', nation: 'p2', dev: 12.5 });
    expect(s.markets!.p2).toBeGreaterThan(before);
    expect(me(s).res.dev).toBe(38);
  });
});
