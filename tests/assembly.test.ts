import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import type { Action, GameState } from '../src/shared/types';
import { resolveAssembly, worldTurn, worldDevFactor } from '../src/shared/engine/assembly';
import { inForce, relationOf, votesOf } from '../src/shared/engine/worldrules';
import { culturePerTurn, finOf, yieldQuote } from '../src/shared/engine/finance';
import { setupTwoPlayer } from './helpers';

const must = (s: GameState, pid: string, a: Action) => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(`${a.t}: ${r.error}`); return r.state; };
const P = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
function session() { const s = setupTwoPlayer(); s.turn = 2; for (const p of s.players) p.res.dev = 100; return s; }

describe('World Assembly', () => {
  it('meets on even turns; resolutions pass on a weighted majority', () => {
    let s = setupTwoPlayer();
    s.turn = 3;
    expect(applyAction(s, 'p1', { t: 'propose', kind: 'free_trade' }).ok).toBe(false);
    s = session();
    s = must(s, 'p1', { t: 'propose', kind: 'free_trade' });
    expect(applyAction(s, 'p1', { t: 'propose', kind: 'cultural_exchange' }).ok).toBe(false);   // one each
    const id = s.assembly!.proposals[0].id;
    s = must(s, 'p2', { t: 'vote', proposalId: id, vote: 'no', speech: 'Free trade only serves the rich.' });
    let t = structuredClone(s); resolveAssembly(t);
    expect(inForce(t, 'free_trade')).toBe(false);                     // 1 against 1
    expect(t.assembly!.history.at(-1)?.passed).toBe(false);
    P(s, 'p1').culture = 400;                                          // influence buys votes
    expect(votesOf(P(s, 'p1'))).toBeGreaterThan(1.5);
    t = structuredClone(s); resolveAssembly(t);
    expect(inForce(t, 'free_trade')).toBe(true);
    if (t.world?.epidemic) t.world.epidemic = undefined;              // a random epidemic is not what this checks
    expect(worldDevFactor(t, P(t, 'p1'))).toBeCloseTo(1.04);
    expect(relationOf(t, 'p1', 'p2')).toBeLessThan(0);                // they opposed us
    expect(s.assembly!.proposals[0].speeches[0].text).toMatch(/rich/);
  });

  it('sanctions cut income, block trade and raise yields', () => {
    let s = session();
    s = must(s, 'p1', { t: 'propose', kind: 'sanctions', target: 'p2' });
    P(s, 'p1').culture = 400;
    resolveAssembly(s);
    expect(inForce(s, 'sanctions', 'p2')).toBe(true);
    expect(worldDevFactor(s, P(s, 'p2'))).toBeCloseTo(0.8);
    const y = yieldQuote(s, P(s, 'p2'));
    s.assembly!.active = [];
    expect(yieldQuote(s, P(s, 'p2'))).toBeLessThan(y);
  });

  it('arms limitation and the non-proliferation treaty restrict building', () => {
    const s = session();
    s.assembly = { proposals: [], history: [], active: [
      { id: 'a', kind: 'arms_limitation', by: 'p1', from: 2, until: 9 }, { id: 'b', kind: 'nuclear_test_ban', by: 'p1', from: 2, until: 9 }] };
    const cap = P(s, 'p1').capitalTile!;
    let t = s;
    for (let i = 0; i < 3; i++) t = must(t, 'p1', { t: 'buy', item: 'infantry', tile: cap });
    expect(applyAction(t, 'p1', { t: 'buy', item: 'infantry', tile: cap }).ok).toBe(false);
    expect(applyAction(s, 'p1', { t: 'buyMissile', tile: cap, kind: 'MRBM', warhead: 'nuclear' }).ok).toBe(false);
  });
});

describe('diplomacy and the arts', () => {
  it('embassies, aid and denunciations move relations', () => {
    let s = session();
    s = must(s, 'p1', { t: 'openEmbassy', nation: 'p2' });
    expect(relationOf(s, 'p1', 'p2')).toBe(10);
    expect(applyAction(s, 'p1', { t: 'openEmbassy', nation: 'p2' }).ok).toBe(false);
    const before = P(s, 'p2').res.dev;
    s = must(s, 'p1', { t: 'sendAid', nation: 'p2', dev: 5 });
    expect(P(s, 'p2').res.dev).toBeCloseTo(before + 5);
    expect(relationOf(s, 'p1', 'p2')).toBe(20);
    s = must(s, 'p2', { t: 'denounce', nation: 'p1' });
    expect(relationOf(s, 'p1', 'p2')).toBe(0);
  });

  it('great works need their art form, one a turn, and add culture', () => {
    let s = session();
    expect(applyAction(s, 'p1', { t: 'commissionWork', kind: 'literature' }).ok).toBe(false);
    P(s, 'p1').research = ['printing', 'philosophy'];
    const c0 = culturePerTurn(s, P(s, 'p1'));
    s = must(s, 'p1', { t: 'commissionWork', kind: 'literature' });
    expect(P(s, 'p1').works![0].title).toBe('Novel No. 1');
    expect(applyAction(s, 'p1', { t: 'commissionWork', kind: 'music' }).ok).toBe(false);
    expect(culturePerTurn(s, P(s, 'p1'))).toBe(c0 + 2);
  });

  it('pollution builds up from oil; epidemics spread and end', () => {
    const s = session();
    for (const p of s.players) finOf(p).lastOil = 30;
    s.world = { pollution: 10 };
    worldTurn(s);
    expect(s.world.pollution).toBeGreaterThan(10);
    s.world.epidemic = { cases: { p1: 2 } };
    for (let i = 0; i < 6 && s.world.epidemic; i++) { s.turn++; worldTurn(s); }
    expect(s.world.epidemic).toBeUndefined();
  });
});
