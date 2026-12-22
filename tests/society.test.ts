import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { applyAction } from '../src/shared/engine';
import { finOf, inflationDrivers } from '../src/shared/engine/finance';
import { exportsTo, tradeTurn } from '../src/shared/engine/trade';
import { energyTurn, energyOf, oilPlan, capacityOf } from '../src/shared/engine/energy';
import { societyOf, societyTurn, societyFactor } from '../src/shared/engine/society';
import { opChance, opBlock } from '../src/shared/engine/intel';
import { crisisTurn } from '../src/shared/engine/crises';
import { victoryProgress } from '../src/shared/engine/victory';
import { relationOf } from '../src/shared/engine/worldrules';
import { unitCost } from '../src/shared/tech';
import { UNITS } from '../src/shared/data';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';
(globalThis as any).window ??= globalThis; (globalThis as any).localStorage = { getItem: () => 'en', setItem: () => {} };

function act(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}
function toPurchase(): GameState {
  let s = setupTwoPlayer();
  for (let g = 0; g < 6 && s.phase !== 'econ_purchase'; g++) for (const p of ['p1', 'p2']) if (s.phase !== 'econ_purchase') { const r = applyAction(s, p, { t: 'setReady', ready: true }); if (r.ok) s = r.state; }
  for (const p of s.players) { p.res = { dev: 100, grain: 100, iron: 100, oil: 100, uranium: 0 }; p.research = ['banking', 'central_bank', 'computing', 'electromagnetism', 'industrialization', 'power_grid']; finOf(p).gdp = 100; finOf(p).prevGdp = 100; }
  return s;
}

describe('trade and tariffs', () => {
  it('a tariff cuts the other nation\'s exports and sours relations; a weak currency exports more', () => {
    let s = toPurchase();
    const [a, b] = s.players;
    const before = exportsTo(s, b, a), rel = relationOf(s, a.id, b.id);
    s = act(s, a.id, { t: 'setTariff', nation: b.id, rate: 30 });
    expect(exportsTo(s, s.players[1], s.players[0])).toBeLessThan(before * 0.65);
    expect(relationOf(s, a.id, b.id)).toBeLessThan(rel);
    const x0 = exportsTo(s, s.players[0], s.players[1]);
    finOf(s.players[0]).currency = 80;
    expect(exportsTo(s, s.players[0], s.players[1])).toBeGreaterThan(x0 * 1.2);
    tradeTurn(s);
    expect(finOf(s.players[0]).trade!.tariffRev).toBeGreaterThan(0);
    expect(inflationDrivers(s, s.players[0]).tariffs).toBeGreaterThan(0);
  });
});

describe('energy', () => {
  it('a nation out of oil buys it abroad, dearly, and that feeds inflation; no oil anywhere means a shortage', () => {
    const s = toPurchase();
    const [a, b] = s.players;
    a.res.oil = 0; b.res.oil = 200;
    energyOf(a).plants.thermal = 4; energyOf(b).plants.thermal = 4;   // enough plants: only fuel is in question
    energyTurn(s);
    const la = energyOf(a).last!, lb = energyOf(b).last!;
    expect(la.bought).toBeGreaterThan(0);
    expect(la.cost).toBeGreaterThan(0);
    expect(lb.sold).toBeGreaterThan(0);
    expect(la.short).toBe(0);
    expect(inflationDrivers(s, a).energy).toBeGreaterThan(0);
    // nobody has oil: factories stop
    a.res.oil = 0; b.res.oil = 0;
    energyTurn(s);
    expect(energyOf(a).last!.short).toBeGreaterThan(0.5);
    expect(s.oilPrice).toBeGreaterThan(4);
  });
  it('plants: the old grid alone cannot meet demand, thermal plants need no research; solar and nuclear do', () => {
    let s = toPurchase();
    const p = s.players[0];
    const before = oilPlan(s, p);
    expect(before.unserved).toBeGreaterThan(0);                   // the old grid is too small from the start
    s = act(s, p.id, { t: 'buildPlant', kind: 'thermal' });
    expect(oilPlan(s, s.players[0]).unserved).toBeLessThan(before.unserved);
    expect(capacityOf(s, s.players[0])).toBe(capacityOf(s, p) + 6);
    expect(applyAction(s, p.id, { t: 'buildPlant', kind: 'nuclear' }).ok).toBe(false);
    // no plants: demand beyond the grid goes unmet even with oil in store
    const q = s.players[1];
    q.res.oil = 500; energyOf(q).plants.thermal = 0;
    energyTurn(s);
    expect(energyOf(q).last!.short).toBeGreaterThan(0);
  });
  it('an oil shock halves what exporters offer: oil importers go short', () => {
    const s = toPurchase();
    const [a, b] = s.players;
    for (const x of [a, b]) energyOf(x).plants.thermal = 4;
    a.res.oil = 0; b.res.oil = 26;
    energyTurn(s);
    const calm = energyOf(a).last!.short;
    a.res.oil = 0; b.res.oil = 26;
    s.oilShockUntil = s.turn;
    energyTurn(s);
    expect(energyOf(a).last!.short).toBeGreaterThan(calm);
  });
});

