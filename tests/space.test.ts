// Design §8: satellites, world-map fog of war, weather forecast, anti-satellite missiles.
import { describe, expect, it } from 'vitest';
import { applyAction, redactFor } from '../src/shared/engine';
import { addUnit } from '../src/shared/engine/helpers';
import { prepareAirDefense } from '../src/shared/engine/airdefense';
import { battleConditions, forecastSky } from '../src/shared/wego/conditions';
import { coverageAt, coveredBy, planOrbit, leoGround, nearestTile, observedTiles, orbitClock, satCoverage } from '../src/shared/engine/space';
import { TILES, hexDistance } from '../src/shared/map';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

function act(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}
function toPurchase(): GameState {
  let s = setupTwoPlayer();
  for (let g = 0; g < 6 && s.phase !== 'econ_purchase'; g++) for (const p of ['p1', 'p2']) if (s.phase !== 'econ_purchase') { const r = applyAction(s, p, { t: 'setReady', ready: true }); if (r.ok) s = r.state; }
  expect(s.phase).toBe('econ_purchase');
  for (const p of s.players) p.res = { dev: 500, grain: 100, iron: 100, oil: 100, uranium: 0 };
  return s;
}
/** A proven program: pad at the capital, all orbits mastered after many flights. */
function proven(s: GameState, pid: string): GameState {
  const p = s.players.find((x) => x.id === pid)!;
  p.research = [...(p.research ?? []), 'rocketry'];
  const r = { tests: 3, testOk: 3, launches: 20, launchOk: 20 };
  p.space = { pad: p.capitalTile!, unlocked: ['leo', 'meo', 'geo'], orbits: { leo: { ...r }, meo: { ...r }, geo: { ...r } } };
  s.weather = {};
  return s;
}
/** Launch until it works (rockets can fail). */
function launch(s: GameState, pid: string, kind: 'leo' | 'meo' | 'geo', tile: number): GameState {
  const n = (s.satellites ?? []).length;
  for (let k = 0; k < 6; k++) { s = act(s, pid, { t: 'launchSatellite', kind, tile }); if ((s.satellites ?? []).length > n) return s; }
  throw new Error('launch kept failing');
}
const farFrom = (s: GameState, pid: string) => TILES.findIndex((t, i) => t.kind === 'land' && !observedTiles(s, pid).has(i) && Math.abs(78 - t.y / 6) < 60);

describe('the forecast on the map', () => {
  it('is the sky a battle would be fought under in the coming military phase', () => {
    const land = TILES.filter((t) => t.kind === 'land' && t.id % 5 === 0).map((t) => t.id), skies = new Set<string>();
    for (const w of ['cloudy', 'storm', undefined] as const) for (const t of land) {
      const weather = w ? { [t]: w } : {}, seen = forecastSky({ turn: 6, phase: 'econ_purchase', weatherNext: weather }, t), real = battleConditions({ turn: 6, weather }, t).sky;
      expect(forecastSky({ turn: 5, phase: 'mil_combat', weatherNext: weather }, t)).toBe(seen);   // once the military phase began, it speaks of the next turn
      if (seen) { expect(seen).toBe(real); skies.add(seen); } else expect(w).toBeUndefined();
    }
    expect([...skies].sort()).toEqual(['fog', 'haze', 'overcast', 'rain', 'snow', 'storm']);
  });
});

