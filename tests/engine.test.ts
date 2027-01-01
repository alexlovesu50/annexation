import { describe, expect, it } from 'vitest';
import { addPlayer, applyAction, createGame, redactFor, tick } from '../src/shared/engine';
import { TILES } from '../src/shared/map';
import type { Action, Battle, GameState, StarterKit, TPiece } from '../src/shared/types';
import { allLegalMoves, autoPlacement, boardOf, canKill, legalMovesFor } from '../src/shared/engine/tactical';
import { addUnit } from '../src/shared/engine/helpers';
import { setupTwoPlayer, smallKit, endMoves } from './helpers';

function act(s: GameState, pid: string, a: Action): GameState {
  const r = applyAction(s, pid, a);
  if (!r.ok) throw new Error(`${a.t}: ${r.error}`);
  return r.state;
}

describe('game flow', () => {
  it('runs setup and collects resources', () => {
    const s = setupTwoPlayer();
    const p1 = s.players[0];
    // 80 starting dev + 2 per city (8 cities)
    expect(p1.res.dev).toBe(80 + 16 - (5 * 1 + 2)); // upkeep is paid on the way to purchasing
    expect(Object.values(s.units).filter((u) => u.owner === 'p1')).toHaveLength(6);
  });

  it('advances through economic sub-phases and pays upkeep', () => {
    let s = setupTwoPlayer();
    expect(s.phase).toBe('econ_purchase'); // nothing to raze, upkeep auto-paid: straight to buying
    const p1 = s.players[0];
    expect(p1.res.dev).toBe(96 - (5 * 1 + 2));
    const cap = p1.capitalTile!;
    s = act(s, 'p1', { t: 'buy', item: 'infantry', tile: cap });
    expect(Object.values(s.units).filter((u) => u.owner === 'p1')).toHaveLength(7);
    s = act(s, 'p1', { t: 'setReady', ready: true });
    s = act(s, 'p2', { t: 'setReady', ready: true });
    expect(s.phase).toBe('mil_move');
  });

  it('enforces the per-tile placement limit', () => {
    let s = setupTwoPlayer();
    // a 2-city tile can place only 2 items per turn
    const small = s.tiles.findIndex((t) => t.cities.p1 === 2);
    s = act(s, 'p1', { t: 'buy', item: 'infantry', tile: small });
    s = act(s, 'p1', { t: 'buy', item: 'infantry', tile: small });
    const r = applyAction(s, 'p1', { t: 'buy', item: 'infantry', tile: small });
    expect(r.ok).toBe(false);
  });

  it('moves, passes and triggers a battle', () => {
    let s = setupTwoPlayer();
    for (const ph of [0]) { void ph; s = act(s, 'p1', { t: 'setReady', ready: true }); s = act(s, 'p2', { t: 'setReady', ready: true }); }
    expect(s.phase).toBe('mil_move');
    // teleport a p2 infantry next to a p1 infantry to set up a fight
    const mine = Object.values(s.units).find((u) => u.owner === 'p1' && u.type === 'infantry')!;
    const enemyId = 'p2';
    const nb = TILES[mine.tile].neighbors.find((n) => TILES[n].kind === 'land')!;
    const theirs = Object.values(s.units).find((u) => u.owner === enemyId && u.type === 'infantry')!;
    s.units[theirs.id].tile = nb;
    s = act(s, mine.owner, { t: 'move', unitIds: [mine.id], dest: nb });
    expect(s.battles).toHaveLength(1);
    expect(s.units[mine.id].battle).toBeTruthy();
    // both players pass until combat
    s = endMoves(s);
    expect(s.phase).toBe('mil_combat');
    const b = s.battles[0];
    s = act(s, b.attacker, { t: 'battlePeace', battleId: b.id, agree: false });
    expect(s.battles[0].stage).toBe('fight');
    // the attacker orders everyone back: an orderly withdrawal ends the battle as soon as the round is played
    const retreat = Object.fromEntries(s.battles[0].wego!.units.filter((u) => u.side === 'A').map((u) => [u.id, { k: 'retreat' as const }]));
    s = act(s, b.attacker, { t: 'wegoOrders', battleId: b.id, orders: retreat, ready: true });
    s = act(s, b.defender, { t: 'wegoOrders', battleId: b.id, orders: {}, ready: true });
    expect(s.battles[0].stage).toBe('done');
    expect(s.phase).toBe('mil_noncombat');
    expect(s.units[mine.id].tile).not.toBe(nb);
  });

  it('fights a land battle with simultaneous orders (realism v2)', () => {
    let s = setupTwoPlayer();
    for (let i = 0; i < 1; i++) { s = act(s, 'p1', { t: 'setReady', ready: true }); s = act(s, 'p2', { t: 'setReady', ready: true }); }
    const mine = Object.values(s.units).find((u) => u.owner === 'p1' && u.type === 'infantry')!;
    const enemyId = 'p2';
    const nb = TILES[mine.tile].neighbors.find((n) => TILES[n].kind === 'land')!;
    const theirs = Object.values(s.units).find((u) => u.owner === enemyId && u.type === 'infantry')!;
    s.units[theirs.id].tile = nb;
    s = act(s, mine.owner, { t: 'move', unitIds: [mine.id], dest: nb });
    s = endMoves(s);
    const b0 = s.battles[0];
    s = act(s, b0.attacker, { t: 'battlePeace', battleId: b0.id, agree: false });
    let b = s.battles[0];
    expect(b.stage).toBe('fight');
    expect(b.wego?.units.length).toBeGreaterThanOrEqual(2);
    // a third nation lends artillery from next door to the defender (realism v2 §6.2)
    s.players.push({ ...structuredClone(s.players[1]), id: 'p3', name: 'Cleo' });
    const nextDoor = TILES[b.tile].neighbors.find((n) => TILES[n].kind === 'land')!;
    const gun = addUnit(s, 'artillery', 'p3', nextDoor);
    expect(applyAction(s, b.attacker, { t: 'wegoSupport', battleId: b.id, unitIds: [gun.id], side: 'D' }).ok).toBe(false); // a party cannot "support"
    s = act(s, 'p3', { t: 'wegoSupport', battleId: b.id, unitIds: [gun.id], side: 'D' });
    expect(s.units[gun.id].battle).toBe(b.id);
    expect(s.battles[0].wego!.units.find((u) => u.id === gun.id)?.side).toBe('D');
    expect(applyAction(s, 'p3', { t: 'wegoSupport', battleId: b.id, unitIds: [gun.id], side: 'D' }).ok).toBe(false); // already lent
    expect(redactFor(s, 'p3').battles[0].wego!.units.filter((u) => u.side === 'D').length).toBe(s.battles[0].wego!.units.filter((u) => u.side === 'D').length);
    b = s.battles[0];
    // a side's orders alone do not run the round; both do
    s = act(s, b.attacker, { t: 'wegoOrders', battleId: b.id, orders: { [mine.id]: { k: 'assault', to: [6000, 6000] } }, ready: true });
    expect(s.battles[0].wego!.round).toBe(1);
    expect(applyAction(s, b.attacker, { t: 'wegoOrders', battleId: b.id, orders: {}, ready: true }).ok).toBe(false);
    s = act(s, b.defender, { t: 'wegoOrders', battleId: b.id, orders: {}, ready: true });
    b = s.battles[0];
    expect(b.wego!.round).toBe(2);
    expect(Object.keys(b.wego!.track).length).toBeGreaterThan(0);
    // planning timer: the server tick starts the clock, and when it runs out the round plays with the orders that are in
    const t0 = 1_000_000;
    s = tick(s, t0)!;
    expect(s.battles[0].wegoDue).toBe(t0 + 43_000);   // 13 s to watch the last round, 30 s to plan
    expect(tick(s, t0 + 1000)).toBeNull();
    s = tick(s, t0 + 43_000)!;
    expect(s.battles[0].wego!.round).toBe(3);
    expect(s.battles[0].wegoDue).toBeUndefined();
    // each player is sent only their side's picture of the battle
    const va = redactFor(s, b.attacker).battles[0].wego!;
    expect(va.rng).toBe(0);
    expect(va.units.filter((u) => u.side === 'D').every((u) => u.order.k === 'hold' && !u.path)).toBe(true);
    for (let r = 0; r < 12 && s.battles[0]?.stage === 'fight'; r++) for (const o of [b.attacker, b.defender]) if (s.battles[0]?.stage === 'fight') s = act(s, o, { t: 'wegoOrders', battleId: b.id, orders: {}, ready: true });
    expect(s.battles[0].stage).toBe('done');
    expect(s.phase).toBe('mil_noncombat');
    if (s.units[gun.id]) expect(s.units[gun.id].battle).toBeUndefined(); // the lent gun is released (or was lost)
  });

  it('annexes enemy cities with infantry', () => {
    let s = setupTwoPlayer();
    const target = s.tiles.findIndex((t) => t.cities.p2 === 2);
    for (const u of Object.values(s.units)) if (u.tile === target) delete s.units[u.id];
    addUnit(s, 'infantry', 'p1', target);
    // jump to the end of the turn
    for (let i = 0; i < 1; i++) { s = act(s, 'p1', { t: 'setReady', ready: true }); s = act(s, 'p2', { t: 'setReady', ready: true }); }
    s = endMoves(s);
    if (s.phase === 'mil_combat') return; // random collision, skip
    s = act(s, 'p1', { t: 'setReady', ready: true });
    s = act(s, 'p2', { t: 'setReady', ready: true });
    expect(s.turn).toBe(2);
    expect(s.tiles[target].cities.p1).toBe(2);
    expect(s.tiles[target].cities.p2 ?? 0).toBe(0);
  });
});

