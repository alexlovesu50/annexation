import { planOrders } from '../wego/ai';
// Rule-based AI for computer-controlled nations. Pure: reads the state, returns the next action to take
// (or null when it has nothing to do right now). The server applies one action at a time.
// Personalities (personality.ts) decide who is an enemy, how hard to push, how to trade and talk.
import { maritimeAction } from './maritime';
import { answerReferendumAction, callReferendumAction } from './referendum';
import { courtResponse, fileCaseAction } from './court';
import { societyAction } from './society';
import { foodNeed } from '../engine/food';
import { INFRA_COSTS, UNITS, cityCost, maxWells, wellCost , WAR_COST, WAR_SHORT_DEV } from '../data';
import { TILES, hexDistance, isLand, tilesWithin } from '../map';
import { irradiated, outputShare } from '../engine/blast';
import type { Action, Battle, GameState, Player, Side, TMove, Unit, UnitType } from '../types';
import {
  canPay, cityCap, cityTotal, contested, domainOf, isFriendlyTile, movesLeft, ownCities, soleCityOwner,
  totalCities, unfriendlyOwners, unitsAt, upkeepOf, withinCapitalReach,
  rushOf,
} from '../engine/helpers';
import { actorFor, reinforceCandidates, retreatTile } from '../engine/battle';
import { allLegalMoves, applyTMove, autoPlacement } from '../engine/tactical';
import { coastal, defenseOf, landDistance, movableUnits, reach, sourceCount, targetTiles } from './common';
import { navalMove, navalPlan, navalPurchase } from './naval';
import { airDefensePurchase, policyAction } from './air';
import { autoDeployPlan } from '../engine/deploy';
import { redactFor } from '../engine';
import { spaceAction, spaceGoal, supportAction } from './space';
import { comebackAction } from './comeback';
import { missileBuyAction, missileFireAction } from './missiles';
import { chatAction } from './chat';
import { governmentFirst, governmentLast } from './government';
import { unitCost } from '../tech';
import { assemblyAction, diplomacyAction } from './diplomacy';
import { treatyAction } from './treaties';
import { exileAction, liberateAction } from './exile';
import { VALUE, isTarget, judgeTrade, observe, params, styleOf, tradeOffer, wantsPeace } from './personality';

export { VALUE };

const other = (x: Side): Side => (x === 'A' ? 'D' : 'A');
const sideOwner = (b: Battle, side: Side) => (side === 'A' ? b.attacker : b.defender);
const ready: Action = { t: 'setReady', ready: true };

/** A caretaker government keeps the country running: it governs, defends and trades, but starts no wars, fires no missiles,
 *  sells no land, and leaves treaties, courts, spies and the national path to those who come after it. */
function caretaker(s: GameState, id: string): GameState {
  return { ...s, players: s.players.map((x) => (x.id === id ? { ...x, botStyle: x.soc?.party === 'centre' ? 'merchant' as const : 'neutral' as const } : x)) };
}

