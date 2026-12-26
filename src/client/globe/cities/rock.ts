// Mountains, for the map and for the towns that lie under them.
import * as THREE from 'three';
import { rng, type Corner } from './kit';

/** A short range: ridges and gullies worn into rock, snow on the heights, running out into the land at its foot. */
export function massif(seed: number, W = 26, D = 20): Corner[] {
  const r = rng(seed), out: Corner[] = [], w = 1.05, d = 0.78;
  const tops = [[0, 0, 0.42, 0.3], [0.24, 0.04, 0.3, 0.24], [-0.24, -0.03, 0.33, 0.25], [0.08, 0.16, 0.17, 0.2], [-0.11, 0.15, 0.15, 0.18]].map(([x, z, h, q]) => [x + (r() - 0.5) * 0.07, z + (r() - 0.5) * 0.06, h * (0.85 + r() * 0.3), q]);
  const seedAt = r() * 100, h2 = (a: number, b: number) => { const q = Math.sin(a * 127.1 + b * 311.7 + seedAt) * 43758.5453; return q - Math.floor(q); };
  const val = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b; };
  const ridge = (x: number, z: number) => { let v = 0, amp = 0.55; for (let o = 0, f = 6; o < 3; o++, f *= 2.1, amp *= 0.5) v += (1 - Math.abs(val(x * f + o * 9, z * f) * 2 - 1)) * amp; return v; };
  const height = (x: number, z: number) => {
    let h = 0; for (const [tx, tz, th, q] of tops) h = Math.max(h, th * Math.max(0, 1 - Math.hypot(x - tx, z - tz) / q) ** 1.15);
    return h * (0.55 + 0.62 * ridge(x, z)) - 0.032;   // the foot runs in under the ground
  };
  const e = 0.012, normal = (x: number, z: number): [number, number, number] => { const nx = height(x - e, z) - height(x + e, z), nz = height(x, z - e) - height(x, z + e), l = Math.hypot(nx, 2 * e, nz); return [nx / l, (2 * e) / l, nz / l]; };
  const rock = new THREE.Color(0x6d6657), dark = new THREE.Color(0x4a463e), foot = new THREE.Color(0x5d6143), snow = new THREE.Color(0xf1f4f8), c = new THREE.Color();
  const put = (i: number, j: number) => {
    const x = (i / W - 0.5) * w + (h2(i, j + 50) - 0.5) * 0.018, z = (j / D - 0.5) * d + (h2(i + 50, j) - 0.5) * 0.018, y = height(x, z), n = normal(x, z);
    c.copy(foot).lerp(rock, Math.min(1, Math.max(0, y) / 0.07)).lerp(dark, Math.max(0, Math.min(1, (0.72 - n[1]) * 2)) * 0.7).lerp(snow, Math.max(0, Math.min(1, (y - 0.19 - val(x * 14, z * 14) * 0.07) / 0.05)) * Math.max(0, Math.min(1, (n[1] - 0.22) * 3)));
    out.push({ p: [x, y < -0.02 ? -0.09 : y, z], n, c: [c.r, c.g, c.b] });
  };
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const at = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]];
    if (at.every(([p, q]) => height((p / W - 0.5) * w, (q / D - 0.5) * d) < -0.02)) continue;
    for (const q of [0, 1, 2, 0, 2, 3]) put(at[q][0], at[q][1]);
  }
  return out;
}
