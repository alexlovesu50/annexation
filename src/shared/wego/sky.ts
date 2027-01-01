// The air battle: aircraft over the target of an escorted raid. Same shape as the battles on land and sea (both sides
// give orders, then a round plays out at once), but a round is ten seconds of flying, everybody sees everybody on radar,
// and height counts: whoever is above shoots better, and climbing costs speed.
import type { BotStyle, UnitType } from '../types';
import { MAX_ROUNDS, STEPS, active, angleDiff, bearing, fieldOf, fieldSize, homeEdge, rnd, type Order, type WBattle, type WInput, type WSide, type WUnit } from './sim';

/** Seconds of a step: a round has STEPS of them. */
const DT = 0.25;
/** Low, middle and high flight levels, metres above the ground. */
export const LEVELS = [1200, 3000, 4800] as const;
export type Level = 0 | 1 | 2;
/** Metres and degrees a second. The circle an aircraft flies is speed / turn: about 860 m for a fighter, 1,350 m for a
 *  bomber. `roll`: how fast it gets into a turn and out of it, degrees a second in each second. */
interface Plane { speed: number; turn: number; dodge: number; climb: number; roll: number }
export const PLANE: Partial<Record<UnitType, Plane>> = {
  fighter: { speed: 270, turn: 18, dodge: 24, climb: 180, roll: 30 },
  bomber: { speed: 150, turn: 6.4, dodge: 10, climb: 80, roll: 7 },
};
/** Bombers come in high; their escort flies this much lower, between them and those who climb up to them. */
const COVER = 700;
/** A pass: in from the quarter behind him, a short burst, away over him and round again. Steps away, degrees off, metres up. */
const PASS = { steps: 11, off: 62, up: 420, close: 380, aside: 420, behind: 650 };
/** Missiles reach this far on a clear day, straight ahead; cannon only close by. */
export const MISSILE = { range: 4500, cone: 30, speed: 900, load: 4, reload: 3, hit: 0.6 };
export const CANNON = { range: 900, cone: 20, reload: 1.5, hit: 0.3 };
const TURRET = { range: 800, hit: 0.1 };
/** Distance from the target at which the bombs go. */
const RELEASE = 260, LANE = 850;
export const missileRange = (vis: number) => MISSILE.range * (0.6 + 0.4 * vis);
export const isPlane = (t: UnitType) => !!PLANE[t];
export const levelOf = (alt: number): Level => (alt < 2100 ? 0 : alt < 3900 ? 1 : 2);

type P3 = { x: number; y: number; alt?: number };
const flat = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y);
const far = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, (a.alt ?? 0) - (b.alt ?? 0));
const to = (a: P3, b: P3) => bearing(a.x, a.y, b.x, b.y);
const turnTo = (from: number, want: number) => ((want - from + 540) % 360) - 180;
const ahead = (x: number, y: number, deg: number, m: number): [number, number] => [x + Math.sin((deg * Math.PI) / 180) * m, y - Math.cos((deg * Math.PI) / 180) * m];
const foesOf = (b: WBattle, side: WSide) => b.units.filter((u) => u.side !== side && active(u));
const nearestTo = (p: P3, list: WUnit[]) => list.reduce<WUnit | undefined>((best, u) => (!best || far(p, u) < far(p, best) ? u : best), undefined);

/** Heading of the attackers, from their edge to the other side. */
const inward = (b: WBattle) => ({ S: 0, N: 180, E: 270, W: 90 })[homeEdge(fieldOf(b), 'A')];

