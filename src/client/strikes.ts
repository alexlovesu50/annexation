// Missiles on their way: when each one flies, is shot at and comes down, worked out once for the globe, the flat map and
// for what the maps hold back until it happens (the units that die, the fallout, the satellite that is hit).
import { useEffect, useMemo, useRef, useState } from 'react';
import { TILES, hexDistance } from '../shared/map';
import { feel, touchOfStrike } from './haptic';
import type { GameState, Interceptor, MissileEvent } from '../shared/types';

export interface Attempt extends Interceptor { /** seconds after the start: leaves its launcher, meets the missile */ go: number; meet: number; f: number }
export interface Strike extends MissileEvent { key: number; wait: number; dur: number; /** where on its way it is stopped (1: it arrives) */ stop: number; end: number; tries: Attempt[] }

const STAGGER = 1.6;
/** A path stays this many seconds after the flight, then takes that many to go out, from where it began to where it ended. */
export const HOLD = 1, FADE = 4.4;
/** The flight plan of launches seen for the first time together: one after the other. */
export function planStrikes(events: MissileEvent[]): Strike[] {
  return events.filter((e) => e.leg !== 'up' || e.from >= 0).map((e, i) => {
    const far = e.from >= 0 ? hexDistance(e.from, e.to, 16) : 0;
    const dur = e.kind === 'ASAT' ? 4.2 : e.leg === 'up' ? 4 : e.leg === 'down' || e.from < 0 ? 5.5 : Math.min(9, 5 + far * 0.32);
    let ships = 0, guns = 0;
    const tries = (e.shots ?? []).map((x): Attempt => {
      const f = x.sea ? 0.5 + 0.13 * ships++ : 0.8 + 0.1 * guns++, meet = f * dur;
      return { ...x, f, meet, go: Math.max(0.1, meet - 2.6) };
    });
    const hit = tries.find((x) => x.hit), stop = hit ? hit.f : 1;
    return { ...e, key: e.id ?? 0, wait: i * STAGGER, dur, stop, end: dur * stop, tries };
  });
}
/** Launches not seen before (never those already there when the page opened). */
export function useFresh(events: MissileEvent[] | undefined): Strike[] {
  const seen = useRef<number | null>(null), kept = useRef<{ of: MissileEvent[] | undefined; list: Strike[] }>({ of: undefined, list: [] });
  if (kept.current.of !== events || seen.current === null) {
    const last = events?.at(-1)?.id ?? 0, fresh = seen.current === null ? [] : (events ?? []).filter((e) => (e.id ?? 0) > seen.current!);
    seen.current = Math.max(seen.current ?? 0, last);
    kept.current = { of: events, list: planStrikes(fresh) };
  }
  return kept.current.list;
}

const OUTCOME = /^(🛡|🛰💥|☢ Detonation|☢ Radiation)/;
/** The game as the maps show it: what a missile destroys stays until the missile is there, and so does the news of it. */
export function useStaged(s: GameState, me: string): GameState {
  const fresh = useFresh(s.missileEvents), before = useRef(s), holds = useRef<{ key: number; tiles: number[]; old: GameState; sat?: string; nuke?: number; chat: number }[]>([]);
  const [, tick] = useState(0), timers = useRef<number[]>([]);
  const added = useRef<Strike[] | null>(null);
  if (added.current !== fresh) {
    added.current = fresh;
    for (const e of fresh) {
      const hit = e.leg !== 'up' && (e.kind === 'ASAT' ? e.result === 'hit' : e.stop === 1);
      const ring = [e.to, ...TILES[e.to].neighbors], tiles = !hit || e.kind === 'ASAT' ? [] : e.nuclear ? [...new Set(ring.flatMap((t) => [t, ...TILES[t].neighbors]))] : [e.to];
      if (e.leg !== 'up') holds.current.push({ key: e.key, tiles, old: before.current, sat: e.kind === 'ASAT' && hit ? e.sat?.body.id : undefined, nuke: hit && e.nuclear ? e.to : undefined, chat: before.current.chat.at(-1)?.id ?? 0 });
    }
  }
  useEffect(() => {
    for (const e of fresh) if (e.leg !== 'up') timers.current.push(window.setTimeout(() => { holds.current = holds.current.filter((h) => h.key !== e.key); tick((n) => n + 1); }, (e.wait + e.end) * 1000));
  }, [fresh]);
  // and in the hand of whoever it concerns
  useEffect(() => {
    for (const e of fresh) { const t = touchOfStrike(e, me); if (t) timers.current.push(window.setTimeout(() => feel(t), (e.wait + e.end) * 1000)); }
  }, [fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const key = holds.current.map((h) => h.key).join();
  const shown = useMemo(() => {
    if (!key) return s;
    const tiles = [...s.tiles], units = { ...s.units }, sats = [...(s.satellites ?? [])];
    for (const h of [...holds.current].reverse()) {
      for (const t of h.tiles) tiles[t] = h.old.tiles[t];
      const on = new Set(h.tiles);
      for (const u of Object.values(h.old.units)) if (on.has(u.tile) && !s.units[u.id]) units[u.id] = u;
      const sat = h.sat && h.old.satellites?.find((x) => x.id === h.sat);
      if (sat && !sats.some((x) => x.id === sat.id)) sats.push(sat);
    }
    const from = Math.min(...holds.current.map((h) => h.chat)), cut = s.chat.findIndex((m) => m.id > from && m.from === 'system' && OUTCOME.test(m.text));
    const due = new Set(holds.current.map((h) => h.nuke)), news = s.news?.filter((n) => !(n.kind === 'nuke_strike' && n.turn === s.turn && due.has(n.tile)));
    return { ...s, tiles, units, satellites: sats, news, chat: cut < 0 ? s.chat : s.chat.slice(0, cut) };
  }, [s, key]);
  useEffect(() => { before.current = shown; });
  return shown;
}