describe('space (design §8)', () => {
  it('low-orbit satellites move every phase; geostationary ones stay put', () => {
    const sat = { id: 'x', owner: 'p1', kind: 'leo' as const, inc: 70, node: 10, phase: 30, launched: 0 };
    const spots = new Set<number>();
    for (let k = 0; k < 16; k++) spots.add(nearestTile(leoGround(sat, k)).tile);
    expect(spots.size).toBeGreaterThan(8);
    for (let k = 0; k < 16; k++) expect(Math.abs(leoGround(sat, k).lat)).toBeLessThanOrEqual(70.01);
    const geo = { id: 'g', owner: 'p1', kind: 'geo' as const, tile: 100, launched: 0 };
    expect(satCoverage({ turn: 1, phase: 'mil_move' }, geo)).toEqual(satCoverage({ turn: 5, phase: 'econ_purchase' }, geo));
    expect(satCoverage({ turn: 1, phase: 'mil_move' }, geo)).toEqual([100, ...TILES[100].neighbors]);
  });

  it('a low-orbit satellite is launched to pass over a chosen territory, again and again', () => {
    let s = proven(toPurchase(), 'p1');
    const target = farFrom(s, 'p1'), pad = s.players[0].space!.pad!;
    s = act(s, 'p1', { t: 'launchSatellite', kind: 'leo', tile: target });
    for (let k = 0; k < 6 && !s.satellites?.length; k++) s = act(s, 'p1', { t: 'launchSatellite', kind: 'leo', tile: target });
    const sat = s.satellites![0], plan = planOrbit('leo', target, sat.launched, pad);
    expect(sat).toMatchObject({ aim: target, inc: plan.inc });
    expect(plan.inc).toBeGreaterThanOrEqual(Math.floor(Math.abs(78 - TILES[pad].y / 6)));   // no flatter than the pad's latitude
    const seen = Array.from({ length: 16 }, (_, k) => coverageAt(sat, sat.launched + 1 + k).includes(target));
    expect(seen.filter(Boolean).length).toBeGreaterThan(0);
    for (let k = 0; k < 16; k++) expect(coverageAt(sat, sat.launched + 17 + k).includes(target)).toBe(seen[k]);
    expect(redactFor(s, 'p2').satellites![0].aim).toBeUndefined();
    expect(redactFor(s, 'p1').satellites![0].aim).toBe(target);
  });

  it('enemy forces are hidden by the fog until a satellite watches them', () => {
    let s = toPurchase();
    const far = farFrom(s, 'p1');
    expect(far).toBeGreaterThanOrEqual(0);
    const spy = addUnit(s, 'tank', 'p2', far);
    expect(redactFor(s, 'p1').units[spy.id]).toBeUndefined();
    expect(redactFor(s, 'p2').units[spy.id]).toBeDefined();
    expect(applyAction(s, 'p1', { t: 'launchSatellite', kind: 'geo', tile: far }).ok).toBe(false); // needs a mastered orbit
    s = proven(s, 'p1');
    const dev = s.players[0].res.dev;
    s = launch(s, 'p1', 'geo', far);
    expect(s.players[0].res.dev).toBeLessThan(dev);
    expect(redactFor(s, 'p1').units[spy.id]).toBeDefined();
    expect(coveredBy(s, 'p1').has(far)).toBe(true);
    // re-aim once per turn
    const geo = s.satellites![0];
    const other = TILES.findIndex((t, i) => t.kind === 'land' && i !== far && !TILES[far].neighbors.includes(i) && Math.abs(78 - t.y / 6) < 60);
    expect(applyAction(s, 'p1', { t: 'aimSatellite', satId: geo.id, tile: other }).ok).toBe(false); // already aimed at launch this turn
  });

  it('the forecast shows next turn\'s weather only under your satellites, and it comes true', () => {
    let s = toPurchase();
    s = proven(s, 'p1');
    const far = farFrom(s, 'p1');
    s = launch(s, 'p1', 'geo', far);
    for (let t = 0; t < s.tiles.length; t++) (s.weatherNext ??= {})[t] = 'storm';
    const v1 = redactFor(s, 'p1'), v2 = redactFor(s, 'p2');
    expect(Object.keys(v1.weatherNext!).map(Number).sort((a, b) => a - b)).toEqual([...coveredBy(s, 'p1')].sort((a, b) => a - b));
    expect(Object.keys(v2.weatherNext!)).toHaveLength(0);
    const forecast = structuredClone(s.weatherNext);
    prepareAirDefense(s);
    expect(s.weather).toEqual(forecast);
    expect(s.weatherNext).toBeDefined();
  });

  it('anti-satellite missiles reach passing low-orbit satellites only', () => {
    let s = toPurchase();
    s = proven(s, 'p1'); s = proven(s, 'p2');
    s = launch(s, 'p2', 'leo', 0);
    s = launch(s, 'p2', 'geo', TILES.findIndex((t) => t.kind === 'land' && Math.abs(78 - t.y / 6) < 50));
    const [leo, geo] = s.satellites!;
    const myTiles = s.tiles.map((t, i) => ((t.cities.p1 ?? 0) > 0 ? i : -1)).filter((i) => i >= 0);
    expect(applyAction(s, 'p1', { t: 'launchAsat', satId: geo.id, from: myTiles[0] }).ok).toBe(false);
    const g = nearestTile(leoGround(leo, orbitClock(s))).tile;
    const inRange = myTiles.find((t) => hexDistance(t, g) <= 6), outRange = myTiles.find((t) => hexDistance(t, g) > 6);
    if (outRange !== undefined) expect(applyAction(s, 'p1', { t: 'launchAsat', satId: leo.id, from: outRange }).ok).toBe(false);
    if (inRange !== undefined) {
      // fire until it falls (70% per shot)
      for (let k = 0; k < 10 && s.satellites!.some((x) => x.id === leo.id); k++) s = act(s, 'p1', { t: 'launchAsat', satId: leo.id, from: inRange });
      expect(s.satellites!.some((x) => x.id === leo.id)).toBe(false);
      expect(s.satellites!.some((x) => x.id === geo.id)).toBe(true);
    }
  });
});

