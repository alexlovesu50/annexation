// Realism v2 §3.5 (first cut, M7 refines): order planner for one side of a WEGO battle.
// Uses only what the side knows: its own units and last-seen enemy positions.
import { Cover, type Battlefield } from '../battlefield';
import type { BotStyle, GameState, Battle } from '../types';
import { TILES, isSea } from '../map';
import {
  MAX_ROUNDS, active, bearing, concealment, createWego, fieldOf, fieldSize, homeEdge, runRound, setOrders, stat, survivors,
  type Order, type WBattle, type WInput, type WSide, type WUnit,
} from './sim';
import { ARMS, ASM, LOAD, MINE, WORTH, payload, type Tier } from './stats';
import { stock } from './naval';
import { has } from '../tech';
import { planSky } from './sky';

export interface Tactics {
  agg: number;        // 0..1: how hard it pushes and how soon it closes in
  retreatAt: number;  // share of starting strength at which the side breaks off
  overwatch: number;  // 0..1: preference for overwatch sectors over plain holding
  patience: number;   // rounds of artillery preparation before the assault goes in
  counter: number;    // 0..1: defender's readiness to counter-attack
  smoke: boolean;     // uses smoke to cover the approach
}
export const TACTICS: Record<BotStyle, Tactics> = {
  neutral:      { agg: 0.55, retreatAt: 0.35, overwatch: 0.5, patience: 1, counter: 0.4, smoke: true },
  merchant:     { agg: 0.35, retreatAt: 0.5,  overwatch: 0.7, patience: 2, counter: 0.2, smoke: true },
  opportunist:  { agg: 0.6,  retreatAt: 0.45, overwatch: 0.4, patience: 1, counter: 0.7, smoke: true },
  expansionist: { agg: 0.75, retreatAt: 0.25, overwatch: 0.3, patience: 1, counter: 0.6, smoke: false },
  dictator:     { agg: 0.95, retreatAt: 0.15, overwatch: 0.2, patience: 0, counter: 0.8, smoke: false },
};

const d2 = (a: { x: number; y: number }, x: number, y: number) => Math.hypot(a.x - x, a.y - y);
type Known = { id: string; x: number; y: number; u: WUnit };

/** Best covered cell (forest, town, rock), preferring higher ground, within `r` cells, or undefined. */
export function coverNear(f: Battlefield, x: number, y: number, r: number): [number, number] | undefined {
  const ci = Math.floor(x / f.cell), cj = Math.floor(y / f.cell);
  let best: [number, number] | undefined, bs = -Infinity;
  const h0 = f.height[Math.max(0, Math.min(f.n - 1, cj)) * f.n + Math.max(0, Math.min(f.n - 1, ci))];
  for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
    if (i < 0 || j < 0 || i >= f.n || j >= f.n) continue;
    const c = f.cover[j * f.n + i];
    if (c !== Cover.Forest && c !== Cover.Urban && c !== Cover.Rock) continue;
    const sc = -Math.hypot(i - ci, j - cj) + Math.min(4, (f.height[j * f.n + i] - h0) / 15);
    if (sc > bs) { bs = sc; best = [(i + 0.5) * f.cell, (j + 0.5) * f.cell]; }
  }
  return best;
}

/** Groups of known enemies within 600 m of each other: centre, total strength, members. */
function clusters(known: Known[]) {
  const out: { x: number; y: number; str: number; m: Known[] }[] = [];
  for (const e of known) {
    const c = out.find((q) => d2(q, e.x, e.y) < 600);
    if (c) { c.m.push(e); c.x = c.m.reduce((a, q) => a + q.x, 0) / c.m.length; c.y = c.m.reduce((a, q) => a + q.y, 0) / c.m.length; c.str += e.u.str; }
    else out.push({ x: e.x, y: e.y, str: e.u.str, m: [e] });
  }
  return out;
}

