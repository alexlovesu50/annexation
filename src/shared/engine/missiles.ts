// Ballistic missiles: short (SRBM), medium (MRBM), intermediate (IRBM) range and intercontinental (ICBM).
// Researched in the weapons tree, built on your city territories in the purchasing step and fired during
// your military turn at enemy troops or facilities in range. SAM batteries and Aegis SM-3 can intercept them.
// Each carries a conventional or a nuclear warhead. Armed with a nuclear one it is kept in `s.nukes` (see nukes.ts).
import { SAM_NAME, SAM_SALVOS, SAM_SHIELD, SAM_VS_MISSILE, UNITS, WARHEAD_COST, WARHEAD_TESTS } from '../data';
import { TILES, hexDistance, isLand, isSea } from '../map';
import { rand } from '../rng';
import type { GameState, Interceptor, Missile, MissileAim, MissileKind, Player, RaidTarget, Unit, Warhead } from '../types';
import { TECH_BY_ID, has, type TechId } from '../tech';
import { missileDefense } from './airdefense';
import { check, cityOwners, getPlayer, log, nameOf, newId, ownCities, pay, removeUnit, systemChat, unfriendlyOwners, unitsAt, withinCapitalReach } from './helpers';
import { checkNeutral, rememberAttack } from './paths';
import { checkNotBound } from './treaties';
import { adjustRelation, inForce } from './worldrules';
import { flight, news, soleCityOwner } from './helpers';
import { irradiated, jammed } from './blast';
import { scar } from './scars';
import { warheadReady } from './warhead';

export const MISSILES: Record<MissileKind, { name: string; range: number; tech: TechId; cost: { dev: number; iron: number; oil: number }; kills: number; devHit: number }> = {
  SRBM: { name: 'Short-range ballistic missile', range: 3, tech: 'srbm', cost: { dev: 6, iron: 2, oil: 1 }, kills: 1, devHit: 4 },
  MRBM: { name: 'Medium-range ballistic missile', range: 5, tech: 'mrbm', cost: { dev: 9, iron: 2, oil: 2 }, kills: 1, devHit: 5 },
  IRBM: { name: 'Intermediate-range ballistic missile', range: 8, tech: 'irbm', cost: { dev: 12, iron: 3, oil: 2 }, kills: 2, devHit: 6 },
  ICBM: { name: 'Intercontinental ballistic missile', range: 99, tech: 'icbm', cost: { dev: 22, iron: 5, oil: 3 }, kills: 2, devHit: 8 },
};
export const MISSILE_KINDS = Object.keys(MISSILES) as MissileKind[];
export const MISSILE_STOCK_MAX = 12;   // a nation's whole arsenal
export const MISSILES_PER_TILE = 4;

export const missilesOf = (s: GameState, pid: string) => Object.values(s.missiles ?? {}).filter((m) => m.owner === pid);
export const canBuildMissile = (s: GameState, pid: string, kind: MissileKind) => has(getPlayer(s, pid), MISSILES[kind].tech);
export const missileRange = (kind: MissileKind) => MISSILES[kind].range;
export const inMissileRange = (m: Missile, target: number) => hexDistance(m.tile, target, MISSILES[m.kind].range) <= MISSILES[m.kind].range;

export function buyMissile(s: GameState, pid: string, tile: number, kind: MissileKind, warhead: Warhead = 'conventional') {
  check(s.phase === 'econ_purchase', 'Build missiles in the purchasing step');
  check(MISSILES[kind], 'Unknown missile');
  const p = getPlayer(s, pid);
  check(has(p, MISSILES[kind].tech), `Research ${TECH_BY_ID[MISSILES[kind].tech].name} first`);
  if (warhead === 'nuclear') return buyNuclear(s, p, tile, kind);
  check(isLand(tile) && ownCities(s, tile, pid) > 0, 'Missiles are based on a territory with your city');
  check(withinCapitalReach(s, p, tile), 'Out of reach of your floating capital');
  check(!irradiated(s, tile), 'Radiation: nothing can be built here yet');
  roomFor(s, pid, tile);
  pay(p, MISSILES[kind].cost, `a ${kind}`);
  const id = newId(s, 'm');
  (s.missiles ??= {})[id] = { id, owner: pid, kind, tile };
  log(s, `${p.name} built an ${kind} in ${TILES[tile].name}.`);
}

