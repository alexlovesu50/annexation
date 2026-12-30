// Spies: preparation, the three ways, the signs a target sees, its guards, and the operations worth proposing.
import { describe, expect, it } from 'vitest';
import { applyAction, redactFor } from '../src/shared/engine';
import { GUARD_CUT, PREP, caughtChance, opBlock, opChance, opsPerTurn, spyTurn } from '../src/shared/engine/intel';
import { sabotageCut } from '../src/shared/engine/space';
import { finOf } from '../src/shared/engine/finance';
import { societyOf } from '../src/shared/engine/society';
import { spyIdeas } from '../src/shared/spyideas';
import type { Action, GameState, SpyStyle } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

const act = (s: GameState, pid: string, a: Action): GameState => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(`${a.t}: ${r.error}`); return r.state; };
const fails = (s: GameState, pid: string, a: Action) => { const r = applyAction(s, pid, a); return r.ok ? null : r.error; };
function base(): GameState {
  let s = setupTwoPlayer();
  for (let g = 0; g < 6 && s.phase !== 'econ_purchase'; g++) for (const p of ['p1', 'p2']) if (s.phase !== 'econ_purchase') { const r = applyAction(s, p, { t: 'setReady', ready: true }); if (r.ok) s = r.state; }
  for (const p of s.players) { p.res = { dev: 100, grain: 100, iron: 100, oil: 100, uranium: 0 }; p.research = ['electromagnetism', 'industrialization']; finOf(p).gdp = 100; finOf(p).prevGdp = 100; societyOf(p).press = 80; }
  s.players[0].intel = { nets: { p2: 2 }, cyber: 0 };
  return s;
}
/** The first game among many dice in which the operation goes as asked. */
const until = (s: GameState, a: Action, want: (x: GameState) => boolean) => {
  for (let k = 1; k < 200; k++) { const x = act({ ...structuredClone(s), rngState: k * 7919 }, 'p1', a); if (want(x)) return x; }
  throw new Error('never');
};
const last = (s: GameState) => s.players[0].intel!.ops!.at(-1)!;

describe('preparing an operation', () => {
  it('costs its price at once, waits a turn, and works more often', () => {
    let s = act(base(), 'p1', { t: 'prepareOp', nation: 'p2', op: 'hinder' });
    const [a, b] = s.players, x = a.intel!.plans![0];
    expect(a.res.dev).toBeLessThan(100);
    expect(a.intel!.opsCount ?? 0).toBe(0);
    expect(fails(s, 'p1', { t: 'runOp', id: x.id })).toMatch(/next turn/);
    expect(fails(s, 'p1', { t: 'prepareOp', nation: 'p2', op: 'hinder' })).toMatch(/Already/);
    const now = opChance(a, b, 'hinder');
    expect(opChance(a, b, 'hinder', 1)).toBeCloseTo(now + PREP[1]);
    expect(opChance(a, b, 'hinder', 2)).toBeCloseTo(now + PREP[2]);
    expect(opChance(a, b, 'hinder', 9)).toBeLessThanOrEqual(0.9);
    s = structuredClone(s); s.turn++;
    const paid = s.players[0].res.dev;
    s = act(s, 'p1', { t: 'runOp', id: x.id });
    expect(s.players[0].intel!.plans).toHaveLength(0);
    expect(s.players[0].res.dev).toBe(paid);
    expect(last(s).op).toBe('hinder');
  });
  it('a third operation comes with Computing; agents need no preparation', () => {
    const s = base(), p = s.players[0];
    expect(opsPerTurn(p)).toBe(2);
    p.research!.push('computing');
    expect(opsPerTurn(p)).toBe(3);
    expect(opBlock(s, p, s.players[1], 'network', 'prepare')).toMatch(/no preparation/);
  });
  it('the target may see signs, or uncover it; nobody else learns what is planned or guarded', () => {
    let signs = 0, foiled = 0;
    const start = act(base(), 'p1', { t: 'prepareOp', nation: 'p2', op: 'hinder' });
    start.players[1].intel = { nets: {}, cyber: 2, guard: { place: 'labs', turn: 1 } };
    for (let k = 1; k <= 200; k++) {
      const s = structuredClone(start); s.rngState = k * 7919; s.turn++;
      spyTurn(s);
      const [a, b] = s.players;
      if (b.intel!.hints?.length) { signs++; expect(b.intel!.hints[0].place).toBe('labs'); expect(s.chat.at(-1)!.to).toEqual(['p2']); expect(s.chat.at(-1)!.text).not.toContain(a.name); }
      if (!a.intel!.plans!.length) { foiled++; expect(a.intel!.nets.p2).toBe(1); expect(b.intel!.ops!.at(-1)).toMatchObject({ by: 'p1', foiled: true }); }
    }
    expect(signs).toBeGreaterThan(40);
    expect(foiled).toBeGreaterThan(15);
    const seen = redactFor(start, 'p2').players[0].intel!, spied = redactFor(start, 'p1').players[1].intel!;
    expect(seen.plans).toBeUndefined();
    expect(spied.guard).toBeUndefined();
    expect(spied.hints).toBeUndefined();
  });
});

