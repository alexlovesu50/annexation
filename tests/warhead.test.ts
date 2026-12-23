import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { NUKE_TEST_ANGER, WARHEAD_TESTS } from '../src/shared/data';
import { grantOldWarheads, testChance, testSite, warheadReady } from '../src/shared/engine/warhead';
import { relationOf } from '../src/shared/engine/worldrules';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

const P = (s: GameState, id = 'p1') => s.players.find((p) => p.id === id)!;
/** A nation with enrichment, two centers and plenty of everything, in the purchase step. */
function ready() {
  const s = setupTwoPlayer();
  s.phase = 'econ_purchase';
  const p = P(s);
  p.hasEnrichTech = true; p.ready = false; p.research = ['rocketry', 'srbm', 'mrbm', 'solid_rocket_motors', 'irbm', 'guidance_control', 'icbm'];
  p.res = { dev: 500, grain: 50, iron: 50, oil: 50, uranium: 60 };
  s.tiles[p.capitalTile!].enrichment = 2;
  return s;
}
const run = (s: GameState, a: Action) => { const r = applyAction(s, 'p1', a); if (!r.ok) throw new Error(r.error); return r.state; };
const buy = (s: GameState, kind: 'MRBM' | 'ICBM') => applyAction(s, 'p1', { t: 'buyMissile', tile: P(s).capitalTile!, kind, warhead: 'nuclear' });

describe('nuclear warhead tests', () => {
  it('no missile without tests, the medium one after three successes, the long one after five', () => {
    let s = ready();
    expect(buy(s, 'MRBM')).toMatchObject({ ok: false, error: 'Needs 3 successful nuclear tests for an MRBM warhead' });
    for (let k = 0; k < 40 && !warheadReady(P(s), 'ICBM'); k++) {
      s.turn++;
      s = run(s, { t: 'testNuke' });
      const ok = P(s).warhead!.ok;
      P(s).res.uranium = 60; P(s).res.dev = 500;
      expect(buy(s, 'MRBM').ok).toBe(ok >= WARHEAD_TESTS.MRBM);
      expect(buy(s, 'ICBM').ok).toBe(ok >= WARHEAD_TESTS.ICBM);
    }
    expect(warheadReady(P(s), 'ICBM')).toBe(true);
    s.turn++;
    expect(applyAction(s, 'p1', { t: 'testNuke' }).ok).toBe(false);
  });
  it('costs uranium and goodwill, once a turn, and never under the treaty', () => {
    const s = ready(), before = relationOf(s, 'p1', 'p2');
    const t = run(s, { t: 'testNuke' });
    expect(P(t).res.uranium).toBe(58);
    expect(relationOf(t, 'p1', 'p2')).toBe(before - NUKE_TEST_ANGER);
    expect(t.news!.at(-1)).toMatchObject({ kind: 'nuke_test', a: 'p1' });
    expect(applyAction(t, 'p1', { t: 'testNuke' })).toMatchObject({ ok: false, error: 'One nuclear test a turn' });
    s.assembly = { proposals: [], history: [], active: [{ id: 'b', kind: 'nuclear_test_ban', by: 'p1', from: 0, until: 99 }] };
    expect(applyAction(s, 'p1', { t: 'testNuke' }).ok).toBe(false);
  });
  it('takes about four tests for the first warhead and six for both', () => {
    const p = P(ready());
    let need = 0; const at: number[] = [];
    for (let ok = 0; ok < 5; ok++) { p.warhead = { tests: ok, ok }; need += 1 / testChance(p); at.push(need); }
    expect(at[2]).toBeGreaterThan(3.7); expect(at[2]).toBeLessThan(4.6);
    expect(at[4]).toBeGreaterThan(5.7); expect(at[4]).toBeLessThan(7);
  });
  it('digs away from the capital, and trusts weapons built before the rule', () => {
    const s = ready();
    expect(testSite(s, P(s))).not.toBe(P(s).capitalTile);
    for (const p of s.players) delete p.warhead;
    s.nukes.x = { id: 'x', owner: 'p1', kind: 'MRBM', tile: P(s).capitalTile! };
    grantOldWarheads(s);
    expect(warheadReady(P(s), 'ICBM')).toBe(true);
    expect(P(s, 'p2').warhead).toEqual({ tests: 0, ok: 0 });
  });
});