function battleWith(pieces: Omit<TPiece, 'owner'>[]): Battle {
  return {
    id: 'b', tile: 0, domain: 'land', attacker: 'a', defender: 'd', pool: [], force: {}, stage: 'fight', peaceVotes: [],
    mountain: false, paratrooper: false, noAttackerRetreat: false, setup: {}, setupDone: [], reserves: {},
    pieces: pieces.map((p) => ({ ...p, owner: p.side === 'A' ? 'a' : 'd' })), turn: 'A', movesLeft: 1, consecutivePasses: 0, log: [],
  };
}

describe('territory map', () => {
  it('has varied, connected territories with capacities and deposits', () => {
    const land = TILES.filter((t) => t.kind === 'land');
    expect(land.length).toBeGreaterThan(150);
    expect(new Set(land.map((t) => t.size)).size).toBe(4);
    expect(TILES.every((t) => t.neighbors.length > 0)).toBe(true);
    expect(TILES.every((t) => t.neighbors.every((n) => TILES[n].neighbors.includes(t.id)))).toBe(true);
    expect(land.every((t) => t.deposit && t.richness! >= 1 && t.richness! <= 3)).toBe(true);
    const usa = land.filter((t) => t.country === 'USA');
    expect(usa.length).toBeGreaterThan(2);
  });

  it('rich deposits yield more', async () => {
    const { sourceYield } = await import('../src/shared/data');
    expect(sourceYield('oil', 3, 'oil')).toBe(4);
    expect(sourceYield('oil', 1, 'oil')).toBe(2);
    expect(sourceYield('grain', 3, 'oil')).toBe(2);
  });
});

