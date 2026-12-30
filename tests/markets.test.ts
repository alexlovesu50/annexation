import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { addUnit } from '../src/shared/engine/helpers';
import { bondAuction, bondBids, financeTurn, finOf, yieldParts } from '../src/shared/engine/finance';
import { sectorTurn, techGap } from '../src/shared/engine/sectors';
import { controlMap, controlSummary } from '../src/shared/engine/control';
import { TILES } from '../src/shared/map';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

function act(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}
function toPurchase(): GameState {
  let s = setupTwoPlayer();
  for (let g = 0; g < 6 && s.phase !== 'econ_purchase'; g++) for (const p of ['p1', 'p2']) if (s.phase !== 'econ_purchase') { const r = applyAction(s, p, { t: 'setReady', ready: true }); if (r.ok) s = r.state; }
  for (const p of s.players) { p.res = { dev: 100, grain: 100, iron: 100, oil: 100, uranium: 0 }; p.research = ['banking', 'central_bank', 'stock_exchange']; finOf(p).gdp = 40; }
  return s;
}

describe('government bonds', () => {
  it('yields follow the policy rate', () => {
    const s = toPurchase();
    const p = s.players[0];
    finOf(p).policyRate = 2; const lo = yieldParts(s, p).fair;
    finOf(p).policyRate = 8; const hi = yieldParts(s, p).fair;
    expect(hi - lo).toBeGreaterThan(3.5);
  });

  it('other nations buy new bonds, and the less they buy the higher the yield', () => {
    let s = toPurchase();
    const [a, b] = s.players;
    b.isBot = true;
    const big = 60;
    const withBuyer = bondAuction(s, a, big);
    expect(withBuyer.fills.some((x) => x.by === b.id)).toBe(true);
    // nobody abroad will lend: the market takes the rest at a steep premium
    s.relations = { [[a.id, b.id].sort().join('|')]: -80 };
    const alone = bondAuction(s, a, big);
    expect(alone.fills.some((x) => x.by === b.id)).toBe(false);
    expect(alone.rate).toBeGreaterThan(withBuyer.rate);
    s.relations = {};
    const devB = b.res.dev;
    s = act(s, a.id, { t: 'issueBonds', amount: big });
    const bond = s.players[0].fin!.bonds.at(-1)!;
    expect(bond.held?.[b.id]).toBeGreaterThan(0);
    expect(s.players[1].res.dev).toBeLessThan(devB);
    // the holder is paid its coupon
    const before = s.players[1].res.dev;
    financeTurn(s);
    expect(s.players[1].res.dev).toBeGreaterThan(before);
  });

  it('borrowing in pieces within a turn costs the same as borrowing at once', () => {
    const run = (friendly: boolean, parts: number[]) => {
      let s = toPurchase();
      s.players[1].isBot = true;
      if (!friendly) s.relations = { [[s.players[0].id, s.players[1].id].sort().join('|')]: -80 };
      for (const amount of parts) s = act(s, s.players[0].id, { t: 'issueBonds', amount });
      return s;
    };
    for (const friendly of [true, false]) for (const parts of [[10, 10], [5, 5, 20], [2, 58], [20, 20, 20, 20]]) {
      const once = run(friendly, [parts.reduce((a, b) => a + b, 0)]).players[0].fin!.bonds, split = run(friendly, parts).players[0].fin!.bonds;
      expect(split.map((b) => b.amount)).toEqual(parts);
      for (const b of split) expect(b.rate).toBeCloseTo(once[0].rate, 1);
    }
    // a new turn is a new offering: the old bonds keep their rate, whatever is borrowed then
    let s = run(false, [5]);
    const first = s.players[0].fin!.bonds[0].rate;
    financeTurn(s); s.turn++;
    s = act(s, s.players[0].id, { t: 'issueBonds', amount: 60 });
    expect(s.players[0].fin!.bonds[0].rate).toBe(first);
    expect(s.players[0].fin!.bonds[1].rate).toBeGreaterThan(first);
  });

  it('a player buys through a standing order only at its minimum yield', () => {
    let s = toPurchase();
    const [a, b] = s.players;
    s = act(s, b.id, { t: 'setBondBid', budget: 20, minYield: 30 });
    expect(bondBids(s, s.players[0]).find((x) => x.by === b.id)?.ask).toBe(30);
    expect(bondAuction(s, s.players[0], 60).fills.find((x) => x.by === b.id)?.ask ?? 30).toBe(30);
    s = act(s, b.id, { t: 'setBondBid', budget: 20, minYield: 0 });
    const auc = bondAuction(s, s.players[0], 60);
    expect(auc.fills.find((x) => x.by === b.id)?.amount).toBeGreaterThan(0);
    void a;
  });
});

