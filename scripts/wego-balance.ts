// Balance report for WEGO battles (realism v2 M7). Usage: npx tsx scripts/wego-balance.ts [seedsPerCell]
import { COVER_NAME, generateBattlefield } from '../src/shared/battlefield';
import { TILES } from '../src/shared/map';
import { autoResolve } from '../src/shared/wego/ai';
import type { BotStyle, UnitType } from '../src/shared/types';

const SEEDS = Number(process.argv[2] ?? 24);
const land = TILES.map((_, i) => i).filter((i) => TILES[i].kind === 'land');
const share = (i: number, c: string) => { const f = generateBattlefield(i); const k = COVER_NAME.indexOf(c as never); return f.cover.filter((x) => x === k).length / f.cover.length; };
const relief = (i: number) => { const h = generateBattlefield(i).height; let lo = Infinity, hi = -Infinity; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; };
const best = (score: (i: number) => number) => land.reduce((a, b) => (score(b) > score(a) ? b : a));
export const TERRAIN: Record<string, number> = {
  farm: best((i) => share(i, 'farm') - relief(i) / 2000),
  forest: best((i) => share(i, 'forest')),
  desert: best((i) => share(i, 'desert')),
  mountain: best((i) => relief(i)),
  town: best((i) => share(i, 'urban') - share(i, 'water') * 2),
};

type Force = Partial<Record<UnitType, number>>;
const expand = (side: 'A' | 'D', f: Force) => Object.entries(f).flatMap(([t, n]) => Array.from({ length: n! }, () => t as UnitType)).map((type, i) => ({
  id: `${side}${i}`, owner: side, type, ...(side === 'D' ? { pos: { u: 0.35 + ((i * 0.37) % 0.3), v: 0.35 + ((i * 0.61) % 0.3) }, facing: 180, dig: 1 } : {}),
}));
export function run(a: Force, d: Force, styles: { A?: BotStyle; D?: BotStyle } = {}, tiles = Object.values(TERRAIN), seeds = SEEDS) {
  let win = 0, rounds = 0, lossA = 0, lossD = 0, withdrew = 0, n = 0;
  for (const tile of tiles) for (let s = 1; s <= seeds; s++) {
    const { battle: b, result } = autoResolve({ tile, seed: s * 7919 + tile, attacker: 'A', defender: 'D', units: [...expand('A', a), ...expand('D', d)] }, styles);
    n++; if (result.winner === 'A') win++; rounds += b.round - 1;
    if (result.reason === 'attacker withdrew') withdrew++;
    const lost = (side: 'A' | 'D') => b.units.filter((u) => u.side === side).reduce((q, u) => q + 3 - (u.state === 'dead' ? 0 : u.str), 0) / Math.max(1, b.start[side]);
    lossA += lost('A'); lossD += lost('D');
  }
  return { win: win / n, rounds: rounds / n, lossA: lossA / n, lossD: lossD / n, withdrew: withdrew / n };
}
const fmt = (r: ReturnType<typeof run>) => `A wins ${(r.win * 100).toFixed(0).padStart(3)}% · ${r.rounds.toFixed(1)} rnd · loss A ${(r.lossA * 100).toFixed(0).padStart(2)}% D ${(r.lossD * 100).toFixed(0).padStart(2)}% · withdrew ${(r.withdrew * 100).toFixed(0)}%`;

if (process.argv[1]?.endsWith('wego-balance.ts')) {
  console.log('terrain', Object.fromEntries(Object.entries(TERRAIN).map(([k, v]) => [k, TILES[v].name])));
  const MIX: Force = { infantry: 4, tank: 1, mech: 1, artillery: 1 };          // cost 2*4+8+8+5 = 29
  const M: [string, Force, Force][] = [
    ['mix vs mix (1:1)', MIX, MIX],
    ['mix x2 vs mix (2:1)', { infantry: 8, tank: 2, mech: 2, artillery: 2 }, MIX],
    ['tanks 3 vs inf 12 (=cost)', { tank: 3 }, { infantry: 12 }],
    ['inf 12 vs tanks 3 (=cost)', { infantry: 12 }, { tank: 3 }],
    ['mech 3 vs inf 12 (=cost)', { mech: 3 }, { infantry: 12 }],
    ['tanks 3 vs mech 3', { tank: 3 }, { mech: 3 }],
    ['inf 6 + arty 2 vs inf 8', { infantry: 6, artillery: 2 }, { infantry: 8 }],
    ['inf 8 vs inf 8', { infantry: 8 }, { infantry: 8 }],
    ['tank 2 + bomber vs tank 2 + aaa', { tank: 2, bomber: 1 }, { tank: 2, aaa: 1 }],
  ];
  for (const [name, a, d] of M) console.log(name.padEnd(32), fmt(run(a, d)));
  console.log('\nby terrain, mix x1.5 vs mix:');
  for (const [k, t] of Object.entries(TERRAIN)) console.log(k.padEnd(10), fmt(run({ infantry: 6, tank: 2, mech: 1, artillery: 2 }, MIX, {}, [t])));
  console.log('\nstyles as attacker (x1.5 vs neutral):');
  for (const st of ['neutral', 'merchant', 'opportunist', 'expansionist', 'dictator'] as BotStyle[]) console.log(st.padEnd(13), fmt(run({ infantry: 6, tank: 2, mech: 1, artillery: 2 }, MIX, { A: st, D: 'neutral' })));
  console.log('\nstyles as defender (x1.5 neutral attacker):');
  for (const st of ['neutral', 'merchant', 'opportunist', 'expansionist', 'dictator'] as BotStyle[]) console.log(st.padEnd(13), fmt(run({ infantry: 6, tank: 2, mech: 1, artillery: 2 }, MIX, { A: 'neutral', D: st })));
}
