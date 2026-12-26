// The ground under a nation's buildings in one territory: a round plot under each, and where plots meet they run
// together like drops of water, with one edge in the owner's colour round the whole.
import * as THREE from 'three';
import { cityMats, geometryOf } from './cities/kit';
import type { Disc } from './layout';
import { C } from './look';

/** The edge is this much of a plot's radius. */
export const RIM = 0.1;
type P = [number, number, number];   // a point and its distance from the plots (negative inside)

/** The part of a polygon where the distance is below (or, `up`, above) a level. */
function clip(poly: P[], level: number, up = false): P[] {
  const out: P[] = [], s = up ? -1 : 1;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], fa = (a[2] - level) * s, fb = (b[2] - level) * s;
    if (fa <= 0) out.push(a);
    if (fa < 0 !== fb < 0 && fa !== 0 && fb !== 0) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, level]); }
  });
  return out;
}

/** `at` gives the point on the globe for a point of the territory's map, `h` above the ground. */
export function pool(plots: Disc[], color: string, at: (x: number, y: number, h: number) => THREE.Vector3, h: number, ground: number = C.grass) {
  const mean = plots.reduce((a, p) => a + p.r, 0) / plots.length, rim = mean * RIM, soft = plots.length > 1 ? mean * 0.13 : 1;
  const far = (x: number, y: number) => { if (plots.length === 1) return Math.hypot(x - plots[0].x, y - plots[0].y) - plots[0].r; let s = 0; for (const p of plots) s += Math.exp(-(Math.hypot(x - p.x, y - p.y) - p.r) / soft); return -soft * Math.log(s); };
  const pad = rim * 2.5, x0 = Math.min(...plots.map((p) => p.x - p.r)) - pad, x1 = Math.max(...plots.map((p) => p.x + p.r)) + pad, y0 = Math.min(...plots.map((p) => p.y - p.r)) - pad, y1 = Math.max(...plots.map((p) => p.y + p.r)) + pad;
  const step = Math.max(Math.min(...plots.map((p) => p.r)) * 0.14, Math.max(x1 - x0, y1 - y0) / 70), nx = Math.ceil((x1 - x0) / step), ny = Math.ceil((y1 - y0) / step);
  const f = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => far(x0 + i * step, y0 + j * step)));
  // a gap closed in on all sides is filled
  const open = new Set<number>([0]), todo = [0];
  while (todo.length) { const c = todo.pop()!, i = c % (nx + 1), j = (c - i) / (nx + 1); for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { const k = b * (nx + 1) + a; if (a >= 0 && b >= 0 && a <= nx && b <= ny && f[b][a] > 0 && !open.has(k)) { open.add(k); todo.push(k); } } }
  f.forEach((row, j) => row.forEach((v, i) => { if (v > 0 && !open.has(j * (nx + 1) + i)) row[i] = -rim * 0.01; }));
  const o = at((x0 + x1) / 2, (y0 + y1) / 2, 0), buf = () => ({ pos: [] as number[], nor: [] as number[], col: [] as number[], uv: [] as number[] }), body = buf(), own = buf();
  const col = new THREE.Color(ground), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const tri = (b: typeof body, a: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3[], paint: THREE.Color | null) => {
    const flip = e1.subVectors(c, a).cross(e2.subVectors(d, a)).dot(n[0]) < 0, v = flip ? [a, d, c] : [a, c, d], m = flip ? [n[0], n[2], n[1]] : n;
    v.forEach((q, i) => { b.pos.push(q.x - o.x, q.y - o.y, q.z - o.z); b.nor.push(m[i].x, m[i].y, m[i].z); if (paint) b.col.push(paint.r, paint.g, paint.b); else b.col.push(1, 1, 1); b.uv.push(0.004, 0.002); });
  };
  const flat = (b: typeof body, poly: P[], paint: THREE.Color | null) => { if (poly.length < 3) return; const v = poly.map((p) => at(p[0], p[1], h)), n = v.map((q) => q.clone().normalize()); for (let i = 1; i < v.length - 1; i++) tri(b, v[0], v[i], v[i + 1], [n[0], n[i], n[i + 1]], paint); };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const X = x0 + i * step, Y = y0 + j * step, cell: P[] = [[X, Y, f[j][i]], [X + step, Y, f[j][i + 1]], [X + step, Y + step, f[j + 1][i + 1]], [X, Y + step, f[j + 1][i]]];
    if (cell.every((c) => c[2] > rim)) continue;
    flat(body, clip(cell, 0), col);
    const all = clip(cell, rim); flat(own, clip(all, 0, true), null);
    // the side of the edge, down into the ground
    all.forEach((a, k) => {
      const b = all[(k + 1) % all.length]; if (a[2] !== rim || b[2] !== rim) return;
      const q = [a, b].map(([x, y]) => at(x, y, h)), low = [a, b].map(([x, y]) => at(x, y, -0.0006));
      const n = [a, b].map(([x, y], z) => { const d = step * 0.2, gx = far(x + d, y) - far(x - d, y), gy = far(x, y + d) - far(x, y - d), l = Math.hypot(gx, gy) || 1; return at(x + (gx / l) * step, y + (gy / l) * step, h).sub(q[z]).normalize(); });
      tri(own, q[0], q[1], low[0], [n[0], n[1], n[0]], null); tri(own, q[1], low[1], low[0], [n[1], n[1], n[0]], null);
    });
  }
  const g = new THREE.Group(), [paint, mine] = cityMats(color);
  for (const m of [new THREE.Mesh(geometryOf(body), paint), new THREE.Mesh(geometryOf(own), mine)]) { m.receiveShadow = true; m.raycast = () => {}; g.add(m); }
  g.position.copy(o);
  return g;
}