export function planOrders(b: WBattle, side: WSide, style: BotStyle = 'neutral', told?: { role: WSide; tactics: Tactics }): Record<string, Order> {
  if (b.sky) return planSky(b, side, style);
  const T = told?.tactics ?? TACTICS[style], role = told?.role ?? side, f = fieldOf(b), S = fieldSize(f);
  const mine = b.units.filter((u) => u.side === side && active(u));
  const out: Record<string, Order> = {};
  if (!mine.length) return out;
  const myStr = mine.reduce((a, u) => a + u.str, 0);
  const strength = myStr / Math.max(1, b.start[side]);
  // what this side knows: enemies seen within the last two rounds and not seen destroyed
  const known: Known[] = Object.entries(b.intel[side])
    .map(([id, v]) => ({ id, x: v[0], y: v[1], r: v[2], u: b.units.find((u) => u.id === id)! }))
    .filter((e) => e.u && b.round - e.r <= 2 && e.u.state !== 'dead' && e.u.state !== 'gone' && e.u.state !== 'routed');
  const enemyStr = b.units.filter((u) => u.side !== side && active(u)).reduce((a, u) => a + u.str, 0);

  // break off when badly beaten (a defender only when also clearly outnumbered)
  if (!told && strength < T.retreatAt && (side === 'A' || enemyStr > myStr * 2)) {
    for (const u of mine) out[u.id] = { k: 'retreat' };
    return out;
  }
  const home = homeEdge(f, side);
  const backOff = (x: number, y: number, m: number): [number, number] => [
    Math.max(150, Math.min(S - 150, x + (home === 'E' ? m : home === 'W' ? -m : 0))), Math.max(150, Math.min(S - 150, y + (home === 'S' ? m : home === 'N' ? -m : 0)))];
  const cx = mine.reduce((a, u) => a + u.x, 0) / mine.length, cy = mine.reduce((a, u) => a + u.y, 0) / mine.length;
  const nearest = (u: { x: number; y: number }, list = known) => list.reduce<Known | undefined>((bst, e) => (!bst || d2(u, e.x, e.y) < d2(u, bst.x, bst.y) ? e : bst), undefined);
  const groups = clusters(known);
  const friendNear = (x: number, y: number, r: number) => mine.some((u) => d2(u, x, y) < r);

  // artillery: densest known group that no friendly unit is close to (no friendly fire)
  const artyAim = (prefer?: { x: number; y: number }): [number, number] | undefined => {
    let best: [number, number] | undefined, sc = 0;
    for (const g of groups) {
      if (friendNear(g.x, g.y, 350)) continue;
      const v = g.str * (prefer ? 1 / (1 + d2(prefer, g.x, g.y) / 1500) : 1);
      if (v > sc) { sc = v; best = [Math.round(g.x), Math.round(g.y)]; }
    }
    return best;
  };
  // ships off the coast: cruise missiles at the best protected unit known, or at the thickest group
  const ashore = (u: WUnit): Order | null => {
    if (isSea(b.tile) || !ARMS[u.type]) return null;
    const m = stock(u), e = known.filter((q) => !stat(q.u).naval && !friendNear(q.x, q.y, 250)).sort((p, q) => (WORTH[q.u.type] ?? 0) * q.u.str - (WORTH[p.u.type] ?? 0) * p.u.str || (p.id < q.id ? -1 : 1))[0];
    if (m?.cruise && e && u.state === 'ok') return { k: 'cruise', at: [Math.round(e.x), Math.round(e.y)], id: e.id };
    return stat(u).indirect ? null : { k: 'hold' };
  };
  const support = (u: WUnit, to: [number, number]): Order => (d2(u, to[0], to[1]) > 300 ? { k: 'move', to, speed: 'normal' } : { k: 'hold' });

  // ---- at sea: no cover to use, so it is all about range - close to where our guns outreach theirs and hold there ----
  if (isSea(b.tile)) {
    // when the other side shoots pairs of missiles down, everybody's at once at the ship worth most: more than it can stop
    const stopped = b.events.filter((e) => e.k === 'stop' && e.n && b.units.some((u) => u.id === e.b && u.side === side)).length;
    const packs = mine.filter((u) => u.state === 'ok' && (stock(u)?.asm ?? 0) > 0 && !stat(u).sub), prize = known.filter((e) => stat(e.u).naval && !stat(e.u).sub && b.visible[side].includes(e.id))
      .sort((p, q) => (WORTH[q.u.type] ?? 0) * q.u.str - (WORTH[p.u.type] ?? 0) * p.u.str || (p.id < q.id ? -1 : 1))[0];
    const all = prize && stopped > 1 && T.agg >= 0.5 && packs.reduce((q, u) => q + stock(u)!.asm!, 0) >= 4 && packs.every((u) => d2(u, prize.x, prize.y) < ASM.range);
    // mines across the way the enemy comes
    const layer = role === 'D' && b.round === 1 ? mine.find((u) => u.state === 'ok' && (stock(u)?.mine ?? 0) > 0) : undefined;
    const aim: [number, number] = groups.length ? [groups[0].x, groups[0].y] : role === 'A' ? b.objective : [S / 2, S / 2];
    for (const u of mine) {
      const st = stat(u), w = st.weapon, e = nearest(u);
      if (all && packs.includes(u)) { out[u.id] = { k: 'salvo', id: prize.id }; continue; }
      if (u === layer) {
        const q = e ?? { x: u.x * 2 - backOff(u.x, u.y, 1500)[0], y: u.y * 2 - backOff(u.x, u.y, 1500)[1] }, d = Math.max(1, d2(u, q.x, q.y)), k = Math.min(MINE.reach, d * 0.6) / d;
        out[u.id] = { k: 'mine', at: [Math.round(u.x + (q.x - u.x) * k), Math.round(u.y + (q.y - u.y) * k)] }; continue;
      }
      if (!w) { out[u.id] = support(u, backOff(cx, cy, 1500)); continue; } // carriers and transports keep behind the line
      if (e) {
        const d = d2(u, e.x, e.y), theirs = stat(e.u).weapon, reach = w.atRange ?? w.range, their = theirs ? theirs.atRange ?? theirs.range : 0;
        // longer guns and the faster ship: open the distance; otherwise press in to our stand-off and fire
        if (reach > their * 1.3 && d < their * 1.1 && u.str >= 2 && st.speed[1] > stat(e.u).speed[1]) { out[u.id] = { k: 'move', to: backOff(u.x, u.y, 1500), speed: 'fast' }; continue; }
        if (role === 'D' && d > reach * 1.2 && T.counter < 0.3 && d2(u, b.objective[0], b.objective[1]) < 2500) { out[u.id] = { k: 'overwatch', bearing: Math.round(bearing(u.x, u.y, e.x, e.y)), arc: 180 }; continue; }
        out[u.id] = { k: 'assault', to: [Math.round(e.x), Math.round(e.y)] };
        continue;
      }
      out[u.id] = role === 'A' ? { k: 'assault', to: [Math.round(aim[0]), Math.round(aim[1])] } : { k: 'overwatch', bearing: { N: 0, E: 90, S: 180, W: 270 }[homeEdge(f, side === 'A' ? 'D' : 'A')], arc: 200 };
    }
    return out;
  }

  if (role === 'A') {
    // objective: the group that is closest and weakest relative to our strength (concentration of force)
    const obj = groups.length
      ? groups.reduce((a, g) => ((d2({ x: cx, y: cy }, g.x, g.y) / 1000 + g.str * (1.2 - T.agg)) < (d2({ x: cx, y: cy }, a.x, a.y) / 1000 + a.str * (1.2 - T.agg)) ? g : a))
      : undefined;
    const rep = b.report?.[side];
    const aim: [number, number] = obj ? [obj.x, obj.y] : rep ? [rep[0], rep[1]] : [S / 2, S / 2];
    const dObj = d2({ x: cx, y: cy }, aim[0], aim[1]);
    const arty = mine.filter((u) => stat(u).indirect);
    const preparing = !!obj && arty.length > 0 && b.round <= 1 + T.patience + (b.intel[side] ? 0 : 0) && dObj < 3500 && T.agg < 0.9;
    let smoked = false;
    mine.forEach((u, i) => {
      const st = stat(u), sea = ashore(u);
      if (sea) { out[u.id] = sea; return; }
      if (st.indirect) {
        // with nothing seen yet, shell the likeliest defensive position near the objective
        const guess = !obj && b.round >= 2 && T.agg >= 0.5 ? coverNear(f, aim[0], aim[1], 10) : undefined;
        const at = artyAim(obj) ?? (guess && !friendNear(guess[0], guess[1], 400) ? [Math.round(guess[0]), Math.round(guess[1])] as [number, number] : undefined);
        out[u.id] = at ? { k: 'fire', at } : { k: 'hold' }; return;
      }
      if (!st.weapon) { out[u.id] = support(u, backOff(cx, cy, st.aura ? 500 : 900)); return; }
      if (u.str === 1 && u.state === 'pinned' && T.agg < 0.7) { out[u.id] = { k: 'move', to: backOff(u.x, u.y, 700), speed: 'fast' }; return; }
      if (!obj) { // search: approach, then bound forward - half watch while half move carefully
        if (d2(u, aim[0], aim[1]) > (rep ? rep[2] : 1800)) { out[u.id] = { k: 'move', to: aim, speed: 'normal' }; return; }
        if ((i + b.round) % 2 === 0 && T.agg < 0.9) { out[u.id] = { k: 'overwatch', bearing: Math.round(bearing(u.x, u.y, aim[0], aim[1])), arc: 200 }; return; }
        
        const a = (((i * 137 + b.round * 47) % 360) * Math.PI) / 180, r = rep ? rep[2] * (0.2 + ((i * 53 + b.round * 31) % 4) * 0.25) : 800 + ((i * 53 + b.round * 31) % 4) * 450;
        out[u.id] = { k: 'move', to: [Math.max(200, Math.min(S - 200, aim[0] + Math.sin(a) * r)), Math.max(200, Math.min(S - 200, aim[1] - Math.cos(a) * r))], speed: 'normal' };
        return;
      }
      const e = nearest(u, obj.m) ?? nearest(u)!;
      const d = d2(u, e.x, e.y);
      // wait at a covered start line while the guns work the target over
      if (preparing && d < 2200) {
        out[u.id] = d < st.weapon.range ? { k: 'overwatch', bearing: Math.round(bearing(u.x, u.y, e.x, e.y)), arc: 90 } : { k: 'hold' };
        return;
      }
      // a smoke screen in front of infantry crossing open ground under fire
      if (T.smoke && !smoked && st.foot && d < 1500 && d > 400 && concealment(f, u) < 0.2 && arty.length) {
        const mid: [number, number] = [Math.round(u.x + (e.x - u.x) * 0.55), Math.round(u.y + (e.y - u.y) * 0.55)];
        out[arty[0].id] = { k: 'smoke', at: mid }; smoked = true;
      }
      // flank: spread the approach so not everyone comes straight down the same line
      const side90 = ((i % 3) - 1) * (T.agg > 0.8 ? 0 : 1);
      const lead = d > 1500 ? Math.min(900, d * 0.35) : 0;
      const px = -(e.y - u.y) / Math.max(1, d), py = (e.x - u.x) / Math.max(1, d); // perpendicular to the line of advance
      const to: [number, number] = [Math.round(Math.max(150, Math.min(S - 150, e.x + px * lead * side90))), Math.round(Math.max(150, Math.min(S - 150, e.y + py * lead * side90)))];
      if (d > 2600) out[u.id] = { k: 'move', to, speed: st.foot ? 'normal' : 'normal' };
      else if (st.foot && d > 900 && T.agg < 0.7) out[u.id] = { k: 'move', to, speed: 'careful' };
      else out[u.id] = { k: 'assault', to: [Math.round(e.x), Math.round(e.y)] };
    });
    if (arty.length > 1 && smoked) { /* the other guns keep firing */ }
    return out;
  }

  // ---- defender ----
  const threat = groups.length ? groups.reduce((a, g) => (g.str > a.str ? g : a)) : undefined;
  const entryBearing = { N: 0, E: 90, S: 180, W: 270 }[homeEdge(f, side === 'A' ? 'D' : 'A')];
  for (const u of mine) {
    const st = stat(u), e = nearest(u), sea = ashore(u);
    if (sea) { out[u.id] = sea; continue; }
    if (st.indirect) { const at = artyAim(u); out[u.id] = at ? { k: 'fire', at } : { k: 'dig' }; continue; }
    if (!st.weapon) { out[u.id] = st.aura ? support(u, backOff(cx, cy, 300)) : { k: 'dig' }; continue; }
    // get into cover before contact
    if (!e && b.round <= 2 && concealment(f, u) < 0.3) {
      const c = coverNear(f, u.x, u.y, 6);
      if (c && d2(u, c[0], c[1]) > 120) { out[u.id] = { k: 'move', to: c, speed: 'normal' }; continue; }
    }
    // a battered, pinned unit pulls back before it breaks
    if (u.str === 1 && u.state === 'pinned' && T.retreatAt >= 0.45) { out[u.id] = { k: 'move', to: backOff(u.x, u.y, 600), speed: 'fast' }; continue; }
    if (e) {
      const d = d2(u, e.x, e.y);
      // counter-attack: a weakened enemy close by while we are locally stronger
      const local = mine.filter((m) => d2(m, e.x, e.y) < 1500).reduce((a, m) => a + m.str, 0);
      const theirs = known.filter((k) => d2(k, e.x, e.y) < 800).reduce((a, k) => a + k.u.str, 0);
      if (!st.foot && T.counter > 0.5 && local > theirs * (2 - T.counter) && (e.u.state === 'pinned' || e.u.str === 1) && d < st.weapon.range * 1.5) { out[u.id] = { k: 'assault', to: [e.x, e.y] }; continue; }
      if (d > st.weapon.range * 1.3 && threat && T.overwatch >= 0.5) { out[u.id] = { k: 'overwatch', bearing: Math.round(bearing(u.x, u.y, threat.x, threat.y)), arc: 150 }; continue; }
      out[u.id] = u.dug < 3 && d > st.weapon.range ? { k: 'dig' } : { k: 'hold' };
      continue;
    }
    const rep = b.report?.[side];
    const brg = threat ? Math.round(bearing(u.x, u.y, threat.x, threat.y)) : rep ? Math.round(bearing(u.x, u.y, rep[0], rep[1])) : entryBearing;
    out[u.id] = (b.round * 7 + u.id.charCodeAt(u.id.length - 1)) % 10 < T.overwatch * 10 ? { k: 'overwatch', bearing: brg, arc: 150 } : { k: 'dig' };
  }
  return out;
}

