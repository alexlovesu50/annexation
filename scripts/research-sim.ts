// How fast AI nations learn. Usage: npx tsx scripts/research-sim.ts <seed> <turns>
import { applyAction, createGame } from '../src/shared/engine';
import { botAction } from '../src/shared/bot';
import { STARTER_KITS, TECH_TRACKS } from '../src/shared/data';
import type { Action, GameState } from '../src/shared/types';

const [seed, turns] = process.argv.slice(2).map(Number);
const must = (s: GameState, pid: string, a: Action) => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(`${a.t}: ${r.error}`); return r.state; };
let s = createGame('g', 'p1', 'Host', seed);
s.players[0].isBot = true;
for (let i = 0; i < 3; i++) s = must(s, 'p1', { t: 'addBot' });
s = must(must(s, 'p1', { t: 'updateSettings', settings: { kit: structuredClone(STARTER_KITS[0]) } }), 'p1', { t: 'startGame' });
const row = () => {
  const ps = s.players.filter((p) => !p.isIndependent && p.alive), avg = (f: (p: typeof ps[number]) => number) => (ps.reduce((a, p) => a + f(p), 0) / Math.max(1, ps.length)).toFixed(1);
  const units = Object.values(s.units);
  console.log([seed, s.turn, avg((p) => p.research?.length ?? 0), avg((p) => TECH_TRACKS.reduce((a, k) => a + (p.tech?.[k] ?? 0), 0)), avg((p) => p.tech?.radar ?? 0), avg((p) => p.tech?.sam ?? 0), avg((p) => (p.hasEnrichTech ? 1 : 0)), avg((p) => units.filter((u) => u.owner === p.id && u.type === 'sam').length), avg((p) => units.filter((u) => u.owner === p.id).length), avg((p) => p.fin?.gdp ?? 0), avg((p) => p.projects?.length ?? 0)].join('\t'));
};
let last = 0;
for (let i = 0; i < 90000 && s.turn <= turns && s.phase !== 'gameover'; i++) {
  if (s.turn !== last) { last = s.turn; if (last % 5 === 0) row(); }
  let moved = false;
  for (const p of s.players) { if (!p.isBot) continue; const a = botAction(s, p.id); if (!a) continue; const r = applyAction(s, p.id, a); if (!r.ok) continue; s = r.state; moved = true; break; }
  if (!moved) { for (const p of s.players) if (p.isBot) { const a = botAction(s, p.id); if (a) console.log('stuck', p.name, p.botStyle, JSON.stringify(a), (applyAction(s, p.id, a) as { error?: string }).error); } break; }
}
console.log(seed, 'end', s.turn, s.phase, s.phase === 'gameover' ? JSON.stringify((s as unknown as { winner?: unknown; victory?: unknown }).winner ?? '') : '');
