// What a nuclear explosion leaves behind: radiation (nothing is produced or built, then a slow rebuilding at half
// output) and an electromagnetic pulse (radars, air defences, airbases, missiles and vehicles go dead for a while).
import { BLAST, MOVE_CAP, UNITS } from '../data';
import { tilesWithin } from '../map';
import type { GameState, Unit } from '../types';
import { scar } from './scars';

const of = (s: GameState, t: number) => s.tiles[t]?.fallout;
/** Turns left, counting this one (0: none). */
const left = (s: GameState, until: number | undefined) => (until ? Math.max(0, until - s.turn + 1) : 0);
export const hotTurns = (s: GameState, t: number) => left(s, of(s, t)?.hot);
export const rebuildTurns = (s: GameState, t: number) => left(s, of(s, t)?.rebuilt);
export const empTurns = (s: GameState, t: number) => left(s, of(s, t)?.emp);
/** Too radioactive to work or build in. */
export const irradiated = (s: GameState, t: number) => hotTurns(s, t) > 0;
/** Electronics are dead here. */
export const jammed = (s: GameState, t: number) => empTurns(s, t) > 0;
/** Share of its normal output a territory gives: none while radioactive, half while it is being rebuilt. */
export const outputShare = (s: GameState, t: number) => (irradiated(s, t) ? 0 : rebuildTurns(s, t) > 0 ? 0.5 : 1);

/** Vehicles, guns, ships and aircraft; people on foot and submarines under water carry on. */
const wired = (u: Unit) => u.type !== 'infantry' && u.type !== 'general' && u.type !== 'submarine';
export function stun(s: GameState, u: Unit) {
  if (wired(u) && UNITS[u.type] && jammed(s, u.tile)) u.moveUsed = Math.max(u.moveUsed, MOVE_CAP[u.type]);
}

/** Radiation and the pulse spread from ground zero. Returns how many territories turned radioactive. */
export function spreadBlast(s: GameState, tile: number) {
  let hot = 0;
  for (const [t, d] of tilesWithin(tile, BLAST.length - 1)) {
    const b = BLAST[d], f = (s.tiles[t].fallout ??= { hot: 0, rebuilt: 0, emp: 0 });
    if (b.hot) { f.hot = Math.max(f.hot, s.turn + b.hot); f.rebuilt = Math.max(f.rebuilt, s.turn + b.hot + b.rebuild); hot++; scar(s, t, d === 0 ? 1 : 0.5, 1, f.hot); }
    f.emp = Math.max(f.emp, s.turn + b.emp);
    if (d === 0) f.zero = (f.zero ?? 0) + 1;
  }
  for (const u of Object.values(s.units)) if (!u.battle) stun(s, u);
  return hot;
}
/** Start of a turn: forget what has healed. */
export function clearBlast(s: GameState) {
  s.tiles.forEach((ts, t) => { if (ts.fallout && !rebuildTurns(s, t) && !hotTurns(s, t) && !empTurns(s, t)) delete ts.fallout; });
}