describe('bots in space (same rules as people)', () => {
  it('a bot builds a pad, flies tests, launches, and decides only from its own fogged view', async () => {
    const { botAction } = await import('../src/shared/bot');
    const { spaceAction } = await import('../src/shared/bot/space');
    let s = toPurchase();
    const bot = s.players.find((p) => p.id === 'p2')!;
    bot.isBot = true; bot.botStyle = 'merchant'; s.turn = 6;
    const v = redactFor(s, 'p2');
    expect(spaceAction(v, v.players.find((p) => p.id === 'p2')!)).toBeNull(); // no rocketry yet
    bot.research = [...(bot.research ?? []), 'rocketry'];
    const a1 = spaceAction(redactFor(s, 'p2'), redactFor(s, 'p2').players.find((p) => p.id === 'p2')!);
    expect(a1?.t).toBe('buildLaunchPad');
    s = act(s, 'p2', a1!);
    s.weather = {};
    expect(spaceAction(redactFor(s, 'p2'), redactFor(s, 'p2').players.find((p) => p.id === 'p2')!)).toEqual({ t: 'testLaunch', orbit: 'leo' });
    s = proven(s, 'p2');
    const next = spaceAction(redactFor(s, 'p2'), redactFor(s, 'p2').players.find((p) => p.id === 'p2')!);
    expect(next?.t).toBe('launchSatellite');
    // a hidden enemy unit does not change what the bot sees
    const far = farFrom(s, 'p2');
    addUnit(s, 'tank', 'p1', far);
    expect(Object.values(redactFor(s, 'p2').units).some((u) => u.tile === far)).toBe(false);
    expect(botAction(s, 'p2')).toBeTruthy();
  });
});

describe('space program: pad, test flights, orbits in order', () => {
  it('orbits are mastered low → medium → geostationary, by test flights from a pad', () => {
    let s = toPurchase();
    const p = s.players[0];
    expect(applyAction(s, 'p1', { t: 'buildLaunchPad', tile: p.capitalTile! }).ok).toBe(false); // needs rocketry
    p.research = [...(p.research ?? []), 'rocketry'];
    expect(applyAction(s, 'p1', { t: 'testLaunch', orbit: 'leo' }).ok).toBe(false); // needs a pad
    s = act(s, 'p1', { t: 'buildLaunchPad', tile: p.capitalTile! });
    expect(applyAction(s, 'p1', { t: 'testLaunch', orbit: 'meo' }).ok).toBe(false); // low orbit first
    s = act(s, 'p1', { t: 'testLaunch', orbit: 'leo' });
    expect(applyAction(s, 'p1', { t: 'testLaunch', orbit: 'leo' }).ok).toBe(false); // one a turn
    const me = () => s.players[0];
    expect(me().space!.orbits.leo!.tests).toBe(1);
    // keep flying, a turn at a time, until low orbit is mastered
    for (let k = 0; k < 30 && !me().space!.unlocked.includes('leo'); k++) { s.turn++; s = act(s, 'p1', { t: 'testLaunch', orbit: 'leo' }); }
    expect(me().space!.unlocked).toContain('leo');
    expect(me().hasSpace).toBe(true);
  });

  it('reliability rises with flights (more from successes), with science, and storms cut it on the day', async () => {
    const { reliability, launchChance } = await import('../src/shared/engine/space');
    const s = proven(toPurchase(), 'p1');
    const p = s.players[0];
    p.space = { pad: p.capitalTile!, unlocked: [], orbits: {} };
    const r0 = reliability(p, 'leo');
    p.space.orbits.leo = { tests: 1, testOk: 0, launches: 0, launchOk: 0 };
    const rFail = reliability(p, 'leo');
    p.space.orbits.leo = { tests: 1, testOk: 1, launches: 0, launchOk: 0 };
    const rOk = reliability(p, 'leo');
    expect(rFail).toBeGreaterThan(r0);
    expect(rOk).toBeGreaterThan(rFail);
    // diminishing returns: the tenth success adds less than the first
    p.space.orbits.leo = { tests: 9, testOk: 9, launches: 0, launchOk: 0 }; const r9 = reliability(p, 'leo');
    p.space.orbits.leo = { tests: 10, testOk: 10, launches: 0, launchOk: 0 }; const r10 = reliability(p, 'leo');
    expect(r10 - r9).toBeLessThan(rOk - r0);
    expect(r10).toBeLessThan(1);
    // higher orbits start harder
    expect(reliability(p, 'geo')).toBeLessThan(reliability(p, 'leo'));
    // science helps
    const before = reliability(p, 'meo');
    p.research = [...(p.research ?? []), 'solid_rocket_motors', 'guidance_control'];
    expect(reliability(p, 'meo')).toBeGreaterThan(before);
    // weather at the pad
    const clear = launchChance(s, p, 'leo');
    s.weather = { [p.capitalTile!]: 'storm' };
    expect(launchChance(s, p, 'leo')).toBeLessThan(clear * 0.7);
  });

  it('real launches can fail and lose the satellite', () => {
    let s = toPurchase();
    const p = s.players[0];
    p.research = [...(p.research ?? []), 'rocketry'];
    p.space = { pad: p.capitalTile!, unlocked: ['leo'], orbits: { leo: { tests: 1, testOk: 1, launches: 0, launchOk: 0 } } };
    s.weather = { [p.capitalTile!]: 'storm' };
    let fails = 0;
    for (let k = 0; k < 12; k++) { const n = (s.satellites ?? []).length; s = act(s, 'p1', { t: 'launchSatellite', kind: 'leo', tile: 0 }); if ((s.satellites ?? []).length === n) fails++; s.satellites = []; }
    expect(fails).toBeGreaterThan(0);
    expect(s.players[0].space!.orbits.leo!.launches).toBe(12);
  });
});
