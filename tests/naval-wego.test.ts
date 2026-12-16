import { describe, expect, it } from 'vitest';
import { TILES, isSea } from '../src/shared/map';
import { generateBattlefield, Cover } from '../src/shared/battlefield';
import { autoResolve } from '../src/shared/wego/ai';
import { addSupport, createWego, runRound, setOrders } from '../src/shared/wego/sim';
import type { UnitType } from '../src/shared/types';

const sea = TILES.findIndex((t, i) => isSea(i) && t.neighbors.some((n) => !isSea(n)));
const from = TILES[sea].neighbors.find((n) => isSea(n))!;
const input = (A: UnitType[], D: UnitType[], seed = 1) => ({
  tile: sea, from, seed, attacker: 'A', defender: 'D',
  units: [...A.map((type, i) => ({ id: 'a' + i, owner: 'A', type })), ...D.map((type, i) => ({ id: 'd' + i, owner: 'D', type }))],
});

describe('naval battles on open water', () => {
  it('builds a sea field and puts every ship on water', () => {
    const f = generateBattlefield(sea, { from });
    expect(f.cover.filter((c) => c === Cover.Water).length).toBeGreaterThan(f.n * f.n * 0.7);
    const b = createWego(input(['battleship', 'destroyer'], ['cruiser', 'carrier', 'fighter']));
    for (const u of b.units) expect(f.cover[Math.floor(u.y / f.cell) * f.n + Math.floor(u.x / f.cell)]).toBe(Cover.Water);
    expect(b.air).toHaveLength(1);
    // the carrier keeps behind its screen
    const [cv, ca] = ['d1', 'd0'].map((id) => b.units.find((u) => u.id === id)!);
    const [ax, ay] = [b.units[0].x, b.units[0].y];
    expect(Math.hypot(cv.x - ax, cv.y - ay)).toBeGreaterThan(Math.hypot(ca.x - ax, ca.y - ay));
  });

  it('fights out over several rounds and finishes', () => {
    let rounds = 0, wins = 0;
    for (let k = 0; k < 10; k++) { const r = autoResolve(input(['battleship'], ['destroyer', 'destroyer'], 100 + k)); rounds += r.battle.round - 1; if (r.result.winner === 'A') wins++; }
    expect(rounds / 10).toBeGreaterThan(1.5);
    expect(wins).toBeGreaterThan(0);
    expect(wins).toBeLessThan(10);
  });

  it('a submarine is only shot at by anti-submarine ships', () => {
    const b = createWego(input(['battleship'], ['submarine']));
    b.units[0].x = b.units[1].x + 1500; b.units[0].y = b.units[1].y;
    setOrders(b, 'A', { a0: { k: 'hold' } }); setOrders(b, 'D', { d0: { k: 'hold' } });
    runRound(b);
    expect(b.events.some((e) => e.k === 'fire' && e.a === 'a0')).toBe(false);
  });
});

describe('area fire', () => {
  it('a barrage hits everything within the blast, not one unit', () => {
    const land = TILES.findIndex((t, i) => !isSea(i) && t.neighbors.some((n) => !isSea(n)));
    const b = createWego({ tile: land, seed: 3, attacker: 'A', defender: 'D', units: [
      { id: 'g', owner: 'A', type: 'artillery' }, { id: 'x', owner: 'D', type: 'infantry', pos: { u: 0.5, v: 0.5 } }, { id: 'y', owner: 'D', type: 'infantry', pos: { u: 0.51, v: 0.5 } },
    ] as any });
    const [x, y] = ['x', 'y'].map((id) => b.units.find((u) => u.id === id)!);
    y.x = x.x + 120; y.y = x.y;
    b.pending.push({ side: 'A', at: [x.x + 60, x.y], round: 1, str: 3, src: 'g' });
    runRound(b);
    const touched = new Set(b.events.filter((e) => (e.k === 'hit' || e.k === 'loss' || e.k === 'kill') && e.a === 'g').map((e) => e.b));
    expect(touched).toEqual(new Set(['x', 'y']));
    expect(b.events.some((e) => e.k === 'blast')).toBe(true);
  });
});

describe('ships and land battles', () => {
  it('a battleship offshore bombards but cannot hold the ground', () => {
    const land = TILES.findIndex((t, i) => !isSea(i) && t.neighbors.some((n) => isSea(n)));
    const b = createWego({ tile: land, seed: 5, attacker: 'A', defender: 'D', units: [{ id: 'i', owner: 'A', type: 'infantry' }, { id: 'x', owner: 'D', type: 'infantry', pos: { u: 0.5, v: 0.5 } }] as any });
    addSupport(b, { id: 'bb', owner: 'A', type: 'battleship' }, 'A');
    b.units.find((u) => u.id === 'i')!.state = 'dead';
    setOrders(b, 'A', { bb: { k: 'hold' } }); setOrders(b, 'D', { x: { k: 'hold' } });
    runRound(b);
    expect(b.result?.winner).toBe('D');
  });
  it('destroyers hunt submarines', () => {
    let dd = 0;
    for (let k = 0; k < 30; k++) if (autoResolve(input(['submarine'], ['destroyer'], 300 + k)).result.winner === 'D') dd++;
    expect(dd).toBeGreaterThanOrEqual(18);
  });
});
