// Military phase: movement, transports, aircraft, raids, sacking, non-combat. Manual 6.4.0 §II B, §IV A.
import { CARRIER_CAPACITY, TRANSPORT_CAPACITY, UNITS, WAR_COST, WAR_SHORT_DEV, MOVE_CAP } from '../data';
import { TILES, isLand, isSea, mountainBetween } from '../map';
import type { GameState, Unit } from '../types';
import {
  activeHumans, cargoOf, check, domainOf, fail, getPlayer, isFriendlyTile, killCapital, log, movesLeft, reachLeft,
  money, nextSeat, ownCities, priceOf, raidTargetsAt, removeUnit, soleCityOwner, systemChat, totalMove, unfriendlyOwners, unitsAt, welcomes, withinCapitalReach,
} from './helpers';
import { beginCombatPhase, createOrJoinBattle } from './battle';
import { fx } from './finance';
import { onPath } from '../paths';
import { checkNeutral } from './paths';
import { checkNotBound } from './treaties';
import { independentsAct } from './independents';
import { syncNukeOwnership } from './nukes';
import { syncMissiles } from './missiles';
import { prepareAirDefense, resolveFlight } from './airdefense';
import { leaveCost, placeOnArrival } from './deploy';
import type { Altitude, RaidTarget } from '../types';
import { setSubphase, startEconomicPhase } from './economy';
import { has } from '../tech';

export function startMilitaryPhase(s: GameState) {
  s.phase = 'mil_move';
  s.battles = [];
  s.raids = [];
  // first mover: last city placer on turn 1, then rotates one seat anticlockwise each military phase
  if (s.turn > 1 && s.firstMover) s.firstMover = nextSeat(s, s.firstMover, -1);
  if (!s.firstMover || !getPlayer(s, s.firstMover).alive) s.firstMover = activeHumans(s)[0]?.id ?? null;
  s.moveCursor = s.firstMover;
  s.movesThisTurn = 0;
  s.passesInRow = 0;
  for (const p of s.players) { p.ready = false; p.doneMoving = false; }
  prepareAirDefense(s);
  log(s, `Military phase: ${getPlayer(s, s.moveCursor!).name} moves first.`);
  autoPassIdle(s);
}

function hasMovableUnits(s: GameState, pid: string) {
  const p = getPlayer(s, pid);
  if (Object.values(s.nukes).some((n) => n.owner === pid)) return true;
  return Object.values(s.units).some((u) => u.owner === pid && !u.battle && !u.raid && movesLeft(u) > 0
    && !(u.carriedBy && s.units[u.carriedBy]?.type !== 'transport' && s.units[u.carriedBy]?.type !== 'carrier')
    && withinCapitalReach(s, p, u.tile)) || p.res.oil > 0 && Object.values(s.units).some((u) => u.owner === pid && !u.battle && !u.raid);
}

function autoPassIdle(s: GameState) {
  for (let guard = 0; guard < 20 && s.phase === 'mil_move'; guard++) {
    const pid = s.moveCursor!;
    const done = getPlayer(s, pid).doneMoving;
    if (!done && hasMovableUnits(s, pid)) return;
    endMoveTurn(s, pid, true, done);
  }
}

export function endMoveTurn(s: GameState, pid: string, auto = false, done = false) {
  check(s.phase === 'mil_move', 'Not the movement sub-phase');
  check(s.moveCursor === pid, 'Not your turn');
  check(!s.icbm, 'Resolve the ICBM launch first');
  if (s.movesThisTurn === 0) s.passesInRow++;
  else s.passesInRow = 0;
  if (auto) log(s, `${getPlayer(s, pid).name} passes${done ? '' : ' (nothing to move)'}.`);
  s.movesThisTurn = 0;
  const p = getPlayer(s, pid);
  if (p.capitalMovedThisTurn) p.capitalMovedThisTurn = false;
  if (s.passesInRow >= activeHumans(s).length) { endMovement(s); return; }
  s.moveCursor = nextSeat(s, pid, 1);
  if (!auto) autoPassIdle(s);
}

