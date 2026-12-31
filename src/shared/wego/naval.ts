// What warships carry beside their guns: anti-ship and cruise missiles, SM-2 and SM-6 against aircraft and missiles,
// guns of last resort, torpedoes, depth charges and mines. Missiles and torpedoes are on their way for some steps, so
// that the other side can still stop them. Everything is plain JSON and rolled with the battle's own dice.
import { Cover, type Battlefield } from '../battlefield';
import type { UnitType } from '../types';
import { ARMS, ASM, CRUISE, MINE, SM, WORTH, type Magazine, type Tier } from './stats';
import { active, angleDiff, armourFacing, cellIdx, loseStrength, pierce, protection, rnd, stat, STEPS, type Order, type WBattle, type WSide, type WUnit } from './sim';

/** What an event was done with. */
export type Arm = 'gun' | 'torp' | 'dc' | 'asroc' | 'asm' | 'cruise' | 'sam' | 'sm2' | 'sm6' | 'ciws' | 'aaa' | 'mine';

/** Something on its way within a round: a pack of missiles, or a torpedo or depth charge with its odds. */
export interface Flight {
  i: number; w: Arm; a: string; side: WSide; b?: string; at: [number, number]; from: [number, number];
  until: number; n: number;
  p?: number; pen?: number; soft?: number;   // `p` for missiles: the chance of each to hit
}
export interface Minefield { side: WSide; x: number; y: number; r: number; n: number; /** the other side has met it */ known?: boolean }

const dist = (a: { x: number; y: number }, x: number, y: number) => Math.hypot(a.x - x, a.y - y);
const by = (b: WBattle, id?: string) => b.units.find((u) => u.id === id);
const there = (u?: WUnit): u is WUnit => !!u && u.state !== 'dead' && u.state !== 'gone';
const afloat = (f: Battlefield, u: WUnit) => !!stat(u).naval && f.cover[cellIdx(f, u.x, u.y)] === Cover.Water;

/** Its magazine; battles begun before there were any get a full one. */
export function stock(u: WUnit): Magazine | undefined {
  const a = ARMS[u.type]; if (!a) return undefined;
  return (u.mag ??= { ...a.mag });
}
export const tierOf = (b: WBattle, side: WSide): Tier => b.sm?.[side] ?? 0;
/** The missile a ship puts up against what flies: by the research of its nation, and only while the magazine lasts. */
export function guard(b: WBattle, u: WUnit) {
  const a = ARMS[u.type]; if (!a?.sam) return null;
  const t = a.aegis && (stock(u)?.sam ?? 0) > 0 ? tierOf(b, u.side) : 0;
  return { ...SM[t], channels: SM[t].channels + (u.type === 'cruiser' && t ? 1 : 0), w: (['sam', 'sm2', 'sm6'] as const)[t] };
}
/** Reach and chance of a unit against aircraft over the field. */
export function antiAir(b: WBattle, u: WUnit): { range: number; pk: number; w: Arm } | null {
  const aa = stat(u).aa; if (!aa) return null;
  const g = guard(b, u); if (!g || g.w === 'sam') return { ...aa, w: u.type === 'aaa' ? 'aaa' : 'sam' };
  return { range: Math.max(aa.range, g.range), pk: aa.pk + g.air, w: g.w };
}
export const spend = (u: WUnit, w: Arm) => { if (w === 'sm2' || w === 'sm6') { const m = stock(u)!; m.sam = Math.max(0, m.sam! - 1); } };

const nextNo = (b: WBattle) => (b.shots = (b.shots ?? 0) + 1);
/** Steps a missile needs: out of its cell, over, and down on its target. */
const flightTime = (d: number) => 3 + Math.ceil(d / 3000);
export const torpedoTime = (d: number) => Math.max(2, Math.ceil(d / 560));

/** The other side sees where it came from. */
function reveal(b: WBattle, u: WUnit, s: number) {
  const foe: WSide = u.side === 'A' ? 'D' : 'A';
  u.reveal = 6;
  if (!b.visible[foe].includes(u.id)) b.visible[foe].push(u.id);
  if (b.seen) b.seen[foe][u.id] = s;
  b.intel[foe][u.id] = [Math.round(u.x), Math.round(u.y), b.round];
}

