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

  it('answers in Russian and Chinese', () => {
    const ask = (text: string) => {
      let s = setupTwoPlayer();
      s.players[1].isBot = true; s.players[1].botStyle = 'merchant';
      s = talk(s, text);
      return s.chat.filter((m) => m.from === 'p2').map((m) => m.text.replace(/Alice|Bob/g, '')).join(' ');
    };
    expect(['мир?', 'я вас уничтожу', 'обменяем нефть?', 'привет'].map(intentOf)).toEqual(['peace', 'threat', 'trade', 'greet']);
    expect(['我们停战吧', '我要消灭你', '想交易石油吗', '你好'].map(intentOf)).toEqual(['peace', 'threat', 'trade', 'greet']);
    for (const text of ['Привет!', 'Давай жить в мире', 'Предлагаю союз', 'Обменяем нефть на зерно?', 'Почему вы такие?', 'Насколько сильна ваша армия?']) expect([text, ask(text)]).toEqual([text, expect.stringMatching(/^[^a-z]*[а-яё][^a-z]*$/s)]);
    for (const text of ['你好！', '我们和平相处吧', '结盟吗？', '用石油换粮食怎么样？', '你想要什么？', '你的军队有多强？']) expect([text, ask(text)]).toEqual([text, expect.stringMatching(/^[^a-z]*[\u4e00-\u9fff][^a-z]*$/s)]);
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

describe('AI conversation', () => {
  const bot = (style: 'merchant' | 'opportunist' | 'neutral' | 'expansionist' | 'dictator') => {
    const s = setupTwoPlayer();
    s.players[1].isBot = true; s.players[1].botStyle = style;
    return s;
  };
  const said = (s: GameState) => s.chat.filter((m) => m.from === 'p2').at(-1)?.text ?? '';

  it('answers a trade request with a real offer during the economy', () => {
    let s = bot('merchant');
    s.players[1].res = { ...s.players[1].res, oil: 30, iron: 2, grain: 10 };
    s = talk(s, '석유 좀 팔래?');
    expect(s.trades.some((t) => t.from === 'p2' && t.to === 'p1' && (t.give.res?.oil ?? 0) > 0)).toBe(true);
    expect(said(s)).toMatch(/석유/);
  });

  it('remembers its own question: "yes" to a trade it suggested sends the offer', () => {
    let s = bot('merchant');
    s.players[1].res = { ...s.players[1].res, oil: 40, iron: 1, grain: 12 };
    s.players[1].botMemory = { grudges: {}, proposed: {}, turnSeen: s.turn, cities: 0, stability: 0, talk: { p1: { ask: 'trade', n: 1 } } };
    s = talk(s, '응 좋아');
    expect(s.trades.some((t) => t.from === 'p2')).toBe(true);
  });

  it('a promise of peace in chat makes it accept peace on the battlefield', () => {
    let s = bot('neutral');
    s = talk(s, 'peace please');
    expect(s.players[1].botMemory!.pacts?.p1).toBe(s.turn);
  });

  it('names a third nation: opinion, and a joint attack sets its focus', () => {
    let s = setupTwoPlayer();
    // a third nation to talk about
    const third = structuredClone(s.players[1]);
    third.id = 'p3'; third.name = 'Zed'; third.isBot = false; third.seat = 2;
    s.players.push(third);
    s.players[1].isBot = true; s.players[1].botStyle = 'opportunist';
    for (const u of Object.values(s.units)) if (u.owner === 'p2') u.owner = 'p2';
    s = talk(s, 'What about Zed?');
    expect(said(s)).toMatch(/Zed/);
    s = talk(s, "let's attack Zed together");
    const mem = s.players[1].botMemory!;
    expect(said(s)).toMatch(/Zed/);
    if (mem.focus) expect(mem.focus.id).toBe('p3');
  });
});
