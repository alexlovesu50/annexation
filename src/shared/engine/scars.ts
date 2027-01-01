// What war leaves on a town, and how it heals. This is for the eye only: output, prices and cities are not touched by it
// (the radiation of a nuclear explosion is, see blast.ts).
import type { GameState } from '../types';
import { news } from './helpers';

/** Turns (quarters) until a town razed to the ground stands again. */
export const HEAL_TURNS = 8;
/** From here on a town remembers: it keeps a garden where it was hit worst. */
const DEEP = 0.3;

/** How much of the town lies in ruins: 0 … 1. */
export function ruined(s: GameState, t: number): number {
  const c = s.tiles[t]?.scar; if (!c) return 0;
  return Math.max(0, Math.min(1, c.hurt - Math.max(0, s.turn - c.from) / HEAL_TURNS));
}
/** Turns until nothing of it is left (0: whole). */
export const healTurns = (s: GameState, t: number) => { const c = s.tiles[t]?.scar; return c && ruined(s, t) > 0 ? Math.ceil(Math.max(0, c.from - s.turn) + ruined(s, t) * HEAL_TURNS - 1e-6) : 0; };

/** What the eye sees of it. `mood`: still burning, lying silent (nobody may go there), or being rebuilt. */
export interface TownScar { ruin: number; mood: 'burn' | 'still' | 'build' }
export function scarOf(s: GameState, t: number): TownScar | null {
  const c = s.tiles[t]?.scar; if (!c) return null;
  const ruin = Math.round(ruined(s, t) * HEAL_TURNS) / HEAL_TURNS;
  return { ruin, mood: ruin && c.hit === s.turn ? 'burn' : ruin && s.turn <= c.from ? 'still' : 'build' };
}

/** Bombs, shells and fire reach the town. `most`: what they can do at worst; `until`: nobody can rebuild before that turn is over. */
export function scar(s: GameState, t: number, much: number, most = 0.875, until = s.turn) {
  const ts = s.tiles[t]; if (!ts || !Object.values(ts.cities).some((n) => n > 0)) return;
  const was = ruined(s, t), hurt = Math.max(was, Math.min(most, was + much));
  ts.scar = { hurt, from: Math.max(until, ts.scar?.from ?? 0), hit: s.turn, worst: Math.max(hurt, ts.scar?.worst ?? 0) };
}

/** Start of a turn: a town that stands again is in the papers; small damage is forgotten. */
export function healScars(s: GameState) {
  s.tiles.forEach((ts, t) => {
    const c = ts.scar; if (!c) return;
    const owner = Object.entries(ts.cities).sort((a, b) => b[1] - a[1])[0];
    if (!owner?.[1]) { delete ts.scar; return; }
    if (ruined(s, t) > 0 || c.hurt === 0) return;
    if (c.worst < DEEP) { delete ts.scar; return; }
    ts.scar = { hurt: 0, from: s.turn, hit: c.hit, worst: c.worst };
    news(s, { kind: 'rebuilt', a: owner[0], n: Math.max(1, s.turn - c.hit), tile: t, tone: 2 });
  });
}
