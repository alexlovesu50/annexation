// People: which part of a soldier or a general is skin, hair, cloth, leather or steel. They arrive as one grey mesh,
// but its creases follow the real edges (a sleeve, a collar, the brim of a helmet), so every triangle can be told by
// where it sits. Places are those of livery.ts (u along, h height, s across); reach is measured in the model's own
// length, so that a ball round a hand is round. What is loose in the mesh (a rifle, a pouch) is known by its size.
import type { Part } from './paintParts';

/** `c`: how many triangles hang together with this one. `r`: which marking of livery.ts lies on it, -1 for none. */
export interface Spot { u: number; h: number; s: number; c: number; size: [number, number, number] }
export interface Piece { part: Part; r: number }

type P3 = readonly [number, number, number];
/** How far a point is from the line between two others. */
function off({ u, h, s, size: [x, y, z] }: Spot, a: P3, b: P3) {
  const p = [(u - a[0]) * x, (h - a[1]) * y, ((s - a[2]) * z) / 2], d = [(b[0] - a[0]) * x, (b[1] - a[1]) * y, ((b[2] - a[2]) * z) / 2];
  const t = Math.max(0, Math.min(1, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1)));
  return Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t);
}

/** The four soldiers: the axis of the head (u, s), the brim of the helmet, and which way the face looks (along u and s). */
export const HEADS = [[0.18, -0.42, 0.885, 0.92, -0.38], [0.318, 0.61, 0.885, 0.88, 0.47], [0.623, 0.195, 0.785, 0.95, 0.3], [0.614, -0.425, 0.575, 0.7, -0.7]] as const;
/** Where between the eyes the middle of each face is: aside from the axis of the head, and height; in lengths of the model. */
const BROWS = [[-0.005, 0.876], [0.0, 0.876], [-0.008, 0.776], [0.005, 0.566]] as const;
/** How far a spot of soldier `i` is from the point between the eyes (to the side, up, ahead of the axis of the head), in hundredths
 *  of the length of the squad, as planes on u, h, s. The soldiers have no eyes in their mesh: they are drawn there (finish.ts). */
export function gaze(i: number): [number, number, number, number][] {
  const [a, b, , fu, fs] = HEADS[i], [mid, high] = BROWS[i], [x, y, z] = [78.46, 69.66, 50], l = Math.hypot(fu, fs), [f, g] = [fu / l, fs / l];
  return [[-g * x, 0, f * z, g * a * x - f * b * z - mid * 100], [0, y, 0, -high * y], [f * x, 0, g * z, -f * a * x - g * b * z]];
}
/** Bare hands: whose, from the wrist to the fingers, how thick; `c`: only on a piece larger than this. */
const HANDS: [number, P3, P3, number, number][] = [
  [0, [0.325, 0.67, -0.405], [0.315, 0.665, -0.46], 0.024, 1000], [0, [0.325, 0.61, -0.655], [0.325, 0.61, -0.7], 0.025, 1000],
  [1, [0.268, 0.657, 0.728], [0.3, 0.64, 0.735], 0.024, 1000], [1, [0.435, 0.608, 0.78], [0.42, 0.583, 0.88], 0.025, 1000],
  [2, [0.718, 0.56, 0.375], [0.738, 0.55, 0.325], 0.024, 1000], [2, [0.795, 0.485, 0.12], [0.868, 0.476, 0.175], 0.022, 1000],
  [3, [0.745, 0.46, -0.7], [0.735, 0.425, -0.735], 0.027, 1000],
];
/** Rifles that are of one piece with the soldier who holds them. */
const RIFLES: [P3, P3, number][] = [
  [[0.2, 0.822, 0.62], [0.54, 0.505, 0.995], 0.026], [[0.16, 0.71, 0.61], [0.31, 0.69, 0.735], 0.016],
  [[0.62, 0.69, 0.365], [1, 0.428, 0.01], 0.026], [[0.62, 0.63, 0.41], [0.74, 0.585, 0.3], 0.016],
];

