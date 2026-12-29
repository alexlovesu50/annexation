import { describe, expect, it } from 'vitest';
import { researchTurn } from '../src/shared/engine/finance';
import { canResearch } from '../src/shared/tech';
import { applyAction, createGame, tick } from '../src/shared/engine';
import { botAction } from '../src/shared/bot';
import { STARTER_KITS } from '../src/shared/data';
import { TILES } from '../src/shared/map';
import { airRoute, bearing, distKm } from '../src/shared/engine/airdefense';
import { canKill } from '../src/shared/engine/tactical';
import { addUnit } from '../src/shared/engine/helpers';
import type { Action, GameState, TPiece } from '../src/shared/types';

function must(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}

/** Two AI nations played until the first military movement phase. */
function toMilitary(seed: number) {
  let s = createGame('g', 'p1', 'Host', seed);
  s.players[0].isBot = true;
  s = must(s, 'p1', { t: 'addBot' });
  s = must(s, 'p1', { t: 'updateSettings', settings: { kit: structuredClone(STARTER_KITS[0]) } });
  s = must(s, 'p1', { t: 'startGame' });
  for (let i = 0; i < 20000 && s.phase !== 'mil_move'; i++) {
    for (const p of s.players) {
      if (!p.isBot) continue;
      const a = botAction(s, p.id);
      if (!a) continue;
      const r = applyAction(s, p.id, a);
      if (r.ok) { s = r.state; break; }
    }
  }
  expect(s.phase).toBe('mil_move');
  return s;
}

/** Defender ai1 with a strong air defense around its capital; attacker p1 gets a bomber strike lined up. */
function defendedScenario(seed: number, policy: 'free' | 'tight' | 'hold' = 'tight') {
  const s = structuredClone(toMilitary(seed));
  const def = s.players.find((p) => p.id === 'ai1')!;
  const att = s.players.find((p) => p.id === 'p1')!;
  const cap = def.capitalTile!;
  def.tech = { radar: 3, sam: 3, avionics: 1 };
  def.airPolicy = policy;
  s.tiles[cap].radars = [{ id: 'r1', owner: def.id, facing: 0, emitting: true }];
  s.tiles[cap].airbases = { [def.id]: 1 };
  for (let i = 0; i < 3; i++) { const u = addUnit(s, 'sam', def.id, cap); u.salvos = 4; }
  addUnit(s, 'fighter', def.id, cap);
  addUnit(s, 'aaa', def.id, cap);
  // launch the strike from a tile three steps away
  let from = cap;
  for (let k = 0; k < 3; k++) from = TILES[from].neighbors.find((n) => !airRoute(n, cap).length || airRoute(n, cap).length > k) ?? from;
  const planes = [addUnit(s, 'bomber', att.id, from), addUnit(s, 'bomber', att.id, from), addUnit(s, 'fighter', att.id, from)];
  s.moveCursor = att.id;
  s.movesThisTurn = 0;
  att.res.oil = 50;
  return { s, cap, planes, from };
}

const me = (s: GameState) => s.players.find((x) => x.id === 'p1')!;

