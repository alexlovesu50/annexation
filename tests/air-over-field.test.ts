import { describe, expect, it } from 'vitest';
import { TILES, isSea } from '../src/shared/map';
import { STEPS, createWego, runRound, setOrders } from '../src/shared/wego/sim';
import { planOrders } from '../src/shared/wego/ai';
import { AIR_STEPS } from '../src/shared/wego/stats';

const sea = TILES.findIndex((t, i) => isSea(i) && t.neighbors.some((n) => !isSea(n)));
const fight = (tile: number, seed: number, A: string[], D: string[]) => createWego({ tile, seed, attacker: 'A', defender: 'D', units: [...A.map((type, i) => ({ id: 'a' + i, owner: 'A', type })), ...D.map((type, i) => ({ id: 'd' + i, owner: 'D', type }))] } as never);
const round = (b: ReturnType<typeof fight>) => { for (const s of ['A', 'D'] as const) setOrders(b, s, planOrders(b, s)); runRound(b); return b.events; };

describe('aircraft over a battle', () => {
  it('fighters go for enemy bombers first, and bring some of them down before they strike', () => {
    let down = 0, met = 0;
    for (let k = 0; k < 120; k++) { const b = fight(51, k * 7 + 1, ['tank', 'bomber', 'fighter'], ['tank', 'fighter']), e = round(b), duel = e.find((x) => x.k === 'duel' && x.a === 'd1')!; expect(duel.b).toBe('a1'); met++; if (duel.n) { down++; expect(b.air.find((a) => a.id === 'a1')!.alive).toBe(false); expect(e.some((x) => x.k === 'strike' && x.a === 'a1')).toBe(false); expect(e.some((x) => x.k === 'shotdown' && x.b === 'a1' && x.a === 'd1')).toBe(true); } }
    expect(down / met).toBeGreaterThan(0.18); expect(down / met).toBeLessThan(0.42);
  });
  it('nobody meets nobody: without enemy aircraft there is no duel', () => { expect(round(fight(51, 3, ['tank', 'fighter'], ['tank'])).some((e) => e.k === 'duel')).toBe(false); });
  it('at sea a bomber comes once with three loads, fighters three times, and events stay in order', () => {
    let runs = 0;
    for (let k = 0; k < 40; k++) {
      const b = fight(sea, k * 11 + 1, ['cruiser', 'bomber', 'fighter'], ['cruiser', 'destroyer']), e = round(b), bombs = e.filter((x) => x.k === 'strike' && x.a === 'a1'), f = e.filter((x) => x.k === 'strike' && x.a === 'a2');
      for (const x of bombs) expect(x.s).toBe(AIR_STEPS.bomber[1]); if (bombs.length) { runs++; expect(bombs.reduce((n, x) => n + (x.n ?? 1), 0)).toBeLessThanOrEqual(3); }
      for (const x of f) expect(AIR_STEPS.fighter as readonly number[]).toContain(x.s); for (const x of e) expect(x.s).toBeLessThan(STEPS + 4);
      for (const x of bombs) { const i = e.indexOf(x); expect(e.slice(0, i).every((q) => q.s <= x.s)).toBe(true); }
    }
    expect(runs).toBeGreaterThan(10);
  });
});
