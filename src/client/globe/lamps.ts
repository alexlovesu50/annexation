// The lights a vehicle, ship or aircraft carries: head and tail lamps, lit portholes and bridge windows, red to port and
// green to starboard, and identification lamps in the colour of its nation. They are small panes set on the skin of the model, wherever a line from outside first meets it.

type V3 = [number, number, number];
/** What a pane shines with: its number goes into the roughness of its corners (finish.ts). */
export const LAMP = { warm: 2, red: 3, green: 4, fire: 5, team: 6 } as const;
export interface Pane { corners: V3[]; n: V3; lamp: number; power: number }

export function lampsOf(id: string, P: ArrayLike<number>, I: ArrayLike<number>, lo: V3, hi: V3): Pane[] {
  const out: Pane[] = [], size = [0, 1, 2].map((a) => hi[a] - lo[a]), L = Math.max(...size), at = (a: number, t: number) => lo[a] + size[a] * t;
  // the triangles in strips across each view, so that a look need not go through all of them
  const STRIPS = 64, strips: number[][][] = [], strip = (b: number, x: number) => Math.max(0, Math.min(STRIPS - 1, Math.floor(((x - lo[b]) / (size[b] || 1)) * STRIPS)));
  const sorted = (b: number) => strips[b] ??= (() => {
    const s: number[][] = Array.from({ length: STRIPS }, () => []);
    for (let t = 0; t < I.length; t += 3) { const x = P[I[t] * 3 + b], y = P[I[t + 1] * 3 + b], z = P[I[t + 2] * 3 + b]; for (let k = strip(b, Math.min(x, y, z)), to = strip(b, Math.max(x, y, z)); k <= to; k++) s[k].push(t); }
    return s;
  })();
  /** The outermost point met when looking along `axis` from its `from` end (1 or −1), at `u`, `v` on the other two axes. */
  const meet = (axis: number, from: number, u: number, v: number): { p: V3; n: V3 } | null => {
    const b = (axis + 1) % 3, c = (axis + 2) % 3; let best = -Infinity, tri = -1;
    for (const t of sorted(b)[strip(b, u)]) {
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
  const pane = (axis: number, from: number, p: V3, w: number, h: number, lamp: number, power: number, lift = 0.0016) => {
    const [a, b] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1], n: V3 = [0, 0, 0]; n[axis] = from;
    const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => { const q = [...p] as V3; q[axis] += from * L * lift; q[a] += (x * w * L) / 2; q[b] += (y * h * L) / 2; return q; });
    if ((axis === 0 ? -1 : axis === 1 ? -1 : 1) * from < 0) corners.reverse();
    out.push({ corners, n, lamp, power });
  };
  /** A lamp seen from every side. */
  const bulb = (p: V3, r: number, lamp: number, power: number) => { for (const axis of [0, 1, 2]) for (const from of [-1, 1]) { const q = [...p] as V3; q[axis] += (from * r * L) / 2; pane(axis, from, q, r, r, lamp, power, 0); } };
  const furthest = (axis: number, from: number): V3 => { let k = 0; for (let i = 0; i < P.length; i += 3) if (P[i + axis] * from > P[k + axis] * from) k = i; return [P[k], P[k + 1], P[k + 2]]; };

  if (['tank', 'artillery', 'mech', 'sam', 'aaa', 'mrbm_launcher'].includes(id)) {
    for (const from of [1, -1]) for (const side of [-1, 1]) for (const h of id === 'mech' ? [0.27, 0.3, 0.24, 0.33] : [0.36, 0.42, 0.3, 0.48]) {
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
  // whose it is: light bars along the roof and the flanks of vehicles, a lamp on each soldier, one small lamp elsewhere
  const mid = (lo[2] + hi[2]) / 2, half = size[2] / 2;
  const roof = (u: number, w: number) => meet(1, 1, mid + half * w, at(0, u)), above = (m: { p: V3 } | null, r: number, power: number) => { if (m) bulb([m.p[0], m.p[1] + r * L * 0.5, m.p[2]], r, LAMP.team, power); };
  if (['tank', 'artillery', 'mech', 'sam', 'aaa', 'mrbm_launcher'].includes(id)) {
    for (const side of [-1, 1]) {
      // a bar needs a level place to lie on: of the spots along the roof the two levellest are taken, and one towards each end
      const level = (u: number, w: number) => { const m = roof(u, w), e = [roof(u - 0.045, w), roof(u + 0.045, w), roof(u, w * 1.08), roof(u, w * 0.92)]; if (!m || m.n[1] < 0.6 || e.some((x) => !x)) return null; const off = Math.max(...e.map((x) => Math.abs(x!.p[1] - m.p[1]))) / L; return off < 0.014 ? { m, off, u } : null; };
      const best = (us: number[], ws: number[]) => us.flatMap((u) => ws.map((w) => level(u, side * w))).filter((x) => x !== null).sort((a, b) => a.off - b.off)[0];
      for (const us of [[0.28, 0.32, 0.36, 0.4], [0.5, 0.54, 0.58, 0.62]]) { const b = best(us, [0.3, 0.38, 0.46]); if (b) pane(1, 1, b.m.p, 0.022, 0.085, LAMP.team, 1.5, 0.004); }
      for (const us of [[0.1, 0.14, 0.18], [0.74, 0.78, 0.82, 0.86]]) { const b = best(us, [0.6, 0.68, 0.76]); if (b) pane(1, 1, b.m.p, 0.05, 0.022, LAMP.team, 1.5, 0.004); }
      const flank = (u: number, h: number) => { const m = meet(2, side, at(0, u), at(1, h)), e = [-0.05, 0, 0.05].map((d) => meet(2, side, at(0, u + d), at(1, h) + (d ? 0 : 0.012 * L))); if (!m || m.n[2] * side < 0.5 || e.some((x) => !x)) return null; const off = Math.max(...e.map((x) => Math.abs(x!.p[2] - m.p[2]))) / L; return off < 0.012 ? { m, off } : null; };
      for (const us of [[0.2, 0.24, 0.28], [0.46, 0.5, 0.54], [0.7, 0.74, 0.78]]) {
        const b = us.flatMap((u) => [0.52, 0.46, 0.4, 0.34, 0.28].map((h) => flank(u, h))).filter((x) => x !== null).sort((p, q) => p.off - q.off)[0];
        if (b) pane(2, side, b.m.p, 0.09, 0.018, LAMP.team, 1.4, 0.004);
      }
    }
    above(roof(0.4, 0), 0.024, 2.2);
  }
  if (id === 'infantry' || id === 'general') {
    // on the crown of each helmet, and on the shoulders beside it
    const heads: V3[] = [], tops: V3[] = [];
    for (let u = 0.02; u < 1; u += 0.03) for (let w = -0.97; w < 1; w += 0.06) { const m = roof(u, w); if (m && m.p[1] > at(1, 0.6)) tops.push(m.p); }
    tops.sort((a, b) => b[1] - a[1]);
    for (const p of tops) if (p[1] > at(1, 0.84) && heads.every((q) => Math.hypot(p[0] - q[0], p[2] - q[2]) > L * 0.16)) { heads.push(p); if (id === 'general') break; }
    for (const p of heads) {
      bulb([p[0], p[1] - L * 0.002, p[2]], 0.026, LAMP.team, 1.7);
      for (const s of [-1, 1]) { const q = tops.filter((t) => t[1] < p[1] - size[1] * 0.1 && t[1] > p[1] - size[1] * 0.24 && Math.hypot(t[0] - p[0], t[2] - p[2]) < L * 0.14 && (t[2] - p[2]) * s > L * 0.03)[0]; if (q) pane(1, 1, q, 0.03, 0.03, LAMP.team, 1.5, 0.006); }
    }
  }
  // let into the flight deck, where nothing may stand
  if (id === 'carrier') for (const u of [0.05, 0.93]) for (const w of [-0.12, 0.12]) { const m = roof(u, w); if (m) pane(1, 1, m.p, 0.026, 0.005, LAMP.team, 1.8); }
  if (['destroyer', 'cruiser', 'battleship', 'transport', 'submarine'].includes(id)) { above(roof(0.08, 0), 0.012, 1.8); above(roof(0.95, 0), 0.009, 1.5); }
  if (id === 'fighter' || id === 'bomber') above(roof(0.42, 0), id === 'fighter' ? 0.018 : 0.012, 1.8);
  if (id === 'fighter' || id === 'bomber') {
    const r = id === 'fighter' ? 0.013 : 0.009;
    bulb(furthest(2, 1), r, LAMP.green, 1.1); bulb(furthest(2, -1), r, LAMP.red, 1.2); bulb(furthest(1, 1), r * 0.8, LAMP.warm, 0.9);
  }
  return out;
}
