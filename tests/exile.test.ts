import { describe, expect, it } from 'vitest';
import { applyAction, tick } from '../src/shared/engine';
import { killCapital, getPlayer, unitsAt } from '../src/shared/engine/helpers';
import { exileTurn, footholds, occupierOf, refuges, unrestNeed } from '../src/shared/engine/exile';
import { observedTiles } from '../src/shared/engine/space';
import { botAction } from '../src/shared/bot';
import { crisisTurn } from '../src/shared/engine/crises';
import type { Action, GameState } from '../src/shared/types';
import { setupTwoPlayer } from './helpers';

function must(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}
/** Alice, Bob and Zed; Zed has a few cities, and Alice has just taken Bob's capital with every city around it. */
function fallen(keep = 0) {
  const s = setupTwoPlayer(), z = structuredClone(s.players[1]);
  s.turn = 6; z.id = 'p3'; z.name = 'Zed'; z.seat = 2;
  const free = s.tiles.findIndex((t, i) => i > 0 && !Object.keys(t.cities).length && t.sources && isFree(s, i));
  z.capitalTile = free; s.tiles[free].cities.p3 = 4; s.players.push(z);
  const bob = s.players[1], cap = bob.capitalTile!, mine = s.tiles.map((_, i) => i).filter((i) => (s.tiles[i].cities.p2 ?? 0) > 0);
  for (const u of Object.values(s.units)) if (u.owner === 'p2') delete s.units[u.id];
  const kept = mine.filter((t) => t !== cap).slice(0, keep);
  for (const t of mine) if (!kept.includes(t)) { s.tiles[t].cities.p1 = (s.tiles[t].cities.p1 ?? 0) + s.tiles[t].cities.p2; delete s.tiles[t].cities.p2; }
  s.chron = [{ turn: 1, idx: {}, own: mine.map((t) => [t, 'p2'] as [number, string]), news: [] }];
  killCapital(s, bob, 'sacked by Alice', 'p1');
  return { s, cap, kept, mine };
}
import { TILES } from '../src/shared/map';
const isFree = (_s: GameState, i: number) => TILES[i].kind === 'land';

/** An AI in exile is waited for as well, and says when it is done. */
function botWaits(s0: GameState) {
  let s = structuredClone(s0); const p = () => getPlayer(s, 'p2'); p().isBot = true;
  const was = s.phase;
  for (let i = 0; i < 12 && s.phase === was; i++) s = must(s, 'p2', botAction(s, 'p2')!);
  expect(s.phase).toBe('mil_move');
  return was;
}

