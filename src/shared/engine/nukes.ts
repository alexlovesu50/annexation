// Nuclear weapons, Manual 6.4.0 §VI: missiles that carry a nuclear warhead.
import { BUNKER_CAPACITY, ICBM_STEP, NUKE_USE_ANGER, UNITS } from '../data';
import { missileDefense } from './airdefense';
import { TILES, hexDistance, isLand, isSea } from '../map';
import type { GameState, Interceptor, Nuke, Unit } from '../types';
import {
  activeHumans, check, cityOwners, domainOf, flight, getPlayer, log, nameOf, news, removeUnit, systemChat, unfriendlyOwners, unitsAt,
} from './helpers';
import { checkVictory } from './victory';
import { recordStrike, nuclearViolation, worldOf } from './assembly';
import { jammed, spreadBlast } from './blast';
import { MISSILES, samIntercept, underAttack } from './missiles';
import { adjustRelation } from './worldrules';

function canFire(s: GameState, pid: string) {
  if (s.phase === 'mil_move') return !getPlayer(s, pid).ready;
  return s.phase === 'mil_noncombat';
}

/** Every kind but the ICBM flies straight to its target. */
export function launchNuke(s: GameState, pid: string, nukeId: string, target: number) {
  check(!s.icbm, 'An ICBM exchange is underway');
  check(canFire(s, pid), 'Nuclear weapons are fired in the Move and Regroup steps, before you are ready');
  const n = s.nukes[nukeId];
  check(n && n.owner === pid && n.kind !== 'ICBM' && !n.launched, 'Choose one of your missiles');
  check(n.onSub || !jammed(s, n.tile), 'The pulse has knocked out the launchers here');
  check(TILES[target], 'Bad target');
  const range = MISSILES[n.kind].range;
  check(hexDistance(n.tile, target, range) <= range, `${n.kind} range is ${range} territories`);
  delete s.nukes[nukeId];
  nuclearViolation(s, pid);
  systemChat(s, `☢ ${nameOf(s, pid)} fired a nuclear ${n.kind} at ${TILES[target].name}!`);
  const under = underAttack(s, pid, target), shots: Interceptor[] = [], ev = flight(s, { from: n.tile, to: target, owner: pid, victim: under[0] ?? '', kind: n.kind, result: '', nuclear: true, shots });
  if (missileDefense(s, pid, n.tile, target, undefined, shots) || samIntercept(s, under, target, n.kind, true, shots)) { ev.result = 'intercepted'; return; }
  ev.result = 'detonated';
  detonate(s, target, pid);
  checkVictory(s);
}

export function launchICBMs(s: GameState, pid: string, nukeIds: string[]) {
  check(!s.icbm, 'An ICBM exchange is underway');
  check(canFire(s, pid), 'Nuclear weapons are fired in the Move and Regroup steps, before you are ready');
  check(nukeIds.length > 0, 'Select ICBMs');
  for (const id of nukeIds) {
    const n = s.nukes[id];
    check(n && n.owner === pid && n.kind === 'ICBM' && !n.launched, 'Choose your unlaunched ICBMs');
    check(n.onSub || !jammed(s, n.tile), 'The pulse has knocked out the launchers here');
  }
  // order: launcher, then players to the launcher's left (clockwise)
  const hs = activeHumans(s).map((p) => p.id);
  const i = hs.indexOf(pid);
  const order = [...hs.slice(i), ...hs.slice(0, i)];
  nuclearViolation(s, pid);
  s.icbm = { launcher: pid, order, step: 'respond', cursor: 1, launched: [], origin: {} };
  for (const id of nukeIds) { s.nukes[id].launched = true; s.icbm.launched.push(id); s.icbm.origin[id] = s.nukes[id].tile; ascent(s, s.nukes[id]); }
  systemChat(s, `☢☢ ${nameOf(s, pid)} has launched ${nukeIds.length} ICBM(s)! Other nations may launch in response.`);
  log(s, `${nameOf(s, pid)} launched ${nukeIds.length} ICBMs.`);
  skipIdleResponders(s);
}

const ascent = (s: GameState, n: Nuke) => flight(s, { from: n.tile, to: n.tile, owner: n.owner, victim: '', kind: n.kind, result: '', nuclear: true, leg: 'up' });

function skipIdleResponders(s: GameState) {
  const st = s.icbm!;
  while (st.step === 'respond' && st.cursor < st.order.length) {
    const pid = st.order[st.cursor];
    if (Object.values(s.nukes).some((n) => n.owner === pid && n.kind === 'ICBM' && !n.launched && (n.onSub || !jammed(s, n.tile)))) return;
    st.cursor++;
  }
  if (st.step === 'respond') { st.step = 'move1'; st.cursor = 0; skipIdleMovers(s); }
}

