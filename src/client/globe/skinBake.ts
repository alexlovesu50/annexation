// The surfaces everything is made of, drawn by rule rather than photographed: armour plate, ship's hull, brick, roof
// tiles, grass, rock … each a square that repeats without a seam. Every point holds four numbers: how the surface
// leans (red, green), how light it is (blue) and how rough (alpha), all with 128 for "as it was".
// No screen and no three.js in here: it runs in a worker (skinWorker.ts).

export const SKINS = ['paint', 'plate', 'hull', 'airframe', 'tread', 'cloth', 'deck', 'concrete', 'brick', 'tile', 'ribbed', 'ashlar', 'grass', 'soil', 'rock', 'sand', 'snow', 'pave', 'leaf'] as const;
export type Skin = (typeof SKINS)[number];
export const skinNo = (s: Skin) => SKINS.indexOf(s);

const hash = (a: number, b: number, s: number) => { let q = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(s, 974711)) | 0; q = Math.imul(q ^ (q >>> 13), 1274126177); return ((q ^ (q >>> 16)) >>> 0) / 4294967296; };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Noise over the unit square with `fx` by `fy` cells, the same on opposite edges. */
function value(u: number, v: number, fx: number, fy: number, seed: number) {
  const x = u * fx, y = v * fy, i = Math.floor(x), j = Math.floor(y), s = x - i, t = y - j, a = s * s * (3 - 2 * s), b = t * t * (3 - 2 * t);
  const i0 = mod(i, fx), i1 = mod(i + 1, fx), j0 = mod(j, fy), j1 = mod(j + 1, fy);
  return mix(mix(hash(i0, j0, seed), hash(i1, j0, seed), a), mix(hash(i0, j1, seed), hash(i1, j1, seed), a), b);
}
function fbm(u: number, v: number, f: number, oct: number, seed: number, stretch = 1) {
  let s = 0, a = 0.5, n = 0;
  for (let o = 0; o < oct; o++, a *= 0.5, f *= 2) { s += value(u, v, f, Math.max(1, Math.round(f * stretch)), seed + o) * a; n += a; }
  return s / n;
}
/** Distance to the nearest and second nearest of scattered points, and which one it is. */
function cells(u: number, v: number, f: number, seed: number): [number, number, number] {
  const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0;
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
    const ci = mod(i + p, f), cj = mod(j + q, f), d = Math.hypot(i + p + hash(ci, cj, seed) - x, j + q + hash(ci, cj, seed + 1) - y);
    if (d < a) { b = a; a = d; id = hash(ci, cj, seed + 2); } else if (d < b) b = d;
  }
  return [a, b, id];
}
/** Courses of blocks, each row shifted by `shift`: distance to the joint (in rows) and the block's own number. */
function courses(u: number, v: number, nx: number, ny: number, shift: number, seed: number): [number, number, number, number] {
  const y = v * ny, j = Math.floor(y), x = u * nx + (mod(j, ny) % 2) * shift, i = Math.floor(x), fx = x - i, fy = y - j;
  const ratio = ny / nx;   // a block is this many rows long
  return [Math.min(Math.min(fx, 1 - fx) * ratio, fy, 1 - fy), hash(mod(i, nx), mod(j, ny), seed), fx, fy];
}
/** Panels of uneven size: [distance to the nearest edge, number, distance to a corner], all in parts of the square. */
function panels(u: number, v: number, rows: readonly number[], cuts: readonly (readonly number[])[], seed: number): [number, number, number] {
  let j = 0; while (v >= rows[j + 1]) j++;
  const c = cuts[j]; let i = c.length - 1; while (i >= 0 && u < c[i]) i--;
  const l = i < 0 ? c[c.length - 1] - 1 : c[i], r = i === c.length - 1 ? c[0] + 1 : c[i + 1], a = Math.min(u - l, r - u), b = Math.min(v - rows[j], rows[j + 1] - v);
  return [Math.min(a, b), hash(mod(i, c.length), j, seed), Math.hypot(a - 0.028, b - 0.028)];
}
const dot = (u: number, v: number, nx: number, ny: number, r: number) => { const x = u * nx - Math.floor(u * nx) - 0.5, y = (v * ny - Math.floor(v * ny) - 0.5) * (nx / ny); return 1 - step(r * 0.55, r, Math.hypot(x, y)); };