function plane(b: WBattle, u: { id: string; owner: string; type: UnitType }, side: WSide, i: number, n: number, load = 1): WUnit {
  const S = fieldSize(fieldOf(b)), dir = inward(b), off = (i - (n - 1) / 2) * Math.min(900, (S * 0.7) / Math.max(1, n)), fighter = u.type === 'fighter';
  const back = side === 'A' ? -S / 2 + 500 + (fighter ? 700 : 0) : S / 2 - 500 - (i % 2) * 300;
  const [ax, ay] = ahead(S / 2, S / 2, dir, back), [x, y] = ahead(ax, ay, dir + 90, off);
  const k = (v: number) => Math.round(Math.max(200, Math.min(S - 200, v)));
  return {
    id: u.id, owner: u.owner, side, type: u.type, x: k(x), y: k(y), alt: fighter ? LEVELS[1] + (side === 'A' ? LEVELS[2] - LEVELS[1] - COVER : 600) : LEVELS[2], facing: side === 'A' ? dir : (dir + 180) % 360,
    str: 3, supp: 0, state: 'ok', dug: 0, order: { k: 'hold' }, moving: null, cd: 0, reveal: 0, ambush: false, moved: false,
    ...(fighter ? { msl: Math.max(2, Math.round(MISSILE.load * load)) } : {}),
  };
}

/** Nobody waits for an order to do what he came for: bombers go in, escorts stay with them, interceptors go for the bombers. */
export function skyDefault(b: WBattle, u: WUnit): Order {
  if (u.type === 'bomber') return { k: 'bomb' };
  const near = (list: WUnit[]) => nearestTo(u, list);
  if (u.side === 'A') { const c = near(b.units.filter((x) => x.side === 'A' && x.type === 'bomber' && active(x))); if (c) return { k: 'escort', id: c.id }; }
  const t = near(foesOf(b, u.side).filter((x) => x.type === 'bomber')) ?? near(foesOf(b, u.side));
  return t ? { k: 'target', id: t.id } : { k: 'hold' };
}

function look(b: WBattle) {
  for (const side of ['A', 'D'] as WSide[]) {
    b.visible[side] = foesOf(b, side).map((u) => u.id);
    for (const u of foesOf(b, side)) b.intel[side][u.id] = [Math.round(u.x), Math.round(u.y), b.round];
  }
}

export function startSky(b: WBattle, inp: WInput) {
  b.sky = true;
  const S = fieldSize(fieldOf(b));
  b.objective = ahead(S / 2, S / 2, inward(b), S * 0.2).map(Math.round) as [number, number];
  for (const side of ['A', 'D'] as WSide[]) for (const kind of ['bomber', 'fighter'] as const) {
    const list = inp.units.filter((u) => (u.owner === inp.attacker) === (side === 'A') && u.type === kind);
    list.forEach((u, i) => b.units.push(plane(b, u, side, i, list.length, u.load)));
  }
  for (const u of b.units) { b.start[u.side] += 3; u.order = skyDefault(b, u); }
  look(b);
}

/** Fighters that arrive while the battle is on come in at their side's edge. */
export function joinSky(b: WBattle, u: { id: string; owner: string; type: UnitType }, side: WSide, load: number) {
  if (!isPlane(u.type)) return;
  const n = b.units.filter((x) => x.side === side).length, p = plane(b, u, side, (n * 3) % 7, 7, load);
  b.units.push(p); p.order = skyDefault(b, p); b.start[side] += 3;
  look(b);
  b.log.push(`R${b.round}: ${u.type} ${u.id} joins the ${side === 'A' ? 'attack' : 'defence'} in support`);
}

const isLevel = (v: unknown): v is Level => v === 0 || v === 1 || v === 2;
/** Orders come from outside: only what this aircraft can really do is taken. */
export function skyOrder(b: WBattle, u: WUnit, o: Order): Order | null {
  const alt = 'alt' in o && isLevel(o.alt) ? { alt: o.alt } : {}, S = fieldSize(fieldOf(b));
  switch (o?.k) {
    case 'fly': {
      if (!Array.isArray(o.to) || !Number.isFinite(o.to[0]) || !Number.isFinite(o.to[1])) return null;
      const k = (v: number) => Math.round(Math.max(500, Math.min(S - 500, v)));
      return { k: 'fly', to: [k(o.to[0]), k(o.to[1])], ...alt };
    }
    case 'target': return u.type === 'fighter' && b.units.some((x) => x.id === o.id && x.side !== u.side) ? { k: 'target', id: o.id } : null;
    case 'escort': return u.type === 'fighter' && o.id !== u.id && b.units.some((x) => x.id === o.id && x.side === u.side) ? { k: 'escort', id: o.id } : null;
    case 'bomb': return u.type === 'bomber' && u.side === 'A' ? { k: 'bomb', ...alt } : null;
    case 'evade': case 'hold': return { k: o.k, ...alt };
    case 'retreat': return { k: 'retreat' };
    default: return null;
  }
}

