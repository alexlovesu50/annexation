// What ships carry beside their guns: missiles, interceptors, torpedoes, depth charges, mines, cruise missiles.
import { describe, expect, it } from 'vitest';
import { TILES, isSea } from '../src/shared/map';
import { ARMS, ASM, MINE, type Tier } from '../src/shared/wego/stats';
import { addSupport, createWego, runRound, setOrders, STEPS, type Order, type WBattle } from '../src/shared/wego/sim';
import { wegoView, openView } from '../src/shared/wego/view';
import type { UnitType } from '../src/shared/types';

const sea = TILES.findIndex((t, i) => isSea(i) && t.neighbors.every((n) => isSea(n))), from = TILES[sea].neighbors[0];
const coast = TILES.findIndex((t, i) => !isSea(i) && t.neighbors.some((n) => isSea(n)));
/** Two fleets at a given distance, everybody in sight. */
function meet(A: UnitType[], D: UnitType[], gap: number, seed = 1, sm: { A?: Tier; D?: Tier } = {}): WBattle {
  const b = createWego({ tile: sea, from, seed, attacker: 'A', defender: 'D', sm, units: [...A.map((type, i) => ({ id: 'a' + i, owner: 'A', type })), ...D.map((type, i) => ({ id: 'd' + i, owner: 'D', type }))] });
  b.units.forEach((u) => { const n = +u.id.slice(1); u.x = u.side === 'A' ? 6000 - gap / 2 : 6000 + gap / 2; u.y = 6000 + n * 300; });
  b.visible = { A: b.units.filter((u) => u.side === 'D').map((u) => u.id), D: b.units.filter((u) => u.side === 'A').map((u) => u.id) };
  return b;
}
const play = (b: WBattle, a: Record<string, Order> = {}, d: Record<string, Order> = {}) => {
  const hold = (side: string) => Object.fromEntries(b.units.filter((u) => u.side === side).map((u) => [u.id, { k: 'hold' } as Order]));
  setOrders(b, 'A', { ...hold('A'), ...a }); setOrders(b, 'D', { ...hold('D'), ...d }); runRound(b); return b;
};

describe('anti-ship missiles', () => {
  it('go out in pairs, arrive later, and use up the magazine', () => {
    const b = play(meet(['cruiser'], ['transport'], 7600)), up = b.events.filter((e) => e.k === 'launch' && e.w === 'asm');
    expect(up.length).toBeGreaterThanOrEqual(1);
    for (const e of up) { expect(e.n).toBe(ASM.volley); expect(e.until!).toBeGreaterThan(e.s + 2); expect(e.until!).toBeLessThan(STEPS); }
    expect(b.units[0].mag!.asm).toBe(ARMS.cruiser!.mag.asm! - up.length * ASM.volley);
    expect(b.fly).toBeUndefined();
  });
  it('a salvo empties the magazine at one ship', () => {
    const b = play(meet(['cruiser'], ['cruiser', 'transport'], 8000), { a0: { k: 'salvo', id: 'd0' } });
    const up = b.events.filter((e) => e.k === 'launch' && e.a === 'a0');
    expect(up).toHaveLength(1); expect(up[0].b).toBe('d0'); expect(up[0].n).toBe(6); expect(b.units[0].mag!.asm).toBe(0);
  });
  it('are not fired at submarines, nor by ships without any', () => {
    expect(play(meet(['cruiser'], ['submarine'], 3000)).events.some((e) => e.k === 'launch' && e.b === 'd0')).toBe(false);
    expect(play(meet(['carrier'], ['transport'], 3000)).events.some((e) => e.k === 'launch')).toBe(false);
  });
});

describe('air defence of ships', () => {
  const stopped = (sm: Tier) => { let hit = 0, n = 0; for (let k = 0; k < 40; k++) { const b = play(meet(['battleship'], ['cruiser'], 9500, 10 + k, { D: sm })); for (const e of b.events) { if (e.k === 'launch' && e.a === 'a0') n += e.n!; if (e.k === 'stop' && e.a === 'd0') hit += e.n!; } } return hit / n; };
  it('SM-2 stops more than the plain ship, SM-6 more still, and never everything', () => {
    const [none, two, six] = [stopped(0), stopped(1), stopped(2)];
    expect(two).toBeGreaterThan(none + 0.1); expect(six).toBeGreaterThan(two); expect(six).toBeLessThan(0.98);
  });
  it('interceptors come out of the magazine; without any left the ship falls back on its short-range missile', () => {
    const b = meet(['battleship'], ['cruiser'], 9500, 4, { D: 2 }); b.units.find((u) => u.id === 'd0')!.mag!.sam = 1; play(b);
    expect(b.events.filter((e) => e.k === 'stop' && e.w === 'sm6').length).toBeLessThanOrEqual(1);
    expect(b.units.find((u) => u.id === 'd0')!.mag!.sam).toBe(0);
  });
});

