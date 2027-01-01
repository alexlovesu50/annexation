import { describe, expect, it } from 'vitest';
import { buildCity } from '../src/client/globe/cities';
import { STYLES, type StyleId } from '../src/client/globe/cities/styles';
import { HEAL_TURNS, healScars, healTurns, ruined, scar, scarOf } from '../src/shared/engine/scars';
import { outputShare } from '../src/shared/engine/blast';
import { setupTwoPlayer } from './helpers';

const town = () => { const s = setupTwoPlayer(); return { s, t: s.tiles.findIndex((x) => Object.values(x.cities).some((n) => n > 0)) }; };

describe('a town after the war', () => {
  it('burns, is rebuilt turn by turn and then remembers', () => {
    const { s, t } = town(); scar(s, t, 0.5);
    expect(scarOf(s, t)).toEqual({ ruin: 0.5, mood: 'burn' }); expect(outputShare(s, t)).toBe(1);
    let was = 1; for (let i = 0; i < 3; i++) { s.turn++; healScars(s); expect(ruined(s, t)).toBeLessThan(was); was = ruined(s, t); expect(scarOf(s, t)!.mood).toBe('build'); }
    expect(healTurns(s, t)).toBe(HEAL_TURNS * 0.5 - 3);
    s.turn++; healScars(s);
    expect(healTurns(s, t)).toBe(0); expect(scarOf(s, t)).toEqual({ ruin: 0, mood: 'build' });
    expect(s.news!.filter((n) => n.kind === 'rebuilt')).toHaveLength(1); s.turn++; healScars(s); expect(s.news!.filter((n) => n.kind === 'rebuilt')).toHaveLength(1);
  });
  it('waits for the radiation, adds up hits and forgets scratches', () => {
    const { s, t } = town(); scar(s, t, 1, 1, s.turn + 3); s.turn += 2; expect(scarOf(s, t)).toEqual({ ruin: 1, mood: 'still' }); s.turn += 2; expect(ruined(s, t)).toBeCloseTo(1 - 1 / HEAL_TURNS);
    const b = town(); scar(b.s, b.t, 0.125); scar(b.s, b.t, 0.05); expect(ruined(b.s, b.t)).toBeCloseTo(0.175); b.s.turn += 2; healScars(b.s); expect(b.s.tiles[b.t].scar).toBeUndefined();
    for (let i = 0; i < 9; i++) scar(b.s, b.t, 0.4); expect(ruined(b.s, b.t)).toBe(0.875);
    const sea = b.s.tiles.findIndex((x) => !Object.keys(x.cities).length); scar(b.s, sea, 0.5); expect(b.s.tiles[sea].scar).toBeUndefined();
  });
  it('is drawn at every stage in every style without growing heavy', () => {
    let most = 0;
    for (const id of Object.keys(STYLES) as StyleId[]) for (const [n, ruin, mood] of [[10, 0.875, 'burn'], [6, 0.625, 'build'], [1, 0.25, 'build']] as const) {
      const c = buildCity(id, n, n === 6, 1, { ruin, mood }); most = Math.max(most, c.triangles);
      expect(Number.isFinite(c.body.boundingSphere!.radius), `${id} ${n} ${mood}`).toBe(true);
    }
    expect(most).toBeLessThan(14000);
  }, 60000);
  it('leaves the spared houses where they were', () => {
    const a = buildCity('newYork', 6, false, 0), b = buildCity('newYork', 6, false, 0, { ruin: 0.125, mood: 'build' }), at = (g: typeof a) => { const p = g.own.attributes.position.array, l = new Set<string>(); for (let i = 0; i < p.length; i += 3) l.add([p[i], p[i + 1], p[i + 2]].map((x) => x.toFixed(4)).join()); return l; };
    const was = at(a), now = [...at(b)]; expect(now.filter((x) => was.has(x)).length).toBe(now.length);
  });
});
