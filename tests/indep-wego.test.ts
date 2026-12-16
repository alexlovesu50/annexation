import { expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { TILES } from '../src/shared/map';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';
const act = (s: GameState, pid: string, a: Action) => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(a.t + ': ' + r.error); return r.state; };

it('the AI commands an independent state at once, so the player never waits on it', () => {
  let s = setupTwoPlayer();
  s = act(s, 'p1', { t: 'setReady', ready: true }); s = act(s, 'p2', { t: 'setReady', ready: true });
  const me = s.moveCursor!, foe = me === 'p1' ? 'p2' : 'p1';
  const mine = Object.values(s.units).find((u) => u.owner === me && u.type === 'infantry')!;
  const nb = TILES[mine.tile].neighbors.find((n) => TILES[n].kind === 'land')!;
  s.units[Object.values(s.units).find((u) => u.owner === foe && u.type === 'infantry')!.id].tile = nb;
  s = act(s, me, { t: 'move', unitIds: [mine.id], dest: nb });
  for (let g = 0; g < 6 && s.phase === 'mil_move'; g++) s = act(s, s.moveCursor!, { t: 'endMoveTurn' });
  s.players.find((p) => p.id === foe)!.isIndependent = true; // becomes an independent state before the fight starts
  s = act(s, me, { t: 'battlePeace', battleId: s.battles[0].id, agree: false });
  let b = s.battles[0];
  expect(b.wego).toBeTruthy();
  expect(b.controller?.[foe]).toBeUndefined();
  expect(b.wegoReady).toContain(foe);
  s = act(s, me, { t: 'wegoOrders', battleId: b.id, orders: {}, ready: true });
  b = s.battles[0];
  expect(b.wego!.round).toBe(2);                       // played at once
  if (!b.result) expect(b.wegoReady).toContain(foe);   // and the next round's orders are already in
});