describe('tactical rules', () => {
  it('battleship armor needs support; submarines pierce it', () => {
    const lone = battleWith([
      { id: 'bs', type: 'battleship', side: 'D', r: 4, c: 4 },
      { id: 'cr', type: 'cruiser', side: 'A', r: 0, c: 4 },
    ]);
    expect(canKill(boardOf(lone.pieces), lone.pieces[1], lone.pieces[0])).toBe(false);
    const b = battleWith([
      { id: 'bs', type: 'battleship', side: 'D', r: 4, c: 4 },
      { id: 'sb', type: 'submarine', side: 'A', r: 4, c: 2 },
    ]);
    expect(legalMovesFor(boardOf(b.pieces), b.pieces[1], { mountain: false }).some((m) => m.kills.includes('bs'))).toBe(true);
  });

  it('support unlocks armored captures', () => {
    const b = battleWith([
      { id: 'bs', type: 'battleship', side: 'D', r: 4, c: 4 },
      { id: 'cr', type: 'cruiser', side: 'A', r: 0, c: 4 },
      { id: 'cr2', type: 'cruiser', side: 'A', r: 4, c: 0 },
    ]);
    const board = boardOf(b.pieces);
    expect(canKill(board, b.pieces[1], b.pieces[0])).toBe(true);
  });

  it('tank is armored against unsupported infantry only', () => {
    const b = battleWith([
      { id: 't', type: 'tank', side: 'D', r: 4, c: 4 },
      { id: 'i', type: 'infantry', side: 'A', r: 3, c: 3 },
    ]);
    const board = boardOf(b.pieces);
    expect(canKill(board, b.pieces[1], b.pieces[0])).toBe(false);
  });

  it('tank blitz kills along the line and must end next to a friendly tank', () => {
    const b = battleWith([
      { id: 't1', type: 'tank', side: 'A', r: 0, c: 0 },
      { id: 't2', type: 'tank', side: 'A', r: 3, c: 1 },
      { id: 'e1', type: 'infantry', side: 'D', r: 2, c: 0 },
    ]);
    const blitz = allLegalMoves(b, 'A').filter((m) => m.pieceId === 't1' && m.kind === 'blitz');
    expect(blitz.map((m) => m.to)).toEqual([[3, 0], [4, 0]]);
    expect(blitz[0].kills).toEqual(['e1']);
  });

  it('bomber hits every enemy in the 3x3 around its new square', () => {
    const b = battleWith([
      { id: 'bm', type: 'bomber', side: 'A', r: 2, c: 2 },
      { id: 'x', type: 'infantry', side: 'D', r: 4, c: 1 },
      { id: 'y', type: 'infantry', side: 'D', r: 4, c: 3 },
    ]);
    const mv = allLegalMoves(b, 'A').find((m) => m.to[0] === 3 && m.to[1] === 2)!;
    expect(mv.kind).toBe('bomb');
    expect(mv.kills.sort()).toEqual(['x', 'y']);
  });

  it('mountain battles stop attacking land units one square past the midline', () => {
    const b = battleWith([{ id: 'm', type: 'mech', side: 'A', r: 1, c: 0 }, { id: 'z', type: 'infantry', side: 'D', r: 7, c: 7 }]);
    b.mountain = true;
    const rows = allLegalMoves(b, 'A').map((m) => m.to[0]);
    expect(Math.max(...rows)).toBe(4);
  });

  it('fighter flyby continues past the target', () => {
    const b = battleWith([
      { id: 'f', type: 'fighter', side: 'A', r: 0, c: 0 },
      { id: 'e', type: 'infantry', side: 'D', r: 2, c: 2 },
    ]);
    const flyby = allLegalMoves(b, 'A').filter((m) => m.kind === 'flyby');
    expect(flyby.length).toBe(5);
    expect(flyby.every((m) => m.kills[0] === 'e')).toBe(true);
  });
});

