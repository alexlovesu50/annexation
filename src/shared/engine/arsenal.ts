// What developing a ballistic missile does abroad:
// each nation that comes within its range loses trust in the developer, once for each kind of missile.
import { TILES, isLand } from '../map';
import { has } from '../tech';
import type { GameState, MissileKind, Player } from '../types';
import { log, news, ownCities, systemChat } from './helpers';
import { MISSILES, MISSILE_KINDS } from './missiles';
import { adjustRelation } from './worldrules';

/** How much developing each missile costs with every nation in its range. */
export const MISSILE_ANGER: Record<MissileKind, number> = { SRBM: 8, MRBM: 10, IRBM: 10, ICBM: 12 };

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

/** Start of each turn: nations newly within range of a developed missile take alarm. */
export function missileAlarm(s: GameState) {
  for (const p of s.players) {
    if (p.isIndependent || !p.alive) continue;
    seedAlarm(s, p);
    for (const k of MISSILE_KINDS) {
      if (!has(p, MISSILES[k].tech)) continue;
      const known = p.alarmed![k], fresh = nationsInRange(s, p.id, MISSILES[k].range).filter((o) => !known?.includes(o));
      p.alarmed![k] = [...(known ?? []), ...fresh];
      if (!known) news(s, { kind: 'missile_dev', a: p.id, tone: -1, n: fresh.length, tag: k });
      if (!fresh.length) { if (!known) systemChat(s, `🚀 ${p.name} developed the ${k}. No nation is in range yet.`); continue; }
      for (const o of fresh) adjustRelation(s, o, p.id, -MISSILE_ANGER[k], 'missile');
      const names = fresh.map((o) => s.players.find((x) => x.id === o)!.name).join(', ');
      const said = known ? `🚀 Now within range of ${p.name}'s ${k}: ${names}. Relations −${MISSILE_ANGER[k]}.`
        : `🚀 ${p.name} developed the ${k}. Nations in range: ${names}. Relations −${MISSILE_ANGER[k]}.`;
      log(s, said); systemChat(s, said, known ? [p.id, ...fresh] : null);   // a new missile is the whole world's business
    }
  }
}

/** Games begun before this rule: what a nation has already developed upsets nobody a second time. */
function seedAlarm(s: GameState, p: Player) {
  if (p.alarmed) return;
  p.alarmed = {};
  for (const k of MISSILE_KINDS) if (has(p, MISSILES[k].tech)) p.alarmed[k] = nationsInRange(s, p.id, MISSILES[k].range);
}
export function seedAlarms(s: GameState) {
  for (const p of s.players) {
    if (p.isIndependent) continue;
    // the medium-range missile was added between the other two: whoever is past it has it
    if (has(p, 'irbm') && !has(p, 'mrbm')) { p.research!.push('mrbm'); if (p.alarmed) p.alarmed.MRBM ??= nationsInRange(s, p.id, MISSILES.MRBM.range); }
    seedAlarm(s, p);
  }
}
