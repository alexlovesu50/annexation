// Space (design §8): satellites lift the fog of war, forecast the weather and help in battle.
// Geostationary satellites watch a fixed territory and its neighbours; low-orbit satellites sweep
// the globe, their ground point moving every phase. Everything here is pure and deterministic.
import { watched } from './intel';
import { ASAT_COST, ASAT_PK, ASAT_RANGE, LAUNCH_PAD_COST, MAX_SATELLITES, SAT_COST, TESTS_TO_MASTER, TEST_LAUNCH_COST } from '../data';
import { TILES, hexDistance, isLand } from '../map';
import { rand } from '../rng';
import { irradiated, jammed } from './blast';
import type { GameState, Orbit, OrbitRecord, Player, Satellite, SpaceProgram } from '../types';
import { has } from '../tech';
import { flight, news } from './helpers';
import { check, getPlayer, log, newId, pay, systemChat } from './helpers';
import { alliesOf } from './worldrules';

// ---------- the orbital clock ----------
const SLOT: Partial<Record<GameState['phase'], number>> = {
  econ_reconstitute: 0, econ_upkeep: 1, econ_purchase: 2, mil_move: 3, mil_combat: 4, mil_aftermove: 5, mil_noncombat: 6,
};
/** Advances once per sub-phase: low-orbit satellites move on every tick. */
export const orbitClock = (s: Pick<GameState, 'turn' | 'phase'>) => s.turn * 8 + (SLOT[s.phase] ?? 0);
const ORBIT_STEP = 137.5; // degrees along the orbit per tick (several revolutions between phases)
const EARTH_TURN = 22.5;  // the globe turns under the orbit, degrees per tick
/** An altitude whose track closes on itself: after two turns a low-orbit satellite is over the same ground again. */
const REPEAT_STEP = 135;
export const REPEAT_TURNS = { leo: 2, meo: 8 };
const ticks = (clock: number) => ((clock % 8) + 8) % 8 < 7;   // the clock counts eight a turn, the phases are seven

// ---------- geography ----------
const RAD = Math.PI / 180;
let ll: { lat: number; lon: number }[] | null = null;
const tileLL = () => (ll ??= TILES.map((t) => ({ lat: 78 - t.y / 6, lon: ((t.x / 6 - 169 + 540) % 360) - 180 })));
const vec = (p: { lat: number; lon: number }) => { const c = Math.cos(p.lat * RAD); return [c * Math.cos(p.lon * RAD), c * Math.sin(p.lon * RAD), Math.sin(p.lat * RAD)]; };
let vv: number[][] | null = null;
const arc = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const c = Math.sin(a.lat * RAD) * Math.sin(b.lat * RAD) + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((a.lon - b.lon) * RAD);
  return Math.acos(Math.max(-1, Math.min(1, c))) / RAD;
};
export function nearestTile(p: { lat: number; lon: number }): { tile: number; deg: number } {
  const [x, y, z] = vec(p), all = (vv ??= tileLL().map(vec));
  let tile = 0, best = -2;
  for (let i = 0; i < all.length; i++) { const v = all[i], d = v[0] * x + v[1] * y + v[2] * z; if (d > best) { best = d; tile = i; } }
  return { tile, deg: arc(p, tileLL()[tile]) };
}
export const tileLatLon = (t: number) => tileLL()[t];

/** Where a low-orbit satellite is over the ground at a given clock. */
export function leoGround(sat: Satellite, clock: number) {
  const k = clock - sat.launched, u = ((sat.phase ?? 0) + k * (sat.step ?? ORBIT_STEP)) * RAD, inc = (sat.inc ?? 60) * RAD;
  const lat = Math.asin(Math.sin(inc) * Math.sin(u)) / RAD;
  const lon = (sat.node ?? 0) + Math.atan2(Math.cos(inc) * Math.sin(u), Math.cos(u)) / RAD - k * EARTH_TURN;
  return { lat, lon: ((((lon + 180) % 360) + 360) % 360) - 180 };
}

/** Where a medium-orbit satellite is over the ground: the same kind of track, drifting four times slower. */
export const meoGround = (sat: Satellite, clock: number) => leoGround(sat, sat.launched + (clock - sat.launched) / 4);
export const groundPoint = (sat: Satellite, clock: number) => (sat.kind === 'meo' ? meoGround(sat, clock) : leoGround(sat, clock));