/** "Done for this phase": pass now and on every later round of this movement sub-phase. */
export function setDoneMoving(s: GameState, pid: string, done: boolean) {
  check(s.phase === 'mil_move', 'Not the movement sub-phase');
  const p = getPlayer(s, pid);
  p.doneMoving = done;
  if (done && s.moveCursor === pid && !s.icbm) endMoveTurn(s, pid);
}

function endMovement(s: GameState) {
  s.moveCursor = null;
  independentsAct(s);
  beginCombatPhase(s);
}

/** Called by battle.ts once every battle and raid is resolved. */
export function afterCombat(s: GameState) {
  syncNukeOwnership(s);
  syncMissiles(s);
  for (const u of Object.values(s.units)) { u.raid = false; u.battle = undefined; }
  s.phase = 'mil_noncombat';
  for (const p of s.players) p.ready = p.isIndependent || !p.alive;
  log(s, 'Non-combat movement: move units that did not fight and land your aircraft, then press Ready.');
}

/** End of turn: aircraft landing, independents regenerate, next economic phase. */
export function endNonCombat(s: GameState) {
  chargeWarCosts(s);
  const foughtTiles = new Set(s.battles.filter((b) => b.domain !== 'air').map((b) => b.tile));
  for (const u of Object.values(s.units)) {
    if (domainOf(u.type) !== 'air' || !s.units[u.id]) continue;
    const carrier = u.carriedBy ? s.units[u.carriedBy] : undefined;
    if (carrier && carrier.type === 'carrier') continue;
    // aircraft that fought may not land in the tile that was just fought over
    const okLand = isLand(u.tile) && isFriendlyTile(s, u.tile, u.owner) && !(u.fought && foughtTiles.has(u.tile));
    if (!okLand) {
      log(s, `${getPlayer(s, u.owner).name}'s ${UNITS[u.type].name} could not land in ${TILES[u.tile].name} and was lost.`);
      removeUnit(s, u.id);
    }
  }
  syncNukeOwnership(s);
  for (const p of s.players) if (p.isIndependent) regenerateIndependent(s, p.id);
  startEconomicPhase(s);
}

/** Units that fought this turn used up ammunition, fuel and rations. */
export function chargeWarCosts(s: GameState) {
  for (const p of s.players) {
    if (p.isIndependent || !p.alive) continue;
    const used = { grain: 0, iron: 0, oil: 0 };
    let units = 0;
    for (const u of Object.values(s.units)) {
      if (u.owner !== p.id || !u.fought) continue;
      units++;
      const c = WAR_COST[u.type], half = has(p, 'composite_armor') && ['tank', 'mech', 'artillery'].includes(u.type) ? 0.5 : 1;
      used.grain += (c.grain ?? 0) * half; used.iron += (c.iron ?? 0) * half; used.oil += (c.oil ?? 0) * half;
    }
    if (!units) { p.lastWarCost = undefined; continue; }
    for (const k of ['grain', 'iron', 'oil'] as const) used[k] = Math.ceil(used[k]);
    let short = 0;
    for (const k of ['grain', 'iron', 'oil'] as const) {
      const take = Math.min(p.res[k], used[k]);
      p.res[k] -= take;
      short += used[k] - take;
    }
    const dev = money(short * WAR_SHORT_DEV * priceOf(p));
    const now = Math.min(p.res.dev, dev);
    p.res.dev = money(p.res.dev - now);
    if (dev > now) p.warDebt = money((p.warDebt ?? 0) + dev - now);
    p.lastWarCost = { units, grain: used.grain, iron: used.iron, oil: used.oil, dev };
    const parts = (['grain', 'iron', 'oil'] as const).filter((k) => used[k]).map((k) => `${used[k]} ${k}`);
    systemChat(s, `Combat supplies for ${units} unit${units > 1 ? 's' : ''} that fought: ${parts.join(', ')}${dev ? `; ${dev} money to cover what was missing${dev > now ? ` (${money(dev - now)} taken from next turn's income)` : ''}` : ''}.`, [p.id]);
  }
}

