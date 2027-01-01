// Fog of war on the wire: what one side of a WEGO battle may know (realism v2 §3.3).
// The server sends each player this view instead of the full battle, so hidden enemies,
// their orders, pending fire missions and the random seed never reach the other client.
import type { Speed, WBattle, WSide, WUnit } from './sim';

/** Enemy ids this side knows about: in sight now, or seen at some point of the last round. */
export function knownEnemies(w: WBattle, side: WSide): Set<string> {
  return new Set([...w.visible[side], ...Object.keys(w.seen?.[side] ?? {})]);
}

/** A copy of the battle as `side` may see it. `null` is somebody watching: the whole field, but no orders. */
export function wegoView(w: WBattle, side: WSide | null): WBattle {
  if (side === null) return openView(w);
  const enemy: WSide = side === 'A' ? 'D' : 'A';
  // nothing hides in the sky: also those shot down this round are shown to the end
  const all = w.sky ? new Set(w.units.map((x) => x.id)) : null, known = all ?? knownEnemies(w, side), now = all ?? new Set(w.visible[side]);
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
  const lost = (id: string, s: number) => u(w, id)?.side !== side && !now.has(id) && s > (w.seen?.[side]?.[id] ?? -1);   // how it moved after it went out of sight
  const hid = (id?: string) => !!id && hidden.has(id);
  return {
    ...w,
    fly: undefined, mines: w.mines?.filter((m) => m.side === side || m.known), ...(w.sm ? { sm: { [side]: w.sm[side] } } : {}),
    ...(w.flagship ? { flagship: w.flagship.filter((x) => x === side) } : {}),
    rng: 0, seed: 0,
    ...(w.report ? { report: { [side]: w.report[side] } } : {}), ...(w.hunt ? { hunt: { [side]: w.hunt[side] } } : {}),
    units, track,
    events: w.events
      .filter((e) => !(e.k === 'lay' && u(w, e.a!)?.side !== side) && !(e.k !== 'fire' && hid(e.b)) && !hid(e.a) && !(e.k === 'pace' && lost(e.a!, e.s)))     // what happened to unseen enemies stays unknown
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

/** The whole field, for those who watch and for films: every unit, but nothing of what is planned. */
export function openView(w: WBattle): WBattle {
  const ids = (side: WSide) => w.units.filter((x) => x.side === side).map((x) => x.id);
  return { ...w, rng: 0, seed: 0, flagship: undefined, fly: undefined, mines: w.mines?.filter((m) => m.known), sm: undefined, report: undefined, hunt: undefined, units: w.units.map(scrub), orders: { A: {}, D: {} }, pending: [], intel: { A: {}, D: {} }, seen: undefined, visible: { A: ids('D'), D: ids('A') } };
}

/** Drop log lines that name a unit the reader has not seen. */
export function redactLog(log: string[], hidden: Set<string>): string[] {
  if (!hidden.size) return log;
  return log.filter((l) => !l.split(/[\s:,]+/).some((tok) => hidden.has(tok)));
}

const u = (w: WBattle, id: string) => w.units.find((x) => x.id === id)!;
/** An enemy unit as seen from outside: no orders, path, reload or ambush state. */
function scrub(x: WUnit): WUnit {
  return { ...x, order: { k: 'hold' }, task: undefined, path: undefined, pathKey: undefined, cd: 0, ambush: false, msl: undefined, mag: undefined, mcd: undefined, lock: undefined, brk: undefined, post: undefined, moving: x.moving, supp: Math.round(x.supp * 2) / 2 };
}

/** How a unit moves at step `t` of the replayed round. Battles kept from before it was noted: judged by its way. */
export function paceOf(w: WBattle, u: WUnit, t: number): Speed | null {
  let at: Speed | null = null, told = false;
  for (const e of w.events) if (e.k === 'pace') { told = true; if (e.a === u.id && e.s <= t) at = e.pace ?? null; }
  if (told) return at;
  const q = w.track[u.id], i = Math.floor(t) * 3; return q && i >= 0 && i + 4 < q.length && Math.hypot(q[i + 3] - q[i], q[i + 4] - q[i + 1]) > 3 ? 'normal' : null;
}

/** A unit's strength and state at step `t` of the replayed round (the stored unit is the end-of-round result). */
export function frameOf(w: WBattle, u: WUnit, t: number, playing: boolean): { str: number; state: WUnit['state'] } {
  const b0 = w.before?.[u.id];
  if (!playing || !b0) return { str: u.str, state: u.state };
  let [str, state] = b0;
  for (const e of w.events) {
    if (e.b !== u.id || e.s > t) continue;
    if (e.k === 'loss') str -= e.n ?? 1;
    else if (e.k === 'kill') { str = 0; state = 'dead'; }
    else if (e.k === 'rout') state = 'routed';
    else if (e.k === 'gone') state = 'gone';
    else if (e.k === 'pinned' && state === 'ok') state = 'pinned';
  }
  return { str: Math.max(0, str), state };
}
