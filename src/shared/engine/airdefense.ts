// Air defense (realism v2 §2): radar detection along a flight's route, interceptor scrambles,
// SAM salvos and AAA fire. Runs when aircraft fly a combat move; everything is logged with its odds.
import {
  AIRBASE_COST, AIRBASE_SORTIES, ECM_CUT, INTERCEPT_RANGE_KM, MAX_AIRBASES, MAX_RADARS, RADAR_ARC, RADAR_COST,
  RADAR_PD, RADAR_RANGE_KM, SAM_PK, SAM_SALVOS, STEALTH_CUT, TECH_COSTS, TECH_LABEL, TECH_MAX, TECH_TRACKS, UNITS,
} from '../data';
import { TILES, hexDistance, isLand } from '../map';
import { has } from '../tech';
import { rand, shuffle } from '../rng';
import type { AirEvent, AirPolicy, Altitude, GameState, Interceptor, Player, RadarMode, RadarSite, TechTrack, Unit } from '../types';
import { irradiated, jammed } from './blast';
import { leoGround, nearestTile, orbitClock, pruneSatellites } from './space';
import { check, contested, flight, getPlayer, log, newId, ownCities, pay, removeUnit, systemChat, unfriendlyOwners, unitsAt, withinCapitalReach } from './helpers';

