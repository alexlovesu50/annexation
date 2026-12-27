import { describe, expect, it } from 'vitest';
import { applyAction, createGame } from '../src/shared/engine';
import { botAction, botFallback } from '../src/shared/bot';
import { SCENARIOS, scenarioOf } from '../src/shared/data';
import type { Action, GameState } from '../src/shared/types';

const must = (s: GameState, a: Action) => { const r = applyAction(s, 'p1', a); if (!r.ok) throw new Error(r.error); return r.state; };

describe('scenarios', () => {
  it('a new room has the first one, and changing a number makes it the host\'s own', () => {
    let s = createGame('g', 'p1', 'Host', 1);
    expect(scenarioOf(s.settings)).toBe('standard');
    s = must(s, { t: 'updateSettings', settings: { independents: 3 } });
    expect(scenarioOf(s.settings)).toBe(null);
  });
  it.each(SCENARIOS.map((x) => x.id))('%s is recognised after the server has taken it, and plays', (id) => {
    let s = createGame('g', 'p1', 'Host', 5);
    s.players[0].isBot = true;
    for (let i = 0; i < 2; i++) s = must(s, { t: 'addBot' });
    s = must(s, { t: 'updateSettings', settings: structuredClone(SCENARIOS.find((x) => x.id === id)!.settings) });
    expect(scenarioOf(s.settings)).toBe(id);
    s = must(s, { t: 'startGame' });
    for (let n = 0; n < 6000 && s.turn <= 4 && s.phase !== 'gameover'; n++) {
      let acted = false;
      for (const p of s.players) {
        const a = p.isBot ? botAction(s, p.id) : null;
        if (!a) continue;
        let r = applyAction(s, p.id, a);
        if (!r.ok) { const f = botFallback(s, p.id); if (f) r = applyAction(s, p.id, f); }
        if (r.ok) { s = r.state; acted = true; break; }
      }
      if (!acted) throw new Error(`stuck in ${s.phase} on turn ${s.turn}`);
    }
    expect(s.turn > 4 || s.phase === 'gameover').toBe(true);
    for (const p of s.players.filter((x) => !x.isIndependent && x.alive)) if (process.env.SHOW) console.log(id, p.id, 'st', p.stability, 'res', JSON.stringify(p.res), 'units', Object.values(s.units).filter((u) => u.owner === p.id).length);
  }, 60000);
});
