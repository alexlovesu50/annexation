// Balance report for battles at sea. Usage: npx tsx scripts/naval-balance.ts [seeds] [tier A] [tier D]   (tier: 0 plain, 1 SM-2, 2 SM-6)
import { TILES, isSea } from '../src/shared/map';
import { autoResolve } from '../src/shared/wego/ai';
import type { UnitType } from '../src/shared/types';

const SEEDS = Number(process.argv[2] ?? 60);
const sea = TILES.findIndex((t, i) => isSea(i) && t.neighbors.some((n) => !isSea(n))), from = TILES[sea].neighbors.find((n) => isSea(n))!;
export function fight(A: UnitType[], D: UnitType[], seeds = SEEDS, sm: { A?: 0 | 1 | 2; D?: 0 | 1 | 2 } = {}) {
  let win = 0, rounds = 0, la = 0, ld = 0, planes = 0;
  for (let k = 0; k < seeds; k++) {
    const { battle: b, result } = autoResolve({ tile: sea, from, seed: 77 + k * 7919, attacker: 'A', defender: 'D', sm,
      units: [...A.map((type, i) => ({ id: 'a' + i, owner: 'A', type })), ...D.map((type, i) => ({ id: 'd' + i, owner: 'D', type }))] } as never);
    if (result.winner === 'A') win++; rounds += b.round - 1;
    const lost = (s: 'A' | 'D') => b.units.filter((u) => u.side === s).reduce((q, u) => q + 3 - (u.state === 'dead' ? 0 : u.str), 0) / Math.max(1, b.start[s]);
    la += lost('A'); ld += lost('D'); planes += b.air.filter((a) => !a.alive).length;
  }
  return { win: win / seeds, rounds: rounds / seeds, lossA: la / seeds, lossD: ld / seeds, planes: planes / seeds };
}
if (process.argv[1]?.endsWith('naval-balance.ts')) {
  const sm = { A: Number(process.argv[3] ?? 0) as 0, D: Number(process.argv[4] ?? 0) as 0 };
  const T: [UnitType[], UnitType[]][] = [
    [['destroyer'], ['destroyer']], [['cruiser'], ['cruiser']], [['battleship'], ['battleship']], [['submarine'], ['submarine']],
    [['cruiser'], ['destroyer', 'destroyer']], [['battleship'], ['destroyer', 'destroyer']], [['battleship'], ['cruiser', 'cruiser']], [['battleship'], ['cruiser']],
    [['submarine'], ['destroyer']], [['destroyer'], ['submarine']], [['submarine'], ['cruiser']], [['submarine'], ['battleship']], [['battleship'], ['submarine']],
    [['carrier', 'fighter', 'fighter', 'bomber', 'destroyer'], ['cruiser', 'cruiser', 'destroyer']], [['cruiser', 'destroyer', 'submarine'], ['cruiser', 'destroyer', 'submarine']], [['bomber', 'bomber', 'destroyer'], ['cruiser', 'destroyer']],
  ];
  for (const [a, d] of T) { const r = fight(a, d, SEEDS, sm); console.log(`${(a.join('+') + ' vs ' + d.join('+')).padEnd(66)} A ${(r.win * 100).toFixed(0).padStart(3)}% ${r.rounds.toFixed(1)} rnd  loss A ${(r.lossA * 100).toFixed(0)}% D ${(r.lossD * 100).toFixed(0)}%  planes ${r.planes.toFixed(1)}`); }
}
