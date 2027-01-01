import { describe, expect, it } from 'vitest';
import { HOME, makeBattle, makeWorld } from '../src/client/trailer/world';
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
  it('shows a real fight', () => { const { rounds } = makeBattle(); expect(rounds).toHaveLength(2); for (const r of rounds) expect(r.events.filter((e) => 'hit' in e || 'a' in e).length).toBeGreaterThan(5); });
  it('has technology to steal', () => { const { city } = makeWorld(['A', 'B']); expect(opBlock(city, city.players[0], city.players[1], 'steal_tech')).toBeNull(); });
  it('speaks four languages', () => { for (const m of Object.values(T)) { expect(m).toHaveLength(4); for (const x of m) expect(x.trim()).not.toBe(''); } });
});
