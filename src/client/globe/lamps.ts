// The lights a vehicle, ship or aircraft carries: head and tail lamps, lit portholes and bridge windows, red to port and
// green to starboard. They are small panes set on the skin of the model, wherever a line from outside first meets it.

type V3 = [number, number, number];
/** What a pane shines with: its number goes into the roughness of its corners (finish.ts). */
export const LAMP = { warm: 2, red: 3, green: 4, fire: 5 } as const;
export interface Pane { corners: V3[]; n: V3; lamp: number; power: number }

export function lampsOf(id: string, P: ArrayLike<number>, I: ArrayLike<number>, lo: V3, hi: V3): Pane[] {
  const out: Pane[] = [], size = [0, 1, 2].map((a) => hi[a] - lo[a]), L = Math.max(...size), at = (a: number, t: number) => lo[a] + size[a] * t;
  /** The outermost point met when looking along `axis` from its `from` end (1 or −1), at `u`, `v` on the other two axes. */
  const meet = (axis: number, from: number, u: number, v: number): { p: V3; n: V3 } | null => {
    const b = (axis + 1) % 3, c = (axis + 2) % 3; let best = -Infinity, tri = -1;
    for (let t = 0; t < I.length; t += 3) {
      const i = I[t] * 3, j = I[t + 1] * 3, k = I[t + 2] * 3, x0 = P[i + b] - u, y0 = P[i + c] - v, x1 = P[j + b] - u, y1 = P[j + c] - v, x2 = P[k + b] - u, y2 = P[k + c] - v;
      const w0 = x1 * y2 - x2 * y1, w1 = x2 * y0 - x0 * y2, w2 = x0 * y1 - x1 * y0;
      if (!((w0 > 0 && w1 > 0 && w2 > 0) || (w0 < 0 && w1 < 0 && w2 < 0))) continue;
      const d = ((P[i + axis] * w0 + P[j + axis] * w1 + P[k + axis] * w2) / (w0 + w1 + w2)) * from;
      if (d > best) { best = d; tri = t; }
    }
    if (tri < 0) return null;
    const [i, j, k] = [I[tri] * 3, I[tri + 1] * 3, I[tri + 2] * 3], e = [0, 1, 2].map((a) => P[j + a] - P[i + a]), f = [0, 1, 2].map((a) => P[k + a] - P[i + a]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1, s = Math.sign(n[axis] * from) || 1;
    const p: V3 = [0, 0, 0]; p[axis] = best * from; p[b] = u; p[c] = v;
    return { p, n: n.map((x) => (x * s) / l) as V3 };
  };
  /** A pane facing the way it was looked at from, `w` along the model or across it and `h` high. */
  const pane = (axis: number, from: number, p: V3, w: number, h: number, lamp: number, power: number) => {
    const [a, b] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1], n: V3 = [0, 0, 0]; n[axis] = from;
    const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => { const q = [...p] as V3; q[axis] += from * L * 0.0016; q[a] += (x * w * L) / 2; q[b] += (y * h * L) / 2; return q; });
    if ((axis === 0 ? -1 : axis === 1 ? -1 : 1) * from < 0) corners.reverse();
    out.push({ corners, n, lamp, power });
  };
  /** A lamp seen from every side. */
  const bulb = (p: V3, r: number, lamp: number, power: number) => { for (const axis of [0, 1, 2]) for (const from of [-1, 1]) { const q = [...p] as V3; q[axis] += (from * r * L) / 2; pane(axis, from, q, r, r, lamp, power); } };
  const furthest = (axis: number, from: number): V3 => { let k = 0; for (let i = 0; i < P.length; i += 3) if (P[i + axis] * from > P[k + axis] * from) k = i; return [P[k], P[k + 1], P[k + 2]]; };

  if (['tank', 'artillery', 'mech', 'sam', 'aaa', 'mrbm_launcher'].includes(id)) {
    for (const from of [1, -1]) for (const side of [-1, 1]) for (const h of [0.36, 0.42, 0.3, 0.48]) {
      const m = meet(0, from, at(1, h), (lo[2] + hi[2]) / 2 + (side * size[2] * 0.62) / 2);
      if (!m || m.n[0] * from < 0.3) continue;
      pane(0, from, m.p, from > 0 ? 0.03 : 0.022, from > 0 ? 0.022 : 0.012, from > 0 ? LAMP.warm : LAMP.red, from > 0 ? 1.5 : 0.8); break;
    }
  }
  if (['destroyer', 'cruiser', 'battleship', 'transport', 'carrier'].includes(id)) {
    let seed = id.length * 7 + 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const from of [1, -1]) for (const h of [0.31, 0.38, 0.45, 0.52, 0.6]) for (let u = 0.12; u < 0.86; u += 0.0165) {
      const room = rnd(); if (room > 0.55) continue;
      const m = meet(2, from, at(0, u), at(1, h)); if (!m || m.n[2] * from < 0.75) continue;
      pane(2, from, m.p, 0.0075, 0.0045, LAMP.warm, 0.45 + room);
    }
    for (const from of [1, -1]) { const m = meet(2, from, at(0, 0.56), at(1, 0.42)); if (m) pane(2, from, m.p, 0.012, 0.009, from > 0 ? LAMP.green : LAMP.red, 1.6); }
    for (let z = -0.6; z < 0.61; z += 0.15) { const m = meet(0, 1, at(1, 0.5), (lo[2] + hi[2]) / 2 + (z * size[2]) / 2); if (m && m.n[0] > 0.5) pane(0, 1, m.p, 0.009, 0.006, LAMP.warm, 0.9); }
    bulb(furthest(1, 1), 0.007, LAMP.warm, 1.6);
    if (id === 'carrier') for (const side of [-1, 1]) for (let u = 0.06; u < 0.95; u += 0.042) { const m = meet(1, 1, (lo[2] + hi[2]) / 2 + side * size[2] * 0.4, at(0, u)); if (m && m.n[1] > 0.8) pane(1, 1, m.p, 0.005, 0.005, LAMP.warm, 1.1); }
  }
  if (id === 'fighter' || id === 'bomber') {
    const r = id === 'fighter' ? 0.013 : 0.009;
    bulb(furthest(2, 1), r, LAMP.green, 1.1); bulb(furthest(2, -1), r, LAMP.red, 1.2); bulb(furthest(1, 1), r * 0.8, LAMP.warm, 0.9);
  }
  return out;
}
