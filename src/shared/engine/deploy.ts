// Realism v2 §1: where units stand inside their territory, which way they face, and how dug in they are.
import { UNITS } from '../data';
import { TILES, isLand } from '../map';
import type { Battle, GameState, Stance, Unit } from '../types';
import { check, domainOf, log, nameOf, unfriendlyOwners } from './helpers';
import { bearing } from './airdefense';

/** Highest entrenchment each stance can reach. */
export const DIG_MAX: Record<Stance, number> = { mobile: 0, defend: 2, entrenched: 3 };
/** Entrenchment needed before a unit's battle piece is protected (survives the first hit). */
export const SHIELD_AT: Record<Stance, number> = { mobile: 99, defend: 2, entrenched: 1 };
export const STANCE_LABEL: Record<Stance, string> = { mobile: 'Mobile', defend: 'Defensive', entrenched: 'Entrenched' };

export const angleDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
const clamp01 = (x: number) => Math.max(0.08, Math.min(0.92, x));
/** Locked in a battle that is still being decided. */
export const engaged = (s: GameState, u: Unit) => !!u.battle && s.battles.some((b) => b.id === u.battle && b.stage !== 'done');
export const stanceOf = (u: Unit): Stance => u.stance ?? 'defend';

/** Normalized position just inside the edge facing `toward` (u east, v south). */
function edgePos(tile: number, toward: number, depth = 0.3) {
  const r = (bearing(tile, toward) * Math.PI) / 180;
  return { u: clamp01(0.5 + Math.sin(r) * depth), v: clamp01(0.5 - Math.cos(r) * depth) };
}

/** Bearing from `tile` to the neighbouring tile holding the most hostile strength, if any. */
export function threatBearing(s: GameState, tile: number, owner: string): number | undefined {
  let best = -1, at = -1;
  for (const n of TILES[tile].neighbors) {
    const hostile = new Set(unfriendlyOwners(s, n, owner));
    let w = 0;
    for (const u of Object.values(s.units)) if (u.tile === n && hostile.has(u.owner)) w += UNITS[u.type].cost.dev + 1;
    for (const [o, c] of Object.entries(s.tiles[n].cities)) if (c > 0 && hostile.has(o)) w += c * 2;
    if (w > best) { best = w; at = n; }
  }
  return best > 0 ? bearing(tile, at) : undefined;
}

/** Arrival after a move: stand just inside the border crossed, facing the direction of travel. */
export function placeOnArrival(u: Unit, from: number, dest: number) {
  if (from === dest) return;
  u.pos = edgePos(dest, from, 0.32);
  u.facing = Math.round(bearing(from, dest));
  u.dig = 0;
}

