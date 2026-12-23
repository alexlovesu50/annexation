// Every ballistic missile in one list, conventional and nuclear, and what developing one does abroad:
// each nation that comes within its range loses trust in the developer, once for each kind of missile.
import { ICBM_STEP, MRBM_RANGE } from '../data';
import { TILES, isLand } from '../map';
import { has } from '../tech';
import type { ArsenalId, GameState, Player } from '../types';
import { log, news, ownCities, systemChat } from './helpers';
import { MISSILES } from './missiles';
import { warheadReady } from './warhead';
import { adjustRelation } from './worldrules';

export interface ArsenalKind { id: ArsenalId; label: string; name: string; nuclear: boolean; range: number; anger: number }
/** Shortest range first. A nuclear ICBM flies two steps. */
export const ARSENAL: ArsenalKind[] = [
  { id: 'SRBM', label: 'SRBM', name: 'SRBM', nuclear: false, range: MISSILES.SRBM.range, anger: 8 },
  { id: 'MRBM', label: 'MRBM', name: 'MRBM', nuclear: true, range: MRBM_RANGE, anger: 10 },
  { id: 'IRBM', label: 'IRBM', name: 'IRBM', nuclear: false, range: MISSILES.IRBM.range, anger: 10 },
  { id: 'NICBM', label: 'ICBM', name: 'nuclear ICBM', nuclear: true, range: ICBM_STEP * 2, anger: 12 },
  { id: 'ICBM', label: 'ICBM', name: 'ICBM', nuclear: false, range: MISSILES.ICBM.range, anger: 12 },
];

export function developed(p: Player, id: ArsenalId) {
  if (id === 'MRBM') return warheadReady(p, 'MRBM');
  if (id === 'NICBM') return warheadReady(p, 'ICBM');
  return has(p, MISSILES[id].tech);
}

/** Nations with a city that a missile based on any of `pid`'s city territories could reach. */
export function nationsInRange(s: GameState, pid: string, range: number): string[] {
  const seen = new Set<number>();
  for (let t = 0; t < s.tiles.length; t++) if (isLand(t) && ownCities(s, t, pid) > 0) seen.add(t);
  let edge = [...seen];
  for (let d = 0; d < range && edge.length; d++) {
    const next: number[] = [];
    for (const t of edge) for (const n of TILES[t].neighbors) if (!seen.has(n)) { seen.add(n); next.push(n); }
    edge = next;
  }
  return s.players.filter((o) => o.id !== pid && o.alive && !o.isIndependent && [...seen].some((t) => ownCities(s, t, o.id) > 0)).map((o) => o.id);
}

/** Start of each turn, and when a warhead is ready: nations newly within range of a developed missile take alarm. */
export function missileAlarm(s: GameState) {
  for (const p of s.players) {
    if (p.isIndependent || !p.alive) continue;
    seedAlarm(s, p);
    for (const k of ARSENAL) {
      if (!developed(p, k.id)) continue;
      const known = p.alarmed![k.id], fresh = nationsInRange(s, p.id, k.range).filter((o) => !known?.includes(o));
      p.alarmed![k.id] = [...(known ?? []), ...fresh];
      if (!known) news(s, { kind: 'missile_dev', a: p.id, tone: -1, n: fresh.length, tag: k.id });
      if (!fresh.length) continue;
      for (const o of fresh) adjustRelation(s, o, p.id, -k.anger);
      const names = fresh.map((o) => s.players.find((x) => x.id === o)!.name).join(', ');
      const said = known ? `🚀 Now within range of ${p.name}'s ${k.name}: ${names}. Relations −${k.anger}.`
        : `🚀 ${p.name} developed the ${k.name}. Nations in range: ${names}. Relations −${k.anger}.`;
      log(s, said); systemChat(s, said, [p.id, ...fresh]);
    }
  }
}

/** Games begun before this rule: what a nation has already developed upsets nobody a second time. */
function seedAlarm(s: GameState, p: Player) {
  if (p.alarmed) return;
  p.alarmed = {};
  for (const k of ARSENAL) if (developed(p, k.id)) p.alarmed[k.id] = nationsInRange(s, p.id, k.range);
}
export function seedAlarms(s: GameState) {
  for (const p of s.players) if (!p.isIndependent) seedAlarm(s, p);
}