describe('moving at the same time', () => {
  const start = () => { let s = setupTwoPlayer(); s = act(s, 'p1', { t: 'setReady', ready: true }); return act(s, 'p2', { t: 'setReady', ready: true }); };
  const step = (s: GameState, o: string) => { const u = Object.values(s.units).find((x) => x.owner === o && x.type === 'infantry' && !x.carriedBy)!; return { u, dest: TILES[u.tile].neighbors.find((n) => TILES[n].kind === 'land' && Object.keys(s.tiles[n].cities).every((c) => c === o))! }; };
  it('lets everybody move in any order, to any number of places, until all are ready', () => {
    let s = start(); expect(s.phase).toBe('mil_move');
    const oil = s.players[1].res.oil;
    for (const o of ['p2', 'p1', 'p2']) { const { u, dest } = step(s, o); if (Object.values(s.units).filter((x) => x.id === u.id && x.moveUsed > 0).length) continue; s = act(s, o, { t: 'move', unitIds: [u.id], dest }); }
    expect(s.players[1].res.oil).toBe(oil);
    s = act(s, 'p1', { t: 'setReady', ready: true }); expect(s.phase).toBe('mil_move');
    const { u, dest } = step(s, 'p1'); expect(applyAction(s, 'p1', { t: 'move', unitIds: [u.id], dest }).ok).toBe(false);   // who is ready has to take it back first
    expect(endMoves(s).phase).not.toBe('mil_move');
  });
  it('calls back a nation attacked after it was ready, for 30 seconds', () => {
    let s = start(); const mine = Object.values(s.units).find((u) => u.owner === 'p1' && u.type === 'infantry')!, nb = TILES[mine.tile].neighbors.find((n) => TILES[n].kind === 'land')!;
    s.units[Object.values(s.units).find((u) => u.owner === 'p2' && u.type === 'infantry')!.id].tile = nb;
    s = act(s, 'p2', { t: 'setReady', ready: true }); s = act(s, 'p1', { t: 'move', unitIds: [mine.id], dest: nb });
    expect(s.players[1]).toMatchObject({ ready: false, recalled: true });
    for (const agree of [true, false]) expect(applyAction(s, 'p1', { t: 'battlePeace', battleId: s.battles[0].id, agree }).ok).toBe(false);   // talks and battles wait for the moves
    s = act(s, 'p1', { t: 'setReady', ready: true }); expect(s.phase).toBe('mil_move');
    s = tick(s, 1000)!; expect(s.players[1].recallDue).toBe(31000); expect(tick(s, 20000)).toBeNull();
    expect(tick(s, 31000)!.phase).toBe('mil_combat');
  });
});

