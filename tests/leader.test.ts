import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { finOf } from '../src/shared/engine/finance';
import { charmOf, leaderDrivers, pledgeWorth, speechWorth } from '../src/shared/engine/leader';
import { rememberAttack } from '../src/shared/engine/paths';
import { societyOf, societyTurn } from '../src/shared/engine/society';
import { relationOf } from '../src/shared/engine/worldrules';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

const act = (s: GameState, a: Action, pid = 'p1') => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(r.error); return r.state; };
const fails = (s: GameState, a: Action) => { const r = applyAction(s, 'p1', a); return r.ok ? '' : r.error; };
function start() {
  const s = setupTwoPlayer();
  for (const p of s.players) { p.res.dev = 100; societyOf(p); finOf(p).gdp = finOf(p).prevGdp = 50; finOf(p).inflation = 2; p.stability = 60; }
  return s;
}
const me = (s: GameState) => s.players[0];
const next = (s: GameState) => { s.turn++; societyTurn(s); };

describe('the leader', () => {
  it('a well spoken speech on what worries people wins more, and only one is allowed a turn', () => {
    let s = start();
    me(s).hunger = 5;
    const right = speechWorth(s, me(s), 'economy', 'home', 0.5), wrong = speechWorth(s, me(s), 'strength', 'home', 0.5), live = speechWorth(s, me(s), 'economy', 'home', 1);
    expect(right.approval).toBeGreaterThan(wrong.approval * 1.8);
    expect(live.approval).toBeGreaterThan(right.approval);
    expect(live.charm).toBeGreaterThan(right.charm);
    const was = societyOf(me(s)).approval;
    s = act(s, { t: 'speech', theme: 'economy', stage: 'home', delivery: 1 });
    expect(societyOf(me(s)).approval).toBeCloseTo(was + live.approval, 1);
    expect(charmOf(me(s))).toBeGreaterThan(50);
    expect(fails(s, { t: 'speech', theme: 'unity', stage: 'home' })).toMatch(/One speech/);
    expect(fails(start(), { t: 'speech', theme: 'unity', stage: 'home', delivery: 4 })).toBeTruthy();
    s.turn++;
    expect(speechWorth(s, me(s), 'economy', 'home', 1).approval).toBeLessThan(live.approval);   // people tire of hearing it
  });
  it('charm moves opinion every turn and fades back to the middle', () => {
    const s = start(), q = societyOf(me(s));
    q.leader = { charm: 80 };
    expect(leaderDrivers(me(s)).charm).toBeCloseTo(6);
    next(s);
    expect(q.drivers!.charm).toBeGreaterThan(5);
    expect(q.leader.charm).toBeLessThan(80);
  });
  it('a call for peace is held against whoever attacks next, but not against striking back', () => {
    let s = act(start(), { t: 'speech', theme: 'peace', stage: 'home' });
    expect(relationOf(s, 'p1', 'p2')).toBeGreaterThan(0);
    const c = charmOf(me(s)), back = structuredClone(s);
    rememberAttack(s, 'p1', 'p2');
    expect(charmOf(me(s))).toBeLessThan(c - 9);
    s = back;
    rememberAttack(s, 'p2', 'p1'); rememberAttack(s, 'p1', 'p2');
    expect(charmOf(me(s))).toBe(c);
  });
  it('a state visit warms relations, costs money, and happens once a turn', () => {
    let s = start();
    const dev = me(s).res.dev, rel = relationOf(s, 'p1', 'p2');
    s = act(s, { t: 'stateVisit', nation: 'p2' });
    expect(relationOf(s, 'p1', 'p2')).toBe(rel + 6);
    expect(me(s).res.dev).toBeLessThan(dev);
    expect(fails(s, { t: 'stateVisit', nation: 'p2' })).toMatch(/One state visit/);
    s.turn++;
    expect(fails(s, { t: 'stateVisit', nation: 'p2' })).toMatch(/recently/);
  });
  it('a promise kept pays, a promise broken costs more than it won', () => {
    let s = start();
    expect(fails(s, { t: 'pledge', kind: 'food' })).toMatch(/Nobody/);
    me(s).hunger = 5;
    s = act(s, { t: 'pledge', kind: 'food' });
    s = act(s, { t: 'pledge', kind: 'growth' });
    expect(fails(s, { t: 'pledge', kind: 'homes' })).toMatch(/Two promises/);
    me(s).hunger = 0;
    next(s); expect(me(s).soc!.leader!.pledges).toHaveLength(2);
    next(s);
    expect(me(s).soc!.leader!.record).toEqual([{ kind: 'food', turn: s.turn, kept: true }]);
    const c = charmOf(me(s));
    next(s); next(s);
    expect(me(s).soc!.leader!.record!.at(-1)).toMatchObject({ kind: 'growth', kept: false });
    expect(charmOf(me(s))).toBeLessThan(c - 8);
    expect(-pledgeWorth(false).broken).toBeGreaterThan(pledgeWorth(false).now);
  });
  it('attacking breaks a promise of peace', () => {
    let s = start();
    societyOf(me(s)).weariness = 20;
    s = act(s, { t: 'pledge', kind: 'peace' });
    rememberAttack(s, 'p1', 'p2');
    expect(me(s).soc!.leader!.pledges).toEqual([]);
    expect(me(s).soc!.leader!.record![0].kept).toBe(false);
  });
});