/** Bombers fly abreast: where this one lets go of its bombs. */
function lane(b: WBattle, u: WUnit): [number, number] {
  const wing = b.units.filter((x) => x.type === 'bomber' && x.side === u.side), i = wing.indexOf(u) - (wing.length - 1) / 2;
  return ahead(b.objective[0], b.objective[1], inward(b) + 90, i * LANE);
}

interface Way { head: number; alt: number; pace: number; dodge?: boolean }
/** Where an aircraft wants to go this moment. */
function steer(b: WBattle, u: WUnit, s: number, S: number): Way {
  const o = u.order, foes = foesOf(b, u.side), here = u.alt!, level = (d: number) => ('alt' in o && o.alt !== undefined ? LEVELS[o.alt] : d);
  const chase = (t: WUnit): Way => {
    // away from the last pass: out to one side and up, then round again
    if (u.brk && u.brk[0] > 0) { u.brk[0]--; return { head: u.brk[1], alt: Math.min(u.brk[2], t.alt! + PASS.up), pace: 1 }; }
    u.brk = undefined;
    const d = flat(u, t), off = angleDiff(to(u, t), u.facing), tail = angleDiff(t.facing, to(u, t));
    // too close, or past him: break off
    if (d < PASS.close || (d < 700 && off > 75)) {
      const side = turnTo(t.facing, u.facing) || (b.units.indexOf(u) % 2 ? 1 : -1);
      u.brk = [PASS.steps, (u.facing + Math.sign(side) * PASS.off + 360) % 360, u.alt! + PASS.up]; return { head: u.brk[1], alt: u.brk[2], pace: 1 };
    }
    // aim ahead of him; from abeam or in front, at the quarter behind him on the side one comes from
    const lead = Math.min(3, far(u, t) / 700) * PLANE[t.type]!.speed, [x, y] = ahead(t.x, t.y, t.facing, lead);
    if (d < 3200 && tail > 70 && t.type === 'bomber') {
      const side = turnTo(t.facing, to(t, u)) >= 0 ? 90 : -90, [bx, by] = ahead(x, y, t.facing, -PASS.behind), [qx, qy] = ahead(bx, by, t.facing + side, PASS.aside);
      return { head: to(u, { x: qx, y: qy }), alt: t.alt! + 250, pace: 1 };
    }
    return { head: to(u, d < 900 && tail < 60 ? t : { x, y }), alt: t.alt! + 150, pace: 1 };
  };
  const goal = (x: number, y: number, alt: number, pace = 1): Way => ({ head: to(u, { x, y }), alt, pace });
  switch (o.k) {
    case 'bomb': return goal(...lane(b, u), level(here));
    case 'retreat': {
      const e = homeEdge(fieldOf(b), u.side), at = { N: [u.x, -9999], S: [u.x, S + 9999], E: [S + 9999, u.y], W: [-9999, u.y] }[e];
      return goal(at[0], at[1], here);
    }
    case 'evade': {
      const swing = Math.sin(((s + b.round * STEPS) * DT * Math.PI) / 3 + b.units.indexOf(u));
      if (u.type === 'bomber' && u.side === 'A') return { head: to(u, { x: lane(b, u)[0], y: lane(b, u)[1] }) + swing * 65, alt: level(here + swing * 400), pace: 1, dodge: true };
      const t = nearestTo(u, foes); if (!t) break;
      // break across his line of flight, then away
      const away = to(t, u), side = turnTo(away, u.facing) >= 0 ? 1 : -1;
      return { head: away + side * (55 + swing * 35), alt: level(here + swing * 600), pace: 0.95, dodge: true };
    }
    case 'target': {
      const t = foes.find((x) => x.id === o.id);
      if (t) return chase(t);
      const next = skyDefault(b, u); u.order = next.k === 'escort' ? next : next.k === 'target' ? next : { k: 'hold' };
      break;
    }
    case 'escort': {
      const c = b.units.find((x) => x.id === o.id && active(x));
      if (!c) { u.order = skyDefault(b, u); break; }
      const threat = nearestTo(c, foes.filter((x) => x.type === 'fighter' && Math.min(far(x, c), far(x, u) + 600) < 5200));
      if (threat) return chase(threat);
      const side = b.units.filter((x) => x.side === u.side && x.type === 'fighter').indexOf(u) % 2 ? 90 : -90, [ax, ay] = ahead(c.x, c.y, c.facing, 900), [x, y] = ahead(ax, ay, c.facing + side, 450);
      const gap = Math.hypot(x - u.x, y - u.y), front = angleDiff(to(u, { x, y }), u.facing) < 90;
      return gap < 700 ? { head: c.facing, alt: c.alt! - COVER, pace: front ? 0.8 : 0.62 } : goal(x, y, c.alt! - COVER, gap > 1500 ? 1 : 0.85);
    }
    case 'fly': {
      if (Math.hypot(o.to[0] - u.x, o.to[1] - u.y) > 350) return goal(o.to[0], o.to[1], level(here));
      u.order = { k: 'hold', ...(o.alt !== undefined ? { alt: o.alt } : {}) }; u.post = [Math.round(u.x), Math.round(u.y)];
      break;
    }
    default: break;
  }
  // on patrol: circle the post, and go for whoever comes near it
  const post = (u.post ??= [Math.round(u.x), Math.round(u.y)]);
  const guest = u.type === 'fighter' ? nearestTo(u, foes.filter((x) => Math.hypot(x.x - post[0], x.y - post[1]) < 3800)) : undefined;
  if (guest) return chase(guest);
  const d = Math.hypot(post[0] - u.x, post[1] - u.y);
  return { head: d > 1100 ? to(u, { x: post[0], y: post[1] }) : u.facing + 60, alt: level(here), pace: 0.72 };
}

