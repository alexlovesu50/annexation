// Rule-based AI for computer-controlled nations. Pure: reads the state, returns the next action to take
// (or null when it has nothing to do right now). The server applies one action at a time.
import { UNITS, cityCost } from '../data';
import { TILES, hexDistance, isLand, isSea, tilesWithin } from '../map';
import type { Action, Battle, GameState, Player, Side, TMove, Unit, UnitType } from '../types';
import {
  canPay, cityTotal, contested, domainOf, isFriendlyTile, movesLeft, ownCities, soleCityOwner,
  totalCities, unfriendlyOwners, unitsAt, upkeepOf, withinCapitalReach,
} from '../engine/helpers';
import { actorFor, retreatTile } from '../engine/battle';
import { allLegalMoves, applyTMove, autoPlacement } from '../engine/tactical';
import { findPath } from '../engine/military';

/** Rough fighting value of each unit, used for both strategic and tactical decisions. */
export const VALUE: Record<UnitType, number> = {
  infantry: 1, mech: 2, general: 3.5, tank: 3, artillery: 2.5,
  cruiser: 3, destroyer: 2, battleship: 4, carrier: 1, submarine: 2.5, transport: 0.2,
  fighter: 3.5, bomber: 3,
};

const other = (x: Side): Side => (x === 'A' ? 'D' : 'A');
const sideOwner = (b: Battle, side: Side) => (side === 'A' ? b.attacker : b.defender);
const ready: Action = { t: 'setReady', ready: true };

export function botAction(s: GameState, id: string): Action | null {
  const p = s.players.find((x) => x.id === id);
  if (!p?.isBot || s.phase === 'lobby' || s.phase === 'gameover') return null;

  if (s.negotiation?.endsAt && p.alive && !s.negotiation.endVotes.includes(id)) return { t: 'endNegotiation' };
  const offer = s.trades.find((t) => t.to === id);
  if (offer) return { t: 'respondTrade', tradeId: offer.id, accept: false };

  // battles can involve a bot even after its nation has fallen, or as controller of an independent
  if (s.phase === 'mil_combat') return battleAction(s, id);
  if (s.icbm) {
    const st = s.icbm;
    if (st.order[st.cursor] !== id) return null;
    return st.step === 'respond' ? { t: 'icbmRespond', nukeIds: [] } : { t: 'icbmMove', moves: {} };
  }
  if (!p.alive) return null;

  switch (s.phase) {
    case 'setup_resources': return s.hostId === id ? ready : null;
    case 'setup_capitals': return p.capitalTile === null ? { t: 'placeCapital', tile: pickCapital(s, id) } : null;
    case 'setup_cities': {
      const cur = s.cityPlacementOrder[s.cityPlacementCursor % s.cityPlacementOrder.length];
      return cur === id && s.stacksToPlace[id]?.length ? { t: 'placeCityStack', tile: pickCityTile(s, p) } : null;
    }
    case 'setup_units':
      return Object.values(s.unitPool[id] ?? {}).some((n) => n) ? { t: 'autoPlaceUnits' } : null;
    case 'econ_reconstitute': return p.ready ? null : reconstituteAction(s, p);
    case 'econ_upkeep': return upkeepAction(s, p);
    case 'econ_purchase': return p.ready ? null : purchaseAction(s, p);
    case 'mil_move': return s.moveCursor === id ? moveAction(s, p) : null;
    case 'mil_noncombat': return p.ready ? null : nonCombatAction(s, p);
    default: return null;
  }
}

/** Safe action that always makes progress, used when the planned action was rejected. */
export function botFallback(s: GameState, id: string): Action | null {
  const p = s.players.find((x) => x.id === id);
  if (!p?.isBot) return null;
  if (s.phase === 'mil_combat') {
    for (const b of s.battles) {
      if (b.stage === 'fight' && actorFor(s, b, sideOwner(b, b.turn)) === id) {
        return b.generalFollowUp?.side === b.turn ? { t: 'battleSkipFollowUp', battleId: b.id } : { t: 'battlePass', battleId: b.id };
      }
    }
    return null;
  }
  if (!p.alive) return null;
  if (s.phase === 'mil_move' && s.moveCursor === id) return { t: 'endMoveTurn' };
  if (['econ_reconstitute', 'econ_purchase', 'mil_noncombat'].includes(s.phase) && !p.ready) return ready;
  if (s.phase === 'econ_upkeep' && !p.upkeepPaid) {
    const u = cheapestUnits(s, p)[0];
    return u ? { t: 'disband', unitIds: [u.id] } : null;
  }
  return null;
}

