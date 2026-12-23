// Air and sea control: who holds the skies and the seas over each territory, from the forces each side can
// bring there. Units project power to their own tile and, fading with distance, to tiles nearby. Computed from
// whatever units the viewer can see, so the picture is only as good as your intelligence.
import { TILES } from '../map';
import { jammed } from './blast';
import type { GameState, UnitType } from '../types';

export type Domain = 'air' | 'sea';
/** Power each unit type brings, and how many tiles out it reaches. */
const AIR: Partial<Record<UnitType, [number, number]>> = { fighter: [3, 2], bomber: [1.5, 2], sam: [2, 1], aaa: [1, 0], carrier: [1, 1], cruiser: [0.6, 0], destroyer: [0.4, 0] };
const SEA: Partial<Record<UnitType, [number, number]>> = { battleship: [4, 1], cruiser: [3, 1], destroyer: [2, 1], carrier: [3, 2], submarine: [2, 1], fighter: [0.8, 1], bomber: [1, 1] };

export interface Control { owner: string | null; power: Record<string, number>; dominance: number; contested: boolean }

/** Tiles within `r` steps of `t`, with their distance. */
function around(t: number, r: number): [number, number][] {
  const out: [number, number][] = [[t, 0]];
  const seen = new Set([t]);
  let frontier = [t];
  for (let d = 1; d <= r; d++) {
    const next: number[] = [];
    for (const x of frontier) for (const n of TILES[x].neighbors) if (!seen.has(n)) { seen.add(n); next.push(n); out.push([n, d]); }
    frontier = next;
  }
  return out;
}

/** Control of every territory in a domain (sea control only over sea tiles). */
export function controlMap(s: GameState, domain: Domain): Control[] {
  const table = domain === 'air' ? AIR : SEA;
  const power: Record<string, number>[] = TILES.map(() => ({}));
  const add = (t: number, who: string, v: number) => { power[t][who] = (power[t][who] ?? 0) + v; };
  for (const u of Object.values(s.units)) {
    const spec = table[u.type];
    if (!spec || u.tile === undefined || u.tile === null) continue;
    const [v, r] = spec;
    for (const [t, d] of around(u.tile, r)) add(t, u.owner, v / (1 + d));
  }
  if (domain === 'air') for (let t = 0; t < s.tiles.length; t++) if (!jammed(s, t)) for (const [o, n] of Object.entries(s.tiles[t].airbases ?? {})) if (n > 0) for (const [x, d] of around(t, 1)) add(x, o, n / (1 + d));
  return TILES.map((t, i) => {
    if (domain === 'sea' && t.kind !== 'sea') return { owner: null, power: {}, dominance: 0, contested: false };
    const ranked = Object.entries(power[i]).sort((a, b) => b[1] - a[1]);
    const [a, b] = [ranked[0]?.[1] ?? 0, ranked[1]?.[1] ?? 0];
    if (a < 1) return { owner: null, power: power[i], dominance: 0, contested: false };
    const dominance = (a - b) / (a + b);
    return { owner: ranked[0][0], power: power[i], dominance, contested: b >= 1 && dominance < 0.3 };
  });
}

/** Per nation: tiles held (contested ones not counted), and total power in the domain. */
export function controlSummary(s: GameState, domain: Domain) {
  const map = controlMap(s, domain);
  const scope = TILES.filter((t) => domain === 'air' || t.kind === 'sea').length;
  const held: Record<string, number> = {}, total: Record<string, number> = {};
  let contested = 0;
  map.forEach((c) => {
    for (const [o, v] of Object.entries(c.power)) total[o] = (total[o] ?? 0) + v;
    if (c.contested) contested++;
    else if (c.owner) held[c.owner] = (held[c.owner] ?? 0) + 1;
  });
  const hot = map.map((c, i) => ({ i, c })).filter((x) => x.c.contested).sort((a, b) => Object.values(b.c.power).reduce((p, q) => p + q, 0) - Object.values(a.c.power).reduce((p, q) => p + q, 0)).slice(0, 5).map((x) => x.i);
  return { map, scope, held, total, contested, hot };
}