function fly(b: WBattle, u: WUnit, s: number, S: number) {
  const P = PLANE[u.type]!, w = steer(b, u, s, S), leaving = u.order.k === 'retreat';
  let head = w.head;
  // turn back before the edge of the field
  if (!leaving) { const [x, y] = ahead(u.x, u.y, u.facing, 900); if (x < 0 || y < 0 || x > S || y > S) head = to(u, { x: S / 2, y: S / 2 }); }
  // it has to roll into a turn before it comes round, and out of it in time to fly straight on
  const most = w.dodge ? P.dodge : P.turn, left = turnTo(u.facing, head), wish = Math.sign(left) * Math.min(most, Math.sqrt(2 * P.roll * Math.abs(left)) * 0.8), was = u.swing ?? 0;
  const now = was + Math.max(-P.roll * DT, Math.min(P.roll * DT, wish - was)); u.swing = Math.round(now * 100) / 100;
  u.facing = (u.facing + now * DT + 360) % 360;
  const want = Math.max(700, Math.min(6000, w.alt)), rise = Math.max(-P.climb * 1.3 * DT, Math.min(P.climb * DT, want - u.alt!));
  u.alt! += rise;
  // climbing eats speed, diving gives it back
  const v = P.speed * w.pace * (1 - (rise / (P.climb * DT)) * 0.14);
  [u.x, u.y] = ahead(u.x, u.y, u.facing, v * DT);
  for (const f of b.units) if (f !== u && f.side === u.side && active(f) && far(f, u) < 320) { const g = to(f, u) + (f.x === u.x && f.y === u.y ? b.units.indexOf(u) * 90 : 0); [u.x, u.y] = ahead(u.x, u.y, g, 45 * DT); }
  if (!leaving) { u.x = Math.max(100, Math.min(S - 100, u.x)); u.y = Math.max(100, Math.min(S - 100, u.y)); }
}

