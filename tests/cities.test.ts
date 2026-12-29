import { describe, expect, it, vi } from 'vitest';
import { TILES } from '../src/shared/map';
import { buildCity } from '../src/client/globe/cities';
import { SIGHTS } from '../src/client/globe/cities/sights';
import { STYLES, hasStyle, styleOf, type StyleId } from '../src/client/globe/cities/styles';
import { BUY_HALL, HALL_KINDS, HALL_NAME, hallsAt } from '../src/client/culture';
import { HOLD_KINDS, allHoldings, holdAbout, holdCount, holdName, holdingsAndRoom, holdingsAt, matches } from '../src/client/holdings';
import { QB, buyable, offerFor, refused, type Offer } from '../src/client/quickBuy';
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
  it('sells a city, a well and the infrastructure from the chips of a territory, and says why when it cannot', () => {
    const s = setupTwoPlayer(), p = s.players[0], q = s.players[1];
    const t = TILES.find((x) => x.kind === 'land' && x.deposit === 'oil' && (x.richness ?? 1) > 1 && x.cap >= 2 && !Object.values(s.tiles[x.id].cities).some((n) => n > 0) && !x.neighbors.some((n) => Object.values(s.tiles[n].cities).some((c) => c > 0)))!, ts = s.tiles[t.id];
    s.turn = 3; s.phase = 'econ_purchase'; ts.sources.oil = 0; ts.placedThisTurn = 0;
    const at = (k: 'city' | 'oil' | 'infra') => offerFor(s, p, t.id, k) as Offer & { why?: unknown };
    expect(at('city').why).toBe(QB.reach); expect(at('oil').why).toBe(QB.hold);
    ts.cities[p.id] = 2; ts.infra = 0;
    p.res = { dev: 999, grain: 999, iron: 999, oil: 999, uranium: 0 };
    expect(at('oil')).toMatchObject({ act: { t: 'buildWell', tile: t.id, source: 'oil' }, left: 2 });
    expect(buyable(s, p, t.id, 'oil')).toBe(true); expect(refused(s, p, at('oil'))).toBeNull();
    const before = JSON.stringify(s); refused(s, p, at('oil')); expect(JSON.stringify(s)).toBe(before);   // asking changes nothing
    // too dear: the button stays and shows the price
    p.res.dev = 0; expect(refused(s, p, at('oil'))).toBeNull(); expect(buyable(s, p, t.id, 'oil')).toBe(false); p.res.dev = 999;
    ts.cities[p.id] = t.cap; expect(at('city')).toMatchObject({ act: { item: 'infra' }, note: QB.room });
    s.phase = 'mil_move'; expect(at('oil').why).toBe(QB.phase); s.phase = 'econ_purchase';
    ts.placedThisTurn = t.cap; expect(at('oil').why).toBe(QB.slots); ts.placedThisTurn = 0;
    ts.sources.oil = t.richness!; expect(at('oil').why).toBe(QB.full);
    ts.cities[q.id] = 1; expect(at('oil').why).toBe(QB.share);
    delete ts.cities[p.id]; expect(offerFor(s, p, t.id, 'oil')).toBeNull();   // somebody else's land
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
