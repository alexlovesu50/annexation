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

it('auto battle: the AI gives a player\'s orders, and rounds play on the server clock', async () => {
  const { tick } = await import('../src/shared/engine');
  let s = setupTwoPlayer();
  s = act(s, 'p1', { t: 'setReady', ready: true }); s = act(s, 'p2', { t: 'setReady', ready: true });
  const me = s.moveCursor!, foe = me === 'p1' ? 'p2' : 'p1';
  const mine = Object.values(s.units).find((u) => u.owner === me && u.type === 'infantry')!;
  const nb = TILES[mine.tile].neighbors.find((n) => TILES[n].kind === 'land')!;
  s.units[Object.values(s.units).find((u) => u.owner === foe && u.type === 'infantry')!.id].tile = nb;
  s = act(s, me, { t: 'move', unitIds: [mine.id], dest: nb });
  for (let g = 0; g < 6 && s.phase === 'mil_move'; g++) s = act(s, s.moveCursor!, { t: 'endMoveTurn' });
  s = act(s, me, { t: 'battlePeace', battleId: s.battles[0].id, agree: false });
  const id = s.battles[0].id;
  s = act(s, foe, { t: 'wegoOrders', battleId: id, orders: {}, ready: true });
  s = act(s, me, { t: 'wegoAuto', battleId: id, on: true });
  expect(s.battles[0].wego!.round).toBe(2);             // both in: played at once
  s = act(s, foe, { t: 'wegoAuto', battleId: id, on: true });
  const b = s.battles.find((x) => x.id === id)!;
  if (b.result) return;
  expect(b.wego!.round).toBe(3);                         // the other side handed over too: played at once
  expect(b.wegoReady).toEqual(expect.arrayContaining([me, foe]));
  const t0 = 1_000_000;
  s = tick(s, t0) ?? s;
  expect(s.battles.find((x) => x.id === id)!.wego!.round).toBe(3);
  s = tick(s, t0 + 13_000) ?? s;
  const after = s.battles.find((x) => x.id === id)!;
  if (!after.result) expect(after.wego!.round).toBe(4);  // the next round waited for the replay pause, then played
});
