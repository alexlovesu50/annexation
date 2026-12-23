import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { finOf, culturePerTurn, inflationDrivers } from '../src/shared/engine/finance';
import { buyingRoom, canPay, pay, priceOf, rushOf, upkeepBill } from '../src/shared/engine/helpers';
import { checkNeutral, pathTurn, sphereOf } from '../src/shared/engine/paths';
import { standing, trackVictory, victoryProgress } from '../src/shared/engine/victory';
import { landmarkMap, landmarksOf } from '../src/shared/landmarks';
import { PATH_FROM, PATH_WALK } from '../src/shared/paths';
import { exportsTo } from '../src/shared/engine/trade';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

const until = (s: GameState, stop: (s: GameState) => boolean) => {
  for (let g = 0; g < 80 && !stop(s); g++) for (const p of ['p1', 'p2']) if (!stop(s)) {
    let r = applyAction(s, p, { t: 'setReady', ready: true });
    if (!r.ok) r = applyAction(s, p, { t: 'endMoveTurn' } as Action);
    if (r.ok) s = r.state;
  }
  return s;
};
const purchase = () => until(setupTwoPlayer(), (s) => s.phase === 'econ_purchase');
const must = (s: GameState, pid: string, a: Action) => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(r.error); return r.state; };
const third = (s: GameState) => { s.players.push({ ...structuredClone(s.players[1]), id: 'p3', name: 'Cy' }); return s; };

describe('money', () => {
  it('what is not spent stays in the treasury', () => {
    let s = purchase();
    s.players[0].res.dev = 500;
    const turn = s.turn;
    s = until(s, (x) => x.turn > turn && x.phase === 'econ_purchase');
    expect(s.turn).toBe(turn + 1);
    expect(s.players[0].res.dev).toBeGreaterThan(450);
  });
  it('buying beyond the output of the nation gets dearer, up to double, and pushes prices up', () => {
    const s = purchase(), p = s.players[0];
    finOf(p).gdp = 100; finOf(p).prevGdp = 100; finOf(p).spent = 0; p.res.dev = 1000;
    const room = buyingRoom(p);
    pay(p, { dev: room / priceOf(p) }, 'test');
    expect(rushOf(p)).toBe(1);
    expect(p.res.dev).toBeCloseTo(1000 - room, 0);
    const calm = inflationDrivers(s, p).rush;
    pay(p, { dev: (room / priceOf(p)) / 2 }, 'test');
    expect(rushOf(p)).toBe(1.5);
    const left = p.res.dev;
    pay(p, { dev: 10 }, 'test');
    expect(left - p.res.dev).toBeCloseTo(15 * priceOf(p), 0);
    expect(inflationDrivers(s, p).rush).toBeGreaterThan(calm);
    finOf(p).spent = room * 9;
    expect(rushOf(p)).toBe(2);
    p.res.dev = 15 * priceOf(p);
    expect(canPay(p, { dev: 10 })).toBe(false);
  });
  it('money can be traded, at the exchange rate', () => {
    let s = purchase();
    s.players[0].res.dev = 50; s.players[1].res.dev = 5; s.players[1].res.oil = 9;
    finOf(s.players[0]).currency = 120; finOf(s.players[1]).currency = 60;
    const oil = s.players[0].res.oil;
    s = must(s, 'p1', { t: 'proposeTrade', to: 'p2', give: { res: { dev: 10.5 }, units: [], cities: [] }, take: { res: { oil: 4 }, units: [], cities: [] } });
    s = must(s, 'p2', { t: 'respondTrade', tradeId: s.trades[0].id, accept: true });
    expect(s.players[0].res.dev).toBe(39.5);
    expect(s.players[1].res.dev).toBeCloseTo(26, 0);
    expect(s.players[0].res.oil).toBe(oil + 4);
    const bad = (dev: number) => applyAction(s, 'p1', { t: 'proposeTrade', to: 'p2', give: { res: { dev }, units: [], cities: [] }, take: { res: {}, units: [], cities: [] } }).ok;
    for (const x of [-5, 1.234, NaN, Infinity, 9999]) expect(bad(x)).toBe(false);
  });
});

describe('landmarks', () => {
  it('stand where they were built, a new design each time, and older saves get one too', () => {
    let s = purchase();
    const p = () => s.players[0];
    p().research = [...(p().research ?? []), 'architecture']; p().res.dev = 500; p().res.iron = 50;
    s = must(s, 'p1', { t: 'commissionWork', kind: 'architecture', design: 'pyramid' });
    expect(landmarksOf(p())[0]).toMatchObject({ design: 'pyramid', title: 'Great Pyramid' });
    const at = landmarksOf(p())[0].tile!;
    expect(s.tiles[at].cities.p1).toBeGreaterThan(0);
    expect(landmarkMap(s)[at]).toEqual([{ owner: 'p1', design: 'pyramid' }]);
    s.turn++;
    s = must(s, 'p1', { t: 'commissionWork', kind: 'architecture', design: 'pyramid' });   // already built: the next one is another
    expect(landmarksOf(p())[1].design).not.toBe('pyramid');
    p().works!.push({ id: 'old', kind: 'architecture', title: 'Landmark No. 1', turn: 1 });
    expect(landmarksOf(p())[2].design).toBeTruthy();
    expect(applyAction(s, 'p1', { t: 'commissionWork', kind: 'architecture', design: '__proto__' }).ok).toBe(false);
  });
});

