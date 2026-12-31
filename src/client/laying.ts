// Where the guns on a battlefield point: at what they are about to shoot at, or at the nearest enemy in sight.
import { active, stat, type Order, type WBattle, type WEvent, type WSide, type WUnit } from '../shared/wego/sim';

export interface Laying {
  /** Step of the replay, and whether it runs. */
  t: number; playing: boolean;
  my?: WSide | null;
  at: (u: WUnit) => [number, number];
  shown: (u: WUnit) => boolean;
  draft?: Record<string, Order>;
  /** Shots of the round, in order, and how many steps ahead the turret begins to turn. */
  fires: WEvent[]; ahead: number;
  /** Whom it aimed at before. */
  was?: string;
}
export interface Aim { at: [number, number]; id?: string; /** shells in a high arc */ arc?: boolean }

/** What `u` aims at; nothing: straight ahead. It gives away no order of the other side. */
export function aimOf(W: WBattle, u: WUnit, o: Laying): Aim | null {
  const by = (id?: string) => W.units.find((x) => x.id === id), arc = !!stat(u).indirect, own = !o.my || u.side === o.my;
  if (o.playing) { const e = o.fires.find((x) => x.a === u.id && x.s > o.t - 2), foe = e && e.s <= o.t + o.ahead ? by(e.b) : undefined; if (foe) return { at: o.at(foe), id: foe.id }; }
  if (own) {
    const shell = W.pending.find((p) => p.src === u.id); if (shell) return { at: shell.at, arc: true };
    const d = o.playing ? undefined : o.draft?.[u.id] ?? u.order;
    if (d?.k === 'target') { const foe = by(d.id); if (foe) return { at: o.at(foe), id: foe.id, arc }; }
    if (d?.k === 'fire' || d?.k === 'smoke') return { at: d.at, arc: true };
  }
  const [x, y] = o.at(u), far = (p: ArrayLike<number>) => Math.hypot(p[0] - x, p[1] - y);
  let best: Aim | null = null, near = Infinity;
  for (const e of W.units) {
    if (e.side === u.side || !o.shown(e)) continue;
    const at = o.at(e), d = far(at) * (e.id === o.was ? 0.8 : 1); if (d < near) { near = d; best = { at, id: e.id, arc }; }   // it does not swing to and fro between two
  }
  if (best || !own) return best;
  // out of sight: where one was last seen, or the way it was told to watch
  if (o.my) for (const [id, v] of Object.entries(W.intel[o.my])) { const e = by(id); if (!e || !active(e) || W.round - v[2] > 3) continue; const d = far(v); if (d < near) { near = d; best = { at: [v[0], v[1]], arc }; } }
  if (!best && u.order.k === 'overwatch') { const a = (u.order.bearing * Math.PI) / 180; best = { at: [x + Math.sin(a) * 1000, y - Math.cos(a) * 1000], arc }; }
  return best;
}
/** Angle of a howitzer over the horizon for a target so many metres off. */
export const loft = (r: number) => 0.3 + 0.5 * Math.min(1, r / 7000);
