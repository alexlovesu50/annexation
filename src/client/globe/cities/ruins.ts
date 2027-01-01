// A town after the war and on its way back: burnt-out houses and rubble, tents for those who lost their home, scaffolds
// and cranes, and in the end a garden where it was hit worst. Every lot knows how hard it was hit; as the town heals the
// lots come back one after the other, from the edge of the destruction to its middle.
import type { CityKit } from './kit';

const SOOT = 0x2b2826, ASH = 0x57504a, DUST = 0x8d8271, STONE = 0xb9ae9c, CHAR = 0x211d1a, CONCRETE = 0xb4b2ab, WOOD = 0xc39a63, NET = 0x3f8f78, YELLOW = 0xe8b22c, EMBER = 0xff7424, CANVAS = 0xf2efe6, LAWN = 0x6f9f55;
/** What stands on a lot. */
export type Fate = 'whole' | 'ruin' | 'heap' | 'camp' | 'site' | 'garden';
/** Share of the town that is being built on at a time. */
const WORKS = 0.3;
/** What became of a lot hit `u` hard (0: worst … 1: spared) when `ruin` of the town lies down, and how far its new house has got. */
export function fateOf(u: number, ruin: number, mood: string, dice: number, worst: boolean): [Fate, number] {
  const d = ruin - u;
  if (worst && mood === 'build' && ruin <= 0.25) return ['garden', 1];
  if (d <= 0) return ['whole', 1];
  if (mood !== 'build') return [d > 0.35 && dice < 0.5 ? 'heap' : 'ruin', 0];
  if (d <= WORKS) return ['site', Math.max(0.12, 1 - d / WORKS)];
  return [dice < 0.16 ? 'camp' : dice < 0.5 ? 'heap' : 'ruin', 0];
}

const dim = (hex: number, q: number) => (Math.round(((hex >> 16) & 255) * q) << 16) | (Math.round(((hex >> 8) & 255) * q) << 8) | Math.round((hex & 255) * q);
/** A low irregular pile. */
function pile(k: CityKit, hex: number, r: number, h: number, x: number, z: number) { const a = k.rnd() * 3; k.heap(() => k.lathe(hex, [[r, 0], [r * 0.62, h * 0.62], [0, h]], 4, x, 0, z, 0, { rot: a, flat: true, sx: 0.8 + k.rnd() * 0.5 })); }

/** Walls without a roof, broken off at every height, black inside. */
function shell(k: CityKit, w: number, d: number, H: number, wall: number, even: boolean) {
  const out = even ? wall : dim(wall, 0.62), inside = even ? dim(wall, 0.7) : SOOT, T = 0.0032;
  for (let s = 0; s < 4; s++) {
    const a = s % 2 ? d : w, b = s % 2 ? w : d, n = s ? 2 : 3;
    k.at(0, 0, () => {
      for (let i = 0; i < n; i++) {
        const x0 = -a / 2 + (i * a) / n, x1 = x0 + a / n, h = even ? H : H * (i % 2 ? 0.28 + k.rnd() * 0.5 : 0.5 + k.rnd() * 0.5), g = even ? H : Math.min(H, h * (0.72 + k.rnd() * 0.5)), z = b / 2, y = z - T;
        k.face(out, [[x0, 0, z], [x1, 0, z], [x1, g, z], [x0, h, z]]).face(inside, [[x1, 0, y], [x0, 0, y], [x0, h, y], [x1, g, y]]).face(even ? wall : ASH, [[x0, h, z], [x1, g, z], [x1, g, y], [x0, h, y]]);
        // openings where the windows were
        k.fine(() => { for (let q = 0; q < Math.floor((Math.min(h, g) - 0.006) / 0.02); q++) { const m = (x0 + x1) / 2, v = a / n / 4, t = 0.007 + q * 0.02; k.face(CHAR, [[m - v, t, z + 0.0003], [m + v, t, z + 0.0003], [m + v, t + 0.011, z + 0.0003], [m - v, t + 0.011, z + 0.0003]]); if (!even) k.face(SOOT, [[m - v, t + 0.011, z + 0.0002], [m + v, t + 0.011, z + 0.0002], [m + v * 0.4, t + 0.018, z + 0.0002], [m - v * 0.6, t + 0.018, z + 0.0002]]); } });
      }
    }, (s * Math.PI) / 2);
  }
}
const stones = (k: CityKit, r: number, n: number) => k.fine(() => { for (let i = 0; i < n; i++) { const a = k.rnd() * 6.28, e = r * (0.5 + k.rnd() * 0.6), s = 0.0018 + k.rnd() * 0.003; k.box([STONE, DUST, ASH, 0x9a5742][i % 4], s * 1.5, s * 0.8, s, Math.sin(a) * e, 0, Math.cos(a) * e, 0, { ry: a * 3 }); } });