function soldier(t: Spot): Piece {
  const { u, h, s, c } = t, [x, , z] = t.size;
  if (c === 74) return { part: 'skin', r: 4 };                          // a hand on the trigger
  if (c === 216) return { part: 'helmet', r: 0 };
  if (c === 419 || c === 344) return { part: 'rifle', r: -1 };
  if (c === 112) return { part: 'tube', r: -1 };
  if (c < 1000) return { part: c > 25 && c < 52 ? 'rubber' : 'web', r: -1 };   // sights, holsters and magazines; pouches
  for (let i = 0; i < HEADS.length; i++) {
    const [a, b, brim, fu, fs] = HEADS[i], du = (u - a) * x, ds = ((s - b) * z) / 2, r = Math.hypot(du, ds), ahead = du * fu + ds * fs;
    if (r > 0.08 || h < brim - 0.1) continue;
    const inner = ahead > 0 && ((r < 0.0415 && h < brim + 0.035) || (r < 0.058 && h < brim + 0.024));            // the brow, under the brim
    if (i < 3 && !inner && (h > brim + 0.012 || (r > 0.0405 && ahead < 0.03 && h > brim - 0.022))) return { part: 'helmet', r: 0 };
    if (r < (h < brim - 0.082 ? 0.027 : h < brim - 0.05 && ahead < 0.01 ? 0.034 : ahead > 0.02 ? 0.057 : 0.05)) return { part: 'skin', r: i + 1 };
  }
  if (h > 0.3) {
    if (off(t, [0.275, 0.708, 0.715], [0.395, 0.612, 0.865]) < 0.017) return { part: 'rifle', r: -1 };   // its underside, between two hands
    for (const [i, a, b, thick, least] of HANDS) if (c > least && off(t, a, b) < thick) return { part: 'skin', r: i + 1 };
    for (const [a, b, thick] of RIFLES) if (off(t, a, b) < thick) return { part: 'rifle', r: -1 };
  }
  return { part: h < 0.1 ? 'boots' : 'cloth', r: -1 };
}

function general(t: Spot): Piece {
  const { u, h, s, c } = t;
  if (c < 1000) return { part: c === 780 ? 'rubber' : c === 330 ? 'tablet' : c === 190 ? 'leather' : c === 24 ? 'gold' : 'rubber', r: -1 };
  const brim = u < 0.49 ? 0.9115 : 0.9165 - 0.18 * (u - 0.49), collar = u < 0.44 ? 0.875 - 0.425 * (u - 0.325) : 0.822;
  if (h > brim) {
    if (u > 0.485 && h < 0.9205) return { part: 'peak', r: -1 };
    if (u > 0.485 && h < 0.9345) return { part: 'gold', r: -1 };         // the cord, and the badge above it
    if (u > 0.55 && h < 0.963 && Math.abs(s + 0.1) < 0.075) return { part: 'gold', r: -1 };
    return { part: 'helmet', r: 0 };
  }
  if (h > collar && u > 0.31 && u < 0.6 && Math.abs(s + 0.077) < 0.24) {
    if (u < 0.425 && h > 0.868 + (0.425 - u) * 0.1) return { part: 'hair', r: -1 };
    if (h > 0.8845 && h < 0.8895 && u > 0.518 && (Math.abs(s + 0.053) < 0.024 || Math.abs(s + 0.193) < 0.024)) return { part: 'eye', r: -1 };
    if (h > 0.897 && u > 0.522 && Math.abs(s + 0.12) > 0.035 && Math.abs(s + 0.12) < 0.12) return { part: 'hair', r: -1 };
    return { part: 'skin', r: 1 };
  }
  if ((off(t, [0.72, 0.647, 0.44], [0.78, 0.645, 0.3]) < 0.04 && u > 0.685) || (h > 0.59 && u > 0.7 && s < -0.42)) return { part: 'skin', r: 1 };
  return { part: h < 0.1 ? 'boots' : 'cloth', r: -1 };
}
const FIGURES: Record<string, (t: Spot) => Piece> = { infantry: soldier, general };
export const isFigure = (id: string) => id in FIGURES;

/** Too small to be asked by those round them. */
const FINE = new Set<Part>(['eye', 'hair']);
/** For each corner, which spot of the mesh it is (corners that lie on each other are one). */
function welded(P: ArrayLike<number>) {
  const ids = new Map<string, number>();
  return Array.from({ length: P.length / 3 }, (_, i) => { const k = P[i * 3].toFixed(5) + P[i * 3 + 1].toFixed(5) + P[i * 3 + 2].toFixed(5); let n = ids.get(k); if (n === undefined) ids.set(k, (n = ids.size)); return n; });
}
/** What every triangle of a figure is. Told by place alone the edges come out jagged, so they are then drawn to the
 *  creases: a triangle that lies smoothly among others of another kind joins them. `lo`, `size`: the box round it. */
