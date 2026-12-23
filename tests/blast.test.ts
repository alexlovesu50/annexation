import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { BLAST, NUKE_USE_ANGER, WARHEAD_COST } from '../src/shared/data';
import { empTurns, hotTurns, irradiated, jammed, outputShare, rebuildTurns } from '../src/shared/engine/blast';
import { ownCities, movesLeft } from '../src/shared/engine/helpers';
import { MISSILE_KINDS, noWarhead } from '../src/shared/engine/missiles';
import { launchICBMs } from '../src/shared/engine/nukes';
import { startEconomicPhase } from '../src/shared/engine/economy';
import { relationOf, sanctioned } from '../src/shared/engine/worldrules';
import { resolveAssembly } from '../src/shared/engine/assembly';
import { assemblyAction } from '../src/shared/bot/diplomacy';
import { TILES, tilesWithin } from '../src/shared/map';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

const P = (s: GameState, id = 'p1') => s.players.find((p) => p.id === id)!;
function ready() {
  const s = setupTwoPlayer(), p = P(s);
  s.phase = 'econ_purchase'; p.ready = false; p.hasEnrichTech = true;
  p.research = ['rocketry', 'srbm', 'mrbm', 'solid_rocket_motors', 'irbm', 'guidance_control', 'icbm'];
  p.warhead = { tests: 5, ok: 5 };
  p.res = { dev: 900, grain: 90, iron: 90, oil: 90, uranium: 60 };
  s.tiles[p.capitalTile!].enrichment = 2;
  return s;
}
const run = (s: GameState, a: Action, pid = 'p1') => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(r.error); return r.state; };
/** p1 fires a nuclear SRBM (moved next to the target) at a city territory of p2. */
function strike() {
  let s = ready();
  const target = s.tiles.findIndex((_, t) => ownCities(s, t, 'p2') > 0 && t !== P(s, 'p2').capitalTile);
  s = run(s, { t: 'buyMissile', tile: P(s).capitalTile!, kind: 'SRBM', warhead: 'nuclear' });
  const n = Object.values(s.nukes)[0];
  n.tile = target;   // no need to fly far
  s.phase = 'mil_noncombat';
  return { s: run(s, { t: 'launchNuke', nukeId: n.id, target }), target };
}

describe('warheads', () => {
  it('every missile takes either warhead, and they can be swapped', () => {
    let s = ready();
    const cap = P(s).capitalTile!;
    for (const kind of MISSILE_KINDS) s = run(s, { t: 'buyMissile', tile: cap, kind, warhead: 'nuclear' });
    expect(Object.values(s.nukes).map((n) => n.kind)).toEqual(MISSILE_KINDS);
    s = run(s, { t: 'buyMissile', tile: cap, kind: 'IRBM' });
    const id = Object.keys(s.missiles!)[0], u = P(s).res.uranium;
    s = run(s, { t: 'armMissile', id, warhead: 'nuclear' });
    expect(s.nukes[id]).toMatchObject({ kind: 'IRBM', owner: 'p1' });
    expect(P(s).res.uranium).toBe(u - WARHEAD_COST.uranium);
    s = run(s, { t: 'armMissile', id, warhead: 'conventional' });
    expect(s.missiles![id].kind).toBe('IRBM');
    expect(P(s).res.uranium).toBe(u);
    expect(applyAction(s, 'p2', { t: 'armMissile', id, warhead: 'nuclear' }).ok).toBe(false);
  });
  it('needs tests: three for short and medium range, four and five for the longer ones', () => {
    const s = ready(), can = (ok: number) => { P(s).warhead = { tests: ok, ok }; return MISSILE_KINDS.filter((k) => !noWarhead(s, P(s), k)); };
    expect([can(2), can(3), can(4), can(5)].map((x) => x.length)).toEqual([0, 2, 3, 4]);
  });
});

