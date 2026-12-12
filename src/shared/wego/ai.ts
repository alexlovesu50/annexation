// Realism v2 §3.5 (first cut, M7 refines): order planner for one side of a WEGO battle.
// Uses only what the side knows: its own units and last-seen enemy positions.
import { Cover, type Battlefield } from '../battlefield';
import type { BotStyle, GameState, Battle } from '../types';
import {
  MAX_ROUNDS, active, bearing, concealment, createWego, fieldOf, fieldSize, homeEdge, runRound, setOrders, stat, survivors,
  type Order, type WBattle, type WInput, type WSide, type WUnit,
} from './sim';

export interface Tactics { agg: number; retreatAt: number; overwatch: number }
export const TACTICS: Record<BotStyle, Tactics> = {
  neutral:      { agg: 0.5,  retreatAt: 0.35, overwatch: 0.5 },
  merchant:     { agg: 0.3,  retreatAt: 0.5,  overwatch: 0.7 },
  opportunist:  { agg: 0.55, retreatAt: 0.45, overwatch: 0.4 },
  expansionist: { agg: 0.75, retreatAt: 0.25, overwatch: 0.3 },
  dictator:     { agg: 0.9,  retreatAt: 0.15, overwatch: 0.2 },
};

const d2 = (a: { x: number; y: number }, x: number, y: number) => Math.hypot(a.x - x, a.y - y);

/** Best covered cell (forest, town, rock) within `r` cells, or undefined. */
function coverNear(f: Battlefield, u: WUnit, r: number): [number, number] | undefined {
  const ci = Math.floor(u.x / f.cell), cj = Math.floor(u.y / f.cell);
  let best: [number, number] | undefined, bd = Infinity;
  for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
    if (i < 0 || j < 0 || i >= f.n || j >= f.n) continue;
    const c = f.cover[j * f.n + i];
    if (c !== Cover.Forest && c !== Cover.Urban && c !== Cover.Rock) continue;
    const d = Math.hypot(i - ci, j - cj);
    if (d < bd) { bd = d; best = [(i + 0.5) * f.cell, (j + 0.5) * f.cell]; }
  }
  return best;
}