describe('guards and ways', () => {
  it('guards make operations at their place rarer to work and easier to trace, elsewhere not', () => {
    let s = base();
    const [a, b] = s.players, free = opChance(a, b, 'hinder'), other = opChance(a, b, 'sabotage'), traced = caughtChance(b, 'hinder', true);
    s = act(s, 'p2', { t: 'guard', place: 'labs' });
    const [c, d] = s.players;
    expect(opChance(c, d, 'hinder')).toBeCloseTo(free - GUARD_CUT);
    expect(opChance(c, d, 'sabotage')).toBeCloseTo(other);
    expect(caughtChance(d, 'hinder', true)).toBeGreaterThan(traced);
  });
  it('quiet does less and is traced less; bold does more and is traced more', () => {
    const s = base(), b = s.players[1];
    const cuts = (['quiet', 'normal', 'bold'] as SpyStyle[]).map((style) => { const x = until(s, { t: 'spyOp', nation: 'p2', op: 'hinder', style }, (y) => last(y).ok); return sabotageCut(x, x.players[1]); });
    expect(cuts).toEqual([0.15, 0.25, 0.35]);
    const by = (['quiet', 'normal', 'bold'] as SpyStyle[]).map((x) => caughtChance(b, 'hinder', false, x));
    expect(by[0]).toBeLessThan(by[1]);
    expect(by[1]).toBeLessThan(by[2]);
  });
  it('agents are lost only when they are caught', () => {
    const s = base(), x = until(s, { t: 'spyOp', nation: 'p2', op: 'sabotage' }, (y) => !last(y).ok && !last(y).caught), y = until(s, { t: 'spyOp', nation: 'p2', op: 'sabotage' }, (z) => last(z).caught);
    expect(x.players[0].intel!.nets.p2).toBe(2);
    expect(y.players[0].intel!.nets.p2).toBe(1);
  });
});

describe('operations worth doing', () => {
  it('there is always one to propose, agents first', () => {
    const s = base(), p = s.players[0];
    p.intel = undefined; s.players[1].research = ['electromagnetism', 'industrialization'];
    const list = spyIdeas(s, p);
    expect(list.length).toBeGreaterThan(0);
    expect(list[0].op).toBe('network');
  });
  it('technology to take, then the rival about to win; never what is being prepared already', () => {
    const s = base(), p = s.players[0];
    s.players[1].research!.push('banking', 'computing');
    expect(spyIdeas(s, p)[0]).toMatchObject({ op: 'steal_tech', why: 'tech' });
    s.victoryTrack = { ...(s.victoryTrack ?? { econ: {} }), hold: { 'p2:science': 2 } } as GameState['victoryTrack'];
    expect(spyIdeas(s, p)[0]).toMatchObject({ op: 'hinder', why: 'science' });
    expect(spyIdeas(act(s, 'p1', { t: 'prepareOp', nation: 'p2', op: 'hinder' }), act(s, 'p1', { t: 'prepareOp', nation: 'p2', op: 'hinder' }).players[0]).some((x) => x.op === 'hinder')).toBe(false);
  });
});
