// Shared test setup: a two-player game advanced to the first economic phase.
import { expect } from 'vitest';
import { addPlayer, applyAction, createGame } from '../src/shared/engine';
import { TILES } from '../src/shared/map';
import type { Action, GameState, StarterKit } from '../src/shared/types';

export const smallKit: StarterKit = { name: 'test', units: { infantry: 3, tank: 1, destroyer: 1, fighter: 1 }, tier3: 2, tier2: 2, tier1: 4, res: { grain: 30, iron: 30, oil: 30, dev: 80 } };


function act(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}

function coastalLand(s: GameState, exclude: Set<number>) {
  return TILES.find((t) => t.kind === 'land' && t.cap >= 6 && !exclude.has(t.id)
    && t.neighbors.some((n) => TILES[n].kind === 'sea')
    && t.neighbors.every((n) => !exclude.has(n))
    && Object.keys(s.tiles[t.id].cities).length === 0)!.id;
}

export function setupTwoPlayer(): GameState {
  let s = createGame('g', 'p1', 'Alice', 42);
  addPlayer(s, 'p2', 'Bob');
  s = act(s, 'p1', { t: 'updateSettings', settings: { kit: smallKit } });
  s = act(s, 'p1', { t: 'startGame' });
  expect(s.phase).toBe('setup_resources');
  s = act(s, 'p1', { t: 'setReady', ready: true });
  expect(s.phase).toBe('setup_capitals');
  const used = new Set<number>();
  const c1 = coastalLand(s, used); used.add(c1);
  s = act(s, 'p1', { t: 'placeCapital', tile: c1 });
  const c2 = coastalLand(s, used); used.add(c2);
  s = act(s, 'p2', { t: 'placeCapital', tile: c2 });
  expect(s.phase).toBe('setup_cities');
  for (let guard = 0; s.phase === 'setup_cities' && guard < 50; guard++) {
    const pid = s.cityPlacementOrder[s.cityPlacementCursor % 2];
    const size = s.stacksToPlace[pid][0];
    const free = TILES.find((t) => t.kind === 'land' && t.cap >= size && Object.keys(s.tiles[t.id].cities).length === 0 && !used.has(t.id))!.id;
    used.add(free);
    s = act(s, pid, { t: 'placeCityStack', tile: free });
  }
  expect(s.phase).toBe('setup_units');
  s = act(s, 'p1', { t: 'autoPlaceUnits' });
  s = act(s, 'p2', { t: 'autoPlaceUnits' });
  expect(s.phase).toBe('econ_purchase');
  return s;
}


/** Everybody is ready with moving: on to the battles. */
export function endMoves(s: GameState): GameState {
  for (let g = 0; g < 3 && s.phase === 'mil_move'; g++) for (const p of s.players) if (s.phase === 'mil_move' && p.alive && !p.isIndependent && !s.players.find((x) => x.id === p.id)!.ready) s = act(s, p.id, { t: 'setReady', ready: true });
  return s;
}
