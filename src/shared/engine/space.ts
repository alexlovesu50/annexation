// Space (design §8): satellites lift the fog of war, forecast the weather and help in battle.
// Geostationary satellites watch a fixed territory and its neighbours; low-orbit satellites sweep
// the globe, their ground point moving every phase. Everything here is pure and deterministic.
import { ASAT_COST, ASAT_PK, ASAT_RANGE, MAX_SATELLITES, SAT_COST, SPACE_TECH_COST } from '../data';
import { TILES, hexDistance } from '../map';
import { rand } from '../rng';
import type { GameState, Satellite } from '../types';
import { check, getPlayer, log, newId, pay } from './helpers';
import { alliesOf } from './worldrules';

// ---------- the orbital clock ----------
const SLOT: Partial<Record<GameState['phase'], number>> = {
  econ_reconstitute: 0, econ_upkeep: 1, econ_purchase: 2, mil_move: 3, mil_combat: 4, mil_aftermove: 5, mil_noncombat: 6,
};
/** Advances once per sub-phase: low-orbit satellites move on every tick. */
export const orbitClock = (s: Pick<GameState, 'turn' | 'phase'>) => s.turn * 8 + (SLOT[s.phase] ?? 0);
const ORBIT_STEP = 137.5; // degrees along the orbit per tick (several revolutions between phases)
const EARTH_TURN = 22.5;  // the globe turns under the orbit, degrees per tick

// ---------- geography ----------
const RAD = Math.PI / 180;
let ll: { lat: number; lon: number }[] | null = null;
const tileLL = () => (ll ??= TILES.map((t) => ({ lat: 78 - t.y / 6, lon: ((t.x / 6 - 169 + 540) % 360) - 180 })));
const arc = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const c = Math.sin(a.lat * RAD) * Math.sin(b.lat * RAD) + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((a.lon - b.lon) * RAD);
  return Math.acos(Math.max(-1, Math.min(1, c))) / RAD;
};
export function nearestTile(p: { lat: number; lon: number }): { tile: number; deg: number } {
  let tile = 0, deg = Infinity;
  tileLL().forEach((q, i) => { const d = arc(p, q); if (d < deg) { deg = d; tile = i; } });
  return { tile, deg };
}
export const tileLatLon = (t: number) => tileLL()[t];

/** Where a low-orbit satellite is over the ground at a given clock. */
export function leoGround(sat: Satellite, clock: number) {
  const k = clock - sat.launched, u = ((sat.phase ?? 0) + k * ORBIT_STEP) * RAD, inc = (sat.inc ?? 60) * RAD;
  const lat = Math.asin(Math.sin(inc) * Math.sin(u)) / RAD;
  const lon = (sat.node ?? 0) + Math.atan2(Math.cos(inc) * Math.sin(u), Math.cos(u)) / RAD - k * EARTH_TURN;
  return { lat, lon: ((((lon + 180) % 360) + 360) % 360) - 180 };
}

/** Territories a satellite sees right now. */
export function satCoverage(s: Pick<GameState, 'turn' | 'phase'>, sat: Satellite): number[] {
  let c: number;
  if (sat.kind === 'geo') c = sat.tile ?? -1;
  else { const n = nearestTile(leoGround(sat, orbitClock(s))); c = n.deg < 10 ? n.tile : -1; }
  return c < 0 ? [] : [c, ...TILES[c].neighbors];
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
  return seen;
}

// ---------- actions ----------
export function researchSpace(s: GameState, pid: string) {
  const p = getPlayer(s, pid);
  check(s.phase === 'econ_purchase', 'Research happens in the purchase phase');
  check(!p.hasSpace, 'Already researched');
  pay(p, SPACE_TECH_COST, 'Space Launch');
  p.hasSpace = true;
  log(s, `${p.name} can now launch satellites.`);
}

export function launchSatellite(s: GameState, pid: string, kind: 'geo' | 'leo', tile: number) {
  const p = getPlayer(s, pid);
  check(s.phase === 'econ_purchase', 'Launches happen in the purchase phase');
  check(p.hasSpace, 'Requires Space Launch');
  check(p.alive && p.capitalTile !== null, 'You need a capital to launch from');
  check((s.satellites ?? []).filter((x) => x.owner === pid).length < MAX_SATELLITES, `At most ${MAX_SATELLITES} satellites`);
  if (kind === 'geo') aimable(tile);
  pay(p, SAT_COST[kind], kind === 'geo' ? 'a geostationary satellite' : 'a low-orbit satellite');
  const sat: Satellite = { id: newId(s, 'sat'), owner: pid, kind, launched: orbitClock(s) };
  if (kind === 'geo') { sat.tile = tile; sat.aimedTurn = s.turn; }
  else { sat.inc = 50 + Math.floor(rand(s) * 48); sat.node = Math.floor(rand(s) * 360) - 180; sat.phase = Math.floor(rand(s) * 360); }
  (s.satellites ??= []).push(sat);
  log(s, `${p.name} launched a ${kind === 'geo' ? 'geostationary' : 'low-orbit'} satellite.`);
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
  check(p.hasSpace, 'Requires Space Launch');
  check((s.tiles[from]?.cities[pid] ?? 0) > 0, 'Fire from a territory where you have cities');
  const sat = (s.satellites ?? []).find((x) => x.id === satId);
  check(sat && sat.owner !== pid, 'Pick an enemy satellite');
  check(sat!.kind === 'leo', 'Geostationary satellites are out of reach');
  const g = nearestTile(leoGround(sat!, orbitClock(s)));
  check(hexDistance(from, g.tile) <= ASAT_RANGE, `The satellite is not passing within range (${ASAT_RANGE}) of that territory now`);
  pay(p, ASAT_COST, 'an anti-satellite missile');
  const owner = getPlayer(s, sat!.owner).name;
  if (rand(s) < ASAT_PK) {
    s.satellites = s.satellites!.filter((x) => x.id !== satId);
    log(s, `${p.name} shot down a low-orbit satellite of ${owner}.`);
  } else log(s, `${p.name} fired an anti-satellite missile at a satellite of ${owner} and missed.`);
}

/** Satellites whose owner fell no longer have ground control. */
export function pruneSatellites(s: GameState) {
  if (s.satellites) s.satellites = s.satellites.filter((x) => s.players.find((p) => p.id === x.owner)?.alive);
}