// ---------------------------------------------------------------- setup

const coastal = (t: number) => TILES[t].neighbors.some((n) => isSea(n));
const sourceCount = (s: GameState, t: number) => s.tiles[t].sources.grain + s.tiles[t].sources.iron + s.tiles[t].sources.oil;
const freeFor = (s: GameState, t: number, size: number) => isLand(t) && totalCities(s, t) === 0 && TILES[t].cap >= size;
const kitHasSea = (s: GameState) => Object.entries(s.settings.kit.units).some(([u, n]) => n && UNITS[u as UnitType].domain === 'sea');

function pickCapital(s: GameState, id: string): number {
  const size = s.stacksToPlace[id][0];
  const others = s.players.filter((p) => p.id !== id && p.capitalTile !== null).map((p) => p.capitalTile!);
  let cands = TILES.filter((t) => freeFor(s, t.id, size)).map((t) => t.id);
  if (kitHasSea(s) && cands.some(coastal)) cands = cands.filter(coastal);
  let best = cands[0], bestScore = -Infinity;
  for (const t of cands) {
    let score = TILES[t].cap + sourceCount(s, t) * 6;
    for (const [n, d] of tilesWithin(t, 2)) if (n !== t && isLand(n)) score += sourceCount(s, n) * (d === 1 ? 3 : 1.5) + TILES[n].cap * 0.15;
    const nearest = Math.min(8, ...others.map((o) => hexDistance(t, o, 8)));
    score += nearest * 1.5;
    if (score > bestScore) { bestScore = score; best = t; }
  }
  return best;
}

function pickCityTile(s: GameState, p: Player): number {
  const size = s.stacksToPlace[p.id][0];
  const home = tilesWithin(p.capitalTile!, 14);
  const mine = s.tiles.map((_, i) => i).filter((i) => ownCities(s, i, p.id) > 0);
  const cands = TILES.filter((t) => freeFor(s, t.id, size)).map((t) => t.id);
  const needCoast = kitHasSea(s) && !mine.some(coastal);
  let best = cands[0], bestScore = -Infinity;
  for (const t of cands) {
    const nearMine = Math.min(...mine.map((m) => hexDistance(t, m, 6)));
    let score = sourceCount(s, t) * 12 + TILES[t].cap * 0.5 - (home.get(t) ?? 15) * 1.2 - Math.min(nearMine, 6) * 1.5;
    if (needCoast && coastal(t)) score += 8;
    if (score > bestScore) { bestScore = score; best = t; }
  }
  return best;
}

// ---------------------------------------------------------------- economy

function cheapestUnits(s: GameState, p: Player): Unit[] {
  return Object.values(s.units).filter((u) => u.owner === p.id && u.id !== p.capitalGeneral && !u.battle)
    .sort((a, b) => VALUE[a.type] / UNITS[a.type].upkeep - VALUE[b.type] / UNITS[b.type].upkeep);
}

/** Development resets every turn while strategic resources pile up, so a rich but resource-starved
 *  nation turns 2 cities into a new source (at most once per turn). */
function reconstituteAction(s: GameState, p: Player): Action {
  if (s.log.some((l) => l.startsWith(`[T${s.turn}] ${p.name} reconstituted`))) return ready;
  if (income(s, p.id) < 40) return ready;
  const keys = (['grain', 'iron', 'oil'] as const).filter((k) => p.res[k] < 15).sort((a, b) => p.res[a] - p.res[b]);
  for (const k of keys) {
    for (let t = 0; t < s.tiles.length; t++) {
      const ts = s.tiles[t];
      if (!isLand(t) || contested(s, t) || ownCities(s, t, p.id) < 3 || !withinCapitalReach(s, p, t)) continue;
      const ok = k === 'grain'
        ? ts.sources.grain === 0 && TILES[t].neighbors.some((n) => s.tiles[n].sources.grain > 0)
        : ts.sources[k] > 0 && ts.sources[k] < 4;
      if (ok) return { t: 'reconstitute', tile: t, source: k };
    }
  }
  return ready;
}