function regenerateIndependent(s: GameState, id: string) {
  const p = getPlayer(s, id);
  if (p.alive && p.indepHome !== undefined && !p.indepLostOutside && !p.indepFoughtHome) {
    const home = unitsAt(s, p.indepHome, id);
    const pkg: Record<string, number> = { infantry: 4, tank: 2, artillery: 2, mech: 2, general: 1 };
    for (const [type, n] of Object.entries(pkg)) {
      let have = home.filter((u) => u.type === type).length;
      while (have++ < n) {
        const u: Unit = { id: `u${s.nextId++}`, type: type as Unit['type'], owner: id, tile: p.indepHome, moveUsed: 0, moveBonus: 0 };
        s.units[u.id] = u;
      }
    }
  }
  p.indepLostOutside = false;
  p.indepFoughtHome = false;
}

// ---------- Pathfinding ----------
export interface PathResult { cost: number; unloadAll: boolean; from: number }

function blockedFor(s: GameState, tile: number, pid: string) {
  return unfriendlyOwners(s, tile, pid, true).some((o) => unitsAt(s, tile, o).some((u) => !u.raid));
}

export function findPath(s: GameState, u: Unit, dest: number): PathResult | null {
  if (u.tile === dest) return null;
  return reachAll(s, u).get(dest) ?? null;
}

/** Who stands where, gathered in one pass over the units: tiles a player cannot pass through, and tiles with a
 *  transport that would take more of their land units. */
function occupancy(s: GameState, pid: string) {
  const byTile = new Map<number, Unit[]>();
  const cargo = new Map<string, number>();
  for (const u of Object.values(s.units)) {
    const l = byTile.get(u.tile); if (l) l.push(u); else byTile.set(u.tile, [u]);
    if (u.carriedBy) cargo.set(u.carriedBy, (cargo.get(u.carriedBy) ?? 0) + 1);
  }
  const blocked = new Set<number>(), ferry = new Set<number>();
  const welcome = new Map<string, boolean>();
  for (const [t, us] of byTile) {
    welcome.clear();
    const ok = (o: string) => { let w = welcome.get(o); if (w === undefined) { w = welcomes(s, o, pid, t); welcome.set(o, w); } return w; };
    // same rule as blockedFor: an unfriendly owner with a unit that is not a raider
    const hostile = new Set<string>();
    for (const x of us) if (x.owner !== pid && !ok(x.owner)) hostile.add(x.owner);
    if (us.some((x) => hostile.has(x.owner) && !x.raid)) blocked.add(t);
    if (us.some((x) => x.type === 'transport' && ok(x.owner) && (cargo.get(x.id) ?? 0) < TRANSPORT_CAPACITY)) ferry.add(t);
  }
  return { blocked, ferry };
}

/**
 * Where unit `u` can go from where it stands: the cheapest path to every reachable tile, in one search.
 * Land units walk (1 per step), ride own or welcoming transports at sea for free and land from them by using up the move;
 * ships keep to the sea; aircraft fly anywhere. A tile with unfriendly units can be the end of a path, never a step on it.
 */
