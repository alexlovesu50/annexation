// Strategic battle orchestration and strategic bombing. Manual 6.4.0 §IV B.
import { rememberAttack } from './paths';
import { MAX_TACTICAL_PIECES, UNITS } from '../data';
import { TILES, hexDistance, isLand, isSea } from '../map';
import { rand, shuffle } from '../rng';
import { SHORE } from '../wego/naval';
import { addSupport, createWego, runRound, satRecon, setOrders, survivors, type Order, type Task } from '../wego/sim';
import { applyTasks, setTasks } from '../wego/tasks';
import { coveredBy, leoOver } from './space';
import { planOrders, wegoInput } from '../wego/ai';
import { payload } from '../wego/stats';
import { battleConditions, visibility } from '../wego/conditions';
import type { Battle, GameState, RaidTarget, SourceKey, Side, TMove, Unit } from '../types';
import {
  check, domainOf, fail, getPlayer, isFriendlyTile, log, nameOf, newId,
  removeUnit, totalMove, unfriendlyOwners, unitsAt, withinCapitalReach,
} from './helpers';
import { news, systemChat } from './helpers';
import { deed } from './annals';
import { scar } from './scars';
import { lastShot, shoot } from './film';
import { allLegalMoves, applyTMove, autoPlacement, generalCircle, inGeneralCircle, sideRows } from './tactical';
import { afterCombat } from './military';
import { MIL_BATTLES, checkVictory } from './victory';
import { battleExposure, isShielded, logExposure } from './deploy';

const other = (x: Side): Side => (x === 'A' ? 'D' : 'A');
const sideOwner = (b: Battle, side: Side) => (side === 'A' ? b.attacker : b.defender);

export function createOrJoinBattle(
  s: GameState, pid: string, tile: number, enemies: string[], movers: Unit[],
  opts: { mountain: boolean; paratrooper: boolean },
) {
  let b = s.battles.find((x) => x.tile === tile && x.domain !== 'air' && x.stage !== 'done');
  if (b) {
    if (![b.attacker, b.defender, ...b.pool].includes(pid)) b.pool.push(pid);
    for (const e of enemies) if (![b.attacker, b.defender, ...b.pool].includes(e)) b.pool.push(e);
  } else {
    b = newBattle(s, tile, isLand(tile) ? 'land' : 'sea', pid, enemies[0]);
    b.pool = enemies.slice(1);
    b.mountain = opts.mountain;
    b.paratrooper = opts.paratrooper;
    b.noAttackerRetreat = opts.paratrooper;
    s.battles.push(b);
    log(s, `${nameOf(s, pid)} attacks ${enemies.map((e) => nameOf(s, e)).join(', ')} in ${TILES[tile].name}${opts.mountain ? ' across the mountains' : ''}.`);
    for (const e of enemies) if (!getPlayer(s, e).isIndependent) systemChat(s, `⚔ ${nameOf(s, pid)} attacked you in ${TILES[tile].name}.`, [e], tile);
  }
  for (const e of enemies) {
    const ep = getPlayer(s, e);
    if (ep.isIndependent) { ep.allegiance![pid] = 'hostile'; if (ep.indepHome === tile) ep.indepFoughtHome = true; }
  }
  // lock every unit of every participant in the tile; land/sea units lose their extra movement
  const parts = new Set([b.attacker, b.defender, ...b.pool]);
  for (const u of unitsAt(s, tile)) {
    if (!parts.has(u.owner) || u.raid) continue;
    u.battle = b.id;
    if (domainOf(u.type) !== 'air') u.moveUsed = Math.max(u.moveUsed, totalMove(u));
  }
  void movers;
}

function newBattle(s: GameState, tile: number, domain: Battle['domain'], attacker: string, defender: string): Battle {
  return {
    id: newId(s, 'b'), tile, domain, attacker, defender, pool: [], force: {},
    stage: 'peace', peaceVotes: [], mountain: false, paratrooper: false, noAttackerRetreat: false,
    setup: {}, setupDone: [], pieces: [], reserves: {}, turn: 'A', movesLeft: 1, consecutivePasses: 0, log: [],
  };
}

/** Who plays a side: the owner. Independents are run by the AI (see independentOrders); in air battles begun on the old board an uninvolved human plays them. */
export function actorFor(s: GameState, b: Battle, owner: string): string {
  return b.controller?.[owner] ?? owner;
}

export function beginCombatPhase(s: GameState) {
  s.phase = 'mil_combat';
  resolveRaids(s);
  for (const b of s.battles) {
    if (b.stage !== 'peace') continue;   // raids that met interceptors are being fought already
    b.controller = {};
    // independents never accept peace
    if ([b.attacker, b.defender].some((o) => getPlayer(s, o).isIndependent)) startSetup(s, b);
  }
  maybeFinishCombat(s);
}

function maybeFinishCombat(s: GameState) {
  if (s.phase !== 'mil_combat') return;
  if (s.battles.every((b) => b.stage === 'done')) afterCombat(s);
}

// ---------- Peace ----------
export function battlePeace(s: GameState, pid: string, battleId: string, agree: boolean) {
  const b = getBattle(s, battleId);
  check(s.phase !== 'mil_move', 'Battles begin once every nation has finished moving');   // others may still join, and nobody is pulled away from the map
  check(b.stage === 'peace', 'Too late to negotiate this battle');
  check(pid === b.attacker || pid === b.defender, 'Only the two commanders decide');
  if (!agree) {
    b.peaceRefused = pid;
    log(s, `${nameOf(s, pid)} refuses peace in ${TILES[b.tile].name}. The battle begins.`);
    startSetup(s, b);
    return;
  }
  if (!b.peaceVotes.includes(pid)) b.peaceVotes.push(pid);
  if (b.peaceVotes.includes(b.attacker) && b.peaceVotes.includes(b.defender)) {
    log(s, `${nameOf(s, b.attacker)} and ${nameOf(s, b.defender)} agree not to fight in ${TILES[b.tile].name}.`);
    if (b.pool.length) {
      // the remaining entrants still fight the attacker
      b.defender = b.pool.shift()!;
      b.peaceVotes = [];
      return;
    }
    for (const u of Object.values(s.units)) if (u.battle === b.id) u.battle = undefined;
    s.battles = s.battles.filter((x) => x.id !== b.id);
    maybeFinishCombat(s);
  }
}

