// What a unit is told to do in a battle, in one word. The commander picks units and a task; each round the staff works
// out where every one of them goes and whom it fires at, from what its side can see, and the task holds until it is
// changed. An order given by hand comes first and stands until the unit is given a task again.
import { isSea } from '../map';
import { coverNear, planOrders, type Tactics } from './ai';
import { planSky } from './sky';
import { active, bearing, fieldOf, fieldSize, homeEdge, setOrders, stat, type Order, type Task, type WBattle, type WSide, type WUnit } from './sim';

export const TASKS: Task[] = ['attack', 'flank', 'defend', 'scout', 'back', 'leave'];
/** In the air there is no flank and nothing to search: everybody is on the radar. */
export const SKY_TASKS: Task[] = ['attack', 'defend', 'back', 'leave'];
const PUSH: Tactics = { agg: 0.8, retreatAt: 0, overwatch: 0.3, patience: 0, counter: 0.6, smoke: true };
const STAND: Tactics = { agg: 0.4, retreatAt: 0, overwatch: 0.7, patience: 1, counter: 0.2, smoke: false };
const IN = { N: [0, 1], S: [0, -1], E: [-1, 0], W: [1, 0] } as const;   // from our edge into the field

/** What a unit does that was told nothing: the attacker attacks, the defender defends. In the air both engage: who only
 * circles lets the bombers through. */
export const taskOf = (b: WBattle, u: WUnit): Task | null => (u.task === undefined ? (u.side === 'A' || b.sky ? 'attack' : 'defend') : u.task);

