import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { TILES, isSea } from '../src/shared/map';
import type { Action, GameState } from '../src/shared/types';
import { addUnit } from '../src/shared/engine/helpers';
import { debtOf, financeTurn, finOf, yieldQuote } from '../src/shared/engine/finance';
import { missileDefense } from '../src/shared/engine/airdefense';
import { setupTwoPlayer } from './helpers';

const must = (s: GameState, pid: string, a: Action) => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(`${a.t}: ${r.error}`); return r.state; };
const me = (s: GameState) => s.players.find((p) => p.id === 'p1')!;

describe('science tree', () => {
  it('needs prerequisites and limits research per turn', () => {
    let s = setupTwoPlayer();
    me(s).res.dev = 200; me(s).res.iron = 50; me(s).res.oil = 50;
    expect(applyAction(s, 'p1', { t: 'research', tech: 'radio' }).ok).toBe(false);     // needs electromagnetism
    s = must(s, 'p1', { t: 'research', tech: 'electromagnetism' });
    expect(applyAction(s, 'p1', { t: 'research', tech: 'radio' }).ok).toBe(false);     // one a turn
    me(s).researchedThisTurn = 0;
    s = must(s, 'p1', { t: 'research', tech: 'radio' });
    expect(me(s).research).toEqual(['electromagnetism', 'radio']);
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
