import { describe, expect, it } from 'vitest';
import { addPlayer, applyAction, createGame } from '../src/shared/engine';
import { PLAYER_COLORS } from '../src/shared/data';

const BLUE = '#3b82f6', RED = '#dc2626', GREEN = '#22c55e';
const color = (s: ReturnType<typeof createGame>, id: string) => s.players.find((p) => p.id === id)!.color;

describe('nation colours', () => {
  it('the first person is blue unless they choose otherwise', () => {
    const s = createGame('g', 'p1', 'Host', 1);
    expect(color(s, 'p1')).toBe(BLUE);
    expect(new Set(PLAYER_COLORS).size).toBe(8);
  });
  it('an AI swaps, a person keeps theirs', () => {
    let s = createGame('g', 'p1', 'Host', 1);
    s = applyAction(s, 'p1', { t: 'addBot' }).state;
    addPlayer(s, 'p2', 'Ann');
    expect([color(s, 'ai1'), color(s, 'p2')]).toEqual([RED, GREEN]);
    s = applyAction(s, 'p1', { t: 'setColor', color: RED }).state;
    expect([color(s, 'p1'), color(s, 'ai1')]).toEqual([RED, BLUE]);
    expect(applyAction(s, 'p2', { t: 'setColor', color: RED }).ok).toBe(false);
    expect(applyAction(s, 'p2', { t: 'setColor', color: '#123456' }).ok).toBe(false);
    expect(new Set(s.players.map((p) => p.color)).size).toBe(3);
  });
  it('can change in the middle of a game, but not to what another person has', () => {
    let s = createGame('g', 'p1', 'Host', 1);
    s = applyAction(s, 'p1', { t: 'addBot' }).state;
    addPlayer(s, 'p2', 'Ann');
    s = applyAction(s, 'p1', { t: 'startGame' }).state;
    s = applyAction(s, 'p1', { t: 'setColor', color: RED }).state;
    expect([color(s, 'p1'), color(s, 'ai1')]).toEqual([RED, BLUE]);
    expect(s.log.at(-1)).toContain('swapped');
    expect(applyAction(s, 'p1', { t: 'setColor', color: GREEN }).ok).toBe(false);
    const lines = s.log.length;
    s = applyAction(s, 'p1', { t: 'setColor', color: RED }).state;
    expect(s.log.length).toBe(lines);
  });
});
