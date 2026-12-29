import { describe, expect, it } from 'vitest';
import { finOf, yieldParts } from '../src/shared/engine/finance';
import { moneyPull, reserveTurn, trustOf, RESERVE_LOST } from '../src/shared/engine/reserve';
import { rememberAttack } from '../src/shared/engine/paths';
import { hegemony } from '../src/shared/engine/victory';
import type { GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

/** Four equal nations that trade alike. */
function world(): GameState {
  const s = setupTwoPlayer();
  for (const id of ['p3', 'p4']) s.players.push({ ...structuredClone(s.players[1]), id, name: id });
  for (const p of s.players) Object.assign(finOf(p), { gdp: 100, gold: 0, bonds: [], inflation: 2, trade: { x: 10, m: 10 } }), p.stability = 70;
  s.battles = []; s.turn = 1; delete s.reserve;
  return s;
}
const share = (s: GameState, id = 'p1') => s.reserve!.share[id];
const run = (s: GameState, n: number) => { for (let i = 0; i < n; i++) { s.turn++; reserveTurn(s); } };

describe('the reserve currency emerges by itself', () => {
  it('equal nations share it equally, and nobody holds it', () => {
    const s = world(); reserveTurn(s); run(s, 20);
    expect(Object.values(s.reserve!.share)).toEqual([25, 25, 25, 25]);
    expect(s.reserve!.holder).toBeUndefined();
  });
  it('gold opens the door, slowly; a little gold is not a mountain', () => {
    const s = world(); reserveTurn(s);
    finOf(s.players[0]).gold = 0.5; expect(moneyPull(s)[0].part.gold).toBeLessThan(0.35);
    finOf(s.players[0]).gold = 60;
    run(s, 1); expect(share(s)).toBeGreaterThan(25); expect(share(s)).toBeLessThan(32);
    run(s, 40); expect(s.reserve!.holder).toBe('p1');
    expect(s.news!.some((n) => n.kind === 'reserve' && n.a === 'p1')).toBe(true);
    // once the world has a common money, gold matters less
    const settled = moneyPull(s)[0].goal; delete s.reserve!.since; delete s.reserve!.holder;
    expect(settled).toBeLessThan(moneyPull(s)[0].goal * 1.35);
  });
  it('money that trade does not run on never takes the crown', () => {
    const s = world(); s.reserve = { share: { p1: 60, p2: 15, p3: 15, p4: 10 } };
    Object.assign(finOf(s.players[0]), { gold: 200, gdp: 300, trade: { x: 5, m: 5 } });
    run(s, 1); expect(share(s)).toBeGreaterThan(50); expect(s.reserve!.holder).toBeUndefined();
    finOf(s.players[0]).trade = { ...finOf(s.players[0]).trade!, x: 20, m: 20 };
    run(s, 1); expect(s.reserve!.holder).toBe('p1');
    // once crowned, a poor year of trade does not take it at once
    finOf(s.players[0]).trade!.x = 4; run(s, 1); expect(s.reserve!.holder).toBe('p1');
  });
  it('gold without trade, bonds or an economy cannot do it once another money is settled', () => {
    const s = world(); s.reserve = { share: { p1: 10, p2: 60, p3: 15, p4: 15 }, holder: 'p2', since: 1 };
    Object.assign(finOf(s.players[0]), { gold: 80, gdp: 40, trade: { x: 3, m: 3 } });
    Object.assign(finOf(s.players[1]), { gdp: 180, trade: { x: 30, m: 30 } });
    run(s, 40); expect(s.reserve!.holder).toBe('p2');
  });
  it('the holder borrows cheaper; habit holds it, a collapse of trust takes it', () => {
    const s = world(), p = s.players[1], plain = yieldParts(s, p).fair;
    s.reserve = { share: { p1: 15, p2: 55, p3: 15, p4: 15 }, holder: 'p2', since: 1 };
    Object.assign(finOf(p), { gdp: 170, trade: { x: 25, m: 25 } });
    expect(yieldParts(s, p).fair).toBeLessThan(plain); expect(hegemony(s, p).reserve).toBe(true);
    run(s, 12); expect(s.reserve!.holder).toBe('p2');
    finOf(p).defaultedUntil = 999; finOf(p).inflation = 20; p.stability = 30;
    expect(trustOf(s, p).value).toBeLessThan(0.3);
    run(s, 6); expect(share(s, 'p2')).toBeLessThan(RESERVE_LOST); expect(s.reserve!.holder).not.toBe('p2');
    expect(s.news!.some((n) => n.kind === 'reserve')).toBe(true);
  });
  it('an accord speeds it up by its members, and breaking it costs trust', () => {
    const grow = (members?: string[]) => { const s = world(); reserveTurn(s); finOf(s.players[0]).gold = 20; if (members) s.assembly = { proposals: [], history: [], active: [{ id: 'r', kind: 'reserve_currency', by: 'p1', target: 'p1', from: 1, until: 99, members }] }; run(s, 5); return s; };
    const none = grow(), one = grow(['p2']), all = grow(['p2', 'p3', 'p4']);
    expect(share(one)).toBeGreaterThan(share(none)); expect(share(all)).toBeGreaterThan(share(one));
    const was = share(all); rememberAttack(all, 'p1', 'p2');
    expect(share(all)).toBeCloseTo(was * 0.8, 5); expect(all.assembly!.active).toHaveLength(0);
  });
  it('games from before keep an issuer the Assembly had named; the dead leave the table', () => {
    const s = world(); s.turn = 20;
    s.assembly = { proposals: [], history: [], active: [{ id: 'r', kind: 'reserve_currency', by: 'p3', target: 'p3', from: 18, until: 30 }] };
    reserveTurn(s); expect(s.reserve!.holder).toBe('p3');
    s.players[2].alive = false; run(s, 1);
    expect(s.reserve!.share.p3).toBeUndefined(); expect(s.reserve!.holder).not.toBe('p3');
    expect(Object.values(s.reserve!.share).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 0);
  });
});