function getBattle(s: GameState, id: string) {
  const b = s.battles.find((x) => x.id === id);
  if (!b) fail('Unknown battle');
  return b;
}

// ---------- Setup ----------
function eligible(s: GameState, b: Battle, owner: string): string[] {
  if (b.domain === 'air') return (b.force[owner] ?? []).filter((id) => s.units[id]);
  const out: string[] = [];
  for (const u of unitsAt(s, b.tile, owner)) {
    if (u.raid) continue;
    const dom = domainOf(u.type);
    const carrier = u.carriedBy ? s.units[u.carriedBy] : undefined;
    if (b.domain === 'land') {
      if (dom === 'air' && !carrier) out.push(u.id);
      else if (dom === 'land') {
        if (b.paratrooper && owner === b.attacker) {
          if (u.type === 'infantry' && carrier && domainOf(carrier.type) === 'air') out.push(u.id);
        } else if (!carrier || domainOf(carrier.type) === 'air' && u.type === 'infantry') out.push(u.id);
      }
    } else {
      if (dom === 'sea' && u.type !== 'transport') out.push(u.id);
      else if (dom === 'air') out.push(u.id);
    }
  }
  return out;
}

function startSetup(s: GameState, b: Battle) {
  b.stage = 'setup';
  b.force = { ...b.force, [b.attacker]: eligible(s, b, b.attacker), [b.defender]: eligible(s, b, b.defender) };
  b.setup = {};
  b.setupDone = [];
  b.pieces = [];
  b.reserves = {};
  b.consecutivePasses = 0;
  b.retreating = undefined;
  b.generalFollowUp = undefined;
  b.result = undefined;
  b.log = [`${nameOf(s, b.attacker)} (attacker) vs ${nameOf(s, b.defender)} (defender)`];
  // a side with nothing that can fight loses immediately
  const aN = b.force[b.attacker].length, dN = b.force[b.defender].length;
  if (!aN || !dN) {
    b.stage = 'fight';
    finishBattle(s, b, !aN ? 'D' : 'A', !aN ? 'attacker had no combat units' : 'defender had no combat units');
    return;
  }
  startWego(s, b); // on the real ground, on open water or in the sky above
}

// ---------- Realism v2: WEGO battle on the real terrain ----------
function startWego(s: GameState, b: Battle) {
  const cond = battleConditions(s, b.tile);
  b.wego = createWego(wegoInput(s, b, Math.floor(rand(s) * 2 ** 31), visibility(cond)));
  // satellites: weather data softens the weather for a side, a low-orbit pass spots enemies in the open (§8)
  const satSide = (o: string) => coveredBy(s, o).has(b.tile);
  if (satSide(b.attacker) || satSide(b.defender)) b.wego.visBy = { A: visibility(cond, satSide(b.attacker)), D: visibility(cond, satSide(b.defender)) };
  const recon = (['A', 'D'] as const).filter((sd) => leoOver(s, sd === 'A' ? b.attacker : b.defender, b.tile));
  if (recon.length) { b.wego.recon = [...recon]; satRecon(b.wego); }
  b.wegoReady = [];
  b.stage = 'fight';
  const hh = String(Math.floor(cond.hour)).padStart(2, '0') + ':' + String(Math.floor((cond.hour % 1) * 60)).padStart(2, '0');
  b.log.push(`${b.domain === 'sea' ? 'Naval battle off' : b.domain === 'air' ? 'Air battle over' : 'Battle on the real ground of'} ${TILES[b.tile].name}, ${hh} local time, ${cond.sky}. Both sides give orders, then each round plays out at once.`);
  const hasA = b.wego.units.some((u) => u.side === 'A'), hasD = b.wego.units.some((u) => u.side === 'D');
  navalSupport(s, b);
  if (!hasA || !hasD) { finishBattle(s, b, hasA ? 'A' : 'D', b.domain === 'sea' ? 'no warships to contest the sea' : 'no ground forces to contest the territory'); return; }
  independentOrders(s, b);
}

/** Ships offshore: a side's own battleships next to a land battle shell the enemy, and aircraft on its carriers there fly strikes. */
function navalSupport(s: GameState, b: Battle) {
  if (b.domain !== 'land' || !b.wego) return;
  const seas = TILES[b.tile].neighbors.filter((n) => isSea(n));
  for (const o of [b.attacker, b.defender]) {
    const side: Side = o === b.attacker ? 'A' : 'D';
    const ids = Object.values(s.units).filter((u) => u.owner === o && !u.battle && seas.includes(u.tile)
      && ((u.type === 'battleship' && !u.carriedBy) || (domainOf(u.type) === 'air' && !!u.carriedBy && s.units[u.carriedBy]?.type === 'carrier')))
      .slice(0, SUPPORT_MAX);
    if (!ids.length) continue;
    b.support ??= [];
    for (const u of ids) { u.battle = b.id; b.support.push({ id: u.id, by: o, side }); addSupport(b.wego, u, side); }
    const guns = ids.filter((u) => u.type === 'battleship').length, planes = ids.length - guns;
    b.log.push(`${nameOf(s, o)}'s fleet offshore joins in: ${[guns && `${guns} battleship${guns > 1 ? 's' : ''} for shore bombardment`, planes && `${planes} carrier aircraft`].filter(Boolean).join(' and ')}.`);
  }
}

