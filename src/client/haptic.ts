// Haptics: what happens is felt in the hand. Every pulse is so short that it is a tap and not a buzz; stronger means a
// little longer and more of them. Only phones that let a page do this (Android) answer. Can be switched off in the settings.
import { useSyncExternalStore } from 'react';
import type { Strike } from './strikes';
import type { WEvent } from '../shared/wego/sim';

const KEY = 'annex.haptic';
export const TOUCH = {
  tap: [9],                               // something of theirs is hit, a missile is stopped
  knock: [17],                            // one of mine is hit
  click: [12, 30, 18],                    // a switch goes over: leaving the game
  thud: [24, 38, 13],                     // one of mine is lost, a bomb falls on me
  blow: [27, 42, 21, 58, 12],             // a missile lands on me
  quake: [28, 36, 28, 46, 24, 64, 18, 90, 11],   // a nuclear one
} as const;
export type Touch = keyof typeof TOUCH;
const RANK: Touch[] = ['tap', 'knock', 'click', 'thud', 'blow', 'quake'];
const length = (t: Touch) => TOUCH[t].reduce((a, b) => a + b, 0);

let on = true;
try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* private mode */ }
const subs = new Set<() => void>();
export const canFeel = () => typeof navigator !== 'undefined' && 'vibrate' in navigator;
export const useHaptics = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => on, () => on);
export function setHaptics(v: boolean) {
  on = v;
  try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch { /* private mode */ }
  if (v) feel('click'); else if (canFeel()) navigator.vibrate(0);
  subs.forEach((f) => f());
}

/** In a hail of hits single taps must stay apart, or they run together into a buzz: after one there is a rest, which only
 *  something stronger may break. */
const REST = 150;
let last: { rank: number; until: number } = { rank: -1, until: 0 };
export function feel(t: Touch, now = performance.now()): boolean {
  const rank = RANK.indexOf(t);
  if (!on || !canFeel() || document.hidden || (now < last.until && rank <= last.rank)) return false;
  last = { rank, until: now + length(t) + REST };
  try { return navigator.vibrate([...TOUCH[t]]); } catch { return false; }
}

/** What a missile is to this player, at the moment its flight ends. */
export function touchOfStrike(e: Pick<Strike, 'leg' | 'stop' | 'kind' | 'result' | 'nuclear' | 'victim' | 'owner'>, me: string): Touch | null {
  if (e.leg === 'up' || (e.victim !== me && e.owner !== me)) return null;
  const hit = e.kind === 'ASAT' ? e.result === 'hit' : e.stop === 1;
  if (e.victim !== me) return hit ? 'tap' : null;
  return !hit ? 'tap' : e.kind === 'ASAT' ? 'thud' : e.nuclear ? 'quake' : 'blow';
}
/** What an event in a battle is to the side that is watching. `sideOf`: the side of a unit or an aircraft. */
export function touchOfEvent(e: Pick<WEvent, 'k' | 'a' | 'b' | 'n'>, my: 'A' | 'D' | null, sideOf: (id?: string) => string | undefined): Touch | null {
  if (!my) return null;
  switch (e.k) {
    case 'loss': return sideOf(e.b) === my ? 'knock' : null;
    case 'kill': case 'shotdown': return sideOf(e.b) === my ? 'thud' : 'tap';
    case 'stop': return e.n ? 'tap' : null;
    case 'boom': return sideOf(e.b) === my ? 'thud' : 'tap';
    case 'strike': case 'bombs': return sideOf(e.a) === my ? 'tap' : 'thud';
    default: return null;
  }
}
/** The side a player fights on, also when somebody else gives the orders for them. */
export const handOf = (b: { attacker: string; defender: string }, me: string): 'A' | 'D' | null => (b.attacker === me ? 'A' : b.defender === me ? 'D' : null);
