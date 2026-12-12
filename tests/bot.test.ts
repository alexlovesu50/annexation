import { describe, expect, it } from 'vitest';
import { applyAction, createGame } from '../src/shared/engine';
import { botAction, botFallback } from '../src/shared/bot';
import { STARTER_KITS } from '../src/shared/data';
import type { Action, GameState, StarterKit } from '../src/shared/types';

function must(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}

/** A game where every seat, including the host, is played by the AI. */
function botGame(players: number, seed: number, kit: StarterKit = STARTER_KITS[0]) {
  let s = createGame('g', 'p1', 'Host', seed);
  s.players[0].isBot = true;
  for (let i = 1; i < players; i++) s = must(s, 'p1', { t: 'addBot' });
  s = must(s, 'p1', { t: 'updateSettings', settings: { kit: structuredClone(kit) } });
  return must(s, 'p1', { t: 'startGame' });
}

function play(start: GameState, maxTurns: number, maxSteps = 40000) {
  let s = start;
  const failures: string[] = [];
  const battles = new Set<string>();
  let steps = 0;
  for (; steps < maxSteps && s.phase !== 'gameover' && s.turn <= maxTurns; steps++) {
    let acted = false;
    for (const p of s.players) {
      if (!p.isBot) continue;
      const a = botAction(s, p.id);
      if (!a) continue;
      let r = applyAction(s, p.id, a);
      if (!r.ok) {
        failures.push(`T${s.turn} ${s.phase} ${p.id} ${a.t}: ${r.error}`);
        const fb = botFallback(s, p.id);
        if (fb) r = applyAction(s, p.id, fb);
      }
      if (r.ok) { s = r.state; acted = true; break; }
    }
    if (!acted) throw new Error(`Bots stuck in ${s.phase} on turn ${s.turn}`);
    for (const b of s.battles) battles.add(b.id);
  }
  return { s, steps, failures, battles: battles.size };
}

describe('AI players', () => {
  it('host can add and remove AI players, and start with one human + one AI', () => {
    let s = createGame('g', 'p1', 'Alice', 1);
    s = must(s, 'p1', { t: 'addBot' });
    s = must(s, 'p1', { t: 'addBot' });
    expect(s.players.map((p) => p.id)).toEqual(['p1', 'ai1', 'ai2']);
    expect(s.players[1].isBot).toBe(true);
    s = must(s, 'p1', { t: 'removeBot', id: 'ai1' });
    expect(s.players.map((p) => p.id)).toEqual(['p1', 'ai2']);
    expect(applyAction(s, 'ai2', { t: 'addBot' }).ok).toBe(false);
    s = must(s, 'p1', { t: 'startGame' });
    expect(s.phase).toBe('setup_resources');
    // the AI waits for the human host to confirm resources
    expect(botAction(s, 'ai2')).toBeNull();
  });

  for (const seed of [1, 2, 3]) {
    it(`plays a 3-AI game with the Large kit without stalling (seed ${seed})`, () => {
      const { s, steps, failures, battles } = play(botGame(3, seed), 8);
      console.log(`seed ${seed}: turn ${s.turn}, phase ${s.phase}, ${steps} actions, ${battles} battles, ${failures.length} rejected`, failures.slice(0, 5));
      expect(s.turn > 8 || s.phase === 'gameover').toBe(true);
      expect(failures.length).toBeLessThan(steps * 0.02 + 3);
    }, 120000);
  }

  it('plays the Early war kit with 4 AIs', () => {
    const { s, steps, failures, battles } = play(botGame(4, 7, STARTER_KITS[1]), 5);
    console.log(`early war: turn ${s.turn}, ${steps} actions, ${battles} battles, ${failures.length} rejected`, failures.slice(0, 5));
    expect(s.turn > 5 || s.phase === 'gameover').toBe(true);
  }, 120000);
});