function roomFor(s: GameState, pid: string, tile: number) {
  check(missilesOf(s, pid).length < MISSILE_STOCK_MAX, `At most ${MISSILE_STOCK_MAX} missiles in stock`);
  check(missilesOf(s, pid).filter((m) => m.tile === tile).length < MISSILES_PER_TILE, `At most ${MISSILES_PER_TILE} missiles on one territory`);
}

/** Why this nation cannot fit a nuclear warhead to this missile now, or null. */
export function noWarhead(s: GameState, p: Player, kind: MissileKind): string | null {
  if (inForce(s, 'nuclear_test_ban')) return 'The Non-Proliferation Treaty forbids new nuclear weapons and enrichment';
  if (!p.hasEnrichTech) return 'Requires Enrichment Technology';
  if (!warheadReady(p, kind)) return `Needs ${WARHEAD_TESTS[kind]} successful nuclear tests for an ${kind} warhead`;
  let centers = 0;
  for (let t = 0; t < s.tiles.length; t++) if (soleCityOwner(s, t) === p.id) centers += s.tiles[t].enrichment;
  return centers >= 2 ? null : 'Requires two uranium enrichment centers';
}
const both = (a: { dev: number; iron: number; oil: number }) => ({ ...a, dev: a.dev + WARHEAD_COST.dev, uranium: WARHEAD_COST.uranium });
export const nuclearCost = (kind: MissileKind) => both(MISSILES[kind].cost);

/** A missile with a nuclear warhead: on a territory with your city, or aboard your submarine beside your coast. */
function buyNuclear(s: GameState, p: Player, tile: number, kind: MissileKind) {
  const no = noWarhead(s, p, kind);
  check(!no, no ?? '');
  let onSub: string | undefined;
  if (isSea(tile)) {
    const sub = unitsAt(s, tile, p.id).find((u) => u.type === 'submarine' && !Object.values(s.nukes).some((n) => n.onSub === u.id));
    check(sub, 'Sea-based nukes need one of your submarines (without a nuke) in that tile');
    check(TILES[tile].neighbors.some((n) => ownCities(s, n, p.id) > 0), 'Submarine must be adjacent to your cities');
    onSub = sub!.id;
  } else {
    check(ownCities(s, tile, p.id) > 0, 'Land-based nukes go on a tile with your city');
    check(withinCapitalReach(s, p, tile), 'Out of reach of your floating capital');
    check(!irradiated(s, tile), 'Radiation: nothing can be built here yet');
  }
  pay(p, nuclearCost(kind), 'a nuclear weapon');
  const id = newId(s, 'n');
  s.nukes[id] = { id, owner: p.id, kind, tile, onSub };
  log(s, `${p.name} built a nuclear weapon (${kind}).`);
}

/** Purchasing step: swap the warhead of a missile. Taking a nuclear one off gives its uranium back. */
export function armMissile(s: GameState, pid: string, id: string, warhead: Warhead) {
  check(s.phase === 'econ_purchase', 'Warheads are changed in the purchasing step');
  const p = getPlayer(s, pid);
  if (warhead === 'nuclear') {
    const m = s.missiles?.[id];
    check(m && m.owner === pid, 'Choose one of your missiles');
    const no = noWarhead(s, p, m!.kind);
    check(!no, no ?? '');
    pay(p, WARHEAD_COST, 'a nuclear warhead');
    delete s.missiles![id];
    s.nukes[id] = { id, owner: pid, kind: m!.kind, tile: m!.tile };
  } else {
    const n = s.nukes[id];
    check(n && n.owner === pid && !n.launched, 'Choose one of your missiles');
    check(!n.onSub, 'Bring the missile ashore first');
    roomFor(s, pid, n.tile);
    delete s.nukes[id];
    (s.missiles ??= {})[id] = { id, owner: pid, kind: n.kind, tile: n.tile };
    p.res.uranium += WARHEAD_COST.uranium;
  }
  log(s, `${p.name} fitted a ${warhead} warhead to an ${(s.nukes[id] ?? s.missiles![id]).kind}.`);
}

