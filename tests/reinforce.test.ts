import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { TILES } from '../src/shared/map';
import type { Action, GameState } from '../src/shared/types';
import { addUnit } from '../src/shared/engine/helpers';
import { REINFORCE_MAX, reinforceCandidates } from '../src/shared/engine/battle';
import { setupTwoPlayer } from './helpers';

function act(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}

/** Two nations fighting a WEGO land battle. */
function battle() {
  let s = setupTwoPlayer();
  s = act(s, 'p1', { t: 'setReady', ready: true }); s = act(s, 'p2', { t: 'setReady', ready: true });
  const mine = Object.values(s.units).find((u) => u.owner === s.moveCursor && u.type === 'infantry')!;
  const enemyId = s.moveCursor === 'p1' ? 'p2' : 'p1';
  const nb = TILES[mine.tile].neighbors.find((n) => TILES[n].kind === 'land')!;
  const theirs = Object.values(s.units).find((u) => u.owner === enemyId && u.type === 'infantry')!;
  s.units[theirs.id].tile = nb;
  s = act(s, mine.owner, { t: 'move', unitIds: [mine.id], dest: nb });
  for (let g = 0; g < 6 && s.phase === 'mil_move'; g++) s = act(s, s.moveCursor!, { t: 'endMoveTurn' });
  s = act(s, s.battles[0].attacker, { t: 'battlePeace', battleId: s.battles[0].id, agree: false });
  return s;
}

describe('reinforcing a battle mid-fight', () => {
  it('troops next door march in at their edge; artillery fires in from home', () => {
    let s = battle();
    const b = s.battles[0];
    expect(b.stage).toBe('fight');
    const from = TILES[b.tile].neighbors.find((n) => TILES[n].kind === 'land')!;
    const tank = addUnit(s, 'tank', b.defender, from), gun = addUnit(s, 'artillery', b.defender, from);
    const ids = reinforceCandidates(s, b, b.defender).map((u) => u.id);
    expect(ids).toEqual(expect.arrayContaining([tank.id, gun.id]));
    expect(reinforceCandidates(s, b, b.attacker).some((u) => u.id === tank.id)).toBe(false); // only your own
    s = act(s, b.defender, { t: 'wegoReinforce', battleId: b.id, unitIds: [tank.id, gun.id] });
    const b2 = s.battles[0];
    expect(s.units[tank.id].tile).toBe(b.tile);              // marched in
    expect(b2.force[b.defender]).toContain(tank.id);
    expect(s.units[gun.id].tile).toBe(from);                 // fires from next door
    expect(b2.support?.some((x) => x.id === gun.id && x.side === 'D')).toBe(true);
    expect(b2.wego!.units.filter((u) => [tank.id, gun.id].includes(u.id)).every((u) => u.side === 'D')).toBe(true);
    expect(b2.reinforced?.D).toBe(2);
    // the same units cannot be sent twice, and there is a cap
    expect(applyAction(s, b.defender, { t: 'wegoReinforce', battleId: b.id, unitIds: [tank.id] }).ok).toBe(false);
    const more = Array.from({ length: REINFORCE_MAX }, () => addUnit(s, 'infantry', b.defender, from).id);
    expect(applyAction(s, b.defender, { t: 'wegoReinforce', battleId: b.id, unitIds: more }).ok).toBe(false);
    // a nation not in the battle uses support, not reinforcement
    expect(applyAction(s, 'p3', { t: 'wegoReinforce', battleId: b.id, unitIds: [more[0]] }).ok).toBe(false);
  });

  it('reinforcements fight to the end: the battle still resolves and frees them', () => {
    let s = battle();
    const b = s.battles[0];
    const from = TILES[b.tile].neighbors.find((n) => TILES[n].kind === 'land')!;
    const inf = addUnit(s, 'infantry', b.attacker, from);
    s = act(s, b.attacker, { t: 'wegoReinforce', battleId: b.id, unitIds: [inf.id] });
    for (let r = 0; r < 14 && s.battles[0]?.stage === 'fight' && !s.battles[0].result; r++) {
      s = act(s, b.attacker, { t: 'wegoOrders', battleId: b.id, orders: {}, ready: true });
      if (s.battles[0]?.stage === 'fight' && !s.battles[0].result) s = act(s, b.defender, { t: 'wegoOrders', battleId: b.id, orders: {}, ready: true });
    }
    expect(s.battles[0].result).toBeTruthy();
    if (s.units[inf.id]) expect(s.units[inf.id].battle).toBeUndefined();
  });
});
