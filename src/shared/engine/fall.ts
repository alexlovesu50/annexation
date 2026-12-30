// The moment a capital falls: does the nation live on (exile.ts), and with whose help? Kept apart from the rest of
// exile.ts because helpers.ts calls it, and must not load half the engine to do so.
import { isLand } from '../map';
import type { GameState, Player } from '../types';
import { activeHumans, ownCities } from './helpers';
import { allied, relationOf } from './worldrules';

/** What a government has to go on when it leaves. */
const BACKING_START = 4;

/** Called when a capital falls. False when the nation is out for good. */
export function goIntoExile(s: GameState, p: Player, by?: string): boolean {
  if (activeHumans(s).filter((x) => x.id !== p.id).length < 2 || s.turn < 1) return false;
  const ever = new Set((s.chron ?? []).flatMap((c) => c.own.filter(([, o]) => o === p.id).map(([t]) => t)));
  s.tiles.forEach((_, t) => { if (ownCities(s, t, p.id) > 0) ever.add(t); });
  if (p.capitalTile !== null) ever.add(p.capitalTile);
  p.exile = { since: s.turn, home: [...ever].filter(isLand), power: BACKING_START, unrest: {}, by, returns: p.returns, fresh: true };
  pickHost(s, p);
  p.ousted = undefined;
  return true;
}
/** Allies first, then whoever likes the nation best; never the conqueror. */
export function pickHost(s: GameState, p: Player) {
  const e = p.exile!, all = activeHumans(s).filter((x) => x.id !== p.id && x.id !== e.by);
  const best = all.sort((a, b) => Number(allied(s, p.id, b.id)) - Number(allied(s, p.id, a.id)) || relationOf(s, p.id, b.id) - relationOf(s, p.id, a.id))[0];
  e.host = best?.id;
}