/** Territories a satellite sees right now. A medium-orbit satellite sees two rings around its ground point. */
export const satCoverage = (s: Pick<GameState, 'turn' | 'phase'>, sat: Satellite) => coverageAt(sat, orbitClock(s));
export function coverageAt(sat: Satellite, clock: number): number[] {
  let c: number;
  if (sat.kind === 'geo') c = sat.tile ?? -1;
  else { const n = nearestTile(groundPoint(sat, clock)); c = n.deg < (sat.kind === 'meo' ? 16 : 10) ? n.tile : -1; }
  if (c < 0) return [];
  const ring = [c, ...TILES[c].neighbors];
  if (sat.kind !== 'meo') return ring;
  return [...new Set(ring.flatMap((t) => [t, ...TILES[t].neighbors]))];
}

/** The orbit that passes over a territory most often before its track repeats. The tilt decides how far north and south
 *  a satellite gets: just above the target's latitude it lingers there, but it can never be less than the latitude of
 *  the pad, since a rocket cannot fly into a flatter orbit than the one it stands under. */
export function planOrbit(kind: 'leo' | 'meo', tile: number, clock: number, pad: number) {
  const id = [kind, tile, clock, pad].join(), known = planned.get(id); if (known) return known;
  const t = tileLatLon(tile), floor = Math.max(Math.abs(tileLatLon(pad).lat), Math.abs(t.lat)) + 0.5, slow = kind === 'meo' ? 4 : 1, span = REPEAT_TURNS[kind] * 8;
  let best: Satellite | null = null, top = -1, passes = 0;
  for (const more of [0, 5, 12]) for (let k = 1; k <= 16; k++) {
    if (!ticks(clock + k)) continue;
    const inc = Math.min(98, Math.max(8, floor + more)), rise = Math.asin(Math.max(-1, Math.min(1, Math.sin(t.lat * RAD) / Math.sin(inc * RAD)))) / RAD;
    for (const u of [rise, 180 - rise]) {   // over the target on the way up, or on the way down
      const q = k / slow, along = Math.atan2(Math.cos(inc * RAD) * Math.sin(u * RAD), Math.cos(u * RAD)) / RAD;
      const sat: Satellite = { id: '', owner: '', kind, launched: clock, inc: Math.round(inc), step: REPEAT_STEP, phase: Math.round((((u - q * REPEAT_STEP) % 360) + 360) % 360), node: Math.round(((((t.lon - along + q * EARTH_TURN + 180) % 360) + 360) % 360) - 180) };
      let n = 0, score = 0;
      for (let j = 1; j <= span; j++) {
        if (!ticks(clock + j) || !coverageAt(sat, clock + j).includes(tile)) continue;
        const slot = (clock + j) % 8; n++; score += slot === 3 || slot === 4 ? 1.3 : 1;   // worth most while armies move and fight
      }
      if (score > top) { top = score; best = sat; passes = n; }
    }
  }
  const orbit = { inc: best!.inc!, node: best!.node!, phase: best!.phase!, step: REPEAT_STEP, passes };
  if (planned.size > 12) planned.clear();
  planned.set(id, orbit);
  return orbit;
}
const planned = new Map<string, { inc: number; node: number; phase: number; step: number; passes: number }>();

/** When a satellite next sees the territory it was aimed at: turns from now and the phase's place in the turn. */
export function nextPass(sat: Satellite, clock: number): { turns: number; slot: number } | null {
  if (sat.aim === undefined) return null;
  for (let j = 0; j <= 64; j++) if (ticks(clock + j) && coverageAt(sat, clock + j).includes(sat.aim)) return { turns: Math.floor((clock + j) / 8) - Math.floor(clock / 8), slot: (clock + j) % 8 };
  return null;
}

export function coveredBy(s: Pick<GameState, 'turn' | 'phase' | 'satellites'>, pid: string): Set<number> {
  const out = new Set<number>();
  for (const sat of s.satellites ?? []) if (sat.owner === pid) for (const t of satCoverage(s, sat)) out.add(t);
  return out;
}
/** Does `pid` have a low-orbit satellite over `tile` now? (battle recon) */
export const leoOver = (s: GameState, pid: string, tile: number) =>
  (s.satellites ?? []).some((sat) => sat.owner === pid && sat.kind === 'leo' && satCoverage(s, sat).includes(tile));