/** How far off the nose a target is: sideways, and up or down. */
const offNose = (u: WUnit, t: WUnit) => Math.max(angleDiff(to(u, t), u.facing), Math.abs((Math.atan2(t.alt! - u.alt!, Math.max(1, flat(u, t))) * 180) / Math.PI) * 0.8);
/** Chance that a shot hits: best from behind and from above, worse at long range and against someone who dodges. */
export function hitChance(u: WUnit, t: WUnit, base: number, range: number) {
  const tail = angleDiff(t.facing, to(u, t));   // 0: right behind him, 180: head-on
  const from = tail < 50 ? 1 : tail < 130 ? 0.78 : 0.6;
  const over = Math.max(-0.2, Math.min(0.2, (u.alt! - t.alt!) / 4000));
  return base * from * (1 - 0.35 * Math.min(1, far(u, t) / range)) * (1 + over) * (t.order.k === 'evade' ? (t.type === 'bomber' ? 0.65 : 0.5) : t.order.k === 'retreat' ? 0.85 : 1);
}

function hurt(b: WBattle, t: WUnit, n: number, s: number, by: string) {
  t.str = Math.max(0, t.str - n);
  if (t.str) { b.events.push({ s, k: 'loss', a: by, b: t.id, ...(n > 1 ? { n } : {}) }); return; }
  t.state = 'dead'; b.events.push({ s, k: 'kill', a: by, b: t.id, ...(n > 1 ? { n } : {}) }); b.log.push(`R${b.round}: ${t.type} ${t.id} destroyed`);
}

