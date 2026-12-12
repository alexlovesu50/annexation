import type { GameState } from '../types';
import { activeHumans, log, soleCityOwner, systemChat } from './helpers';

export function checkVictory(s: GameState): boolean {
  if (s.phase === 'gameover') return true;
  const alive = activeHumans(s);
  let winner: string | null = null;
  let reason = '';
  if (alive.length === 1 && s.players.filter((p) => !p.isIndependent).length > 1) {
    winner = alive[0].id;
    reason = 'every other capital has fallen';
  } else if (alive.length === 0) {
    s.phase = 'gameover';
    s.winReason = 'Mutual destruction — nobody survived.';
    return true;
  } else {
    const resourceTiles = s.tiles.map((t, i) => [i, t] as const)
      .filter(([, t]) => t.sources.grain + t.sources.iron + t.sources.oil > 0);
    if (resourceTiles.length) {
      const owners = new Set(resourceTiles.map(([i]) => soleCityOwner(s, i)));
      if (owners.size === 1) {
        const o = [...owners][0];
        if (o && alive.some((p) => p.id === o)) { winner = o; reason = 'annexed every strategic resource'; }
      }
    }
  }
  if (!winner) return false;
  s.phase = 'gameover';
  s.winner = winner;
  const name = s.players.find((p) => p.id === winner)!.name;
  s.winReason = `${name} wins — ${reason}!`;
  log(s, s.winReason);
  systemChat(s, `🏆 ${s.winReason}`);
  return true;
}
