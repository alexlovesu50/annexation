// What stands in every larger town besides its houses and sights: the market, a hospital, the stock exchange and a
// technology campus; and what covers its flat roofs. About as large as two or three houses each, front towards +Z.
import { CityKit, rng, type Block, type V3 } from './kit';

const PALE = 0xf1eee6, STONE = 0xd8d0be, WHITE = 0xffffff, STEEL = 0xaab4bf, IRON = 0x7d8894, GLASS = 0x8cc0de, SOLAR = 0x2f5fa8, LAMP = 0xffd9a0, GREEN = 0x5f8f45, DARK = 0x464d57;
export type Civic = { from: number; room: number; draw: (k: CityKit) => void };

/** Wards in two wings, a glazed way in, and a landing pad for helicopters on the roof. */
function hospital(k: CityKit) {
  k.base(0.108, 0.082).box(PALE, 0.1, 0.066, 0.03, 0, 0.012, -0.022, 1, { roof: 0xb9bcb8 }).box(PALE, 0.028, 0.05, 0.05, -0.036, 0.012, 0.012, 1, { roof: 0xb9bcb8 }).box(PALE, 0.028, 0.05, 0.05, 0.036, 0.012, 0.012, 1, { roof: 0xb9bcb8 });
  k.box(GLASS, 0.04, 0.028, 0.02, 0, 0.012, 0.0, 'glass', { roof: 0xc9cdcc }).box(0x2f8fb0, 0.101, 0.005, 0.031, 0, 0.073, -0.022);
  k.cyl(0x8d9290, 0.017, 0.017, 0.004, 0.022, 0.0785, -0.022, 14).disc(0x3f7f5a, 0.0145, 0.022, -0.022, 0.0832, 14);
  k.fine(() => {
    for (const s of [-1, 1]) k.plate(WHITE, 0.0022, 0.012, 0.022 + s * 0.0038, -0.022, 0.0838); k.plate(WHITE, 0.0076, 0.0022, 0.022, -0.022, 0.0838);
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; k.box(LAMP, 0.0016, 0.0016, 0.0016, 0.022 + Math.sin(a) * 0.0158, 0.0826, -0.022 + Math.cos(a) * 0.0158, 'lamp'); }
    // the cross over the door, and the canopy where ambulances stop
    k.box(0x3fb6d9, 0.003, 0.011, 0.002, 0, 0.044, 0.0105, 'lamp').box(0x3fb6d9, 0.011, 0.003, 0.002, 0, 0.048, 0.0105, 'lamp').box(PALE, 0.036, 0.002, 0.018, 0, 0.026, 0.02).box(LAMP, 0.03, 0.0012, 0.002, 0, 0.0246, 0.026, 'lamp');
    for (const s of [-1, 1]) k.box(STEEL, 0.0014, 0.014, 0.0014, s * 0.016, 0.012, 0.027);
    for (const [x, z] of [[-0.03, -0.028], [-0.018, -0.016], [-0.036, 0.0], [0.036, 0.02]]) k.box(STEEL, 0.009, 0.006, 0.007, x, x < -0.03 || z > 0 ? 0.062 : 0.078, z).disc(DARK, 0.0026, x, z, x < -0.03 || z > 0 ? 0.0684 : 0.0844, 8);
  });
  k.prop('car', 0, 0.04, Math.PI / 2, 1).prop('tree', -0.054, 0.04, 0, 0.8).prop('tree', 0.054, 0.04, 0, 0.8).crowd(0, 0.04, 0.03, 2);
}
/** Stone columns before a tower of glass, the prices running in lights over the door. */
function exchange(k: CityKit) {
  k.base(0.092, 0.08).box(GLASS, 0.05, 0.15, 0.03, 0, 0.012, -0.022, 'glass', { roof: 0x9aa0a4 }).box(STONE, 0.082, 0.04, 0.036, 0, 0.012, 0.006, 4, { roof: 0xb7ae9b });
  for (let i = 0; i < 3; i++) k.box(STONE, 0.07 - i * 0.004, 0.003, 0.02 - i * 0.004, 0, 0.012 + i * 0.003, 0.031 - i * 0.002);
  for (let i = 0; i < 6; i++) k.cyl(PALE, 0.0036, 0.003, 0.028, -0.03 + i * 0.012, 0.02, 0.0275, 8);
  k.box(PALE, 0.074, 0.006, 0.012, 0, 0.048, 0.0265).gable(PALE, 0.013, 0.014, 0.078, 0, 0.054, 0.0265, Math.PI / 2);
  k.box(0xff9a2e, 0.066, 0.004, 0.0012, 0, 0.0492, 0.033, 'lamp').fine(() => {
    k.box(0x3fd07a, 0.012, 0.0036, 0.0016, -0.016, 0.0494, 0.033, 'lamp').box(0xe8483a, 0.008, 0.0036, 0.0016, 0.02, 0.0494, 0.033, 'lamp');
    k.box(STEEL, 0.016, 0.006, 0.01, 0.01, 0.162, -0.022).cyl(STEEL, 0.0012, 0.0006, 0.034, -0.014, 0.162, -0.022, 5).box(0xff4a3a, 0.002, 0.002, 0.002, -0.014, 0.196, -0.022, 'beacon');
    k.ball(0xe6bb4a, 0.0038, 0.032, 0.021, 0.041, 8).ball(0xe6bb4a, 0.0022, 0.0355, 0.0235, 0.0435, 6).box(STONE, 0.012, 0.005, 0.008, 0.033, 0.012, 0.041);
    for (const x of [-0.022, 0.022]) k.box(LAMP, 0.002, 0.004, 0.002, x, 0.032, 0.0255, 'lamp');
  });
  k.flag(0, 0.06, 0.02, 0.45).crowd(0, 0.047, 0.026, 3);
}
/** Glass halls round a green court, panels on their roofs. */
function campus(k: CityKit) {
  k.base(0.112, 0.09, 0, 0, 0, 0xb9b9ae).plate(GREEN, 0.05, 0.034, 0, 0.014, 0.0146);
  k.box(GLASS, 0.1, 0.04, 0.026, 0, 0.014, -0.026, 'glass', { roof: 0xd9dcda }).box(GLASS, 0.024, 0.028, 0.044, -0.038, 0.014, 0.012, 'glass', { roof: 0x7fa85c }).box(GLASS, 0.024, 0.052, 0.036, 0.038, 0.014, 0.012, 'glass', { roof: 0xd9dcda });
  k.box(PALE, 0.104, 0.003, 0.03, 0, 0.0535, -0.026).box(PALE, 0.028, 0.003, 0.04, 0.038, 0.0655, 0.012);
  for (let i = 0; i < 4; i++) { const x = -0.036 + i * 0.024; k.face(SOLAR, [[x - 0.0095, 0.0575, -0.016], [x + 0.0095, 0.0575, -0.016], [x + 0.0095, 0.064, -0.034], [x - 0.0095, 0.064, -0.034]], [[129, 1], [133, 1], [133, 5], [129, 5]]); }
  k.fine(() => {
    for (const z of [-0.002, 0.012, 0.026]) k.box(GREEN, 0.008, 0.003, 0.006, -0.038, 0.042, z);
    k.cyl(STEEL, 0.006, 0.006, 0.003, 0.038, 0.0685, 0.012, 12).lathe(PALE, [[0.001, 0], [0.007, 0.004]], 12, 0.038, 0.0715, 0.012, 0, { open: true });
    for (let i = 0; i < 4; i++) k.box(LAMP, 0.0016, 0.006, 0.0016, -0.021 + i * 0.014, 0.0146, 0.034, 'lamp');
    k.plate(0xe6e1d3, 0.05, 0.004, 0, 0.014, 0.0149).plate(0xe6e1d3, 0.004, 0.034, 0, 0.014, 0.0149);
  });
  k.prop('tree', -0.014, 0.006, 0, 0.75, 0.0146).prop('tree', 0.015, 0.023, 0, 0.75, 0.0146).crowd(0, 0.034, 0.024, 3);
}
export const CIVIC: Civic[] = [{ from: 3, room: 0.066, draw: hospital }, { from: 5, room: 0.068, draw: campus }, { from: 6, room: 0.058, draw: exchange }];

