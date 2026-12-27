// Fog of war on the wire: what one side of a WEGO battle may know (realism v2 §3.3).
// The server sends each player this view instead of the full battle, so hidden enemies,
// their orders, pending fire missions and the random seed never reach the other client.
import type { WBattle, WSide, WUnit } from './sim';

/** Enemy ids this side knows about: in sight now, or seen at some point of the last round. */
export function knownEnemies(w: WBattle, side: WSide): Set<string> {
  return new Set([...w.visible[side], ...Object.keys(w.seen?.[side] ?? {})]);
}

/** A copy of the battle as `side` may see it. `null` (a spectator) sees only what both sides see of each other. */
export function wegoView(w: WBattle, side: WSide | null): WBattle {
  if (side === null) {
    // spectator: each side's units as their enemy knows them, no orders or plans at all
    const a = wegoView(w, 'A'), d = wegoView(w, 'D');
    const units = w.units.map((u) => (u.side === 'A' ? d : a).units.find((x) => x.id === u.id)).filter((u): u is WUnit => !!u)
      .map((u) => scrub(u));
    const ids = new Set(units.map((u) => u.id));
    return {
      ...a, units,
      track: Object.fromEntries(Object.entries(w.track).filter(([id]) => ids.has(id)).map(([id, tr]) => [id, (u(w, id).side === 'A' ? d : a).track[id] ?? tr])),
      events: w.events.filter((e) => (!e.a || ids.has(e.a) || w.air.some((x) => x.id === e.a)) && (!e.b || ids.has(e.b) || w.air.some((x) => x.id === e.b))),
      orders: { A: {}, D: {} }, pending: [], intel: { A: {}, D: {} }, flagship: undefined,
      log: a.log.filter((l) => d.log.includes(l)),
    };
  }
  const enemy: WSide = side === 'A' ? 'D' : 'A';
  const known = knownEnemies(w, side), now = new Set(w.visible[side]);
  const hidden = new Set(w.units.filter((x) => x.side === enemy && !known.has(x.id)).map((x) => x.id));
  const units = w.units.filter((x) => !hidden.has(x.id)).map((x) => {
    if (x.side === side) return { ...x };
    const v = scrub(x);
    if (!now.has(x.id)) { const k = w.intel[side][x.id]; if (k) { v.x = k[0]; v.y = k[1]; } } // only where it was last seen
    return v;
  });
  const track: WBattle['track'] = {};
  for (const [id, tr] of Object.entries(w.track)) {
    if (hidden.has(id)) continue;
    const x = u(w, id);
    if (x.side === side || now.has(id)) { track[id] = tr; continue; }
    const last = w.seen?.[side]?.[id];                     // out of sight now: stop the replay where it was last seen
    track[id] = last === undefined ? tr.slice(0, 3) : tr.slice(0, (Math.min(last, tr.length / 3 - 1) + 1) * 3);
  }
  const hid = (id?: string) => !!id && hidden.has(id);
  return {
    ...w,
    ...(w.flagship ? { flagship: w.flagship.filter((x) => x === side) } : {}),
    rng: 0, seed: 0,
    units, track,
    events: w.events
      .filter((e) => !(e.k !== 'fire' && hid(e.b)) && !hid(e.a))     // what happened to unseen enemies stays unknown
      .map((e) => (hid(e.b) ? { ...e, b: undefined } : e)),          // fire into the unknown: no target shown
    orders: { A: side === 'A' ? w.orders.A : {}, D: side === 'D' ? w.orders.D : {} },
    pending: w.pending.filter((p) => p.side === side),
    visible: { A: side === 'A' ? w.visible.A : [], D: side === 'D' ? w.visible.D : [] },
    intel: { A: side === 'A' ? w.intel.A : {}, D: side === 'D' ? w.intel.D : {} },
    seen: w.seen ? { A: side === 'A' ? w.seen.A : {}, D: side === 'D' ? w.seen.D : {} } : undefined,
    before: w.before ? Object.fromEntries(Object.entries(w.before).filter(([id]) => !hidden.has(id))) : undefined,
    log: redactLog(w.log, hidden),
  };
}

/** Drop log lines that name a unit the reader has not seen. */
export function redactLog(log: string[], hidden: Set<string>): string[] {
  if (!hidden.size) return log;
  return log.filter((l) => !l.split(/[\s:,]+/).some((tok) => hidden.has(tok)));
}

const u = (w: WBattle, id: string) => w.units.find((x) => x.id === id)!;
/** An enemy unit as seen from outside: no orders, path, reload or ambush state. */
function scrub(x: WUnit): WUnit {
  return { ...x, order: { k: 'hold' }, path: undefined, pathKey: undefined, cd: 0, ambush: false, moving: x.moving, supp: Math.round(x.supp * 2) / 2 };
}

/** A unit's strength and state at step `t` of the replayed round (the stored unit is the end-of-round result). */
export function frameOf(w: WBattle, u: WUnit, t: number, playing: boolean): { str: number; state: WUnit['state'] } {
  const b0 = w.before?.[u.id];
  if (!playing || !b0) return { str: u.str, state: u.state };
  let [str, state] = b0;
  for (const e of w.events) {
    if (e.b !== u.id || e.s > t) continue;
    if (e.k === 'loss') str--;
    else if (e.k === 'kill') { str = 0; state = 'dead'; }
    else if (e.k === 'rout') state = 'routed';
    else if (e.k === 'gone') state = 'gone';
    else if (e.k === 'pinned' && state === 'ok') state = 'pinned';
  }
  return { str: Math.max(0, str), state };
}