describe('sector stock markets', () => {
  it('a technology lead and government investment lift a sector', () => {
    const s = toPurchase();
    const [a, b] = s.players;
    const run = () => sectorTurn(s, a, { rate: 3, neutral: 3, inflation: 2, lost: 0 });
    run();
    const before = a.fin!.sectors!.tech!.idx;
    a.research = [...a.research!, 'electromagnetism', 'radio', 'computing']; a.tech = { radar: 3 };
    expect(techGap(s, a, 'tech')).toBeGreaterThan(0.3);
    for (let i = 0; i < 4; i++) run();
    expect(a.fin!.sectors!.tech!.idx).toBeGreaterThan(before * 1.05);
    // b falls behind in tech: its valuation is lower
    expect(techGap(s, b, 'tech')).toBeLessThan(0);
    // defense: buying forces is government investment in the sector
    const d0 = a.fin!.sectors!.defense!.idx;
    for (let i = 0; i < 6; i++) addUnit(s, 'fighter', a.id, a.capitalTile!);
    run();
    expect(a.fin!.sectors!.defense!.drivers!.invest).toBeGreaterThan(0);
    expect(a.fin!.sectors!.defense!.idx).toBeGreaterThan(d0);
  });

  it('buying a sector moves that sector and is held under its own key', () => {
    let s = toPurchase();
    sectorTurn(s, s.players[1], { rate: 3, neutral: 3, inflation: 2, lost: 0 });
    const b = s.players[1];
    const i0 = b.fin!.sectors!.energy!.idx, t0 = b.fin!.sectors!.tech!.idx;
    s = act(s, 'p1', { t: 'invest', nation: b.id, dev: 10, sector: 'energy' });
    expect(s.players[1].fin!.sectors!.energy!.idx).toBeGreaterThan(i0);
    expect(s.players[1].fin!.sectors!.tech!.idx).toBe(t0);
    expect(s.players[0].fin!.stocks[`${b.id}.energy`]).toBeGreaterThan(0);
    s = act(s, 'p1', { t: 'divest', nation: `${b.id}.energy`, shares: s.players[0].fin!.stocks[`${b.id}.energy`] });
    expect(s.players[0].fin!.stocks[`${b.id}.energy`]).toBeUndefined();
  });
});

describe('air and sea control', () => {
  it('fighters hold the skies around them; warships the seas; matched forces contest', () => {
    const s = toPurchase();
    for (const u of Object.values(s.units)) delete s.units[u.id];
    const sea = TILES.find((t) => t.kind === 'sea' && t.neighbors.some((n) => TILES[n].kind === 'sea'))!.id;
    addUnit(s, 'fighter', 'p1', sea); addUnit(s, 'fighter', 'p1', sea);
    expect(controlMap(s, 'air')[sea].owner).toBe('p1');
    expect(controlMap(s, 'air')[TILES[sea].neighbors[0]].owner).toBe('p1');
    addUnit(s, 'destroyer', 'p2', sea); addUnit(s, 'cruiser', 'p2', sea);
    expect(controlMap(s, 'sea')[sea].owner).toBe('p2');
    addUnit(s, 'battleship', 'p1', sea);
    expect(controlMap(s, 'sea')[sea].contested).toBe(true);
    const sum = controlSummary(s, 'sea');
    expect(sum.contested).toBeGreaterThan(0);
    expect(sum.hot).toContain(sea);
  });
});

describe('banks and household credit', () => {
  it('cheap money makes households borrow; dear money and a heavy burden bring arrears', async () => {
    const { bankRates } = await import('../src/shared/engine/finance');
    const s = toPurchase();
    const p = s.players[0];
    finOf(p).policyRate = 1;
    const cheap = bankRates(s, p);
    expect(cheap.lend).toBeGreaterThan(1);
    financeTurn(s);
    const g1 = finOf(p).creditGrowth!;
    finOf(p).policyRate = 12;
    financeTurn(s);
    const g2 = finOf(p).creditGrowth!;
    expect(g1).toBeGreaterThan(g2);
    expect(finOf(p).lendRate).toBeGreaterThan(cheap.lend);
    // a mountain of household debt: high arrears, wider spread, restless people
    finOf(p).household = 20 * finOf(p).gdp * 4;
    const st = p.stability ?? 70;
    financeTurn(s);
    expect(finOf(p).delinq).toBeGreaterThan(3);
    expect(bankRates(s, p).spread).toBeGreaterThan(cheap.spread);
    expect(p.stability!).toBeLessThan(st);
    expect(finOf(p).bankHist!.length).toBeGreaterThanOrEqual(3);
  });
});

describe('foreign reserves', () => {
  it('buying foreign bonds sends money abroad; reserves back the currency and lower yields', async () => {
    const { reservesOf } = await import('../src/shared/engine/finance');
    let s = toPurchase();
    const [a, b] = s.players;
    s = act(s, b.id, { t: 'setBondBid', budget: 40, minYield: 0 });
    const curA = finOf(s.players[0]).currency, curB = finOf(s.players[1]).currency;
    s = act(s, a.id, { t: 'issueBonds', amount: 60 });
    const A = s.players[0], B = s.players[1];
    expect(finOf(B).currency).toBeLessThan(curB);          // B's money left for A's bonds
    expect(finOf(A).currency).toBeGreaterThan(curA);
    const r = reservesOf(s, B);
    expect(r.bonds).toBeGreaterThan(0);
    // the same nation with and without those reserves: backed currency, cheaper debt
    B.fin!.bonds.push({ id: 'x', amount: 30, rate: 5, issued: s.turn, due: s.turn + 8 });
    const withRes = yieldParts(s, B).fair;
    const saved = structuredClone(A.fin!.bonds);
    for (const bd of A.fin!.bonds) delete bd.held;
    const without = yieldParts(s, B).fair;
    expect(withRes).toBeLessThan(without);
    A.fin!.bonds = saved;
    void a; void b;
  });
});
