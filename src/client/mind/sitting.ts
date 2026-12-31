/** One sitting at a game: how long it has lasted, and what came of it. Kept on this device only and never sent anywhere.
 *
 *  Why it is here: a strategy game has no natural end to an evening, and what a player remembers of it is mostly its last minutes.
 *  So a sitting gets a place to stop (a line in the turn's report, never a pop-up) and a good ending (what it left behind, on the
 *  home screen). Nothing here rewards playing longer or coming back. */
import type { GameState, Player } from '../../shared/types';

/** What a nation has to show for itself. */
export interface Tally { cities: number; techs: number; works: number; halls: number; embassies: number; treaties: number; won: number; fought: number; calm: number }
export interface Sitting { game: string; mins: number; at: number; from: Tally; now: Tally; turn: number; to: number; rested: number; restTurn?: number; closed?: boolean }

export const REST_EVERY = 50;
/** Away for longer than this and it is a new sitting. */
const BREAK = 30 * 60_000, SHOWN_FOR = 12 * 3_600_000;
const KEY = 'annex.sitting', REST = 'annex.rest';

export function tallyOf(s: GameState, p: Player): Tally {
  let cities = 0, halls = 0;
  for (const t of s.tiles) { cities += t.cities[p.id] ?? 0; halls += t.cultural?.[p.id] ?? 0; }
  return {
    cities, halls, techs: p.research?.length ?? 0, works: p.works?.length ?? 0, embassies: p.embassies?.length ?? 0,
    treaties: (s.treaties ?? []).filter((t) => t.status === 'in_force' && t.parties.includes(p.id)).length,
    won: p.record?.won ?? 0, fought: (p.record?.won ?? 0) + (p.record?.lost ?? 0), calm: Math.round(p.stability ?? 0),
  };
}

export const loadSitting = (): Sitting | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Sitting | null; } catch { return null; } };
const save = (x: Sitting) => { try { localStorage.setItem(KEY, JSON.stringify(x)); } catch { /* private mode */ } };
export const wantsRest = () => { try { return localStorage.getItem(REST) !== 'off'; } catch { return true; } };
export const setWantsRest = (on: boolean) => { try { localStorage.setItem(REST, on ? 'on' : 'off'); } catch { /* private mode */ } };

/** The sitting after `mins` more minutes at the game. Time to rest is only ever told at the start of a turn. */
export function sit(was: Sitting | null, s: GameState, p: Player, mins: number, now: number): Sitting {
  const t = tallyOf(s, p);
  if (!was || was.game !== s.id || now - was.at > BREAK || was.turn > s.turn) return { game: s.id, mins: 0, at: now, from: t, now: t, turn: s.turn, to: s.turn, rested: 0 };
  const x: Sitting = { ...was, mins: was.mins + mins, at: now, now: t, to: s.turn, closed: undefined };
  if (s.turn > was.to && Math.floor(x.mins / REST_EVERY) > was.rested) { x.rested = Math.floor(x.mins / REST_EVERY); x.restTurn = s.turn; }
  return x;
}
/** Called about once a minute while the game is in front, and whenever a turn begins. */
export function keepSitting(s: GameState, p: Player, mins: number) { const x = sit(loadSitting(), s, p, mins, Date.now()); save(x); return x; }

export type Gain = 'techs' | 'works' | 'treaties' | 'embassies' | 'halls' | 'cities' | 'calm' | 'peace' | 'won' | 'turns';
/** The three best things that came of it, what people made before what armies took. Always at least one, and always true. */
export function gains(x: Sitting): { id: Gain; n: number }[] {
  const d = (k: keyof Tally) => x.now[k] - x.from[k], turns = x.to - x.turn, l: { id: Gain; n: number }[] = [];
  for (const k of ['works', 'treaties', 'techs', 'embassies', 'halls', 'cities'] as const) if (d(k) > 0) l.push({ id: k, n: d(k) });
  if (turns >= 2 && !d('fought')) l.push({ id: 'peace', n: turns });
  if (d('calm') >= 5) l.push({ id: 'calm', n: d('calm') });
  if (d('won') > 0) l.push({ id: 'won', n: d('won') });
  if (l.length < 3 && turns > 0 && !l.some((g) => g.id === 'peace')) l.push({ id: 'turns', n: turns });
  return l.slice(0, 3);
}
/** The last sitting, if it was today, had something in it and has not been put away. */
export function lastSitting(now = Date.now()) { const x = loadSitting(); return x && !x.closed && now - x.at < SHOWN_FOR && x.to > x.turn && gains(x).length ? x : null; }
export function putAway() { const x = loadSitting(); if (x) save({ ...x, closed: true }); }
