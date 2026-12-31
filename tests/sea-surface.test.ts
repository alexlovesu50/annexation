// The sea as it is drawn, and ships that stay on it.
import { describe, expect, it } from 'vitest';
import { Cover } from '../src/shared/battlefield';
import { TILES, isSea } from '../src/shared/map';
import { addSupport, cellIdx, createWego, fieldOf, runRound, setOrders, wayOf, type WBattle } from '../src/shared/wego/sim';
import { WSTAT } from '../src/shared/wego/stats';
import { afloat, FOLD, getWaveHeight, WAVES, WAVES_GLSL } from '../src/client/waves';

const wet = (b: WBattle, x: number, y: number) => fieldOf(b).cover[cellIdx(fieldOf(b), x, y)] === Cover.Water;
/** Bow, middle and stern of a ship over water. */
const swims = (b: WBattle, x: number, y: number, way: number, type: 'battleship') => {
  const a = (way * Math.PI) / 180, l = WSTAT[type]!.berth! * 0.95; return [-l, 0, l].every((d) => wet(b, Math.max(1, Math.min(11999, x + Math.sin(a) * d)), Math.max(1, Math.min(11999, y - Math.cos(a) * d))));
};
const SHIPS = ['battleship', 'cruiser', 'destroyer', 'submarine'] as const;

describe('ships stay on the water', () => {
  it('off a coast, where they join a battle on land', () => {
    const coast = TILES.filter((t) => !isSea(t.id) && t.neighbors.some((n) => isSea(n))).filter((_, i) => i % 9 === 0);
    for (const t of coast) {
      const b = createWego({ tile: t.id, from: t.neighbors[0], seed: 3, attacker: 'A', defender: 'D', units: [{ id: 'i', owner: 'A', type: 'infantry' }, { id: 'j', owner: 'D', type: 'infantry' }] as any });
      for (const s of ['A', 'D'] as const) for (const type of SHIPS) addSupport(b, { id: s + type, owner: s, type }, s);
      for (const u of b.units) expect(swims(b, u.x, u.y, u.facing, u.type as 'battleship') || !WSTAT[u.type]!.naval, `${t.name} ${u.type}`).toBe(true);
      expect(b.units.filter((u) => !WSTAT[u.type]!.naval).every((u) => !wet(b, u.x, u.y))).toBe(true);
    }
  });
  it('sent inland they stop off the shore', () => {
    const sea = TILES.find((t) => isSea(t.id) && t.neighbors.some((n) => !isSea(n)))!;
    const b = createWego({ tile: sea.id, seed: 3, attacker: 'A', defender: 'D', units: [...SHIPS.map((type, i) => ({ id: 'a' + i, owner: 'A', type })), { id: 'd', owner: 'D', type: 'transport' }] as any });
    const f = fieldOf(b), dry = [...f.cover.keys()].filter((k) => f.cover[k] !== Cover.Water), k = dry[Math.floor(dry.length / 2)], to: [number, number] = [((k % f.n) + 0.5) * f.cell, (Math.floor(k / f.n) + 0.5) * f.cell];
    const way = wayOf(f, b.units[0], to)!.pts; expect(wet(b, ...way[way.length - 1])).toBe(true);
    for (let r = 0; r < 8 && !b.result; r++) {
      setOrders(b, 'A', Object.fromEntries(SHIPS.map((_, i) => ['a' + i, { k: 'move', to, speed: 'fast' }])) as any); runRound(b);
      for (const u of b.units) { const p = b.track[u.id] ?? []; for (let i = 0; i < p.length; i += 3) expect(swims(b, p[i], p[i + 1], p[i + 2], u.type as 'battleship')).toBe(true); }
    }
  });
  it('an army with its back to the sea can still get away', () => {
    const t = TILES.find((q) => !isSea(q.id) && q.neighbors.filter((n) => isSea(n)).length === 1 && q.neighbors.length > 2)!, b = createWego({ tile: t.id, from: t.neighbors.find((n) => isSea(n))!, seed: 3, attacker: 'A', defender: 'D', units: [{ id: 'a', owner: 'A', type: 'tank' }, { id: 'd', owner: 'D', type: 'tank' }] as any });
    for (let r = 0; r < 8 && !b.result; r++) { setOrders(b, 'A', { a: { k: 'retreat' } }); setOrders(b, 'D', { d: { k: 'hold' } }); runRound(b); }
    expect(b.units[0].state === 'gone' || !!b.result).toBe(true);
  });
  it('battles begun before keep the ground they were fought on', () => {
    const t = TILES.find((q) => !isSea(q.id) && q.neighbors.some((n) => isSea(n)))!, b = createWego({ tile: t.id, seed: 3, attacker: 'A', defender: 'D', units: [{ id: 'a', owner: 'A', type: 'tank' }, { id: 'd', owner: 'D', type: 'tank' }] as any });
    expect(b.shore).toBe(true); const old = { ...b }; delete old.shore; expect(fieldOf(old)).not.toBe(fieldOf(b));
  });
});

describe('waves', () => {
  it('the shader and the sum for the ships use the same waves', () => {
    for (const w of WAVES) { expect(WAVES_GLSL).toContain(w.high.toFixed(6)); expect(WAVES_GLSL).toContain(w.fast.toFixed(6)); expect(WAVES_GLSL).toContain(w.way[0].toFixed(6)); }
    expect(WAVES.length).toBe(4); expect(new Set(WAVES.map((w) => w.fast)).size).toBe(4); expect(FOLD).toBeLessThan(1);   // steeper and the crests would turn over
  });
  it('rise and fall round the level, never beyond the sum of all, and not at all in a flat sea', () => {
    const top = WAVES.reduce((a, w) => a + w.high, 0); let sum = 0, high = 0;
    for (let i = 0; i < 4000; i++) { const y = getWaveHeight((i * 0.37) % 11, (i * 0.73) % 13, i * 0.11); sum += y; high = Math.max(high, Math.abs(y)); }
    expect(high).toBeLessThanOrEqual(top + 1e-9); expect(high).toBeGreaterThan(top * 0.5); expect(Math.abs(sum / 4000)).toBeLessThan(top * 0.2);
    expect(getWaveHeight(1, 2, 3, 0)).toBeCloseTo(0, 12);
  });
  it('lift a hull and tilt it a little: a long one less than a short one', () => {
    const at = (long: number) => { let most = 0; for (let t = 0; t < 40; t += 0.2) most = Math.max(most, Math.abs(afloat((x, z) => getWaveHeight(x, z, t), 1, 2, 1, 0, long, long * 0.2).pitch)); return most; };
    expect(at(0.9)).toBeLessThan(at(0.3)); expect(at(0.3)).toBeLessThan(0.15);
    const flat = afloat(() => 0, 1, 2, 1, 0, 0.5, 0.1); expect(flat.lift).toBe(0); expect(Math.abs(flat.pitch) + Math.abs(flat.roll)).toBe(0);
    const up = afloat((x) => x * 0.1, 0, 0, 1, 0, 0.5, 0.1); expect(up.pitch).toBeCloseTo(0.1, 6); expect(up.roll).toBeCloseTo(0, 6);
  });
});
