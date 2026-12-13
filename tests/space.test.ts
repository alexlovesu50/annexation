// Design §8: satellites, world-map fog of war, weather forecast, anti-satellite missiles.
import { describe, expect, it } from 'vitest';
import { applyAction, redactFor } from '../src/shared/engine';
import { addUnit } from '../src/shared/engine/helpers';
import { prepareAirDefense } from '../src/shared/engine/airdefense';
import { coveredBy, leoGround, nearestTile, observedTiles, orbitClock, satCoverage } from '../src/shared/engine/space';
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
const farFrom = (s: GameState, pid: string) => TILES.findIndex((t, i) => t.kind === 'land' && !observedTiles(s, pid).has(i) && Math.abs(78 - t.y / 6) < 60);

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

  it('enemy forces are hidden by the fog until a satellite watches them', () => {
    let s = toPurchase();
    const far = farFrom(s, 'p1');
    expect(far).toBeGreaterThanOrEqual(0);
    const spy = addUnit(s, 'tank', 'p2', far);
    expect(redactFor(s, 'p1').units[spy.id]).toBeUndefined();
    expect(redactFor(s, 'p2').units[spy.id]).toBeDefined();
    expect(applyAction(s, 'p1', { t: 'launchSatellite', kind: 'geo', tile: far }).ok).toBe(false); // needs the tech
    s = act(s, 'p1', { t: 'researchSpace' });
    const dev = s.players[0].res.dev;
    s = act(s, 'p1', { t: 'launchSatellite', kind: 'geo', tile: far });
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
    s = act(s, 'p1', { t: 'researchSpace' });
    const far = farFrom(s, 'p1');
    s = act(s, 'p1', { t: 'launchSatellite', kind: 'geo', tile: far });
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
    s = act(s, 'p1', { t: 'researchSpace' });
    s = act(s, 'p2', { t: 'researchSpace' });
    s = act(s, 'p2', { t: 'launchSatellite', kind: 'leo', tile: 0 });
    s = act(s, 'p2', { t: 'launchSatellite', kind: 'geo', tile: TILES.findIndex((t) => t.kind === 'land' && Math.abs(78 - t.y / 6) < 50) });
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
  it('a bot researches space, launches, and decides only from its own fogged view', async () => {
    const { botAction } = await import('../src/shared/bot');
    const { spaceAction } = await import('../src/shared/bot/space');
    let s = toPurchase();
    const bot = s.players.find((p) => p.id === 'p2')!;
    bot.isBot = true; bot.botStyle = 'merchant'; s.turn = 6;
    const v = redactFor(s, 'p2');
    expect(spaceAction(v, v.players.find((p) => p.id === 'p2')!)).toEqual({ t: 'researchSpace' });
    s = act(s, 'p2', { t: 'researchSpace' });
    const next = spaceAction(redactFor(s, 'p2'), redactFor(s, 'p2').players.find((p) => p.id === 'p2')!);
    expect(next?.t).toBe('launchSatellite');
    // a hidden enemy unit does not change what the bot sees
    const far = farFrom(s, 'p2');
    addUnit(s, 'p1', 'tank', far);
    expect(Object.values(redactFor(s, 'p2').units).some((u) => u.tile === far)).toBe(false);
    expect(botAction(s, 'p2')).toBeTruthy();
  });
});
