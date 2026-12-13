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

describe('wells and mines', () => {
  it('invests in oil wells up to the land richness, each dearer than the last', () => {
    let s = setupTwoPlayer();
    s = must(s, 'p1', { t: 'setReady', ready: true }); s = must(s, 'p2', { t: 'setReady', ready: true });
    expect(s.phase).toBe('econ_purchase');
    const tile = TILES.findIndex((t) => t.kind === 'land' && t.deposit === 'oil' && (t.richness ?? 1) >= 2 && s.tiles[t.id].sources.oil === 0);
    s.tiles[tile].cities = { p1: 3 };
    s.players[0].capitalTile = tile;
    const max = TILES[tile].richness!;
    const dev0 = s.players[0].res.dev;
    s = must(s, 'p1', { t: 'buildWell', tile, source: 'oil' });
    s = must(s, 'p1', { t: 'buildWell', tile, source: 'oil' });
    expect(s.tiles[tile].sources.oil).toBe(2);
    expect(dev0 - s.players[0].res.dev).toBe(6 + 10);
    if (max === 2) expect(applyAction(s, 'p1', { t: 'buildWell', tile, source: 'oil' }).ok).toBe(false);
    // no iron in this ground
    expect(applyAction(s, 'p1', { t: 'buildWell', tile, source: 'iron' }).ok).toBe(false);
  });
});

describe('natural yield', () => {
  it('oil-rich land with your city produces oil without a source', async () => {
    const { tileYield } = await import('../src/shared/data');
    expect(tileYield('oil', 2, 0, 'oil')).toBe(2);
    expect(tileYield('oil', 2, 1, 'oil')).toBe(2 + 3);
    expect(tileYield('grain', 3, 0, 'oil')).toBe(0);
  });
});
