// Battles have a clock at every step, and can be watched again by everyone.
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { applyAction, redactFor, tick } from '../src/shared/engine';
import { FILMS_KEPT, camera } from '../src/shared/engine/film';
import { WEGO_PLAN_S, WEGO_WATCH_S, planSeconds } from '../src/shared/engine/battle';
import { MAX_ROUNDS } from '../src/shared/wego/sim';
import { openView, wegoView } from '../src/shared/wego/view';
import { createFilms } from '../src/server/films';
import { addUnit } from '../src/shared/engine/helpers';
import { TILES } from '../src/shared/map';
import type { Action, Battle, FilmFrame, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

const act = (s: GameState, pid: string, a: Action) => { const r = applyAction(s, pid, a); if (!r.ok) throw new Error(`${a.t}: ${r.error}`); return r.state; };
afterEach(() => { camera.shoot = camera.drop = undefined; });

/** Two armies on one territory, at the start of the fighting step (peace still possible). */
function atWar() {
  let s = setupTwoPlayer();
  s = act(act(s, 'p1', { t: 'setReady', ready: true }), 'p2', { t: 'setReady', ready: true });
  const mine = Object.values(s.units).find((u) => u.owner === s.moveCursor && u.type === 'infantry')!, foe = mine.owner === 'p1' ? 'p2' : 'p1';
  const nb = TILES[mine.tile].neighbors.find((n) => TILES[n].kind === 'land')!;
  Object.values(s.units).find((u) => u.owner === foe && u.type === 'infantry')!.tile = nb;
  s = act(s, mine.owner, { t: 'move', unitIds: [mine.id], dest: nb });
  for (let g = 0; g < 6 && s.phase === 'mil_move'; g++) s = act(s, s.moveCursor!, { t: 'endMoveTurn' });
  return s;
}

it('two people who never answer still get through a whole battle', () => {
  const kept = new Map<string, FilmFrame[]>();
  camera.shoot = (_room, f, frame) => { kept.set(f.id, [...(kept.get(f.id) ?? []), structuredClone(frame)]); };
  let s = atWar(), now = 1_000_000;
  expect(s.battles[0].stage).toBe('peace');
  s = tick(s, now)!;                                    // the clock for the talks starts
  expect(tick(s, now + WEGO_PLAN_S * 1000)).toBeNull(); // a few seconds more, for the screen to open
  s = tick(s, now += 35_000)!;
  expect(s.battles[0].stage).toBe('fight');
  const start = now;
  for (let k = 0; k < 60 && s.battles[0].stage === 'fight'; k++) s = tick(s, (now += s.battles[0].wegoDue ? s.battles[0].wegoDue - now : 1000)) ?? s;
  expect(s.battles[0].stage).toBe('done');
  expect(now - start).toBeLessThanOrEqual(MAX_ROUNDS * (WEGO_PLAN_S + WEGO_WATCH_S + 2) * 1000);
  // it is on film, round by round, with its outcome
  const [film] = s.films!;
  expect(s.films).toHaveLength(1);
  expect(film).toMatchObject({ battle: s.battles[0].id, winner: s.battles[0].result!.winner, rounds: s.battles[0].wego!.round - 1 });
  const frames = kept.get(film.id)!;
  expect(frames.map((f) => f.w!.round)).toEqual(Array.from({ length: film.rounds }, (_, i) => i + 2));
  expect(redactFor(s, 'p2').films).toEqual(s.films);
  // afterwards everything on the field can be seen, but neither the dice nor what was planned
  const w = openView(frames[0].w!);
  expect(w.units).toHaveLength(frames[0].w!.units.length);
  expect(w.rng + w.seed).toBe(0);
  expect(w.units.every((u) => u.order.k === 'hold' && !u.path)).toBe(true);
  expect(wegoView(frames[0].w!, null)).toEqual(w);     // the same for those who watch it live
});

it('a commander with two battles at once has twice the time', () => {
  let s = atWar();
  s = act(s, s.battles[0].attacker, { t: 'battlePeace', battleId: s.battles[0].id, agree: false });
  expect(planSeconds(s, s.battles[0])).toBe(WEGO_PLAN_S);
  s.battles.push({ ...structuredClone(s.battles[0]), id: 'other' });
  expect(planSeconds(s, s.battles[0])).toBe(2 * WEGO_PLAN_S);
  s.battles[1].wegoAuto = [s.battles[1].attacker, s.battles[1].defender];
  expect(planSeconds(s, s.battles[0])).toBe(WEGO_PLAN_S);
});

it('a battle in the air is drawn up and played by the clock when nobody does, and filmed move by move', () => {
  let s = atWar(), now = 5_000_000, shots = 0;
  camera.shoot = (_r, _f, frame) => { expect(frame.pieces!.length).toBeGreaterThan(0); shots++; };
  const b = s.battles[0], a = addUnit(s, 'fighter', b.attacker, b.tile), d = addUnit(s, 'fighter', b.defender, b.tile);
  const air: Battle = { ...structuredClone(b), id: 'air', domain: 'air', stage: 'setup', force: { [b.attacker]: [a.id], [b.defender]: [d.id] }, controller: {}, noAttackerRetreat: true };
  a.battle = d.battle = 'air';
  s.battles = [air];
  for (let k = 0; k < 40 && s.battles[0].stage !== 'done'; k++) s = tick(s, (now += 35_000)) ?? s;
  expect(s.battles[0].stage).toBe('done');
  expect(shots).toBe(s.films![0].rounds);
  expect(s.films![0].domain).toBe('air');
});

it('the server keeps films in small files and throws the oldest away', () => {
  const dir = mkdtempSync(join(tmpdir(), 'films-'));
  try {
    const films = createFilms(dir, new Map([['ROOM', 1]]));
    const card = { id: '3-b1-0', battle: 'b1', turn: 3, tile: 1, domain: 'air' as const, attacker: 'p1', defender: 'p2', rounds: 1 };
    films.shoot('ROOM', card, { pieces: [], turn: 'A' });
    films.shoot('ROOM', { ...card, rounds: 2 }, { pieces: [], turn: 'D' });
    films.shoot('ROOM', { ...card, rounds: 2 }, { pieces: [], turn: 'D' });   // the same round once more
    films.shoot('GONE', card, { pieces: [], turn: 'A' });
    expect(films.read('ROOM', card.id).map((f) => f.turn)).toEqual(['A', 'D']);
    expect(films.read('ROOM', '../../accounts')).toEqual([]);
    createFilms(dir, new Map([['ROOM', 1]]));            // after a restart: films of games that are gone go too
    expect(readdirSync(dir)).toEqual(['ROOM.3-b1-0.gz']);
    films.dropRoom('ROOM');
    expect(readdirSync(dir)).toEqual([]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  expect(FILMS_KEPT).toBeGreaterThanOrEqual(8);
});

it('an enemy nobody sees is reported by scouts, to the side that looks for him only', async () => {
  const { createWego, runRound } = await import('../src/shared/wego/sim');
  const { planOrders } = await import('../src/shared/wego/ai');
  const { setOrders } = await import('../src/shared/wego/sim');
  const land = TILES.map((_, i) => i).filter((i) => TILES[i].kind === 'land');
  let met = 0, reports = 0;
  for (let k = 0; k < 12; k++) {
    const b = createWego({ tile: land[k * 11], seed: 77 + k, vis: 0.6, attacker: 'A', defender: 'D', units: [
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ id: `t${i}`, owner: 'A', type: 'tank' as const })), { id: 'foot', owner: 'D', type: 'infantry' as const, pos: { u: 0.5, v: 0.5 }, facing: 180, dig: 1 }] });
    const r = b.report?.A;
    if (r) {
      reports++;
      const foot = b.units.find((u) => u.id === 'foot')!;
      expect(Math.hypot(foot.x - r[0], foot.y - r[1])).toBeLessThanOrEqual(r[2]);
      expect(wegoView(b, 'A').report?.A).toEqual(r);
      expect(wegoView(b, 'D').report?.A).toBeUndefined();
      expect(openView(b).report).toBeUndefined();
    }
    while (!b.result) { setOrders(b, 'A', planOrders(b, 'A')); setOrders(b, 'D', planOrders(b, 'D')); runRound(b); }
    if (b.result.winner === 'A') met++;
  }
  expect(reports).toBeGreaterThan(3);
  expect(met).toBeGreaterThanOrEqual(11);              // six tanks do find a single infantry unit
});
