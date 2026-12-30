import { describe, expect, it } from 'vitest';
import { applyAction } from '../src/shared/engine';
import { cultureLeader, dumpOf, festivalOf } from '../src/shared/engine/comeback';
import { bondHoldings, finOf, labChance, yieldQuote } from '../src/shared/engine/finance';
import { FILMS_KEPT, camera, shoot } from '../src/shared/engine/film';
import { raidTargetsAt } from '../src/shared/engine/helpers';
import { OPS } from '../src/shared/engine/intel';
import { launchChance, padOf } from '../src/shared/engine/space';
import { MIL_BATTLES, TECH_WIN, blocAgainst, fightRecord, hegemony, milPower, scienceMarks, trackVictory, victoryProgress } from '../src/shared/engine/victory';
import { comebackAction, nearWin } from '../src/shared/bot/comeback';
import { judgeResolution } from '../src/shared/bot/diplomacy';
import { TECH, learn, techCount } from '../src/shared/tech';
import type { Action, GameState, Player } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

const must = (s: GameState, pid: string, a: Action) => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(`${a.t}: ${r.error}`); return r.state; };
function purchase(): GameState {
  let s = setupTwoPlayer();
  for (let g = 0; g < 6 && s.phase !== 'econ_purchase'; g++) for (const p of ['p1', 'p2']) if (s.phase !== 'econ_purchase') { const r = applyAction(s, p, { t: 'setReady', ready: true }); if (r.ok) s = r.state; }
  for (const p of s.players) { finOf(p).gdp = 100; finOf(p).prevGdp = 100; p.res.dev = 5000; }
  return s;
}
const teach = (p: Player, n: number) => { for (const t of TECH) if (techCount(p) < n) learn(p, t.id); };
/** p1 has all it takes for the scientific victory. */
function ahead(): GameState {
  const s = purchase(), a = s.players[0], tile = s.tiles.findIndex((t) => (t.cities.p1 ?? 0) > 0);
  teach(a, TECH_WIN); teach(s.players[1], TECH_WIN - 4);
  a.space = { pad: tile, orbits: {}, unlocked: ['leo', 'meo', 'geo'] };
  s.satellites = [{ id: 'g', owner: 'p1', kind: 'geo', launched: 0, tile: 0 }];
  finOf(a).gdp = 200;
  for (const u of Object.values(s.units)) if (u.owner === 'p2') delete s.units[u.id];
  return s;
}
const ofScience = (s: GameState) => victoryProgress(s, s.players[0]).find((v) => v.id === 'science')!;