// ---------- fog of war on the world map ----------
/** Territories `pid` can see: its own, those its units stand in, everything next to them, active battlefields, satellite coverage. */
export function observedTiles(s: GameState, pid: string, withAllies = true): Set<number> {
  const seen = new Set<number>();
  // allies see what the other sees
  if (withAllies) for (const a of alliesOf(s, pid)) for (const t of observedTiles(s, a, false)) seen.add(t);
  const around = (t: number) => { seen.add(t); for (const n of TILES[t].neighbors) seen.add(n); };
  s.tiles.forEach((ts, t) => { if ((ts.cities[pid] ?? 0) > 0) around(t); });
  for (const u of Object.values(s.units)) if (u.owner === pid) around(u.tile);
  for (const b of s.battles) if (b.stage !== 'done') seen.add(b.tile);
  for (const t of coveredBy(s, pid)) seen.add(t);
  // people at home tell an exiled government what they see, and through it its host
  for (const x of s.players) if (x.exile && (x.id === pid || (x.exile.host === pid && x.exile.intel === s.turn))) for (const t of x.exile.home) seen.add(t);
  // agents report where a watched nation's forces are
  for (const id of watched(s, pid)) {
    s.tiles.forEach((ts, t) => { if ((ts.cities[id] ?? 0) > 0) seen.add(t); });
    for (const u of Object.values(s.units)) if (u.owner === id) seen.add(u.tile);
  }
  return seen;
}

// ---------- the space program: a launch pad, test flights, orbits in order ----------
export const ORBITS: Orbit[] = ['leo', 'meo', 'geo'];
export const ORBIT_NAME: Record<Orbit, string> = { leo: 'low orbit', meo: 'medium orbit', geo: 'geostationary orbit' };
const BASE_REL: Record<Orbit, number> = { leo: 0.3, meo: 0.2, geo: 0.12 };
const blank = (): OrbitRecord => ({ tests: 0, testOk: 0, launches: 0, launchOk: 0 });

/** A nation's program as it stands (games saved before the program existed keep what they had). */
export function programOf(p: Player): SpaceProgram {
  if (p.space) return p.space;
  return { orbits: {}, unlocked: p.hasSpace ? ['leo', 'geo'] : [], pad: undefined };
}
function program(p: Player): SpaceProgram {
  if (!p.space) p.space = { ...programOf(p), orbits: {} };
  return p.space;
}
export const mastered = (p: Player, o: Orbit) => programOf(p).unlocked.includes(o);
/** The orbit a nation may test next (the one after the last it mastered), or null when all are mastered. */
export const nextOrbit = (p: Player): Orbit | null => ORBITS.find((o) => !mastered(p, o)) ?? null;
/** Where it launches from: its pad, if it still holds that territory (old games: the capital). */
export function padOf(s: GameState, p: Player): number | null {
  const pad = programOf(p).pad ?? (p.hasSpace && !p.space ? p.capitalTile ?? undefined : undefined);
  return pad !== undefined && (s.tiles[pad]?.cities[p.id] ?? 0) > 0 ? pad : null;
}
/** A pad it holds and can launch from: no fallout, no pulse. */
export const padWorks = (s: GameState, p: Player) => { const t = padOf(s, p); return t !== null && !irradiated(s, t) && !jammed(s, t); };
/** Spies at the pad: how much less likely a launch is to work. */
const SABOTAGE_CUT = 0.25;
export const sabotaged = (s: GameState, p: Player) => (p.intel?.sabotaged ?? -1) >= s.turn;
export const sabotageCut = (s: GameState, p: Player) => (sabotaged(s, p) ? p.intel?.sabCut ?? SABOTAGE_CUT : 0);
const latOf = (t: number) => Math.abs(78 - TILES[t].y / 6);

/** How the weather and the pad's latitude change a launch today (an equatorial pad helps a little). */
export function launchConditions(s: GameState, pad: number) {
  const w = s.weather?.[pad];
  return { weather: w ?? 'clear', k: (w === 'storm' ? 0.6 : w === 'cloudy' ? 0.9 : 1), equator: latOf(pad) < 20 ? 0.03 : 0 };
}

/** Chance a rocket to this orbit works, before the weather. Rises with every flight (successes teach more
 *  than failures) along a saturating curve, plus related science; experience to lower orbits carries over a little. */
