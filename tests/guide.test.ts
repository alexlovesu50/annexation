import { describe, expect, it } from 'vitest';
import * as brief from '../src/client/guide/brief';
import * as book from '../src/client/guide/bookText';
import * as chapters from '../src/client/guide/chapters';
import * as words from '../src/client/guide/say';
import { redactFor } from '../src/shared/engine';
import { energyOf } from '../src/shared/engine/energy';
import { finOf, stabilityOf, steady } from '../src/shared/engine/finance';
import { startEconomicPhase } from '../src/shared/engine/economy';
import { adjustRelation } from '../src/shared/engine/worldrules';
import { TILES } from '../src/shared/map';
import type { GameState } from '../src/shared/types';
import { setupTwoPlayer as startedGame } from './helpers';

(globalThis as { localStorage?: unknown }).localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };

/** Every line written in four languages, wherever it stands. */
function lines(x: unknown, at: string, out: [string, readonly string[]][] = []) {
  if (Array.isArray(x) && x.length === 4 && x.every((y) => typeof y === 'string')) out.push([at, x]);
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) lines(v, `${at}.${k}`, out);
  return out;
}
const all = [brief, book, chapters, words].flatMap((m, i) => lines({ ...m }, String(i)));
const slots = (x: string) => [...x.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();

describe('the chief of staff speaks four languages', () => {
  it('has every line in every language, with the same blanks', () => {
    expect(all.length).toBeGreaterThan(200);
    for (const [at, m] of all) {
      expect(m.every((x) => x.trim()), at).toBe(true);
      expect(new Set(m.map(slots)).size, at + ' ' + m[0]).toBe(1);
      expect(/[가-힣]/.test(m[1]) && /[а-яё]/i.test(m[2]) && /[\u4e00-\u9fff]/.test(m[3]), at + ' ' + m[0]).toBe(true);
      expect(/[가-힣\u4e00-\u9fff]/.test(m[0] + m[2]) || /[가-힣а-яё]/i.test(m[3]), at).toBe(false);
    }
  });
});

const turn = (s: GameState) => { startEconomicPhase(s); return s; };
const item = (s: GameState, id: string) => brief.briefing(s, s.players[0]).find((x) => x.id === id);

describe('the turn report', () => {
  it('warns of too few power plants before the lights go out, once', () => {
    const s = startedGame(); turn(s);
    const p = s.players[0]; energyOf(p).plants = { thermal: 0, renewable: 0, nuclear: 0 }; delete p.energy!.last;
    finOf(p).gdp = 2000;
    expect(item(s, 'power')!.text).toBe(words.say(brief.T.plants));
    p.energy!.plants.thermal = 100;
    expect(item(s, 'power')).toBeUndefined();
    p.energy!.plants.thermal = 0; p.energy!.last = { short: 0.3 } as never;
    expect(brief.briefing(s, p).filter((x) => x.id === 'power').map((x) => x.text)).toEqual([words.say(brief.T.dark, { n: 30 })]);
  });
  it('names why stability moved, and the causes add up to the change', () => {
    const s = startedGame(); turn(s);
    const p = s.players[0]; p.res.grain = 0; p.res.dev = 50;
    for (const t of s.tiles) t.sources.grain = 0;
    steady(p, -10, 'censure');
    turn(s);
    const b = p.brief!;
    expect(b.why.censure).toBe(-10);
    expect(b.why.hunger).toBeLessThan(0);
    expect(Math.abs(Object.values(b.why).reduce((x, y) => x + y, 0) - (b.now.stability - b.was.stability))).toBeLessThan(3);   // rounding
    const x = item(s, 'stability')!;
    expect(x.text).toContain(String(b.now.stability));
    expect(x.why).toMatch(/condemned by the Assembly −10/);
    expect(item(s, 'hunger')!.go!.tab).toBe('trade');
  });
  it('starts each turn with a clean slate', () => {
    const s = startedGame(); turn(s); steady(s.players[0], -10, 'censure'); turn(s); turn(s);
    expect(s.players[0].brief!.why.censure).toBeUndefined();
    expect(s.relWhy).toBeUndefined();
  });
  it('tells what pushed prices up', () => {
    const s = startedGame(); turn(s);
    const f = s.players[0].fin!; f.inflation = 8; f.issuedThisTurn = f.gdp * 2;
    turn(s);
    expect(item(s, 'prices')!.why).toMatch(/government borrowing/);
  });
  it('tells whose relations fell and why', () => {
    const s = startedGame(); turn(s);
    const [a, b] = s.players;
    adjustRelation(s, a.id, b.id, -20, 'denounced'); turn(s);
    expect(item(s, 'rel')!.why).toMatch(/public denunciation −20/);
  });
  it('warns of a larger force next door, and only of what can be seen', () => {
    const s = startedGame(); turn(s);
    const [a, b] = s.players, home = s.tiles.findIndex((t) => (t.cities[a.id] ?? 0) > 0);
    const next = TILES[home].neighbors.find((n) => TILES[n].kind === 'land' && !s.tiles[n].cities[a.id])!;
    for (const u of Object.values(s.units)) if (u.owner === a.id && u.tile === home) delete s.units[u.id];
    const spare = Object.values(s.units).find((u) => u.owner === b.id && u.type === 'infantry')!;
    for (let k = 0; k < 4; k++) s.units['x' + k] = { ...spare, id: 'x' + k, tile: next };
    expect(brief.threatOf(s, a)).toBeNull();          // no quarrel, no alarm
    adjustRelation(s, a.id, b.id, -40, 'attack');
    expect(brief.threatOf(s, a)).toMatchObject({ by: b.id, tile: home });
  });
  it('does not repeat itself', () => {
    const x: brief.Item = { id: 'labs', key: 'labs', icon: '', tone: 'info', w: 42, text: 'x' }, big = { ...x, id: 'threat', key: 'a', w: 74 };
    let said: brief.Said | undefined; const seen: number[] = [];
    for (let t = 5; t < 12; t++) { const r = brief.quieten([big, x], said, 'g', t); expect(brief.quieten([big, x], r.said, 'g', t).items).toEqual(r.items); said = r.said; seen.push(r.items.length); }
    expect(seen).toEqual([2, 2, 1, 1, 1, 1, 2]);
    expect(brief.quieten([big], said, 'g', 12).items[0].w).toBe(37);
    expect(brief.quieten([{ ...big, key: 'b' }], said, 'g', 12).items[0].w).toBe(74);
    expect(brief.quieten([big], said, 'other', 12).items[0].w).toBe(74);
  });
  it('keeps each nation\'s report to itself', () => {
    const s = startedGame(); turn(s);
    const [a, b] = s.players; steady(b, -3, 'spy');
    const seen = redactFor(s, a.id);
    expect(seen.players.find((x) => x.id === b.id)!.brief).toBeUndefined();
    expect(seen.players.find((x) => x.id === b.id)!.tally).toBeUndefined();
    expect(seen.players.find((x) => x.id === a.id)!.brief).toBeDefined();
    expect(seen.relWhy).toBeUndefined();
  });
  it('keeps public order between 5 and 100', () => {
    const s = startedGame(), p = s.players[0];
    steady(p, 500, 'games'); expect(stabilityOf(p)).toBe(100);
    steady(p, -500, 'games'); expect(stabilityOf(p)).toBe(5);
  });
  it('reads any stage of a game without failing', () => {
    const s = startedGame();
    for (let k = 0; k < 4; k++) { turn(s); for (const p of s.players) if (!p.isIndependent) { brief.briefing(redactFor(s, p.id), p); brief.nearestRoad(s, p); } }
    expect(brief.briefing(s, s.players[0]).every((x) => x.text && !/\{|undefined|NaN/.test(x.text + (x.why ?? '')))).toBe(true);
  });
});
