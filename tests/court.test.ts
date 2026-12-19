import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { COMPLY_TURNS, JUDGES, REPARATIONS, courtClaims, courtTurn, winChance } from '../src/shared/engine/court';
import { eezClaimants } from '../src/shared/engine/maritime';
import { relationOf } from '../src/shared/engine/worldrules';
import { referendumOwner } from '../src/shared/engine/referendum';
import { TILES, isSea } from '../src/shared/map';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

function must(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}
/** File the claim and have the judges sit (forcing the outcome through the case's merit). */
function hear(s: GameState, kind: string, merit: number) {
  const c = courtClaims(s, 'p1').find((x) => x.kind === kind)!;
  expect(c).toBeTruthy();
  s = must(s, 'p1', { t: 'fileCase', kind: c.kind, vs: c.vs, tile: c.tile, evidence: c.evidence });
  const cs = s.court!.at(-1)!;
  cs.merit = merit;
  s.turn++;
  courtTurn(s);
  return { s, c: s.court!.at(-1)! };
}

describe('International Court of Justice', () => {
  it('hears an espionage case; the respondent pays and its spy network is rolled up', () => {
    let s = setupTwoPlayer();
    s.news = [{ turn: s.turn, kind: 'spy_caught', a: 'p2', b: 'p1', tone: -2, tag: 'watch' }];
    s.players[1].intel = { nets: { p1: 2 }, cyber: 0 };
    const before = s.players[0].res.dev;
    const r = hear(s, 'espionage', 0.99);
    s = r.s;
    expect(r.c.ruling!.votes).toHaveLength(JUDGES);
    expect(r.c.ruling!.forBy).toBe(true);
    expect(r.c.status).toBe('pending');
    expect(r.c.accepted).toBe(false);                     // never answered: heard without them
    s = must(s, 'p2', { t: 'complyRuling', id: r.c.id });
    expect(s.court![0].outcome).toBe('complied');
    expect(s.players[1].intel!.nets.p1).toBe(0);
    expect(s.players[0].res.dev).toBeGreaterThan(before - 4 + REPARATIONS.espionage - 1);
    expect(courtClaims(s, 'p1').some((x) => x.kind === 'espionage')).toBe(false);   // no case twice
  });

  it('draws a maritime boundary: the sea goes to one side and the other side\'s rigs leave', () => {
    let s = setupTwoPlayer();
    const sea = TILES.find((t) => isSea(t.id) && t.neighbors.filter((n) => !isSea(n) && !Object.keys(s.tiles[n].cities).length).length >= 2)!;
    const [a, b] = sea.neighbors.filter((n) => !isSea(n) && !Object.keys(s.tiles[n].cities).length);
    s.tiles[a].cities.p1 = 3; s.tiles[b].cities.p2 = 1;
    s.tiles[sea.id].marine = [{ owner: 'p2', kind: 'rig' }, { owner: 'p1', kind: 'fishery' }];
    expect(eezClaimants(s, sea.id).sort()).toEqual(['p1', 'p2']);
    const claim = courtClaims(s, 'p1').find((x) => x.kind === 'maritime' && x.tile === sea.id)!;
    expect(claim.merit).toBeGreaterThan(0.6);            // the longer coast
    s = must(s, 'p1', { t: 'fileCase', kind: 'maritime', vs: 'p2', tile: sea.id, evidence: 0 });
    s.court![0].merit = 0.99;
    s.turn++;
    courtTurn(s);
    expect(s.court![0].status).toBe('closed');
    expect(eezClaimants(s, sea.id)).toEqual(['p1']);
    expect(s.tiles[sea.id].marine!.map((m) => m.owner)).toEqual(['p1']);
  });

  it('a respondent that ignores an order to hand back land is condemned by the world', () => {
    let s = setupTwoPlayer();
    const t = TILES.find((x) => x.kind === 'land' && !Object.keys(s.tiles[x.id].cities).length)!.id;
    s.tiles[t].cities.p2 = 2;
    s.news = [{ turn: s.turn, kind: 'battle', a: 'p2', b: 'p1', tile: t, tone: 1, tag: 'attack' }];
    const rel = relationOf(s, 'p1', 'p2');
    const r = hear(s, 'territory', 0.99);
    s = r.s;
    expect(r.c.status).toBe('pending');
    s.turn += COMPLY_TURNS;
    courtTurn(s);
    expect(r.c.outcome).toBe('defied');
    expect(relationOf(s, 'p1', 'p2')).toBeLessThan(rel - 15);
    expect(s.news!.some((x) => x.kind === 'court_defied')).toBe(true);
  });

  it('complying with a territory ruling hands the cities back', () => {
    let s = setupTwoPlayer();
    const t = TILES.find((x) => x.kind === 'land' && !Object.keys(s.tiles[x.id].cities).length)!.id;
    s.tiles[t].cities.p2 = 2;
    s.news = [{ turn: s.turn, kind: 'battle', a: 'p2', b: 'p1', tile: t, tone: 1, tag: 'attack' }];
    const r = hear(s, 'territory', 0.99);
    s = must(r.s, 'p2', { t: 'complyRuling', id: r.c.id });
    expect(referendumOwner(s, t)).toBe('p1');
  });

  it('weak cases lose, and the odds of a majority follow the merit', () => {
    let s = setupTwoPlayer();
    s.news = [{ turn: s.turn, kind: 'spy_caught', a: 'p2', b: 'p1', tone: -2, tag: 'watch' }];
    const r = hear(s, 'espionage', 0.01);
    expect(r.c.ruling!.forBy).toBe(false);
    expect(r.c.outcome).toBe('lost');
    expect(winChance(0.5)).toBeCloseTo(0.5, 5);
    expect(winChance(0.74)).toBeGreaterThan(0.95);
  });
});
