import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { startEconomicPhase } from '../src/shared/engine/economy';
import { killCapital } from '../src/shared/engine/helpers';
import { erasePerson } from '../src/shared/engine/people';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

const act = (s: GameState, pid: string, a: Action) => applyAction(s, pid, a);
const called = () => { const r = act(setupTwoPlayer(), 'p1', { t: 'requestNegotiation' }); if (!r.ok) throw new Error(r.error); expect(r.state.negotiation?.requestedBy).toBe('p1'); return r.state; };

describe('a call for talks', () => {
  it('starts the talks when another player agrees, and those last past a dropped call', () => {
    const r = act(called(), 'p2', { t: 'requestNegotiation' });
    expect(r.ok && r.state.negotiation?.endsAt).toBeTruthy();
    if (r.ok) { startEconomicPhase(r.state); expect(r.state.negotiation?.endsAt).toBeTruthy(); }
  });
  it('is taken back only by the one who made it, and can be made again', () => {
    const s = called();
    expect(act(s, 'p2', { t: 'endNegotiation' }).ok).toBe(false);
    const r = act(s, 'p1', { t: 'endNegotiation' });
    expect(r.ok && r.state.negotiation).toBeNull();
    expect(r.ok && r.state.negotiationsThisTurn).toBe(0);
    expect(r.ok && act(r.state, 'p1', { t: 'requestNegotiation' }).ok).toBe(true);
  });
  it('lapses with the turn, with its caller\'s nation and with its caller', () => {
    const a = called(); startEconomicPhase(a); expect(a.negotiation).toBeNull();
    const b = called(); killCapital(b, b.players[1], 'test'); expect(b.negotiation).not.toBeNull();
    killCapital(b, b.players[0], 'test'); expect(b.negotiation).toBeNull();
    const c = called(); erasePerson(c, 'p1'); expect(c.negotiation).toBeNull();
  });
  it('is not made where only AI nations could answer', () => {
    const s = setupTwoPlayer(); s.players[1].isBot = true;
    expect(act(s, 'p1', { t: 'requestNegotiation' }).ok).toBe(false);
  });
});