/** A paved square with a fountain and a ring of stalls. */
export function market(k: CityKit, r: number) {
  const n = r > 0.05 ? 7 : 5, front: [number, number, number][] = [], q = r / 0.062;
  k.lathe(0xb9ac93, [[r, 0], [r, 0.0045]], 22).disc(0xd6c7a6, r * 0.9, 0, 0, 0.0049, 22).disc(0xc4b28e, r * 0.36, 0, 0, 0.0052, 16);
  k.lathe(STONE, [[0.0125 * q, 0], [0.0125 * q, 0.004], [0.0105 * q, 0.004]], 14, 0, 0.005, 0, 0, { open: true }).disc(0x4f9cc4, 0.0108 * q, 0, 0, 0.0078, 14).cyl(STONE, 0.002, 0.0015, 0.009, 0, 0.005, 0, 6).lathe(STONE, [[0.001, 0], [0.005 * q, 0.002]], 10, 0, 0.0135, 0);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n, d = r * 0.74, x = Math.sin(a) * d, z = Math.cos(a) * d;
    k.prop('stall', x, z, a + Math.PI, 1, 0.005);   // open towards the middle
    for (const s of [-0.45, 0.45]) front.push([Math.sin(a) * (d - 0.0145) + Math.cos(a) * s * 0.011, Math.cos(a) * (d - 0.0145) - Math.sin(a) * s * 0.011, a]);
  }
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; k.prop('bench', Math.sin(a) * r * 0.34, Math.cos(a) * r * 0.34, a, 1, 0.005).prop('lamp', Math.sin(a + 0.5) * r * 0.95, Math.cos(a + 0.5) * r * 0.95, a, 0.9, 0.0045); }
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 1.1; k.prop('crate', Math.sin(a) * r * 0.87, Math.cos(a) * r * 0.87, i, 1, 0.005); }
  k.crowd(0, 0, r * 0.62, r > 0.05 ? 16 : 9, front);
}

