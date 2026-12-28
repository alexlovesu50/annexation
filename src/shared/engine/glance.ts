// What the list of rooms on the home screen tells about a game. Nothing the player could not see on the map.
import type { GameState } from '../types';

export interface GlanceNation { name: string; color: string; /** territories it has cities in */ lands: number; you?: true; bot?: true; fallen?: true }
export interface Glance { phase: GameState['phase']; turn: number; alive: boolean; name?: string; nations: GlanceNation[]; /** the game waits for this player */ due: boolean; recap: boolean; winner?: string }

export function glance(s: GameState, pid: string): Glance {
  const me = s.players.find((p) => p.id === pid), lands: Record<string, number> = {};
  for (const t of s.tiles) for (const [o, n] of Object.entries(t.cities)) if (n > 0) lands[o] = (lands[o] ?? 0) + 1;
  const nations = s.players.filter((p) => !p.isIndependent).map((p): GlanceNation => ({
    name: p.name, color: p.color, lands: lands[p.id] ?? 0, ...(p.id === pid && { you: true as const }), ...(p.isBot && { bot: true as const }), ...(!p.alive && s.phase !== 'lobby' && { fallen: true as const }) }));
  const due = !!me?.alive && s.phase !== 'lobby' && s.phase !== 'gameover'
    && (s.phase === 'mil_move' ? s.moveCursor === pid : s.phase === 'setup_cities' ? s.cityPlacementOrder[s.cityPlacementCursor] === pid : !me.ready);
  return { phase: s.phase, turn: s.turn, alive: me?.alive ?? false, name: me?.name, nations: [...nations.filter((n) => n.you), ...nations.filter((n) => !n.you)], due, recap: !!s.finale, winner: s.winner ? s.players.find((p) => p.id === s.winner)?.name : undefined };
}