describe('a scientific victory can be taken away', () => {
  it('counts while every mark is held, and starts again when one is lost', () => {
    const s = ahead();
    expect(scienceMarks(s, s.players[0]).all).toBe(true);
    trackVictory(s); trackVictory(s);
    expect(ofScience(s).holding).toBe(2);
    teach(s.players[1], TECH_WIN);                  // level is not enough to stop it
    trackVictory(s); expect(ofScience(s).holding).toBe(3);
    teach(s.players[1], TECH_WIN + 1);
    expect(scienceMarks(s, s.players[0]).ahead?.id).toBe('p2');
    trackVictory(s);
    expect(ofScience(s).holding).toBeUndefined();
    expect(s.victoryTrack!.hold!['p1:science']).toBe(0);
    expect(s.chat.at(-1)!.text).toMatch(/^🛑 .+ no longer meets the Scientific victory/);
  });
  it('needs the pad and an own geostationary satellite', () => {
    const s = ahead(), a = s.players[0], pad = a.space!.pad!;
    s.satellites = [];
    expect(scienceMarks(s, a).all).toBe(false);
    s.satellites = [{ id: 'g', owner: 'p2', kind: 'geo', launched: 0, tile: 0 }];
    expect(scienceMarks(s, a).all).toBe(false);
    s.satellites[0].owner = 'p1';
    const city = s.tiles[pad].cities; s.tiles[pad].cities = { p2: 1 };       // the territory falls
    expect(scienceMarks(s, a).all).toBe(false);
    s.tiles[pad].cities = city;
    expect(scienceMarks(s, a).all).toBe(true);
  });
  it('a missile or bombers can go for the pad', () => {
    const s = ahead(), pad = s.players[0].space!.pad!;
    expect(raidTargetsAt(s, pad, 'p2')).toContain('pad');
    s.missiles = { m: { id: 'm', kind: 'IRBM', owner: 'p2', tile: pad } as never };
    s.phase = 'mil_noncombat';
    for (const u of Object.values(s.units)) if (u.type === 'sam') delete s.units[u.id];
    const r = applyAction(s, 'p2', { t: 'fireMissile', missileId: 'm', target: pad, aim: 'pad', victim: 'p1' });
    expect(r).toMatchObject({ ok: true });
    const t = (r as { state: GameState }).state;
    expect(t.missileEvents!.at(-1)!.result).toMatch(/launch pad destroyed/);
    expect(padOf(t, t.players[0])).toBeNull();
    expect(raidTargetsAt(t, pad, 'p2')).not.toContain('pad');
  });
  it('hurried research works as if it had run longer, once, for the price of the research', () => {
    let s = purchase();
    s = must(s, 'p2', { t: 'research', tech: 'electromagnetism' });
    const b = () => s.players[1], had = b().res.dev, slow = labChance(s, b(), b().projects![0], 1);
    s = must(s, 'p2', { t: 'rushResearch', tech: 'electromagnetism' });
    expect(b().res.dev).toBeLessThan(had);
    expect(labChance(s, b(), b().projects![0], 1)).toBeGreaterThan(slow + 0.3);
    expect(applyAction(s, 'p2', { t: 'rushResearch', tech: 'electromagnetism' })).toMatchObject({ ok: false, error: 'Already hurried' });
    expect(applyAction(s, 'p1', { t: 'rushResearch', tech: 'electromagnetism' }).ok).toBe(false);
  });
  it('export controls halve the chance of research, for the nation they name only', () => {
    const s = purchase(), [a, b] = s.players, x = { tech: 'electromagnetism' as const, started: s.turn };
    const free = labChance(s, a, x, 2);
    s.assembly = { ...(s.assembly ?? { proposals: [], history: [] }), active: [{ id: 'r', kind: 'tech_controls', by: 'p2', target: 'p1', from: s.turn, until: s.turn + 5 }] } as never;
    expect(labChance(s, a, x, 2)).toBeCloseTo(free / 2, 1);
    expect(labChance(s, b, x, 2)).toBe(free);
  });
  it('saboteurs set back the laboratories and the rockets', () => {
    let s = ahead();
    s.turn = 9;
    const a = s.players[0], b = s.players[1];
    a.projects = [{ tech: 'electromagnetism', started: 5 }, { tech: 'radio', started: 8 }];
    b.intel = { nets: { p1: 3 }, cyber: 0 };
    const odds = launchChance(s, a, 'geo');
    let done: GameState | null = null;
    for (let i = 1; i < 60 && !done; i++) { const r = must({ ...structuredClone(s), rngState: i * 7919 }, 'p2', { t: 'spyOp', nation: 'p1', op: 'hinder' }); if (r.players[1].intel!.ops!.at(-1)!.ok) done = r; }
    s = done!;
    expect(s.players[0].projects!.map((x) => x.started)).toEqual([7, 9]);
    expect(launchChance(s, s.players[0], 'geo')).toBeLessThan(odds - 0.2);
    s.turn += 2;
    expect(launchChance(s, s.players[0], 'geo')).toBeGreaterThan(odds - 0.2);
    expect(OPS.hinder.net).toBe(1);
  });
});

