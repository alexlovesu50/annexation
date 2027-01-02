// The streets of a town, found rather than drawn: from place to place along the ground that no building, square or
// water takes, keeping to the middle of the gaps. Cars go round on them (life.ts).
import type { CityKit, V3 } from './kit';

type Pt = [number, number];
export type Spot = { x: number; z: number; r: number };
const CELL = 0.011;
/** Where a shape stands on the ground: `n` by `n` cells over ±`reach`, 1 where something between the heights `lo` and `hi` is. */
export function prints(pos: ArrayLike<number>, reach: number, n: number, lo: number, hi: number) {
  const on = new Uint8Array(n * n), cell = (2 * reach) / n;
  for (let t = 0; t < pos.length; t += 9) {
    if (Math.min(pos[t + 1], pos[t + 4], pos[t + 7]) > hi || Math.max(pos[t + 1], pos[t + 4], pos[t + 7]) < lo) continue;
    const l = Math.max(Math.hypot(pos[t + 3] - pos[t], pos[t + 5] - pos[t + 2]), Math.hypot(pos[t + 6] - pos[t], pos[t + 8] - pos[t + 2])), m = Math.min(60, Math.ceil(l / cell) + 1);
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
      const u = i / m, v = j / m, w = 1 - u - v, a = Math.floor((pos[t] * w + pos[t + 3] * u + pos[t + 6] * v + reach) / cell), b = Math.floor((pos[t + 2] * w + pos[t + 5] * u + pos[t + 8] * v + reach) / cell);
      if (a >= 0 && b >= 0 && a < n && b < n) on[b * n + a] = 1;
    }
  }
  return on;
}
/** Lay a road along `p`, `open` or running into itself; returns for every point which way is across it, and where it is. */
export function pave(k: CityKit, p: V3[], up: number, w = 1, open = false) {
  const m = p.length, H = HALF * w, T = 0.0006 * w, L = 0.0005;
  const side = p.map(([x, h, z], i) => { const a = p[open && !i ? 0 : (i + m - 1) % m], b = p[open && i === m - 1 ? i : (i + 1) % m], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [-(b[2] - a[2]) / l, (b[0] - a[0]) / l, x, z, h + up]; });
  const strip = (hex: number, i: number, H: number, l: number) => { const [u, v, x, z, y] = side[i], [s, t, X, Z, Y] = side[(i + 1) % m]; const q: V3[] = [[x + u * H, y + l, z + v * H], [x - u * H, y + l, z - v * H], [X - s * H, Y + l, Z - t * H], [X + s * H, Y + l, Z + t * H]], e = (a: V3, b: V3, c: V3) => (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); k.face(hex, e(q[0], q[1], q[2]) + e(q[0], q[2], q[3]) < 0 ? q.reverse() : q); };
  for (let i = 0; i < m - (open ? 1 : 0); i++) { strip(0x4b4f55, i, H, 0); if (i % 2 && (!open || (i > 1 && i < m - 3))) k.fine(() => strip(0xe9e4d2, i, T, L)); }
  return side;
}
/** A service road round a site, clear of all that stands there. */
export function round(k: CityKit): V3[] | null {
  const R = k.room, n = 80, on = prints(k.all().pos, R, n, 0.0116, 0.07), cell = (2 * R) / n, need = (HALF * k.folk - ROOM) / cell + 1, m = Math.ceil(need), at = (v: number) => Math.floor((v + R) / cell);
  const wet = (x: number, z: number) => { const i = at(x), j = at(z); for (let b = -m; b <= m; b++) for (let a = -m; a <= m; a++) if (a * a + b * b <= need * need && on[(j + b) * n + i + a]) return true; return false; };
  const way = streets(R, k.props.map((q) => ({ x: q.x, z: q.z, r: (q.kind === 'car' ? 0.009 : 0.005) * q.s })), wet, true).round(R * k.tour);
  return way && way.map(([x, z]): V3 => [x, 0, z]);
}
/** Half the width of the roadway, and the room a street needs from its middle to the next wall. */
export const HALF = 0.0095, ROOM = 0.0085;