/** A house as the fire left it. `hot`: it still burns. */
export function ruin(k: CityKit, h: number, wall: number, hot: boolean) {
  const r = k.rnd, H = Math.max(0.02, Math.min(0.17, h * (0.42 + r() * 0.3))), w = 0.05 + r() * 0.008, d = 0.04 + r() * 0.008;
  k.plate(hot ? SOOT : ASH, 0.068, 0.064, 0, 0, 0.0009); shell(k, w, d, H, wall, false);
  pile(k, DUST, 0.02, 0.009 + H * 0.07, -0.006, 0.002); pile(k, ASH, 0.013, 0.007, 0.014, 0.024);
  if (H > 0.06) { const y = H * 0.45, a = w * 0.46, b = d * 0.44; k.face(ASH, [[-a, y, b * 0.2], [a * 0.3, y * 0.72, b * 0.5], [a * 0.2, y * 0.8, -b], [-a, y, -b]]).face(SOOT, [[-a, y, -b], [a * 0.2, y * 0.8, -b], [a * 0.3, y * 0.72, b * 0.5], [-a, y, b * 0.2]]); }
  k.fine(() => { for (let i = 0; i < 4; i++) { const x = (r() - 0.5) * w * 0.8, z = (r() - 0.5) * d * 0.7; k.bar(CHAR, [x, 0.002, z], [x + (r() - 0.5) * 0.026, 0.01 + H * (0.3 + r() * 0.5), z + (r() - 0.5) * 0.02], 0.0015); } });
  stones(k, 0.036, 7);
  if (hot) for (let i = 0; i < 2; i++) k.box(EMBER, 0.006 + r() * 0.006, 0.002, 0.005, (r() - 0.5) * w * 0.6, H * 0.08 + 0.007, (r() - 0.5) * d * 0.6, 'lamp');
}
/** Nothing but a heap with a corner of wall standing. */
export function heap(k: CityKit, wall: number, hot: boolean) {
  const r = k.rnd; k.plate(hot ? SOOT : ASH, 0.068, 0.064, 0, 0, 0.0009); pile(k, DUST, 0.025, 0.013, -0.004, -0.004); pile(k, dim(wall, 0.7), 0.018, 0.009, 0.013, 0.014); pile(k, ASH, 0.014, 0.008, -0.018, 0.02);
  const c = dim(wall, 0.6), H = 0.016 + r() * 0.022; k.box(c, 0.018, H, 0.003, -0.014, 0, -0.022, 0, { t: 0.7, td: 1 }).box(c, 0.003, H * 0.8, 0.014, -0.0235, 0, -0.0145, 0, { td: 0.6, t: 1 });
  k.fine(() => { for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * 0.036, z = (r() - 0.5) * 0.034; k.bar(i % 2 ? CHAR : 0x8a6b46, [x, 0.003, z], [x + (r() - 0.5) * 0.024, 0.012 + r() * 0.008, z + (r() - 0.5) * 0.02], 0.0013); } });
  stones(k, 0.036, 10);
  if (hot) k.box(EMBER, 0.009, 0.002, 0.007, 0.002, 0.0115, 0.002, 'lamp');
}
/** Tents on cleared ground, and the people who live there for now. */
export function camp(k: CityKit) {
  k.plate(0x9b8d72, 0.07, 0.066, 0, 0, 0.0009);
  for (let i = 0; i < 6; i++) { const x = (i % 3) * 0.0215 - 0.0215, z = i < 3 ? -0.017 : 0.011; k.gable(CANVAS, 0.0165, 0.0095, 0.0145, x, 0.0012, z, Math.PI / 2, 0xdcd6c6); }
  k.fine(() => { for (let i = 0; i < 6; i++) { const x = (i % 3) * 0.0215 - 0.0215, z = (i < 3 ? -0.017 : 0.011) + 0.00832; k.face(0x4a443b, [[x - 0.0022, 0.0013, z], [x + 0.0022, 0.0013, z], [x, 0.0075, z]]); } k.box(0xffc27a, 0.0016, 0.0016, 0.0016, 0, 0.008, -0.003, 'lamp').box(0x6b5136, 0.0009, 0.008, 0.0009, 0, 0, -0.003); k.bar(0xdcd6c6, [-0.021, 0.0085, 0.024], [0.019, 0.0085, 0.025], 0.0004); for (let i = 0; i < 5; i++) k.box([0xb5493a, 0x3f7fa8, 0xe6dcc6, 0xd9a441, 0x6a8f5a][i], 0.0034, 0.0038, 0.0003, -0.016 + i * 0.0075, 0.0046, 0.0245); });
  k.prop('crate', 0.029, 0.0, 0, 1, 0.001).crowd(0, -0.002, 0.019, 5, [[-0.021, -0.006, 3.1], [0.0, -0.006, 3.1], [0.0215, 0.022, 3.1]]);
}
/** The new house going up. `p`: how far it has got (0 … 1). Returns where a crane may stand, if it is a tall one. */
export function site(k: CityKit, h: number, wall: number, p: number): boolean {
  const r = k.rnd, w = 0.05, d = 0.042;
  k.plate(0xa08c6a, 0.07, 0.066, 0, 0, 0.0009);
  if (h < 0.085) {   // a small house: walls first, then the rafters
    const H = Math.min(0.05, h * 0.72); shell(k, w * 0.9, d * 0.9, Math.max(0.006, H * Math.min(1, p * 1.9)), wall, true);
    if (p > 0.5) for (let i = 0; i < 5; i++) { const x = (i / 4 - 0.5) * w * 0.86; for (const s of [-1, 1]) k.face(WOOD, [[x - 0.001, H + 0.001, s * d * 0.47], [x + 0.001, H + 0.001, s * d * 0.47], [x + 0.001, H + 0.018, 0], [x - 0.001, H + 0.018, 0]]).face(WOOD, [[x + 0.001, H + 0.001, s * d * 0.47], [x - 0.001, H + 0.001, s * d * 0.47], [x - 0.001, H + 0.018, 0], [x + 0.001, H + 0.018, 0]]); }
  } else {   // floor by floor, the walls and windows following from below
    const F = 0.024, all = Math.max(2, Math.round(Math.min(0.42, h) / F)), up = Math.max(1, Math.round(all * p)), clad = Math.max(0, up - 3);
    if (clad) k.box(wall, w, clad * F, d, 0, 0.001, 0, 1, { roof: CONCRETE });
    for (let i = clad; i < up; i++) { k.box(CONCRETE, w, 0.0026, d, 0, (i + 1) * F - 0.0026, 0); for (const [x, z] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) k.box(0xa3a19a, 0.0034, F - 0.0026, 0.0034, x * (w / 2 - 0.004), i * F, z * (d / 2 - 0.004)); }
    k.fine(() => { for (let i = 0; i < 8; i++) k.box(0x8a5a3a, 0.0005, 0.007, 0.0005, ((i % 4) / 3 - 0.5) * w * 0.84, up * F, (i < 4 ? 1 : -1) * d * 0.4); });
  }
  const top = Math.max(0.018, Math.min(0.42, h) * p + 0.01), q = w / 2 + 0.005, e = d / 2 + 0.005;
  // scaffolding along two sides, a net over part of it
  k.face(NET, [[-q * 0.2, 0.004, e + 0.001], [q, 0.004, e + 0.001], [q, top * 0.92, e + 0.001], [-q * 0.2, top * 0.92, e + 0.001]]);
  k.fine(() => {
    for (let i = 0; i < 5; i++) { const x = -q + (i * q) / 2; k.box(YELLOW, 0.0008, top, 0.0008, x, 0, e); k.box(YELLOW, 0.0008, top, 0.0008, q, 0, -e + (i * e) / 2); }
    for (let y = 0.012; y < top; y += 0.014) { k.box(WOOD, q * 2, 0.0006, 0.0036, 0, y, e - 0.0016); k.box(WOOD, 0.0036, 0.0006, e * 2, q - 0.0016, y, 0); }
    for (let i = 0; i < 3; i++) k.box([0xa9553c, STONE, WOOD][i], 0.006, 0.004, 0.0045, -0.027 + i * 0.008, 0.001, 0.0305);
  });
  pile(k, 0xc9ad78, 0.007, 0.005, 0.026, 0.0295);
  k.crowd(-0.004, 0.031, 0.008, 2, [[-0.027, 0.0345, 3.1], [0.012, 0.0345, 3.1]]);
  return h >= 0.085 && r() < 0.9;
}
/** Mast of a tower crane, `h` high; its arm turns and is a thing of its own (`jib`). */
export function mast(k: CityKit, h: number) { k.box(0x8f8d86, 0.011, 0.004, 0.011).box(YELLOW, 0.0036, h, 0.0036, 0, 0.004, 0); k.fine(() => { for (let y = 0.012; y < h; y += 0.01) k.box(0x8a6512, 0.0039, 0.0012, 0.0039, 0, y, 0); }); }
export function jib(k: CityKit) {
  k.box(YELLOW, 0.005, 0.006, 0.005, 0, 0, 0).box(YELLOW, 0.0026, 0.0026, 0.1, 0, 0.005, 0.034).box(0x77756f, 0.007, 0.007, 0.01, 0, 0.0005, -0.0145).box(YELLOW, 0.0014, 0.012, 0.0014, 0, 0.006, 0);
  k.bar(0x3c3a36, [0, 0.0178, 0], [0, 0.0072, 0.06], 0.0007).bar(0x3c3a36, [0, 0.0178, 0], [0, 0.0072, -0.014], 0.0007);
  k.box(0x3c3a36, 0.0005, 0.032, 0.0005, 0, -0.027, 0.058).box(CONCRETE, 0.009, 0.0026, 0.006, 0, -0.0296, 0.058);
}
/** Where the town was hit worst: grass, flowers and a stone with the names. */
export function garden(k: CityKit) {
  k.plate(LAWN, 0.066, 0.062, 0, 0, 0.0009).disc(0xd9cfbb, 0.0165, 0, 0, 0.0013, 16).plate(0xd9cfbb, 0.006, 0.02, 0, 0.022, 0.0012);
  k.box(0xe9e4d8, 0.012, 0.003, 0.008, 0, 0.0012, 0).box(0xf6f2e8, 0.0075, 0.03, 0.0034, 0, 0.0042, 0, 0, { t: 0.82, td: 1 });
  k.fine(() => { k.box(0xe6bb4a, 0.0042, 0.0006, 0.0004, 0, 0.024, 0.0018).box(0xe6bb4a, 0.0042, 0.0006, 0.0004, 0, 0.0215, 0.0019); for (let i = 0; i < 18; i++) { const a = (i * Math.PI) / 9; if (Math.abs(a) < 0.3 || a > 5.95) continue; k.ball([0xd9574a, 0xf0d58a, 0xe6a0b4, 0xf6f2e8][i % 4], 0.0016, Math.sin(a) * 0.0185, 0.0028, Math.cos(a) * 0.0185, 5); } k.box(0xffd9a0, 0.0016, 0.002, 0.0016, 0.0045, 0.0042, 0.0026, 'lamp'); });
  for (const [x, z] of [[-0.024, -0.02], [0.024, -0.02], [-0.024, 0.018], [0.025, 0.018]] as const) k.prop('tree', x, z, x * 90, 0.95, 0.001);
  k.prop('bench', -0.0215, 0, Math.PI / 2, 1, 0.001).crowd(0, 0.01, 0.01, 3, [[0, 0.0115, 3.14], [0.005, 0.0105, 3.5]]);
}
/** Where the bombs fell, on the ground between the houses. */
export const craters = (k: CityKit, at: [number, number][], r: number, hot: boolean) => at.forEach(([x, z]) => k.disc(hot ? SOOT : 0x55493c, r, x, z, 0.0112, 14).disc(hot ? CHAR : 0x443a30, r * 0.55, x + r * 0.1, z, 0.0114, 12));
