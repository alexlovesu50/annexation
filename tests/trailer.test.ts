import { describe, expect, it } from 'vitest';
import { FIRST, HOME, OLD, RIVAL, makeBattle, makeWorld, volley } from '../src/client/trailer/world';
import { CUT, HIT, SKIP, begins } from '../src/client/trailer/cut';
import { T } from '../src/client/trailer/text';
import { opBlock } from '../src/shared/engine/intel';
import { ruined } from '../src/shared/engine/scars';

describe('the trailer', () => {
  it('builds a town up, razes it and lets it heal', () => {
    const w = makeWorld(['A', 'B']), n = (k: keyof typeof w) => w[k].tiles[HOME].cities.p1;
    expect(n('dawn')).toBeLessThan(n('town')); expect(n('growth')).toBeLessThan(n('city')); expect(w.launch.missileEvents).toHaveLength(1);
    const hurt = (['ruin', 'mend1', 'mend2', 'mend3', 'mend4'] as const).map((k) => ruined(w[k], HOME));
    expect(hurt[0]).toBeGreaterThan(0.8); expect(hurt.at(-1)).toBe(0); expect([...hurt].sort((a, b) => b - a)).toEqual(hurt);
  });
  it('begins with the end of the old world', () => {
    const w = makeWorld(['A', 'B']); expect(w.gone.tiles.every((t) => !Object.keys(t.cities).length)).toBe(true);
    expect(new Set(OLD.filter(Boolean)).size).toBeGreaterThan(60); expect(volley(20)).toHaveLength(20);
    const e = w.launch.missileEvents![0]; expect([FIRST.from, FIRST.to]).toEqual([e.from, e.to]); expect(e.from).toBe(RIVAL);   // the second comes the way the first did
  });
  it('shows a real fight', () => { const { rounds } = makeBattle(); expect(rounds).toHaveLength(2); for (const r of rounds) expect(r.events.filter((e) => 'hit' in e || 'a' in e).length).toBeGreaterThan(5); });
  it('keeps to the cut its sound was made for', () => {
    // changed a time? make public/assets/audio/trailer.m4a anew (assets-src/audio/trailer) and then these
    expect(CUT.map(([id]) => +(id === 'promise' ? 0 : SKIP + begins(id)).toFixed(1))).toEqual([0, 3.7, 7, 10.7, 15.1, 18.5, 24.1, 28.5, 32.5, 36.5, 40.9, 47.7, 50.9, 56.5, 59.7, 63.5, 68.9, 73.7]); expect(HIT).toBe(2.5);
  });
  it('has technology to steal', () => { const { city } = makeWorld(['A', 'B']); expect(opBlock(city, city.players[0], city.players[1], 'steal_tech')).toBeNull(); });
  it('speaks four languages', () => { for (const m of Object.values(T)) { expect(m).toHaveLength(4); for (const x of m) expect(x.trim()).not.toBe(''); } });
});
