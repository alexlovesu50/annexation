import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyAction, redactFor, startEconomicPhase } from '../src/shared/engine';
import { chronicle, closeBook, deed, figuresOf, oddities, ownersOf, powerOf, replay, tally } from '../src/shared/engine/annals';
import { killCapital, news } from '../src/shared/engine/helpers';
import { checkVictory } from '../src/shared/engine/victory';
import { rememberAttack } from '../src/shared/engine/paths';
import { addGame, cardOf, characterOf, newCareer, type GameRecord } from '../src/shared/character';
import { createAccounts } from '../src/server/accounts';
import { setupTwoPlayer } from './helpers';

describe('the annals of a game', () => {
  it('keeps every turn, and gives back the map of any of them', () => {
    const s = setupTwoPlayer();
    expect(s.chron?.map((c) => c.turn)).toEqual([0]);
    const start = ownersOf(s), mine = start.indexOf('p1');
    startEconomicPhase(s);
    s.tiles[mine].cities = { p2: 3 };
    startEconomicPhase(s);
    expect(s.chron!.map((c) => c.turn)).toEqual([0, 1, 2].slice(0, s.chron!.length));
    expect(replay(s.chron!, s.tiles.length, 1)).toEqual(start);
    expect(replay(s.chron!, s.tiles.length)[mine]).toBe('p2');
    chronicle(s, s.chron!.at(-1)!.turn);                       // the same turn is not written twice
    expect(new Set(s.chron!.map((c) => c.turn)).size).toBe(s.chron!.length);
  });

  it('is secret until the game is over, then open to all', () => {
    const s = setupTwoPlayer();
    deed(s, 'p2', 'spy');
    expect(redactFor(s, 'p1').chron).toBeUndefined();
    expect(redactFor(s, 'p1').players.find((p) => p.id === 'p2')!.deeds).toBeUndefined();
    killCapital(s, s.players.find((p) => p.id === 'p2')!, 'sacked by Alice', 'p1');
    expect(checkVictory(s)).toBe(true);
    expect(s.finale).toBeTruthy();
    const seen = redactFor(s, 'p1');
    expect(seen.chron).toHaveLength(s.chron!.length);
    expect(s.finale!.order[0]).toBe('p1');
    expect(s.finale!.badges.p1[0].id).toBe('champion');
    expect(s.finale!.badges.p2.length).toBeGreaterThan(0);     // everyone goes home with something
    expect(s.finale!.top.some((n) => n.kind === 'fallen' && n.a === 'p2' && n.b === 'p1')).toBe(true);
    expect(s.finale!.power.p2).toBe(0);
  });

  it('gives the badges to those who earned them', () => {
    const s = setupTwoPlayer();
    s.turn = 12;
    const [a, b] = ['p1', 'p2'].map((id) => s.players.find((p) => p.id === id)!);
    for (let i = 0; i < 6; i++) rememberAttack(s, 'p1', 'p2');
    for (let i = 0; i < 4; i++) tally(s, 'p2', { t: 'signTreaty' } as never);
    s.treaties = [1, 2, 3].map((i) => ({ id: 't' + i, kind: 'peace', parties: ['p1', 'p2'], by: 'p2', turn: i, signatures: [], status: 'ended', from: i, ended: { how: 'renounced', by: 'p1', turn: 11 } }));
    s.assembly = { ...s.assembly!, proposals: [], active: [], history: [{ turn: 3, kind: 'sanction' as never, by: 'p2', passed: true, yes: 2, no: 0 }] };
    a.record = { won: 5, lost: 1 }; b.record = { won: 1, lost: 5 };
    tally(s, 'p1', { t: 'renounceTreaty', treatyId: 't1' } as never);
    rememberAttack(s, 'p1', 'p2');
    s.winner = 'p1';
    closeBook(s);
    const ids = (id: string) => s.finale!.badges[id].map((x) => x.id);
    expect(ids('p1')).toEqual(expect.arrayContaining(['champion', 'hawk', 'marshal']));
    expect(ids('p2')).toEqual(expect.arrayContaining(['diplomat', 'dove']));
    expect(ids('p2')).not.toContain('hawk');
    expect(s.finale!.traits.p1.war).toBeGreaterThan(s.finale!.traits.p2.war);
    expect(s.finale!.traits.p1.trust).toBeLessThan(s.finale!.traits.p2.trust);
    const first = structuredClone(s.finale);
    closeBook(s);
    expect(s.finale).toEqual(first);                            // the book closes once
  });

  it('counts only what really happened', () => {
    const s = setupTwoPlayer();
    const bad = applyAction(s, 'p1', { t: 'testNuke' } as never);
    expect(bad.ok).toBe(false);
    expect(s.players.find((p) => p.id === 'p1')!.deeds?.tests).toBeUndefined();
    const power = powerOf(figuresOf(s));
    for (const v of Object.values(power)) { expect(v).toBeGreaterThan(0); expect(v).toBeLessThanOrEqual(100); }
    news(s, { kind: 'gdp', a: 'p1', n: 3, tone: 1 });
    chronicle(s, s.turn + 1);
    expect(s.chron!.at(-1)!.news).toEqual([]);                  // small news is not history
  });
});