/** Independent states, and players who chose auto battle, are commanded by the AI at once, so nobody waits on them. */
function independentOrders(s: GameState, b: Battle) {
  if (!b.wego || b.wego.result) return;
  for (const o of [b.attacker, b.defender]) {
    if ((!getPlayer(s, o).isIndependent && !b.wegoAuto?.includes(o)) || b.wegoReady!.includes(o)) continue;
    const side: Side = o === b.attacker ? 'A' : 'D';
    setOrders(b.wego, side, planOrders(b.wego, side, getPlayer(s, o).botStyle ?? 'neutral'));
    b.wegoReady!.push(o);
  }
}

/** Auto battle: the AI gives this side's orders every round until it is switched off. */
export function wegoAuto(s: GameState, pid: string, battleId: string, on: boolean) {
  const b = getBattle(s, battleId);
  check(b.wego && b.stage === 'fight' && !b.result, 'No battle to hand over');
  const owner = [b.attacker, b.defender].find((o) => actorFor(s, b, o) === pid);
  check(owner, 'You do not command a side here');
  b.wegoAuto = (b.wegoAuto ?? []).filter((o) => o !== owner);
  if (!on) return;
  b.wegoAuto.push(owner);
  independentOrders(s, b);
  if (b.wegoReady!.includes(b.attacker) && b.wegoReady!.includes(b.defender)) playWegoRound(s, b);
}

export function wegoOrders(s: GameState, pid: string, battleId: string, orders: Record<string, Order>, ready: boolean, tasks: Record<string, Task> = {}) {
  const b = getBattle(s, battleId);
  check(b.wego && b.stage === 'fight' && !b.result, 'No battle to give orders in');
  const owner = [b.attacker, b.defender].find((o) => actorFor(s, b, o) === pid && !b.wegoReady!.includes(o));
  check(owner, 'Your orders for this round are already in');
  const side: Side = owner === b.attacker ? 'A' : 'D';
  setOrders(b.wego!, side, orders);
  for (const id of Object.keys(orders)) { const u = b.wego!.units.find((x) => x.id === id && x.side === side); if (u) u.task = null; }   // led by hand from now on
  setTasks(b.wego!, side, tasks);
  if (!ready) return;
  b.wegoReady!.push(owner);
  if (!b.wegoReady!.includes(b.attacker) || !b.wegoReady!.includes(b.defender)) return;
  playWegoRound(s, b);
}

export const SUPPORT_MAX = 4; // units one nation may lend to one battle

/** Units `pid` could lend to a WEGO battle it is not fighting: artillery and warships next door, aircraft (also from carriers) within flying range. */
export function supportCandidates(s: GameState, b: Battle, pid: string): Unit[] {
  if (!b.wego || b.stage !== 'fight' || b.result || b.wego.result) return [];
  if ([b.attacker, b.defender].some((o) => o === pid || actorFor(s, b, o) === pid)) return [];
  const p = s.players.find((x) => x.id === pid);
  if (!p?.alive || p.isIndependent) return [];
  const onCarrier = (u: Unit) => !!u.carriedBy && s.units[u.carriedBy]?.type === 'carrier';
  if (b.wego.sky) return Object.values(s.units).filter((u) => u.owner === pid && u.type === 'fighter' && !u.battle && !u.raid && (!u.carriedBy || onCarrier(u)) && hexDistance(u.tile, b.tile) <= UNITS.fighter.move);
  return Object.values(s.units).filter((u) => u.owner === pid && !u.battle && (!u.carriedBy || onCarrier(u)) && (
    (u.type === 'artillery' && isLand(u.tile) && hexDistance(u.tile, b.tile) === 1)
    || (SHORE.includes(u.type) && isSea(u.tile) && hexDistance(u.tile, b.tile) === 1)   // naval gunfire and cruise missiles from offshore
    || ((u.type === 'fighter' || u.type === 'bomber') && hexDistance(u.tile, b.tile) <= UNITS[u.type].move)));
}

/** What an aircraft striking `tile` from where it stands still carries: the way there counts on top of what it flew this turn. */
export const loadTo = (u: Unit, tile: number) => payload(u.type, u.moveUsed + hexDistance(u.tile, tile));

export function wegoSupport(s: GameState, pid: string, battleId: string, unitIds: string[], side: Side) {
  const b = getBattle(s, battleId);
  check(side === 'A' || side === 'D', 'Pick a side to support');
  const ok = new Set(supportCandidates(s, b, pid).map((u) => u.id));
  check(unitIds.length > 0 && unitIds.every((id) => ok.has(id)), 'Those units cannot reach this battle');
  const mine = b.support?.filter((x) => x.by === pid) ?? [];
  check(!mine.length || mine[0].side === side, 'You already support the other side');
  check(mine.length + unitIds.length <= SUPPORT_MAX, `At most ${SUPPORT_MAX} units can be lent to one battle`);
  b.support ??= [];
  for (const id of unitIds) {
    const u = s.units[id];
    u.battle = b.id;
    b.support.push({ id, by: pid, side });
    addSupport(b.wego!, u, side, loadTo(u, b.tile));
  }
  const helped = side === 'A' ? b.attacker : b.defender;
  b.log.push(`${nameOf(s, pid)} sends ${unitIds.length} unit${unitIds.length > 1 ? 's' : ''} to support ${nameOf(s, helped)}.`);
  log(s, `${nameOf(s, pid)} joins the battle of ${TILES[b.tile].name} in support of ${nameOf(s, helped)}.`);
}

