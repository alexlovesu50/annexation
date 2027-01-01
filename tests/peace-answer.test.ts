import { expect, it } from 'vitest';
import { applyAction, createGame } from '../src/shared/engine';
import { botAction, botFallback } from '../src/shared/bot';
import { STARTER_KITS } from '../src/shared/data';
import type { Action, GameState } from '../src/shared/types';
const must = (s: GameState, pid: string, a: Action) => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(r.error); return r.state; };
// Battles open during the move phase, but nobody talks or fights before every nation has moved; then an AI must answer a peace offer.
it('AI nations answer peace offers once everybody has moved', () => {
  for (const seed of [2, 9]) {
    let s = createGame('g', 'p1', 'Host', seed);
    s.players[0].isBot = true;
    s = must(s, 'p1', { t: 'addBot' }); s = must(s, 'p1', { t: 'addBot' });
    s = must(s, 'p1', { t: 'updateSettings', settings: { kit: structuredClone(STARTER_KITS[0]) } });
    s = must(s, 'p1', { t: 'startGame' });
    let checked = 0;
    for (let step = 0; step < 30000 && s.turn <= 6 && s.phase !== 'gameover'; step++) {
      const pb = s.phase === 'mil_move' ? undefined : s.battles.find((b) => b.stage === 'peace' && (b.attacker === 'p1' || b.defender === 'p1') && !b.peaceVotes.includes('p1'));
      if (pb) {
        s = must(s, 'p1', { t: 'battlePeace', battleId: pb.id, agree: true });
        const foe = pb.attacker === 'p1' ? pb.defender : pb.attacker;
        const seen: string[] = [];
        let answered = false;
        for (let k = 0; k < 60; k++) {
          const b = s.battles.find((x) => x.id === pb.id);
          if (!b || b.stage !== 'peace' || b.peaceVotes.includes(foe) || b.defender !== pb.defender) { answered = true; break; }
          let acted = false;
          for (const p of s.players) {
            if (!p.isBot || p.id === 'p1') continue;
            const a = botAction(s, p.id); if (!a) continue;
            const r = applyAction(s, p.id, a);
            if (p.id === foe) seen.push(a.t + (r.ok ? '' : ':' + r.error));
            if (r.ok) { s = r.state; acted = true; break; }
          }
          if (!acted) break;
        }
        checked++;
        expect(answered).toBe(true);
        continue;
      }
      let acted = false;
      for (const p of s.players) {
        if (!p.isBot) continue;
        const a = botAction(s, p.id); if (!a) continue;
        let r = applyAction(s, p.id, a);
        if (!r.ok) { const fb = botFallback(s, p.id); if (fb) r = applyAction(s, p.id, fb); }
        if (r.ok) { s = r.state; acted = true; break; }
      }
      if (!acted) break;
    }
    expect(checked).toBeGreaterThan(0);
  }
}, 600000);
