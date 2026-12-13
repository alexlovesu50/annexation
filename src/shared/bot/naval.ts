// Amphibious invasions: gather troops at a port, load transports, sail with escorts, land on the target coast.
import { TRANSPORT_CAPACITY, UNITS } from '../data';
import { TILES, isLand, isSea, tilesWithin } from '../map';
import type { Action, GameState, Player, Unit } from '../types';
import { canPay, cargoOf, domainOf, movesLeft, ownCities, totalCities, unfriendlyOwners, unitsAt } from '../engine/helpers';
import { findPath } from '../engine/military';
import { coastal, defenseOf, landDistance, reach, sourceCount, targetTiles } from './common';
import { VALUE, params } from './personality';

export interface NavalPlan {
  seaDist: Map<number, number>;   // sea distance to waters next to the target coast
  port: number;                    // own coastal land tile where troops gather
  portDist: Map<number, number>;   // land distance to the port
}

/** Builds an invasion plan when the AI wants to fight but no target can be reached over land. */
export function navalPlan(s: GameState, p: Player, targets: number[], landUnits: Unit[]): NavalPlan | null {
  if (!params(p).amphibious || !targets.length) return null;
  // invade by sea when most enemy cities are out of marching range (long detours such as the Bering
  // Strait count as out of range); nearby targets are still attacked over land
  const fromUs = landDistance(landUnits.map((u) => u.tile));
  const enemyCities = (t: number) => Math.max(1, totalCities(s, t) - ownCities(s, t, p.id));
  const far = targets.filter((t) => (fromUs.get(t) ?? Infinity) > 6);
  const farCities = far.reduce((a, t) => a + enemyCities(t), 0);
  if (!far.length || farCities < targets.reduce((a, t) => a + enemyCities(t), 0) * 0.5) return null;
  const tDist = landDistance(far);
  // waters next to target-held coasts or free beaches beside them
  const seeds: number[] = [];
  for (const [t, d] of tDist) if (d <= 1) for (const n of TILES[t].neighbors) if (isSea(n)) seeds.push(n);
  if (!seeds.length) return null;
  const seaDist = new Map<number, number>();
  let frontier = [...new Set(seeds)];
  frontier.forEach((t) => seaDist.set(t, 0));
  for (let d = 1; frontier.length; d++) {
    const next: number[] = [];
    for (const t of frontier) for (const n of TILES[t].neighbors) {
      if (!isSea(n) || seaDist.has(n)) continue;
      seaDist.set(n, d);
      next.push(n);
    }
    frontier = next;
  }
  // port: own coastal city tile closest to the target by sea
  let port = -1, best = Infinity;
  for (let t = 0; t < s.tiles.length; t++) {
    if (!ownCities(s, t, p.id) || !coastal(t) || unfriendlyOwners(s, t, p.id, true).length) continue;
    const d = Math.min(...TILES[t].neighbors.filter(isSea).map((n) => seaDist.get(n) ?? Infinity));
    if (d < best) { best = d; port = t; }
  }
  if (port < 0 || best === Infinity) return null;
  return { seaDist, port, portDist: landDistance([port]) };
}

const myTransports = (s: GameState, pid: string) => Object.values(s.units).filter((u) => u.owner === pid && u.type === 'transport' && isSea(u.tile));
const landCargo = (s: GameState, t: Unit) => (t.battle ? [] : cargoOf(s, t.id).filter((c) => domainOf(c.type) === 'land' && !c.battle && !c.raid));