export const REINFORCE_MAX = 6; // units one side may send into a battle after it began

/** Which side of this battle `pid` commands (as the owner or the one playing for it), or null. */
export function commandSide(s: GameState, b: Battle, pid: string): Side | null {
  return actorFor(s, b, b.attacker) === pid ? 'A' : actorFor(s, b, b.defender) === pid ? 'D' : null;
}

/** A fighting side's own units that can still join: troops and ships next door march in and enter at the side's edge;
 *  artillery and warships next door fire in from where they stand; aircraft within range fly strikes. */
export function reinforceCandidates(s: GameState, b: Battle, pid: string): Unit[] {
  if (!b.wego || b.stage !== 'fight' || b.result || b.wego.result) return [];
  const side = commandSide(s, b, pid);
  if (!side) return [];
  const owner = side === 'A' ? b.attacker : b.defender;
  const p = s.players.find((x) => x.id === owner);
  if (!p?.alive || p.isIndependent) return [];
  if ((b.reinforced?.[side] ?? 0) >= REINFORCE_MAX) return [];
  const onCarrier = (u: Unit) => !!u.carriedBy && s.units[u.carriedBy]?.type === 'carrier';
  const land = isLand(b.tile);
  return Object.values(s.units).filter((u) => {
    if (u.owner !== owner || u.battle || u.raid || u.tile === b.tile || (u.carriedBy && !onCarrier(u))) return false;
    if (!withinCapitalReach(s, p, u.tile)) return false;
    const d = hexDistance(u.tile, b.tile), dom = domainOf(u.type);
    if (b.wego!.sky) return u.type === 'fighter' && d <= UNITS.fighter.move;   // only fighters join a fight in the air
    if (dom === 'air') return (u.type === 'fighter' || u.type === 'bomber') && d <= UNITS[u.type].move;
    if (d !== 1) return false;
    if (land && dom === 'sea') return SHORE.includes(u.type) && isSea(u.tile);   // guns and cruise missiles against the shore
    if (land) return dom === 'land' && isLand(u.tile) && u.type !== 'general';
    return dom === 'sea' && u.type !== 'transport';
  });
}

/** A fighting side sends more of its own units into the battle while it is being fought. */
export function wegoReinforce(s: GameState, pid: string, battleId: string, unitIds: string[]) {
  const b = getBattle(s, battleId);
  const side = commandSide(s, b, pid);
  check(side, 'Only the two sides of a battle can reinforce it');
  const ok = new Set(reinforceCandidates(s, b, pid).map((u) => u.id));
  check(unitIds.length > 0 && unitIds.every((id) => ok.has(id)), 'Those units cannot reach this battle');
  const sent = b.reinforced?.[side!] ?? 0;
  check(sent + unitIds.length <= REINFORCE_MAX, `At most ${REINFORCE_MAX} units can be sent into one battle`);
  const owner = side === 'A' ? b.attacker : b.defender;
  const land = isLand(b.tile);
  let marched = 0, fire = 0;
  for (const id of unitIds) {
    const u = s.units[id];
    const load = loadTo(u, b.tile);
    u.battle = b.id;
    // artillery and ships fire from next door, aircraft strike: they stay where they are
    const firesIn = domainOf(u.type) === 'air' || u.type === 'artillery' || (domainOf(u.type) === 'sea' && land);
    if (firesIn) { (b.support ??= []).push({ id, by: owner, side: side! }); fire++; }
    else {
      u.enteredFrom = u.tile; u.tile = b.tile; u.moveUsed = totalMove(u);
      for (const c of Object.values(s.units)) if (c.carriedBy === u.id) c.tile = b.tile; // aircraft aboard a carrier sail with it
      (b.force[owner] ??= []).push(id); marched++;
    }
    addSupport(b.wego!, u, side!, load);
  }
  (b.reinforced ??= {})[side!] = sent + unitIds.length;
  const what = [marched && `${marched} unit${marched > 1 ? 's' : ''} march in`, fire && `${fire} give fire support`].filter(Boolean).join(', ');
  b.log.push(`${nameOf(s, owner)} reinforces: ${what}.`);
  log(s, `${nameOf(s, owner)} sends reinforcements into the battle of ${TILES[b.tile].name}.`);
}

/** Seconds a commander has for every decision in a battle: the orders of a round, peace or war, drawing up, a move in the air. */
export const WEGO_PLAN_S = 30;
/** Seconds to watch a round that was just fought. They come on top of the time to plan the next one. */
export const WEGO_WATCH_S = 13;
/** Seconds for the battlefield to open before the first round is planned. */
const OPEN_S = 4;
/** Seconds between rounds when the AI gives every side's orders (auto battle), so the replay can be watched. */
export const WEGO_AUTO_S = WEGO_WATCH_S;

const commands = (s: GameState, b: Battle, pid: string) => b.stage === 'fight' && !b.result && [b.attacker, b.defender].some((o) => actorFor(s, b, o) === pid && !b.wegoAuto?.includes(o));
/** Time to plan a round here: twice as long for someone who has to lead two or more battles at once. */
export function planSeconds(s: GameState, b: Battle): number {
  const busy = [b.attacker, b.defender].map((o) => actorFor(s, b, o)).some((id) => {
    const p = s.players.find((x) => x.id === id);
    return p && !p.isBot && !p.isIndependent && !p.ousted && s.battles.filter((x) => commands(s, x, id)).length > 1;
  });
  return WEGO_PLAN_S * (busy ? 2 : 1);
}