/** The ship an anti-ship missile of `u` does most good against now. */
function prey(b: WBattle, u: WUnit): WUnit | undefined {
  const may = (e?: WUnit): e is WUnit => there(e) && e.side !== u.side && !!stat(e).naval && !stat(e).sub && dist(e, u.x, u.y) <= ASM.range && b.visible[u.side].includes(e.id);
  const told = u.order.k === 'target' || u.order.k === 'salvo' ? by(b, u.order.id) : undefined;
  if (may(told)) return told;
  if (u.order.k === 'salvo') return undefined;   // it waits for that one ship
  const watch = u.order.k === 'overwatch' ? u.order : null, look = (e: WUnit) => !watch || angleDiff((Math.atan2(e.x - u.x, u.y - e.y) * 180) / Math.PI, watch.bearing) <= (watch.arc ?? 120) / 2;
  let best: WUnit | undefined, most = 0;
  for (const e of b.units) {
    if (!may(e) || e.state === 'routed' || !look(e)) continue;
    if (stat(u).sub && dist(e, u.x, u.y) <= stat(u).weapon!.range) continue;   // within reach of its torpedoes a submarine keeps its missiles, and its secret
    const coming = (b.fly ?? []).reduce((q, x) => q + (x.w === 'asm' && x.b === e.id ? x.n : 0), 0);
    const v = ((WORTH[e.type] ?? 1) * pierce(armourFacing(e, u.x, u.y), ASM.pen, ASM.soft)) / (1 + coming) / Math.max(1, e.str - coming * 0.5);
    if (v > most) { most = v; best = e; }
  }
  return best;
}

function launch(b: WBattle, u: WUnit, w: 'asm' | 'cruise', at: [number, number], n: number, s: number, target?: string, p?: number) {
  const until = s + flightTime(dist(u, at[0], at[1])), i = nextNo(b);
  (b.fly ??= []).push({ i, w, a: u.id, side: u.side, b: target, at, from: [u.x, u.y], until, n, ...(p ? { p } : {}) });
  b.events.push({ s, k: 'launch', a: u.id, b: target, w, n, i, until, x: Math.round(at[0]), y: Math.round(at[1]) });
  reveal(b, u, s);
}

/** Orders for the weapons, and missiles fired without being told. */
function fireMissiles(b: WBattle, f: Battlefield, s: number) {
  for (const u of b.units) {
    const m = u.state === 'ok' ? stock(u) : undefined; if (!m) continue;
    const o = u.order;
    u.mcd = Math.max(0, (u.mcd ?? 0) - 22.5);
    if (o.k === 'cruise' && s >= 2 && (m.cruise ?? 0) > 0) {
      const e = by(b, o.id), at: [number, number] = there(e) && b.visible[u.side].includes(e.id) ? [e.x, e.y] : o.at, n = Math.min(CRUISE.volley, m.cruise!);
      if (s + flightTime(dist(u, at[0], at[1])) < STEPS) { m.cruise! -= n; launch(b, u, 'cruise', at, n, s, there(e) ? e.id : undefined); u.order = { k: 'hold' }; }
      continue;
    }
    if (o.k === 'mine' && s >= 4 && (m.mine ?? 0) > 0) {
      const d = dist(u, o.at[0], o.at[1]), k = Math.min(1, MINE.reach / Math.max(1, d)), x = u.x + (o.at[0] - u.x) * k, y = u.y + (o.at[1] - u.y) * k;
      if (f.cover[cellIdx(f, x, y)] === Cover.Water) {
        m.mine!--; (b.mines ??= []).push({ side: u.side, x: Math.round(x), y: Math.round(y), r: MINE.r, n: MINE.n });
        b.events.push({ s, k: 'lay', a: u.id, w: 'mine', x: Math.round(x), y: Math.round(y) });
      }
      u.order = { k: 'hold' }; continue;
    }
    if (!(m.asm! > 0) || o.k === 'retreat' || o.k === 'cruise' || u.mcd > 0 || !afloat(f, u)) continue;
    const e = prey(b, u); if (!e || s + flightTime(dist(u, e.x, e.y)) >= STEPS) continue;
    const n = o.k === 'salvo' ? m.asm! : Math.min(ASM.volley, m.asm!);
    m.asm! -= n; u.mcd = ASM.rest;
    launch(b, u, 'asm', [e.x, e.y], n, s, e.id, n > ASM.volley ? ASM.rush : ASM.hit);
    if (o.k === 'salvo') u.order = { k: 'target', id: e.id };
  }
}