function upkeepAction(s: GameState, p: Player): Action | null {
  if (p.upkeepPaid) return p.ready ? null : ready;
  const u = cheapestUnits(s, p)[0];
  return u ? { t: 'disband', unitIds: [u.id] } : null;
}

function canBuildVia(s: GameState, p: Player, via: number) {
  return ownCities(s, via, p.id) > 0 && !contested(s, via) && unfriendlyOwners(s, via, p.id, true).length === 0
    && withinCapitalReach(s, p, via) && s.tiles[via].placedThisTurn < ownCities(s, via, p.id);
}

function income(s: GameState, pid: string) {
  let n = 0;
  for (let t = 0; t < s.tiles.length; t++) if (!contested(s, t)) n += (s.tiles[t].cities[pid] ?? 0) * 2;
  return n;
}

/** Land distance from every tile to the nearest tile held by an opponent (players and hostile independents). */
function enemyDistance(s: GameState, pid: string): Map<number, number> {
  const isEnemy = (o: string) => {
    if (o === pid) return false;
    const op = s.players.find((x) => x.id === o);
    if (!op) return false;
    if (op.isIndependent) return op.alive && op.allegiance?.[pid] === 'hostile';
    return op.alive;
  };
  const dist = new Map<number, number>();
  let frontier: number[] = [];
  for (let t = 0; t < s.tiles.length; t++) {
    if (!isLand(t)) continue;
    const held = Object.entries(s.tiles[t].cities).some(([o, n]) => n > 0 && isEnemy(o)) || unitsAt(s, t).some((u) => isEnemy(u.owner));
    if (held) { dist.set(t, 0); frontier.push(t); }
  }
  for (let d = 1; frontier.length; d++) {
    const next: number[] = [];
    for (const t of frontier) for (const n of TILES[t].neighbors) {
      if (!isLand(n) || dist.has(n)) continue;
      dist.set(n, d);
      next.push(n);
    }
    frontier = next;
  }
  return dist;
}

const LAND_MIX: [UnitType, number][] = [['infantry', 0.4], ['tank', 0.25], ['artillery', 0.13], ['mech', 0.08], ['bomber', 0.14]];

function purchaseAction(s: GameState, p: Player): Action {
  if (p.capitalGeneral) {
    const g = s.units[p.capitalGeneral];
    if (g && ownCities(s, g.tile, p.id) > 0) return { t: 'fixCapital' };
  }
  const vias = s.tiles.map((_, i) => i).filter((i) => canBuildVia(s, p, i));
  if (!vias.length) return ready;
  const dist = enemyDistance(s, p.id);
  const land = Object.values(s.units).filter((u) => u.owner === p.id && domainOf(u.type) !== 'sea');
  const front = Math.min(...vias.map((v) => dist.get(v) ?? 99));
  const threatened = front <= 2;
  const wantUnits = land.length < Math.max(4, cityTotal(s, p.id) * (threatened ? 0.8 : 0.4));

  const buyUnit = (): Action | null => {
    const cap = income(s, p.id) * 0.8;
    const counts = new Map<UnitType, number>();
    for (const u of land) counts.set(u.type, (counts.get(u.type) ?? 0) + 1);
    const order = [...LAND_MIX].sort((a, b) => (counts.get(a[0]) ?? 0) / a[1] - (counts.get(b[0]) ?? 0) / b[1]);
    const via = [...vias].sort((a, b) => (dist.get(a) ?? 99) - (dist.get(b) ?? 99))[0];
    for (const [type] of order) {
      if (upkeepOf(s, p.id) + UNITS[type].upkeep > cap) return null;
      if (canPay(p, UNITS[type].cost)) return { t: 'buy', item: type, tile: via };
    }
    return null;
  };

  const buyCity = (): Action | null => {
    let best: { a: Action; score: number } | null = null;
    const consider = (tile: number, via: number, score: number) => {
      const cost = cityCost(totalCities(s, tile));
      if (!canPay(p, cost)) return;
      if (!best || score > best.score) best = { a: { t: 'buy', item: 'city', tile, via }, score };
    };
    for (const via of vias) {
      const total = totalCities(s, via);
      if (total < TILES[via].cap && (total < 4 || sourceCount(s, via) > 0)) consider(via, via, sourceCount(s, via) * 6 + 2 - total * 0.6);
      for (const n of TILES[via].neighbors) {
        if (!isLand(n) || totalCities(s, n) > 0 || unfriendlyOwners(s, n, p.id).length) continue;
        consider(n, via, sourceCount(s, n) * 10 + TILES[n].cap * 0.6 + 1);
      }
    }
    return best ? (best as { a: Action }).a : null;
  };

  for (const f of wantUnits ? [buyUnit, buyCity] : [buyCity, buyUnit]) {
    const a = f();
    if (a) return a;
  }
  return ready;
}