describe('under water', () => {
  it('submarines fire torpedoes that take their time, escorts answer with depth charges close in and rockets farther off', () => {
    const seen = new Set<string>();
    for (let k = 0; k < 30; k++) for (const gap of [900, 2600]) {
      const b = play(meet(['submarine'], ['destroyer'], gap, 50 + k));
      for (const e of b.events) if (e.k === 'fire') { seen.add(`${e.a} ${e.w ?? 'gun'}`); if (e.w) expect(e.until!).toBeGreaterThan(e.s); }
    }
    expect(seen).toContain('a0 torp'); expect(seen).toContain('d0 dc'); expect(seen).toContain('d0 asroc'); expect(seen).not.toContain('a0 gun');
  });
});

describe('mines', () => {
  it('are known only to who laid them until one goes off, and wear out', () => {
    const b = meet(['destroyer'], ['submarine'], 5000); play(b, {}, { d0: { k: 'mine', at: [6000, 6000] } });
    expect(b.mines).toHaveLength(1); expect(b.units.find((u) => u.id === 'd0')!.mag!.mine).toBe(1);
    const m = b.mines![0];
    if (!m.known) { expect(wegoView(b, 'A').mines).toHaveLength(0); expect(openView(b).mines).toHaveLength(0); expect(wegoView(b, 'A').events.some((e) => e.k === 'lay')).toBe(false); }
    expect(wegoView(b, 'D').mines).toHaveLength(1);
    let booms = 0;
    for (let k = 0; k < 12; k++) {
      const c = meet(['transport', 'transport'], ['submarine'], 1000, 80 + k); c.units.find((u) => u.id === 'd0')!.x = 11500; c.visible = { A: [], D: [] };
      c.mines = [{ side: 'D', x: 6000, y: 6000, r: MINE.r, n: MINE.n }]; play(c, { a0: { k: 'move', to: [7500, 6000], speed: 'fast' } });
      booms += c.events.filter((e) => e.k === 'boom').length; expect(c.events.filter((e) => e.k === 'boom').length).toBeLessThanOrEqual(MINE.n);
    }
    expect(booms).toBeGreaterThan(0);
  });
});

describe('cruise missiles', () => {
  it('strike a place on land from the sea, once per order', () => {
    let hurt = 0;
    for (let k = 0; k < 20; k++) {
      const b = createWego({ tile: coast, seed: 5 + k, attacker: 'A', defender: 'D', units: [{ id: 'i', owner: 'A', type: 'infantry' }, { id: 'x', owner: 'D', type: 'tank', pos: { u: 0.5, v: 0.5 } }] as any });
      addSupport(b, { id: 'c', owner: 'A', type: 'cruiser' }, 'A');
      const x = b.units.find((u) => u.id === 'x')!;
      setOrders(b, 'A', { i: { k: 'hold' }, c: { k: 'cruise', at: [x.x, x.y], id: 'x' } }); setOrders(b, 'D', { x: { k: 'hold' } }); runRound(b);
      expect(b.events.filter((e) => e.k === 'launch' && e.w === 'cruise')).toHaveLength(1);
      expect(b.units.find((u) => u.id === 'c')!.mag!.cruise).toBe(2);
      hurt += b.events.filter((e) => (e.k === 'loss' || e.k === 'kill') && e.b === 'x' && e.w === 'cruise').length;
    }
    expect(hurt).toBeGreaterThan(8);
  });
});

it('battles from before there were magazines go on', () => {
  const b = meet(['cruiser'], ['destroyer'], 8000); for (const u of b.units) { delete u.mag; delete u.mcd; } delete b.sm;
  expect(() => play(JSON.parse(JSON.stringify(b)))).not.toThrow();
});
it('orders for weapons a unit does not have are refused', () => {
  const b = meet(['transport'], ['submarine'], 4000);
  setOrders(b, 'A', { a0: { k: 'salvo', id: 'd0' } }); expect(b.units[0].order.k).not.toBe('salvo');
  setOrders(b, 'A', { a0: { k: 'mine', at: [1, NaN as never] } }); expect(b.units[0].order.k).not.toBe('mine');
});