describe('government in exile', () => {
  it('takes three nations: with one rival left the war is over', () => {
    const s = setupTwoPlayer(); s.turn = 6;
    killCapital(s, s.players[1], 'test', 'p1');
    expect([s.players[1].alive, s.players[1].exile]).toEqual([false, undefined]);
  });

  it('remembers its homeland and finds a host that is not the conqueror', () => {
    const { s, mine } = fallen();
    const e = getPlayer(s, 'p2').exile!;
    expect(e.host).toBe('p3');
    expect(new Set(e.home)).toEqual(new Set(mine));
    for (const t of mine) expect(observedTiles(s, 'p2').has(t)).toBe(true);
  });

  it('a temporary capital: at once, but shaken', () => {
    const { s, kept } = fallen(1);
    const p = getPlayer(s, 'p2'), was = p.stability ?? 60;
    expect(refuges(s, p)).toEqual(kept);
    const n = getPlayer(must(s, 'p2', { t: 'exile', op: 'interim', tile: kept[0] }), 'p2');
    expect([n.alive, n.capitalTile, n.exile]).toEqual([true, kept[0], undefined]);
    expect(n.stability).toBeLessThan(was);
    // once the government is abroad that door is closed
    const gone = must(s, 'p2', { t: 'exile', op: 'abroad' });
    expect(applyAction(gone, 'p2', { t: 'exile', op: 'interim', tile: kept[0] }).ok).toBe(false);
  });

  it('resistance frees an unguarded territory, and the government comes home', () => {
    let { s } = fallen();
    const at = getPlayer(s, 'p2').exile!.home.find((t) => (s.tiles[t].cities.p1 ?? 0) >= 2 && !unitsAt(s, t).length)!;
    expect(at).toBeDefined();
    const need = unrestNeed(s, at, 'p2');
    for (let i = 0; i < need; i++) { s = must(s, 'p2', { t: 'exile', op: 'resist', tile: at }); s.turn++; exileTurn(s); }
    expect(s.tiles[at].cities.p2).toBeGreaterThanOrEqual(2);
    expect(footholds(s, getPlayer(s, 'p2'))).toContain(at);
    getPlayer(s, 'p2').exile!.power = 12;
    s = must(s, 'p2', { t: 'exile', op: 'home', tile: at });
    const p = getPlayer(s, 'p2');
    expect([p.alive, p.capitalTile, p.returns]).toEqual([true, at, 1]);
    expect(unitsAt(s, at, 'p2').length).toBeGreaterThanOrEqual(4);
    expect(s.news!.some((n) => n.kind === 'exile_home')).toBe(true);
  });

  it('soldiers in a territory put a rising down', () => {
    let { s } = fallen();
    const at = getPlayer(s, 'p2').exile!.home.find((t) => occupierOf(s, t, 'p2')?.id === 'p1')!;
    const u = Object.values(s.units).find((x) => x.owner === 'p1' && x.type === 'infantry')!; u.tile = at;
    getPlayer(s, 'p2').exile!.unrest[at] = unrestNeed(s, at, 'p2') - 1;
    s = must(s, 'p2', { t: 'exile', op: 'resist', tile: at });
    expect(s.tiles[at].cities.p2 ?? 0).toBe(0);
    expect(getPlayer(s, 'p1').pendingDevLoss).toBeGreaterThan(0);
  });

  it('another nation can give the homeland back', () => {
    let { s } = fallen();
    const at = getPlayer(s, 'p2').exile!.home.find((t) => t !== getPlayer(s, 'p1').capitalTile && (s.tiles[t].cities.p1 ?? 0) > 0)!;
    const n = s.tiles[at].cities.p1;
    s = must(s, 'p1', { t: 'liberate', tile: at, to: 'p2' });
    expect([s.tiles[at].cities.p1 ?? 0, s.tiles[at].cities.p2]).toEqual([0, n]);
    expect(applyAction(s, 'p1', { t: 'liberate', tile: at, to: 'p2' }).ok).toBe(false);
  });

  it('the Buy step waits for a person in exile, but not for one who left or only watches', () => {
    let { s } = fallen();
    s = must(s, 'p1', { t: 'setReady', ready: true }); s = must(s, 'p3', { t: 'setReady', ready: true });
    getPlayer(s, 'p2').ready = false;
    expect(s.phase).toBe('econ_purchase');
    expect(tick(s, Date.now())).toBeNull();
    expect(botWaits(s)).toBe('econ_purchase');
    expect(must(s, 'p2', { t: 'exile', op: 'watch' }).phase).toBe('mil_move');
    expect(must(s, 'p2', { t: 'setReady', ready: true }).phase).toBe('mil_move');
    getPlayer(s, 'p2').connected = false;
    expect(tick(s, Date.now())!.phase).toBe('mil_move');
  });

  it('an AI in exile acts within the rules until it has nothing left to do', () => {
    for (const keep of [0, 2]) {
      let { s } = fallen(keep);
      getPlayer(s, 'p2').isBot = true; getPlayer(s, 'p2').exile!.power = 12;
      for (let i = 0; i < 12; i++) { const a = botAction(s, 'p2'); if (!a || getPlayer(s, 'p2').alive) break; s = must(s, 'p2', a); }
      expect(getPlayer(s, 'p2').exile?.fresh).toBeUndefined();
    }
  });
});

describe('backs to the wall', () => {
  it('a nation that has lost most of its cities gets a way out, once', () => {
    let s = setupTwoPlayer(); s.turn = 7;
    const p = getPlayer(s, 'p1'); p.peak = 500;
    crisisTurn(s);
    const c = s.world!.crises!.find((x) => x.kind === 'last_stand' && x.nations.includes('p1'))!;
    expect(c).toBeDefined();
    const n = Object.values(s.units).filter((u) => u.owner === 'p1' && u.type === 'infantry').length;
    s = must(s, 'p1', { t: 'respondCrisis', id: c.id, choice: 'levee' });
    expect(Object.values(s.units).filter((u) => u.owner === 'p1' && u.type === 'infantry').length).toBe(n + 4);
    s.turn++; getPlayer(s, 'p1').peak = 500; crisisTurn(s);
    expect(s.world!.crises!.some((x) => x.kind === 'last_stand' && x.nations.includes('p1'))).toBe(false);
  });
});
