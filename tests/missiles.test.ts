import { describe, expect, it } from 'vitest';
import { applyAction, redactFor } from '../src/shared/engine';
import type { Action, GameState } from '../src/shared/types';
import { addUnit } from '../src/shared/engine/helpers';
import { MISSILES, samIntercept, samVsMissile, underAttack } from '../src/shared/engine/missiles';
import { TILES, hexDistance } from '../src/shared/map';
import { setupTwoPlayer } from './helpers';

function act(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}
const cityTile = (s: GameState, pid: string) => s.tiles.findIndex((t) => (t.cities[pid] ?? 0) > 0);

describe('ballistic missiles', () => {
  it('need research, are built on a city territory and fired at enemy troops in range', () => {
    let s = setupTwoPlayer();
    expect(s.phase).toBe('econ_purchase');
    const home = s.players[0].capitalTile!;
    expect(applyAction(s, 'p1', { t: 'buyMissile', tile: home, kind: 'SRBM' }).ok).toBe(false);   // not researched
    s.players[0].research = ['rocketry', 'srbm', 'solid_rocket_motors', 'irbm', 'guided_missiles', 'computing', 'guidance_control', 'icbm'];
    s.players[0].res.dev = 200; s.players[0].res.iron = 50; s.players[0].res.oil = 50;
    expect(applyAction(s, 'p1', { t: 'buyMissile', tile: s.players[1].capitalTile!, kind: 'SRBM' }).ok).toBe(false); // not your city
    s = act(s, 'p1', { t: 'buyMissile', tile: home, kind: 'ICBM' });
    const id = Object.keys(s.missiles!)[0];
    expect(s.missiles![id]).toMatchObject({ owner: 'p1', kind: 'ICBM', tile: home });
    expect(redactFor(s, 'p2').missiles?.[id]).toBeUndefined();   // the enemy does not see it from afar
    // to the military phase, on p1's move
    s = act(s, 'p1', { t: 'setReady', ready: true }); s = act(s, 'p2', { t: 'setReady', ready: true });
    for (let g = 0; g < 4 && s.phase === 'mil_move' && s.moveCursor !== 'p1'; g++) s = act(s, s.moveCursor!, { t: 'endMoveTurn' });
    expect(s.phase).toBe('mil_move');
    const target = s.players[1].capitalTile!;
    expect(hexDistance(home, target, 99)).toBeGreaterThan(MISSILES.SRBM.range);
    const tank = addUnit(s, 'tank', 'p2', target);
    const before = Object.values(s.units).filter((u) => u.owner === 'p2' && u.tile === target).length;
    s = act(s, 'p1', { t: 'fireMissile', missileId: id, target, aim: 'units' });
    expect(s.missiles![id]).toBeUndefined();
    const ev = s.missileEvents!.at(-1)!;
    expect(ev).toMatchObject({ from: home, to: target, owner: 'p1', victim: 'p2', kind: 'ICBM' });
    if (ev.result !== 'intercepted') expect(Object.values(s.units).filter((u) => u.owner === 'p2' && u.tile === target).length).toBe(before - 2);
    void tank;
    // nothing to shoot at at home, and the missile is gone
    expect(applyAction(s, 'p1', { t: 'fireMissile', missileId: id, target, aim: 'units' }).ok).toBe(false);
  });

  it('short-range missiles cannot reach far targets', () => {
    let s = setupTwoPlayer();
    const home = s.players[0].capitalTile!;
    s.players[0].research = ['rocketry', 'srbm'];
    s.players[0].res.dev = 100;
    s = act(s, 'p1', { t: 'buyMissile', tile: home, kind: 'SRBM' });
    const id = Object.keys(s.missiles!)[0];
    s = act(s, 'p1', { t: 'setReady', ready: true }); s = act(s, 'p2', { t: 'setReady', ready: true });
    for (let g = 0; g < 4 && s.phase === 'mil_move' && s.moveCursor !== 'p1'; g++) s = act(s, s.moveCursor!, { t: 'endMoveTurn' });
    const far = s.players[1].capitalTile!;
    expect(applyAction(s, 'p1', { t: 'fireMissile', missileId: id, target: far, aim: 'units' }).ok).toBe(false);
    expect(cityTile(s, 'p1')).toBeGreaterThanOrEqual(0);
  });
});

describe('batteries against missiles', () => {
  const setup = (tier: number, research: string[] = []) => {
    const s = setupTwoPlayer(), p = s.players[1], home = p.capitalTile!;
    for (const u of Object.values(s.units)) if (u.type === 'sam') delete s.units[u.id];
    p.tech = { ...p.tech, sam: tier } as typeof p.tech; p.research = research as typeof p.research;
    return { s, p, home };
  };
  const rate = (tier: number, kind: 'SRBM' | 'ICBM', nuclear: boolean, away = 0, research: string[] = []) => {
    let hit = 0;
    for (let i = 0; i < 60; i++) {
      const { s, home } = setup(tier, research);
      let at = home; for (let k = 0; k < away; k++) at = TILES[at].neighbors.find((n) => hexDistance(n, home, 9) === k + 1)!;
      addUnit(s, 'sam', 'p2', at); s.rngState = 1000 + i * 7919;
      if (samIntercept(s, ['p2'], home, kind, nuclear)) hit++;
    }
    return hit / 60;
  };
  it('get better with every tier, and ICBMs need THAAD with Hit-to-Kill', () => {
    const at = (tier: number, kind: 'SRBM' | 'MRBM' | 'IRBM' | 'ICBM', r: string[] = []) => samVsMissile(setup(tier, r).p, kind);
    expect([1, 2, 3].map((t) => at(t, 'SRBM'))).toEqual([0.25, 0.5, 0.55]);
    expect([1, 2, 3].map((t) => at(t, 'IRBM'))).toEqual([0, 0.15, 0.4]);
    expect(at(2, 'ICBM', ['hit_to_kill'])).toBe(0);
    expect(at(3, 'ICBM')).toBe(0);
    expect(at(3, 'ICBM', ['hit_to_kill'])).toBe(0.2);
    expect(at(1, 'SRBM', ['guided_missiles'])).toBeCloseTo(0.35);
    expect(at(1, 'IRBM', ['guided_missiles'])).toBe(0);
  });
  it('only THAAD stops nuclear warheads, and it covers two territories', () => {
    expect(rate(2, 'SRBM', true)).toBe(0);
    expect(rate(3, 'SRBM', true)).toBeGreaterThan(0.3);
    expect(rate(3, 'SRBM', true, 2)).toBeGreaterThan(0.3);
    expect(rate(2, 'SRBM', false, 2)).toBe(0);
    expect(rate(2, 'SRBM', false, 1)).toBeGreaterThan(0.25);
  });
  it('spend a salvo each, two batteries at most, and defend whoever stands where it lands', () => {
    const { s, home } = setup(1);
    const sams = [0, 1, 2].map(() => addUnit(s, 'sam', 'p2', home));
    for (let i = 0; i < 5; i++) samIntercept(s, ['p2'], home, 'SRBM');
    const spent = sams.reduce((a, u) => a + 4 - (s.units[u.id].salvos ?? 4), 0);
    expect(spent).toBeGreaterThanOrEqual(5); expect(spent).toBeLessThanOrEqual(10);
    expect(underAttack(s, 'p1', home)).toContain('p2');
    expect(underAttack(s, 'p2', home)).not.toContain('p2');
  });
});