export function* sorted(id: string, P: ArrayLike<number>, I: ArrayLike<number>, lo: P3, size: [number, number, number]): Generator<void, Piece[]> {
  const at = welded(P), N = I.length / 3, up = at.map((_, i) => i), root = (x: number) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  const n = new Float32Array(N * 3), edges = new Map<number, number>(), next = new Int32Array(N * 3).fill(-1), long = new Float32Array(N * 3), many = new Map<number, number>();
  for (let t = 0; t < N; t++) {
    if (t % 1024 === 0) yield;
    const [a, b, c] = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]].map((i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]), e = [0, 1, 2].map((k) => b[k] - a[k]), f = [0, 1, 2].map((k) => c[k] - a[k]);
    const x = e[1] * f[2] - e[2] * f[1], y = e[2] * f[0] - e[0] * f[2], z = e[0] * f[1] - e[1] * f[0], l = Math.hypot(x, y, z) || 1; n.set([x / l, y / l, z / l], t * 3);
    [a, b, c].forEach((p, k) => {
      const q = [a, b, c][(k + 1) % 3], i = at[I[t * 3 + k]], j = at[I[t * 3 + ((k + 1) % 3)]], key = i < j ? i * 1e6 + j : j * 1e6 + i, o = edges.get(key);
      long[t * 3 + k] = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); up[root(i)] = root(j);
      if (o === undefined) edges.set(key, t * 3 + k); else { next[o] = t; next[t * 3 + k] = Math.floor(o / 3); }
    });
  }
  for (let t = 0; t < N; t++) { const r = root(at[I[t * 3]]); many.set(r, (many.get(r) ?? 0) + 1); }
  const out: Piece[] = [];
  for (let t = 0; t < N; t++) {
    if (t % 1024 === 0) yield;
    const m = [0, 1, 2].map((k) => (P[I[t * 3] * 3 + k] + P[I[t * 3 + 1] * 3 + k] + P[I[t * 3 + 2] * 3 + k]) / 3);
    out.push(FIGURES[id]({ u: (m[0] - lo[0]) / size[0], h: (m[1] - lo[1]) / size[1], s: ((m[2] - lo[2]) / size[2]) * 2 - 1, c: many.get(root(at[I[t * 3]]))!, size }));
  }
  for (let go = 0; go < 14; go++) {
    let moved = 0; yield;
    for (let t = 0; t < N; t++) {
      const me = out[t]; if (FINE.has(me.part)) continue;
      const votes: [Piece, number][] = [[me, 0]]; let all = 0;
      for (let k = 0; k < 3; k++) {
        const o = next[t * 3 + k]; if (o < 0 || FINE.has(out[o].part)) continue;
        const flat = Math.max(0, n[t * 3] * n[o * 3] + n[t * 3 + 1] * n[o * 3 + 1] + n[t * 3 + 2] * n[o * 3 + 2]), w = long[t * 3 + k] * (0.06 + flat ** 6), v = votes.find(([q]) => q.part === out[o].part && q.r === out[o].r);
        all += w; if (v) v[1] += w; else votes.push([out[o], w]);
      }
      const best = votes.reduce((a, b) => (b[1] > a[1] + 0.08 * all ? b : a));
      if (best[0] !== me && best[1] > votes[0][1]) { out[t] = best[0]; moved++; }
    }
    if (!moved) break;
  }
  return out;
}

const near = (x: number, at: number, wide: number) => Math.max(0, 1 - Math.abs(x - at) / wide);
/** How much blood shows through the skin at a spot (nose, cheeks, ears, lips, knuckles), or below nothing: a shaven jaw. */
export function flush(id: string, t: Spot): number {
  const { u, h, s } = t;
  if (id === 'general') {
    if (u > 0.62) return 0.25;
    const front = Math.max(0, Math.min(1, (u - 0.47) / 0.05)), out = Math.abs(s + 0.12);
    if (h < 0.8615 && h > 0.852 && out < 0.07 && u > 0.5) return 0.9;    // the lips
    const nose = near(h, 0.874, 0.014) * near(out, 0, 0.07) * front, cheek = near(h, 0.872, 0.016) * near(out, 0.13, 0.08) * front, ear = near(u, 0.43, 0.035) * near(h, 0.89, 0.03) * (Math.abs(s + 0.077) > 0.13 ? 1 : 0);
    return 0.55 * nose + 0.4 * cheek + 0.6 * ear - 0.6 * near(h, 0.843, 0.02) * Math.min(1, Math.max(0, (u - 0.42) / 0.04));
  }
  for (const [a, b, brim, fu, fs] of HEADS) {
    const du = (u - a) * t.size[0], ds = ((s - b) * t.size[2]) / 2, ahead = du * fu + ds * fs;
    if (Math.hypot(du, ds) < 0.062 && h > brim - 0.1) return Math.max(0, Math.min(1, ahead / 0.035)) * (0.5 * near(h, brim - 0.03, 0.03) - 0.55 * near(h, brim - 0.075, 0.03));
  }
  return 0.25;
}