describe('beachheads', () => {
  it('troops holding empty land can found a city there, once per turn', () => {
    let s = setupTwoPlayer();
    expect(s.phase).toBe('econ_purchase');
    const far = TILES.findIndex((t, i) => t.kind === 'land' && !Object.values(s.tiles[i].cities).some((n) => n > 0)
      && !t.neighbors.some((n) => (s.tiles[n].cities.p1 ?? 0) > 0) && !Object.values(s.units).some((u) => u.tile === i));
    expect(applyAction(s, 'p1', { t: 'buy', item: 'city', tile: far }).ok).toBe(false); // nobody there
    addUnit(s, 'infantry', 'p1', far);
    s = act(s, 'p1', { t: 'buy', item: 'city', tile: far });
    expect(s.tiles[far].cities.p1).toBe(1);
  });
});

describe('combat supplies', () => {
  it('units that fought use up resources; shortfalls are paid in money or owed with upkeep', async () => {
    const { chargeWarCosts } = await import('../src/shared/engine/military');
    const { upkeepOf } = await import('../src/shared/engine/helpers');
    const s = setupTwoPlayer();
    const p = s.players.find((x) => x.id === 'p1')!;
    const tile = Object.values(s.units).find((u) => u.owner === 'p1')!.tile;
    const tank = addUnit(s, 'tank', 'p1', tile), inf = addUnit(s, 'infantry', 'p1', tile);
    for (const u of Object.values(s.units)) u.fought = false;
    tank.fought = true; inf.fought = true;
    p.res.grain = 5; p.res.iron = 5; p.res.oil = 0; p.res.dev = 10;
    const base = upkeepOf(s, 'p1');
    chargeWarCosts(s);
    expect(p.res.grain).toBe(4); expect(p.res.iron).toBe(4);   // rations + tank shells
    expect(p.res.dev).toBe(8);                                 // 1 missing oil -> 2 money
    expect(p.lastWarCost).toMatchObject({ units: 2, oil: 1, dev: 2 });
    p.res.dev = 0; p.res.oil = 0;
    chargeWarCosts(s);
    expect(p.warDebt).toBe(2);
    expect(upkeepOf(s, 'p1')).toBe(base);                      // never blocks upkeep: taken from the next income
  });
});
