import { describe, expect, it } from 'vitest';
import { plantSites } from '../src/client/plantSites';
import { energyOf } from '../src/shared/engine/energy';
import { setupTwoPlayer } from './helpers';

describe('power plants on the map', () => {
  it('spreads each kind over the nation’s city territories, capital first, one per territory', () => {
    const s = setupTwoPlayer();
    const p = s.players[0];
    const mine = s.tiles.map((ts, t) => ((ts.cities[p.id] ?? 0) > 0 ? t : -1)).filter((t) => t >= 0);
    expect(mine.length).toBeGreaterThan(1);
    energyOf(p).plants = { thermal: 2, renewable: 1, nuclear: 99 };
    const sites = plantSites(s);
    const all = Object.entries(sites).flatMap(([t, l]) => l.map((x) => ({ t: +t, ...x }))).filter((x) => x.owner === p.id);
    expect(all.filter((x) => x.kind === 'thermal').length).toBe(2);
    expect(all.filter((x) => x.kind === 'renewable').length).toBe(1);
    expect(all.filter((x) => x.kind === 'nuclear').length).toBe(mine.length);   // capped at one per territory
    expect(all.every((x) => mine.includes(x.t))).toBe(true);
    if (p.capitalTile != null) expect(sites[p.capitalTile]?.some((x) => x.kind === 'thermal' && x.owner === p.id)).toBe(true);
  });
});
