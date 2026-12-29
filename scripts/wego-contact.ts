// How soon the two sides of a battle find each other. Usage: npx tsx scripts/wego-contact.ts [seeds]
import { TILES, isSea } from '../src/shared/map';
import { planOrders } from '../src/shared/wego/ai';
import { MAX_ROUNDS, createWego, runRound, setOrders, type WSide } from '../src/shared/wego/sim';
import { knownEnemies } from '../src/shared/wego/view';
import type { UnitType } from '../src/shared/types';
import { TERRAIN } from './wego-balance';

const seeds = Number(process.argv[2] ?? 4);
const sea = TILES.findIndex((t, i) => isSea(i) && t.neighbors.every((n) => isSea(n)));
const SETS: [string, UnitType[], UnitType[], number[]][] = [
  ['infantry v infantry', ['infantry', 'infantry', 'infantry'], ['infantry', 'infantry'], Object.values(TERRAIN)],
  ['mixed v mixed', ['infantry', 'infantry', 'infantry', 'infantry', 'tank', 'mech', 'artillery'], ['infantry', 'infantry', 'infantry', 'infantry', 'tank', 'mech', 'artillery'], Object.values(TERRAIN)],
  ['6 tanks v 1 infantry', ['tank', 'tank', 'tank', 'tank', 'tank', 'tank'], ['infantry'], Object.values(TERRAIN)],
  ['one v one tank', ['tank'], ['tank'], Object.values(TERRAIN)],
  ['ships v ships', ['destroyer', 'destroyer', 'cruiser'], ['destroyer', 'destroyer', 'cruiser'], [sea]],
  ['submarines', ['destroyer', 'cruiser'], ['submarine', 'submarine'], [sea]],
];
const NIGHT = Number(process.argv[3] ?? 0.6);
const pct = (x: number) => `${Math.round(x * 100)}%`.padStart(5);
console.log('attacker plays      set                  sight | A blind when planning rounds 2-8 | D blind | first sight (round) | never met | never a shot | A wins');
for (const human of [false, true]) for (const [name, a, d, tiles] of SETS) for (const vis of name.startsWith('s') ? [NIGHT] : [1, NIGHT, NIGHT * 0.6]) {
  let n = 0, plan = 0, blindA = 0, blindD = 0, first = 0, met = 0, noShot = 0, won = 0;
  for (const tile of tiles) for (let k = 1; k <= seeds * (tiles.length === 1 ? 5 : 1); k++) {
    const b = createWego({ tile, seed: k * 7919 + tile, vis, attacker: 'A', defender: 'D', units: [
      ...a.map((type, i) => ({ id: `A${i}`, owner: 'A', type })), ...d.map((type, i) => ({ id: `D${i}`, owner: 'D', type, ...(isSea(tile) ? {} : { pos: { u: 0.35 + ((i * 0.37) % 0.3), v: 0.35 + ((i * 0.61) % 0.3) }, facing: 180, dig: 1 }) })),
    ] });
    let at = 0, shot = false;
    const known = (s: WSide) => [...knownEnemies(b, s)].some((id) => { const u = b.units.find((x) => x.id === id); return u && u.state !== 'dead' && u.state !== 'gone'; });
    for (let r = 1; r <= MAX_ROUNDS && !b.result; r++) {
      const ka = known('A'), kd = known('D');
      if (r > 1) { plan++; if (!ka) blindA++; if (!kd) blindD++; }
      // a person who does not know the field: everybody straight at the middle of the enemy's half, then wait there
      setOrders(b, 'A', human && !ka ? Object.fromEntries(b.units.filter((u) => u.side === 'A').map((u) => [u.id, { k: 'move' as const, to: b.report?.A ? [b.report.A[0], b.report.A[1]] as [number, number] : b.objective, speed: 'normal' as const }])) : planOrders(b, 'A'));
      setOrders(b, 'D', planOrders(b, 'D'));
      runRound(b);
      if (!at && (known('A') || known('D'))) at = r;
      shot ||= b.events.some((e) => e.k === 'hit' || e.k === 'miss' || e.k === 'loss' || e.k === 'kill');
    }
    n++; if (at) { met++; first += at; } if (!shot) noShot++; if (b.result?.winner === 'A') won++;
  }
  console.log((human ? 'straight ahead' : 'AI').padEnd(18), name.padEnd(20), String(vis).padEnd(5), '|', pct(blindA / plan), '|', pct(blindD / plan), '|', (first / Math.max(1, met)).toFixed(1), '|', pct(1 - met / n), '|', pct(noShot / n), '|', pct(won / n));
}