export function navalMove(s: GameState, p: Player, plan: NavalPlan, movers: Unit[], isTgt: (o: string) => boolean): Action | null {
  const ratio = params(p).attackRatio;
  const transports = myTransports(s, p.id);

  // 1. land troops that are next to the target coast
  let best: { ids: string[]; dest: number; score: number } | null = null;
  const tDist = landDistance(targetTiles(s, isTgt));
  for (const sea of new Set(transports.map((t) => t.tile))) {
    const cargo = transports.filter((t) => t.tile === sea).flatMap((t) => landCargo(s, t));
    if (!cargo.length) continue;
    for (const n of TILES[sea].neighbors) {
      if (!isLand(n)) continue;
      const able = cargo.filter((u) => reach(s, u, n, 99, true));
      if (!able.length) continue;
      const foes = unfriendlyOwners(s, n, p.id);
      const atk = able.reduce((a, u) => a + VALUE[u.type], 0);
      let score: number;
      if (foes.length) {
        if (!foes.every(isTgt)) continue;
        const def = defenseOf(s, n, p.id);
        const enemyCities = foes.reduce((a, o) => a + (s.tiles[n].cities[o] ?? 0), 0);
        if (def === 0 && !able.some((u) => u.type === 'infantry')) continue;
        if (def > 0 && atk < def * ratio + 1) continue;
        score = 10 + enemyCities * 2 + sourceCount(s, n) * 6 - def;
      } else {
        if (tDist.get(n) !== 1 || able.length < 2) continue; // beachhead next to the enemy
        score = 5 + sourceCount(s, n) * 2 + TILES[n].cap * 0.3;
      }
      if (!best || score > best.score) best = { ids: able.map((u) => u.id), dest: n, score };
    }
  }
  if (best) return { t: 'move', unitIds: best.ids, dest: best.dest };

  // 2. sail loaded transports (with escorts) toward the target
  const nearPort = (sea: number) => TILES[sea].neighbors.some((n) => movers.some((u) => u.tile === n));
  for (const tr of transports) {
    const cargo = landCargo(s, tr).length;
    const d0 = plan.seaDist.get(tr.tile) ?? Infinity;
    if (!cargo || d0 === 0 || movesLeft(tr) <= 0) continue;
    if (cargo < TRANSPORT_CAPACITY && nearPort(tr.tile) && movers.length) continue; // still boarding
    const dest = bestSeaStep(s, tr, plan.seaDist);
    if (dest === null) continue;
    const escorts = unitsAt(s, tr.tile, p.id).filter((u) => domainOf(u.type) === 'sea' && u.id !== tr.id && !u.battle
      && (u.type !== 'transport' || landCargo(s, u).length > 0) && reach(s, u, dest));
    return { t: 'move', unitIds: [tr.id, ...escorts.map((u) => u.id)], dest };
  }

  // 3. board troops onto transports waiting next to them
  for (const tr of transports) {
    const room = TRANSPORT_CAPACITY - cargoOf(s, tr.id).length;
    if (room <= 0) continue;
    const near = movers.filter((u) => TILES[tr.tile].neighbors.includes(u.tile) && reach(s, u, tr.tile))
      .sort((a, b) => VALUE[b.type] - VALUE[a.type]);
    if (!near.length) continue;
    const pick = near.slice(0, room);
    const inf = near.find((u) => u.type === 'infantry');
    if (inf && !pick.includes(inf)) pick[pick.length - 1] = inf;
    return { t: 'move', unitIds: pick.map((u) => u.id), dest: tr.tile };
  }

  // 4. bring empty transports to the port
  const portWaters = TILES[plan.port].neighbors.filter((n) => isSea(n) && !unfriendlyOwners(s, n, p.id, true).length);
  for (const tr of transports) {
    if (landCargo(s, tr).length || portWaters.includes(tr.tile) || movesLeft(tr) <= 0) continue;
    const dest = portWaters.filter((w) => reach(s, tr, w)).sort((a, b) => (plan.seaDist.get(a) ?? 99) - (plan.seaDist.get(b) ?? 99))[0]
      ?? bestSeaStep(s, tr, seaDistTo(portWaters));
    if (dest !== undefined && dest !== null && dest !== tr.tile) return { t: 'move', unitIds: [tr.id], dest };
  }
  return null;
}

function seaDistTo(goals: number[]) {
  const dist = new Map<number, number>();
  let frontier = [...goals];
  goals.forEach((g) => dist.set(g, 0));
  for (let d = 1; frontier.length; d++) {
    const next: number[] = [];
    for (const t of frontier) for (const n of TILES[t].neighbors) if (isSea(n) && !dist.has(n)) { dist.set(n, d); next.push(n); }
    frontier = next;
  }
  return dist;
}

/** Reachable, unblocked sea tile that gets this ship closest to the goal. */
function bestSeaStep(s: GameState, u: Unit, goal: Map<number, number>): number | null {
  let best: number | null = null, bestD = goal.get(u.tile) ?? Infinity;
  for (const [t] of tilesWithin(u.tile, movesLeft(u))) {
    if (!isSea(t) || t === u.tile || unfriendlyOwners(s, t, u.owner, true).length) continue;
    const d = goal.get(t) ?? Infinity;
    if (d >= bestD) continue;
    const path = findPath(s, u, t);
    if (path && path.cost <= movesLeft(u)) { best = t; bestD = d; }
  }
  return best;
}

/** Transports (and an escort) to buy for an invasion. */
export function navalPurchase(s: GameState, p: Player, plan: NavalPlan, landCount: number, canBuildVia: (via: number) => boolean): Action | null {
  if (!canBuildVia(plan.port)) return null;
  const waters = TILES[plan.port].neighbors.filter((n) => isSea(n) && !unfriendlyOwners(s, n, p.id, true).length)
    .sort((a, b) => (plan.seaDist.get(a) ?? 99) - (plan.seaDist.get(b) ?? 99));
  if (!waters.length) return null;
  const transports = Object.values(s.units).filter((u) => u.owner === p.id && u.type === 'transport').length;
  const warships = Object.values(s.units).filter((u) => u.owner === p.id && domainOf(u.type) === 'sea' && u.type !== 'transport').length;
  const want = Math.min(3, Math.max(1, Math.ceil(landCount / 6)));
  if (transports < want && canPay(p, UNITS.transport.cost)) return { t: 'buy', item: 'transport', tile: waters[0], via: plan.port };
  if (warships < transports && canPay(p, UNITS.destroyer.cost)) return { t: 'buy', item: 'destroyer', tile: waters[0], via: plan.port };
  return null;
}
