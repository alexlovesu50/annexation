import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { ARSENAL, missileAlarm, nationsInRange, seedAlarms } from '../src/shared/engine/arsenal';
import { ownCities } from '../src/shared/engine/helpers';
import { relationOf } from '../src/shared/engine/worldrules';
import { TILES, tilesWithin } from '../src/shared/map';
import type { GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

const P = (s: GameState, id = 'p1') => s.players.find((p) => p.id === id)!;
/** Moves all of p2's cities to one land territory `d` steps from p1's nearest city. */
function apart(d: number) {
  const s = setupTwoPlayer();
  const mine = s.tiles.map((_, t) => t).filter((t) => ownCities(s, t, 'p1') > 0);
  for (const ts of s.tiles) delete ts.cities.p2;
  const near = mine.map((t) => tilesWithin(t, d));
  const at = TILES.find((t) => t.kind === 'land' && Math.min(...near.map((m) => m.get(t.id) ?? 99)) === d)!;
  s.tiles[at.id].cities.p2 = 3;
  return s;
}

describe('developing a ballistic missile alarms the nations in its range', () => {
  it('counts range from every city territory', () => {
    const s = apart(4);
    expect(nationsInRange(s, 'p1', 3)).toEqual([]);
    expect(nationsInRange(s, 'p1', 4)).toEqual(['p2']);
    expect(nationsInRange(s, 'p1', 99)).toEqual(['p2']);
  });
  it('costs relations once for each kind, and again only for a nation that comes within range later', () => {
    const s = apart(5), r = () => relationOf(s, 'p1', 'p2'), start = r();
    P(s).research = ['rocketry', 'srbm'];
    missileAlarm(s);
    expect(r()).toBe(start);                       // too far for an SRBM
    P(s).research!.push('irbm');
    missileAlarm(s); missileAlarm(s);
    expect(r()).toBe(start - 10);
    const t = s.tiles.findIndex((_, k) => ownCities(s, k, 'p1') > 0);
    s.tiles[TILES[t].neighbors.find((n) => TILES[n].kind === 'land') ?? t].cities.p2 = 1;   // now next door
    missileAlarm(s); missileAlarm(s);
    expect(r()).toBe(start - 18);
    expect(s.news!.filter((n) => n.kind === 'missile_dev')).toHaveLength(2);
  });
  it('a finished nuclear warhead counts too, right after the test', () => {
    const s = apart(4);
    s.phase = 'econ_purchase';
    Object.assign(P(s), { hasEnrichTech: true, ready: false, warhead: { tests: 9, ok: 2 } });
    P(s).res = { dev: 500, grain: 50, iron: 50, oil: 50, uranium: 60 };
    let t = s;
    for (let k = 0; k < 30 && P(t).warhead!.ok < 3; k++) { t.turn++; const a = applyAction(t, 'p1', { t: 'testNuke' }); if (!a.ok) throw new Error(a.error); t = a.state; }
    expect(P(t).alarmed!.MRBM).toEqual(['p2']);
  });
  it('games begun before the rule are not punished for old missiles', () => {
    const s = apart(2), before = relationOf(s, 'p1', 'p2');
    delete P(s).alarmed; P(s).research = ['rocketry', 'srbm'];
    seedAlarms(s); missileAlarm(s);
    expect(relationOf(s, 'p1', 'p2')).toBe(before);
    expect(ARSENAL.map((k) => k.range)).toEqual([...ARSENAL.map((k) => k.range)].sort((a, b) => a - b));
  });
});