function skipIdleMovers(s: GameState) {
  const st = s.icbm!;
  while (st.cursor < st.order.length) {
    const pid = st.order[st.cursor];
    if (st.launched.some((id) => s.nukes[id]?.owner === pid)) return;
    st.cursor++;
  }
  if (st.step === 'move1') { st.step = 'move2'; st.cursor = 0; skipIdleMovers(s); return; }
  // detonate everything
  const ids = [...st.launched], origin = st.origin;
  s.icbm = null;
  for (const id of ids) {
    const n = s.nukes[id];
    if (!n) continue;
    delete s.nukes[id];
    const under = underAttack(s, n.owner, n.tile), shots: Interceptor[] = [], ev = flight(s, { from: origin[id] ?? n.tile, to: n.tile, owner: n.owner, victim: under[0] ?? '', kind: n.kind, result: '', nuclear: true, leg: 'down', shots });
    if (missileDefense(s, n.owner, origin[id] ?? n.tile, n.tile, undefined, shots) || samIntercept(s, under, n.tile, n.kind, true, shots)) { ev.result = 'intercepted'; continue; }
    ev.result = 'detonated';
    detonate(s, n.tile, n.owner);
  }
  checkVictory(s);
}

export function icbmRespond(s: GameState, pid: string, nukeIds: string[]) {
  const st = s.icbm;
  check(st && st.step === 'respond' && st.order[st.cursor] === pid, 'Not your decision');
  for (const id of nukeIds) {
    const n = s.nukes[id];
    check(n && n.owner === pid && n.kind === 'ICBM' && !n.launched, 'Choose your unlaunched ICBMs');
    check(n.onSub || !jammed(s, n.tile), 'The pulse has knocked out the launchers here');
    n.launched = true;
    st.launched.push(id);
    st.origin[id] = n.tile;
    ascent(s, n);
  }
  if (nukeIds.length) systemChat(s, `☢ ${nameOf(s, pid)} launches ${nukeIds.length} ICBM(s) in response!`);
  st.cursor++;
  skipIdleResponders(s);
}

export function icbmMove(s: GameState, pid: string, moves: Record<string, number>) {
  const st = s.icbm;
  check(st && st.step !== 'respond' && st.order[st.cursor] === pid, 'Not your turn to steer missiles');
  for (const id of st.launched) {
    const n = s.nukes[id];
    if (!n || n.owner !== pid) continue;
    const to = moves[id] ?? n.tile;
    check(TILES[to] && hexDistance(n.tile, to, ICBM_STEP) <= ICBM_STEP, `ICBMs fly ${ICBM_STEP} tiles per step`);
    n.tile = to;
    n.onSub = undefined;
  }
  st.cursor++;
  skipIdleMovers(s);
}

/** Effects of a nuclear explosion (all halves rounded down). */
export function detonate(s: GameState, tile: number, by: string) {
  const w = worldOf(s); w.pollution = Math.min(100, w.pollution + 6);
  const ts = s.tiles[tile];
  condemn(s, tile, by);
  const parts: string[] = [];
  let citiesLost = 0;
  for (const o of cityOwners(s, tile)) { const d = Math.floor(ts.cities[o] / 2); ts.cities[o] -= d; citiesLost += d; }
  if (citiesLost) parts.push(`${citiesLost} cities`);
  if (ts.infra) { ts.infra = Math.floor(ts.infra / 2); parts.push('half the infrastructure'); }
  for (const k of ['grain', 'iron', 'oil'] as const) {
    if (ts.sources[k] > 0) { ts.sources[k]--; parts.push(`${k === 'grain' ? 'a' : 'an'} ${k} source`); break; }
    if (k === 'oil' && ts.enrichment > 0) { ts.enrichment--; parts.push('an enrichment center'); }
  }
  // units: half of each type of each player, except submarines; bunkers protect up to 4 per bunker
  const byOwner = new Map<string, Unit[]>();
  for (const u of unitsAt(s, tile)) { if (!byOwner.has(u.owner)) byOwner.set(u.owner, []); byOwner.get(u.owner)!.push(u); }
  let unitsLost = 0;
  for (const [owner, list] of byOwner) {
    const shelter = (ts.bunkers[owner] ?? 0) * BUNKER_CAPACITY;
    const sorted = [...list].filter((u) => domainOf(u.type) === 'land').sort((a, b) => UNITS[b.type].cost.dev - UNITS[a.type].cost.dev);
    const safe = new Set(sorted.slice(0, shelter).map((u) => u.id));
    const exposed = list.filter((u) => !safe.has(u.id) && u.type !== 'submarine');
    const types = new Map<string, Unit[]>();
    for (const u of exposed) { if (!types.has(u.type)) types.set(u.type, []); types.get(u.type)!.push(u); }
    for (const group of types.values()) {
      for (const u of group.slice(0, Math.floor(group.length / 2))) { if (s.units[u.id]) { removeUnit(s, u.id, 'vaporised by a nuclear blast'); unitsLost++; } }
    }
  }
  if (unitsLost) parts.push(`${unitsLost} units`);
  if (isLand(tile)) {
    const here = Object.values(s.nukes).filter((n) => n.tile === tile && !n.launched);
    for (const n of here.slice(0, Math.floor(here.length / 2))) delete s.nukes[n.id];
  }
  log(s, `☢ Nuclear detonation in ${TILES[tile].name} by ${nameOf(s, by)}: destroyed ${parts.join(', ') || 'nothing but some very warm fish'}.`);
  systemChat(s, `☢ Detonation in ${TILES[tile].name}: ${parts.join(', ') || 'no effect except some very warm fish'}.`);
  const hot = spreadBlast(s, tile);
  const fall = `☢ Radiation covers ${hot} territories around ${TILES[tile].name}, and the pulse kills electronics further out. They must be rebuilt.`;
  log(s, fall); systemChat(s, fall);
}

