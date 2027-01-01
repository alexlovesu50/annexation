/** What this device remembers of the story and the guide: shown once, reopened from the handbook. */
import { useSyncExternalStore } from 'react';
import type { GameState, Player } from '../../shared/types';
import type { Said } from './brief';
import { CHAPTERS, type Chapter, type Goal } from './chapters';
import type { AideId } from './aides';
import type { Posted } from '../mind/letters';
import type { PathId } from '../../shared/paths';

interface Kept { story?: boolean; tour?: boolean; guide?: 'on' | 'over'; game?: string; done?: string[]; brief?: boolean; said?: Said; aide?: AideId; aim?: PathId; office?: boolean; letter?: Posted; letterOpen?: boolean }
const KEY = 'annex.elena';
let kept: Kept = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Kept; } catch { return {}; } })();
const subs = new Set<() => void>();
export function keep(x: Partial<Kept>) {
  kept = { ...kept, ...x };
  try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
export const useKept = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => kept, () => kept);

const nameOf = (c: number, g: Goal) => `${c}.${g.id}`;
/** Ticks off what the state shows to be done. What was done in another game counts for that game only. */
export function markGoals(s: GameState, p: Player) {
  if (kept.guide !== 'on') return;
  const had = kept.game === s.id ? kept.done ?? [] : [];
  const fresh = CHAPTERS.flatMap((c, i) => (c.from > s.turn ? [] : c.goals.filter((g) => !had.includes(nameOf(i, g)) && (g.done?.(s, p) ?? false)).map((g) => nameOf(i, g))));
  if (kept.game !== s.id || fresh.length) keep({ game: s.id, done: [...had, ...fresh] });
}
export const tick = (c: number, ids: string[]) => keep({ done: [...new Set([...(kept.done ?? []), ...ids.map((id) => `${c}.${id}`)])] });
export interface Now { at: number; chapter: Chapter; goals: (Goal & { ok: boolean })[]; done: boolean; last: boolean }
/** The chapter in front: the first one with something left to do, or the last one finished until the next opens. */
export function chapterNow(k: Kept, s: GameState, p: Player): Now | null {
  if (k.guide !== 'on') return null;
  const done = k.game === s.id ? k.done ?? [] : [];
  let last: Now | null = null;
  for (let at = 0; at < CHAPTERS.length && CHAPTERS[at].from <= s.turn; at++) {
    const chapter = CHAPTERS[at];
    // a thing that cannot be done now (no session to vote in) is left out rather than blocking the chapter
    const goals = chapter.goals.map((g) => ({ ...g, ok: done.includes(nameOf(at, g)) || !!g.done?.(s, p) })).filter((g) => g.ok || !g.open || g.open(s, p));
    last = { at, chapter, goals, done: goals.every((g) => g.ok), last: at === CHAPTERS.length - 1 };
    if (!last.done) return last;
  }
  return last;
}