export function reliability(p: Player, o: Orbit) {
  const pr = programOf(p);
  const r = pr.orbits[o] ?? blank();
  const ok = r.testOk + r.launchOk, fail = r.tests + r.launches - ok;
  const below = ORBITS.slice(0, ORBITS.indexOf(o)).reduce((a, x) => { const q = pr.orbits[x] ?? blank(); return a + q.testOk + q.launchOk; }, 0);
  const exp = ok * 0.55 + fail * 0.25 + below * 0.2;
  const learn = 1 - Math.exp(-exp);
  const sci = (has(p, 'rocketry') ? 0.04 : 0) + (has(p, 'solid_rocket_motors') ? 0.05 : 0) + (has(p, 'guidance_control') ? 0.06 : 0) + (has(p, 'computing') ? 0.03 : 0);
  // legacy programs (saved before test flights) start well proven
  const legacy = p.hasSpace && !p.space && o !== 'meo' ? 0.5 : 0;
  return Math.min(0.97, BASE_REL[o] + (0.95 - BASE_REL[o]) * Math.max(learn, legacy) + sci);
}
/** Today's chance at the pad: reliability, weather and latitude. */
export function launchChance(s: GameState, p: Player, o: Orbit) {
  const pad = padOf(s, p);
  if (pad === null) return 0;
  const c = launchConditions(s, pad);
  return Math.max(0.03, Math.min(0.98, (reliability(p, o) + c.equator) * c.k) - sabotageCut(s, p));
}

export function buildLaunchPad(s: GameState, pid: string, tile: number) {
  check(s.phase === 'econ_purchase', 'Build in the purchase phase');
  const p = getPlayer(s, pid);
  check(has(p, 'rocketry'), 'Requires Rocketry');
  check(isLand(tile) && (s.tiles[tile]?.cities[pid] ?? 0) > 0, 'Build it in a territory with your cities');
  check(padOf(s, p) === null, 'You already have a launch pad');
  check(!irradiated(s, tile), 'Radiation: nothing can be built here yet');
  pay(p, LAUNCH_PAD_COST, 'a launch pad');
  program(p).pad = tile;
  log(s, `🚀 ${p.name} built a launch pad in ${TILES[tile].name}.`);
}

/** A test flight to the next orbit. Successes count toward mastering it; every flight teaches something. */
export function testLaunch(s: GameState, pid: string, o: Orbit) {
  check(s.phase === 'econ_purchase', 'Test flights happen in the purchase phase');
  const p = getPlayer(s, pid);
  check(ORBITS.includes(o), 'Unknown orbit');
  const pad = padOf(s, p);
  check(pad !== null, 'Build a launch pad first');
  check(!irradiated(s, pad!) && !jammed(s, pad!), 'The launch pad is out of action after the explosion');
  check(!mastered(p, o), `You have already mastered ${ORBIT_NAME[o]}`);
  check(nextOrbit(p) === o, `Master ${ORBIT_NAME[nextOrbit(p)!]} first`);
  check(programOf(p).testTurn !== s.turn, 'One test flight a turn');
  pay(p, TEST_LAUNCH_COST[o], 'a test flight');
  const chance = launchChance(s, p, o);
  const pr = program(p);
  pr.testTurn = s.turn;
  const r = (pr.orbits[o] ??= blank());
  r.tests++;
  const wx = s.weather?.[pad!];
  if (rand(s) < chance) {
    r.testOk++;
    if (r.testOk >= TESTS_TO_MASTER[o]) {
      pr.unlocked.push(o);
      if (o === 'leo') p.hasSpace = true;
      log(s, `🚀 ${p.name}'s test flight reached ${ORBIT_NAME[o]} (${Math.round(chance * 100)}%). It has mastered ${ORBIT_NAME[o]}.`);
      systemChat(s, `🚀 ${p.name} has mastered ${ORBIT_NAME[o]}.`);
    } else log(s, `🚀 ${p.name}'s test flight to ${ORBIT_NAME[o]} succeeded (${Math.round(chance * 100)}%). ${TESTS_TO_MASTER[o] - r.testOk} more to go.`);
  } else log(s, `💥 ${p.name}'s test rocket to ${ORBIT_NAME[o]} failed${wx ? ` in ${wx === 'storm' ? 'a storm' : 'cloudy weather'}` : ''} (${Math.round(chance * 100)}%).`);
}

