import { describe, expect, it } from 'vitest';
import { MAX_ROUNDS, STEPS, createWego, runRound, setOrders, type Order, type WBattle } from '../src/shared/wego/sim';
import { LEVELS, PLANE, hitChance, planSky, skyOrder } from '../src/shared/wego/sky';
import { wegoView } from '../src/shared/wego/view';
import { KO } from '../src/client/i18n-ko';
import { ROWS } from '../src/client/i18n-ko-rows';
import * as ru from '../src/client/i18n-ru';
import * as zh from '../src/client/i18n-zh';
import { translator } from '../src/shared/phrases';

const raid = (f: number, bo: number, d: number, seed = 5): WBattle => createWego({ tile: 120, seed, vis: 1, attacker: 'Red', defender: 'Blue', sky: true, units: [
  ...Array.from({ length: bo }, (_, i) => ({ id: 'b' + i, owner: 'Red', type: 'bomber' as const })), ...Array.from({ length: f }, (_, i) => ({ id: 'f' + i, owner: 'Red', type: 'fighter' as const })),
  ...Array.from({ length: d }, (_, i) => ({ id: 'd' + i, owner: 'Blue', type: 'fighter' as const }))] });
const play = (b: WBattle) => { while (!b.result) { for (const s of ['A', 'D'] as const) setOrders(b, s, planSky(b, s, undefined as never)); runRound(b); } return b; };
const by = (b: WBattle, id: string) => b.units.find((u) => u.id === id)!;

describe('the battle in the sky', () => {
  it('is decided within the rounds there are, and the same seed gives the same battle', () => {
    for (let s = 1; s <= 25; s++) {
      const b = play(raid(1 + (s % 4), s % 3, 1 + (s % 5), s));
      expect(b.round - 1).toBeLessThanOrEqual(MAX_ROUNDS);
      expect(JSON.stringify(play(raid(1 + (s % 4), s % 3, 1 + (s % 5), s)))).toBe(JSON.stringify(b));
      if (b.result!.reason === 'bombers got through') expect(b.units.some((u) => u.through)).toBe(true);
    }
  });
  it('a stronger escort gets more bombers through, more interceptors stop more of them', () => {
    const rate = (f: number, bo: number, d: number) => { let n = 0; for (let s = 0; s < 40; s++) n += play(raid(f, bo, d, s * 13 + 1)).units.some((u) => u.through) ? 1 : 0; return n / 40; };
    expect(rate(5, 2, 2)).toBeGreaterThan(rate(1, 2, 4));
    const even = rate(3, 1, 3); expect(even).toBeGreaterThan(0.1); expect(even).toBeLessThan(0.8);
  });
  it('flies no faster than an aircraft can, and inside its heights', () => {
    const b = raid(3, 2, 3); setOrders(b, 'A', planSky(b, 'A', undefined as never)); setOrders(b, 'D', planSky(b, 'D', undefined as never)); runRound(b);
    for (const u of b.units) {
      const t = b.track[u.id], a = b.alts![u.id]; expect(t.length).toBe(a.length * 3); expect(a.length).toBeGreaterThanOrEqual(STEPS);
      for (let i = 1; i < a.length; i++) expect(Math.hypot(t[i * 3] - t[i * 3 - 3], t[i * 3 + 1] - t[i * 3 - 2])).toBeLessThan(PLANE[u.type]!.speed * 0.25 * 1.5);
      for (const h of a) { expect(h).toBeGreaterThan(200); expect(h).toBeLessThan(7000); }
    }
  });
  it('takes only orders an aircraft can follow', () => {
    const b = raid(1, 1, 1), f = by(b, 'f0'), bo = by(b, 'b0'), d = by(b, 'd0');
    expect(skyOrder(b, f, { k: 'target', id: 'd0' })).toEqual({ k: 'target', id: 'd0' });
    expect(skyOrder(b, f, { k: 'target', id: 'b0' })).toBeNull();          // not a friend
    expect(skyOrder(b, bo, { k: 'target', id: 'd0' })).toBeNull();         // bombers do not hunt
    expect(skyOrder(b, d, { k: 'bomb' })).toBeNull();                      // nor do interceptors bomb
    expect(skyOrder(b, f, { k: 'escort', id: 'f0' })).toBeNull();
    expect(skyOrder(b, f, { k: 'move', to: [1, 1] } as unknown as Order)).toBeNull();
    expect(skyOrder(b, f, { k: 'fly', to: [NaN, 3] })).toBeNull();
    const o = skyOrder(b, f, { k: 'fly', to: [-9e9, 9e9], alt: 7 as never }) as Extract<Order, { k: 'fly' }>;
    expect(o.to[0]).toBeGreaterThan(0); expect(o.alt).toBeUndefined();
  });
  it('goes to the height it was sent to, and an evading aircraft is harder to hit', () => {
    const b = raid(2, 0, 2);
    setOrders(b, 'A', { f0: { k: 'hold', alt: 2 }, f1: { k: 'hold', alt: 0 } }); runRound(b);
    expect(by(b, 'f0').alt!).toBeGreaterThan(by(b, 'f1').alt!); expect(Math.abs(by(b, 'f0').alt! - LEVELS[2])).toBeLessThan(700);
    const c = raid(1, 0, 1), a = by(c, 'f0'), d = by(c, 'd0'), before = hitChance(a, d, 0.6, 3000); d.order = { k: 'evade' };
    expect(hitChance(a, d, 0.6, 3000)).toBeLessThan(before);
  });
  it('shows every aircraft to both sides, shot down or not, but not what the enemy was told', () => {
    let shot = 0;
    for (let s = 0; s < 12; s++) {
      const b = raid(3, 1, 3, s);
      while (!b.result) {
        for (const q of ['A', 'D'] as const) setOrders(b, q, planSky(b, q, undefined as never)); runRound(b);
        for (const side of ['A', 'D'] as const) {
          const v = wegoView(b, side); expect(v.units.length).toBe(b.units.length); expect(v.events.length).toBe(b.events.length);
          for (const u of v.units.filter((x) => x.side !== side)) { expect(u.order).toEqual({ k: 'hold' }); expect(u.msl).toBeUndefined(); }
          expect(v.orders[side === 'A' ? 'D' : 'A']).toEqual({});
          shot += v.units.filter((u) => u.side !== side && u.state === 'dead').length;
        }
      }
    }
    expect(shot).toBeGreaterThan(0);
  });
  it('has its log in every language', () => {
    const lines = new Set<string>(); for (let s = 0; s < 30; s++) { const b = play(raid(1 + (s % 3), s % 3, 1 + (s % 4), s)); b.log.forEach((l) => lines.add(l)); lines.add(b.result!.reason); }
    const say = { ko: translator(KO, ROWS), ru: translator(ru.WORDS, ru.ROWS), zh: translator(zh.WORDS, zh.ROWS) };
    for (const l of lines) for (const lang of ['ko', 'ru', 'zh'] as const) if (lang !== 'ko' || !/^R\d/.test(l)) expect(say[lang](l), `${lang}: ${l}`).not.toMatch(/[a-z]{4,}/i);
  });
});