/** A colour lighter (or darker) than another, for the stone round its windows. */
const trim = (hex: number, k: number) => { let o = 0; for (const s of [16, 8, 0]) { const v = (hex >> s) & 255; o |= Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)) << s; } return o; };
const FLOOR = 0.024, BAY = 0.022;
/** The walls of a town in relief, seen only from near by: pillars and ledges of offices, sills and cornices of old
 *  houses, balconies with their rails, the ribs of glass fronts. They follow the painted windows floor by floor and bay
 *  by bay, and are worked out when somebody first comes near. `lean`, for phones: cornices, ledges and balconies only. */
export function relief(blocks: Block[], lean = false) {
  const k = new CityKit(rng(9));
  for (const { m, w, h, d, win, hex } of blocks) {
    if (w * m.k < 0.012 || d * m.k < 0.01 || h * m.k < 0.018) continue;
    const e = 1 / m.k, floors = Math.max(1, Math.min(62, Math.round((h * m.k) / FLOOR))), fh = h / floors, pale = trim(hex, 0.3), dark = trim(hex, -0.18);
    k.within(m, () => k.fine(() => {
      const ledge = (y: number, t: number, out: number, c: number) => k.box(c, w + 2 * out * e, t * e, d + 2 * out * e, 0, y, 0);
      for (let side = 0; side < 4; side++) {
        const W = side % 2 ? d : w, D = (side % 2 ? w : d) / 2, bays = Math.max(1, Math.min(8, Math.round((W * m.k) / BAY))), bw = W / bays;
        k.at(0, 0, () => {
          /** A rib that stands out from the wall: its front and its two flanks. */
          const rib = (c: number, x: number, t: number, out: number, y0 = 0, y1 = h) => { const a = x - (t * e) / 2, b = x + (t * e) / 2, z = D + out * e, p = (X: number, Y: number, Z: number): V3 => [X, Y, Z]; k.face(c, [p(a, y0, z), p(b, y0, z), p(b, y1, z), p(a, y1, z)]).face(c, [p(a, y0, D), p(a, y0, z), p(a, y1, z), p(a, y1, D)]).face(c, [p(b, y0, z), p(b, y0, D), p(b, y1, D), p(b, y1, z)]); };
          /** A sill or a hood: front and top. */
          const sill = (c: number, x: number, y: number, wide: number, t: number, out: number) => { const a = x - wide / 2, b = x + wide / 2, z = D + out * e, q = y + t * e; k.face(c, [[a, y, z], [b, y, z], [b, q, z], [a, q, z]]).face(c, [[a, q, z], [b, q, z], [b, q, D], [a, q, D]]); };
          if (win === 1 && !lean) for (let i = 0; i <= bays; i++) rib(pale, (i - bays / 2) * bw * (i % bays ? 1 : 0.985), 0.0024, 0.0015);
          else if (win === 2 && !lean) for (let i = 0; i <= bays; i++) rib(STEEL, (i - bays / 2) * bw, 0.0009, 0.0012);
          else if (win === 4 && !lean) for (let f = 0; f < floors; f++) for (let i = 0; i < bays; i++) { const x = (i + 0.5 - bays / 2) * bw; if (f) sill(pale, x, (f + 0.14) * fh, bw * 0.56, 0.0009, 0.0015); sill(pale, x, (f + 0.83) * fh, bw * 0.54, 0.0012, 0.001); }
          else if (win === 3 && side % 2 === 0) for (let f = 1; f < floors; f++) for (let i = 0; i < bays; i++) {   // a balcony: its floor, and a rail on three sides
            const x = (i + 0.5 - bays / 2) * bw, a = x - bw * 0.43, b = x + bw * 0.43, y = (f + 0.06) * fh, z = D + 0.0046 * e, t = y + 0.0009 * e, r = y + 0.0058 * e;
            k.face(WHITE, [[a, y, z], [b, y, z], [b, t, z], [a, t, z]]).face(pale, [[a, t, z], [b, t, z], [b, t, D], [a, t, D]]).face(dark, [[a, y, D], [b, y, D], [b, y, z], [a, y, z]]);
            const c = (i + f) % 3 ? 0xb9c6cf : IRON; k.face(c, [[a, t, z], [b, t, z], [b, r, z], [a, r, z]]); if (!lean) k.face(c, [[a, t, D], [a, t, z], [a, r, z], [a, r, D]]).face(c, [[b, t, z], [b, t, D], [b, r, D], [b, r, z]]);
          }
        }, (side * Math.PI) / 2);
      }
      if (win === 1) for (let f = 1; f < floors; f++) ledge(f * fh - 0.0012 * e, 0.0026, 0.0008, dark);
      if (win === 2) for (let f = 2; f < floors; f += 2) ledge(f * fh - 0.0005 * e, 0.0011, 0.0007, 0xc3c9d2);
      if (win === 4) { ledge(0, 0.0042, 0.0011, dark); if (floors > 1) ledge(fh - 0.0006 * e, 0.0014, 0.0012, pale); }
      // the cornice, in two steps
      if (win !== 3) { ledge(h - 0.0032 * e, 0.0016, 0.0012, pale); ledge(h - 0.0016 * e, 0.0018, 0.0024, pale); } else ledge(h - 0.001 * e, 0.0018, 0.0014, WHITE);
    }));
  }
  return k.close;
}

