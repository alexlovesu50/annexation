// The faces of a nation: the skin its leader chose for themself, and how many soldiers of other origins serve beside
// their own people, which follows from how open the borders are. Only a matter of looks: it changes no figure of the game.
import type { MigrationPolicy, Player, Society } from './types';

/** Skins to choose from, light to deep. */
export const SKINS = ['#f0cbb0', '#ddae88', '#c68e62', '#a06a42', '#774729', '#4b2b1b'] as const;
/** A choice as it comes from outside; undefined: none made. */
export const skinOf = (x: unknown): number | undefined => (Number.isInteger(x) && (x as number) >= 0 && (x as number) < SKINS.length ? (x as number) : undefined);

/** The share of soldiers of other origins that each policy leads to in time. */
const MIX: Record<MigrationPolicy, number> = { open: 0.8, managed: 0.35, closed: 0.04 };
/** Every turn the ranks come a quarter of the way nearer to it; those born abroad add to it. */
export function mingle(q: Society) {
  const now = q.mix ?? MIX[q.immigration], to = Math.min(0.95, MIX[q.immigration] + q.foreign / 2);
  q.mix = Math.round((now + (to - now) / 4) * 1000) / 1000;
}

/** What the picture of a nation's people needs. */
export interface Folk { own: number; mix: number }
export const folkOf = (p: Pick<Player, 'skin' | 'color' | 'soc'> | undefined): Folk => ({
  own: p?.skin ?? ((parseInt((p?.color ?? '').replace(/\W/g, '').slice(0, 6), 16) || 0) % SKINS.length),
  mix: Math.round((p?.soc?.mix ?? MIX[p?.soc?.immigration ?? 'managed']) * 20) / 20,
});

/** Squads that look different from one another. */
const SQUADS = 6;
/** The skins of a squad of four and, last, of the general, who is always of the leader's. `which`: anything that tells squads apart. */
export function facesOf(f: Folk, which: string): number[] {
  let h = 7; for (let i = 0; i < which.length; i++) h = (h * 31 + which.charCodeAt(i)) >>> 0;
  const v = h % SQUADS;
  // the places of all the squads are filled in a scattered order, so that together they hold just the share they should
  return [0, 1, 2, 3].map((i) => (((((v * 4 + i) * 7) % 24) + 0.5) / 24 < f.mix ? (f.own + 1 + ((v * 3 + i * 2) % (SKINS.length - 1))) % SKINS.length : f.own)).concat(f.own);
}