export function reachAll(s: GameState, u: Unit): Map<number, PathResult> {
  const out = new Map<number, PathResult>();
  const dom = domainOf(u.type);
  const { blocked, ferry } = occupancy(s, u.owner);
  if (dom === 'air' || dom === 'sea') {
    const dist = new Map([[u.tile, 0]]);
    let frontier = [u.tile];
    while (frontier.length) {
      const next: number[] = [];
      for (const t of frontier) for (const n of TILES[t].neighbors) {
        if (dist.has(n) || (dom === 'sea' && !isSea(n))) continue;
        const d = dist.get(t)! + 1;
        dist.set(n, d);
        out.set(n, { cost: d, unloadAll: false, from: t });
        if (dom === 'air' || !blocked.has(n)) next.push(n);
      }
      frontier = next;
    }
    return out;
  }
  // land unit: 0-1 search by cost layers (steps between transports at sea cost nothing)
  const startAtSea = isSea(u.tile);
  const dist = new Map<number, number>([[u.tile, 0]]);
  const offer = (n: number, r: PathResult) => {
    const o = out.get(n);
    // cheapest wins; on a tie, walking in (which keeps the moves left) beats landing from a ship
    if (!o || r.cost < o.cost || (r.cost === o.cost && o.unloadAll && !r.unloadAll)) out.set(n, r);
  };
  let cur = [u.tile], next: number[] = [], d = 0;
  while (cur.length || next.length) {
    if (!cur.length) { cur = next; next = []; d++; continue; }
    const t = cur.pop()!;
    if (dist.get(t) !== d) continue;
    for (const n of TILES[t].neighbors) {
      if (isLand(n)) {
        if (isSea(t)) { offer(n, { cost: d, unloadAll: true, from: t }); continue; }   // disembark: ends the move
        offer(n, { cost: d + 1, unloadAll: false, from: t });
        if (blocked.has(n)) continue;
        if (d + 1 < (dist.get(n) ?? Infinity)) { dist.set(n, d + 1); next.push(n); }
      } else {
        if (!ferry.has(n) && !(startAtSea && n === u.tile)) continue;
        if (d < (dist.get(n) ?? Infinity)) {
          dist.set(n, d);
          offer(n, { cost: d, unloadAll: false, from: t });
          if (!blocked.has(n)) cur.push(n);
        }
      }
    }
  }
  out.delete(u.tile);
  return out;
}