// ---------------------------------------------------------------- movement

function movableUnits(s: GameState, p: Player, nonCombat = false): Unit[] {
  const keepHome = new Set<string>();
  // leave the cheapest unit(s) behind on every own city tile (two on the capital)
  const byTile = new Map<number, Unit[]>();
  for (const u of Object.values(s.units)) {
    if (u.owner !== p.id || domainOf(u.type) !== 'land' || u.carriedBy) continue;
    if (!byTile.has(u.tile)) byTile.set(u.tile, []);
    byTile.get(u.tile)!.push(u);
  }
  for (const [tile, list] of byTile) {
    if (!ownCities(s, tile, p.id)) continue;
    const keep = tile === p.capitalTile ? 2 : 1;
    [...list].sort((a, b) => VALUE[a.type] - VALUE[b.type]).slice(0, keep).forEach((u) => keepHome.add(u.id));
  }
  return Object.values(s.units).filter((u) => u.owner === p.id && domainOf(u.type) === 'land' && !u.carriedBy && !u.battle && !u.raid
    && isLand(u.tile) && movesLeft(u) > 0 && withinCapitalReach(s, p, u.tile) && !keepHome.has(u.id) && u.id !== p.capitalGeneral
    && !(nonCombat && u.fought));
}

function reach(s: GameState, u: Unit, dest: number, budget = movesLeft(u)) {
  const path = findPath(s, u, dest);
  return !!path && !path.unloadAll && path.cost <= budget;
}

function defenseOf(s: GameState, tile: number, pid: string) {
  let v = 0;
  for (const o of unfriendlyOwners(s, tile, pid, true)) for (const u of unitsAt(s, tile, o)) if (!u.raid && domainOf(u.type) !== 'sea') v += VALUE[u.type];
  return v;
}

function moveAction(s: GameState, p: Player): Action {
  // sack an enemy capital we fully hold
  for (const u of Object.values(s.units)) {
    if (u.owner !== p.id || u.type !== 'infantry' || u.battle || u.carriedBy) continue;
    const victim = s.players.find((x) => x.capitalTile === u.tile && x.id !== p.id && !x.isIndependent && x.alive);
    if (victim && soleCityOwner(s, u.tile) === p.id && unfriendlyOwners(s, u.tile, p.id, true).length === 0) return { t: 'sack', unitId: u.id };
  }
  const extraCost = s.movesThisTurn > 0 ? 1 : 0;
  if (extraCost && (s.movesThisTurn >= 3 || p.res.oil < 6)) return { t: 'endMoveTurn' };

  const movers = movableUnits(s, p);
  const air = Object.values(s.units).filter((u) => u.owner === p.id && domainOf(u.type) === 'air' && !u.battle && !u.raid && movesLeft(u) > 0
    && withinCapitalReach(s, p, u.tile) && !(u.carriedBy && s.units[u.carriedBy]?.type !== 'carrier'));

  const attack = bestAttack(s, p, movers, air);
  if (attack) return attack;
  if (!extraCost || p.res.oil >= 15) {
    const adv = advanceMove(s, p, movers);
    if (adv) return adv;
  }
  return { t: 'endMoveTurn' };
}