export function botAction(full: GameState, id: string): Action | null {
  const a = choose(full, id);
  if (a?.t !== 'botMemory' || full.players.find((x) => x.id === id)?.isBot) return a;
  const { say: _say, sayTo: _to, ...quiet } = a;   // a caretaker never speaks in a person's name
  return quiet;
}
function choose(full: GameState, id: string): Action | null {
  // same rules as a person: the bot decides from what its nation can see (fog of war, battle views)
  const seen = full.players.some((x) => x.id === id) && full.phase !== 'lobby' ? redactFor(full, id) : full;
  const out = !!full.players.find((x) => x.id === id)?.ousted, s = out ? caretaker(seen, id) : seen;
  const p = s.players.find((x) => x.id === id);
  if (!(p?.isBot || p?.ousted) || s.phase === 'lobby' || s.phase === 'gameover') return null;
  // a person waiting on a peace offer comes first, whatever the phase (battles open during the move phase)
  const peace = answerPeace(s, id);
  if (peace) return peace;

  if (p.alive && !s.phase.startsWith('setup')) {
    const memo = observe(s, p);
    if (memo) return memo;
    const talk = p.isBot ? chatAction(s, p) : null;
    if (talk) return talk;
    const pol = policyAction(p);
    if (pol) return pol;
    const assembly = assemblyAction(s, p);
    if (assembly) return assembly;
    const treaty = out ? null : treatyAction(s, p);
    if (treaty) return treaty;
    const vote = answerReferendumAction(s, p);
    if (vote) return vote;
    const court = courtResponse(s, p);
    if (court) return court;
    const soc = societyAction(s, p);
    if (soc) return soc;
    const myMove = s.phase === 'mil_move' && s.moveCursor === id;
    if ((s.phase === 'econ_purchase' || s.phase === 'mil_noncombat' || myMove) && autoDeployPlan(s, id).length) return { t: 'deploy', auto: true };
  }
  if (s.negotiation?.endsAt && p.alive && !s.negotiation.endVotes.includes(id)) return { t: 'endNegotiation' };
  const offer = s.trades.find((t) => t.to === id);
  if (offer) return { t: 'respondTrade', tradeId: offer.id, accept: judgeTrade(s, p, offer) };

  // battles can involve a bot even after its nation has fallen, or as controller of an independent
  if (s.phase === 'mil_combat') return battleAction(s, id);
  if (s.icbm) {
    const st = s.icbm;
    if (st.order[st.cursor] !== id) return null;
    return st.step === 'respond' ? { t: 'icbmRespond', nukeIds: [] } : { t: 'icbmMove', moves: {} };
  }
  if (!p.alive) return exileAction(s, p);

  switch (s.phase) {
    case 'setup_resources': return s.hostId === id ? ready : null;
    case 'setup_capitals': return p.capitalTile === null ? { t: 'placeCapital', tile: pickCapital(s, id) } : null;
    case 'setup_cities': {
      const cur = s.cityPlacementOrder[s.cityPlacementCursor % s.cityPlacementOrder.length];
      return cur === id && s.stacksToPlace[id]?.length ? { t: 'placeCityStack', tile: pickCityTile(s, p) } : null;
    }
    case 'setup_units':
      return Object.values(s.unitPool[id] ?? {}).some((n) => n) ? { t: 'autoPlaceUnits' } : null;
    case 'econ_reconstitute': return p.ready ? null : ready;
    case 'econ_upkeep': return upkeepAction(s, p);
    case 'econ_purchase': return p.ready ? null : ((out ? null : liberateAction(s, p)) ?? tradeOffer(s, p) ?? missileBuyAction(s, p) ?? purchaseAction(s, larder(s, p)));
    case 'mil_move': return s.moveCursor === id ? ((out ? null : missileFireAction(s, p)) ?? moveAction(s, p)) : null;
    case 'mil_noncombat': return p.ready ? null : nonCombatAction(s, p);
    default: return null;
  }
}