/** height (in parts of the square), lightness, roughness — the last two around 0. */
type Draw = (u: number, v: number) => [number, number, number];
const DRAW: Record<Skin, Draw> = {
  // service paint on steel: brush marks, small dents, chips along nothing in particular
  paint: (u, v) => { const n = fbm(u, v, 6, 4, 1), f = fbm(u, v, 40, 2, 9), c = step(0.72, 0.8, fbm(u, v, 22, 3, 5)); return [n * 0.004 + f * 0.0012 - c * 0.0012, (n - 0.5) * 0.35 + (f - 0.5) * 0.18 + c * 0.16, (n - 0.5) * 0.3 - c * 0.35]; },
  // armour: plates of different size with weld beads between them, bolts in their corners, scuffs
plate: (u, v) => {
    const [e, id, corner] = panels(u, v, [0, 0.3, 0.44, 0.78, 1], [[0.08, 0.62], [0.2, 0.36, 0.8], [0.04, 0.45, 0.7], [0.28, 0.9]], 11), n = fbm(u, v, 5, 4, 12), f = fbm(u, v, 48, 2, 13), seam = 1 - step(0.003, 0.008, e);
    const bead = step(0.007, 0.011, e) * (1 - step(0.012, 0.018, e)) * (0.6 + 0.4 * Math.sin((u + v) * Math.PI * 2 * 60)), bolt = 1 - step(0.006, 0.0105, corner);
    const scuff = step(0.66, 0.8, fbm(u, v, 14, 4, 14)) * step(0.35, 0.6, n), run = step(0.55, 0.8, value(u, v, 34, 3, 15)) * step(0.4, 0.7, value(u, v, 7, 5, 16)) * 0.5;
    return [n * 0.004 + f * 0.0009 + (id - 0.5) * 0.004 - seam * 0.008 + bead * 0.0025 + bolt * 0.005, (id - 0.5) * 0.16 + (n - 0.5) * 0.34 + (f - 0.5) * 0.14 - seam * 0.5 + bolt * 0.12 + scuff * 0.2 - run * 0.24, (n - 0.5) * 0.25 - scuff * 0.4 + seam * 0.3];
  },
  // a ship's side: long strakes, frames showing through the plating, rust weeping from the seams
  hull: (u, v) => {
    const [e, id, x] = courses(u, v, 2, 5, 0.5, 21), n = fbm(u, v, 4, 4, 22), seam = 1 - step(0.02, 0.055, e), frame = Math.sin(u * Math.PI * 2 * 12) * 0.5 + 0.5;
    const weep = step(0.6, 0.86, value(u, v, 46, 2, 23)) * step(0.35, 0.75, value(u, v, 9, 4, 24)), f = fbm(u, v, 44, 2, 25);
    return [n * 0.002 + frame * 0.0022 - seam * 0.0055 + (1 - step(0.02, 0.05, Math.abs(x - 0.5))) * 0.001, (id - 0.5) * 0.12 + (n - 0.5) * 0.24 + (f - 0.5) * 0.1 - seam * 0.36 - weep * 0.34, (n - 0.5) * 0.25 + weep * 0.5 + (id - 0.5) * 0.12];
  },
  // an aircraft's skin: thin panel lines, rows of flush rivets, faint oil stains along the flow
airframe: (u, v) => {
    const [e, id] = panels(u, v, [0, 0.17, 0.5, 0.61, 1], [[0.1, 0.42, 0.74], [0.3, 0.86], [0.12, 0.24, 0.66], [0.02, 0.52]], 31), seam = 1 - step(0.002, 0.006, e), n = fbm(u, v, 3, 4, 32, 4), f = fbm(u, v, 50, 2, 33);
    const rivet = (1 - step(0.002, 0.005, Math.abs(e - 0.016))) * step(0.1, 0.6, Math.sin((u + v) * Math.PI * 2 * 50));
    return [n * 0.001 - seam * 0.004 - rivet * 0.0012, (id - 0.5) * 0.15 + (n - 0.5) * 0.24 + (f - 0.5) * 0.06 - seam * 0.46 - rivet * 0.2, (id - 0.5) * 0.24 + (n - 0.5) * 0.2];
  },
  // track links and tyre lugs: raised bars with mud packed between them
  tread: (u, v) => {
    const x = u * 12, i = Math.floor(x), f = x - i, half = v * 4 + (i % 2) * 0.5, g = half - Math.floor(half), bar = step(0.1, 0.22, f) * (1 - step(0.68, 0.8, f)) * step(0.04, 0.12, g) * (1 - step(0.88, 0.96, g)), n = fbm(u, v, 14, 4, 41);
    return [bar * 0.02 + n * 0.006, bar * 0.3 - 0.2 + (n - 0.5) * 0.45, (n - 0.5) * 0.3 - bar * 0.25];
  },
  // uniform cloth: a weave, creases, blotches of camouflage
  cloth: (u, v) => { const w = Math.sin(u * Math.PI * 2 * 64) * Math.sin(v * Math.PI * 2 * 64), c = Math.abs(fbm(u, v, 5, 3, 51) - 0.5) * 2, b = step(0.5, 0.56, fbm(u, v, 5, 3, 53)), d = step(0.6, 0.65, fbm(u, v, 6, 3, 57)); return [w * 0.00028 + c * 0.014, w * 0.012 - 0.05 + b * 0.24 - d * 0.42 - (1 - step(0, 0.2, c)) * 0.12, 0.05]; },
  // a ship's deck: rough coat laid in long strips, tie-down points, tyre marks
  deck: (u, v) => { const [e, id] = courses(u, v, 1, 6, 0.5, 61), g = fbm(u, v, 60, 2, 62), n = fbm(u, v, 5, 4, 63), p = dot(u, v, 6, 6, 0.1), seam = 1 - step(0.012, 0.04, e), m = step(0.6, 0.8, fbm(u, v, 4, 3, 66, 5)); return [g * 0.0035 - seam * 0.003 - p * 0.006, (id - 0.5) * 0.12 + (g - 0.5) * 0.3 + (n - 0.5) * 0.3 - seam * 0.3 - p * 0.55 - m * 0.2, (g - 0.5) * 0.3]; },
  // poured concrete: the marks of the boards and the tie holes, water stains running down
  concrete: (u, v) => {
    const [e, id, x, y] = courses(u, v, 3, 3, 0, 71), n = fbm(u, v, 6, 5, 72), f = fbm(u, v, 52, 2, 73), seam = 1 - step(0.012, 0.035, e), hole = 1 - step(0.02, 0.04, Math.hypot(Math.min(x, 1 - x) - 0.2, Math.min(y, 1 - y) - 0.2));
    const stain = step(0.5, 0.85, value(u, v, 30, 2, 74)) * step(0.3, 0.8, n);
    return [n * 0.004 + f * 0.002 - seam * 0.006 - hole * 0.004, (id - 0.5) * 0.16 + (n - 0.5) * 0.36 + (f - 0.5) * 0.14 - seam * 0.32 - hole * 0.26 - stain * 0.22, (n - 0.5) * 0.2];
  },
  brick: (u, v) => { const [e, id] = courses(u, v, 5, 12, 0.5, 81), n = fbm(u, v, 24, 3, 82), w = fbm(u, v, 4, 3, 83), joint = 1 - step(0.07, 0.17, e); return [step(0.05, 0.2, e) * 0.011 + n * 0.004, joint * 0.42 + (1 - joint) * ((id - 0.5) * 0.62 + (n - 0.5) * 0.3) + (w - 0.5) * 0.3, joint * 0.15]; },
  // clay tiles: round-backed, each row lying over the one below
  tile: (u, v) => { const ny = 8, y = v * ny, j = Math.floor(y), x = u * 12 + (j % 2) * 0.5, i = Math.floor(x), fx = x - i, fy = y - j, id = hash(mod(i, 12), mod(j, ny), 91), back = Math.sin(fx * Math.PI), n = fbm(u, v, 12, 3, 92); return [back * 0.014 + (1 - fy) * 0.016 + n * 0.003, (id - 0.5) * 0.46 + (n - 0.5) * 0.3 + (back - 0.6) * 0.3 - step(0.82, 0.97, fy) * 0.5, (n - 0.5) * 0.2]; },
  // sheet metal with standing seams
  ribbed: (u, v) => { const x = u * 9, i = Math.floor(x), f = x - i, rib = 1 - step(0.05, 0.13, Math.min(f, 1 - f)), n = fbm(u, v, 5, 4, 101), lap = 1 - step(0.006, 0.02, Math.abs(v * 2 - Math.floor(v * 2) - 0.5)), run = step(0.55, 0.85, value(u, v, 40, 2, 103)); return [rib * 0.014 + n * 0.002 - lap * 0.004, (hash(i, 0, 102) - 0.5) * 0.12 + (n - 0.5) * 0.3 + rib * 0.12 - lap * 0.25 - run * 0.16, (n - 0.5) * 0.25 + run * 0.2]; },
  ashlar: (u, v) => { const [e, id] = courses(u, v, 3, 6, 0.5, 111), n = fbm(u, v, 10, 4, 112), w = fbm(u, v, 3, 3, 113), joint = 1 - step(0.02, 0.07, e); return [step(0.01, 0.12, e) * 0.012 + n * 0.006 + id * 0.003, (id - 0.5) * 0.3 + (n - 0.5) * 0.3 + (w - 0.5) * 0.26 - joint * 0.5, (n - 0.5) * 0.12]; },
  // meadow: tufts and blades leaning every way, bare patches
grass: (u, v) => {
    const t = fbm(u, v, 14, 4, 124), p = fbm(u, v, 5, 4, 125), wx = (fbm(u, v, 9, 3, 121) - 0.5) * 0.09, wy = (fbm(u, v, 9, 3, 126) - 0.5) * 0.09, a = u + wx, b = v + wy;
    const k = Math.max(value(a, b, 96, 18, 122), value(a + b, b - a, 60, 11, 123), value(a - b, b + a, 60, 11, 127), value(a, b, 26, 84, 128) * 0.9);
    return [k * 0.012 + t * 0.026, (k - 0.75) * 0.7 + (t - 0.5) * 0.95 + (p - 0.5) * 0.55, (p - 0.5) * 0.1];
  },
  // ploughed earth: furrows broken by clods
  soil: (u, v) => { const w = fbm(u, v, 8, 3, 131), f = Math.sin((v + (w - 0.5) * 0.03) * Math.PI * 2 * 16) * 0.5 + 0.5, n = fbm(u, v, 22, 4, 132), [a] = cells(u, v, 26, 133); return [f * 0.016 + n * 0.012 - a * 0.008, (f - 0.5) * 0.4 + (n - 0.5) * 0.7 + (w - 0.5) * 0.3, 0]; },
  // bare rock: broken faces between cracks, ledges
rock: (u, v) => {
    const wx = (fbm(u, v, 3, 4, 141) - 0.5) * 0.3, wy = (fbm(u, v, 3, 4, 145) - 0.5) * 0.3, n = fbm(u, v, 7, 6, 149);
    const ridge = 1 - Math.abs(fbm(u + wx, v + wy, 4, 5, 142) - 0.5) * 3.2, bed = (v + wy) * 9, b = bed - Math.floor(bed), ledge = step(0, 0.75, b) * (1 - step(0.86, 1, b)), split = 1 - step(0.01, 0.05, Math.abs(fbm(u + wx, v, 6, 3, 153) - 0.5));
    return [n * 0.07 + ridge * 0.035 + ledge * 0.014 - split * 0.012, (n - 0.5) * 1.1 + (ridge - 0.6) * 0.32 + (ledge - 0.5) * 0.2 - split * 0.34 + (hash(mod(Math.floor(bed), 9), 0, 157) - 0.5) * 0.16, (n - 0.5) * 0.15];
  },
  // sand: wind ripples that fork and fade
  sand: (u, v) => { const w = fbm(u, v, 3, 4, 151), r = Math.sin((v * 22 + u * 2 + (w - 0.5) * 7) * Math.PI * 2) * 0.5 + 0.5, k = 0.35 + 0.65 * step(0.35, 0.65, fbm(u, v, 4, 2, 155)), g = fbm(u, v, 64, 2, 157); return [r * r * 0.009 * k + w * 0.02 + g * 0.0012, (r - 0.5) * 0.24 * k + (w - 0.5) * 0.4 + (g - 0.5) * 0.18, 0]; },
  // snow: soft drifts, a crust that glitters
  snow: (u, v) => { const w = fbm(u, v, 3, 5, 161, 2), g = fbm(u, v, 70, 2, 165); return [w * 0.05 + g * 0.0016, (w - 0.5) * 0.28 + (g - 0.5) * 0.08, (g - 0.5) * 0.7 - 0.12]; },
  // streets and yards: slabs, patches of asphalt
  pave: (u, v) => { const [e, id] = courses(u, v, 8, 8, 0.5, 171), n = fbm(u, v, 6, 4, 172), g = fbm(u, v, 60, 2, 173), old = step(0.5, 0.56, n), joint = (1 - step(0.03, 0.09, e)) * (1 - old); return [g * 0.003 - joint * 0.007 + (1 - old) * 0.002, (1 - old) * ((id - 0.5) * 0.36 + 0.1) - old * 0.12 + (g - 0.5) * 0.3 + (n - 0.5) * 0.3 - joint * 0.42, old * 0.08]; },
  // foliage and the floor of a wood
  leaf: (u, v) => { const [a, b, id] = cells(u, v, 20, 181), [c, , i2] = cells(u, v, 38, 184), n = fbm(u, v, 6, 3, 187); return [(1 - a) * 0.02 + (1 - c) * 0.009 + n * 0.02, (id - 0.5) * 0.5 + (i2 - 0.5) * 0.35 + (n - 0.5) * 0.5 - (1 - step(0.02, 0.2, b - a)) * 0.4 + 0.08, 0]; },
};

/** The surfaces with these numbers one after the other, `S` points square each. */
export function bakeSkins(S: number, list: readonly number[] = SKINS.map((_, i) => i)) {
  const out = new Uint8Array(S * S * 4 * list.length), h = new Float32Array(S * S), tone = new Float32Array(S * S);
  const clamp = (x: number) => Math.max(0, Math.min(255, Math.round(x)));
  list.forEach((no, l) => {
    const f = DRAW[SKINS[no]], o = l * S * S * 4;
    let mean = 0;
    for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k++) { const [a, b, c] = f((x + 0.5) / S, (y + 0.5) / S); h[k] = a; tone[k] = b; mean += b; out[o + k * 4 + 3] = clamp(128 + c * 127); }
    mean /= S * S;   // a surface must not change how light its colour is on the whole
    for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k++) {
      const dx = (h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)]) * S * 0.5, dy = (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * S * 0.5, n = 1 / Math.hypot(dx, dy, 1);
      out[o + k * 4] = clamp(128 - dx * n * 127); out[o + k * 4 + 1] = clamp(128 - dy * n * 127); out[o + k * 4 + 2] = clamp(128 + (tone[k] - mean) * 127);
    }
  });
  return out;
}