function bestAttack(s: GameState, p: Player, movers: Unit[], air: Unit[]): Action | null {
  const targets = new Set<number>();
  for (const u of movers) for (const [t] of tilesWithin(u.tile, Math.min(3, movesLeft(u)))) {
    if (isLand(t) && unfriendlyOwners(s, t, p.id).length) targets.add(t);
  }
  let best: { ids: string[]; dest: number; score: number } | null = null;
  for (const t of targets) {
    const foes = unfriendlyOwners(s, t, p.id);
    const indepOnly = foes.every((o) => s.players.find((x) => x.id === o)?.isIndependent);
    const passiveIndep = indepOnly && foes.some((o) => s.players.find((x) => x.id === o)?.allegiance?.[p.id] !== 'hostile');
    const enemyCities = foes.reduce((a, o) => a + (s.tiles[t].cities[o] ?? 0), 0);
    const capital = s.players.some((x) => x.capitalTile === t && foes.includes(x.id) && !x.isIndependent);
    const def = defenseOf(s, t, p.id);
    const able = movers.filter((u) => reach(s, u, t));
    if (!able.length) continue;
    let ids: string[];
    if (def === 0) {
      if (!enemyCities) continue;
      const inf = able.filter((u) => u.type === 'infantry');
      if (!inf.length) continue;
      ids = inf.slice(0, Math.ceil(enemyCities / 2) + 1).map((u) => u.id);
    } else {
      const flyers = air.filter((u) => reach(s, u, t, Math.floor(movesLeft(u) / 2)));
      const force = [...able, ...flyers];
      const atk = force.reduce((a, u) => a + VALUE[u.type], 0);
      if (atk < def * (passiveIndep ? 2.2 : 1.4) + 1) continue;
      if (!able.some((u) => u.type === 'infantry') && enemyCities > 0 && atk < def * 2) continue;
      ids = force.map((u) => u.id);
    }
    const score = enemyCities * 2 + sourceCount(s, t) * 6 + (capital ? 12 : 0) - def * 0.5 - (passiveIndep ? 4 : 0);
    if (score > 0 && (!best || score > best.score)) best = { ids, dest: t, score };
  }
  return best ? { t: 'move', unitIds: best.ids, dest: best.dest } : null;
}

/** March idle units toward the nearest opponent over friendly or empty land. */
function advanceMove(s: GameState, p: Player, movers: Unit[]): Action | null {
  const dist = enemyDistance(s, p.id);
  if (!dist.size) return null;
  let best: { ids: string[]; dest: number; score: number } | null = null;
  const dests = new Set<number>();
  for (const u of movers) for (const [t] of tilesWithin(u.tile, movesLeft(u))) {
    if (isLand(t) && (dist.get(t) ?? 0) >= 1 && isFriendlyTile(s, t, p.id)) dests.add(t);
  }
  for (const t of dests) {
    const d = dist.get(t)!;
    // don't park a small group right next to a much stronger enemy stack
    const ids = movers.filter((u) => (dist.get(u.tile) ?? 99) > d && reach(s, u, t)).map((u) => u.id);
    if (!ids.length) continue;
    const strength = ids.reduce((a, id) => a + VALUE[s.units[id].type], 0) + unitsAt(s, t, p.id).reduce((a, u) => a + VALUE[u.type], 0);
    if (d === 1 && TILES[t].neighbors.some((n) => defenseOf(s, n, p.id) > strength * 1.5)) continue;
    const score = -d * 3 + ids.length;
    if (!best || score > best.score) best = { ids, dest: t, score };
  }
  return best ? { t: 'move', unitIds: best.ids, dest: best.dest } : null;
}

function nonCombatAction(s: GameState, p: Player): Action {
  const fought = new Set(s.battles.filter((b) => b.domain !== 'air').map((b) => b.tile));
  for (const u of Object.values(s.units)) {
    if (u.owner !== p.id || domainOf(u.type) !== 'air') continue;
    if (u.carriedBy && s.units[u.carriedBy]?.type === 'carrier') continue;
    const okHere = isLand(u.tile) && isFriendlyTile(s, u.tile, p.id) && !(u.fought && fought.has(u.tile));
    if (okHere || !withinCapitalReach(s, p, u.tile)) continue;
    const dests = [...tilesWithin(u.tile, movesLeft(u)).entries()]
      .filter(([t]) => isLand(t) && isFriendlyTile(s, t, p.id) && !(u.fought && fought.has(t)))
      .sort((a, b) => (ownCities(s, b[0], p.id) > 0 ? 1 : 0) - (ownCities(s, a[0], p.id) > 0 ? 1 : 0) || a[1] - b[1]);
    const dest = dests.find(([t]) => reach(s, u, t));
    if (dest) return { t: 'move', unitIds: [u.id], dest: dest[0] };
  }
  return ready;
}

// ---------------------------------------------------------------- battles