export function runSky(b: WBattle) {
  const S = fieldSize(fieldOf(b));
  b.events = []; b.track = {}; b.alts = {}; b.seen = { A: {}, D: {} };
  b.before = Object.fromEntries(b.units.map((u) => [u.id, [u.str, u.state]]));
  for (const side of ['A', 'D'] as WSide[]) {
    for (const [id, o] of Object.entries(b.orders[side])) {
      const u = b.units.find((x) => x.id === id && x.side === side);
      if (u && active(u)) { u.order = o; u.post = undefined; }
    }
    b.orders[side] = {};
  }
  const flying: { a: WUnit; t: WUnit; at: number; p: number }[] = [], away = new Set<WUnit>(), range = missileRange(b.vis);
  for (let s = 0; s < STEPS; s++) {
    for (const u of b.units) {
      if (active(u)) fly(b, u, s, S);
      else if (away.has(u)) [u.x, u.y] = ahead(u.x, u.y, u.facing, PLANE[u.type]!.speed * DT);   // on its way home, still in sight
      else continue;
      (b.track[u.id] ??= []).push(Math.round(u.x), Math.round(u.y), Math.round(u.facing));
      (b.alts[u.id] ??= []).push(Math.round(u.alt!));
    }
    for (const m of flying.filter((x) => x.at === s)) {
      if (!active(m.t)) { b.events.push({ s, k: 'miss', a: m.a.id, b: m.t.id }); continue; }
      if (rnd(b) < m.p) hurt(b, m.t, 2, s, m.a.id); else b.events.push({ s, k: 'miss', a: m.a.id, b: m.t.id });
    }
    for (const u of b.units) {
      if (!active(u)) continue;
      u.cd = Math.max(0, u.cd - DT);
      const foes = foesOf(b, u.side);
      if (u.type === 'bomber') {
        const t = u.cd || u.order.k === 'evade' ? undefined : foes.find((x) => far(u, x) < TURRET.range && angleDiff(to(u, x), u.facing) > 90);
        if (t) { u.cd = CANNON.reload; b.events.push({ s, k: 'fire', a: u.id, b: t.id }); if (rnd(b) < TURRET.hit) hurt(b, t, 1, s, u.id); }
        if (u.side === 'A' && (u.order.k === 'bomb' || u.order.k === 'evade') && Math.hypot(lane(b, u)[0] - u.x, lane(b, u)[1] - u.y) < RELEASE) {
          u.state = 'gone'; u.through = true; away.add(u);
          b.events.push({ s, k: 'bombs', a: u.id, x: b.objective[0], y: b.objective[1] }); b.log.push(`R${b.round}: ${u.type} ${u.id} reached the target`);
        }
      } else if (u.order.k !== 'evade' && u.order.k !== 'retreat') {
        const want = u.order.k === 'target' ? u.order.id : undefined, inFront = foes.filter((x) => offNose(u, x) < MISSILE.cone && far(u, x) < range);
        const t = inFront.find((x) => x.id === want) ?? nearestTo(u, inFront);
        u.lock = t ? [t.id, u.lock?.[0] === t.id ? u.lock[1] + 1 : 1] : undefined;
        if (t && !u.cd) {
          const d = far(u, t);
          if (d < CANNON.range && offNose(u, t) < CANNON.cone) { u.cd = CANNON.reload; b.events.push({ s, k: 'fire', a: u.id, b: t.id }); if (rnd(b) < hitChance(u, t, CANNON.hit, CANNON.range)) hurt(b, t, 1, s, u.id); }
          else if ((u.msl ?? 0) > 0 && u.lock![1] >= 4 && d > 700) {
            const at = Math.min(STEPS - 1, s + Math.max(3, Math.round(d / MISSILE.speed / DT)));
            u.msl!--; u.cd = MISSILE.reload; flying.push({ a: u, t, at, p: hitChance(u, t, MISSILE.hit, range) }); b.events.push({ s, k: 'launch', a: u.id, b: t.id, until: at });
            if (t.order.k === 'evade') b.events.push({ s: Math.min(STEPS - 1, s + 2), k: 'flares', b: t.id });
          }
        }
      }
      if (u.order.k === 'retreat' && (u.x < 200 || u.y < 200 || u.x > S - 200 || u.y > S - 200)) { u.state = 'gone'; away.add(u); b.events.push({ s, k: 'gone', b: u.id }); b.log.push(`R${b.round}: ${u.type} ${u.id} left the field`); }
    }
  }
  b.events.sort((p, q) => p.s - q.s);
  for (const u of b.units) { u.x = Math.round(u.x); u.y = Math.round(u.y); u.alt = Math.round(u.alt!); u.facing = Math.round(u.facing) % 360; }
  look(b);
  b.result = verdict(b);
  if (b.result) b.log.push(`Battle over: ${b.result.winner === 'A' ? 'attacker' : 'defender'} wins (${b.result.reason})`);
  b.round++;
}

function verdict(b: WBattle): WBattle['result'] {
  const up = (side: WSide, t?: UnitType) => b.units.filter((u) => u.side === side && active(u) && (!t || u.type === t)), last = b.round >= MAX_ROUNDS;
  const raid = b.units.filter((u) => u.side === 'A' && u.type === 'bomber');
  const clear = () => { for (const u of up('A', 'bomber')) u.through = true; };
  const fled = (side: WSide) => b.units.some((u) => u.side === side && u.state === 'gone' && !u.through);
  if (raid.length) {
    if (!up('D').length && up('A', 'bomber').length) { clear(); return { winner: 'A', reason: fled('D') ? 'defender withdrew' : 'interceptors shot down' }; }
    if (!up('A', 'bomber').length || last) {
      if (raid.some((u) => u.through)) return { winner: 'A', reason: 'bombers got through' };
      return { winner: 'D', reason: raid.every((u) => u.state === 'dead') ? 'bombers shot down' : 'raid beaten off' };
    }
    return undefined;
  }
  if (!up('A').length) return { winner: 'D', reason: fled('A') ? 'attacker withdrew' : 'attacker destroyed' };
  if (!up('D').length) return { winner: 'A', reason: fled('D') ? 'defender withdrew' : 'defender destroyed' };
  return last ? { winner: 'D', reason: 'defender held out' } : undefined;
}

