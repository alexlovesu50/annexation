import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { botAction } from '../src/shared/bot';
import { intentOf } from '../src/shared/bot/chat';
import { TILES } from '../src/shared/map';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

function must(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}

/** p2 becomes an AI of the given style; replies until it has nothing to say. */
function talk(s: GameState, text: string, to: string[] | null = ['p2']) {
  s = must(s, 'p1', { t: 'chat', text, to });
  for (let i = 0; i < 5; i++) {
    const a = botAction(s, 'p2');
    if (!a || a.t !== 'botMemory') break;
    s = must(s, 'p2', a);
  }
  return s;
}

describe('AI chat', () => {
  it('classifies intents in English and Korean', () => {
    expect(intentOf('let us make peace')).toBe('peace');
    expect(intentOf('휴전하자')).toBe('peace');
    expect(intentOf('I will crush you')).toBe('threat');
    expect(intentOf('석유 거래할래?')).toBe('trade');
    expect(intentOf('안녕')).toBe('greet');
  });

  it('answers a private message once, in the sender\'s language', () => {
    let s = setupTwoPlayer();
    s.players[1].isBot = true; s.players[1].botStyle = 'merchant';
    s = talk(s, '안녕하세요');
    const replies = s.chat.filter((m) => m.from === 'p2');
    expect(replies).toHaveLength(1);
    expect(replies[0].to).toEqual(['p1', 'p2']);
    expect(/[가-힣]/.test(replies[0].text)).toBe(true);
    s = talk(s, 'want to trade oil?');
    expect(s.chat.filter((m) => m.from === 'p2')).toHaveLength(2);
  });

  it('a neutral nation forgives a grudge when asked for peace', () => {
    let s = setupTwoPlayer();
    s.players[1].isBot = true; s.players[1].botStyle = 'neutral';
    s.players[1].botMemory = { grudges: { p1: s.turn }, proposed: {}, turnSeen: s.turn, cities: 0, stability: 0 };
    s = talk(s, 'peace please');
    expect(s.players[1].botMemory!.grudges.p1).toBeUndefined();
  });
});

describe('oil on oil-rich land', () => {
  it('a new oil source can be opened on oil-rich land with 3 of your cities', () => {
    const s = setupTwoPlayer();
    const tile = TILES.find((t) => t.kind === 'land' && t.deposit === 'oil' && t.cap >= 3 && s.tiles[t.id].sources.oil === 0)!.id;
    s.tiles[tile].cities = { p1: 3 };
    const p = s.players[0];
    p.capitalTile = tile;
    const r = applyAction(s, 'p1', { t: 'reconstitute', tile, source: 'oil' });
    expect(r.ok, r.ok ? '' : r.error).toBe(true);
    if (r.ok) expect(r.state.tiles[tile].sources.oil).toBe(1);
  });
});
