// Battles are filmed round by round, so that everyone can watch them again. The game itself keeps only the list of
// films (a few words each); the pictures are far too big for that and go to whoever holds the camera: the server.
import type { Battle, FilmCard, FilmFrame, GameState } from '../types';
import { battleConditions } from '../wego/conditions';

/** Set by the server. Without a camera (tests, the AI's own reckoning) nothing is kept but the list. */
export const camera: { shoot?: (room: string, film: FilmCard, frame: FilmFrame) => void; drop?: (room: string, id: string) => void } = {};
/** How many films a game keeps; the oldest goes first. */
export const FILMS_KEPT = 12;

const rolling = (s: GameState, b: Battle) => s.films?.find((f) => f.battle === b.id && !f.winner);

/** One round (or, in the air, one move) goes on film. */
export function shoot(s: GameState, b: Battle) {
  let f = rolling(s, b);
  if (!f) {
    const n = s.films?.filter((x) => x.battle === b.id).length ?? 0;   // several nations in turn may fight over the same place
    f = { id: `${s.turn}-${b.id}-${n}`, battle: b.id, turn: s.turn, tile: b.tile, domain: b.domain, attacker: b.attacker, defender: b.defender, rounds: 0, cond: battleConditions(s, b.tile) };
    s.films = [...(s.films ?? []), f];
    while (s.films.length > FILMS_KEPT) { const old = s.films.shift()!; camera.drop?.(s.id, old.id); }   // taken off the list even without a camera
  }
  f.rounds++;
  camera.shoot?.(s.id, f, b.wego ? { w: b.wego } : { pieces: b.pieces, turn: b.turn });
}

/** The battle is decided. */
export function lastShot(s: GameState, b: Battle, winner: string, reason: string) {
  const f = rolling(s, b);
  if (f) { f.winner = winner; f.reason = reason; }
}
