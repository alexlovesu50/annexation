import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { botAction, botFallback } from '../src/shared/bot';
import { electionEvery, heldOut, societyOf, societyTurn } from '../src/shared/engine/society';
import { stabilityOf } from '../src/shared/engine/finance';
import { relationOf } from '../src/shared/engine/worldrules';
import type { GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

function voteDay(approval: number, press = 70, outTurns = 3): GameState {
  const s = setupTwoPlayer(), q = societyOf(s.players[0]);
  societyOf(s.players[1]).nextElection = 99;
  s.settings.outTurns = outTurns; q.approval = approval; q.press = press; q.nextElection = s.turn;
  societyTurn(s);
  return s;
}

describe('losing an election', () => {
  it('takes the nation out of its leader\'s hands for three turns, and gives it back', () => {
    const s = voteDay(15), p = s.players[0], t = s.turn;
    expect(p.ousted).toEqual({ from: t, until: t + 3 });
    expect(p.soc!.nextElection).toBe(t + 12);
    expect(heldOut(s, p.id, { t: 'setReady' })).toBeTruthy();
    expect(heldOut(s, p.id, { t: 'chat' })).toBeNull();
    expect(heldOut(s, s.players[1].id, { t: 'setReady' })).toBeNull();
    for (const [turn, out] of [[t + 1, true], [t + 2, true], [t + 3, false]] as const) { s.turn = turn; societyTurn(s); expect(!!p.ousted).toBe(out); }
    expect(heldOut(s, p.id, { t: 'setReady' })).toBeNull();
    expect(s.news?.some((n) => n.kind === 'comeback' && n.a === p.id)).toBe(true);
  });
  it('changes only the party where the room says so, and in games from before the rule', () => {
    const s = voteDay(15, 70, 0);
    expect(s.players[0].soc!.elections!.at(-1)!.won).toBe(false);
    expect(s.players[0].ousted).toBeUndefined();
    expect(electionEvery(s)).toBe(8);
  });
  it('a staged election is always won, at a price at home and abroad', () => {
    const base = voteDay(90), s = voteDay(15, 10);
    expect(s.players[0].ousted).toBeUndefined();
    expect(stabilityOf(s.players[0])).toBeLessThan(stabilityOf(base.players[0]) - 5);
    expect(relationOf(s, 'p1', 'p2')).toBeLessThan(relationOf(base, 'p1', 'p2'));
  });
  it('the AI carries the nation through whole turns without the person, and never speaks for them', () => {
    let s = setupTwoPlayer();
    s.players[0].ousted = { from: s.turn, until: s.turn + 3 };
    s.players[1].isBot = true;
    const end = s.turn + 3, talk = s.chat.filter((m) => m.from === 'p1').length;
    for (let k = 0; k < 3000 && s.turn < end; k++) {
      let moved = false;
      for (const p of s.players) {
        const a = botAction(s, p.id); if (!a) continue;
        if (p.id === 'p1') expect(['fireMissile', 'launchAsat', 'spyOp', 'prepareOp', 'runOp', 'signTreaty', 'proposeTreaty', 'renounceTreaty', 'choosePath', 'speech', 'pledge', 'fileCase', 'propose']).not.toContain(a.t);
        let r = applyAction(s, p.id, a);
        if (!r.ok) { const f = botFallback(s, p.id); if (f) r = applyAction(s, p.id, f); }
        if (r.ok) { s = r.state; moved = true; break; }
      }
      expect(moved).toBe(true);
    }
    expect(s.turn).toBe(end);
    expect(s.players[0].ousted).toBeUndefined();
    expect(botAction(s, 'p1')).toBeNull();
    expect(s.chat.filter((m) => m.from === 'p1').length).toBe(talk);
  });
});