describe('national paths', () => {
  it('are chosen once, from the fifth turn', () => {
    let s = purchase();
    s.turn = PATH_FROM - 1;
    expect(applyAction(s, 'p1', { t: 'choosePath', path: 'trade' }).ok).toBe(false);
    s.turn = PATH_FROM;
    expect(applyAction(s, 'p1', { t: 'choosePath', path: 'constructor' as never }).ok).toBe(false);
    s = must(s, 'p1', { t: 'choosePath', path: 'trade' });
    expect(s.players[0]).toMatchObject({ path: 'trade', pathTurn: PATH_FROM });
    expect(applyAction(s, 'p1', { t: 'choosePath', path: 'power' }).ok).toBe(false);
  });
  it('open their own roads and close the others', () => {
    const s = third(purchase()), p = s.players[0];
    const roads = () => victoryProgress(s, p).map((v) => v.id).sort();
    expect(roads()).toEqual(['culture', 'diplo', 'econ', 'military', 'science']);
    p.path = 'power'; p.pathTurn = s.turn; expect(roads()).toEqual(['military', 'sphere']);
    p.path = 'trade'; expect(roads()).toEqual(['diplo', 'econ', 'hub']);
    p.path = 'culture'; expect(roads()).toEqual(['culture', 'diplo', 'science']);
    p.path = 'self'; expect(roads()).toEqual(['endure', 'science']);
  });
  it('a culture nation can win without the strongest army, once it has walked its path', () => {
    const s = third(purchase()), p = s.players[0];
    p.path = 'culture'; p.pathTurn = s.turn; p.culture = 5000;
    s.players.forEach((q, i) => { finOf(q).gdp = [100, 200, 50][i]; if (i) q.culture = 10; });
    for (const u of Object.values(s.units)) if (u.owner === 'p1') delete s.units[u.id];
    expect(standing(s, p, 'culture')).toBe(false);
    s.turn += PATH_WALK;
    expect(standing(s, p, 'culture')).toBe(true);
    for (let i = 0; i < 5; i++) trackVictory(s);
    expect(victoryProgress(s, p).find((v) => v.id === 'culture')!.value).toBe(1);
  });
  it('a military power takes tribute from the weak, unless a strong ally covers them', () => {
    const s = third(purchase()), [a, b] = s.players;
    a.path = 'power';
    for (const u of Object.values(s.units)) if (u.owner === 'p2') u.owner = 'p1';
    for (const q of s.players) finOf(q).gdp = 100;
    b.res.dev = 50; a.res.dev = 0;
    expect(sphereOf(s, a).map((x) => x.id)).toContain('p2');
    pathTurn(s);
    expect(b.res.dev).toBeLessThan(50);
    expect(a.res.dev).toBeGreaterThan(0);
    for (const [i, u] of Object.values(s.units).filter((x) => x.owner === 'p1').entries()) if (i % 2) u.owner = 'p3';
    s.treaties = [{ id: 't', kind: 'alliance', parties: ['p2', 'p3'], status: 'in_force' } as never];
    expect(sphereOf(s, a).map((x) => x.id)).not.toContain('p2');
  });
  it('a trading neutral only strikes back', () => {
    const s = purchase(), p = s.players[0];
    p.path = 'trade';
    const tile = s.tiles.findIndex((t) => (t.cities.p2 ?? 0) > 0);
    expect(() => checkNeutral(s, 'p1', tile)).toThrow();
    p.attackedBy = { p2: s.turn };
    expect(() => checkNeutral(s, 'p1', tile)).not.toThrow();
  });
  it('change what the nation makes and pays', () => {
    const s = purchase(), [p, q] = s.players;
    p.culture = 0;
    p.works = [{ id: 'a', kind: 'film', title: '', turn: 1 }, { id: 'b', kind: 'film', title: '', turn: 1 }];
    const plain = culturePerTurn(s, p), bill = upkeepBill(s, 'p1').pay, sold = exportsTo(s, p, q), room = buyingRoom(p);
    p.path = 'culture'; expect(culturePerTurn(s, p)).toBeGreaterThan(plain); expect(upkeepBill(s, 'p1').pay).toBeGreaterThan(bill);
    p.path = 'power'; expect(culturePerTurn(s, p)).toBeLessThan(plain); expect(buyingRoom(p)).toBeGreaterThanOrEqual(room);
    p.path = 'trade'; expect(exportsTo(s, p, q)).toBeGreaterThanOrEqual(sold);
    p.path = 'self'; expect(exportsTo(s, p, q)).toBeLessThanOrEqual(sold);
  });
});