/** What a battle without rounds is waiting for (null: nothing, or something that has no clock). */
function awaited(s: GameState, b: Battle): string | null {
  if (b.wego && b.stage === 'fight') return null;
  // while armies are still moving, more nations may join: talks have a clock only once the fighting step has begun
  if (b.stage === 'peace') return s.phase === 'mil_combat' ? `peace ${b.attacker} ${b.defender}` : null;
  if (b.stage === 'setup') return 'setup';
  return b.stage === 'fight' && !b.result ? `move ${b.log.length} ${b.turn} ${b.movesLeft} ${!!b.generalFollowUp}` : null;
}
/** Whether the server's clock has anything to do in these battles. */
export const battlesDue = (s: GameState, now: number) => s.battles.some((b) => {
  if (b.wego && b.stage === 'fight') return !b.result && !b.wego.result && (!b.wegoDue || b.wegoDue <= now);
  const k = awaited(s, b);
  return k !== null && (b.dueFor !== k || (b.due ?? 0) <= now);
});
/** Nobody waits for ever on peace talks, on a force that is not drawn up, or on a move in the air. */
function stageTick(s: GameState, b: Battle, now: number): boolean {
  const k = awaited(s, b);
  if (k === null) return false;
  if (b.dueFor !== k) { b.dueFor = k; b.due = now + (WEGO_PLAN_S + (b.stage === 'fight' ? 0 : OPEN_S)) * 1000; return true; }
  if (now < b.due!) return false;
  b.due = b.dueFor = undefined;
  if (b.stage === 'peace') {
    log(s, `No agreement in time in ${TILES[b.tile].name}. The battle begins.`);
    startSetup(s, b);
  } else if (b.stage === 'setup') {
    for (const o of [b.attacker, b.defender]) {
      if (b.stage !== 'setup' || b.setupDone.includes(o)) continue;
      const force = b.force[o].map((id) => s.units[id]).filter(Boolean).map((u) => ({ id: u.id, type: u.type }));
      battleSetup(s, actorFor(s, b, o), b.id, autoPlacement(force, o === b.attacker ? 'A' : 'D'));
    }
  } else {
    const who = actorFor(s, b, sideOwner(b, b.turn));
    if (b.generalFollowUp?.side === b.turn) battleSkipFollowUp(s, who, b.id); else battlePass(s, who, b.id);
  }
  return true;
}

/** Planning timer, from the server tick: starts the clock on a new round, and when it runs out plays the round with the orders that are in. */
export function wegoTick(s: GameState, now: number): boolean {
  let changed = false;
  for (const b of [...s.battles]) {
    if (!b.wego || b.stage !== 'fight') { changed = stageTick(s, b, now) || changed; continue; }
    if (b.result || b.wego.result) continue;
    // every side's orders are in from the AI: play after a pause long enough to watch the last round
    if (b.wegoReady?.includes(b.attacker) && b.wegoReady.includes(b.defender)) {
      if (!b.wegoAutoAt) { b.wegoAutoAt = now + WEGO_AUTO_S * 1000; changed = true; }
      else if (now >= b.wegoAutoAt) { playWegoRound(s, b); changed = true; }
      continue;
    }
    if (!b.wegoDue) { b.wegoDue = now + ((b.wego.round > 1 ? WEGO_WATCH_S : OPEN_S) + planSeconds(s, b)) * 1000; changed = true; continue; }
    if (now < b.wegoDue) continue;
    for (const o of [b.attacker, b.defender]) if (!b.wegoReady!.includes(o)) b.log.push(`${s.players.find((p) => p.id === o)?.name ?? o} ran out of time: standing orders carry on.`);
    playWegoRound(s, b);
    changed = true;
  }
  return changed;
}

function playWegoRound(s: GameState, b: Battle) {
  b.wegoReady = [];
  b.wegoDue = undefined;
  b.wegoAutoAt = undefined;
  const w = b.wego!;
  const before = w.log.length;
  applyTasks(w);
  runRound(w);
  for (const l of w.log.slice(before)) b.log.push(l);
  shoot(s, b);
  if (!w.result) { independentOrders(s, b); return; }
  const left = survivors(w);
  let lost = 0;
  for (const [id, str] of Object.entries(left)) if (str === 0 && s.units[id]) { removeUnit(s, id, 'destroyed in battle'); lost++; }
  for (const o of [b.attacker, b.defender]) b.force[o] = (b.force[o] ?? []).filter((id) => s.units[id]);
  if (lost) log(s, `Battle of ${TILES[b.tile].name}: ${lost} units destroyed.`);
  finishBattle(s, b, w.result.winner, w.result.reason);
}

export function requiredPlacements(b: Battle, owner: string) {
  return Math.min(MAX_TACTICAL_PIECES, b.force[owner]?.length ?? 0);
}

export function battleSetup(s: GameState, pid: string, battleId: string, placement: Record<string, [number, number]>) {
  const b = getBattle(s, battleId);
  check(b.stage === 'setup', 'Battle is not in setup');
  const owner = [b.attacker, b.defender].find((o) => actorFor(s, b, o) === pid && !b.setupDone.includes(o));
  check(owner, 'You have no side to set up here');
  const side: Side = owner === b.attacker ? 'A' : 'D';
  const rows = sideRows(side);
  const force = new Set(b.force[owner]);
  const used = new Set<number>();
  const entries = Object.entries(placement);
  check(entries.length === requiredPlacements(b, owner), `Place exactly ${requiredPlacements(b, owner)} units`);
  for (const [id, [r, c]] of entries) {
    check(force.has(id), 'Unit is not part of this battle');
    check(rows.includes(r) && c >= 0 && c < 8, 'Units go on your half of the board');
    check(!used.has(r * 8 + c), 'Two units on one square');
    used.add(r * 8 + c);
  }
  b.setup[owner] = placement;
  b.setupDone.push(owner);
  if (b.setupDone.includes(b.attacker) && b.setupDone.includes(b.defender)) beginFight(s, b);
}

