// Balance report for aircraft: escorted raids, and battles on land and at sea with aircraft over them.
// Usage: npx tsx scripts/air-balance.ts [seeds] [part 0-2]
import { TILES, isSea } from '../src/shared/map';
import { autoResolve } from '../src/shared/wego/ai';
import { createWego, runRound, setOrders } from '../src/shared/wego/sim';
import { planSky } from '../src/shared/wego/sky';
import type { UnitType } from '../src/shared/types';

const SEEDS = Number(process.argv[2] ?? 60), part = process.argv[3], on = (n: number) => part === undefined || Number(part) === n;
const sea = TILES.findIndex((t, i) => isSea(i) && t.neighbors.some((n) => !isSea(n))), from = TILES[sea].neighbors.find((n) => isSea(n))!;
const pc = (x: number) => `${(x * 100).toFixed(0)}%`.padStart(4);
if (on(0)) for (const [f, bo, d] of [[1, 1, 1], [2, 1, 2], [3, 1, 3], [5, 2, 2], [1, 2, 4], [0, 2, 2], [3, 3, 3], [2, 0, 2], [3, 0, 2]]) {
  let win = 0, thru = 0, lf = 0, lb = 0, ld = 0, rounds = 0;
  for (let k = 0; k < SEEDS; k++) {
    const b = createWego({ tile: 120, seed: k * 13 + 1, vis: 1, attacker: 'A', defender: 'D', sky: true, units: [
      ...Array.from({ length: bo }, (_, i) => ({ id: 'b' + i, owner: 'A', type: 'bomber' as const })), ...Array.from({ length: f }, (_, i) => ({ id: 'f' + i, owner: 'A', type: 'fighter' as const })), ...Array.from({ length: d }, (_, i) => ({ id: 'd' + i, owner: 'D', type: 'fighter' as const }))] });
    while (!b.result) { for (const s of ['A', 'D'] as const) setOrders(b, s, planSky(b, s)); runRound(b); }
    const lost = (c: string) => b.units.filter((u) => u.id[0] === c && u.state === 'dead').length;
    win += +(b.result.winner === 'A'); thru += +b.units.some((u) => u.through); lf += lost('f'); lb += lost('b'); ld += lost('d'); rounds += b.round - 1;
  }
  console.log(`${f} fighters + ${bo} bombers vs ${d}: raid wins ${pc(win / SEEDS)}, bombs fall ${pc(thru / SEEDS)}, lost: escort ${pc(lf / SEEDS / Math.max(1, f))} bombers ${pc(lb / SEEDS / Math.max(1, bo))} interceptors ${pc(ld / SEEDS / d)}, ${(rounds / SEEDS).toFixed(1)} rounds`);
}
const T: [number, string, UnitType[], UnitType[]][] = [
  [1, 'sea', ['carrier', 'fighter', 'fighter', 'bomber', 'destroyer'], ['cruiser', 'cruiser', 'destroyer']], [1, 'sea', ['bomber', 'bomber', 'destroyer'], ['cruiser', 'destroyer']], [1, 'sea', ['bomber', 'cruiser'], ['cruiser', 'cruiser']], [1, 'sea', ['bomber', 'destroyer'], ['battleship']],
  [1, 'sea', ['carrier', 'fighter', 'bomber', 'cruiser'], ['carrier', 'fighter', 'bomber', 'cruiser']], [1, 'sea', ['bomber', 'cruiser'], ['fighter', 'cruiser', 'destroyer']],
  [2, 'land', ['bomber', 'tank', 'infantry'], ['tank', 'infantry']], [2, 'land', ['fighter', 'tank', 'infantry'], ['tank', 'infantry', 'aaa']], [2, 'land', ['bomber', 'tank', 'infantry'], ['fighter', 'tank', 'infantry']], [2, 'land', ['fighter', 'bomber', 'tank'], ['fighter', 'tank', 'infantry']],
];
for (const [q, where, A, D] of T) if (on(q)) {
  let win = 0, la = 0, ld = 0, pa = 0, pd = 0;
  for (let k = 0; k < SEEDS; k++) {
    const { battle: b, result } = autoResolve({ tile: where === 'sea' ? sea : 51, ...(where === 'sea' ? { from } : {}), seed: 77 + k * 7919, attacker: 'A', defender: 'D', units: [...A.map((type, i) => ({ id: 'a' + i, owner: 'A', type })), ...D.map((type, i) => ({ id: 'd' + i, owner: 'D', type }))] } as never);
    const lost = (s: 'A' | 'D') => b.units.filter((u) => u.side === s).reduce((n, u) => n + 3 - (u.state === 'dead' ? 0 : u.str), 0) / Math.max(1, b.start[s]), down = (s: 'A' | 'D') => b.air.filter((a) => a.side === s && !a.alive).length / Math.max(1, b.air.filter((a) => a.side === s).length);
    win += +(result.winner === 'A'); la += lost('A'); ld += lost('D'); pa += down('A'); pd += down('D');
  }
  console.log(`${where} ${A.join('+')} vs ${D.join('+')}: A ${pc(win / SEEDS)}, lost ${pc(la / SEEDS)} / ${pc(ld / SEEDS)}, aircraft ${pc(pa / SEEDS)} / ${pc(pd / SEEDS)}`);
}
