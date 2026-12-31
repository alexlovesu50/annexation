import { describe, expect, it } from 'vitest';
import { LETTERS, post } from '../src/client/mind/letters';
import { REST_EVERY, gains, sit, tallyOf, type Sitting } from '../src/client/mind/sitting';
import { afterwards } from '../src/client/mind/Mind';
import { STORY } from '../src/client/guide/chapters';
import { setupTwoPlayer } from './helpers';

const world = () => { const s = setupTwoPlayer(); s.turn = 4; return s; };
describe('one sitting at the game', () => {
  it('counts the minutes, and tells of a break only when a turn begins', () => {
    const s = world(), p = s.players[0]; let x: Sitting | null = sit(null, s, p, 0, 0);
    x = sit(x, s, p, REST_EVERY + 1, 60_000); expect(x.restTurn).toBeUndefined();   // in the middle of a turn: not now
    s.turn++; x = sit(x, s, p, 1, 120_000); expect(x.restTurn).toBe(5);
    s.turn++; x = sit(x, s, p, 1, 180_000); expect(x.restTurn).toBe(5);              // once, not every turn from now on
  });
  it('starts afresh after half an hour away, and for another game', () => {
    const s = world(), p = s.players[0], x = sit(sit(null, s, p, 0, 0), s, p, 20, 60_000);
    expect(x.mins).toBe(20); expect(sit(x, s, p, 1, 60_000 + 31 * 60_000).mins).toBe(0); s.id = 'other'; expect(sit(x, s, p, 1, 61_000).mins).toBe(0);
  });
  it('names at most three gains, all of them real, what was made before what was won', () => {
    const s = world(), p = s.players[0], from = tallyOf(s, p), x: Sitting = { game: s.id, mins: 9, at: 0, from, now: { ...from, techs: from.techs + 2, works: from.works + 1, won: from.won + 3, fought: from.fought + 3, cities: from.cities + 1 }, turn: 4, to: 7, rested: 0 };
    expect(gains(x)).toEqual([{ id: 'works', n: 1 }, { id: 'techs', n: 2 }, { id: 'cities', n: 1 }]);
    expect(gains({ ...x, now: { ...from, cities: from.cities - 4, fought: from.fought + 1 } })).toEqual([{ id: 'turns', n: 3 }]);   // a bad evening still has a true line
    expect(gains({ ...x, now: from })[0].id).toBe('peace');
  });
  it('says good night after ten and before six', () => { expect(afterwards(23)).toBe(afterwards(3)); expect(afterwards(12)).not.toBe(afterwards(23)); });
});
describe('letters from the people', () => {
  it('come every other turn, stay for the turn, and never twice in a game', () => {
    const s = world(), p = s.players[0], ids: string[] = []; let was = undefined as ReturnType<typeof post> | undefined;
    for (s.turn = 2; s.turn < 40; s.turn++) { const n = post(was ?? undefined, s, p); if (s.turn % 2) { expect(n).toBeNull(); continue; } if (!n) break; expect(post(n, s, p)).toBe(n); ids.push(n.id); was = n; if (n.id !== 'lamp') expect(s.tiles[n.tile].cities[p.id]).toBeGreaterThan(0); }
    expect(ids.length).toBeGreaterThan(2); expect(new Set(ids).size).toBe(ids.length);
  });
  it('only tell what is so', () => {
    const s = world(), p = s.players[0]; p.works = []; p.embassies = []; p.exile = undefined;
    const open = () => LETTERS.filter((l) => l.when(s, p)).map((l) => l.id);
    expect(open()).not.toContain('work'); expect(open()).not.toContain('pen'); expect(open()).not.toContain('lamp');
    p.embassies = [s.players[1].id]; expect(open()).toContain('pen');
    p.attackedBy = { [s.players[1].id]: s.turn }; expect(open()).not.toContain('supper');
  });
  it('are written in four languages, like the new scene of the opening', () => { for (const m of [...LETTERS.flatMap((l) => [l.text, l.from]), ...STORY.flatMap((x) => [x.title, x.text])]) { expect(m).toHaveLength(4); expect(new Set(m).size).toBe(4); } });
});
