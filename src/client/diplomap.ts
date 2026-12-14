/** Colours for the diplomatic map: every nation's territory coloured by its standing with you. */
import type { GameState } from '../shared/types';
import { relationOf, treatyBetween } from '../shared/engine/worldrules';

export type MapMode = 'political' | 'terrain' | 'diplomacy';
export const DIPLO_LEGEND: [string, string][] = [
  ['#3b82f6', 'You'], ['#16a34a', 'Ally'], ['#14b8a6', 'Cooperation'], ['#84cc16', 'Peace / non-aggression'],
  ['#86efac', 'Friendly'], ['#9ca3af', 'Neutral'], ['#f97316', 'Tense'], ['#ef4444', 'Hostile'], ['#991b1b', 'At war'],
];
export function diploColor(s: GameState, me: string | undefined, owner: string) {
  const o = s.players.find((x) => x.id === owner);
  if (!me || !o) return '#6b7280';
  if (owner === me) return '#3b82f6';
  if (o.isIndependent) return '#57534e';
  if (s.battles.some((b) => (b.attacker === me && b.defender === owner) || (b.attacker === owner && b.defender === me))) return '#991b1b';
  const t = treatyBetween(s, me, owner);
  if (t?.kind === 'alliance') return '#16a34a';
  if (treatyBetween(s, me, owner, ['cooperation'])) return '#14b8a6';
  if (t) return '#84cc16';
  const r = relationOf(s, me, owner);
  return r >= 20 ? '#86efac' : r <= -50 ? '#ef4444' : r <= -20 ? '#f97316' : '#9ca3af';
}