// ---------- Move action ----------
export function moveUnits(s: GameState, pid: string, unitIds: string[], dest: number, raidTarget?: RaidTarget, altitude: Altitude = 'high') {
  const phase = s.phase;
  check(phase === 'mil_move' || phase === 'mil_noncombat', 'Units move during the military phase');
  check(!s.icbm, 'Resolve the ICBM launch first');
  if (phase === 'mil_move') check(s.moveCursor === pid, 'Wait for your turn to move');
  const p = getPlayer(s, pid);
  check(p.alive, 'Your nation has fallen');
  check(TILES[dest], 'Bad tile');
  check(unitIds.length > 0, 'Select units');
  const ids = [...new Set(unitIds)];
  const units = ids.map((id) => s.units[id]);
  // cargo moving with its carrier in the same selection is handled by the carrier
  const set = new Set(ids);
  const movers = units.filter((u) => u && !(u.carriedBy && set.has(u.carriedBy)));
  if (p.capitalMovedThisTurn) check(movers.every((u) => u.id === p.capitalGeneral), 'After moving your capital you may only move that general this turn');

  const nonCombat = phase === 'mil_noncombat';
  if (nonCombat) check(!blockedFor(s, dest, pid), 'Non-combat moves cannot enter tiles with unfriendly units');

  let oilNeeded = phase === 'mil_move' && s.movesThisTurn > 0 ? 1 : 0;
  const plans: { u: Unit; path: PathResult; boosts: number }[] = [];
  for (const u of movers) {
    check(u && u.owner === pid, 'Not your unit');
    check(!u.battle && !u.raid, `${UNITS[u.type].name} is locked in combat`);
    check(withinCapitalReach(s, p, u.tile), 'Your floating capital only commands units in or next to the general\'s tile');
    const dom = domainOf(u.type);
    if (nonCombat) check(!u.fought || dom === 'air', `${UNITS[u.type].name} fought this turn and cannot move`);
    const carrier = u.carriedBy ? s.units[u.carriedBy] : undefined;
    check(!carrier || carrier.type === 'transport' || carrier.type === 'carrier', 'Units riding aircraft move with the aircraft — unload them first');
    const path = findPath(s, u, dest);
    check(path, `${UNITS[u.type].name} cannot reach ${TILES[dest].name}`);
    const left = movesLeft(u);
    check(path.unloadAll || path.cost <= reachLeft(u), `${UNITS[u.type].name} can travel at most ${MOVE_CAP[u.type]} a turn — ${TILES[dest].name} is too far this turn`);
    let boosts = 0;
    if (!path.unloadAll && path.cost > left) {
      check(phase === 'mil_move', `${UNITS[u.type].name} is out of movement (oil boosts only during the movement sub-phase)`);
      boosts = Math.ceil((path.cost - left) / 2);
    }
    if (path.unloadAll && left <= 0 && path.cost === 0) {
      // disembarking needs at least one point left unless loaded this move
    }
    oilNeeded += boosts;
    plans.push({ u, path, boosts });
  }
  check(p.res.oil >= oilNeeded, `Needs ${oilNeeded} oil (extra destinations cost 1 oil, +2 movement per oil)`);

  // capacity on arrival
  if (isSea(dest)) {
    const landMovers = plans.filter((x) => domainOf(x.u.type) === 'land');
    const airMovers = plans.filter((x) => domainOf(x.u.type) === 'air');
    const arrivingTransports = plans.filter((x) => x.u.type === 'transport').map((x) => x.u);
    const transports = [...unitsAt(s, dest).filter((t) => t.type === 'transport' && welcomes(s, t.owner, pid, dest)), ...arrivingTransports];
    let room = transports.reduce((a, t) => a + TRANSPORT_CAPACITY - cargoOf(s, t.id).filter((c) => !set.has(c.id) || c.carriedBy === t.id).length, 0);
    check(landMovers.length <= room, 'Not enough transport capacity there');
    void room;
    if (nonCombat && airMovers.length) {
      const carriers = [...unitsAt(s, dest).filter((c) => c.type === 'carrier' && welcomes(s, c.owner, pid, dest)), ...plans.filter((x) => x.u.type === 'carrier').map((x) => x.u)];
      room = carriers.reduce((a, c) => a + CARRIER_CAPACITY - cargoOf(s, c.id).length, 0);
      // aircraft may still pass over sea; landing is checked at end of turn
    }
  }

  if (!nonCombat) { checkNotBound(s, pid, dest); checkNeutral(s, pid, dest); }
  // apply
  p.res.oil -= oilNeeded;
  const isRaid = !!raidTarget;
  if (isRaid) {
    check(phase === 'mil_move', 'Raids are flown during the movement sub-phase');
    check(movers.every((u) => u.type === 'bomber' || u.type === 'fighter') && movers.some((u) => u.type === 'bomber'), 'Strategic raids are flown by bombers (with optional fighter escort)');
    check(isLand(dest) && unfriendlyOwners(s, dest, pid).some((o) => (s.tiles[dest].cities[o] ?? 0) > 0), 'Raids target a land tile with unfriendly cities');
    check(raidTargetsAt(s, dest, pid).includes(raidTarget!), 'That facility is not there');
  }
  // aircraft on a combat move run the enemy's air defenses on the way (realism v2 §2)
  if (phase === 'mil_move') {
    const flights = new Map<number, Unit[]>();
    for (const { u } of plans) if (domainOf(u.type) === 'air') flights.set(u.tile, [...(flights.get(u.tile) ?? []), u]);
    for (const [from, planes] of flights) resolveFlight(s, pid, planes, from, dest, altitude === 'low' ? 'low' : 'high');
  }
  const survivors = plans.filter((x) => s.units[x.u.id]);
  for (const { u, path, boosts } of survivors) {
    u.moveBonus += boosts * 2;
    if (path.unloadAll) u.moveUsed = totalMove(u);
    else u.moveUsed += path.cost + leaveCost(u);
    if (u.carriedBy && s.units[u.carriedBy] && (domainOf(u.type) !== 'land' || isLand(dest) || s.units[u.carriedBy].tile !== dest)) u.carriedBy = undefined;
    u.tile = dest;
    if (domainOf(u.type) !== 'air') placeOnArrival(u, path.from, dest);
    u.enteredFrom = path.from;
    if (isRaid) u.raid = true;
    for (const c of cargoOf(s, u.id)) { c.tile = dest; c.enteredFrom = path.from; }
    for (const n of Object.values(s.nukes)) if (n.onSub === u.id) n.tile = dest;
  }
  // board transports / carriers at sea
  if (isSea(dest)) {
    for (const { u } of survivors) {
      const dom = domainOf(u.type);
      if (dom === 'land' && !u.carriedBy) {
        const t = unitsAt(s, dest).find((x) => x.type === 'transport' && welcomes(s, x.owner, pid, dest) && cargoOf(s, x.id).length < TRANSPORT_CAPACITY);
        if (!t) fail('No transport room');
        u.carriedBy = t.id;
      }
      if (dom === 'air' && !u.carriedBy) {
        const c = unitsAt(s, dest).find((x) => x.type === 'carrier' && welcomes(s, x.owner, pid, dest) && cargoOf(s, x.id).length < CARRIER_CAPACITY);
        if (c) u.carriedBy = c.id;
      }
    }
  }
  if (isRaid) {
    if (!s.raids.some((r) => r.tile === dest && r.owner === pid)) s.raids.push({ tile: dest, owner: pid, target: raidTarget! });
    log(s, `${p.name} launched a strategic raid on ${TILES[dest].name}.`);
  }
  if (phase === 'mil_move') {
    s.movesThisTurn++;
    s.passesInRow = 0;
    if (!isRaid && survivors.length) resolveArrival(s, pid, dest, survivors.map((x) => x.u));
  }
}