describe('the Assembly judges a nuclear attack', () => {
  const session = () => {
    const { s } = strike();
    s.turn = 11; s.assembly!.council = ['p1', 'p2']; s.phase = 'mil_noncombat';
    startEconomicPhase(s);   // turn 12: a session
    return s;
  };
  it('brings the attacker before the next session by itself; it may speak but not vote', () => {
    const s = session(), m = s.assembly!.proposals[0];
    expect(m).toMatchObject({ kind: 'nuclear_censure', target: 'p1', by: 'assembly' });
    expect(applyAction(s, 'p1', { t: 'vote', proposalId: m.id, vote: 'no' })).toMatchObject({ ok: false, error: 'The accused may speak but not vote' });
    expect(run(s, { t: 'vote', proposalId: m.id, vote: 'abstain', speech: 'Sorry' }).assembly!.proposals[0].speeches).toHaveLength(1);
  });
  it('takes the seat, imposes sanctions and bars a return', () => {
    let s = session();
    s = run(s, { t: 'vote', proposalId: s.assembly!.proposals[0].id, vote: 'yes' }, 'p2');
    resolveAssembly(s);
    expect(s.assembly!.council).toEqual(['p2']);
    expect(sanctioned(s, 'p1')).toBe(true);
    s.turn += 2; s.phase = 'econ_purchase';
    P(s, 'p2').ready = false;
    expect(applyAction(s, 'p2', { t: 'propose', kind: 'council_seat', target: 'p1' })).toMatchObject({ ok: false, error: 'Barred from the Security Council for using a nuclear weapon' });
  });
  it('does nothing when the vote fails, and is not tabled twice for one strike', () => {
    let s = session();
    s = run(s, { t: 'vote', proposalId: s.assembly!.proposals[0].id, vote: 'no' }, 'p2');
    resolveAssembly(s);
    expect([s.assembly!.council, sanctioned(s, 'p1')]).toEqual([['p1', 'p2'], false]);
    s.turn = 13; startEconomicPhase(s);
    expect(s.assembly!.proposals).toHaveLength(0);
    expect(applyAction(s, 'p1', { t: 'propose', kind: 'nuclear_censure', target: 'p2' }).ok).toBe(false);
  });
  it('AI nations vote it through unless they are allies, and an accused AI only speaks', () => {
    const s = session();
    P(s, 'p2').isBot = true; P(s, 'p1').isBot = true;
    expect(assemblyAction(s, P(s, 'p2'))).toMatchObject({ t: 'vote', vote: 'yes' });
    expect(assemblyAction(s, P(s, 'p1'))).toMatchObject({ t: 'vote', vote: 'abstain' });
  });
});

describe('after a nuclear explosion', () => {
  it('poisons the territory and its neighbours, and the pulse reaches further', () => {
    const { s, target } = strike();
    expect(hotTurns(s, target)).toBe(BLAST[0].hot + 1);   // this turn and the four after it
    expect(jammed(s, target)).toBe(true);
    const ring = tilesWithin(target, 3), at = (d: number) => [...ring].find(([, x]) => x === d)![0];
    expect(irradiated(s, at(1))).toBe(true);
    expect([irradiated(s, at(2)), empTurns(s, at(2))]).toEqual([false, BLAST[2].emp + 1]);
    expect(s.tiles[at(3)].fallout).toBeUndefined();
    expect(relationOf(s, 'p1', 'p2')).toBeLessThanOrEqual(-NUKE_USE_ANGER.hit);
    expect(s.news!.at(-1)).toMatchObject({ kind: 'nuke_strike', a: 'p1', b: 'p2' });
  });
  it('gives nothing, then half, then recovers', () => {
    const { s, target } = strike(), from = s.turn, seen: number[] = [];
    for (let k = 1; k <= BLAST[0].hot + BLAST[0].rebuild + 1; k++) { s.turn = from + k; seen.push(outputShare(s, target)); }
    expect(seen).toEqual([...Array(BLAST[0].hot).fill(0), ...Array(BLAST[0].rebuild).fill(0.5), 1]);
    expect(rebuildTurns(s, target)).toBe(0);
    startEconomicPhase(s);
    expect(s.tiles[target].fallout).toBeUndefined();
  });
  it('stops building, vehicles and launches where it hit', () => {
    const { s, target } = strike();
    const us = Object.values(s.units).filter((u) => u.owner === 'p2')[0];
    const tank = { ...us, id: 'tk', type: 'tank' as const, tile: target }, foot = { ...us, id: 'ft', type: 'infantry' as const, tile: target };
    s.units = { ...s.units, tk: tank, ft: foot };
    startEconomicPhase(s);
    expect(movesLeft(s.units.tk)).toBe(0);
    expect(movesLeft(s.units.ft)).toBeGreaterThan(0);
    s.phase = 'econ_purchase';
    Object.assign(P(s, 'p2'), { ready: false, res: { dev: 500, grain: 50, iron: 50, oil: 50, uranium: 0 } });
    const city = Object.keys(s.tiles[target].cities).includes('p2') && ownCities(s, target, 'p2') > 0;
    if (city) expect(applyAction(s, 'p2', { t: 'buy', item: 'bunker', tile: target })).toMatchObject({ ok: false, error: 'Radiation: nothing can be built here yet' });
    s.missiles = { m: { id: 'm', owner: 'p2', kind: 'SRBM', tile: target } };
    s.phase = 'mil_noncombat';
    expect(applyAction(s, 'p2', { t: 'fireMissile', missileId: 'm', target: TILES[target].neighbors[0], aim: 'units' }).ok).toBe(false);
  });
  it('a nuclear ICBM can still be steered anywhere on Earth', () => {
    let s = ready();
    s = run(s, { t: 'buyMissile', tile: P(s).capitalTile!, kind: 'ICBM', warhead: 'nuclear' });
    s.phase = 'mil_noncombat';
    launchICBMs(s, 'p1', [Object.keys(s.nukes)[0]]);
    expect(s.icbm?.step).toBe('move1');
    for (const t of TILES) if (t.kind === 'land') expect(Math.max(...[...tilesWithin(t.id, 40)].filter(([x]) => TILES[x].kind === 'land').map(([, d]) => d))).toBeLessThanOrEqual(18);
  });
});