describe('a person\'s character', () => {
  const game = (o: Partial<GameRecord> = {}): GameRecord => ({ roomId: 'AAA', at: 1, turns: 20, place: 1, of: 4, won: true, badges: ['hawk', 'champion'], war: 80, trust: 30, social: 20, ...o });
  it('grows with every game, each counted once', () => {
    const c = newCareer();
    expect(cardOf(c)).toBeUndefined();
    expect(addGame(c, game())).toBe(true);
    expect(addGame(c, game())).toBe(false);
    addGame(c, game({ at: 2, won: false, badges: ['hawk'], war: 60, trust: 50 }));
    expect(cardOf(c)).toEqual({ games: 2, wins: 1, war: 70, trust: 40, social: 20, badges: [['hawk', 2], ['champion', 1]] });
    expect(characterOf(cardOf(c)!)).toBe('conqueror');
    expect(characterOf({ war: 10, trust: 80, social: 70 })).toBe('peacemaker');
  });
  it('is kept in the account, shown without its ID, and gone with it', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'annex-car-')), 'accounts.json'), a = createAccounts(file);
    const r = a.register('Tester_9', 'correct horse', []);
    const token = r.ok ? r.token! : '', key = a.keyOf(token)!;
    expect(a.cardOf(key)).toBeUndefined();
    a.addGame(key, game());
    const again = createAccounts(file);
    expect(again.cardOf(key)?.games).toBe(1);
    expect(JSON.stringify(again.cardOf(key))).not.toMatch(/tester/i);
    const me = again.me(token);
    expect(me.ok && me.me.card?.wins).toBe(1);
    expect(again.remove(token, 'correct horse', 'ip').ok).toBe(true);
    expect(again.cardOf(key)).toBeUndefined();
    expect(() => again.addGame(key, game())).not.toThrow();
  });
});

describe('a game that ended before the annals were kept', () => {
  it('still gets its celebration and a look back told from the news', () => {
    const s = setupTwoPlayer();
    s.turn = 9; s.chron = undefined; s.finale = undefined;
    for (const p of s.players) p.deeds = undefined;
    const tile = s.tiles.findIndex((t) => t.cities.p2);
    s.news = [{ turn: 3, kind: 'battle', a: 'p1', b: 'p2', tile, tone: 1, tag: 'attack' }, { turn: 5, kind: 'battle', a: 'p1', b: 'p2', tile, tone: 1, tag: 'defence' }, { turn: 9, kind: 'fallen', a: 'p2', b: 'p1', tone: -1 }];
    s.phase = 'gameover'; s.winner = 'p1';
    closeBook(s, 1234);
    expect(s.finale).toMatchObject({ at: 1234, since: 9 });
    expect(s.chron!.map((c) => c.turn)).toEqual([3, 5, 9]);
    expect(replay(s.chron!, s.tiles.length, 1)).toEqual(ownersOf(s)); expect(replay(s.chron!, s.tiles.length)).toEqual(ownersOf(s));
    expect(s.players.find((p) => p.id === 'p1')!.deeds).toMatchObject({ attacks: 1, held: 1 });
    expect(s.finale!.badges.p1[0].id).toBe('champion');
    expect(s.finale!.top.length).toBe(3);
  });
  it('a game kept from the start is left as it was', () => {
    const s = setupTwoPlayer(); s.turn = 1; s.winner = 'p1'; closeBook(s);
    expect(s.finale!.since).toBeUndefined(); expect(s.chron![0].turn).toBe(0);
  });
});

describe('the funny records', () => {
  it('go to the nation that earned them, and never to everybody at once', () => {
    const s = setupTwoPlayer(), tile = s.tiles.findIndex((t) => t.cities.p1);
    s.missiles = Object.fromEntries([1, 2, 3].map((i) => ['m' + i, { id: 'm' + i, owner: 'p1', kind: 'SRBM' as const, tile }]));
    s.players.find((p) => p.id === 'p2')!.soc!.hist = [{ turn: 4, pop: 50, approval: 11.6, weariness: 0, old: 10 }];
    s.winner = 'p1'; closeBook(s);
    const of = (id: string) => s.finale!.fun!.find((o) => o.id === id);
    expect(of('rust')).toEqual({ id: 'rust', who: ['p1'], n: 3, m: 18 });
    expect(of('unloved')).toEqual({ id: 'unloved', who: ['p2'], n: 12, m: 4 });
    expect(s.finale!.fun!.every((o) => o.who.length < 2 && o.n !== 0)).toBe(true);
  });
  it('are not handed out for nothing, and leave room for others', () => {
    const s = setupTwoPlayer(); s.missiles = {};
    expect(oddities(s).map((o) => o.id)).not.toContain('rust');
    const a = s.players.find((p) => p.id === 'p1')!;
    s.missiles = { x: { id: 'x', owner: 'p1', kind: 'SRBM', tile: 0 }, y: { id: 'y', owner: 'p1', kind: 'SRBM', tile: 0 } };
    a.record = { won: 0, lost: 9 }; a.warhead = { tests: 4, ok: 1 }; a.fin!.priceLevel = 9; a.res.grain = 9000; a.res.dev = 9000;
    expect(oddities(s).filter((o) => o.who.includes('p1'))).toHaveLength(3);
  });
});
