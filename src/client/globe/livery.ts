// The markings that say whose a unit is: broad bands of paint with straight edges across the turret, the hull or the wing,
// a helmet, a cap, a flag. Each is a slice of the model cut out by up to three planes, and the edge is drawn where the
// plane passes (finish.ts), not along the triangles of the model: sorted by triangles the paint looked torn.
// Places are measured on the model: u along it (0 rear … 1 front), h height (0 … 1), s across it (−1 … 1).
import type * as THREE from 'three';

type Plane = [number, number, number, number];
/** `on`: which triangles it may lie on. `tone`: not the nation's paint but the skin of a face: the four of a squad, then the general. */
export interface Band { planes: Plane[]; on?: (u: number, h: number, s: number) => boolean; tone?: number }

const from = (u: number, lean = 0): Plane => [1, lean, 0, -u], to = (u: number, lean = 0): Plane => [-1, -lean, 0, u], over = (h: number): Plane => [0, 1, 0, -h], under = (h: number): Plane => [0, -1, 0, h];
/** The rim of a helmet or a cap, with a finer line of light. */
const rim = (h: number): Plane => [0, 2.5, 0, -2.5 * h];
const right = (s: number): Plane => [0, 0, 1, -s], left = (s: number): Plane => [0, 0, -1, -s];

const across = (u: number, wide: number, h: number, lean = 0): Band => ({ planes: [from(u, lean), to(u + wide, lean), over(h)] });
/** Several of them along one hull, in order. */
const row = (h: number, ...l: [number, number][]): Band[] => l.map(([u, wide], i) => ({ ...across(u, wide, h), on: (x) => x < half(l[i], l[i + 1]) && x > half(l[i - 1], l[i]) }));
const half = (a?: [number, number], b?: [number, number]) => (!a ? -1 : !b ? 2 : (a[0] + a[1] + b[0]) / 2);
/** The four soldiers of a squad: where each head is, the rim of the helmet on it, and which way the face looks (along u and s). */
export const HEADS = [[0.2, -0.45, 0.885, 0.92, -0.38], [0.33, 0.6, 0.885, 0.88, 0.47], [0.65, 0.15, 0.785, 0.95, 0.3], [0.62, -0.42, 0.575, 0.7, -0.7]] as const;
const heads = (): Band[] => HEADS.flatMap(([u, s, r, a, b], i) => {
  const near = (x: number, z: number, p: number, q: number) => Math.abs(x - u) < p && Math.abs(z - s) < q, k = 0.36 * a, l = 0.18 * b;   // the collar stands higher at the neck than under the chin
  return [{ planes: [rim(r)], on: (x, h, z) => near(x, z, 0.08, 0.155) && h > r - 0.01 }, { planes: [under(r + 0.02), [k, 1, l, 0.038 - r - k * u - l * s]], on: (x, h, z) => near(x, z, 0.07, 0.13) && h > r - 0.1 && h <= r - 0.01, tone: i }] as Band[];
});
const tips = (s: number): Band[] => [{ planes: [right(s)], on: (_u, _h, z) => z > s - 0.3 }, { planes: [left(s)], on: (_u, _h, z) => z < 0.3 - s }];

const BANDS: Record<string, Band[]> = {
  tank: [across(0.27, 0.18, 0.6)],
  artillery: [across(0.13, 0.18, 0.5)],
  aaa: [{ ...across(0.4, 0.17, 0.42), on: (_u, h, s) => h < 0.74 && Math.abs(s) < 0.55 }],
  sam: [across(0.72, 0.13, 0.5, 0.55)],
  mech: [{ planes: [over(0.66)], on: (u, h) => u < 0.2 && h > 0.6 }, across(0.3, 0.19, 0.3)],
  // rank by the number of bands: one on a destroyer, two on a cruiser, three on a battleship; a slanting one on a transport
  destroyer: row(0.11, [0.04, 0.12]),
  cruiser: row(0.11, [0.04, 0.1], [0.79, 0.07]),
  battleship: row(0.11, [0.045, 0.045], [0.14, 0.045], [0.85, 0.045]),
  transport: [{ planes: [[1, 0, 0.09, -0.74], [-1, 0, -0.09, 0.85], over(0.11)], on: (_u, h) => h < 0.34 }],
  carrier: [across(0.03, 0.08, 0.11)],
  mrbm_launcher: [across(0.3, 0.12, 0.5)], museum: [{ planes: [over(0.66)], on: (u, h, s) => h > 0.62 && Math.abs(s) < 0.4 && Math.abs(u - 0.5) < 0.4 }],
  submarine: [{ planes: [rim(0.8)] }],
  fighter: [...tips(0.86), { planes: [over(0.7), to(0.3)] }],
  bomber: [...tips(0.84), { planes: [over(0.6), to(0.25)] }],
  infantry: heads(),
  general: [{ planes: [rim(0.9)], on: (_u, h) => h > 0.893 }, { planes: [under(0.92), [0.36, 1, 0, -1.023]], on: (_u, h) => h > 0.8 && h <= 0.893, tone: 4 }],
};
/** Where a hull is divided so that no triangle reaches from one of its bands to the next (u). */
const CUTS: Record<string, number[]> = { cruiser: [0.465], battleship: [0.115, 0.5175] };
export const cutsOf = (id: string) => CUTS[id] ?? [];
export const bandsOf = (id: string) => BANDS[id] ?? [];

/** How far a corner lies inside each edge of a marking; nothing (0) where there is none. */
export const inside = (q: THREE.Vector4[] | undefined, p: { getX(i: number): number; getY(i: number): number; getZ(i: number): number }, i: number) => [0, 1, 2].map((k) => { const e = q?.[Math.min(k, q.length - 1)]; return e ? e.x * p.getX(i) + e.y * p.getY(i) + e.z * p.getZ(i) + e.w : 0; });
