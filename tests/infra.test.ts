// Infrastructure: money and iron put into a territory make room for more cities.
import { describe, expect, it } from 'vitest';
import { addPlayer, applyAction, createGame } from '../src/shared/engine';
import { siteOf, siteTime } from '../src/client/sites';
import { INFRA_COSTS, INFRA_MAX, cityCost, infraRoom } from '../src/shared/data';
import { cityCap, totalCities } from '../src/shared/engine/helpers';
import { detonate } from '../src/shared/engine/nukes';
import { TILES } from '../src/shared/map';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

const must = (s: GameState, a: Action) => { const r = applyAction(s, 'p1', a); if (!r.ok) throw new Error(r.error); return r.state; };
/** p1's own territory, filled to the brim, with money to spend. */
function full() {
  const s = setupTwoPlayer(), tile = s.tiles.findIndex((t) => (t.cities.p1 ?? 0) > 0);
  s.tiles[tile].cities.p1 = TILES[tile].cap; s.tiles[tile].placedThisTurn = 0;
  const p = s.players.find((x) => x.id === 'p1')!; Object.assign(p.res, { dev: 500, grain: 200, iron: 200, oil: 200 });
  return { s, tile };
}

describe('infrastructure', () => {
  it('makes room for more cities, level by level, up to the last', () => {
    let { s, tile } = full(); const base = TILES[tile].cap, city: Action = { t: 'buy', item: 'city', tile, via: tile };
    expect(applyAction(s, 'p1', city)).toMatchObject({ ok: false, error: expect.stringContaining('Infrastructure makes room') });
    for (let lv = 1; lv <= INFRA_MAX; lv++) {
      const iron = s.players[0].res.iron;
      s = must(s, { t: 'buy', item: 'infra', tile });
      expect(s.players[0].res.iron).toBe(iron - INFRA_COSTS[lv - 1].iron);
      expect(cityCap(s, tile)).toBe(base + lv * infraRoom(TILES[tile].desolate));
      s.tiles[tile].placedThisTurn = 0;
    }
    expect(applyAction(s, 'p1', { t: 'buy', item: 'infra', tile }).ok).toBe(false);
    while (totalCities(s, tile) < cityCap(s, tile)) { s = must(s, city); s.tiles[tile].placedThisTurn = 0; }
    expect(applyAction(s, 'p1', city).ok).toBe(false);
  });
  it('takes a placement and only works where the nation has cities', () => {
    let { s, tile } = full(); s = must(s, { t: 'buy', item: 'infra', tile });
    expect(s.tiles[tile].placedThisTurn).toBe(1);
    const theirs = s.tiles.findIndex((t) => (t.cities.p2 ?? 0) > 0);
    expect(applyAction(s, 'p1', { t: 'buy', item: 'infra', tile: theirs }).ok).toBe(false);
  });
  it('gives small lands and wastelands room too, and is halved by a nuclear explosion', () => {
    const { s } = full(), korea = TILES.find((t) => t.name.includes('South Korea'))!.id, waste = TILES.find((t) => t.desolate)!.id, sea = TILES.find((t) => t.kind === 'sea')!.id;
    for (const t of [korea, waste, sea]) s.tiles[t].infra = 3;
    expect([korea, waste, sea].map((t) => cityCap(s, t))).toEqual([8, 4, 0]);
    detonate(s, korea, 'p2'); expect(s.tiles[korea].infra).toBe(1);
  });
  it('keeps the old city prices and goes on rising past eight cities', () => {
    expect([0, 2, 4, 6].map((n) => cityCost(n))).toEqual([{ dev: 4, grain: 2, iron: 2, oil: 2 }, { dev: 8, grain: 4, iron: 3, oil: 3 }, { dev: 12, grain: 6, iron: 4, oil: 4 }, { dev: 16, grain: 8, iron: 5, oil: 5 }]);
    expect(cityCost(12).dev).toBe(28);
  });
});

describe('the first cities', () => {
  it('go on any free land, small ones with the infrastructure they need', () => {
    let s = createGame('g', 'p1', 'Alice', 7); addPlayer(s, 'p2', 'Bob');
    const go = (pid: string, a: Action) => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(r.error); s = r.state; };
    go('p1', { t: 'startGame' }); go('p1', { t: 'setReady', ready: true });
    const at = (n: string) => TILES.find((t) => t.name.includes(n))!.id, korea = at('South Korea'), waste = TILES.find((t) => t.desolate && t.kind === 'land')!.id, size = s.stacksToPlace.p1[0];
    go('p1', { t: 'placeCapital', tile: korea }); expect(s.tiles[korea]).toMatchObject({ cities: { p1: size }, infra: 2 }); expect(cityCap(s, korea)).toBe(size);
    expect(applyAction(s, 'p2', { t: 'placeCapital', tile: korea }).ok).toBe(false);
    expect(applyAction(s, 'p2', { t: 'placeCapital', tile: TILES.find((t) => t.kind === 'sea')!.id }).ok).toBe(false);
    go('p2', { t: 'placeCapital', tile: waste }); expect(s.tiles[waste]).toMatchObject({ cities: { p2: size }, infra: 3 });
    expect(s.phase).toBe('setup_cities');
    const big = TILES.find((t) => t.cap === 8 && !s.tiles[t.id].cities.p1)!.id, pid = s.cityPlacementOrder[0];
    go(pid, { t: 'placeCityStack', tile: big }); expect(s.tiles[big].infra).toBeUndefined();
  });
  it('are told apart on the map by what the free land offers', () => {
    const s = setupTwoPlayer(), free = s.tiles.findIndex((t, i) => TILES[i].kind === 'land' && !Object.keys(t.cities).length), mine = s.tiles.findIndex((t) => (t.cities.p1 ?? 0) > 0);
    expect(siteOf(s, free)!.cap).toBe(TILES[free].cap); expect(siteOf(s, free)!.out[0][1]).toBeGreaterThan(0); expect(siteOf(s, mine)).toBeNull(); expect(siteTime(s)).toBe(false);
  });
});
