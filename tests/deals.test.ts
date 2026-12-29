import { describe, expect, it } from 'vitest';
import { applyAction, redactFor } from '../src/shared/engine';
import { finOf } from '../src/shared/engine/finance';
import { dealsOf, exportsTo, tradeTurn, tradeVolume } from '../src/shared/engine/trade';
import { moneyPull } from '../src/shared/engine/reserve';
import type { GameState, TradeBundle } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

function purchase(): GameState {
  let s = setupTwoPlayer();
  for (let g = 0; g < 6 && s.phase !== 'econ_purchase'; g++) for (const p of ['p1', 'p2']) if (s.phase !== 'econ_purchase') { const r = applyAction(s, p, { t: 'setReady', ready: true }); if (r.ok) s = r.state; }
  for (const p of s.players) { p.res = { dev: 200, grain: 200, iron: 200, oil: 200, uranium: 0 }; finOf(p).gdp = 100; finOf(p).prevGdp = 100; }
  return s;
}
const b = (res: TradeBundle['res']): TradeBundle => ({ res, units: [], cities: [] });
function deal(s: GameState, give: TradeBundle, take: TradeBundle): GameState {
  let r = applyAction(s, 'p1', { t: 'proposeTrade', to: 'p2', give, take }); if (!r.ok) throw new Error(r.error);
  r = applyAction(r.state, 'p2', { t: 'respondTrade', tradeId: r.state.trades[0].id, accept: true }); if (!r.ok) throw new Error(r.error);
  return r.state;
}

describe('trade volume', () => {
  it('a lane shut by pirates adds nothing until it opens again', () => {
    const s = purchase(), [a, c] = s.players, plain = exportsTo(s, a, c);
    a.lanes = [{ id: 'l', to: c.id, path: [0], est: 1 }];
    expect(exportsTo(s, a, c)).toBeCloseTo(plain * 1.3); expect(exportsTo(s, c, a)).toBeGreaterThan(plain);
    a.lanes[0].suspendedUntil = s.turn;
    expect(exportsTo(s, a, c)).toBeCloseTo(plain);
    s.turn++; expect(exportsTo(s, a, c)).toBeCloseTo(plain * 1.3);
  });
  it('goods sold by direct offers count for both sides, for a year', () => {
    const s = deal(purchase(), b({ iron: 20 }), b({ dev: 20 }));
    expect(dealsOf(s, s.players[0])).toBeCloseTo(5); expect(dealsOf(s, s.players[1])).toBeCloseTo(5);
    const money = structuredClone(s); money.dealLog = []; money.turn++; s.turn++;
    tradeTurn(s); tradeTurn(money);
    expect(finOf(s.players[0]).trade!.deals).toBeCloseTo(5);
    expect(tradeVolume(s.players[0])).toBeCloseTo(tradeVolume(money.players[0]) + 5);
    expect(s.players[0].res.dev).toBeCloseTo(money.players[0].res.dev);   // the goods were paid for already: no second income
    s.turn += 4; tradeTurn(s);
    expect(finOf(s.players[0]).trade!.deals).toBeUndefined(); expect(s.dealLog).toHaveLength(0);
  });
  it('gifts, and goods sent there and back, are not trade; deals cannot outgrow everyday trade', () => {
    let s = deal(purchase(), b({ grain: 40 }), b({}));
    expect(dealsOf(s, s.players[0])).toBe(0);
    s = deal(s, b({ iron: 30 }), b({ dev: 30 })); s = deal(s, b({ dev: 30 }), b({ iron: 30 }));
    expect(dealsOf(s, s.players[0])).toBe(0);
    s = deal(s, b({ iron: 150, grain: 100 }), b({ oil: 180 })); tradeTurn(s);
    const t = finOf(s.players[0]).trade!;
    expect(dealsOf(s, s.players[0])).toBeGreaterThan(t.x + t.m); expect(t.deals).toBeCloseTo(t.x + t.m, 1);
  });
  it('it moves the pull of our money, and the goods stay between the two', () => {
    const s = purchase(); s.players.push({ ...structuredClone(s.players[1]), id: 'p3', name: 'p3' });
    tradeTurn(s); const before = moneyPull(s)[0].part.trade;
    const d = deal(s, b({ iron: 30 }), b({ dev: 30 })); tradeTurn(d);
    expect(moneyPull(d)[0].part.trade).toBeGreaterThan(before);
    expect(redactFor(d, 'p3').dealLog).toHaveLength(0); expect(redactFor(d, 'p1').dealLog).toHaveLength(1);
  });
});
