import { describe, expect, it } from 'vitest';
import { TILES } from '../src/shared/map';
import { autoResolve, planOrders } from '../src/shared/wego/ai';
import { armourFacing, createWego, findPath, fieldOf, lineOfSight, runRound, setOrders, stat, type WInput } from '../src/shared/wego/sim';
import { WSTAT } from '../src/shared/wego/stats';
import type { UnitType } from '../src/shared/types';

const tile = TILES.findIndex((t) => t.name === 'Belgium');
const force = (side: 'A' | 'D', types: UnitType[]) => types.map((type, i) => ({
  id: `${side}${i}`, owner: side, type, ...(side === 'D' ? { pos: { u: 0.4 + (i % 3) * 0.1, v: 0.45 + Math.floor(i / 3) * 0.1 }, facing: 180, dig: 1 } : {}),
}));
const input = (a: UnitType[], d: UnitType[], seed = 1): WInput => ({ tile, seed, attacker: 'A', defender: 'D', units: [...force('A', a), ...force('D', d)] });

describe('WEGO battle (realism v2 M5)', () => {
  it('is deterministic for the same seed and resumes identically from saved JSON', () => {
    const inp = input(['tank', 'tank', 'infantry', 'infantry', 'artillery'], ['infantry', 'infantry', 'tank']);
    const r1 = autoResolve(inp), r2 = autoResolve(inp);
    expect(r1.result).toEqual(r2.result);
    expect(r1.survivors).toEqual(r2.survivors);
    // play two rounds, save, reload, finish: same outcome as never saving
    const b = createWego(inp);
    for (let k = 0; k < 2; k++) { setOrders(b, 'A', planOrders(b, 'A')); setOrders(b, 'D', planOrders(b, 'D')); runRound(b); }
    const c = JSON.parse(JSON.stringify(b));
    while (!c.result) { setOrders(c, 'A', planOrders(c, 'A')); setOrders(c, 'D', planOrders(c, 'D')); runRound(c); }
    expect(c.result).toEqual(r1.result);
    expect(c.units.map((u: { str: number }) => u.str)).toEqual(r1.battle.units.map((u) => u.str));
  });

  it('a 3:1 armoured attack usually wins; an even attack on a dug-in defence usually fails', () => {
    let big = 0, even = 0;
    for (let s = 1; s <= 20; s++) {
      if (autoResolve(input(['tank', 'tank', 'tank', 'mech', 'mech', 'infantry', 'infantry', 'infantry', 'artillery'], ['infantry', 'infantry', 'tank'], s)).result.winner === 'A') big++;
      if (autoResolve(input(['infantry', 'infantry', 'tank'], ['infantry', 'infantry', 'tank'], s)).result.winner === 'A') even++;
    }
    expect(big).toBeGreaterThanOrEqual(13);
    expect(even).toBeLessThanOrEqual(8);
  });

  it('armour depends on where the shot comes from', () => {
    const b = createWego(input(['tank'], ['tank']));
    const t = b.units.find((u) => u.side === 'D')!;
    t.facing = 0; // facing north
    expect(armourFacing(t, t.x, t.y - 1000)).toBe(WSTAT.tank!.armour[0]);
    expect(armourFacing(t, t.x + 1000, t.y)).toBe(WSTAT.tank!.armour[1]);
    expect(armourFacing(t, t.x, t.y + 1000)).toBe(WSTAT.tank!.armour[2]);
  });

  it('paths avoid water and smoke blocks sight', () => {
    const f = fieldOf({ tile, cities: 0 });
    const st = stat({ type: 'tank' });
    const p = findPath(f, st, 0, f.n * f.n - 1)!;
    expect(p.length).toBeGreaterThan(f.n - 2);
    expect(p.every((k) => f.cover[k] !== 0)).toBe(true);
    const x = f.n * f.cell / 2, y = x;
    const clear = lineOfSight(f, [], x, y, x + 400, y);
    expect(lineOfSight(f, [{ x: x + 200, y, r: 100, ttl: 5 }], x, y, x + 400, y)).toBe(false);
    expect(typeof clear).toBe('boolean');
  });

  it('runs 100 mixed bot battles headless without errors, all ending within 12 rounds', () => {
    const T: UnitType[] = ['infantry', 'tank', 'mech', 'artillery', 'general', 'aaa', 'sam', 'fighter', 'bomber'];
    for (let g = 0; g < 100; g++) {
      const t = (g * 37) % TILES.length;
      const a = Array.from({ length: 2 + (g % 6) }, (_, i) => T[(g + i * 5) % T.length]);
      const d = Array.from({ length: 1 + (g % 4) }, (_, i) => T[(g * 3 + i) % T.length]);
      const { battle, result } = autoResolve({ ...input(a, d, g), tile: t }, { A: (['neutral', 'dictator', 'merchant'] as const)[g % 3] });
      expect(result).toBeDefined();
      expect(battle.round - 1).toBeLessThanOrEqual(12);
    }
  });
});