/** Sinks lone transports and starts/joins battles after a combat move. */
function resolveArrival(s: GameState, pid: string, dest: number, movers: Unit[]) {
  // warships may instantly sink an opponent who has only transports here
  if (isSea(dest) && movers.some((u) => domainOf(u.type) === 'sea' && u.type !== 'transport')) {
    for (const o of unfriendlyOwners(s, dest, pid, true)) {
      const theirs = unitsAt(s, dest, o).filter((u) => !u.raid);
      if (theirs.length && theirs.every((u) => u.type === 'transport' || u.carriedBy)) {
        for (const t of theirs.filter((u) => u.type === 'transport')) removeUnit(s, t.id);
        log(s, `${getPlayer(s, pid).name} sank ${getPlayer(s, o).name}'s unescorted transports in ${TILES[dest].name}.`);
      }
    }
  }
  const enemies = unfriendlyOwners(s, dest, pid, true).filter((o) => unitsAt(s, dest, o).some((u) => !u.raid));
  if (!enemies.length) return;
  const initiator = movers[0];
  const mountain = isLand(dest) && initiator.enteredFrom !== undefined && mountainBetween(initiator.enteredFrom, dest);
  const paratrooper = isLand(dest) && movers.some((u) => domainOf(u.type) === 'air' && cargoOf(s, u.id).length > 0);
  createOrJoinBattle(s, pid, dest, enemies, movers, { mountain, paratrooper });
}

// ---------- Loading aircraft ----------
export function loadCargo(s: GameState, pid: string, cargoIds: string[], carrierId: string) {
  check(s.phase === 'mil_move' || s.phase === 'mil_noncombat', 'Load during the military phase');
  if (s.phase === 'mil_move') check(s.moveCursor === pid, 'Wait for your turn');
  const carrier = s.units[carrierId];
  check(carrier && carrier.owner === pid, 'Not your unit');
  check(carrier.type === 'fighter' || carrier.type === 'bomber', 'Only fighters and bombers carry troops by air (transports load by moving into their sea tile)');
  check(isLand(carrier.tile), 'Aircraft load troops on land');
  const cap = carrier.type === 'fighter' ? 1 : 1;
  check(cargoOf(s, carrierId).length + cargoIds.length <= cap, `${UNITS[carrier.type].name} carries one unit`);
  for (const id of cargoIds) {
    const c = s.units[id];
    check(c && c.owner === pid && c.tile === carrier.tile && domainOf(c.type) === 'land' && !c.carriedBy && !c.battle, 'Cargo must be your free land unit in the same tile');
    if (carrier.type === 'fighter') check(c.type === 'infantry', 'Fighters carry infantry only');
    c.carriedBy = carrierId;
  }
}

