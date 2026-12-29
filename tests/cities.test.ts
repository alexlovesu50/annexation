import { describe, expect, it, vi } from 'vitest';
import { TILES } from '../src/shared/map';
import { buildCity } from '../src/client/globe/cities';
import { SIGHTS } from '../src/client/globe/cities/sights';
import { STYLES, hasStyle, styleOf, type StyleId } from '../src/client/globe/cities/styles';
import { BUY_HALL, HALL_KINDS, HALL_NAME, hallsAt } from '../src/client/culture';
import { HOLD_KINDS, allHoldings, holdAbout, holdCount, holdName, holdingsAndRoom, holdingsAt, matches } from '../src/client/holdings';
import { setupTwoPlayer } from './helpers';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });

describe('cities on the map', () => {
  it('gives every territory the look of its own country', () => {
    expect(TILES.filter((t) => t.kind === 'land' && !hasStyle(t.name)).map((t) => t.name)).toEqual([]);
    const at = (n: string) => styleOf(TILES.find((t) => t.name.includes(n))!.name);
    expect(at('New York')).toBe('newYork'); expect(at('South Korea')).toBe('seoul'); expect(at('Tokyo')).toBe('tokyo');
  });
  it('builds every style at every size, light enough for phones', () => {
    const used = new Set<string>();
    for (const id of Object.keys(STYLES) as StyleId[]) {
      for (const [sight] of STYLES[id].sights) used.add(sight);
      for (const n of [1, 6, 10, 12]) {
        const c = buildCity(id, n, n === 6, 0);
        expect(c.triangles, `${id} ${n}`).toBeLessThan(10000);
        for (const g of [c.body, c.own]) expect(Number.isFinite(g.boundingSphere!.radius), `${id} ${n}`).toBe(true);
      }
    }
    expect([...used].every((x) => x in SIGHTS)).toBe(true);
  });
});

describe('what is built where', () => {
  it('lists cities, wells, bases and monuments with their owners', () => {
    const s = setupTwoPlayer(), [p, q] = s.players, mine = s.tiles.findIndex((t) => (t.cities[p.id] ?? 0) > 0 && !(t.cities[q.id] ?? 0));
    const ts = s.tiles[mine];
    ts.sources.oil = 2; ts.bunkers[p.id] = 1; ts.airbases = { [p.id]: 2 }; ts.cultural = { [p.id]: 1 };
    ts.radars = [{ id: 'r1', owner: p.id, facing: 0, emitting: true }];
    (p.works ??= []).push({ id: 'w1', kind: 'architecture', title: 'x', turn: 1, design: 'opera', tile: mine });
    const here = holdingsAt(s, mine), kinds = here.map((h) => h.kind);
    for (const k of ['city', 'oil', 'bunker', 'airbase', 'museum', 'radar', 'landmark'] as const) expect(kinds).toContain(k);
    expect(here.find((h) => h.kind === 'oil')).toMatchObject({ n: 2, owner: p.id });
    expect(here.filter((h) => matches(h, { kind: 'airbase', owner: q.id }))).toEqual([]);
    for (const h of here) { expect(holdName(h)).toBeTruthy(); expect(holdAbout(h)).not.toMatch(/[{}]/); }
    // a territory two nations share: its wells belong to nobody yet
    ts.cities[q.id] = 1;
    expect(holdingsAt(s, mine).find((h) => h.kind === 'oil')!.owner).toBeNull();
    expect(allHoldings(s).filter((h) => h.kind === 'city').reduce((a, h) => a + h.n, 0)).toBe(s.tiles.reduce((a, t) => a + Object.values(t.cities).reduce((x, y) => x + y, 0), 0));
  });
  it('lists the cities and wells a territory has room for before the first one stands', () => {
    const s = setupTwoPlayer(), free = TILES.find((t) => t.kind === 'land' && t.deposit === 'oil' && (t.richness ?? 1) > 1 && !Object.values(s.tiles[t.id].cities).some((n) => n > 0))!;
    s.tiles[free.id].sources.oil = 0;
    const count = () => holdingsAndRoom(s, free.id).map((h) => h.kind + ' ' + holdCount(h));
    expect(count()).toEqual([`city 0/${free.cap}`, `oil 0/${free.richness}`]);
    for (const h of holdingsAndRoom(s, free.id)) expect(holdAbout(h)).not.toMatch(/[{}]/);
    s.tiles[free.id].cities[s.players[0].id] = 1; s.tiles[free.id].sources.oil = 1;
    expect(count()).toEqual([`city 1/${free.cap}`, `oil 1/${free.richness}`]);
    expect(holdingsAndRoom(s, TILES.find((t) => t.kind === 'sea')!.id).filter((h) => !h.n)).toEqual([]);
    expect(allHoldings(s).every((h) => h.n > 0)).toBe(true);   // the nation's list and the map show only what stands
  });
  it('gives the cultural centers of a territory different buildings that never change', () => {
    const first = new Set<string>();
    TILES.forEach((_, t) => { const l = hallsAt(t, 3); first.add(l[0]); expect(new Set(l).size).toBe(3); expect(hallsAt(t, 1)).toEqual(l.slice(0, 1)); expect(hallsAt(t, 2)).toEqual(l.slice(0, 2)); });
    expect(first.size).toBe(HALL_KINDS.length);
    for (const m of [BUY_HALL, ...Object.values(HALL_NAME)]) expect(new Set(m).size).toBe(4);
  });
  it('has every text in the four languages', () => {
    for (const k of Object.values(HOLD_KINDS)) for (const m of [k.name, k.about]) { expect(m).toHaveLength(4); expect(new Set(m).size).toBe(4); }
  });
});