/** Orders for every unit of a side that has a task. Used to show the way on the screen and, when the round starts, for real. */
export function taskOrders(b: WBattle, side: WSide, tasks: (u: WUnit) => Task | null = (u) => taskOf(b, u)): Record<string, Order> {
  const mine = b.units.filter((u) => u.side === side && active(u)), out: Record<string, Order> = {};
  const wanted = new Map(mine.map((u) => [u.id, tasks(u)] as const)), is = (...k: Task[]) => mine.some((u) => k.includes(wanted.get(u.id)!));
  if (b.sky) {
    const fight = is('attack') ? planSky(b, side, 'neutral', true) : {};
    for (const u of mine) {
      const k = wanted.get(u.id);
      if (k === 'attack') out[u.id] = fight[u.id] ?? { k: 'hold' };
      else if (k === 'back') out[u.id] = { k: 'evade' };
      else if (k === 'leave') out[u.id] = { k: 'retreat' };
      else if (k) out[u.id] = { k: 'hold' };
    }
    return out;
  }
  const f = fieldOf(b), S = fieldSize(f), home = homeEdge(f, side), [ix, iy] = IN[home], wet = isSea(b.tile);
  const into = (x: number, y: number): [number, number] => [Math.round(Math.max(150, Math.min(S - 150, x))), Math.round(Math.max(150, Math.min(S - 150, y)))];
  const d2 = (u: { x: number; y: number }, x: number, y: number) => Math.hypot(u.x - x, u.y - y);
  const push = is('attack', 'flank', 'scout') ? planOrders(b, side, 'neutral', { role: 'A', tactics: PUSH }) : {}, stand = is('defend', 'back') ? planOrders(b, side, 'neutral', { role: 'D', tactics: STAND }) : {};
  const foes = Object.entries(b.intel[side]).filter(([id, v]) => b.round - v[2] <= 2 && b.units.some((u) => u.id === id && u.state !== 'dead' && u.state !== 'gone' && u.state !== 'routed')).map(([, v]) => ({ x: v[0], y: v[1] }));
  const nearest = (u: WUnit) => foes.reduce<{ x: number; y: number } | undefined>((a, e) => (!a || d2(u, e.x, e.y) < d2(u, a.x, a.y) ? e : a), undefined);
  const rep = b.report?.[side];
  const goal = (u: WUnit) => nearest(u) ?? (rep ? { x: rep[0], y: rep[1] } : { x: S / 2, y: S / 2 });
  // those who go round all go round the same side: the one they are on already
  const wing = mine.filter((u) => wanted.get(u.id) === 'flank'), px = -iy, py = ix;
  const off = (u: WUnit, e: { x: number; y: number }) => (u.x - e.x) * px + (u.y - e.y) * py;
  const way = Math.sign(wing.reduce((a, u) => a + off(u, goal(u)), 0)) || 1;
  mine.forEach((u, i) => {
    const k = wanted.get(u.id), st = stat(u), reach = st.weapon ? st.weapon.atRange ?? st.weapon.range : 0;
    if (!k) return;
    if (k === 'leave') { out[u.id] = { k: 'retreat' }; return; }
    if (k === 'back') {
      const e = nearest(u), room = ix > 0 ? u.x : ix < 0 ? S - u.x : iy > 0 ? u.y : S - u.y;
      if (room < 500 || (!e && u.dug > 0) || (e && d2(u, e.x, e.y) > 5000)) { out[u.id] = stand[u.id]; return; }
      const [x, y] = into(u.x - ix * 1600, u.y - iy * 1600);
      out[u.id] = { k: 'move', to: (!wet && !st.naval && coverNear(f, x, y, 6)) || [x, y], speed: 'fast' };
      return;
    }
    if (k === 'defend') {
      const o = stand[u.id], e = nearest(u);
      // a ship told to hold the line does not run after the enemy
      out[u.id] = o?.k === 'assault' && st.naval && e ? (d2(u, e.x, e.y) < reach ? { k: 'hold' } : { k: 'overwatch', bearing: Math.round(bearing(u.x, u.y, e.x, e.y)), arc: 180 }) : o;
      return;
    }
    // guns, headquarters and ships' missiles do in every advance what they do best
    if (k === 'attack' || st.indirect || !st.weapon || (st.naval && !wet)) { out[u.id] = push[u.id]; return; }
    const e = goal(u), d = d2(u, e.x, e.y);
    if (k === 'flank') {
      const side1 = off(u, e), depth = (e.x - u.x) * ix + (e.y - u.y) * iy;
      if (Math.abs(side1) > Math.max(300, depth * 0.9)) { out[u.id] = push[u.id]; return; }   // level with them: in
      const R = Math.max(1100, Math.min(2200, reach * 0.9));
      const at = (s: number) => [e.x + px * s * R - ix * 150 + ix * (i % 3) * -180, e.y + py * s * R - iy * 150 + iy * (i % 3) * -180] as const;
      const inside = ([x, y]: readonly [number, number]) => x > 200 && y > 200 && x < S - 200 && y < S - 200;
      const q = inside(at(way)) ? at(way) : at(-way);
      out[u.id] = { k: 'move', to: into(q[0], q[1]), speed: 'normal' };
      return;
    }
    // scout: near enough to see them, from cover, and no nearer; with nobody in sight, one place after another
    if (foes.length) {
      if (d < Math.min(1500, Math.max(700, reach * 1.2))) { out[u.id] = { k: 'overwatch', bearing: Math.round(bearing(u.x, u.y, e.x, e.y)), arc: 150 }; return; }
      const near = 1300 / Math.max(1, d), x = e.x + (u.x - e.x) * near, y = e.y + (u.y - e.y) * near;
      out[u.id] = { k: 'move', to: (!wet && coverNear(f, x, y, 5)) || into(x, y), speed: d < 3000 ? 'careful' : 'normal' };
      return;
    }
    const r = (rep ? rep[2] : 2600) * (0.35 + 0.5 * (((i * 53 + b.round * 31) % 4) / 3)), a = ((i * 137 + b.round * 71) * Math.PI) / 180;
    out[u.id] = { k: 'move', to: into(e.x + Math.sin(a) * r, e.y - Math.cos(a) * r), speed: d > 3500 ? 'normal' : 'careful' };
  });
  for (const id of Object.keys(out)) if (!out[id]) delete out[id];
  return out;
}

/** New tasks from the commander. They take the place of what the unit was told by hand this round. */
export function setTasks(b: WBattle, side: WSide, tasks: Record<string, Task>) {
  for (const [id, k] of Object.entries(tasks)) {
    const u = b.units.find((x) => x.id === id && x.side === side);
    if (!u || !(b.sky ? SKY_TASKS : TASKS).includes(k)) continue;
    u.task = k; delete b.orders[side][id];
  }
}
/** The round starts: every unit with a task and no order of its own gets its orders. */
export function applyTasks(b: WBattle) {
  for (const side of ['A', 'D'] as WSide[]) {
    const todo = b.units.filter((u) => u.side === side && active(u) && !b.orders[side][u.id] && taskOf(b, u));
    if (!todo.length) continue;
    const all = taskOrders(b, side);
    setOrders(b, side, Object.fromEntries(todo.filter((u) => all[u.id]).map((u) => [u.id, all[u.id]])));
  }
}