/** Fight a whole WEGO battle with both sides run by the planner. */
export function autoResolve(inp: WInput, styles: { A?: BotStyle; D?: BotStyle } = {}) {
  const b = createWego(inp);
  while (!b.result && b.round <= MAX_ROUNDS) {
    setOrders(b, 'A', planOrders(b, 'A', styles.A));
    setOrders(b, 'D', planOrders(b, 'D', styles.D));
    runRound(b);
  }
  return { battle: b, result: b.result!, survivors: survivors(b) };
}

/** Same as the client's battlefield view: the tile most attacking units came from. */
export function attackOrigin(s: GameState, b: Battle) {
  const c = new Map<number, number>();
  for (const id of b.force[b.attacker] ?? []) { const f = s.units[id]?.enteredFrom; if (f !== undefined && f !== b.tile) c.set(f, (c.get(f) ?? 0) + 1); }
  return [...c.entries()].sort((x, y) => y[1] - x[1])[0]?.[0];
}

/** Build a WEGO battle from a strategic battle in the game. */
export function wegoInput(s: GameState, b: Battle, seed: number, vis = 1): WInput {
  const ids = [...(b.force[b.attacker] ?? []), ...(b.force[b.defender] ?? [])];
  // an aircraft carrier in the next sea is the headquarters of its own side, general or not
  const flag = (o: string) => Object.values(s.units).some((u) => u.type === 'carrier' && u.owner === o && !u.battle && TILES[b.tile].neighbors.includes(u.tile));
  const sm = (o: string): Tier => { const p = s.players?.find((x) => x.id === o); return !p ? 0 : has(p, 'sm6') ? 2 : has(p, 'sm2') ? 1 : 0; };
  return {
    sm: { A: sm(b.attacker), D: sm(b.defender) },
    tile: b.tile, from: attackOrigin(s, b), cities: Object.values(s.tiles[b.tile].cities).reduce((a, x) => a + x, 0),
    seed, vis, ...(b.domain === 'air' ? { sky: true } : {}), attacker: b.attacker, defender: b.defender, flagship: [...(flag(b.attacker) ? ['A' as const] : []), ...(flag(b.defender) ? ['D' as const] : [])],
    // aircraft that flew in this turn arrive with what their fuel left room for; those based here are fully armed
    units: ids.map((id) => s.units[id]).filter(Boolean).map((u) => (u.owner === b.attacker && LOAD[u.type] ? { ...u, load: payload(u.type, u.moveUsed) } : u)),
  };
}

