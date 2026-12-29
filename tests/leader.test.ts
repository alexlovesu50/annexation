import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { finOf } from '../src/shared/engine/finance';
import { charmOf, contentOf, leaderDrivers, pledgeWorth, speechScore, speechWorth, statementWorth } from '../src/shared/engine/leader';
import { erasePerson, hideBlocked } from '../src/shared/engine/people';
import { reportFrom } from '../src/server/reports';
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
    const v = me(s).soc!.leader!.speeches![0].score / 100;   // a perfect voice, but nothing promised: not a perfect speech
    expect(v).toBeGreaterThan(0.75); expect(v).toBeLessThan(0.95);
    expect(societyOf(me(s)).approval).toBeGreaterThan(was + right.approval);
    expect(societyOf(me(s)).approval).toBeLessThan(was + live.approval);
    expect(charmOf(me(s))).toBeGreaterThan(50);
    expect(fails(s, { t: 'speech', theme: 'unity', stage: 'home' })).toMatch(/One speech/);
    expect(fails(start(), { t: 'speech', theme: 'unity', stage: 'home', delivery: 4 })).toBeTruthy();
    s.turn++;
    expect(speechWorth(s, me(s), 'economy', 'home', 1).approval).toBeLessThan(live.approval);   // people tire of hearing it
  });
  it('what is said counts: the subject, a wanted promise, promises kept and nothing heard before', () => {
    const s = start(), p = me(s), of = (t: 'economy' | 'strength', k?: 'food' | 'homes') => contentOf(s, p, t, 'home', k);
    p.hunger = 5;
    expect(of('economy', 'food')).toBe(1);
    expect(of('economy', 'homes')).toBeLessThan(1);
    expect(of('economy')).toBeLessThan(of('economy', 'homes'));
    expect(of('strength', 'food')).toBeLessThan(0.75);
    expect(speechScore(s, p, 'economy', 'home', 0.9, 'food')).toBeLessThan(0.95);   // even then the voice must be perfect
    const l = societyOf(p).leader ??= { charm: 50 }, fresh = of('economy', 'food');
    l.record = [{ kind: 'power', turn: s.turn, kept: false }];
    expect(of('economy', 'food')).toBeLessThan(fresh);
    l.record = []; l.speeches = [{ turn: s.turn, theme: 'economy', stage: 'home', score: 50, approval: 1, charm: 0 }]; s.turn++;
    expect(of('economy', 'food')).toBeLessThan(fresh);
  });
  it('a promise made in the speech binds like any other', () => {
    const s = start(); me(s).hunger = 5;
    const after = act(s, { t: 'speech', theme: 'economy', stage: 'home', delivery: 0.6, pledge: 'food' });
    expect(me(after).soc!.leader!.pledges!.map((x) => x.kind)).toEqual(['food']);
    expect(fails(s, { t: 'speech', theme: 'economy', stage: 'home', delivery: 0.6, pledge: 'power' })).toBeTruthy();   // nobody is asking for that
    expect(fails(s, { t: 'speech', theme: 'economy', stage: 'home', delivery: 0.6, pledge: 'gold' as never })).toBeTruthy();
  });
  it('a written statement moves less than even a poor speech, and going back on it costs less', () => {
    const s = start(), p = me(s);
    for (const theme of ['economy', 'peace', 'unity', 'strength'] as const) for (const stage of ['home', 'world'] as const) {
      const w = statementWorth(s, p, theme, stage), poor = speechWorth(s, p, theme, stage, 0.3), fair = speechWorth(s, p, theme, stage, 0.5);
      expect(w.approval).toBeGreaterThan(0); expect(w.approval).toBeLessThan(poor.approval);
      expect(w.charm).toBeLessThan(fair.charm);
      expect(Math.abs(w.relations)).toBeLessThanOrEqual(Math.max(1, Math.abs(poor.relations)));
    }
    const a = act(s, { t: 'statement', theme: 'peace', stage: 'home', text: '  We  will not\n\n\n fight. ' });
    expect(a.news!.at(-1)).toMatchObject({ kind: 'statement', a: 'p1', text: 'We will not\nfight.' });
    expect(fails(a, { t: 'speech', theme: 'unity', stage: 'home' })).toMatch(/One speech or statement/);
    expect(relationOf(a, 'p1', 'p2')).toBe(1);
    const c = charmOf(me(a)); rememberAttack(a, 'p1', 'p2');
    expect(charmOf(me(a))).toBeCloseTo(c - 5, 0);
    // no text: the draft, told in each reader's language; nonsense is refused
    expect(act(s, { t: 'statement', theme: 'unity', stage: 'home' }).news!.at(-1)!.text).toBeUndefined();
    expect(fails(s, { t: 'statement', theme: 'unity', stage: 'home', text: ' \n ' })).toBeTruthy();
    expect(fails(s, { t: 'statement', theme: 'unity', stage: 'home', text: 5 as never })).toBeTruthy();
    expect(act(s, { t: 'statement', theme: 'unity', stage: 'home', text: 'x'.repeat(5000) }).news!.at(-1)!.text).toHaveLength(400);
  });
  it('a statement goes with its writer, is hidden from those who blocked them, and is in the report', () => {
    const s = act(start(), { t: 'statement', theme: 'unity', stage: 'home', text: 'Mine alone' });
    expect(JSON.stringify(hideBlocked(s, ['p1']).news)).not.toContain('Mine alone');
    expect(reportFrom(s, 'p2', { about: 'p1', reason: 'abuse' })!.recent).toEqual(['[statement] Mine alone']);
    erasePerson(s, 'p1');
    expect(JSON.stringify(s)).not.toContain('Mine alone');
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