/** Who can be struck on a tile: unfriendly nations with units (or, for facilities and money, cities) there. */
export function missileVictims(s: GameState, pid: string, target: number) {
  return unfriendlyOwners(s, target, pid).filter((o) => !getPlayer(s, o).isIndependent || unitsAt(s, target, o).length > 0);
}

function canFire(s: GameState, pid: string) {
  if (s.phase === 'mil_move') return !getPlayer(s, pid).ready;
  return s.phase === 'mil_noncombat';
}

/** Chance of one salvo of this nation's batteries against a missile; 0 when they cannot reach it. */
export function samVsMissile(p: Player, kind: MissileKind) {
  const base = SAM_VS_MISSILE[kind][p.tech?.sam ?? 0] ?? 0;
  if (!base || (kind === 'ICBM' && !has(p, 'hit_to_kill'))) return 0;
  return base + (has(p, 'guided_missiles') ? 0.1 : 0);
}
/** SAM batteries of the nations under attack try to hit the incoming missile: the two nearest within reach, one salvo each.
 *  A nuclear warhead comes in too fast for anything but THAAD. */
export function samIntercept(s: GameState, victims: string[], target: number, kind: MissileKind, nuclear = false, shots: Interceptor[] = []): boolean {
  const far = (u: Unit) => hexDistance(u.tile, target, 3);
  const sams = Object.values(s.units).filter((u) => {
    if (u.type !== 'sam' || !victims.includes(u.owner) || u.battle || (u.salvos ?? SAM_SALVOS) <= 0 || jammed(s, u.tile)) return false;
    const p = getPlayer(s, u.owner), tier = p.tech?.sam ?? 0;
    return (!nuclear || tier >= 3) && far(u) <= (SAM_SHIELD[tier] ?? 0) && samVsMissile(p, kind) > 0;
  }).sort((a, b) => samVsMissile(getPlayer(s, b.owner), kind) - samVsMissile(getPlayer(s, a.owner), kind) || far(a) - far(b)).slice(0, 2);
  for (const sam of sams) {
    const p = getPlayer(s, sam.owner), pk = samVsMissile(p, kind), what = `${SAM_NAME[p.tech?.sam ?? 1]} battery`, missile = `an incoming ${nuclear ? 'nuclear ' : ''}${kind} over ${TILES[target].name}`;
    sam.salvos = (sam.salvos ?? SAM_SALVOS) - 1;
    const hit = rand(s) < pk;
    shots.push({ from: sam.tile, by: sam.owner, hit });
    if (hit) {
      const text = `🛡 ${p.name}'s ${what} shot down ${missile}.`;
      log(s, text); if (nuclear) systemChat(s, text);
      return true;
    }
    log(s, `${p.name}'s ${what} missed ${missile} (${Math.round(pk * 100)}%).`);
  }
  return false;
}
/** Nations with something to lose where a nuclear missile comes down, other than the one that fired it. */
export const underAttack = (s: GameState, by: string, target: number) => [...new Set([...cityOwners(s, target), ...unitsAt(s, target).map((u) => u.owner)])].filter((o) => o !== by);

const worth = (u: Unit) => UNITS[u.type].cost.dev ?? 0;

