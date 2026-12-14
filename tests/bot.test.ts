import { describe, expect, it } from 'vitest';
import { applyAction, createGame } from '../src/shared/engine';
import { botAction, botFallback } from '../src/shared/bot';
import { STARTER_KITS } from '../src/shared/data';
import { isTarget } from '../src/shared/bot/personality';
import { TILES } from '../src/shared/map';
import type { Action, BotStyle, GameState, StarterKit } from '../src/shared/types';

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
  let steps = 0, landings = 0;
  let carried = new Set<string>();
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
    for (const id of carried) { const u = s.units[id]; if (u && !u.carriedBy && TILES[u.tile].kind === 'land') landings++; }
    carried = new Set(Object.values(s.units).filter((u) => u.carriedBy && s.units[u.carriedBy]?.type === 'transport').map((u) => u.id));
  }
  return { s, steps, failures, battles: battles.size, landings };
}

function styledGame(styles: BotStyle[], seed: number) {
  let s = createGame('g', 'p1', 'Host', seed);
  s.players[0].isBot = true;
  s.players[0].botStyle = styles[0];
  for (const st of styles.slice(1)) s = must(s, 'p1', { t: 'addBot', style: st });
  return must(s, 'p1', { t: 'startGame' });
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
    const { s, steps, failures, battles } = play(botGame(4, 7, STARTER_KITS[1]), 4);
    console.log(`early war: turn ${s.turn}, ${steps} actions, ${battles} battles, ${failures.length} rejected`, failures.slice(0, 5));
    expect(s.turn > 4 || s.phase === 'gameover').toBe(true);
  }, 120000);
});

describe('AI personalities', () => {
  it('host picks a personality per AI; unknown ones are rejected', () => {
    let s = createGame('g', 'p1', 'Alice', 1);
    s = must(s, 'p1', { t: 'addBot', style: 'dictator' });
    expect(s.players[1].botStyle).toBe('dictator');
    s = must(s, 'p1', { t: 'setBotStyle', id: 'ai1', style: 'neutral' });
    expect(s.players[1].botStyle).toBe('neutral');
    expect(applyAction(s, 'p1', { t: 'setBotStyle', id: 'ai1', style: 'pirate' as BotStyle }).ok).toBe(false);
    expect(applyAction(s, 'p1', { t: 'setBotStyle', id: 'p1', style: 'neutral' }).ok).toBe(false);
    s = must(s, 'p1', { t: 'addBot' });
    expect(s.players[2].botStyle).toBe('opportunist');
  });

  it('a neutral state only fights nations that attacked it; an expansionist fights everyone', () => {
    let s = createGame('g', 'p1', 'Alice', 1);
    s = must(s, 'p1', { t: 'addBot', style: 'neutral' });
    s = must(s, 'p1', { t: 'addBot', style: 'expansionist' });
    s = must(s, 'p1', { t: 'startGame' });
    const [, neutral, empire] = s.players;
    expect(isTarget(s, neutral, 'p1')).toBe(false);
    expect(isTarget(s, empire, 'p1')).toBe(true);
    neutral.botMemory = { grudges: { p1: s.turn }, proposed: {}, turnSeen: -1, cities: 0, stability: 0 };
    expect(isTarget(s, neutral, 'p1')).toBe(true);
  });

  it('only AI players can store a memory', () => {
    const s = createGame('g', 'p1', 'Alice', 1);
    const memory = { grudges: {}, proposed: {}, turnSeen: 0, cities: 0, stability: 0 };
    expect(applyAction(s, 'p1', { t: 'botMemory', memory }).ok).toBe(false);
  });

  it('all five personalities play together without stalling', () => {
    const { s, steps, failures, battles } = play(styledGame(['neutral', 'merchant', 'opportunist', 'expansionist', 'dictator'], 11), 8);
    console.log(`five styles: turn ${s.turn}, ${steps} actions, ${battles} battles, ${failures.length} rejected`, failures.slice(0, 5));
    expect(s.turn > 8 || s.phase === 'gameover').toBe(true);
    expect(failures.length).toBeLessThan(steps * 0.02 + 3);
    expect(s.chat.some((m) => m.from === 'ai4' && /enemy of the people/.test(m.text))).toBe(true); // the dictator names enemies
  }, 120000);

  it('an expansionist invades across the sea when the enemy is overseas', () => {
    // the game is chaotic: any of two seeds will do
    let landings = 0;
    for (const seed of [3, 4]) {
      if (landings) break;
      const r = play(styledGame(['expansionist', 'merchant'], seed), 16);
      console.log(`invasion (seed ${seed}): turn ${r.s.turn}, ${r.landings} landings, ${r.failures.length} rejected`);
      landings += r.landings;
    }
    expect(landings).toBeGreaterThan(0);
  }, 240000);
});