export function planOrders(b: WBattle, side: WSide, style: BotStyle = 'neutral'): Record<string, Order> {
  const T = TACTICS[style], f = fieldOf(b), S = fieldSize(f);
  const mine = b.units.filter((u) => u.side === side && active(u));
  const out: Record<string, Order> = {};
  if (!mine.length) return out;
  const strength = mine.reduce((a, u) => a + u.str, 0) / Math.max(1, b.start[side]);
  // known enemies: seen within the last two rounds and not known to be destroyed
  const known = Object.entries(b.intel[side])
    .filter(([id, v]) => b.round - v[2] <= 2 && b.units.find((u) => u.id === id)?.state !== 'dead' && b.units.find((u) => u.id === id)?.state !== 'gone')
    .map(([id, v]) => ({ id, x: v[0], y: v[1], u: b.units.find((u) => u.id === id)! }));
  const enemyStrength = b.units.filter((u) => u.side !== side && active(u)).reduce((a, u) => a + u.str, 0);

  // break off when badly beaten (the defender only when also outnumbered)
  if (strength < T.retreatAt && (side === 'A' || enemyStrength > mine.reduce((a, u) => a + u.str, 0) * 2)) {
    for (const u of mine) out[u.id] = { k: 'retreat' };
    return out;
  }

  const cx = mine.reduce((a, u) => a + u.x, 0) / mine.length, cy = mine.reduce((a, u) => a + u.y, 0) / mine.length;
  const nearestKnown = (u: { x: number; y: number }) => known.reduce<(typeof known)[number] | undefined>((best, e) => (!best || d2(u, e.x, e.y) < d2(u, best.x, best.y) ? e : best), undefined);
  const entryBearing = (() => { const e = homeEdge(f, 'A'); return { N: 0, E: 90, S: 180, W: 270 }[e]; })();

  // artillery: hit the densest known enemy group; otherwise stay put
  const artyTarget = (() => {
    let best: [number, number] | undefined, sc = 0;
    for (const e of known) {
      const n = known.filter((o) => d2(o, e.x, e.y) < 300).reduce((a, o) => a + (o.u.str || 1), 0);
      if (n > sc) { sc = n; best = [e.x, e.y]; }
    }
    return best;
  })();

  if (side === 'A') {
    const obj: [number, number] = known.length ? [known.reduce((a, e) => a + e.x, 0) / known.length, known.reduce((a, e) => a + e.y, 0) / known.length] : [S / 2, S / 2];
    const bound = T.agg < 0.6 && b.round % 2 === 0; // cautious attackers leapfrog: half watch while half move
    mine.forEach((u, i) => {
      const st = stat(u), near = nearestKnown(u);
      if (st.indirect) { out[u.id] = artyTarget ? { k: 'fire', at: artyTarget } : { k: 'hold' }; return; }
      if (!st.weapon) { // general, SAM: follow the force a little behind
        const back = homeEdge(f, 'A'), off = 600;
        const to: [number, number] = [cx + (back === 'E' ? off : back === 'W' ? -off : 0), cy + (back === 'S' ? off : back === 'N' ? -off : 0)];
        out[u.id] = d2(u, to[0], to[1]) > 300 ? { k: 'move', to, speed: 'normal' } : { k: 'hold' };
        return;
      }
      if (bound && i % 2 === 0 && near && d2(u, near.x, near.y) < st.weapon.range * 1.5) {
        out[u.id] = { k: 'overwatch', bearing: bearing(u.x, u.y, near.x, near.y), arc: 90 };
        return;
      }
      // no contact: sweep the area around the objective, each unit its own sector, turning a little each round
      const sweep = (): [number, number] => {
        if (d2(u, obj[0], obj[1]) > 1800) return obj;
        const a = ((i * 137 + b.round * 47) % 360) * Math.PI / 180, r = 900 + ((i * 53 + b.round * 31) % 4) * 450;
        return [Math.max(200, Math.min(S - 200, obj[0] + Math.sin(a) * r)), Math.max(200, Math.min(S - 200, obj[1] - Math.cos(a) * r))];
      };
      const to: [number, number] = near ? [near.x, near.y] : sweep();
      const close = near && d2(u, near.x, near.y) < 2500;
      if (st.foot) out[u.id] = close ? { k: 'assault', to } : { k: 'move', to, speed: near && d2(u, near.x, near.y) < 1500 ? 'careful' : 'normal' };
      else out[u.id] = close || T.agg > 0.7 ? { k: 'assault', to } : { k: 'move', to, speed: 'normal' };
    });
    return out;
  }

  // defender
  for (const u of mine) {
    const st = stat(u), near = nearestKnown(u);
    if (st.indirect) { out[u.id] = artyTarget ? { k: 'fire', at: artyTarget } : { k: 'hold' }; continue; }
    if (b.round === 1 && concealment(f, u) < 0.3 && !near) {
      const c = coverNear(f, u, 6);
      if (c) { out[u.id] = { k: 'move', to: c, speed: 'normal' }; continue; }
    }
    if (!st.weapon) { out[u.id] = { k: 'dig' }; continue; }
    // counter-attack a weak, close enemy when aggressive
    if (near && T.agg > 0.6 && near.u.str <= 1 && d2(u, near.x, near.y) < st.weapon.range * 1.5 && !st.foot) { out[u.id] = { k: 'assault', to: [near.x, near.y] }; continue; }
    if (!near) { out[u.id] = (b.round * 7 + u.id.length) % 10 < T.overwatch * 10 ? { k: 'overwatch', bearing: entryBearing, arc: 140 } : { k: 'dig' }; continue; }
    out[u.id] = { k: 'hold' };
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
  return {
    tile: b.tile, from: attackOrigin(s, b), cities: Object.values(s.tiles[b.tile].cities).reduce((a, x) => a + x, 0),
    seed, vis, attacker: b.attacker, defender: b.defender, units: ids.map((id) => s.units[id]).filter(Boolean),
  };
}