// ---------- the AI in the air ----------
const NERVE: Record<BotStyle, number> = { neutral: 0.5, merchant: 0.3, opportunist: 0.45, expansionist: 0.7, dictator: 0.95 };   // how much it will lose for the target
export function planSky(b: WBattle, side: WSide, style: BotStyle = 'neutral', stay = false): Record<string, Order> {
  const mine = b.units.filter((u) => u.side === side && active(u)), foes = foesOf(b, side), out: Record<string, Order> = {}, nerve = NERVE[style];
  const guns = foes.filter((u) => u.type === 'fighter'), bombers = foes.filter((u) => u.type === 'bomber'), hp = (l: WUnit[]) => l.reduce((a, u) => a + u.str, 0);
  const fighters = mine.filter((u) => u.type === 'fighter'), carried = mine.filter((u) => u.type === 'bomber');
  // a lost cause: save the aircraft
  if (!stay && hp(fighters) + hp(carried) * 0.3 < hp(guns) * (0.5 - nerve * 0.5) && hp(mine) < b.start[side] * 0.5 && !(side === 'A' && carried.some((u) => Math.hypot(u.x - b.objective[0], u.y - b.objective[1]) < 2200))) {
    for (const u of mine) out[u.id] = { k: 'retreat' };
    return out;
  }
  const onTail = (u: WUnit, r: number) => guns.find((x) => far(x, u) < r && angleDiff(to(x, u), x.facing) < 40);
  for (const u of carried) out[u.id] = onTail(u, 2800) && Math.hypot(u.x - b.objective[0], u.y - b.objective[1]) > 1500 ? { k: 'evade' } : { k: 'bomb' };
  // each fighter takes someone of his own as far as there are enough of them
  const taken = new Map<string, number>(), take = (u: WUnit, list: WUnit[], anchor?: WUnit) => {
    const cost = (x: WUnit) => far(u, x) + (anchor ? far(anchor, x) * 0.7 : 0) + (taken.get(x.id) ?? 0) * 1800 + x.str * 150 + angleDiff(to(u, x), u.facing) * 12;
    return list.reduce<WUnit | undefined>((best, x) => (!best || cost(x) < cost(best) ? x : best), undefined);
  };
  fighters.forEach((u, i) => {
    if (u.str === 1 && onTail(u, 1800) && rnd01(b, u) > nerve * 0.6) { out[u.id] = { k: 'evade' }; return; }
    let t: WUnit | undefined;
    if (side === 'D' && bombers.length) {
      const near = nearestTo(u, guns), busy = near && far(near, u) < 2600 && i % 2 === 1;   // every second one keeps the escorts busy
      t = take(u, busy ? guns : bombers);
    } else t = take(u, guns.length ? guns : foes, carried.length ? nearestTo(u, carried) : undefined);
    if (side === 'A' && carried.length && t && far(t, nearestTo(t, carried)!) > 6500) { out[u.id] = { k: 'escort', id: nearestTo(u, carried)!.id }; return; }
    if (t) { out[u.id] = { k: 'target', id: t.id }; taken.set(t.id, (taken.get(t.id) ?? 0) + 1); }
  });
  return out;
}
/** A throw of the dice that leaves the battle's own generator alone (planning may be done more than once). */
const rnd01 = (b: WBattle, u: WUnit) => { const h = Math.sin(b.seed * 0.0001 + b.round * 12.9898 + b.units.indexOf(u) * 78.233) * 43758.5453; return h - Math.floor(h); };