describe('the other victories can be taken away too', () => {
  it('culture: festivals let those behind catch up, never the first', () => {
    let s = purchase();
    s.players[0].culture = 1000; s.players[1].culture = 300;
    expect(cultureLeader(s)!.id).toBe('p1');
    expect(applyAction(s, 'p1', { t: 'holdFestival' }).ok).toBe(false);
    const first = festivalOf(s, s.players[1]);
    expect(first.gain).toBe(40);
    s = must(s, 'p2', { t: 'holdFestival' });
    expect(festivalOf(s, s.players[1]).cost.dev).toBeGreaterThan(first.cost.dev);
    s = must(must(s, 'p2', { t: 'holdFestival' }), 'p2', { t: 'holdFestival' });
    expect(s.players[1].culture).toBe(420);        // the leader no longer has two and a half times as much
    expect(applyAction(s, 'p2', { t: 'holdFestival' })).toMatchObject({ ok: false, error: 'At most 3 festivals a turn' });
  });
  it('economy: selling off its bonds takes a holder away and hurts its money', () => {
    let s = purchase();
    const a = finOf(s.players[0]);
    a.bonds = [{ id: 'b1', amount: 40, rate: 4, issued: 1, due: 9, held: { p2: 20 }, heldFx: { p2: 1 } }];
    s.markets = { ...(s.markets ?? {}), p1: 120 };
    expect(hegemony(s, s.players[0]).holders).toBe(1);
    const cash = s.players[1].res.dev, fx = a.currency, quote = yieldQuote(s, s.players[0]);
    expect(dumpOf(s, s.players[1], 'p1').face).toBe(20);
    s = must(s, 'p2', { t: 'dumpBonds', nation: 'p1' });
    expect(bondHoldings(s, 'p2')).toHaveLength(0);
    expect(hegemony(s, s.players[0]).holders).toBe(0);
    expect(s.players[1].res.dev).toBeGreaterThan(cash + 15);
    expect(finOf(s.players[0]).currency).toBeLessThan(fx);
    expect(s.markets!.p1).toBeLessThan(120);
    expect(yieldQuote(s, s.players[0])).toBeGreaterThanOrEqual(quote);
    expect(applyAction(s, 'p2', { t: 'dumpBonds', nation: 'p1' }).ok).toBe(false);
  });
  it('arms: only the latest battles count, and an alliance can outweigh the strongest', () => {
    const s = purchase(), a = s.players[0];
    a.record = { won: 30, lost: 0, last: Array(MIL_BATTLES).fill(1) };
    expect(fightRecord(a).rate).toBe(1);
    a.record = { won: 30, lost: 3, last: [...Array(MIL_BATTLES - 3).fill(1), 0, 0, 0] };
    expect(fightRecord(a).rate).toBeCloseTo(0.75);
    a.record = { won: 10, lost: 10 };                 // a game begun before
    expect(fightRecord(a).rate).toBeCloseTo(0.5);
    s.players.push({ ...structuredClone(s.players[1]), id: 'p3', name: 'Cy' });
    const own = Object.values(s.units).filter((u) => u.owner === 'p2');
    for (const u of own) s.units['c' + u.id] = { ...u, id: 'c' + u.id, owner: 'p3' };
    const extra = Object.values(s.units).filter((u) => u.owner === 'p1');
    extra.slice(0, 1).forEach((u) => { s.units['x' + u.id] = { ...u, id: 'x' + u.id }; });
    expect(milPower(s, 'p1')).toBeGreaterThan(milPower(s, 'p2'));
    expect(blocAgainst(s, a).beaten).toBe(true);
    s.treaties = [{ id: 't', kind: 'alliance', parties: ['p2', 'p3'], status: 'in_force' } as never];
    expect(blocAgainst(s, a).beaten).toBe(false);
    expect(blocAgainst(s, a).names).toHaveLength(2);
  });
});

describe('AI nations fight back', () => {
  it('see who is about to win, and race on borrowed money', () => {
    let s = ahead();
    trackVictory(s);
    expect(nearWin(s, 'p2')).toMatchObject({ id: 'p1', road: 'science', held: 1 });
    expect(nearWin(s, 'p1')?.road).not.toBe('military');
    s.players[1].res.dev = 150; s.players[1].intel = { nets: { p1: 1 }, cyber: 0, opsTurn: s.turn, opsCount: 2 };
    const seen: string[] = [];
    for (let i = 0; i < 14; i++) { const a = comebackAction(s, s.players[1]); if (!a) break; seen.push(a.t); s = must(s, 'p2', a); }
    expect(seen).toContain('issueBonds'); expect(seen).toContain('research'); expect(seen).toContain('rushResearch');
    expect(judgeResolution(s, s.players[1], { kind: 'tech_controls', by: 'p2', target: 'p1' })).toBeGreaterThan(0.5);
    expect(judgeResolution(s, s.players[0], { kind: 'tech_controls', by: 'p2', target: 'p1' })).toBeLessThan(0);
  });
  it('hold festivals and sell bonds when it is culture or money', () => {
    const s = purchase();
    s.players[0].culture = 1000; s.players[1].culture = 300;
    s.victoryTrack = { econ: {}, hold: { 'p1:culture': 2 } };
    expect(comebackAction(s, s.players[1])).toEqual({ t: 'holdFestival' });
    finOf(s.players[0]).bonds = [{ id: 'b1', amount: 40, rate: 4, issued: 1, due: 9, held: { p2: 20 }, heldFx: { p2: 1 } }];
    s.victoryTrack = { econ: { p1: 2 }, hold: {} };
    expect(comebackAction(s, s.players[1])).toEqual({ t: 'dumpBonds', nation: 'p1' });
    s.victoryTrack = { econ: {}, hold: {} };
    expect(comebackAction(s, s.players[1])).toBeNull();
  });
});

it('the list of battle films stays short even where nothing is filmed', () => {
  const s = purchase(), had = { ...camera };
  delete camera.drop; delete camera.shoot;
  for (let i = 0; i < FILMS_KEPT + 3; i++) shoot(s, { id: 'b' + i, tile: 0, domain: 'land', attacker: 'p1', defender: 'p2', pieces: [], turn: 1 } as never);
  Object.assign(camera, had);
  expect(s.films).toHaveLength(FILMS_KEPT);
  expect(s.films![0].battle).toBe('b3');
});