/** Safe action that always makes progress, used when the planned action was rejected. */
export function botFallback(s: GameState, id: string): Action | null {
  const p = s.players.find((x) => x.id === id);
  if (!p?.isBot && !p?.ousted) return null;
  const offer = s.trades.find((t) => t.to === id);
  if (offer) return { t: 'respondTrade', tradeId: offer.id, accept: false };
  if (s.phase === 'mil_combat') {
    for (const b of s.battles) {
      if (b.stage === 'fight' && b.wego) {
        const owner = [b.attacker, b.defender].find((o) => actorFor(s, b, o) === id && !b.wegoReady?.includes(o));
        if (owner) return { t: 'wegoOrders', battleId: b.id, orders: {}, ready: true };
        continue;
      }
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

const freeLand = (s: GameState, t: number) => isLand(t) && totalCities(s, t) === 0;
const kitHasSea = (s: GameState) => Object.entries(s.settings.kit.units).some(([u, n]) => n && UNITS[u as UnitType].domain === 'sea');

function pickCapital(s: GameState, id: string): number {
  const others = s.players.filter((p) => p.id !== id && p.capitalTile !== null).map((p) => p.capitalTile!);
  let cands = TILES.filter((t) => freeLand(s, t.id)).map((t) => t.id);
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
  const home = tilesWithin(p.capitalTile!, 14);
  const mine = s.tiles.map((_, i) => i).filter((i) => ownCities(s, i, p.id) > 0);
  const cands = TILES.filter((t) => freeLand(s, t.id)).map((t) => t.id);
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

/** Invest in a well or mine on rich land when a strategic resource runs low (at most one per turn). */
function wellAction(s: GameState, p: Player): Action | null {
  if (s.log.some((l) => l.startsWith(`[T${s.turn}] ${p.name} built `))) return null;
  const keys = (['oil', 'iron', 'grain'] as const).filter((k) => p.res[k] < 25).sort((a, b) => p.res[a] - p.res[b]);
  for (const k of keys) {
    for (let t = 0; t < s.tiles.length; t++) {
      const ts = s.tiles[t], T = TILES[t];
      if (T.deposit !== k || ts.sources[k] >= maxWells(T.deposit, T.richness, k)) continue;
      if (!isLand(t) || contested(s, t) || ownCities(s, t, p.id) === 0 || irradiated(s, t) || !withinCapitalReach(s, p, t) || unfriendlyOwners(s, t, p.id, true).length) continue;
      if (ts.placedThisTurn >= ownCities(s, t, p.id)) continue;
      const c = wellCost(ts.sources[k] + 1);
      if (p.res.dev >= c.dev + 8 && p.res.iron >= c.iron) return { t: 'buildWell', tile: t, source: k };
    }
  }
  return null;
}

function upkeepAction(s: GameState, p: Player): Action | null {
  if (p.upkeepPaid) return p.ready ? null : ready;
  const u = cheapestUnits(s, p)[0];
  return u ? { t: 'disband', unitIds: [u.id] } : null;
}

function canBuildVia(s: GameState, p: Player, via: number) {
  return ownCities(s, via, p.id) > 0 && !irradiated(s, via) && !contested(s, via) && unfriendlyOwners(s, via, p.id, true).length === 0
    && withinCapitalReach(s, p, via) && s.tiles[via].placedThisTurn < ownCities(s, via, p.id);
}

function income(s: GameState, pid: string) {
  let n = 0;
  for (let t = 0; t < s.tiles.length; t++) if (!contested(s, t)) n += (s.tiles[t].cities[pid] ?? 0) * 2 * outputShare(s, t);
  return n;
}

/** Land distance to anything unfriendly nearby (used for threat, not for choosing wars). */
function threatDistance(s: GameState, p: Player) {
  const seeds: number[] = [];
  for (let t = 0; t < s.tiles.length; t++) {
    if (!isLand(t)) continue;
    if (unitsAt(s, t).some((u) => u.owner !== p.id && unfriendlyOwners(s, t, p.id, true).includes(u.owner))) seeds.push(t);
  }
  return landDistance(seeds);
}

const LAND_MIX: [UnitType, number][] = [['infantry', 0.4], ['tank', 0.25], ['artillery', 0.13], ['mech', 0.08], ['bomber', 0.14]];

/** The nation as its shopping sees it: the grain reserve for its people is not for spending. */
function larder(s: GameState, p: Player): Player {
  const keep = foodNeed(s, p.id);
  return keep ? { ...p, res: { ...p.res, grain: Math.max(0, p.res.grain - keep) } } : p;
}

function purchaseAction(s: GameState, p: Player): Action {
  const well = wellAction(s, p);
  if (well) return well;
  if (p.capitalGeneral) {
    const g = s.units[p.capitalGeneral];
    if (g && ownCities(s, g.tile, p.id) > 0) return { t: 'fixCapital' };
  }
  const vias = s.tiles.map((_, i) => i).filter((i) => canBuildVia(s, p, i));
  if (!vias.length) return ready;
  const prm = params(p);
  const isTgt = (o: string) => isTarget(s, p, o);
  const targets = targetTiles(s, isTgt);
  const warDist = targets.length ? landDistance(targets) : new Map<number, number>();
  const threat = threatDistance(s, p);
  const land = Object.values(s.units).filter((u) => u.owner === p.id && domainOf(u.type) !== 'sea');
  const threatened = Math.min(...vias.map((v) => threat.get(v) ?? 99)) <= 2;
  const wantUnits = land.length < Math.max(4, cityTotal(s, p.id) * (threatened ? Math.max(0.8, prm.unitShare) : prm.unitShare));
  { const back = comebackAction(s, p); if (back) return back; }
  const gov = governmentFirst(s, p, threatened);
  if (gov) return gov;
  const dip = diplomacyAction(s, p, threatened, 'early');
  if (dip) return dip;

  const plan = navalPlan(s, p, targets, land.filter((u) => domainOf(u.type) === 'land'));
  if (plan) {
    const a = navalPurchase(s, p, plan, land.length, (v) => canBuildVia(s, p, v));
    if (a) return a;
  }

  { // space even under threat: knowing where the enemy is matters most then
    const sp = spaceAction(s, p);
    if (sp) return sp;
  }

  const air = airDefensePurchase(s, p, (v) => canBuildVia(s, p, v));
  if (air) return air;
  { const ref = callReferendumAction(s, p); if (ref) return ref; }
  { const sue = fileCaseAction(s, p); if (sue) return sue; }
  if (!threatened || p.res.grain < foodNeed(s, p.id) * 2) { const sea = maritimeAction(s, p); if (sea) return sea; }

  const buyUnit = (): Action | null => {
    // a nation going to space keeps its army small enough to afford the launch from one turn's surplus
    const goalDev = threatened ? 0 : spaceGoal(s, p)?.dev ?? 0;
    const cap = Math.min(income(s, p.id) * prm.upkeepShare, income(s, p.id) - goalDev - 2);
    const counts = new Map<UnitType, number>();
    for (const u of land) counts.set(u.type, (counts.get(u.type) ?? 0) + 1);
    const order = [...LAND_MIX].sort((a, b) => (counts.get(a[0]) ?? 0) / a[1] - (counts.get(b[0]) ?? 0) / b[1]);
    // build where it is needed: the war front, else the most threatened tile, else the port
    const front = (v: number) => (plan && v === plan.port ? -1 : Math.min(warDist.get(v) ?? 99, (threat.get(v) ?? 99) + 1));
    const via = [...vias].sort((a, b) => front(a) - front(b))[0];
    // saving for a satellite: in peacetime, keep the iron and oil it needs
    const goal = threatened ? null : spaceGoal(s, p);
    const keeps = (c: Partial<Record<string, number>>) => !goal || (['iron', 'oil'] as const).every((k) => (c[k] ?? 0) === 0 || p.res[k] - (c[k] ?? 0) >= (goal[k] ?? 0));
    for (const [type] of order) {
      if (upkeepOf(s, p.id) + UNITS[type].upkeep > cap) return null;
      if (canPay(p, unitCost(p, type)) && keeps(unitCost(p, type))) return { t: 'buy', item: type, tile: via };
    }
    return null;
  };

  const buyCity = (): Action | null => {
    let best: { a: Action; score: number } | null = null;
    const consider = (tile: number, via: number, score: number) => {
      const cost = cityCost(totalCities(s, tile));
      if (!canPay(p, cost) || irradiated(s, tile)) return;
      if (!best || score > best.score) best = { a: { t: 'buy', item: 'city', tile, via }, score };
    };
    // a full territory: infrastructure makes room, if there is money left for a city after it
    const build = (tile: number, score: number) => {
      const lv = s.tiles[tile].infra ?? 0, c = INFRA_COSTS[lv];
      if (!c || !canPay(p, { ...c, dev: c.dev + 10 }) || irradiated(s, tile)) return;
      if (!best || score - lv > best.score) best = { a: { t: 'buy', item: 'infra', tile }, score: score - lv };
    };
    for (const via of vias) {
      const total = totalCities(s, via);
      const worth = total < 4 || sourceCount(s, via) > 0;
      if (total < cityCap(s, via)) { if (worth) consider(via, via, sourceCount(s, via) * 6 + 2 - total * 0.6); }
      else if (worth && !threatened) build(via, sourceCount(s, via) * 6 - total * 0.6);
      for (const n of TILES[via].neighbors) {
        if (!isLand(n) || totalCities(s, n) > 0 || unfriendlyOwners(s, n, p.id).length) continue;
        consider(n, via, sourceCount(s, n) * 10 + TILES[n].cap * 0.6 + 1);
      }
    }
    return best ? (best as { a: Action }).a : null;
  };

  // haste is dear: in peace stop at the first surcharge, in danger pay up to half as much again
  const rush = rushOf(p);
  for (const f of rush > (threatened ? 1.5 : 1.05) ? [] : wantUnits ? [buyUnit, buyCity] : [buyCity, buyUnit]) {
    const a = f();
    if (a) return a;
  }
  return diplomacyAction(s, p, threatened, 'late') ?? governmentLast(s, p, threatened) ?? ready;
}

// ---------------------------------------------------------------- movement

function moveAction(s: GameState, p: Player): Action {
  // sack an enemy capital we fully hold
  for (const u of Object.values(s.units)) {
    if (u.owner !== p.id || u.type !== 'infantry' || u.battle || u.carriedBy) continue;
    const victim = s.players.find((x) => x.capitalTile === u.tile && x.id !== p.id && !x.isIndependent && x.alive);
    if (victim && soleCityOwner(s, u.tile) === p.id && unfriendlyOwners(s, u.tile, p.id, true).length === 0) return { t: 'sack', unitId: u.id };
  }
  const extraCost = s.movesThisTurn > 0 ? 1 : 0;
  if (extraCost && (s.movesThisTurn >= 3 || p.res.oil < 6)) return { t: 'endMoveTurn' };

  const prm = params(p);
  const isTgt = (o: string) => isTarget(s, p, o);
  const movers = movableUnits(s, p);
  const air = Object.values(s.units).filter((u) => u.owner === p.id && domainOf(u.type) === 'air' && !u.battle && !u.raid && movesLeft(u) > 0
    && withinCapitalReach(s, p, u.tile) && !(u.carriedBy && s.units[u.carriedBy]?.type !== 'carrier'));

  const attack = bestAttack(s, p, movers, air, isTgt);
  if (attack) return attack;
  const fort = fortifyMove(s, p, movers);
  if (fort) return fort;
  if (prm.advance && (!extraCost || p.res.oil >= 15)) {
    const targets = targetTiles(s, isTgt);
    const landUnits = Object.values(s.units).filter((u) => u.owner === p.id && domainOf(u.type) === 'land');
    const plan = navalPlan(s, p, targets, landUnits);
    if (plan) {
      const nav = navalMove(s, p, plan, movers, isTgt);
      if (nav) return nav;
      const toPort = advanceMove(s, p, movers, plan.portDist, 0);
      if (toPort) return toPort;
    } else if (targets.length) {
      const adv = advanceMove(s, p, movers, landDistance(targets), 1);
      if (adv) return adv;
    }
  }
  return { t: 'endMoveTurn' };
}

/** Resources a force would burn in one battle, and what that costs the nation (missing resources at 2 money). */
function supplyCost(p: Player, units: Unit[], spent = { grain: 0, iron: 0, oil: 0 }) {
  const need = { grain: 0, iron: 0, oil: 0 };
  for (const u of units) { const c = WAR_COST[u.type]; need.grain += c.grain ?? 0; need.iron += c.iron ?? 0; need.oil += c.oil ?? 0; }
  let short = 0, total = 0;
  for (const k of ['grain', 'iron', 'oil'] as const) { total += need[k]; short += Math.max(0, need[k] - Math.max(0, p.res[k] - spent[k])); }
  return { need, total, devShort: short * WAR_SHORT_DEV };
}
/** Supplies already committed this turn: own units standing where they will have to fight. */
function committedSupplies(s: GameState, p: Player) {
  const busy = Object.values(s.units).filter((u) => u.owner === p.id && isLand(u.tile) && unfriendlyOwners(s, u.tile, p.id, true).length > 0);
  return supplyCost(p, busy).need;
}

function bestAttack(s: GameState, p: Player, movers: Unit[], air: Unit[], isTgt: (o: string) => boolean): Action | null {
  const ratio = params(p).attackRatio;
  const spent = committedSupplies(s, p);
  const targets = new Set<number>();
  for (const u of movers) for (const [t] of tilesWithin(u.tile, Math.min(3, movesLeft(u)))) {
    if (isLand(t) && unfriendlyOwners(s, t, p.id).length) targets.add(t);
  }
  let best: { ids: string[]; dest: number; score: number } | null = null;
  for (const t of targets) {
    const foes = unfriendlyOwners(s, t, p.id);
    // never drag a nation we are at peace with into the fight
    if (!foes.every(isTgt)) continue;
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
      if (atk < def * ratio + 1) continue;
      if (!able.some((u) => u.type === 'infantry') && enemyCities > 0 && atk < def * 2) continue;
      // send only what the fight needs: every unit that fights burns ammunition, fuel and rations
      const want = def * ratio * 1.25 + 1;
      const pick: Unit[] = [];
      let got = 0;
      const eff = (u: Unit) => VALUE[u.type] / (1 + Object.values(WAR_COST[u.type]).reduce((a, n) => a + (n ?? 0), 0));
      for (const u of [...force].sort((a, b) => eff(b) - eff(a))) { if (got >= want && pick.some((x) => x.type === 'infantry')) break; pick.push(u); got += VALUE[u.type]; }
      ids = pick.map((u) => u.id);
    }
    const sent = ids.map((id) => s.units[id]);
    const cost = supplyCost(p, sent, spent);
    // a war we cannot feed: missing supplies would eat the money we need for upkeep
    if (cost.devShort > Math.max(0, p.res.dev - upkeepOf(s, p.id))) continue;
    const score = enemyCities * 2 + sourceCount(s, t) * 6 + (capital ? 12 : 0) - def * 0.5 - cost.total * 0.35 - cost.devShort * 0.5;
    if (score > 0 && (!best || score > best.score)) best = { ids, dest: t, score };
  }
  return best ? { t: 'move', unitIds: best.ids, dest: best.dest } : null;
}

/** Reinforce the own city tile facing the biggest unfriendly stack, using units from quiet tiles. */
function fortifyMove(s: GameState, p: Player, movers: Unit[]): Action | null {
  const pressure = (t: number) => TILES[t].neighbors.reduce((a, n) => a + (isLand(n) ? defenseOf(s, n, p.id) : 0), 0);
  const held = (t: number) => unitsAt(s, t, p.id).reduce((a, u) => a + (domainOf(u.type) === 'land' ? VALUE[u.type] : 0), 0);
  let best: { tile: number; gap: number } | null = null;
  for (let t = 0; t < s.tiles.length; t++) {
    if (!ownCities(s, t, p.id) || unfriendlyOwners(s, t, p.id, true).length) continue;
    const gap = pressure(t) * 0.8 - held(t);
    if (gap > 1 && (!best || gap > best.gap)) best = { tile: t, gap };
  }
  if (!best) return null;
  const tile = best.tile;
  const ids = movers.filter((u) => u.tile !== tile && pressure(u.tile) < pressure(tile) * 0.5 && reach(s, u, tile)).map((u) => u.id);
  return ids.length ? { t: 'move', unitIds: ids, dest: tile } : null;
}

/** March idle units down a distance field (toward enemies, or toward the invasion port). */
function advanceMove(s: GameState, p: Player, movers: Unit[], dist: Map<number, number>, minDist: number): Action | null {
  if (!dist.size) return null;
  let best: { ids: string[]; dest: number; score: number } | null = null;
  const dests = new Set<number>();
  for (const u of movers) for (const [t] of tilesWithin(u.tile, movesLeft(u))) {
    if (isLand(t) && dist.has(t) && dist.get(t)! >= minDist && isFriendlyTile(s, t, p.id)) dests.add(t);
  }
  for (const t of dests) {
    const d = dist.get(t)!;
    const ids = movers.filter((u) => (dist.get(u.tile) ?? 99) > d && reach(s, u, t)).map((u) => u.id);
    if (!ids.length) continue;
    // don't park a small group right next to a much stronger enemy stack
    const strength = ids.reduce((a, id) => a + VALUE[s.units[id].type], 0) + unitsAt(s, t, p.id).reduce((a, u) => a + VALUE[u.type], 0);
    if (minDist >= 1 && d === 1 && TILES[t].neighbors.some((n) => defenseOf(s, n, p.id) > strength * 1.5)) continue;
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

/** Answer a peace offer in a battle this bot commands. */
function answerPeace(s: GameState, id: string): Action | null {
  const me = s.players.find((x) => x.id === id)!;
  for (const b of s.battles) {
    if (b.stage !== 'peace' || (b.attacker !== id && b.defender !== id) || b.peaceVotes.includes(id)) continue;
    const foe = b.attacker === id ? b.defender : b.attacker;
    const mine = unitsAt(s, b.tile, id).reduce((a, u) => a + VALUE[u.type], 0);
    const theirs = unitsAt(s, b.tile, foe).reduce((a, u) => a + VALUE[u.type], 0);
    const pact = (me.botMemory?.pacts?.[foe] ?? -99) >= s.turn - 2;
    return { t: 'battlePeace', battleId: b.id, agree: pact || wantsPeace(s, me, mine, theirs, b.attacker === id) };
  }
  return null;
}

function battleAction(s: GameState, id: string): Action | null {
  const me = s.players.find((x) => x.id === id)!;
  const peace = answerPeace(s, id);
  if (peace) return peace;
  for (const b of s.battles) {
    if (b.stage !== 'peace' || (b.attacker !== id && b.defender !== id) || b.peaceVotes.includes(id)) continue;
    const foe = b.attacker === id ? b.defender : b.attacker;
    const mine = unitsAt(s, b.tile, id).reduce((a, u) => a + VALUE[u.type], 0);
    const theirs = unitsAt(s, b.tile, foe).reduce((a, u) => a + VALUE[u.type], 0);
    const pact = (me.botMemory?.pacts?.[foe] ?? -99) >= s.turn - 2;
    return { t: 'battlePeace', battleId: b.id, agree: pact || wantsPeace(s, me, mine, theirs, b.attacker === id) };
  }
  for (const b of s.battles) {
    if (b.stage === 'done' || b.stage === 'peace') continue;
    if (b.stage === 'setup') {
      const owner = [b.attacker, b.defender].find((o) => actorFor(s, b, o) === id && !b.setupDone.includes(o));
      if (!owner) continue;
      const side: Side = owner === b.attacker ? 'A' : 'D';
      const units = (b.force[owner] ?? []).map((uid) => s.units[uid]).filter(Boolean)
        .sort((a, c) => VALUE[c.type] - VALUE[a.type]).map((u) => ({ id: u.id, type: u.type }));
      return { t: 'battleSetup', battleId: b.id, placement: autoPlacement(units, side) };
    }
    if (b.stage === 'fight' && b.wego) {
      const owner = [b.attacker, b.defender].find((o) => actorFor(s, b, o) === id && !b.wegoReady?.includes(o));
      if (!owner) continue;
      const side: Side = owner === b.attacker ? 'A' : 'D';
      const reinforce = reinforceAction(s, b, id, side);
      if (reinforce) return reinforce;
      const style = s.players.find((p) => p.id === owner)?.botStyle ?? me.botStyle ?? 'neutral';
      return { t: 'wegoOrders', battleId: b.id, orders: planOrders(b.wego, side, style), ready: true };
    }
    if (b.stage === 'fight' && actorFor(s, b, sideOwner(b, b.turn)) === id) return tacticalAction(s, b);
  }
  return me.alive ? supportAction(s, me) : null;
}

/** A side that is losing calls in up to three units from next door, never a city's last defender. */
function reinforceAction(s: GameState, b: Battle, id: string, side: Side): Action | null {
  const w = b.wego!;
  const alive = (u: { state: string }) => u.state === 'ok' || u.state === 'pinned';
  const mine = w.units.filter((u) => u.side === side && alive(u)).reduce((a, u) => a + u.str, 0);
  const seen = w.units.filter((u) => u.side !== side && alive(u) && w.visible[side].includes(u.id)).reduce((a, u) => a + u.str, 0);
  if (!seen || mine >= seen * 1.1) return null;
  const owner = side === 'A' ? b.attacker : b.defender;
  const picks: string[] = [];
  const leaving = new Map<number, number>();
  for (const u of reinforceCandidates(s, b, id).sort((a, c) => VALUE[c.type] - VALUE[a.type])) {
    if (picks.length >= 3) break;
    if (s.battles.some((x) => x.tile === u.tile && x.stage !== 'done')) continue;
    if (UNITS[u.type].domain === 'land' && (s.tiles[u.tile].cities[owner] ?? 0) > 0) {
      const guards = Object.values(s.units).filter((x) => x.owner === owner && x.tile === u.tile && UNITS[x.type].domain === 'land' && !x.battle).length;
      if (guards - (leaving.get(u.tile) ?? 0) <= 1) continue;
      leaving.set(u.tile, (leaving.get(u.tile) ?? 0) + 1);
    }
    picks.push(u.id);
  }
  return picks.length ? { t: 'wegoReinforce', battleId: b.id, unitIds: picks } : null;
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

export { styleOf };
