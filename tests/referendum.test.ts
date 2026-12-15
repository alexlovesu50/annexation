import { describe, expect, it } from 'vitest';
import { applyAction, createGame } from '../src/shared/engine';
import { botAction } from '../src/shared/bot';
import { STARTER_KITS } from '../src/shared/data';
import { TILES } from '../src/shared/map';
import { feedNations, foodNeed } from '../src/shared/engine/food';
import { referendumBlock, referendumOdds, referendumOwner, referendumTurn } from '../src/shared/engine/referendum';
import type { Action, GameState } from '../src/shared/types';

function must(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}
/** Give another nation 2 cities in an empty land territory bordering mine. */
function neighbourCities(s: GameState, me: string) {
  const other = s.players.find((p) => !p.isIndependent && p.alive && p.id !== me)!;
  for (let t = 0; t < s.tiles.length; t++) {
    if ((s.tiles[t].cities[me] ?? 0) === 0) continue;
    for (const n of TILES[t].neighbors) {
      if (TILES[n].kind !== 'land' || Object.values(s.tiles[n].cities).some((x) => x > 0) || other.capitalTile === n) continue;
      s.tiles[n].cities[other.id] = 2;
      return n;
    }
  }
  throw new Error('no room');
}
function toPurchase(seed: number) {
  let s = createGame('g', 'p1', 'Host', seed);
  s.players[0].isBot = true;
  s = must(s, 'p1', { t: 'addBot' });
  s = must(s, 'p1', { t: 'updateSettings', settings: { kit: structuredClone(STARTER_KITS[0]), independents: 6 } as never });
  s = must(s, 'p1', { t: 'startGame' });
  for (let i = 0; i < 20000 && !(s.phase === 'econ_purchase' && s.turn >= 1); i++) {
    for (const p of s.players) {
      if (!p.isBot) continue;
      const a = botAction(s, p.id);
      if (!a) continue;
      const r = applyAction(s, p.id, a);
      if (r.ok) { s = r.state; break; }
    }
  }
  expect(s.phase).toBe('econ_purchase');
  return s;
}

describe('food security', () => {
  it('crowded territories eat more per city', () => {
    const s = toPurchase(2);
    const me = s.players.find((p) => !p.isIndependent)!.id;
    const need = foodNeed(s, me);
    expect(need).toBeGreaterThan(0);
    // pack all of one territory's cities tighter: more per city
    const t = s.tiles.findIndex((ts) => (ts.cities[me] ?? 0) > 0);
    s.tiles[t].cities[me] += 4;
    expect(foodNeed(s, me) - need).toBeGreaterThan(4 * 0.16);
  });
  it('running out of grain means hunger: output and stability fall', () => {
    const s = toPurchase(2);
    const p = s.players.find((x) => !x.isIndependent)!;
    p.res.grain = 0; p.res.dev = 100;
    const st = p.stability;
    feedNations(s);
    expect(p.hunger).toBeGreaterThan(0);
    expect(p.res.dev).toBeLessThan(100);
    expect(p.stability).toBeLessThan(st ?? 100);
  });
});

describe('referendum', () => {
  it('a bordering territory can vote to join; the odds explain themselves', () => {
    const s = toPurchase(4);
    const me = s.players.find((p) => !p.isIndependent && p.alive)!;
    me.res.dev = 200; me.culture = 50;
    neighbourCities(s, me.id);
    const cand = TILES.filter((t) => t.kind === 'land' && !referendumBlock(s, me.id, t.id));
    expect(cand.length).toBeGreaterThan(0);
    const t = cand[0].id, owner = referendumOwner(s, t)!;
    const odds = referendumOdds(s, me.id, t);
    expect(odds.yes).toBeGreaterThan(0);
    expect(odds.factors.length).toBeGreaterThan(1);
    let s2 = must(s, me.id, { t: 'callReferendum', tile: t });
    const ref = s2.referendums![0];
    const o = s2.players.find((x) => x.id === owner)!;
    if (ref.status === 'asked') {
      expect(o.isIndependent).toBeFalsy();
      s2 = must(s2, owner, { t: 'answerReferendum', id: ref.id, allow: true });
    }
    // force a landslide and count the votes next turn
    s2.players.find((x) => x.id === owner)!.stability = 5;
    s2.relations = { ...(s2.relations ?? {}), [[me.id, owner].sort().join('|')]: 100 };
    s2.turn++;
    referendumTurn(s2);
    const cities = s2.tiles[t].cities;
    if (referendumOdds(s2, me.id, t).yes > 0.6 || (cities[me.id] ?? 0) > 0) expect(cities[owner] ?? 0).toBe(0);
    expect(s2.referendumCooldown?.[t]).toBeGreaterThan(s2.turn);
  });
  it('no referendum where feelings run bad', () => {
    const s = toPurchase(4);
    const me = s.players.find((p) => !p.isIndependent && p.alive)!;
    const t = neighbourCities(s, me.id);
    s.relations = { ...(s.relations ?? {}), [[me.id, referendumOwner(s, t)!].sort().join('|')]: -60 };
    expect(referendumBlock(s, me.id, t)).toMatch(/bad/);
  });
});
