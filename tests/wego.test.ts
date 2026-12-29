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

describe('WEGO fog of war on the wire', () => {
  it('a side sees only enemies it has spotted, without their orders, plans or the seed', async () => {
    const { wegoView } = await import('../src/shared/wego/view');
    const b = createWego(input(['infantry', 'infantry', 'tank', 'artillery'], ['infantry', 'infantry', 'tank', 'artillery']));
    for (let r = 0; r < 3 && !b.result; r++) {
      setOrders(b, 'A', planOrders(b, 'A')); setOrders(b, 'D', planOrders(b, 'D'));
      setOrders(b, 'D', { D3: { k: 'fire', at: [6000, 9000] } });
      runRound(b);
      const v = wegoView(b, 'A');
      const known = new Set([...b.visible.A, ...Object.keys(b.seen!.A)]);
      for (const u of v.units) if (u.side === 'D') {
        expect(known.has(u.id)).toBe(true);
        expect(u.order).toEqual({ k: 'hold' });
        expect(u.path).toBeUndefined();
      }
      expect(v.units.filter((u) => u.side === 'A').length).toBe(b.units.filter((u) => u.side === 'A').length);
      const ids = new Set(v.units.map((u) => u.id));
      for (const e of v.events) for (const id of [e.a, e.b]) if (id && id[0] === 'D') expect(ids.has(id)).toBe(true);
      for (const id of Object.keys(v.track)) expect(ids.has(id)).toBe(true);
      expect(v.rng).toBe(0); expect(v.seed).toBe(0);
      expect(v.pending.every((p) => p.side === 'A')).toBe(true);
      expect(v.orders.D).toEqual({}); expect(v.intel.D).toEqual({});
      // the full battle is untouched
      expect(b.units.length).toBe(8);
    }
  });
});

describe('WEGO replay state', () => {
  it('a unit shows its start-of-round strength at the start of the replay and the result at the end', async () => {
    const { frameOf } = await import('../src/shared/wego/view');
    const b = createWego(input(['tank', 'tank', 'infantry', 'infantry'], ['infantry', 'infantry', 'tank']));
    let checked = 0;
    for (let r = 0; r < 8 && !b.result; r++) {
      setOrders(b, 'A', planOrders(b, 'A')); setOrders(b, 'D', planOrders(b, 'D'));
      runRound(b);
      for (const u of b.units) {
        const [str0, st0] = b.before![u.id];
        expect(frameOf(b, u, -1, true)).toEqual({ str: str0, state: st0 });
        const end = frameOf(b, u, 1e9, true);
        expect(end.str).toBe(u.str);
        if (!b.result && (u.state === 'dead' || u.state === 'gone' || u.state === 'routed')) expect(end.state).toBe(u.state);
        if (str0 !== u.str) checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('WEGO support from a third nation', () => {
  it('lent artillery joins the chosen side at its rear edge and lent aircraft fly strikes for it', async () => {
    const { addSupport } = await import('../src/shared/wego/sim');
    const b = createWego(input(['infantry', 'infantry'], ['infantry', 'infantry']));
    const startD = b.start.D;
    addSupport(b, { id: 'X1', owner: 'X', type: 'artillery' }, 'D');
    addSupport(b, { id: 'X2', owner: 'X', type: 'bomber' }, 'D');
    addSupport(b, { id: 'X1', owner: 'X', type: 'artillery' }, 'D'); // twice is once
    expect(b.units.filter((u) => u.id === 'X1')).toHaveLength(1);
    expect(b.units.find((u) => u.id === 'X1')!.side).toBe('D');
    expect(b.air.find((a) => a.id === 'X2')?.side).toBe('D');
    expect(b.start.D).toBe(startD + 3);
    // the defender's commander can order the lent gun
    setOrders(b, 'D', { X1: { k: 'fire', at: [6000, 9000] } });
    expect(b.orders.D.X1).toBeTruthy();
    setOrders(b, 'A', { X1: { k: 'hold' } });
    expect(b.orders.A.X1).toBeUndefined();
  });
});

describe('WEGO satellite effects (design §8)', () => {
  it('a low-orbit pass spots enemies in the open; weather data lengthens sight', async () => {
    const { satRecon, spotRange, coverAt } = await import('../src/shared/wego/sim');
    const b = createWego(input(['infantry', 'infantry'], ['infantry', 'infantry', 'tank', 'artillery']));
    const f = fieldOf(b);
    b.visible.A = []; b.intel.A = {};
    b.recon = ['A'];
    satRecon(b, f);
    for (const e of b.units.filter((u) => u.side === 'D')) expect(b.visible.A.includes(e.id)).toBe(coverAt(f, e.x, e.y) + 0.05 * e.dug <= 0.2);
    const o = b.units.find((u) => u.side === 'A')!, e = b.units.find((u) => u.side === 'D')!;
    b.vis = 1; const r0 = spotRange(b, f, o, e);
    b.visBy = { A: 1.5 }; expect(spotRange(b, f, o, e)).toBeCloseTo(r0 * 1.5);
  });
});

describe('an aircraft carrier is a flagship', () => {
  it('commands the fleet around it, and troops ashore from the next sea, without a general', async () => {
    const { commanded } = await import('../src/shared/wego/sim');
    const { wegoInput } = await import('../src/shared/wego/ai');
    const { wegoView } = await import('../src/shared/wego/view');
    const plain = createWego(input(['infantry', 'infantry'], ['infantry']));
    expect(plain.units.some((u) => commanded(plain, u))).toBe(false);
    const led = createWego({ ...input(['infantry', 'infantry'], ['infantry']), flagship: ['A'] });
    expect(led.units.filter((u) => commanded(led, u)).map((u) => u.side)).toEqual(['A', 'A']);
    expect(wegoView(led, 'D').flagship).toEqual([]);   // the enemy is not told
    expect(wegoView(led, 'A').flagship).toEqual(['A']);
    // at sea it is on the field itself, until it is sunk
    const sea = TILES.findIndex((t) => t.kind === 'sea'), fleet = createWego({ ...input(['destroyer', 'carrier'], ['destroyer']), tile: sea });
    const d = fleet.units.find((u) => u.type === 'destroyer' && u.side === 'A')!;
    expect(commanded(fleet, d)).toBe(true);
    fleet.units.find((u) => u.type === 'carrier')!.state = 'dead';
    expect(commanded(fleet, d)).toBe(false);
    // on the map: a carrier next to the battle counts, one farther off or already fighting does not
    const coast = TILES.findIndex((t) => t.kind !== 'sea' && t.neighbors.some((n) => TILES[n].kind === 'sea')), near = TILES[coast].neighbors.find((n) => TILES[n].kind === 'sea')!;
    const far = TILES.findIndex((t, i) => t.kind === 'sea' && i !== near && !TILES[coast].neighbors.includes(i));
    const s = (at: number, battle?: string) => ({ units: { c: { id: 'c', owner: 'A', type: 'carrier', tile: at, battle } }, tiles: TILES.map(() => ({ cities: {} })) }) as unknown as Parameters<typeof wegoInput>[0];
    const b = { tile: coast, attacker: 'A', defender: 'D', force: {} } as unknown as Parameters<typeof wegoInput>[1];
    expect(wegoInput(s(near), b, 1).flagship).toEqual(['A']);
    expect(wegoInput(s(far), b, 1).flagship).toEqual([]);
    expect(wegoInput(s(near, 'b9'), b, 1).flagship).toEqual([]);
  });
});