// ---------- geography ----------
const K = 6, LON0 = -169, LAT_TOP = 78, R_EARTH = 6371;
const rad = (d: number) => (d * Math.PI) / 180;
function lonLat(t: number): [number, number] {
  const x = TILES[t].x, y = TILES[t].y;
  return [((x / K + LON0 + 540) % 360) - 180, LAT_TOP - y / K];
}
/** Great-circle distance between tile centres in km (0 for the same tile). */
export function distKm(a: number, b: number) {
  if (a === b) return 0;
  const [lo1, la1] = lonLat(a), [lo2, la2] = lonLat(b);
  const h = Math.sin(rad(la2 - la1) / 2) ** 2 + Math.cos(rad(la1)) * Math.cos(rad(la2)) * Math.sin(rad(lo2 - lo1) / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Initial bearing from a to b, degrees clockwise from north. */
export function bearing(a: number, b: number) {
  const [lo1, la1] = lonLat(a), [lo2, la2] = lonLat(b);
  const y = Math.sin(rad(lo2 - lo1)) * Math.cos(rad(la2));
  const x = Math.cos(rad(la1)) * Math.sin(rad(la2)) - Math.sin(rad(la1)) * Math.cos(rad(la2)) * Math.cos(rad(lo2 - lo1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
const angleDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** Shortest tile route for aircraft (excluding the start tile). */
export function airRoute(from: number, dest: number): number[] {
  if (from === dest) return [];
  const prev = new Map<number, number>([[from, -1]]);
  let frontier = [from];
  while (frontier.length && !prev.has(dest)) {
    const next: number[] = [];
    for (const t of frontier) for (const n of TILES[t].neighbors) {
      if (prev.has(n)) continue;
      prev.set(n, t);
      next.push(n);
    }
    frontier = next;
  }
  if (!prev.has(dest)) return [];
  const route: number[] = [];
  for (let t = dest; t !== from; t = prev.get(t)!) route.unshift(t);
  return route;
}

export const techOf = (p: Player, track: TechTrack) => p.tech?.[track] ?? 0;
export const airPolicyOf = (p: Player): AirPolicy => p.airPolicy ?? 'tight';

function event(s: GameState, e: Omit<AirEvent, 'id' | 'turn'>) {
  s.airEventSeq = (s.airEventSeq ?? 0) + 1;
  (s.airEvents ??= []).push({ ...e, id: s.airEventSeq, turn: s.turn });
  if (s.airEvents.length > 80) s.airEvents.splice(0, s.airEvents.length - 80);
}
const pct = (p: number) => `${Math.round(p * 100)}%`;
const name = (s: GameState, id: string) => getPlayer(s, id).name;

// ---------- per-turn upkeep ----------
/** Start of each military phase: weather, SAM reloads, sortie counters. */
export function prepareAirDefense(s: GameState) {
  // this turn's weather was decided a turn ago (so satellites could forecast it); roll the next one
  const roll = () => {
    const w: GameState['weather'] = {};
    for (let t = 0; t < s.tiles.length; t++) {
      const r = rand(s);
      if (r < 0.05) w[t] = 'storm';
      else if (r < 0.22) w[t] = 'cloudy';
    }
    return w;
  };
  s.weather = s.weatherNext ?? roll();
  s.weatherNext = roll();
  pruneSatellites(s);
  for (const ts of s.tiles) if (ts.sorties) ts.sorties = {};
  for (const u of Object.values(s.units)) if (u.type === 'sam') u.salvos = SAM_SALVOS; else if (AEGIS_HULLS.includes(u.type)) u.salvos = AEGIS_SALVOS;
}

// ---------- purchases & settings ----------
export function buyTech(s: GameState, pid: string, track: TechTrack) {
  check(s.phase === 'econ_purchase', 'Research happens in the purchasing sub-phase');
  check((TECH_TRACKS as readonly string[]).includes(track), 'Unknown technology');
  const p = getPlayer(s, pid);
  const tier = techOf(p, track);
  check(tier < TECH_MAX[track], `${TECH_LABEL[track]} is fully researched`);
  check(p.techTurn?.[track] !== s.turn, `One ${TECH_LABEL[track]} upgrade per turn`);
  pay(p, TECH_COSTS[tier], `${TECH_LABEL[track]} ${tier + 1}`);
  (p.tech ??= {})[track] = tier + 1;
  (p.techTurn ??= {})[track] = s.turn;
  log(s, `${p.name} researched ${TECH_LABEL[track]} ${tier + 1}.`);
}

export function buyAirStructure(s: GameState, pid: string, item: 'airbase' | 'radar', tile: number, facing = 0) {
  const p = getPlayer(s, pid);
  check(isLand(tile), 'Build on land');
  check(ownCities(s, tile, pid) > 0, 'Build in a territory with your cities');
  check(!contested(s, tile), 'Nothing can be built in a contested tile');
  check(!irradiated(s, tile), 'Radiation: nothing can be built here yet');
  check(unfriendlyOwners(s, tile, pid, true).length === 0, 'Enemy units occupy that tile');
  check(withinCapitalReach(s, p, tile), 'Out of reach of your floating capital');
  check(s.tiles[tile].placedThisTurn < ownCities(s, tile, pid), `This tile can place at most ${ownCities(s, tile, pid)} items per turn`);
  const ts = s.tiles[tile];
  if (item === 'airbase') {
    const total = Object.values(ts.airbases ?? {}).reduce((a, b) => a + b, 0);
    check(total < MAX_AIRBASES, `At most ${MAX_AIRBASES} airbases per territory`);
    pay(p, AIRBASE_COST, 'an airbase');
    (ts.airbases ??= {})[pid] = (ts.airbases[pid] ?? 0) + 1;
  } else {
    check(techOf(p, 'radar') > 0, 'Requires Radar 1');
    check((ts.radars ?? []).filter((r) => r.owner === pid).length < MAX_RADARS, `At most ${MAX_RADARS} of your radars per territory`);
    pay(p, RADAR_COST, 'a radar site');
    (ts.radars ??= []).push({ id: newId(s, 'r'), owner: pid, facing: ((Math.round(facing) % 360) + 360) % 360, emitting: true });
  }
  ts.placedThisTurn++;
  log(s, `${p.name} built ${item === 'airbase' ? 'an airbase' : 'a radar site'} in ${TILES[tile].name}.`);
}

export function setRadar(s: GameState, pid: string, tile: number, radarId: string, facing?: number, emitting?: boolean, mode?: RadarMode) {
  check(s.phase !== 'mil_combat' && s.phase !== 'mil_move', 'Radars are adjusted outside combat movement');
  const r = s.tiles[tile]?.radars?.find((x) => x.id === radarId);
  check(r && r.owner === pid, 'Not your radar');
  if (facing !== undefined) r.facing = ((Math.round(facing) % 360) + 360) % 360;
  if (emitting !== undefined) r.emitting = emitting;
  if (mode !== undefined) { check(mode === 'track' || mode === 'search', 'Unknown radar mode'); r.mode = mode; }
}

export function setAirPolicy(s: GameState, pid: string, policy: AirPolicy) {
  check(['free', 'tight', 'hold'].includes(policy), 'Unknown policy');
  getPlayer(s, pid).airPolicy = policy;
}

// ---------- flight resolution ----------
const ALT_LABEL: Record<Altitude, string> = { high: 'high altitude', low: 'low altitude' };

function radarsOf(s: GameState, owner: string) {
  const out: { site: RadarSite; tile: number }[] = [];
  if (s.players.find((x) => x.id === owner)?.intel?.airDown === s.turn) return out;   // blinded by a cyber attack
  s.tiles.forEach((ts, tile) => ts.radars?.forEach((site) => { if (site.owner === owner && !jammed(s, tile)) out.push({ site, tile }); }));
  return out;
}

/** Does `d` engage a flight by `att` over `seg`? */
function engages(s: GameState, d: Player, att: string, seg: number, dest: number) {
  const pol = airPolicyOf(d);
  if (pol === 'hold') return false;
  if (pol === 'free') return true;
  // weapons-tight: only aircraft violating our airspace (our cities) or attacking our forces
  return ownCities(s, seg, d.id) > 0 || (seg === dest && unitsAt(s, dest, d.id).length > 0);
}

function detectionChance(s: GameState, d: Player, att: Player, radarTile: number, site: RadarSite | null, seg: number, alt: Altitude, bombersOnly: boolean) {
  const tier = site ? techOf(d, 'radar') : 1;
  const range = site ? RADAR_RANGE_KM[tier] : 0;
  const dist = distKm(radarTile, seg);
  if (dist > range) return 0;
  const sweep = site?.mode === 'search' && RADAR_ARC[tier] < 360;
  if (site && !sweep && dist > 0 && RADAR_ARC[tier] < 360 && angleDiff(bearing(radarTile, seg), site.facing) > RADAR_ARC[tier] / 2) return 0;
  const base = site ? RADAR_PD[tier] : 0.6;
  const altF = alt === 'high' ? 1 : dist > 80 ? 0.45 : 0.9;
  const stealth = STEALTH_CUT[techOf(att, 'stealth')] * (bombersOnly ? 1 : 0.5);
  const ecm = ECM_CUT[techOf(att, 'ecm')];
  const wx = s.weather?.[seg] === 'storm' ? 0.7 : s.weather?.[seg] === 'cloudy' ? 0.85 : 1;
  const emit = !site || site.emitting ? 1 : 0.15;
  return base * altF * (1 - stealth) * (1 - ecm) * wx * emit * (sweep ? searchFactor(tier) : 1);
}
/** A turning beam looks each way only part of the time: detection in search mode, relative to a held beam. */
export const searchFactor = (tier: number) => 0.35 + 0.65 * Math.min(1, RADAR_ARC[tier] / 360);

/**
 * Aircraft `planes` (owner `pid`) fly from `from` to `dest`. Enemy air defenses along the route may
 * detect, intercept and shoot them down. Destroyed aircraft (and their cargo) are removed from the state.
 */
export function resolveFlight(s: GameState, pid: string, planes: Unit[], from: number, dest: number, alt: Altitude = 'high') {
  const route = airRoute(from, dest);
  if (!route.length || !planes.length) return;
  const att = getPlayer(s, pid);
  const defenders = s.players.filter((p) => p.id !== pid && p.alive && !p.isIndependent && airPolicyOf(p) !== 'hold');
  if (!defenders.length) return;
  const alive = () => planes.filter((u) => s.units[u.id]);
  const bombersOnly = planes.every((u) => u.type === 'bomber');
  const down = (u: Unit, by: string, how: string, d: Player) => {
    log(s, `${name(s, by)}'s ${how} shot down ${att.name}'s ${UNITS[u.type].name}.`);
    removeUnit(s, u.id);
    void d;
  };

  for (const d of defenders) {
    let tracked = false, intercepted = false;
    const samFired = new Set<string>();
    const radars = radarsOf(s, d.id);
    for (const seg of route) {
      if (!alive().length) return;
      if (!engages(s, d, pid, seg, dest)) continue;
      // 1. detection: radars, SAM fire-control radars in the tile, AAA spotters (low only)
      if (!tracked) {
        const sensors: { tile: number; site: RadarSite | null; label: string; aegis?: boolean }[] = radars.map((r) => ({ tile: r.tile, site: r.site, label: `radar in ${TILES[r.tile].name}` }));
        if (has(d, 'aegis')) for (const ship of aegisShips(s, d.id)) if (hexDistance(ship.tile, seg, 1) <= 1) sensors.push({ tile: ship.tile, site: null, label: `Aegis radar of a ${UNITS[ship.type].name.toLowerCase()}`, aegis: true });
        for (const u of unitsAt(s, seg, d.id)) {
          if (u.type === 'sam' && !jammed(s, seg)) sensors.push({ tile: seg, site: null, label: 'SAM fire-control radar' });
          if (u.type === 'aaa' && alt === 'low') sensors.push({ tile: seg, site: null, label: 'AAA spotters' });
        }
        for (const sn of sensors) {
          const pd = sn.aegis ? aegisDetection(s, d, att, seg, alt, bombersOnly) : Math.min(0.98, detectionChance(s, d, att, sn.tile, sn.site, seg, alt, bombersOnly) * (sn.site ? radarBonus(d) : 1));
          if (pd <= 0) continue;
          if (rand(s) < pd) {
            tracked = true;
            log(s, `${d.name}'s ${sn.label} detected ${att.name}'s aircraft over ${TILES[seg].name} at ${ALT_LABEL[alt]} (chance ${pct(pd)}).`);
            event(s, { kind: 'detect', defender: d.id, attacker: pid, tile: seg, from: sn.tile });
            break;
          }
        }
        if (!tracked) continue;
      }
      // 2. interceptors from airbases in range
      if (!intercepted) {
        const range = INTERCEPT_RANGE_KM(techOf(d, 'avionics'));
        const ready = Object.values(s.units).filter((u) => u.owner === d.id && u.type === 'fighter' && !u.battle && !u.raid && !u.carriedBy && !u.fought && !jammed(s, u.tile)
          && (s.tiles[u.tile].airbases?.[d.id] ?? 0) > 0 && distKm(u.tile, seg) <= range);
        const pool: Unit[] = [];
        for (const f of ready) {
          const ts = s.tiles[f.tile];
          const cap = (ts.airbases?.[d.id] ?? 0) * AIRBASE_SORTIES;
          if ((ts.sorties?.[d.id] ?? 0) >= cap) continue;
          if (pool.length >= alive().length + 1) break;
          (ts.sorties ??= {})[d.id] = (ts.sorties[d.id] ?? 0) + 1;
          pool.push(f);
        }
        if (pool.length) {
          intercepted = true;
          log(s, `${d.name} scrambled ${pool.length} fighter${pool.length > 1 ? 's' : ''} to intercept over ${TILES[seg].name}.`);
          for (const f of pool) event(s, { kind: 'scramble', defender: d.id, attacker: pid, tile: seg, from: f.tile });
          dogfight(s, d, att, pool, alive(), seg);
          if (!alive().length) return;
        }
      }
      // 3. SAM batteries covering this segment
      const samTier = techOf(d, 'sam');
      if (samTier > 0) {
        const sams = Object.values(s.units).filter((u) => u.owner === d.id && u.type === 'sam' && !u.battle && !jammed(s, u.tile) && !samFired.has(u.id)
          && (u.salvos ?? SAM_SALVOS) > 0 && samCovers(d, u.tile, seg));
        for (const sam of sams) {
          const targets = alive();
          if (!targets.length) return;
          samFired.add(sam.id);
          sam.salvos = (sam.salvos ?? SAM_SALVOS) - 1;
          const tgt = targets[Math.floor(rand(s) * targets.length)];
          const pk = (SAM_PK[samTier] + (has(d, 'guided_missiles') ? 0.1 : 0) + (has(d, 'guidance_control') ? 0.05 : 0)) * (1 - ECM_CUT[techOf(att, 'ecm')]) * (alt === 'low' ? 0.6 : 1) * (tgt.type === 'fighter' ? 0.85 : 1);
          const p = 1 - (1 - pk) ** 2;
          const hit = rand(s) < p;
          event(s, { kind: 'sam', defender: d.id, attacker: pid, tile: seg, from: sam.tile, hit, victim: tgt.type });
          if (hit) down(tgt, d.id, `SAM salvo (${pct(p)})`, d);
          else log(s, `${d.name}'s SAM salvo missed ${att.name}'s ${UNITS[tgt.type].name} over ${TILES[seg].name} (${pct(p)}).`);
        }
      }
      // 3b. Aegis ships: SM-2 (own and neighbouring tiles) or SM-6 (two tiles, full effect against low flights)
      if (has(d, 'sm2')) {
        const sm6 = has(d, 'sm6'), reachT = sm6 ? 2 : 1;
        for (const ship of aegisShips(s, d.id).filter((u) => !samFired.has(u.id) && (u.salvos ?? AEGIS_SALVOS) > 0 && hexDistance(u.tile, seg, reachT) <= reachT)) {
          const targets = alive();
          if (!targets.length) return;
          samFired.add(ship.id);
          ship.salvos = (ship.salvos ?? AEGIS_SALVOS) - 1;
          const tgt = targets[Math.floor(rand(s) * targets.length)];
          const p = (sm6 ? 0.6 : 0.45) * (1 - ECM_CUT[techOf(att, 'ecm')]) * (alt === 'low' && !sm6 ? 0.6 : 1) * (tgt.type === 'fighter' ? 0.85 : 1);
          const hit = rand(s) < p;
          event(s, { kind: 'sam', defender: d.id, attacker: pid, tile: seg, from: ship.tile, hit, victim: tgt.type });
          if (hit) down(tgt, d.id, `${sm6 ? 'SM-6' : 'SM-2'} from an Aegis ${UNITS[ship.type].name.toLowerCase()} (${pct(p)})`, d);
          else log(s, `${d.name}'s ${sm6 ? 'SM-6' : 'SM-2'} missed ${att.name}'s ${UNITS[tgt.type].name} over ${TILES[seg].name} (${pct(p)}).`);
        }
      }
      // 4. AAA in the segment: low-altitude flights only
      if (alt === 'low') {
        for (const gun of unitsAt(s, seg, d.id).filter((u) => u.type === 'aaa' && !u.battle)) {
          for (let shot = 0; shot < 2; shot++) {
            const targets = alive();
            if (!targets.length) return;
            const tgt = targets[Math.floor(rand(s) * targets.length)];
            const hit = rand(s) < 0.1;
            event(s, { kind: 'aaa', defender: d.id, attacker: pid, tile: seg, from: seg, hit, victim: tgt.type });
            if (hit) down(tgt, d.id, 'anti-air guns (10%)', d);
          }
        }
        // 5. small arms over the target tile
        if (seg === dest) {
          const ground = unitsAt(s, seg, d.id).filter((u) => !u.battle && (u.type === 'infantry' || u.type === 'tank' || u.type === 'mech')).slice(0, 12);
          for (const g of ground) {
            const targets = alive();
            if (!targets.length) return;
            const p = g.type === 'infantry' ? 0.02 : 0.005;
            if (rand(s) < p) {
              const tgt = targets[Math.floor(rand(s) * targets.length)];
              event(s, { kind: 'ground', defender: d.id, attacker: pid, tile: seg, from: seg, hit: true, victim: tgt.type });
              down(tgt, d.id, `${UNITS[g.type].name.toLowerCase()} (${pct(p)})`, d);
            }
          }
        }
      }
    }
  }
}

/** Two exchanges of air-to-air fire between interceptors and the incoming flight. */
function dogfight(s: GameState, d: Player, att: Player, interceptors: Unit[], incoming: Unit[], seg: number) {
  const avD = techOf(d, 'avionics'), avA = techOf(att, 'avionics');
  for (let ex = 0; ex < 2; ex++) {
    const defs = interceptors.filter((u) => s.units[u.id]);
    const atts = incoming.filter((u) => s.units[u.id]);
    if (!defs.length || !atts.length) break;
    const escorts = atts.filter((u) => u.type === 'fighter');
    const pD = Math.min(0.9, 0.3 * 1.25 ** (avD - avA) * Math.min(1.5, Math.max(0.6, Math.sqrt(defs.length / atts.length))) * (ex === 0 ? 1.3 : 1));
    const pA = Math.min(0.9, 0.3 * 1.25 ** (avA - avD) * Math.min(1.5, Math.max(0.6, Math.sqrt(escorts.length / defs.length))));
    const killsA: Unit[] = [], killsD: Unit[] = [];
    for (const f of defs) {
      // escorts draw most of the interceptors' fire
      const pool = escorts.length && rand(s) < 0.7 ? escorts : atts;
      const tgt = pool[Math.floor(rand(s) * pool.length)];
      const hit = rand(s) < pD;
      event(s, { kind: 'dogfight', defender: d.id, attacker: att.id, tile: seg, from: f.tile, hit, victim: tgt.type });
      if (hit) killsA.push(tgt);
    }
    for (const e of escorts) {
      const tgt = defs[Math.floor(rand(s) * defs.length)];
      if (rand(s) < pA) killsD.push(tgt);
    }
    for (const u of new Set(killsA)) { log(s, `${d.name}'s interceptors shot down ${att.name}'s ${UNITS[u.type].name} over ${TILES[seg].name} (${pct(pD)}).`); removeUnit(s, u.id); }
    for (const u of new Set(killsD)) { log(s, `${att.name}'s escorts shot down one of ${d.name}'s interceptors (${pct(pA)}).`); removeUnit(s, u.id); }
  }
  for (const f of interceptors) if (s.units[f.id]) s.units[f.id].fought = true;
  void shuffle;
}

// ---------- SAM reach and ceiling (launch vehicle & control technology) ----------
/** Extra reach of a nation's SAM batteries beyond their own territory, in km. */
export function samReachKm(p: Player) {
  return (techOf(p, 'sam') >= 3 ? 150 : 0) + (has(p, 'solid_rocket_motors') ? 250 : 0) + (has(p, 'guidance_control') ? 250 : 0);
}
/** How high a nation's SAM interceptors climb, in km (low orbit is ~400 km and up). */
export function samCeilingKm(p: Player) {
  return has(p, 'hit_to_kill') ? 600 : has(p, 'guidance_control') ? 100 : has(p, 'solid_rocket_motors') ? 40 : 25;
}
/** Does a battery in `from` cover airspace over `seg`? Its own territory, neighbours at SAM 3, and anything within its reach. */
export function samCovers(p: Player, from: number, seg: number) {
  return from === seg || (techOf(p, 'sam') >= 3 && TILES[from].neighbors.includes(seg)) || distKm(from, seg) <= samReachKm(p);
}

// ---------- Aegis ships and missile defense ----------
export const AEGIS_HULLS: string[] = ['destroyer', 'cruiser'];
export const AEGIS_SALVOS = 2;
/** Destroyers and cruisers of a nation with the Aegis Combat System. */
export function aegisShips(s: GameState, pid: string) {
  return Object.values(s.units).filter((u) => u.owner === pid && AEGIS_HULLS.includes(u.type) && !u.battle && !jammed(s, u.tile));
}
/** Better radio and radar science sharpens every radar site. */
function radarBonus(p: Player) {
  return 1 + (has(p, 'radio') ? 0.1 : 0) + (has(p, 'radar_theory') ? 0.1 : 0) + (has(p, 'phased_array') ? 0.15 : 0);
}
function aegisDetection(s: GameState, d: Player, att: Player, seg: number, alt: Altitude, bombersOnly: boolean) {
  const stealth = STEALTH_CUT[techOf(att, 'stealth')] * (bombersOnly ? 1 : 0.5);
  const wx = s.weather?.[seg] === 'storm' ? 0.8 : 1;
  return 0.85 * (alt === 'low' ? 0.75 : 1) * (1 - stealth) * (1 - ECM_CUT[techOf(att, 'ecm')] * 0.6) * wx * (has(d, 'phased_array') ? 1.05 : 1);
}
/** SM-3: Aegis ships of other nations near the missile's path try to shoot it down (40% each, two ships at most). */
export function missileDefense(s: GameState, launcher: string, from: number, target: number, what = 'a nuclear missile', shots: Interceptor[] = []): boolean {
  const path = [from, ...airRoute(from, target)];
  const near = (u: Unit) => Math.min(...path.map((t) => hexDistance(u.tile, t, 2)));
  const ships = Object.values(s.units)
    .filter((u) => u.owner !== launcher && AEGIS_HULLS.includes(u.type) && !u.battle && !jammed(s, u.tile) && has(s.players.find((p) => p.id === u.owner), 'sm3') && near(u) <= 2)
    .sort((a, b) => hexDistance(a.tile, target, 9) - hexDistance(b.tile, target, 9)).slice(0, 2);
  for (const ship of ships) {
    const by = getPlayer(s, ship.owner);
    const hit = rand(s) < 0.4;
    shots.push({ from: ship.tile, by: ship.owner, hit, sea: true });
    if (hit) {
      log(s, `🛡 ${by.name}'s Aegis ${UNITS[ship.type].name.toLowerCase()} shot down ${what} bound for ${TILES[target].name} with an SM-3.`);
      systemChat(s, `🛡 An SM-3 from ${by.name} intercepted ${what} bound for ${TILES[target].name}.`);
      return true;
    }
    log(s, `${by.name}'s SM-3 missed ${what} bound for ${TILES[target].name} (40%).`);
  }
  return false;
}

// ---------- SAM against low-orbit satellites (Hit-to-Kill) ----------
export const SAM_ASAT_PK = 0.55;
/** A SAM battery fires an exo-atmospheric interceptor at an enemy low-orbit satellite passing within its reach. Uses a salvo. */
export function samAsat(s: GameState, pid: string, samId: string, satId: string) {
  check(s.phase !== 'gameover' && s.phase !== 'lobby', 'Not now');
  const p = getPlayer(s, pid);
  check(has(p, 'hit_to_kill'), 'Requires Hit-to-Kill Interceptors');
  const sam = s.units[samId];
  check(sam && sam.owner === pid && sam.type === 'sam', 'Pick one of your SAM batteries');
  check(!sam!.battle, 'That battery is in combat');
  check(!jammed(s, sam!.tile), 'The pulse has knocked out the launchers here');
  check((sam!.salvos ?? SAM_SALVOS) > 0, 'That battery has no salvos left this turn');
  const sat = (s.satellites ?? []).find((x) => x.id === satId);
  check(sat && sat.owner !== pid, 'Pick a foreign satellite');
  check(sat!.kind === 'leo', 'Only low-orbit satellites pass low enough for an interceptor');
  const g = nearestTile(leoGround(sat!, orbitClock(s)));
  check(g.deg < 10 && samCovers(p, sam!.tile, g.tile), 'The satellite is not passing within this battery\'s reach now');
  sam!.salvos = (sam!.salvos ?? SAM_SALVOS) - 1;
  const owner = getPlayer(s, sat!.owner).name;
  const pk = SAM_ASAT_PK * (1 - ECM_CUT[techOf(getPlayer(s, sat!.owner), 'ecm')] * 0.5);
  const hit = rand(s) < pk;
  flight(s, { from: sam!.tile, to: g.tile, owner: pid, victim: sat!.owner, kind: 'ASAT', result: hit ? 'hit' : 'missed', sat: { ...leoGround(sat!, orbitClock(s)), body: sat! } });
  if (hit) {
    s.satellites = s.satellites!.filter((x) => x.id !== satId);
    log(s, `🛰💥 ${p.name}'s SAM battery in ${TILES[sam!.tile].name} shot down a low-orbit satellite of ${owner} (${pct(pk)}).`);
    systemChat(s, `🛰💥 ${p.name} shot down a satellite of ${owner} with a ground-based interceptor.`);
  } else log(s, `${p.name}'s interceptor from ${TILES[sam!.tile].name} missed a satellite of ${owner} (${pct(pk)}).`);
}
/** Low-orbit satellites of others that a battery could fire at right now. */
export function samAsatTargets(s: GameState, pid: string, sam: Unit) {
  const p = getPlayer(s, pid);
  if (!has(p, 'hit_to_kill')) return [];
  return (s.satellites ?? []).filter((x) => x.owner !== pid && x.kind === 'leo').filter((x) => {
    const g = nearestTile(leoGround(x, orbitClock(s)));
    return g.deg < 10 && samCovers(p, sam.tile, g.tile);
  });
}