/** Two steps before they arrive: ships within reach put up their missiles, ground batteries theirs. */
function intercept(b: WBattle, x: Flight, s: number, used: Record<string, number>) {
  const t = by(b, x.b), at: [number, number] = x.w === 'asm' && there(t) ? [t.x, t.y] : x.at;
  for (const g of b.units) {
    if (g.side === x.side || !active(g) || x.n <= 0) continue;
    const ship = guard(b, g), aa = stat(g).aa, gun = !ship && aa && !stat(g).naval ? { range: aa.range, pk: g.type === 'sam' ? 0.4 : 0.15, channels: 2, w: (g.type === 'sam' ? 'sam' : 'aaa') as Arm } : null, by2 = ship ?? gun;
    if (!by2 || dist(g, at[0], at[1]) > by2.range) continue;
    for (let left = by2.channels - (used[g.id] ?? 0); left > 0 && x.n > 0; left--) {
      if (ship && ship.w !== 'sam' && !(stock(g)!.sam! > 0)) break;
      used[g.id] = (used[g.id] ?? 0) + 1; spend(g, by2.w);
      const hit = rnd(b) < by2.pk * (0.5 + g.str / 6);
      if (hit) x.n--;
      b.events.push({ s, k: 'stop', a: g.id, b: x.a, w: by2.w, i: x.i, n: hit ? 1 : 0 });
    }
  }
}
/** One step before: the ship's own fast guns. */
function lastDitch(b: WBattle, x: Flight, s: number) {
  const t = by(b, x.b), pk = t && ARMS[t.type]?.ciws; if (!pk || !active(t!)) return;
  for (let k = Math.min(2, x.n); k > 0; k--) if (rnd(b) < pk) { x.n--; b.events.push({ s, k: 'stop', a: t!.id, b: x.a, w: 'ciws', i: x.i, n: 1 }); }
}

function arrive(b: WBattle, f: Battlefield, x: Flight, s: number) {
  const who = by(b, x.a), name = (u?: WUnit) => u?.type ?? 'nobody';
  if (x.w === 'asm') {
    const t = by(b, x.b); let hurt = 0; const n0 = x.n;
    for (let k = 0; k < x.n && there(t); k++) {
      if (rnd(b) >= x.p! * (0.6 + 0.4 * Math.min(1, stat(t).size))) { b.events.push({ s, k: 'miss', a: x.a, b: t.id, w: 'asm' }); continue; }
      t.supp = Math.min(1.2, t.supp + 0.15);
      const c = pierce(armourFacing(t, x.from[0], x.from[1]), ASM.pen, ASM.soft);
      if (c >= 1 || (c > 0 && rnd(b) < c)) { loseStrength(b, t, s, x.a, 'asm'); hurt++; } else b.events.push({ s, k: 'hit', a: x.a, b: t.id, w: 'asm' });
    }
    b.log.push(`R${b.round}: anti-ship missiles from ${name(who)} at ${name(t)} — ${n0 ? `${hurt} of ${n0} went home` : 'all shot down'}`);
    return;
  }
  if (x.w === 'cruise') {
    const t = by(b, x.b), at: [number, number] = there(t) && b.visible[x.side].includes(t.id) ? [t.x, t.y] : x.at; let hurt = 0;
    if (x.n) b.events.push({ s, k: 'blast', a: x.a, w: 'cruise', i: x.i, x: Math.round(at[0]), y: Math.round(at[1]), r: CRUISE.r });
    for (let k = 0; k < x.n; k++) for (const e of b.units) {
      if (!there(e) || stat(e).sub || dist(e, at[0], at[1]) > CRUISE.r) continue;
      const near = 1 - dist(e, at[0], at[1]) / CRUISE.r;
      e.supp = Math.min(1.2, e.supp + 0.2 + 0.2 * near);
      const c = pierce(stat(e).armour[2], CRUISE.pen, CRUISE.soft);
      if (rnd(b) < CRUISE.hit * (0.35 + 0.65 * near) * (1 - protection(f, e) * 0.5) * c) { loseStrength(b, e, s, x.a, 'cruise'); hurt++; } else b.events.push({ s, k: 'hit', a: x.a, b: e.id, w: 'cruise' });
    }
    b.log.push(`R${b.round}: cruise missiles from ${name(who)} — ${x.n ? `${hurt} strength lost at the target` : 'all shot down'}`);
    return;
  }
  // a torpedo or a depth charge, with the odds it had when it left
  const e = by(b, x.b); if (there(e)) land(b, x.a, e, x.p!, x.pen!, x.soft!, s, x.from, x.w);
}

