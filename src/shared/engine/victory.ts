import { TECH } from '../tech';
import type { GameState, Player } from '../types';
import { mastered } from './space';
import { relationOf } from './worldrules';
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
  if (!winner) for (const p of alive) {
    const won = victoryProgress(s, p).find((v) => v.value >= 1);
    if (won) { winner = p.id; reason = won.reason; break; }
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

// ---------- other roads to victory: economy, culture, diplomacy, science ----------
export const ECON_TURNS = 6;          // turns in a row with the world's largest economy by a wide margin
export const CULTURE_WIN = 400;
export const RESOLUTIONS_WIN = 6;
export const TECH_WIN = 30;
const rivals = (s: GameState) => activeHumans(s);
export const econShare = (s: GameState, p: Player) => {
  const total = rivals(s).reduce((a, x) => a + (x.fin?.gdp ?? 0), 0);
  return total > 0 ? (p.fin?.gdp ?? 0) / total : 0;
};
export const econThreshold = (s: GameState) => (rivals(s).length >= 4 ? 0.4 : 0.5);

/** Each turn: who holds the economic lead (called at the start of the economic phase). */
export function trackVictory(s: GameState) {
  const t = (s.victoryTrack ??= { econ: {} });
  for (const p of rivals(s)) t.econ[p.id] = rivals(s).length >= 3 && econShare(s, p) >= econThreshold(s) ? (t.econ[p.id] ?? 0) + 1 : 0;
}

/** How close a nation is to each victory (1 = won). */
export function victoryProgress(s: GameState, p: Player) {
  const others = rivals(s).filter((x) => x.id !== p.id);
  const many = rivals(s).length >= 3;
  const culture = p.culture ?? 0, rival = Math.max(0, ...others.map((x) => x.culture ?? 0));
  const passed = (s.assembly?.history ?? []).filter((h) => h.by === p.id && h.passed).length;
  const rel = others.length ? others.reduce((a, x) => a + relationOf(s, p.id, x.id), 0) / others.length : 0;
  const techs = p.research?.length ?? 0;
  const streak = s.victoryTrack?.econ[p.id] ?? 0;
  const min = (...xs: number[]) => Math.max(0, Math.min(1, ...xs));
  return [
    { id: 'econ', label: 'Economic hegemony', reason: 'held the world economy for six turns',
      detail: `${Math.round(econShare(s, p) * 100)}% of world output (needs ${Math.round(econThreshold(s) * 100)}% for ${ECON_TURNS} turns in a row) · ${streak}/${ECON_TURNS}`,
      value: many ? min(streak / ECON_TURNS) : 0 },
    { id: 'culture', label: 'Cultural victory', reason: 'became the cultural centre of the world',
      detail: `Culture ${Math.round(culture)}/${CULTURE_WIN}, and twice any other nation (${Math.round(rival)})`,
      value: min(culture / CULTURE_WIN, rival > 0 ? culture / (2 * rival) : 1) },
    { id: 'diplo', label: 'Diplomatic victory', reason: 'led the world through the Assembly',
      detail: `${passed}/${RESOLUTIONS_WIN} of your resolutions passed · average relations ${Math.round(rel)}/50`,
      value: many ? min(passed / RESOLUTIONS_WIN, rel / 50) : 0 },
    { id: 'science', label: 'Scientific victory', reason: 'mastered science and geostationary orbit',
      detail: `${techs}/${TECH_WIN} of ${TECH.length} technologies · geostationary orbit ${mastered(p, 'geo') ? '✓' : '✗'}`,
      value: min(techs / TECH_WIN, mastered(p, 'geo') ? 1 : 0.99) },
  ];
}