describe('society', () => {
  it('war weariness, mobilisation and the vote', () => {
    let s = toPurchase();
    const p = s.players[0], q = societyOf(p);
    const f0 = societyFactor(p);
    s = act(s, p.id, { t: 'setMobilisation', on: true });
    const m = s.players[0];
    expect(societyFactor(m)).toBeLessThan(f0);
    expect(unitCost(m, 'tank').dev).toBe(UNITS.tank.cost.dev - 1);
    m.soc!.approval = 20; m.soc!.nextElection = s.turn; void q;
    const party = m.soc!.party;
    societyTurn(s);
    expect(m.soc!.elections?.length).toBe(1);
    expect(m.soc!.party).not.toBe(party);       // voted out
  });
  it('open borders draw migrants from a poorer nation', () => {
    const s = toPurchase();
    const [a, b] = s.players;
    societyOf(a).immigration = 'open'; finOf(a).gdp = 300; finOf(b).gdp = 60;
    const pop = societyOf(b).pop;
    societyTurn(s);
    expect(a.soc!.migrants).toBeGreaterThan(0);
    expect(b.soc!.pop).toBeLessThan(pop * 1.01);
  });
});

describe('intelligence and crises', () => {
  it('agents come first; cyber needs computing', () => {
    let s = toPurchase();
    const [a, b] = s.players;
    expect(opBlock(s, a, b, 'steal_tech')).toMatch(/agents/);
    s = act(s, a.id, { t: 'spyOp', nation: b.id, op: 'network' });
    expect(s.players[0].intel!.ops!.length).toBe(1);
    expect(opChance(s.players[0], s.players[1], 'cyber_grid')).toBeGreaterThan(0);
  });
  it('what an operation finds stays on file', () => {
    const base = toPurchase();
    const [a, b] = base.players;
    a.intel = { nets: { [b.id]: 3 }, cyber: 0 }; a.res.dev = 100;
    const theirs = Object.values(base.units).filter((u) => u.owner === b.id).length;
    let seen = false;
    for (let k = 1; k < 30 && !seen; k++) {
      const s = act({ ...structuredClone(base), rngState: k * 7919 }, a.id, { t: 'spyOp', nation: b.id, op: 'watch' });
      const o = s.players[0].intel!.ops!.at(-1)!;
      if (!o.ok) { expect(o.got).toBeUndefined(); continue; }
      seen = true;
      expect(Object.values(o.got!.units!).reduce((x, y) => x + (y ?? 0), 0)).toBe(theirs);
    }
    expect(seen).toBe(true);
  });
  it('a crisis waits for an answer and falls back to the default', () => {
    const s = toPurchase();
    s.turn = 5;
    for (let i = 0; i < 40 && !(s.world?.crises ?? []).length; i++) crisisTurn(s);
    const c = s.world!.crises![0];
    expect(c).toBeTruthy();
    const pid = c.nations[0];
    const r = applyAction(s, pid, { t: 'respondCrisis', id: c.id, choice: c.kind === 'oil_shock' ? 'release' : 'x' });
    if (c.kind === 'oil_shock') expect(r.ok).toBe(true);
    crisisTurn(s);   // next turn: everyone has an answer
    expect(Object.keys(c.choices).length).toBe(c.nations.length);
  });
  it('about two events a year reach each nation, good and bad', () => {
    const s = toPurchase();
    s.turn = 5;
    let hits = 0, good = 0;
    const turns = 400;
    for (let i = 0; i < turns; i++) {
      crisisTurn(s);
      for (const c of s.world?.crises ?? []) { hits += c.nations.length; if (['breakthrough', 'harvest', 'discovery', 'culture_wave', 'investment', 'tech_boom'].includes(c.kind)) good += c.nations.length; }
      for (const p of s.players) { p.res = { dev: 100, grain: 100, iron: 100, oil: 100, uranium: 0 }; p.stability = 60; }
    }
    const perYear = hits / s.players.filter((p) => !p.isIndependent).length / (turns / 4);
    expect(perYear).toBeGreaterThan(1.6);
    expect(perYear).toBeLessThan(2.6);
    expect(good / hits).toBeGreaterThan(0.3);
  });
});

describe('victory and the press', () => {
  it('progress toward the other victories is reported', () => {
    const s = toPurchase();
    const v = victoryProgress(s, s.players[0]);
    expect(v.map((x) => x.id)).toEqual(['military', 'econ', 'culture', 'diplo', 'science']);
  });
  it('papers slant the same battle differently', async () => {
    const { Newspaper } = await import('../src/client/Newspaper');
    const s = toPurchase();
    const [a, b] = s.players;
    societyOf(a).party = 'right'; societyOf(b).press = 10;
    s.news = [{ turn: s.turn, kind: 'battle', a: b.id, b: a.id, tile: 0, tone: 1, tag: 'attack' }];
    const left = renderToString(createElement(Newspaper, { s, me: a.id }));
    expect(left).toContain('Tribune');
    expect(left).toMatch(/Defeat at .*who answers/);           // a left paper blames the right government
    const state = renderToString(createElement(Newspaper, { s, me: b.id }));
    expect(state).toContain('State News');
    expect(state).toMatch(/Glorious victory/);
  }, 30000);
});