export function launchSatellite(s: GameState, pid: string, kind: Orbit, tile: number) {
  const p = getPlayer(s, pid);
  check(s.phase === 'econ_purchase', 'Launches happen in the purchase phase');
  check(ORBITS.includes(kind), 'Unknown orbit');
  check(mastered(p, kind), `Master ${ORBIT_NAME[kind]} with test flights first`);
  const pad = padOf(s, p);
  check(p.alive && pad !== null, 'You need a launch pad');
  check(!irradiated(s, pad!) && !jammed(s, pad!), 'The launch pad is out of action after the explosion');
  check((s.satellites ?? []).filter((x) => x.owner === pid).length < MAX_SATELLITES, `At most ${MAX_SATELLITES} satellites`);
  if (kind === 'geo') aimable(tile); else check(Number.isInteger(tile) && tile >= 0 && tile < TILES.length, 'Pick a territory');
  pay(p, SAT_COST[kind], `a ${ORBIT_NAME[kind]} satellite`);
  const chance = launchChance(s, p, kind);
  const r = (program(p).orbits[kind] ??= blank());
  r.launches++;
  if (rand(s) >= chance) {
    news(s, { kind: 'launch_fail', a: pid, tone: -1, tag: kind });
    log(s, `💥 ${p.name}'s rocket carrying a ${ORBIT_NAME[kind]} satellite failed (${Math.round(chance * 100)}%). The satellite was lost.`);
    return;
  }
  r.launchOk++;
  const sat: Satellite = { id: newId(s, 'sat'), owner: pid, kind, launched: orbitClock(s) };
  if (kind === 'geo') { sat.tile = tile; sat.aimedTurn = s.turn; }
  else { const { inc, node, phase, step } = planOrbit(kind, tile, sat.launched, pad!); Object.assign(sat, { inc, node, phase, step, aim: tile }); }
  (s.satellites ??= []).push(sat);
  news(s, { kind: 'launch', a: pid, tone: 1, tag: kind });
  log(s, `🛰 ${p.name} launched a ${ORBIT_NAME[kind]} satellite (${Math.round(chance * 100)}%).`);
}

/** Kept for old clients: the program now starts with a launch pad and test flights. */
export function researchSpace(s: GameState, pid: string) {
  void s; void pid;
  check(false, 'Space launch now comes from test flights at a launch pad (research Rocketry, build a pad)');
}

function aimable(tile: number) {
  check(Number.isInteger(tile) && tile >= 0 && tile < TILES.length, 'Pick a territory');
  check(Math.abs(tileLatLon(tile).lat) <= 70, 'Geostationary satellites cannot see the polar regions');
}

export function aimSatellite(s: GameState, pid: string, satId: string, tile: number) {
  const sat = (s.satellites ?? []).find((x) => x.id === satId && x.owner === pid);
  check(sat && sat.kind === 'geo', 'Only your geostationary satellites can be aimed');
  check(sat!.aimedTurn !== s.turn, 'Already re-aimed this turn');
  aimable(tile);
  sat!.tile = tile; sat!.aimedTurn = s.turn;
}

export function launchAsat(s: GameState, pid: string, satId: string, from: number) {
  const p = getPlayer(s, pid);
  check(s.phase === 'econ_purchase', 'Anti-satellite missiles are fired in the purchase phase');
  check(mastered(p, 'leo'), 'Requires a mastered low orbit');
  check((s.tiles[from]?.cities[pid] ?? 0) > 0, 'Fire from a territory where you have cities');
  const sat = (s.satellites ?? []).find((x) => x.id === satId);
  check(sat && sat.owner !== pid, 'Pick an enemy satellite');
  check(sat!.kind === 'leo', 'Only low-orbit satellites are within reach');
  const g = nearestTile(leoGround(sat!, orbitClock(s)));
  check(hexDistance(from, g.tile) <= ASAT_RANGE, `The satellite is not passing within range (${ASAT_RANGE}) of that territory now`);
  pay(p, ASAT_COST, 'an anti-satellite missile');
  const owner = getPlayer(s, sat!.owner).name;
  const hit = rand(s) < ASAT_PK;
  flight(s, { from, to: g.tile, owner: pid, victim: sat!.owner, kind: 'ASAT', result: hit ? 'hit' : 'missed', sat: { ...leoGround(sat!, orbitClock(s)), body: sat! } });
  if (hit) {
    s.satellites = s.satellites!.filter((x) => x.id !== satId);
    log(s, `${p.name} shot down a low-orbit satellite of ${owner}.`);
  } else log(s, `${p.name} fired an anti-satellite missile at a satellite of ${owner} and missed.`);
}

/** Satellites whose owner fell no longer have ground control. */
export function pruneSatellites(s: GameState) {
  if (s.satellites) s.satellites = s.satellites.filter((x) => s.players.find((p) => p.id === x.owner)?.alive);
}
