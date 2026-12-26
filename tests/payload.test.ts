import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { MOVE_CAP, UNIT_ORDER } from '../src/shared/data';
import { hexDistance, TILES } from '../src/shared/map';
import type { Action, GameState } from '../src/shared/types';
import { addUnit } from '../src/shared/engine/helpers';
import { loadTo } from '../src/shared/engine/battle';
import { LOAD, payload } from '../src/shared/wego/stats';
import { damage } from '../src/shared/wego/matchup';
import { createWego, runRound, setOrders } from '../src/shared/wego/sim';
import { setupTwoPlayer } from './helpers';

function act(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}

describe('bombs or fuel', () => {
  it('a full load nearby, 40% at the farthest an aircraft can fly', () => {
    expect([0, 3, 6, 9, 12, 20].map((n) => payload('bomber', n))).toEqual([1, 1, 0.8, 0.6, 0.4, 0.4]);
    expect([2, 5, 8].map((n) => payload('fighter', n))).toEqual([1, 0.7, 0.4]);
    expect(payload('tank', 9)).toBe(1);
    for (const t of ['bomber', 'fighter'] as const) expect(LOAD[t]!.far).toBe(MOVE_CAP[t]);
  });

  it('bombers from afar cost the enemy less money than bombers from next door', () => {
    const raid = (flown: number) => {
      let s = setupTwoPlayer();
      s = act(s, 'p1', { t: 'setReady', ready: true }); s = act(s, 'p2', { t: 'setReady', ready: true });
      const me = s.moveCursor!, foe = me === 'p1' ? 'p2' : 'p1';
      const target = s.tiles.findIndex((t) => (t.cities[foe] ?? 0) > 0), from = TILES[target].neighbors[0];
      for (const u of Object.values(s.units)) if (u.owner === foe) delete s.units[u.id];
      s.tiles[target].cities = { [foe]: 6 };
      const planes = [0, 1].map(() => addUnit(s, 'bomber', me, from));
      for (const u of planes) { u.moveUsed = flown; u.moveBonus = 6; }
      const before = s.players.find((p) => p.id === foe)!.pendingDevLoss;
      s = act(s, me, { t: 'move', unitIds: planes.map((u) => u.id), dest: target, raid: 'dev' });
      for (let g = 0; g < 8 && s.phase === 'mil_move'; g++) s = act(s, s.moveCursor!, { t: 'endMoveTurn' });
      return s.players.find((p) => p.id === foe)!.pendingDevLoss - before;
    };
    expect(raid(0)).toBe(12);      // two full loads would be 16: capped at 2 a city
    expect(raid(8)).toBe(10);      // 9 hexes: 60% each
  });

  it('distance to a battle counts on top of what was flown this turn', () => {
    const s = setupTwoPlayer(), a = TILES.find((t) => t.kind === 'land')!.id;
    const far = TILES.find((t) => hexDistance(a, t.id, 6) === 5)!.id, u = addUnit(s, 'bomber', 'p1', a);
    expect(loadTo(u, far)).toBe(payload('bomber', 5));
    u.moveUsed = 4;
    expect(loadTo(u, far)).toBe(payload('bomber', 9));
  });
});

describe('the unit guide', () => {
  it('agrees with what everybody knows', () => {
    const d = (a: string, b: string) => damage(a as never, b as never)!;
    expect(d('infantry', 'tank').front).toBe(0);
    expect(d('infantry', 'tank').flank).toBeGreaterThan(20);
    expect(d('tank', 'infantry').front).toBeGreaterThan(d('infantry', 'tank').front);
    expect(d('battleship', 'submarine').front).toBe(0);
    expect(d('submarine', 'battleship').front).toBeGreaterThan(20);
    expect(damage('tank', 'cruiser')).toBeNull();
    for (const a of UNIT_ORDER) for (const b of UNIT_ORDER) { const x = damage(a, b); if (x) for (const n of [x.front, x.flank]) { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(100); } }
  });

  it('matches real battles: bombers against ships at sea lose hits when they come from far', () => {
    const sea = TILES.find((t) => t.kind === 'sea')!.id;
    const hits = (load: number) => { let n = 0; for (let seed = 1; seed <= 60; seed++) {
      const b = createWego({ tile: sea, seed, attacker: 'A', defender: 'D', units: [{ id: 'x', owner: 'A', type: 'bomber', load }, { id: 'y', owner: 'A', type: 'destroyer' }, { id: 't', owner: 'D', type: 'transport' }, { id: 'v', owner: 'D', type: 'transport' }] });
      setOrders(b, 'A', { y: { k: 'hold' } }); b.visible.A = ['t', 'v']; runRound(b);
      n += b.events.filter((e) => e.a === 'x' && (e.k === 'loss' || e.k === 'kill')).length; } return n; };
    const full = hits(1), low = hits(0.4);
    expect(full).toBeGreaterThan(20);
    expect(low).toBeLessThan(full * 0.75);
  });
});
