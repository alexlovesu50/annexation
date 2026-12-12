import { describe, expect, it } from 'vitest';
import { TILES } from '../src/shared/map';
import { COVER_NAME, Cover, FIELD_N, generateBattlefield } from '../src/shared/battlefield';
import profiles from '../src/shared/terrain-profiles.json';

const byName = (re: RegExp) => TILES.findIndex((t) => t.kind === 'land' && re.test(t.name));
const share = (f: ReturnType<typeof generateBattlefield>, c: number) => f.cover.filter((x) => x === c).length / f.cover.length;

describe('battlefield generation', () => {
  it('is deterministic for the same territory and attack direction', () => {
    const t = byName(/France|Germany|Poland/);
    const [n] = TILES[t].neighbors;
    const a = generateBattlefield(t, { from: n, cities: 3 });
    const b = structuredClone(generateBattlefield(t, { from: n, cities: 3 }));
    expect(a.height.length).toBe(FIELD_N * FIELD_N);
    expect([...a.height]).toEqual([...b.height]);
    expect([...a.cover]).toEqual([...b.cover]);
    expect(a.entry).not.toBeNull();
  });

  it('different territories look different', () => {
    const a = generateBattlefield(byName(/Egypt|Libya|Algeria/));
    const b = generateBattlefield(byName(/Brazil|Congo|Indonesia/));
    expect([...a.cover]).not.toEqual([...b.cover]);
  });

  it('deserts are mostly desert, mountains are rugged, towns appear', () => {
    const desert = generateBattlefield(byName(/Egypt|Libya|Algeria|Sahara/));
    // real data: the most and least rugged territories
    const ranked = Object.entries(profiles as Record<string, { rough: number }>).sort((a, b) => b[1].rough - a[1].rough);
    const mountain = Number(ranked[0][0]), flat = Number(ranked.at(-1)![0]);
    const relief = (f: ReturnType<typeof generateBattlefield>) => Math.max(...f.height) - Math.min(...f.height);
    expect(share(desert, Cover.Desert)).toBeGreaterThan(0.4);
    expect(relief(generateBattlefield(mountain))).toBeGreaterThan(relief(generateBattlefield(flat)));
    const town = generateBattlefield(byName(/France|Germany|Poland/), { cities: 4 });
    expect(share(town, Cover.Urban)).toBeGreaterThan(0.005);
    expect(COVER_NAME[town.cover[0]]).toBeTruthy();
  });

  it('every land territory generates without errors', () => {
    for (const t of TILES) if (t.kind === 'land') {
      const f = generateBattlefield(t.id, { from: t.neighbors[0], cities: 2 });
      expect(f.height.every(Number.isFinite)).toBe(true);
    }
  });
});
