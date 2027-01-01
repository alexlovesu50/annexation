import { describe, expect, it } from 'vitest';
import { applyAction, createGame } from '../src/shared/engine';
import { botAction } from '../src/shared/bot';
import { MOVE_CAP, RADAR_RANGE_KM, STARTER_KITS, TECH_MAX } from '../src/shared/data';
import { TILES, isSea } from '../src/shared/map';
import { addUnit, reachLeft } from '../src/shared/engine/helpers';
import { samCeilingKm, samCovers, samReachKm } from '../src/shared/engine/airdefense';
import { eezClaimants, lanePath, laneRisk, marineOf, maritimeTurn, PIRATE_WATERS, piracyAt } from '../src/shared/engine/maritime';
import { findPath } from '../src/shared/engine/military';
import type { Action, GameState } from '../src/shared/types';

function must(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}
function play(seed: number, until: GameState['phase']) {
  let s = createGame('g', 'p1', 'Host', seed);
  s.players[0].isBot = true;
  s = must(s, 'p1', { t: 'addBot' });
  s = must(s, 'p1', { t: 'updateSettings', settings: { kit: structuredClone(STARTER_KITS[0]) } });
  s = must(s, 'p1', { t: 'startGame' });
  for (let i = 0; i < 20000 && s.phase !== until; i++) {
    for (const p of s.players) {
      if (!p.isBot) continue;
      const a = botAction(s, p.id);
      if (!a) continue;
      const r = applyAction(s, p.id, a);
      if (r.ok) { s = r.state; break; }
    }
  }
  expect(s.phase).toBe(until);
  return s;
}

describe('radar and SAM technology', () => {
  it('radar reaches 1000 km at its last tier', () => {
    expect(TECH_MAX.radar).toBe(5);
    expect(RADAR_RANGE_KM[5]).toBe(1000);
  });
  it('launch vehicles and control raise SAM reach and ceiling up to low orbit', () => {
    const p = { tech: { sam: 3 }, research: [] as string[] } as never as Parameters<typeof samReachKm>[0];
    const base = samReachKm(p), c0 = samCeilingKm(p);
    (p.research as string[]).push('solid_rocket_motors', 'guidance_control');
    expect(samReachKm(p)).toBe(base + 500);
    expect(samCeilingKm(p)).toBe(100);
    (p.research as string[]).push('hit_to_kill');
    expect(samCeilingKm(p)).toBeGreaterThan(400);
    expect(c0).toBeLessThan(40);
    const t = TILES.find((x) => x.kind === 'land')!.id;
    expect(samCovers(p, t, t)).toBe(true);
  });
});

describe('movement per turn', () => {
  it('oil cannot push a unit past what it can cover in a quarter', () => {
    const s = play(3, 'mil_move');
    const me = 'p1' as string;
    s.players.find((p) => p.id === me)!.res.oil = 999;
    const inf = Object.values(s.units).find((u) => u.owner === me && u.type === 'infantry' && !u.moveUsed && u.stance !== 'entrenched')!;
    expect(reachLeft(inf)).toBe(MOVE_CAP.infantry);
    // a land tile farther than the cap by land
    const far = TILES.find((t) => { const p = t.kind === 'land' ? findPath(s, inf, t.id) : null; return p && !p.unloadAll && p.cost > MOVE_CAP.infantry; });
    expect(far).toBeTruthy();
    const r = applyAction(s, me, { t: 'move', unitIds: [inf.id], dest: far!.id });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/at most/);
  });
});

describe('the seas', () => {
  it('seas hold fish and oil; land holds none', () => {
    const seas = TILES.filter((t) => t.kind === 'sea');
    expect(seas.some((t) => marineOf(t.id).oil > 0)).toBe(true);
    expect(seas.filter((t) => marineOf(t.id).fish > 0).length).toBeGreaterThan(50);
    expect(marineOf(TILES.find((t) => t.kind === 'land')!.id)).toEqual({ fish: 0, oil: 0 });
  });

  it('EEZ claims, a fishing fleet in your own waters, and disputes', () => {
    const s = play(5, 'econ_purchase');
    const me = s.players.find((p) => !p.isIndependent && p.alive)!;
    me.res.dev = 500; me.res.iron = 50; me.res.oil = 50;
    const mine = TILES.filter((t) => isSea(t.id) && eezClaimants(s, t.id).includes(me.id) && marineOf(t.id).fish > 0);
    expect(mine.length).toBeGreaterThan(0);
    const t = mine[0].id;
    const s2 = must(s, me.id, { t: 'buildMarine', tile: t, kind: 'fishery' });
    expect(s2.tiles[t].marine).toEqual([{ owner: me.id, kind: 'fishery' }]);
    const grain = s2.players.find((p) => p.id === me.id)!.res.grain;
    maritimeTurn(s2);
    expect(s2.players.find((p) => p.id === me.id)!.res.grain).toBe(grain + 2);
    // someone else's waters are closed to us
    const theirs = TILES.find((x) => isSea(x.id) && eezClaimants(s, x.id).length && !eezClaimants(s, x.id).includes(me.id) && marineOf(x.id).fish > 0);
    if (theirs) expect(applyAction(s, me.id, { t: 'buildMarine', tile: theirs.id, kind: 'fishery' }).ok).toBe(false);
  });

  it('a sea lane earns income, pirates threaten it and escorts cut the risk', () => {
    const s = play(7, 'econ_purchase');
    const [a, b] = s.players.filter((p) => !p.isIndependent && p.alive);
    a.res.dev = 500; a.res.iron = 50;
    const path = lanePath(s, a.id, b.id);
    expect(path && path.length).toBeTruthy();
    const s2 = must(s, a.id, { t: 'establishLane', to: b.id });
    const lane = s2.players.find((p) => p.id === a.id)!.lanes![0];
    expect(lane.to).toBe(b.id);
    // put heavy piracy on the route, then escort it
    const t = lane.path[0];
    for (const u of Object.values(s2.units)) if (lane.path.includes(u.tile)) delete s2.units[u.id];
    s2.piracy = { [t]: 0.8 };
    const open = laneRisk(s2, a.id, lane);
    expect(open).toBeGreaterThan(0.2);
    addUnit(s2, 'destroyer', a.id, t);
    expect(laneRisk(s2, a.id, lane)).toBeLessThan(open / 2);
  });

  it('patrols drive pirates out; unwatched hot spots grow', () => {
    const s = play(9, 'econ_purchase');
    const hot = TILES.find((t) => PIRATE_WATERS[t.id])!.id;
    const before = piracyAt(s, hot);
    maritimeTurn(s);
    expect(piracyAt(s, hot)).toBeGreaterThan(before);
    addUnit(s, 'cruiser', s.players.find((p) => !p.isIndependent)!.id, hot);
    const high = piracyAt(s, hot);
    maritimeTurn(s);
    expect(piracyAt(s, hot)).toBeLessThan(high);
  });
});