/** A shot meets its target, or does not. */
export function land(b: WBattle, a: string, e: WUnit, p: number, pen: number, soft: number, s: number, from: [number, number], w?: Arm) {
  const shake = stat(e).naval ? 0.35 : 1, how = w && w !== 'gun' ? { w } : {};
  if (rnd(b) < p) {
    e.supp = Math.min(1.2, e.supp + 0.3 * shake);
    const c = pierce(armourFacing(e, from[0], from[1]), pen, soft);
    if (c >= 1 || (c > 0 && rnd(b) < c)) loseStrength(b, e, s, a, w);
    else b.events.push({ s, k: 'hit', a, b: e.id, ...how });
  } else { e.supp = Math.min(1.2, e.supp + 0.05 * shake); b.events.push({ s, k: 'miss', a, b: e.id, ...how }); }
}
/** Sends a torpedo or a depth charge on its way. */
export function run(b: WBattle, u: WUnit, e: WUnit, w: Arm, until: number, p: number, pen: number, soft: number) {
  const i = nextNo(b); (b.fly ??= []).push({ i, w, a: u.id, side: u.side, b: e.id, at: [e.x, e.y], from: [u.x, u.y], until, n: 1, p, pen, soft }); return i;
}

function overMines(b: WBattle, f: Battlefield, s: number) {
  for (const m of b.mines ?? []) for (const u of b.units) {
    if (m.n <= 0 || u.side === m.side || !there(u) || !afloat(f, u) || dist(u, m.x, m.y) > m.r) continue;
    if (rnd(b) >= (u.moving ? (u.moving === 'careful' ? MINE.risk * 0.5 : MINE.risk) : MINE.risk * 0.2) * (stat(u).sub ? 0.7 : 1)) continue;
    m.n--; m.known = true;
    b.events.push({ s, k: 'boom', b: u.id, w: 'mine', x: Math.round(u.x), y: Math.round(u.y) });
    b.log.push(`R${b.round}: ${u.type} ${u.id} struck a mine`);
    if (rnd(b) < pierce(stat(u).armour[2], MINE.pen, 0.9)) loseStrength(b, u, s, undefined, 'mine');
  }
  if (b.mines) b.mines = b.mines.filter((m) => m.n > 0);
}

/** Everything of this file in one step of a round. */
export function seaStep(b: WBattle, f: Battlefield, s: number) {
  const used: Record<string, number> = {};
  for (const x of b.fly ?? []) {
    const flies = x.w === 'asm' || x.w === 'cruise';
    if (flies && x.until - 2 === s) intercept(b, x, s, used);
    else if (x.w === 'asm' && x.until - 1 === s) lastDitch(b, x, s);
    else if (x.until <= s) arrive(b, f, x, s);
  }
  if (b.fly) b.fly = b.fly.filter((x) => x.until > s);
  overMines(b, f, s);
  fireMissiles(b, f, s);
}

/** An order for the weapons of a ship, if it can carry it out; other orders pass as they are. */
export function seaOrder(b: WBattle, u: WUnit, o: Order): Order | null {
  const spot = (at: unknown): at is [number, number] => Array.isArray(at) && at.length === 2 && at.every((v) => Number.isFinite(v));
  const m = stock(u);
  if (o.k === 'salvo') { const e = by(b, o.id); return m?.asm && e && e.side !== u.side && stat(e).naval && !stat(e).sub ? { k: 'salvo', id: e.id } : null; }
  if (o.k === 'cruise') return m?.cruise && spot(o.at) ? { k: 'cruise', at: [o.at[0], o.at[1]], ...(typeof o.id === 'string' && by(b, o.id) ? { id: o.id } : {}) } : null;
  if (o.k === 'mine') return m?.mine && spot(o.at) ? { k: 'mine', at: [o.at[0], o.at[1]] } : null;
  return o;
}
/** Ships that can reach a battle on land from the sea next to it. */
export const SHORE: UnitType[] = ['battleship', 'cruiser', 'destroyer', 'submarine'];