describe('air defense', () => {
  it('measures distance and bearing on the globe', () => {
    const t = TILES.findIndex((x) => x.kind === 'land');
    expect(distKm(t, t)).toBe(0);
    for (const n of TILES[t].neighbors) {
      const d = distKm(t, n);
      expect(d).toBeGreaterThan(10);
      expect(d).toBeLessThan(3000);
      expect(bearing(t, n)).toBeGreaterThanOrEqual(0);
      expect(bearing(t, n)).toBeLessThan(360);
    }
    expect(airRoute(t, t)).toEqual([]);
    expect(airRoute(t, TILES[t].neighbors[0])).toEqual([TILES[t].neighbors[0]]);
  });

  it('only fighters, AA units and escort ships can kill aircraft on the board', () => {
    const fighter: TPiece = { id: 'f', type: 'fighter', side: 'D', owner: 'b', r: 3, c: 3 };
    const board = Array(64).fill(undefined);
    for (const type of ['infantry', 'tank', 'artillery', 'mech', 'bomber'] as const) {
      expect(canKill(board, { id: 'x', type, side: 'A', owner: 'a', r: 2, c: 2 }, fighter)).toBe(false);
    }
    for (const type of ['fighter', 'sam', 'aaa', 'destroyer'] as const) {
      expect(canKill(board, { id: 'x', type, side: 'A', owner: 'a', r: 2, c: 2 }, fighter)).toBe(true);
    }
    const inf: TPiece = { id: 'i', type: 'infantry', side: 'D', owner: 'b', r: 3, c: 3 };
    expect(canKill(board, { id: 'x', type: 'sam', side: 'A', owner: 'a', r: 2, c: 2 }, inf)).toBe(false);
  });

  it('detects, intercepts and shoots down raiders flying into a defended capital', () => {
    let detected = 0, kills = 0, samShots = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { s, cap, planes } = defendedScenario(3);
      s.rngState = seed * 7919;
      const after = must(s, 'p1', { t: 'move', unitIds: planes.map((u) => u.id), dest: cap });
      const ev = (after.airEvents ?? []).filter((e) => e.attacker === 'p1');
      if (ev.some((e) => e.kind === 'detect')) detected++;
      samShots += ev.filter((e) => e.kind === 'sam').length;
      kills += planes.filter((u) => !after.units[u.id]).length;
    }
    expect(detected).toBeGreaterThanOrEqual(10);
    expect(samShots).toBeGreaterThan(0);
    expect(kills).toBeGreaterThan(0);
  });

  it('a nation on hold does not engage', () => {
    const { s, cap, planes } = defendedScenario(3, 'hold');
    const after = must(s, 'p1', { t: 'move', unitIds: planes.map((u) => u.id), dest: cap });
    expect((after.airEvents ?? []).length).toBe(0);
    expect(planes.every((u) => after.units[u.id])).toBe(true);
  });

  it('needs the research before SAMs and radars can be built', () => {
    let s = toMilitary(5);
    s = structuredClone(s);
    s.phase = 'econ_purchase';
    const p = s.players.find((x) => x.id === 'p1')!;
    p.res = { dev: 200, grain: 50, iron: 50, oil: 50, uranium: 0 };
    p.research = []; p.projects = []; p.tech = {};
    const city = s.tiles.findIndex((t, i) => (t.cities.p1 ?? 0) > 0 && TILES[i].kind === 'land');
    s.tiles[city].placedThisTurn = 0;
    expect(applyAction(s, 'p1', { t: 'buy', item: 'sam', tile: city }).ok).toBe(false);
    expect(applyAction(s, 'p1', { t: 'buy', item: 'radar', tile: city }).ok).toBe(false);
    // military technology takes a laboratory like any other, and its steps come in order
    expect(applyAction(s, 'p1', { t: 'research', tech: 'radar_1' }).ok).toBe(false);          // electromagnetism first
    Object.assign(me(s), { research: ['electromagnetism', 'radio', 'rocketry'], projects: [], tech: {} });
    expect(applyAction(s, 'p1', { t: 'research', tech: 'radar_2' }).ok).toBe(false);
    s = must(must(s, 'p1', { t: 'research', tech: 'radar_1' }), 'p1', { t: 'research', tech: 'sam_1' });
    expect(applyAction(s, 'p1', { t: 'buy', item: 'radar', tile: city }).ok).toBe(false);     // still in the laboratory
    for (let i = 0; i < 20 && me(s).projects!.length; i++) { s.turn++; researchTurn(s); }
    expect(me(s).tech).toMatchObject({ radar: 1, sam: 1 });
    expect(canResearch(me(s), 'radar_2')).toBe(true);
    s = must(s, 'p1', { t: 'buy', item: 'radar', tile: city, facing: 90 });
    s = must(s, 'p1', { t: 'buy', item: 'airbase', tile: city });
    expect(s.tiles[city].radars?.[0].facing).toBe(90);
    // search mode: the beam turns all the way round
    const rid = s.tiles[city].radars![0].id;
    expect(applyAction(s, 'p1', { t: 'setRadar', tile: city, radarId: rid, mode: 'spin' as never }).ok).toBe(false);
    s = must(s, 'p1', { t: 'setRadar', tile: city, radarId: rid, mode: 'search' });
    expect(s.tiles[city].radars?.[0].mode).toBe('search');
    expect(s.tiles[city].airbases?.p1).toBe(1);
    expect(s.players.find((x) => x.id === 'p1')!.tech).toEqual({ radar: 1, sam: 1 });
  });
});