export function unloadCargo(s: GameState, pid: string, cargoIds: string[]) {
  check(s.phase === 'mil_move' || s.phase === 'mil_noncombat' || s.phase === 'mil_combat', 'Unload during the military phase');
  for (const id of cargoIds) {
    const c = s.units[id];
    check(c && c.owner === pid && c.carriedBy, 'Not carried');
    const carrier = s.units[c.carriedBy!];
    check(carrier && domainOf(carrier.type) === 'air', 'Disembark from transports by moving onto land');
    check(isLand(c.tile) && !blockedFor(s, c.tile, pid), 'Drop troops on a land tile free of unfriendly units');
    c.carriedBy = undefined;
    c.moveUsed = totalMove(c);
  }
}

// ---------- Capitals ----------
export function capitalToGeneral(s: GameState, pid: string, generalId: string) {
  check(s.phase === 'mil_move' && s.moveCursor === pid, 'Move your capital at the start of your combat turn');
  check(s.movesThisTurn === 0, 'Only at the start of your turn');
  const p = getPlayer(s, pid);
  const g = s.units[generalId];
  check(g && g.owner === pid && g.type === 'general', 'Choose one of your generals');
  check(p.capitalTile !== null && g.tile === p.capitalTile, 'The general must be on your capital tile');
  p.capitalTile = null;
  p.capitalGeneral = generalId;
  p.capitalMovedThisTurn = true;
  log(s, `${p.name}'s government boards a general and the capital is now floating.`);
  systemChat(s, `${p.name}'s capital is now floating on a general.`);
}

export function sackCapital(s: GameState, pid: string, unitId: string) {
  check(s.phase === 'mil_move' && s.moveCursor === pid, 'Sack on your combat turn');
  const u = s.units[unitId];
  check(u && u.owner === pid && u.type === 'infantry' && !u.battle && !u.carriedBy, 'Choose one of your free infantry');
  const victim = s.players.find((p) => p.capitalTile === u.tile && p.id !== pid && !p.isIndependent);
  check(victim, 'No enemy capital here');
  check(soleCityOwner(s, u.tile) === pid, 'All cities on the capital tile must first be annexed by you');
  check(!blockedFor(s, u.tile, pid), 'Enemy units still defend the tile');
  u.moveUsed = totalMove(u);
  const attacker = getPlayer(s, pid);
  for (const k of ['grain', 'iron', 'oil', 'uranium'] as const) {
    const take = Math.floor(victim.res[k] / 2);
    victim.res[k] -= take;
    attacker.res[k] += take;
  }
  const all = onPath(attacker, 'power'), cash = all ? victim.res.dev : money(victim.res.dev / 2);
  victim.res.dev = money(victim.res.dev - cash);
  attacker.res.dev = money(attacker.res.dev + cash * fx(victim, attacker));
  s.movesThisTurn++;
  s.passesInRow = 0;
  log(s, `${attacker.name} sacked ${victim.name}'s capital and seized ${all ? 'its treasury and half its' : 'half its treasury and'} strategic resources!`);
  // evacuate to a general if one is within a general's move (3 tiles)
  const gens = Object.values(s.units).filter((g) => g.owner === victim.id && g.type === 'general');
  const reachable = gens.find((g) => g.tile === u.tile || bfsReach(g.tile, u.tile, UNITS.general.move));
  if (reachable) {
    victim.capitalTile = null;
    victim.capitalGeneral = reachable.id;
    systemChat(s, `${victim.name}'s capital was sacked; the government fled to a general.`);
  } else {
    killCapital(s, victim, `sacked by ${attacker.name}`, attacker.id);
  }
}

function bfsReach(a: number, b: number, range: number) {
  let frontier = [a];
  const seen = new Set([a]);
  for (let d = 0; d < range; d++) {
    const next: number[] = [];
    for (const t of frontier) for (const n of TILES[t].neighbors) {
      if (n === b) return true;
      if (!seen.has(n)) { seen.add(n); next.push(n); }
    }
    frontier = next;
  }
  return false;
}

export { setSubphase };
export function ownCityTiles(s: GameState, pid: string) {
  return s.tiles.map((_, i) => i).filter((i) => ownCities(s, i, pid) > 0);
}