/** A freshly built unit stands near the centre facing the main threat. */
export function placeNew(s: GameState, u: Unit) {
  const f = threatBearing(s, u.tile, u.owner);
  u.facing = Math.round(f ?? 0);
  const h = [...u.id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  u.pos = { u: clamp01(0.5 + ((h % 13) - 6) / 50), v: clamp01(0.5 + (((h >> 4) % 9) - 4) / 40) };
  u.dig = 0;
}

/** Each economic phase: units that stayed put dig in one level deeper (up to their stance's cap). */
export function digIn(s: GameState) {
  for (const u of Object.values(s.units)) {
    if (u.facing === undefined && domainOf(u.type) !== 'air') placeNew(s, u);
    if (domainOf(u.type) !== 'land' || u.carriedBy) { u.dig = 0; continue; }
    if (u.moveUsed > 0 && u.enteredFrom !== undefined) { u.dig = 0; continue; }
    u.dig = Math.min(DIG_MAX[stanceOf(u)], (u.dig ?? 0) + 1);
  }
}

export { leaveCost } from './helpers';

/** Re-aim / change stance of your units. Units already locked in a battle cannot react any more. */
export function deploy(s: GameState, pid: string, a: { unitIds?: string[]; facing?: number; stance?: Stance; auto?: boolean }) {
  check(s.phase !== 'mil_combat', 'Positions are frozen while battles are fought');
  if (a.auto) {
    const plan = autoDeployPlan(s, pid);
    for (const c of plan) apply(s.units[c.id], c.facing, c.stance);
    return;
  }
  const units = (a.unitIds ?? []).map((id) => s.units[id]);
  check(units.length > 0, 'Select units to deploy');
  for (const u of units) {
    check(u && u.owner === pid, 'Not your unit');
    check(!engaged(s, u), `${UNITS[u.type].name} is already engaged`);
    check(domainOf(u.type) !== 'air', 'Aircraft have no ground position');
  }
  if (a.facing !== undefined) check(Number.isFinite(a.facing), 'Bad facing');
  for (const u of units) apply(u, a.facing, a.stance);
}

function apply(u: Unit, facing?: number, stance?: Stance) {
  if (facing !== undefined) {
    const f = ((Math.round(facing) % 360) + 360) % 360;
    // turning a dug-in unit around costs part of its entrenchment
    if (u.facing !== undefined && angleDiff(f, u.facing) > 45 && stanceOf(u) !== 'entrenched') u.dig = Math.max(0, (u.dig ?? 0) - 1);
    u.facing = f;
    if (isLand(u.tile)) u.pos = edgePosFromFacing(f, 0.22);
  }
  if (stance && stance !== stanceOf(u)) {
    u.stance = stance;
    u.dig = Math.min(u.dig ?? 0, DIG_MAX[stance]);
  }
}

function edgePosFromFacing(f: number, depth: number) {
  const r = (f * Math.PI) / 180;
  return { u: clamp01(0.5 + Math.sin(r) * depth), v: clamp01(0.5 - Math.cos(r) * depth) };
}

/** What a sensible commander would change: face the main threat; dig foot units in where threatened. */
export function autoDeployPlan(s: GameState, pid: string) {
  const out: { id: string; facing?: number; stance?: Stance }[] = [];
  const threat = new Map<number, number | undefined>();
  const capital = s.players.find((p) => p.id === pid)?.capitalTile;
  for (const u of Object.values(s.units)) {
    if (u.owner !== pid || engaged(s, u) || u.carriedBy || domainOf(u.type) !== 'land' || !isLand(u.tile)) continue;
    if (!threat.has(u.tile)) threat.set(u.tile, threatBearing(s, u.tile, pid));
    const t = threat.get(u.tile);
    const c: { id: string; facing?: number; stance?: Stance } = { id: u.id };
    if (t !== undefined && (u.facing === undefined || angleDiff(t, u.facing) > 45)) c.facing = Math.round(t);
    const foot = u.type === 'infantry' || u.type === 'artillery' || u.type === 'aaa' || u.type === 'sam';
    const want: Stance = u.type === 'general' ? 'defend' : foot ? (u.tile === capital || t !== undefined ? 'entrenched' : 'defend') : 'mobile';
    if (stanceOf(u) !== want && !(want === 'mobile' && t === undefined)) c.stance = want;
    if (c.facing !== undefined || c.stance) out.push(c);
  }
  return out;
}

// ---------- effect on battles ----------
export type Exposure = 'front' | 'flank' | 'rear';

/** Direction the attack comes from, as a bearing from the battle tile. */
export function attackBearing(s: GameState, b: Battle): number | undefined {
  const counts = new Map<number, number>();
  for (const id of b.force[b.attacker] ?? []) {
    const f = s.units[id]?.enteredFrom;
    if (f !== undefined && f !== b.tile) counts.set(f, (counts.get(f) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((x, y) => y[1] - x[1])[0];
  return top ? bearing(b.tile, top[0]) : undefined;
}

export function exposureOf(u: Unit, from: number | undefined): Exposure {
  if (from === undefined || u.facing === undefined) return 'front';
  if (stanceOf(u) === 'entrenched' && (u.dig ?? 0) >= 3) return 'front'; // all-round positions
  const d = angleDiff(u.facing, from);
  return d <= 60 ? 'front' : d <= 120 ? 'flank' : 'rear';
}

/** How badly the defenders are caught: decided by the majority of their ground units. */
export function battleExposure(s: GameState, b: Battle): { kind: Exposure; from?: number } {
  if (b.domain !== 'land') return { kind: 'front' };
  const from = attackBearing(s, b);
  const units = (b.force[b.defender] ?? []).map((id) => s.units[id]).filter((u) => u && domainOf(u.type) === 'land');
  if (!units.length || from === undefined) return { kind: 'front', from };
  const ex = units.map((u) => exposureOf(u, from));
  const rear = ex.filter((e) => e === 'rear').length, side = ex.filter((e) => e !== 'front').length;
  const kind: Exposure = rear * 2 > units.length ? 'rear' : side * 2 > units.length ? 'flank' : 'front';
  return { kind, from };
}

/** Whether this defender's piece starts the battle protected by its positions. */
export function isShielded(u: Unit | undefined) {
  return !!u && domainOf(u.type) === 'land' && (u.dig ?? 0) >= SHIELD_AT[stanceOf(u)];
}

export function logExposure(s: GameState, b: Battle, kind: Exposure) {
  if (kind === 'front') return;
  log(s, `${nameOf(s, b.attacker)} caught ${nameOf(s, b.defender)} ${kind === 'rear' ? 'from behind' : 'on the flank'} in ${TILES[b.tile].name}.`);
}