/** `reach`: how far from the middle of the town there is ground at all. */
export function streets(reach: number, taken: Spot[], wet: (x: number, z: number) => boolean, tight = false) {
  const n = Math.ceil((2 * reach) / CELL) + 1, at = (i: number) => i * CELL - reach, room = new Float32Array(n * n);
  for (let j = 0, c = 0; j < n; j++) for (let i = 0; i < n; i++, c++) {
    const x = at(i), z = at(j);
    let d = reach - Math.hypot(x, z);
    if (d > 0 && wet(x, z)) d = -1;
    for (const t of taken) { if (d <= 0) break; if (Math.abs(t.x - x) < t.r + 0.03 && Math.abs(t.z - z) < t.r + 0.03) d = Math.min(d, Math.hypot(t.x - x, t.z - z) - t.r); }
    room[c] = d;
  }
  // the largest stretch of ground that hangs together; what a river or a wall cuts off gets no street
  const part = new Int32Array(n * n).fill(-1), size: number[] = [];
  for (let c = 0; c < room.length; c++) if (room[c] >= ROOM && part[c] < 0) {
    const id = size.length, todo = [c]; part[c] = id; let m = 0;
    while (todo.length) { const p = todo.pop()!; m++; for (const q of [p - 1, p + 1, p - n, p + n]) if (q >= 0 && q < room.length && Math.abs((q % n) - (p % n)) < 2 && room[q] >= ROOM && part[q] < 0) { part[q] = id; todo.push(q); } }
    size.push(m);
  }
  const main = size.indexOf(Math.max(...size));
  const near = (x: number, z: number) => {
    let best = -1, d = Infinity;
    for (let c = 0; c < room.length; c++) if (part[c] === main) { const e = Math.hypot(at(c % n) - x, at(Math.floor(c / n)) - z) - Math.min(0.016, room[c]) * 0.5; if (e < d) { d = e; best = c; } }
    return best;
  };
  /** What it costs to go where a street is already; the next one keeps off it where it can. */
  const used = new Float32Array(n * n);
  const cost = new Float32Array(n * n), from = new Int32Array(n * n), done = new Uint8Array(n * n);
  const way = (a: number, b: number, ring?: { gate: (c: number) => number; want: number }): number[] | null => {
    cost.fill(Infinity); done.fill(0); cost[a] = 0; from[a] = -1;
    const open: [number, number][] = [[0, a]], bx = b % n, by = Math.floor(b / n);
    while (open.length) {
      const c = open[0][1], last = open.pop()!;
      if (open.length) { let i = 0; for (;;) { let m = 2 * i + 1; if (m >= open.length) break; if (m + 1 < open.length && open[m + 1][0] < open[m][0]) m++; if (open[m][0] >= last[0]) break; open[i] = open[m]; i = m; } open[i] = last; }
      if (done[c]) continue; done[c] = 1;
      if (c === b) { const l = [b]; while (from[l[l.length - 1]] >= 0) l.push(from[l[l.length - 1]]); return l.reverse(); }
      const i = c % n, j = Math.floor(c / n), here = ring ? ring.gate(c) : 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const x = i + di, y = j + dj, m = y * n + x; if (x < 0 || y < 0 || x >= n || y >= n || done[m] || room[m] < ROOM || (here && ring!.gate(m) === -here)) continue;
        const g = cost[c] + Math.hypot(di, dj) * (1 + Math.max(0, 0.017 - room[m]) * (tight ? 60 : 160) + used[m] + (ring ? Math.abs(Math.hypot(at(x), at(y)) - ring.want) * 14 : 0));
        if (g < cost[m]) { cost[m] = g; from[m] = c; const f = g + Math.hypot(x - bx, y - by); let q = open.length; open.push([f, m]); while (q) { const u = (q - 1) >> 1; if (open[u][0] <= f) break; open[q] = open[u]; q = u; } open[q] = [f, m]; }
      }
    }
    return null;
  };
  const even = (p: Pt[], closed: boolean) => { for (let k = 0; k < 4; k++) p = p.map((q, i) => { if (!closed && (!i || i === p.length - 1)) return q; const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length]; return [(a[0] + q[0] * 2 + b[0]) / 4, (a[1] + q[1] * 2 + b[1]) / 4]; }); return p; };
  const take = (w: number[]) => { for (const c of w) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const m = c + b * n + a; if (m >= 0 && m < used.length) used[m] = 3; } return w.map((c): Pt => [at(c % n), at(Math.floor(c / n))]); };
  return {
    /** All the way round the middle, about `want` away from it: the points of a closed line, or null when something bars the way. */
    round(want: number): Pt[] | null {
      let best = -1, dir = 0;
      for (let i = 0; i < 24; i++) { const g = (i * Math.PI) / 12 + 0.03, c = Math.round((Math.cos(g) * want + reach) / CELL) * n + Math.round((Math.sin(g) * want + reach) / CELL); if (part[c] === main && room[c] > (best < 0 ? 0 : room[best]) + 1e-4) { best = c; dir = g; } }
      if (best < 0) return null;
      // nobody may step over the line from the middle through the start: the way to its other side leads round
      const gate = (c: number) => { const x = at(c % n), z = at(Math.floor(c / n)), s = Math.sin(dir), q = Math.cos(dir); return x * s + z * q <= 0 ? 0 : x * q - z * s >= 0 ? 1 : -1; };
      const s = gate(best); let end = -1;
      for (const m of [1, -1, n, -n, n + 1, n - 1, 1 - n, -1 - n]) if (part[best + m] === main && gate(best + m) === -s) { end = best + m; break; }
      const w = end < 0 ? null : way(best, end, { gate, want });
      return w && w.length > 12 ? even(take(w), true) : null;
    },
    /** As much of that round as there is, from one side of what bars it to the other. */
    part(want: number): Pt[] | null {
      const m = 72, cells = Array.from({ length: m }, (_, i) => { for (const d of [0, -0.011, 0.011, -0.022, -0.033]) { const g = (i * 2 * Math.PI) / m, c = Math.round((Math.cos(g) * (want + d) + reach) / CELL) * n + Math.round((Math.sin(g) * (want + d) + reach) / CELL); if (part[c] === main) return c; } return -1; });
      let long = 0, first = 0; for (let i = 0; i < m; i++) { if (cells[i] >= 0) continue; let l = 0; while (l < m && cells[(i + 1 + l) % m] >= 0) l++; if (l > long) { long = l; first = i + 1; } }
      const w = long > m * 0.3 ? way(cells[first % m], cells[(first + long - 1) % m], { gate: () => 0, want }) : null;
      return w && w.length > 12 ? even(take(w), false) : null;
    },
    /** From one place to another: an open line, or null when there is no way of its own. */
    across(a: Pt, b: Pt): Pt[] | null {
      const s = near(...a), e = near(...b), w = s >= 0 && e >= 0 && s !== e ? way(s, e) : null;
      return w && w.length > 9 && w.filter((c) => used[c]).length < w.length * 0.4 ? even(take(w), false) : null;
    },
  };
}