function battleAction(s: GameState, id: string): Action | null {
  for (const b of s.battles) {
    if (b.stage === 'done') continue;
    if (b.stage === 'peace') {
      if ((b.attacker !== id && b.defender !== id) || b.peaceVotes.includes(id)) continue;
      if (b.attacker === id) return { t: 'battlePeace', battleId: b.id, agree: false };
      const mine = unitsAt(s, b.tile, id).reduce((a, u) => a + VALUE[u.type], 0);
      const theirs = unitsAt(s, b.tile, b.attacker).reduce((a, u) => a + VALUE[u.type], 0);
      return { t: 'battlePeace', battleId: b.id, agree: mine < theirs * 0.8 };
    }
    if (b.stage === 'setup') {
      const owner = [b.attacker, b.defender].find((o) => actorFor(s, b, o) === id && !b.setupDone.includes(o));
      if (!owner) continue;
      const side: Side = owner === b.attacker ? 'A' : 'D';
      const units = (b.force[owner] ?? []).map((uid) => s.units[uid]).filter(Boolean)
        .sort((a, c) => VALUE[c.type] - VALUE[a.type]).map((u) => ({ id: u.id, type: u.type }));
      return { t: 'battleSetup', battleId: b.id, placement: autoPlacement(units, side) };
    }
    if (b.stage === 'fight' && actorFor(s, b, sideOwner(b, b.turn)) === id) return tacticalAction(s, b);
  }
  return null;
}

const material = (b: Battle, side: Side) => b.pieces.filter((x) => x.side === side).reduce((a, x) => a + VALUE[x.type], 0);

function killValue(b: Battle, kills: string[]) {
  let v = 0;
  for (const k of kills) { const pc = b.pieces.find((x) => x.id === k); if (pc) v += VALUE[pc.type]; }
  return v;
}

function bestCapture(b: Battle, side: Side) {
  let m = 0;
  for (const mv of allLegalMoves({ ...b, generalFollowUp: undefined }, side)) m = Math.max(m, killValue(b, mv.kills));
  return m;
}

function nearestEnemy(b: Battle, side: Side, r: number, c: number) {
  let d = 99;
  for (const x of b.pieces) if (x.side !== side) d = Math.min(d, Math.max(Math.abs(x.r - r), Math.abs(x.c - c)));
  return d;
}

function tacticalAction(s: GameState, b: Battle): Action {
  const side = b.turn;
  const opp = other(side);
  const follow = b.generalFollowUp?.side === side;
  const attacker = side === 'A';
  const pass: Action = follow ? { t: 'battleSkipFollowUp', battleId: b.id } : { t: 'battlePass', battleId: b.id };

  // hopeless fight: pull out if we can
  const mineV = material(b, side), theirV = material(b, opp);
  const canRetreat = !b.retreating && !follow && (side === 'D' || (!b.noAttackerRetreat && b.domain !== 'air'))
    && retreatTile(s, b, sideOwner(b, side)) !== null;
  if (canRetreat && mineV < theirV * 0.35 && mineV < 8) return { t: 'battleRetreat', battleId: b.id };
  // stalled attack: stop shuffling pieces forever
  if (attacker && b.log.length > 160) return canRetreat ? { t: 'battleRetreat', battleId: b.id } : pass;

  const moves = allLegalMoves(b, side);
  if (!moves.length) return pass;
  const stayScore = -0.85 * bestCapture(b, opp);
  let best: TMove | null = null, bestScore = -Infinity;
  for (const mv of moves) {
    const c: Battle = { ...b, pieces: b.pieces.map((x) => ({ ...x })), turn: side };
    applyTMove(c, mv);
    let score: number;
    if (!c.pieces.some((x) => x.side === opp)) score = 1000;
    else {
      score = killValue(b, mv.kills) - 0.85 * bestCapture({ ...c, turn: opp }, opp);
      const before = b.pieces.find((x) => x.id === mv.pieceId)!;
      const after = c.pieces.find((x) => x.id === mv.pieceId);
      if (after) score += (nearestEnemy(b, side, before.r, before.c) - nearestEnemy(c, side, after.r, after.c)) * (attacker ? 0.06 : 0.01);
    }
    if (score > bestScore) { bestScore = score; best = mv; }
  }
  // defenders win if the attacker cannot make progress, so they only move when it helps
  if (!best || (!attacker && bestScore <= stayScore + 0.05) || (follow && bestScore <= stayScore)) return pass;
  return { t: 'battleMove', battleId: b.id, move: best };
}