/** What stands on flat roofs and shows in ground floors, for the blocks a town has put up so far. */
export function dress(k: CityKit) {
  const tops = k.blocks.filter((b) => b.w * b.m.k > 0.017 && b.d * b.m.k > 0.013 && b.h * b.m.k > 0.02), r = k.rnd;
  const where = tops.map((b) => ({ b, x: b.m.x, z: b.m.z, y: b.m.y + b.h * b.m.k, half: (Math.min(b.w, b.d) * b.m.k) / 2 }));
  for (const t of where) {
    const { w, d, h } = t.b;
    k.within(t.b.m, () => k.fine(() => {
      // lights and awnings of the shops along the street
      if (t.b.m.y < 0.02 && w > 0.018) {
        const c = [0xb5493a, 0x2f6f8f, 0xd9a441, 0x4d7a52, 0xe6dcc6][Math.floor(r() * 5)];
        if (r() < 0.55) { k.box(GLASS, w * 0.84, 0.0105, 0.0014, 0, 0.0004, d / 2, 'glass'); k.face(c, [[-w * 0.44, 0.0112, d / 2 + 0.0062], [w * 0.44, 0.0112, d / 2 + 0.0062], [w * 0.44, 0.0148, d / 2], [-w * 0.44, 0.0148, d / 2]]); }
        else k.box(DARK, 0.0055, 0.0105, 0.0012, 0, 0.0004, d / 2).box(LAMP, 0.0022, 0.0014, 0.0016, 0, 0.0122, d / 2 + 0.0004, 'lamp');
      }
      if (where.some((o) => o !== t && o.y > t.y + 0.001 && Math.hypot(o.x - t.x, o.z - t.z) < t.half * 0.9)) return;   // another storey stands on it
      const pick = r(), y = h + 0.0004;
      // a parapet all round
      for (const s of [-1, 1]) k.box(0xc9c4b8, w, 0.0026, 0.0016, 0, h, s * (d / 2 - 0.0008)).box(0xc9c4b8, 0.0016, 0.0026, d - 0.0032, s * (w / 2 - 0.0008), h, 0);
      if (pick < 0.34) for (let i = 0; i < 3; i++) { const x = (r() - 0.5) * w * 0.6, z = (i - 1) * d * 0.27, e = 0.005 + r() * 0.003; k.box(STEEL, e * 1.4, e * 0.8, e, x, y, z).box(DARK, e * 0.9, 0.0006, e * 0.66, x, y + e * 0.8, z); }
      else if (pick < 0.56) { const n = Math.max(1, Math.floor(d / 0.0135)); for (let i = 0; i < n; i++) { const z = -d / 2 + ((i + 0.5) * d) / n, a = w * 0.36; k.face(SOLAR, [[-a, y + 0.001, z + 0.0045], [a, y + 0.001, z + 0.0045], [a, y + 0.0045, z - 0.0035], [-a, y + 0.0045, z - 0.0035]], [[129, 1], [129 + Math.round(a / 0.004), 1], [129 + Math.round(a / 0.004), 3], [129, 3]]); } }
      else if (pick < 0.76) { k.plate(GREEN, w * 0.72, d * 0.66, 0, 0, y + 0.0004); for (let i = 0; i < 3; i++) k.ball([0x4d7038, 0x6a8f42, 0x3f6230][i], 0.0034 + r() * 0.0015, (i - 1) * w * 0.24, y + 0.0028, (r() - 0.5) * d * 0.4, 6); k.box(0x9a7a56, w * 0.2, 0.0016, 0.003, 0, y, d * 0.18); }
      else { k.cyl(0x9a7a58, 0.0046, 0.0046, 0.007, w * 0.18, y + 0.003, -d * 0.16, 9).cyl(DARK, 0.005, 0.0004, 0.0032, w * 0.18, y + 0.01, -d * 0.16, 9); for (const s of [-1, 1]) k.box(IRON, 0.0008, 0.003, 0.0008, w * 0.18 + s * 0.003, y, -d * 0.16); k.box(IRON, 0.0009, 0.016, 0.0009, -w * 0.24, y, d * 0.1).box(IRON, 0.008, 0.0007, 0.0007, -w * 0.24, y + 0.011, d * 0.1).box(IRON, 0.0055, 0.0007, 0.0007, -w * 0.24, y + 0.0138, d * 0.1); }
      if (h * t.b.m.k > 0.2) k.box(0xff4a3a, 0.0022, 0.0022, 0.0022, w * 0.3, h + 0.003, d * 0.3, 'beacon');
    }));
  }
}