function beginFight(s: GameState, b: Battle) {
  b.stage = 'fight';
  for (const owner of [b.attacker, b.defender]) {
    const side: Side = owner === b.attacker ? 'A' : 'D';
    const placed = b.setup[owner];
    for (const [id, [r, c]] of Object.entries(placed)) {
      const u = s.units[id];
      if (u) b.pieces.push({ id, type: u.type, side, owner, r, c, ...(side === 'D' && isShielded(u) ? { shield: true } : {}) });
    }
    b.reserves[owner] = b.force[owner].filter((id) => !placed[id]);
  }
  const ex = battleExposure(s, b);
  b.exposure = ex.kind;
  b.surpriseMoves = ex.kind === 'rear' ? 2 : ex.kind === 'flank' ? 1 : 0;
  logExposure(s, b, ex.kind);
  b.turn = b.mountain ? 'D' : 'A';
  b.movesLeft = movesFor(b, b.turn);
  b.log.push(b.mountain ? 'Mountain battle: defender moves first.' : 'Attacker moves first.');
  if (ex.kind !== 'front') b.log.push(ex.kind === 'rear' ? 'Rear attack! The attacker gets 2 extra moves on its first turn.' : 'Flank attack! The attacker gets 1 extra move on its first turn.');
  const dug = b.pieces.filter((p) => p.shield).length;
  shoot(s, b);
  if (dug) b.log.push(`${dug} defending unit${dug > 1 ? 's are' : ' is'} dug in and will survive the first hit.`);
}

function movesFor(b: Battle, side: Side) {
  if (side === 'A' && b.surpriseMoves) {
    const n = 1 + b.surpriseMoves;
    b.surpriseMoves = 0;
    b.bonusReason = `${b.exposure} attack: ${n} moves`;
    return n;
  }
  const opp = b.pieces.filter((p) => p.side !== side).length;
  if (opp === 1) { b.bonusReason = 'single piece: two moves'; return 2; }
  b.bonusReason = undefined;
  return 1;
}

// ---------- Fight ----------
function actorSide(s: GameState, b: Battle, pid: string): Side {
  check(b.stage === 'fight', 'Battle is not being fought');
  const owner = sideOwner(b, b.turn);
  check(actorFor(s, b, owner) === pid, 'Not your move in this battle');
  return b.turn;
}

export function battleMove(s: GameState, pid: string, battleId: string, mv: TMove) {
  const b = getBattle(s, battleId);
  const side = actorSide(s, b, pid);
  const followUp = b.generalFollowUp?.side === side ? b.generalFollowUp : undefined;
  const circle = !followUp && inGeneralCircle(b, side, mv.pieceId) ? generalCircle(b, side, mv.pieceId) : [];
  let kills: string[];
  try { kills = applyTMove(b, mv); } catch { fail('Illegal move'); }
  const piece = b.pieces.find((p) => p.id === mv.pieceId);
  const label = piece ? UNITS[piece.type].name : 'unit';
  b.log.push(`${nameOf(s, sideOwner(b, side))}: ${label} → ${'abcdefgh'[mv.to[1]]}${mv.to[0] + 1}${kills.length ? ` (destroyed ${kills.length})` : ''}${b.lastShieldHit ? ' — the target held its positions' : ''}`);
  for (const k of kills) removeUnit(s, k, 'its general was killed in battle');
  // cascading deaths (aircraft on sunk carriers, troops on downed planes)
  b.pieces = b.pieces.filter((p) => s.units[p.id]);
  for (const o of Object.keys(b.reserves)) b.reserves[o] = b.reserves[o].filter((id) => s.units[id]);
  b.consecutivePasses = 0;
  shoot(s, b);
  if (checkBoardEnd(s, b)) return;
  if (followUp) { b.generalFollowUp = undefined; consumeMove(s, b); return; }
  if (circle.length && b.pieces.some((p) => p.side === side && p.type === 'general')) {
    const alive = circle.filter((id) => b.pieces.some((p) => p.id === id));
    if (alive.length && allLegalMoves({ ...b, generalFollowUp: { side, allowed: alive } }, side).length) {
      b.generalFollowUp = { side, allowed: alive };
      return;
    }
  }
  consumeMove(s, b);
}

export function battleSkipFollowUp(s: GameState, pid: string, battleId: string) {
  const b = getBattle(s, battleId);
  actorSide(s, b, pid);
  check(b.generalFollowUp, 'No general follow-up pending');
  b.generalFollowUp = undefined;
  consumeMove(s, b);
}

function consumeMove(s: GameState, b: Battle) {
  b.movesLeft--;
  if (b.movesLeft > 0) return;
  if (b.retreating) { finishRetreat(s, b); return; }
  b.turn = other(b.turn);
  b.movesLeft = movesFor(b, b.turn);
}

export function battlePass(s: GameState, pid: string, battleId: string) {
  const b = getBattle(s, battleId);
  actorSide(s, b, pid);
  b.generalFollowUp = undefined;
  b.log.push(`${nameOf(s, sideOwner(b, b.turn))} passes.`);
  if (b.retreating) { consumeMove(s, b); return; }
  b.consecutivePasses++;
  if (b.consecutivePasses >= 4) { finishBattle(s, b, 'D', 'both sides passed twice — attacker withdraws'); return; }
  b.movesLeft = 1;
  consumeMove(s, b);
}

