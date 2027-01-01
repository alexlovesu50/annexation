import { describe, expect, it } from 'vitest';
import { TILES } from '../src/shared/map';
import { planOrders } from '../src/shared/wego/ai';
import { applyTasks, setTasks, taskOrders } from '../src/shared/wego/tasks';
import { createWego, runRound, setOrders, type Task, type WInput } from '../src/shared/wego/sim';
import { wegoView } from '../src/shared/wego/view';
import type { UnitType } from '../src/shared/types';

const tile = TILES.findIndex((t) => t.name === 'Belgium');
const force = (side: 'A' | 'D', types: UnitType[]) => types.map((type, i) => ({ id: `${side}${i}`, owner: side, type, ...(side === 'D' ? { pos: { u: 0.4 + (i % 3) * 0.1, v: 0.45 + Math.floor(i / 3) * 0.1 }, facing: 180, dig: 1 } : {}) }));
const field = (seed = 1, a: UnitType[] = ['tank', 'tank', 'mech', 'infantry', 'infantry', 'artillery'], d: UnitType[] = ['infantry', 'infantry', 'tank']): WInput => ({ tile, seed, attacker: 'A', defender: 'D', units: [...force('A', a), ...force('D', d)] });
const all = (ids: string[], k: Task) => Object.fromEntries(ids.map((id) => [id, k]));
const fight = (seed: number, k: Task | null, big = false) => {
  const b = createWego(field(seed, big ? ['tank', 'tank', 'tank', 'mech', 'mech', 'infantry', 'infantry', 'infantry', 'artillery'] : undefined));
  if (k) setTasks(b, 'A', all(b.units.filter((u) => u.side === 'A').map((u) => u.id), k));
  while (!b.result) { setOrders(b, 'D', planOrders(b, 'D')); applyTasks(b); runRound(b); }
  return b;
};

describe('telling units in one word what to do', () => {
  it('moves the attackers in and keeps the defenders where they are when nobody says anything', () => {
    const b = createWego(field()), at = b.units.map((u) => [u.x, u.y]);
    applyTasks(b); runRound(b);
    const far = (side: string) => Math.max(...b.units.map((u, i) => (u.side === side && u.type !== 'artillery' ? Math.hypot(u.x - at[i][0], u.y - at[i][1]) : 0)));
    expect(far('A')).toBeGreaterThan(600); expect(far('D')).toBeLessThan(900);
  });
  it('wins with a strong attack as often as the computer does, straight or round the side', () => {
    const wins = (k: Task) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((s) => fight(s, k, true).result!.winner === 'A').length;
    expect(wins('attack')).toBeGreaterThanOrEqual(6); expect(wins('flank')).toBeGreaterThanOrEqual(5);
  });
  it('comes at the enemy from the side when told to go round', () => {
    const turn = (k: Task) => { const b = createWego(field(3, ['tank', 'tank'], ['tank'])); setTasks(b, 'A', all(['A0', 'A1'], k)); const e = b.units.find((u) => u.id === 'D0')!; b.intel.A.D0 = [e.x, e.y, b.round]; return taskOrders(b, 'A'); };
    const to = (o: ReturnType<typeof turn>) => (o.A1 as { to: [number, number] }).to;
    expect(Math.hypot(to(turn('flank'))[0] - to(turn('attack'))[0], to(turn('flank'))[1] - to(turn('attack'))[1])).toBeGreaterThan(700);
  });
  it('withdraws the side when everybody is told to leave', () => { const b = fight(2, 'leave'); expect(b.result!.winner).toBe('D'); expect(b.round).toBeLessThanOrEqual(6); });
  it('lets an order by hand stand, and a new task end it', () => {
    const b = createWego(field()), u = b.units.find((x) => x.id === 'A0')!;
    u.task = null; setOrders(b, 'A', { A0: { k: 'hold' } }); applyTasks(b); expect(b.orders.A.A0).toEqual({ k: 'hold' });
    setTasks(b, 'A', { A0: 'attack', D0: 'leave' }); expect(b.orders.A.A0).toBeUndefined(); expect(b.units.find((x) => x.id === 'D0')!.task).toBeUndefined();
    applyTasks(b); expect(b.orders.A.A0.k).not.toBe('hold');
  });
  it('tells the other side nothing', () => { const b = createWego(field()); setTasks(b, 'A', { A0: 'flank' }); b.visible.D = ['A0']; expect(wegoView(b, 'D').units.find((u) => u.id === 'A0')!.task).toBeUndefined(); expect(wegoView(b, 'A').units.find((u) => u.id === 'A0')!.task).toBe('flank'); });
  it('sends up those who defend the sky against the bombers when nobody gives an order', () => {
    const b = createWego({ tile, seed: 3, sky: true, attacker: 'A', defender: 'D', units: [...force('A', ['bomber', 'fighter']), ...force('D', ['fighter', 'fighter', 'fighter'])].map(({ id, owner, type }) => ({ id, owner, type })) } as WInput);
    applyTasks(b); expect(Object.values(b.orders.D)).toContainEqual({ k: 'target', id: 'A0' });
  });
  it('knows a way for every task, for guns, ships and aircraft too', () => {
    const sea = TILES.findIndex((t) => t.kind === 'sea'), set: [WInput, Task[]][] = [[field(), ['attack', 'flank', 'defend', 'scout', 'back', 'leave']], [{ ...field(1, ['destroyer', 'cruiser', 'carrier'], ['destroyer', 'submarine']), tile: sea, units: [...force('A', ['destroyer', 'cruiser', 'carrier']), ...force('D', ['destroyer', 'submarine']).map(({ id, owner, type }) => ({ id, owner, type }))] }, ['attack', 'flank', 'defend', 'scout', 'back', 'leave']],
      [{ tile, seed: 1, sky: true, attacker: 'A', defender: 'D', units: [...force('A', ['bomber', 'fighter']), ...force('D', ['fighter']).map(({ id, owner, type }) => ({ id, owner, type }))] } as WInput, ['attack', 'defend', 'back', 'leave']]];
    for (const [inp, tasks] of set) for (const k of tasks) for (const side of ['A', 'D'] as const) {
      const b = createWego(inp), ids = b.units.filter((u) => u.side === side).map((u) => u.id); setTasks(b, side, all(ids, k));
      for (let r = 0; r < 3 && !b.result; r++) { applyTasks(b); const o = b.orders[side]; if (!r) expect(Object.keys(o).sort()).toEqual([...ids].sort()); runRound(b); }
    }
  });
});
