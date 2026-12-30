import raw from './mapdata.json';
import { ISLETS, isletPath } from './islets';
import type { MapData, MapTile } from './types';

export const MAP = raw as unknown as MapData;
export const TILES: MapTile[] = MAP.tiles;
for (const i of ISLETS) { const t = TILES.find((x) => x.name === i.of)!; t.path += isletPath(i); }

export function isLand(t: number) { return TILES[t].kind === 'land'; }
export function isSea(t: number) { return TILES[t].kind === 'sea'; }
export function adjacent(a: number, b: number) { return TILES[a].neighbors.includes(b); }
export function mountainBetween(a: number, b: number) { return TILES[a].mountains.includes(b); }

/** BFS hop distance between two tiles ignoring terrain. */
export function hexDistance(a: number, b: number, limit = 99): number {
  if (a === b) return 0;
  const seen = new Set([a]);
  let frontier = [a];
  for (let d = 1; d <= limit; d++) {
    const next: number[] = [];
    for (const t of frontier) for (const n of TILES[t].neighbors) {
      if (n === b) return d;
      if (!seen.has(n)) { seen.add(n); next.push(n); }
    }
    frontier = next;
  }
  return Infinity;
}

/** All tiles within `range` hops (any terrain). */
export function tilesWithin(a: number, range: number): Map<number, number> {
  const dist = new Map([[a, 0]]);
  let frontier = [a];
  for (let d = 1; d <= range; d++) {
    const next: number[] = [];
    for (const t of frontier) for (const n of TILES[t].neighbors) {
      if (!dist.has(n)) { dist.set(n, d); next.push(n); }
    }
    frontier = next;
  }
  return dist;
}