export function retreatTile(s: GameState, b: Battle, owner: string): number | null {
  if (b.domain === 'air') return b.tile;
  const units = unitsAt(s, b.tile, owner);
  const needLand = b.domain === 'land';
  const candidates = TILES[b.tile].neighbors.filter((n) => (needLand ? isLand(n) : isSea(n)) && isFriendlyTile(s, n, owner));
  if (!candidates.length) return null;
  // prefer the tile most units came from
  const counts = new Map<number, number>();
  for (const u of units) if (u.enteredFrom !== undefined && candidates.includes(u.enteredFrom)) counts.set(u.enteredFrom, (counts.get(u.enteredFrom) ?? 0) + 1);
  const best = [...counts.entries()].sort((a, c) => c[1] - a[1])[0];
  return best ? best[0] : candidates[0];
}

export function battleRetreat(s: GameState, pid: string, battleId: string) {
  const b = getBattle(s, battleId);
  const side = actorSide(s, b, pid);
  check(!b.retreating, 'A retreat is already underway');
  if (side === 'A') check(!b.noAttackerRetreat && b.domain !== 'air', 'The attacker cannot retreat from a paratrooper or air battle');
  check(retreatTile(s, b, sideOwner(b, side)) !== null, 'No friendly or empty tile to retreat to');
  b.generalFollowUp = undefined;
  b.retreating = side;
  b.turn = other(side);
  b.movesLeft = 3;
  b.log.push(`${nameOf(s, sideOwner(b, side))} retreats! ${nameOf(s, sideOwner(b, other(side)))} gets three moves.`);
}

function finishRetreat(s: GameState, b: Battle) {
  const loser = b.retreating!;
  finishBattle(s, b, other(loser), `${nameOf(s, sideOwner(b, loser))} retreated`);
}

function checkBoardEnd(s: GameState, b: Battle): boolean {
  const a = b.pieces.some((p) => p.side === 'A');
  const d = b.pieces.some((p) => p.side === 'D');
  if (a && d) return false;
  if (b.retreating && (a || d)) {
    // retreating side wiped out during the free moves: still resolves as a retreat
    finishBattle(s, b, other(b.retreating), 'retreating army destroyed');
    return true;
  }
  finishBattle(s, b, a ? 'A' : 'D', a ? 'defender eliminated' : d ? 'attacker eliminated' : 'mutual annihilation');
  return true;
}

function finishBattle(s: GameState, b: Battle, winnerSide: Side, reason: string) {
  const winner = sideOwner(b, winnerSide);
  const loser = sideOwner(b, other(winnerSide));
  b.result = { winner, loser, reason };
  lastShot(s, b, winner, reason);
  // the war record counts battles between nations (not against independent states)
  const ps = [winner, loser].map((id) => s.players.find((x) => x.id === id));
  if (ps.every((q) => q && !q.isIndependent)) ps.forEach((q, i) => { q!.record ??= { won: 0, lost: 0 }; q!.record[i ? 'lost' : 'won']++; q!.record.last = [...(q!.record.last ?? []), i ? 0 : 1].slice(-MIL_BATTLES); });
  // lent units go home with the result (their losses were applied when the battle ended)
  for (const x of b.support ?? []) if (s.units[x.id]) { s.units[x.id].battle = undefined; s.units[x.id].fought = true; }
  b.support = undefined;
  b.log.push(`Result: ${nameOf(s, winner)} wins (${reason}).`);
  log(s, `Battle of ${TILES[b.tile].name}: ${nameOf(s, winner)} defeats ${nameOf(s, loser)} — ${reason}.`);
  if (b.defender === winner) deed(s, winner, 'held');
  news(s, { kind: 'battle', a: winner, b: loser, tile: b.tile, tone: 1, tag: b.domain === 'air' ? 'air' : b.attacker === winner ? 'attack' : 'defence' });
  for (const o of [winner, loser]) for (const id of b.force[o] ?? []) if (s.units[id]) s.units[id].fought = true;

  if (b.domain === 'land') scar(s, b.tile, 0.375);   // the town they fought for
  if (b.domain === 'air') {
    if (b.raid && winner === b.raid.owner) executeRaid(s, b.tile, b.raid.owner, b.raid.target, b.raid.victim, b.wego && new Set(b.wego.units.filter((u) => u.through).map((u) => u.id)));
  } else {
    const lp = getPlayer(s, loser);
    if (lp.isIndependent && b.tile !== lp.indepHome) lp.indepLostOutside = true;
    // losing side leaves the tile as one mass
    const dest = retreatTile(s, b, loser);
    const leaving = unitsAt(s, b.tile, loser).filter((u) => !u.raid);
    if (dest === null) {
      for (const u of leaving) removeUnit(s, u.id, 'its general was trapped');
      if (leaving.length) log(s, `${nameOf(s, loser)} had nowhere to retreat and lost ${leaving.length} units.`);
    } else {
      for (const u of leaving) {
        u.tile = dest;
        u.battle = undefined;
        for (const n of Object.values(s.nukes)) if (n.onSub === u.id) n.tile = dest;
      }
      if (leaving.length) log(s, `${nameOf(s, loser)} retreated ${leaving.length} units to ${TILES[dest].name}.`);
    }
    // multi-nation: winner faces the next combatant in the pool
    if (b.pool.length) {
      const next = b.pool.shift()!;
      b.attacker = next;
      b.defender = winner;
      b.stage = 'peace';
      b.peaceVotes = [];
      b.mountain = false;
      b.paratrooper = false;
      b.noAttackerRetreat = false;
      b.controller = {};
      if ([b.attacker, b.defender].some((o) => getPlayer(s, o).isIndependent)) startSetup(s, b);
      checkVictory(s);
      return;
    }
  }
  b.stage = 'done';
  for (const u of Object.values(s.units)) if (u.battle === b.id) u.battle = undefined;
  if (checkVictory(s)) return;
  maybeFinishCombat(s);
}

