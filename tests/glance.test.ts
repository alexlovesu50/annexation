import { describe, expect, it } from 'vitest';
import { glance } from '../src/shared/engine/glance';
import { setupTwoPlayer } from './helpers';

describe('a room in the list on the home screen', () => {
  const s = setupTwoPlayer();
  it('names every nation, the reader first, with the land each holds', () => {
    const g = glance(s, 'p2');
    expect(g.nations.map((n) => n.name)).toEqual(['Bob', 'Alice']);
    expect(g.nations[0].you).toBe(true);
    expect(g.nations.every((n) => n.lands > 0)).toBe(true);
    expect(g.name).toBe('Bob');
  });
  it('says when the game waits for you, and only then', () => {
    const with_ = (x: object, ready = false) => glance({ ...s, ...x, players: s.players.map((p) => ({ ...p, ready })) }, 'p1').due;
    expect(with_({ phase: 'econ_purchase' })).toBe(true);
    expect(with_({ phase: 'econ_purchase' }, true)).toBe(false);
    expect(with_({ phase: 'mil_move', moveCursor: 'p1' }, true)).toBe(true);
    expect(with_({ phase: 'mil_move', moveCursor: 'p2' })).toBe(false);
    expect(with_({ phase: 'lobby' })).toBe(false);
    expect(with_({ phase: 'gameover' })).toBe(false);
  });
  it('tells nothing that the map would hide', () => {
    expect(JSON.stringify(glance(s, 'p1'))).not.toMatch(/units|"res"|token/);
  });
});
