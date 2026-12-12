// Headless WEGO battles, bot vs bot (realism v2 M5). Usage: npx tsx scripts/wego-sim.ts [games]
import { TILES } from '../src/shared/map';
import { autoResolve } from '../src/shared/wego/ai';
import type { BotStyle, UnitType } from '../src/shared/types';

const N = Number(process.argv[2] ?? 1000);
const STYLES: BotStyle[] = ['neutral', 'merchant', 'opportunist', 'expansionist', 'dictator'];
const TYPES: UnitType[] = ['infantry', 'infantry', 'infantry', 'tank', 'tank', 'mech', 'artillery', 'general', 'aaa', 'fighter', 'bomber', 'sam'];
let r = 12345;
const rand = () => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return r / 4294967296; };
const land = TILES.map((t, i) => [t, i] as const).filter(([t]) => !(t as { sea?: boolean }).sea).map(([, i]) => i);
const stats = { A: 0, D: 0, rounds: 0, reasons: {} as Record<string, number>, lossA: 0, lossD: 0, ms: 0, maxMs: 0 };
for (let g = 0; g < N; g++) {
  const tile = land[Math.floor(rand() * land.length)];
  const units = [];
  const na = 2 + Math.floor(rand() * 7), nd = 1 + Math.floor(rand() * 6);
  for (let i = 0; i < na; i++) units.push({ id: `a${i}`, owner: 'A', type: TYPES[Math.floor(rand() * TYPES.length)] });
  for (let i = 0; i < nd; i++) units.push({ id: `d${i}`, owner: 'D', type: TYPES[Math.floor(rand() * TYPES.length)], pos: { u: rand(), v: rand() }, facing: Math.floor(rand() * 360), dig: Math.floor(rand() * 3) });
  const t0 = performance.now();
  const { battle, result } = autoResolve({ tile, seed: g + 1, attacker: 'A', defender: 'D', units, vis: rand() < 0.25 ? 0.5 : 1 }, { A: STYLES[g % 5], D: STYLES[(g * 3) % 5] });
  const ms = performance.now() - t0;
  stats.ms += ms; stats.maxMs = Math.max(stats.maxMs, ms);
  stats[result.winner]++; stats.rounds += battle.round - 1;
  stats.reasons[result.reason] = (stats.reasons[result.reason] ?? 0) + 1;
  const lost = (s: 'A' | 'D') => battle.units.filter((u) => u.side === s).reduce((a, u) => a + 3 - (u.state === 'dead' ? 0 : u.str), 0) / Math.max(1, battle.start[s]);
  stats.lossA += lost('A'); stats.lossD += lost('D');
}
console.log(`${N} battles: attacker ${(stats.A / N * 100).toFixed(1)}% · avg rounds ${(stats.rounds / N).toFixed(1)} · losses A ${(stats.lossA / N * 100).toFixed(0)}% D ${(stats.lossD / N * 100).toFixed(0)}% · ${(stats.ms / N).toFixed(0)} ms avg, ${stats.maxMs.toFixed(0)} max`);
console.log(stats.reasons);