// ---------- Strategic bombing ----------
function resolveRaids(s: GameState) {
  const usedInterceptors = new Set<string>();
  for (const raid of s.raids) {
    const { tile, owner } = raid;
    const raiders = unitsAt(s, tile, owner).filter((u) => u.raid);
    const bombers = raiders.filter((u) => u.type === 'bomber');
    const escorts = raiders.filter((u) => u.type === 'fighter');
    if (!bombers.length) continue;
    const victims = unfriendlyOwners(s, tile, owner).filter((o) => (s.tiles[tile].cities[o] ?? 0) > 0)
      .sort((a, c) => (s.tiles[tile].cities[c] ?? 0) - (s.tiles[tile].cities[a] ?? 0));
    const victim = victims[0];
    if (!victim) continue;
    rememberAttack(s, owner, victim);
    // interceptors: victims' fighters within one tile of the target
    const interceptors = Object.values(s.units).filter((u) => u.type === 'fighter' && victims.includes(u.owner)
      && !u.battle && !u.raid && !usedInterceptors.has(u.id) && hexDistance(u.tile, tile, 1) <= 1);
    interceptors.forEach((u) => usedInterceptors.add(u.id));
    if (interceptors.length && escorts.length) {
      const defender = interceptors[0].owner;
      const b = newBattle(s, tile, 'air', owner, defender);
      b.force = { [owner]: raiders.map((u) => u.id), [defender]: interceptors.filter((u) => u.owner === defender).map((u) => u.id) };
      b.noAttackerRetreat = true;
      b.raid = { owner, target: raid.target, victim };
      s.battles.push(b);
      for (const u of [...raiders, ...interceptors]) u.battle = b.id;
      log(s, `Escorted raid over ${TILES[tile].name}: air battle against ${nameOf(s, defender)}'s interceptors.`);
      startSetup(s, b);
      continue;
    }
    const shot = Math.min(interceptors.length, bombers.length);
    for (const bm of shuffle(s, bombers).slice(0, shot)) removeUnit(s, bm.id);
    for (const f of interceptors) f.fought = true;
    if (shot) log(s, `${nameOf(s, victim)}'s fighters shot down ${shot} bombers over ${TILES[tile].name}.`);
    executeRaid(s, tile, owner, raid.target, victim);
  }
}

function executeRaid(s: GameState, tile: number, owner: string, target: RaidTarget, victim: string, through?: Set<string>) {
  const bombers = unitsAt(s, tile, owner).filter((u) => u.raid && u.type === 'bomber' && (!through || through.has(u.id)));   // those that fought their way to the target
  if (!bombers.length) return;
  const ts = s.tiles[tile];
  // the farther they flew, the fewer bombs they brought (at least the chance of one)
  const bombs = bombers.reduce((a, u) => a + payload(u.type, u.moveUsed), 0), sure = Math.floor(bombs + 1e-6), part = bombs - sure;
  const n = sure + (part > 1e-6 && rand(s) < part ? 1 : 0);
  const who = nameOf(s, owner), where = TILES[tile].name;
  const hit = (what: string, k: number) => log(s, `${who}'s bombers destroyed ${k} ${what} in ${where}.`);
  if (n === 0 && target !== 'dev') log(s, `${who}'s bombers came from too far with too few bombs and missed their target in ${where}.`);
  else if (target === 'enrichment' && ts.enrichment > 0) { const k = Math.min(n, ts.enrichment); ts.enrichment -= k; hit('enrichment center(s)', k); }
  else if ((target === 'oil' || target === 'iron' || target === 'grain') && ts.sources[target as SourceKey] > 0) {
    const k = Math.min(n, ts.sources[target as SourceKey]); ts.sources[target as SourceKey] -= k;
    hit(target === 'oil' ? 'oil well(s)' : target === 'iron' ? 'iron mine(s)' : 'farmland(s)', k);
  } else if (target === 'airbase' && (ts.airbases?.[victim] ?? 0) > 0) {
    const k = Math.min(n, ts.airbases![victim]); ts.airbases![victim] -= k; hit(`of ${nameOf(s, victim)}'s airbase(s)`, k);
  } else if (target === 'radar' && (ts.radars ?? []).some((r) => r.owner === victim)) {
    let k = 0;
    ts.radars = ts.radars!.filter((r) => { if (r.owner === victim && k < n) { k++; return false; } return true; });
    hit(`of ${nameOf(s, victim)}'s radar(s)`, k);
  } else if (target === 'pad' && getPlayer(s, victim).space?.pad === tile) {
    delete getPlayer(s, victim).space!.pad;
    log(s, `${who}'s bombers destroyed the launch pad of ${nameOf(s, victim)} in ${where}.`);
  } else if (target === 'bunker' && (ts.bunkers[victim] ?? 0) > 0) {
    const k = Math.min(n, ts.bunkers[victim]); ts.bunkers[victim] -= k; hit(`of ${nameOf(s, victim)}'s bunker(s)`, k);
  } else {
    const cap = 2 * (ts.cities[victim] ?? 0);
    const loss = Math.min(cap, Math.round(bombs * 8));
    getPlayer(s, victim).pendingDevLoss += loss;
    scar(s, tile, 0.25 + 0.375 * (cap ? loss / cap : 0));
    log(s, `${who}'s bombers struck ${where}: ${nameOf(s, victim)} loses ${loss} money next turn.`);
  }
  if (n > 0 && target !== 'dev') scar(s, tile, 0.125);
  for (const u of bombers) u.fought = true;
}