/** The world turns against whoever uses a nuclear weapon, the nations under the cloud most of all. */
function condemn(s: GameState, tile: number, by: string) {
  const hit = new Set([tile, ...TILES[tile].neighbors].flatMap((t) => [...cityOwners(s, t), ...(t === tile ? unitsAt(s, t).map((u) => u.owner) : [])]));
  for (const o of s.players) if (!o.isIndependent && o.alive && o.id !== by) adjustRelation(s, o.id, by, -(hit.has(o.id) ? NUKE_USE_ANGER.hit : NUKE_USE_ANGER.others), 'nuclear');
  const victim = [...hit].find((o) => o !== by);
  recordStrike(s, by, victim);
  news(s, { kind: 'nuke_strike', a: by, b: victim, tone: -1, tile });
}

export function moveNuke(s: GameState, pid: string, nukeId: string, dest: number, subId?: string) {
  check(s.phase === 'mil_noncombat', 'Nukes move during non-combat movement');
  const n = s.nukes[nukeId];
  check(n && n.owner === pid && !n.launched, 'Not your nuke');
  check(!n.movedNonCombat, 'This nuke already moved this turn');
  check(TILES[n.tile].neighbors.includes(dest), 'Nukes move one adjacent tile');
  if (isSea(dest)) {
    const sub = subId ? s.units[subId] : unitsAt(s, dest, pid).find((u) => u.type === 'submarine' && !Object.values(s.nukes).some((x) => x.onSub === u.id));
    check(sub && sub.owner === pid && sub.type === 'submarine' && sub.tile === dest, 'Sea-based nukes ride one of your submarines');
    check(!Object.values(s.nukes).some((x) => x.onSub === sub.id), 'That submarine already carries a nuke');
    n.onSub = sub.id;
  } else {
    n.onSub = undefined;
  }
  n.tile = dest;
  n.movedNonCombat = true;
}

export function stealNuke(s: GameState, pid: string, nukeId: string) {
  check(s.phase.startsWith('mil_'), 'During the military phase');
  const n = s.nukes[nukeId];
  check(n && n.owner !== pid && isLand(n.tile), 'Not a land-based nuke you can take');
  check(unitsAt(s, n.tile, pid).some((u) => domainOf(u.type) === 'land'), 'You need a land unit on that tile');
  check(unfriendlyOwners(s, n.tile, pid, true).length === 0, 'Unfriendly units guard it');
  const prev = n.owner;
  n.owner = pid;
  log(s, `${nameOf(s, pid)} seized a nuclear weapon from ${nameOf(s, prev)}!`);
}

/** Land missiles belong to whoever alone occupies their tile. */
export function syncNukeOwnership(s: GameState) {
  for (const n of Object.values(s.nukes)) {
    n.movedNonCombat = false;
    if (n.onSub) { const sub = s.units[n.onSub]; if (!sub) { delete s.nukes[n.id]; continue; } n.owner = sub.owner; n.tile = sub.tile; continue; }
    if (!isLand(n.tile)) continue;
    const present = new Set([...cityOwners(s, n.tile), ...unitsAt(s, n.tile).map((u) => u.owner)]);
    if (present.size === 1) {
      const o = [...present][0];
      if (o !== n.owner && !getPlayer(s, o).isIndependent) {
        log(s, `${nameOf(s, o)} took control of a nuclear weapon in ${TILES[n.tile].name}.`);
        n.owner = o;
      }
    }
  }
}
