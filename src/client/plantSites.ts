// Where each nation's power plants stand on the map. Plants are counted nationally, so they are spread over
// the nation's city territories (biggest first), at most one of each kind per territory.
import type { GameState, PlantKind } from '../shared/types';

export type PlantSites = Record<number, { kind: PlantKind; owner: string }[]>;

export function plantSites(s: GameState): PlantSites {
  const out: PlantSites = {};
  for (const p of s.players) {
    const plants = p.energy?.plants;
    if (!p.alive || !plants) continue;
    const tiles = s.tiles.map((ts, t) => ({ t, n: ts.cities[p.id] ?? 0 })).filter((x) => x.n > 0)
      .sort((a, b) => (b.t === p.capitalTile ? 1 : 0) - (a.t === p.capitalTile ? 1 : 0) || b.n - a.n || a.t - b.t).map((x) => x.t);
    if (!tiles.length) continue;
    (['thermal', 'renewable', 'nuclear'] as PlantKind[]).forEach((kind, off) => {
      for (let i = 0; i < Math.min(plants[kind] ?? 0, tiles.length); i++) {
        const t = tiles[(i + off) % tiles.length];
        (out[t] ??= []).push({ kind, owner: p.id });
      }
    });
  }
  return out;
}
