import { it, expect } from 'vitest';
import { applyAction, createGame } from '../src/shared/engine';
import { botAction } from '../src/shared/bot';
import { STARTER_KITS } from '../src/shared/data';
it('AI nations play 12 turns with the new systems', () => {
  let s = createGame('g', 'p1', 'Host', 7);
  s.players[0].isBot = true;
  for (let i = 0; i < 3; i++) s = applyAction(s, 'p1', { t: 'addBot' }).state;
  s = applyAction(s, 'p1', { t: 'updateSettings', settings: { kit: structuredClone(STARTER_KITS[0]) } }).state;
  s = applyAction(s, 'p1', { t: 'startGame' }).state;
  for (let i = 0; i < 80000 && s.turn < 12 && s.phase !== 'gameover'; i++) {
    let acted = false;
    for (const p of s.players) {
      if (!p.isBot) continue;
      const a = botAction(s, p.id);
      if (!a) continue;
      const r = applyAction(s, p.id, a);
      if (r.ok) { s = r.state; acted = true; break; }
    }
    if (!acted) throw new Error('stuck in ' + s.phase + ' turn ' + s.turn);
  }
  expect(s.turn).toBeGreaterThanOrEqual(8);
}, 600000);