export function fireMissile(s: GameState, pid: string, missileId: string, target: number, aim: MissileAim, victimId?: string) {
  check(!s.icbm, 'A nuclear exchange is underway');
  check(canFire(s, pid), 'Missiles are fired in the Move and Regroup steps, before you are ready');
  const m = s.missiles?.[missileId];
  check(m && m.owner === pid, 'Choose one of your missiles');
  check(TILES[target], 'Bad target');
  check(inMissileRange(m!, target), `${m!.kind} range is ${MISSILES[m!.kind].range} territories`);
  check(!jammed(s, m!.tile), 'The pulse has knocked out the launchers here');
  checkNotBound(s, pid, target);
  checkNeutral(s, pid, target);
  const victims = missileVictims(s, pid, target);
  const victim = victimId && victims.includes(victimId) ? victimId : victims[0];
  check(victim, 'No enemy there to strike');
  const kind = m!.kind, from = m!.tile, me = nameOf(s, pid), them = nameOf(s, victim!), where = TILES[target].name;
  delete s.missiles![missileId];
  adjustRelation(s, victim!, pid, -10, 'attack');
  rememberAttack(s, pid, victim!);
  const shots: Interceptor[] = [], ev = flight(s, { from, to: target, owner: pid, victim: victim!, kind, result: '', shots });
  systemChat(s, `🚀 ${me} fired an ${kind} at ${where} (${them}).`);
  if (missileDefense(s, pid, from, target, `an ${kind}`, shots) || samIntercept(s, [victim!], target, kind, false, shots)) { ev.result = 'intercepted'; return; }
  const spec = MISSILES[kind];
  const ts = s.tiles[target];
  if (aim === 'units') {
    scar(s, target, 0.125);
    const hit = unitsAt(s, target, victim!).filter((u) => u.type !== 'submarine').sort((a, b) => worth(b) - worth(a)).slice(0, spec.kills);
    for (const u of hit) removeUnit(s, u.id, `struck by an ${kind}`);
    ev.result = hit.length ? hit.map((u) => UNITS[u.type].name).join(', ') : 'no units';
    log(s, `🚀 ${me}'s ${kind} struck ${where}: ${hit.length ? `${them} lost ${ev.result}` : 'it hit nothing'}.`);
  } else {
    scar(s, target, aim === 'dev' ? 0.375 : 0.125);
    ev.result = strikeFacility(s, target, victim!, aim as RaidTarget, spec.devHit);
    log(s, `🚀 ${me}'s ${kind} struck ${where}: ${ev.result}.`);
  }
  news(s, { kind: 'battle', a: pid, b: victim!, tile: target, tone: 1, tag: 'attack' });
  void ts;
}

/** One facility destroyed (or money lost), like a bomber raid with a single aircraft. */
function strikeFacility(s: GameState, tile: number, victim: string, target: RaidTarget, devHit: number): string {
  const ts = s.tiles[tile];
  const them = nameOf(s, victim);
  if (target === 'enrichment' && ts.enrichment > 0) { ts.enrichment--; return 'an enrichment center destroyed'; }
  if ((target === 'oil' || target === 'iron' || target === 'grain') && ts.sources[target] > 0) { ts.sources[target]--; return `${target === 'oil' ? 'an oil well' : target === 'iron' ? 'an iron mine' : 'farmland'} destroyed`; }
  if (target === 'airbase' && (ts.airbases?.[victim] ?? 0) > 0) { ts.airbases![victim]--; return `${them}'s airbase destroyed`; }
  if (target === 'radar' && (ts.radars ?? []).some((r) => r.owner === victim)) { const i = ts.radars!.findIndex((r) => r.owner === victim); ts.radars!.splice(i, 1); return `${them}'s radar destroyed`; }
  if (target === 'pad' && getPlayer(s, victim).space?.pad === tile) { delete getPlayer(s, victim).space!.pad; return `${them}'s launch pad destroyed`; }
  if (target === 'bunker' && (ts.bunkers[victim] ?? 0) > 0) { ts.bunkers[victim]--; return `${them}'s bunker destroyed`; }
  const loss = Math.min(2 * (ts.cities[victim] ?? 0), devHit);
  getPlayer(s, victim).pendingDevLoss += loss;
  return loss ? `${them} loses ${loss} money next turn` : 'it hit nothing';
}

/** Start of the military phase: missiles on a territory their owner no longer holds are lost. */
export function syncMissiles(s: GameState) {
  for (const m of Object.values(s.missiles ?? {})) {
    if (ownCities(s, m.tile, m.owner) > 0) continue;
    delete s.missiles![m.id];
    log(s, `${nameOf(s, m.owner)} lost an ${m.kind} in ${TILES[m.tile].name}.`);
  }
}