describe('facility strikes', () => {
  it('bombers can aim at an oil well instead of the cities', () => {
    const { s, cap, planes } = defendedScenario(4, 'hold');
    s.tiles[cap].sources.oil = 2;
    for (const u of Object.values(s.units).filter((x) => x.owner === 'ai1' && x.type === 'fighter').sort((a, b) => Number(b.tile === cap) - Number(a.tile === cap)).slice(1)) delete s.units[u.id];   // a single interceptor
    expect(applyAction(s, 'p1', { t: 'move', unitIds: planes.map((u) => u.id), dest: cap, raid: 'iron' }).ok).toBe(false); // no mine there
    // bombers without escort: the interceptor downs one, the other gets through
    let after = must(s, 'p1', { t: 'move', unitIds: planes.slice(0, 2).map((u) => u.id), dest: cap, raid: 'oil' });
    expect(after.raids.at(-1)?.target).toBe('oil');
    // end the movement step: the raid resolves before battles
    for (let g = 0; g < 8 && after.phase === 'mil_move'; g++) after = must(after, after.moveCursor!, { t: 'endMoveTurn' });
    expect(after.tiles[cap].sources.oil).toBeLessThan(2);
    expect(after.log.some((l) => /destroyed \d oil well/.test(l))).toBe(true);
    expect(after.players.find((p) => p.id === 'ai1')!.attackedBy?.p1).toBe(after.turn);   // a trading neutral may now strike back
  });

  it('an escorted raid is fought out in the sky, and only bombers that get through bomb', () => {
    let bombed = 0, beaten = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const { s, cap, planes } = defendedScenario(4, 'hold');
      s.tiles[cap].sources.oil = 2; s.rngState = seed * 7919;
      const guns = Object.values(s.units).filter((x) => x.owner === 'ai1' && x.type === 'fighter').sort((a, b) => Number(b.tile === cap) - Number(a.tile === cap));
      for (const u of guns.slice(1)) delete s.units[u.id];
      for (let k = 0; k < (seed % 2 ? 4 : 0); k++) addUnit(s, 'fighter', 'ai1', cap);
      let after = must(s, 'p1', { t: 'move', unitIds: planes.map((u) => u.id), dest: cap, raid: 'oil' }), now = 1_000_000;
      for (let g = 0; g < 8 && after.phase === 'mil_move'; g++) after = must(after, after.moveCursor!, { t: 'endMoveTurn' });
      const id = after.battles.find((b) => b.domain === 'air')?.id; if (!id) continue;
      expect(after.battles.find((b) => b.id === id)!.wego?.sky).toBe(true);
      let last = after.battles.find((b) => b.id === id)!;
      for (let k = 0; k < 60 && last.stage !== 'done'; k++) { after = tick(after, (now += 40_000)) ?? after; last = after.battles.find((b) => b.id === id) ?? last; if (!after.battles.some((b) => b.id === id)) break; }
      const through = last.wego!.units.filter((u) => u.through).length;
      if (through) { bombed++; expect(after.tiles[cap].sources.oil, 'bombed').toBeLessThan(2); } else { beaten++; expect(after.tiles[cap].sources.oil, 'beaten off').toBe(2); }
    }
    expect(bombed).toBeGreaterThan(0); expect(beaten).toBeGreaterThan(0);
  });
});
