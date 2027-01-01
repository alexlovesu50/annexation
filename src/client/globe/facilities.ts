// What a nation builds, as little painted models: wells, mines, farms, bases, plants, and at sea the rigs and fishing
// boats. Each stands on a round plot edged in the owner's colour, about 1 unit across on y = 0, its front to +Z (south,
// where the camera is). Moving parts are returned so the scene can animate them.
import * as THREE from 'three';
import type { CityKit, V3 } from './cities/kit';
import { C, piece, plot } from './look';

/** Where smoke or steam rises, seen from near by: how large its puffs grow, how many a second, how thick. */
export interface Vent { obj: THREE.Object3D; steam: boolean; size: number; rate: number; thick: number; due: number; /** a town on fire: seen from high up too */ far?: boolean }
export interface Animated {
  rock: { obj: THREE.Object3D; amp: number; speed: number; ph: number }[];   // rotate.z = sin(t·speed+ph)·amp
  spin: { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number; /** it turns with the wind, now faster, now slower */ wind?: boolean }[];
  smoke: Vent[];
  /** arms of cranes: they swing to and fro and rest in between */ swing: { obj: THREE.Object3D; from: number; ph: number }[];
}
export const emptyAnim = (): Animated => ({ rock: [], spin: [], smoke: [], swing: [] });

const put = (g: THREE.Object3D, o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); g.add(o); return o; };
const vent = (g: THREE.Object3D, a: Animated, x: number, y: number, z: number, steam: boolean, size: number, rate: number, thick = 0.4) => { a.smoke.push({ obj: put(g, new THREE.Object3D(), x, y, z), steam, size, rate, thick, due: Math.random() / rate }); };
const airy = (k: CityKit) => { k.dusk = 1e-6; return k; };
const around = (n: number, f: (a: number, i: number) => void, from = 0) => { for (let i = 0; i < n; i++) f(from + (i * 2 * Math.PI) / n, i); };

// ---------- parts they share ----------
const tank = (k: CityKit, r: number, h: number, x: number, z: number, hex: number = C.white) => { k.lathe(hex, [[r, 0], [r, h], [r * 0.6, h + r * 0.22], [0, h + r * 0.3]], 14, x, 0.008, z).mine(() => k.lathe(0xffffff, [[r * 1.02, 0], [r * 1.02, h * 0.16]], 14, x, h * 0.72, z, 0, { open: true })); };
const pipe = (k: CityKit, pts: V3[], t = 0.014, hex: number = C.steel) => { for (let i = 1; i < pts.length; i++) k.bar(hex, pts[i - 1], pts[i], t); };
const chimney = (k: CityKit, x: number, z: number, h: number, r = 0.034) => {
  k.lathe(C.pale, [[r, 0], [r * 0.72, h]], 12, x, 0.008, z, 0, { open: true });
  for (const [a, b] of [[0.98, 0.86], [0.76, 0.64]]) k.lathe(C.red, [[r * (1 - 0.28 * b) + 0.0015, h * b], [r * (1 - 0.28 * a) + 0.0015, h * a]], 12, x, 0.008, z, 0, { open: true });
  k.disc(C.black, r * 0.7, x, z, h * 0.985 + 0.008, 10);
};
/** Hyperbolic cooling tower with its rim and dark throat. */
const coolingTower = (k: CityKit, x: number, z: number, s = 1) => {
  k.lathe(0xe9e6dd, [[0.15, 0.022], [0.122, 0.11], [0.1, 0.21], [0.092, 0.29], [0.096, 0.36], [0.104, 0.4]].map(([r, y]): [number, number] => [r * s, y * s]), 24, x, 0.008, z, 0, { open: true });
  k.lathe(C.stone, [[0.107 * s, 0], [0.107 * s, 0.012 * s], [0.092 * s, 0.012 * s]], 24, x, 0.008 + 0.392 * s, z, 0, { open: true }).disc(C.dark, 0.096 * s, x, z, 0.008 + 0.388 * s, 24);
  around(16, (a) => k.bar(C.stone, [x + Math.sin(a) * 0.158 * s, 0.008, z + Math.cos(a) * 0.158 * s], [x + Math.sin(a) * 0.15 * s, 0.034 * s, z + Math.cos(a) * 0.15 * s], 0.008 * s));
};
const lattice = (k: CityKit, hex: number, x: number, z: number, w0: number, w1: number, h: number, n: number, t = 0.012, y0 = 0.008) => {
  const Q = [[1, 1], [1, -1], [-1, -1], [-1, 1]], w = (q: number) => w0 + (w1 - w0) * q, P = (i: number, q: number): V3 => [x + Q[i % 4][0] * w(q), y0 + h * q, z + Q[i % 4][1] * w(q)];
  for (let s = 0; s < n; s++) for (let i = 0; i < 4; i++) { const a = s / n, b = (s + 1) / n; k.bar(hex, P(i, a), P(i, b), t).bar(hex, P(i, b), P(i + 1, b), t * 0.7).bar(hex, P(i, s % 2 ? a : b), P(i + 1, s % 2 ? b : a), t * 0.6); }
};
const pylon = (k: CityKit, x: number, z: number, h = 0.2) => { lattice(k, C.iron, x, z, 0.022, 0.005, h, 4, 0.006); for (const y of [0.68, 0.86]) k.bar(C.iron, [x - 0.04, h * y, z], [x + 0.04, h * y, z], 0.007); };
const truck = (k: CityKit, x: number, z: number, ry: number, load: number = C.ore) => k.at(x, z, () => {
  for (const u of [-0.024, 0.022]) for (const s of [-0.017, 0.017]) k.box(C.black, 0.016, 0.014, 0.008, u, 0, s);
  k.box(C.yellow, 0.068, 0.012, 0.032, 0, 0.012).box(C.yellow, 0.02, 0.022, 0.03, 0.026, 0.02).box(C.glass, 0.004, 0.01, 0.024, 0.037, 0.03).box(C.yellow, 0.042, 0.014, 0.036, -0.012, 0.024, 0, 0, { t: 1.1 }).box(load, 0.034, 0.012, 0.028, -0.012, 0.036, 0, 0, { t: 0.4 });
}, ry, 1, 0.009);
const fence = (k: CityKit, r: number, gap = 0.5, n = 22) => around(n, (a, i) => {
  if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < gap) return;
  const b = a + (2 * Math.PI) / n, P = (g: number, y: number): V3 => [Math.sin(g) * r, y, Math.cos(g) * r];
  k.box(C.iron, 0.007, 0.036, 0.007, P(a, 0)[0], 0.008, P(a, 0)[2]);
  if (i < n - 1 && Math.abs(Math.atan2(Math.sin(b), Math.cos(b))) >= gap) for (const y of [0.022, 0.038]) k.bar(C.steel, P(a, y), P(b, y), 0.003);
});
/** Rounded hall (a hangar), its length along z. */
const hangar = (k: CityKit, x: number, z: number, r: number, d: number, ry = 0) => k.at(x, z, () => {
  const half = (R: number): [number, number][] => Array.from({ length: 9 }, (_, i) => { const a = (i * Math.PI) / 8; return [Math.cos(a) * R, Math.sin(a) * R * 0.86]; });
  k.mine(() => k.slab(0xffffff, half(r), d)).slab(C.pale, half(r * 0.9), 0.004, 0, 0, d / 2).slab(C.dark, half(r * 0.78), 0.006, 0, 0, d / 2 + 0.001);
  for (const q of [-0.3, 0, 0.3]) k.slab(C.pale, half(r * 1.03), 0.006, 0, 0, d * q);
}, ry, 1, 0.009);
/** A little jet on the apron, nose to +Z. */
const jet = (k: CityKit, x: number, z: number, ry: number) => k.at(x, z, () => {
  k.box(C.white, 0.012, 0.01, 0.075, 0, 0.012, 0, 0, { t: 0.7 }).box(C.white, 0.008, 0.007, 0.024, 0, 0.013, 0.046, 0, { t: 0.4 }).box(C.glass, 0.007, 0.006, 0.014, 0, 0.021, 0.02);
  k.face(0xdde2e6, [[-0.038, 0.017, -0.022], [0.038, 0.017, -0.022], [0.007, 0.017, 0.014], [-0.007, 0.017, 0.014]]).face(0xdde2e6, [[-0.018, 0.017, -0.042], [0.018, 0.017, -0.042], [0.005, 0.017, -0.026], [-0.005, 0.017, -0.026]]);
  k.mine(() => k.box(0xffffff, 0.003, 0.018, 0.018, 0, 0.02, -0.032, 0, { td: 0.6 }));
  for (const s of [[0, 0.03], [-0.01, -0.012], [0.01, -0.012]]) k.box(C.black, 0.004, 0.012, 0.005, s[0], 0, s[1]);
}, ry, 1, 0.009);

/** Small things are drawn to the scale of the towns, whatever the scale of the site. */
const S = 1.45;
/** What makes a yard of a site: lamps, parked cars, trees and crates, and the people who work there. */
interface Yard { lamps?: [number, number][]; cars?: [number, number, number][]; trees?: [number, number][]; crates?: [number, number][]; men?: [number, number, number, number, [number, number, number][]?][] }
const yard = (k: CityKit, y: Yard) => {
  for (const [x, z] of y.lamps ?? []) k.prop('lamp', x, z, Math.atan2(-x, -z), S * 1.15);
  for (const [x, z, a] of y.cars ?? []) k.prop('car', x, z, a, S);
  for (const [x, z] of y.trees ?? []) k.prop('tree', x, z, x * 9, S);
  for (const [x, z] of y.crates ?? []) k.prop('crate', x, z, z * 7, S);
  for (const [x, z, r, n, at] of y.men ?? []) k.crowd(x, z, r, n, at);
};
/** Bays marked on the ground for `n` cars, side by side along x. */
const bays = (k: CityKit, x: number, z: number, n: number) => k.at(x, z, () => { k.plate(C.tar, n * 0.026 + 0.012, 0.05, 0, 0, 0.0106); k.fine(() => { for (let i = 0; i <= n; i++) k.plate(C.white, 0.002, 0.036, (i - n / 2) * 0.026, 0.002, 0.0112); }); for (let i = 0; i < n; i++) if (i % 3 !== 1) k.prop('car', (i - (n - 1) / 2) * 0.026, 0.002, i % 2 ? 0 : Math.PI, S * 0.86); });
/** Black and yellow round the edge of a slab. */
const caution = (k: CityKit, w: number, d: number, x: number, z: number, y = 0.008, t = 0.007) => k.fine(() => { for (const s of [-1, 1]) k.box(C.yellow, w, 0.0012, t, x, y, z + s * (d / 2 - t / 2), 'hazard').box(C.yellow, t, 0.0012, d - t * 2, x + s * (w / 2 - t / 2), y, z, 'hazard'); });
/** Fans, ducts and a walkway on a flat roof. */
const works = (k: CityKit, w: number, d: number, x: number, z: number, y: number, n = 3) => k.fine(() => {
  for (let i = 0; i < n; i++) { const X = x + ((i + 0.5) / n - 0.5) * w * 0.86; k.box(C.steel, 0.03, 0.014, 0.024, X, y, z - d * 0.18).disc(C.black, 0.0085, X, z - d * 0.18, y + 0.0146, 10).cyl(C.iron, 0.006, 0.006, 0.018, X, y, z + d * 0.2, 7).cyl(C.steel, 0.009, 0.002, 0.005, X, y + 0.018, z + d * 0.2, 7); }
  k.box(C.iron, w * 0.86, 0.006, 0.007, x, y + 0.003, z).box(C.yellow, w * 0.94, 0.0014, 0.0014, x, y + 0.02, z + d * 0.46); for (let i = 0; i < 5; i++) k.box(C.yellow, 0.0014, 0.02, 0.0014, x + (i / 4 - 0.5) * w * 0.94, y, z + d * 0.46);
});
/** A ladder with its cage up a wall that looks to +Z. */
const ladder = (k: CityKit, x: number, z: number, h: number, y = 0.008) => k.fine(() => { for (const s of [-1, 1]) k.box(C.yellow, 0.0016, h, 0.0016, x + s * 0.006, y, z); for (let q = 0.012; q < h; q += 0.012) k.box(C.yellow, 0.012, 0.0014, 0.0014, x, y + q, z); });
const beacon = (k: CityKit, x: number, y: number, z: number, s = 0.009) => k.box(0xff4a3a, s, s, s, x, y, z, 'beacon');
const lamp = (k: CityKit, x: number, y: number, z: number, w = 0.02, h = 0.005) => k.fine(() => k.box(0xffd9a0, w, h, 0.004, x, y, z, 'lamp'));

// ---------- resources ----------
// One site per resource and territory: it grows with every well, shaft or field (`n` 1–3) on the same round plot.
const SITE = [0.46, 0.54, 0.62];
const level = (n: number) => Math.max(1, Math.min(3, n));

/** Oil field: one to three nodding pumps before their tanks; the walking beams rock while the cranks turn. */
export function pumpjack(accent: string, a: Animated, n = 1, ph = Math.random() * 6) {
  const l = level(n), wells = [[[0, 0, 1]], [[-0.03, -0.1, 0.92], [0.03, 0.16, 0.92]], [[-0.12, -0.13, 0.78], [0, 0.08, 0.78], [0.1, 0.28, 0.78]]][l - 1];
  const g = piece('oil' + l, accent, (k) => {
    plot(k, SITE[l - 1], 0xc9ab78);
    { const e = SITE[l - 1]; yard(k, { lamps: [[-e * 0.8, e * 0.2], [e * 0.72, -e * 0.42], [-e * 0.3, e * 0.82]], cars: [[-e * 0.62, e * 0.6, 0.6]], crates: [[-e * 0.52, e * 0.42], [-e * 0.46, e * 0.48], [e * 0.5, -e * 0.62]], trees: [[-e * 0.62, -e * 0.62], [e * 0.2, -e * 0.88]], men: [[0, e * 0.62, e * 0.24, 3, [[-0.12, e * 0.5, Math.PI], [0.16, e * 0.52, Math.PI]]]] }); }
    for (const [x, z, s] of wells) k.at(x, z, () => {
      caution(k, 0.74, 0.2, 0, 0.1, 0.0342, 0.011); lamp(k, -0.24, 0.1, 0.167, 0.012, 0.008); k.box(C.concrete, 0.74, 0.026, 0.2, 0, 0.008, 0.1).disc(0x6d5c46, 0.07, 0.31, 0.1, 0.0345, 12);
      for (const s of [-1, 1]) k.bar(C.steel, [-0.07, 0.03, 0.1 + s * 0.075], [0.02, 0.44, 0.1 + s * 0.02], 0.026).bar(C.steel, [0.11, 0.03, 0.1 + s * 0.075], [0.02, 0.44, 0.1 + s * 0.02], 0.026);
      for (const y of [0.15, 0.28]) k.box(C.steel, 0.14 - y * 0.22, 0.014, 0.12 - y * 0.2, 0.02, y, 0.1);
      k.box(C.iron, 0.13, 0.12, 0.13, -0.24, 0.034, 0.1).box(C.dark, 0.09, 0.07, 0.08, -0.34, 0.034, 0.1).box(C.yellow, 0.1, 0.012, 0.1, -0.24, 0.154, 0.1);
      k.cyl(C.dark, 0.034, 0.028, 0.06, 0.36, 0.034, 0.1, 10).cyl(C.red, 0.018, 0.018, 0.03, 0.36, 0.094, 0.1, 8).box(C.red, 0.06, 0.012, 0.012, 0.36, 0.06, 0.1);
    }, 0, s);
    // the tanks behind, one more with every well, on one pipe
    k.at(0, [0, -0.1, -0.16][l - 1], () => {
      tank(k, 0.085, 0.13, -0.2, -0.22); tank(k, 0.085, 0.13, 0, -0.27); if (l > 1) tank(k, 0.085, 0.13, 0.19, -0.23); else tank(k, 0.06, 0.09, 0.17, -0.25, C.pale); for (const x of [-0.2, 0]) ladder(k, x, x ? -0.133 : -0.183, 0.13);
      if (l > 2) tank(k, 0.07, 0.1, -0.37, -0.15, C.pale);
      pipe(k, [[0.36, 0.03, -0.1], [0.36, 0.03, -0.14], [-0.2, 0.03, -0.14], [-0.2, 0.05, -0.16]]); pipe(k, [[0, 0.03, -0.14], [0, 0.05, -0.2]]);
    });
    pipe(k, [[wells[0][0] + 0.36 * wells[0][2], 0.05, wells[l - 1][1] + 0.06], [0.36, 0.03, [-0.1, -0.2, -0.26][l - 1]]]);
    k.at(l > 1 ? 0.09 : 0, l > 1 ? 0.01 : 0, () => k.box(C.pale, 0.11, 0.07, 0.08, 0.3, 0.008, -0.2, 4).gable(C.roof, 0.13, 0.035, 0.1, 0.3, 0.078, -0.2));
  });
  wells.forEach(([x, z, s], i) => {
    const beam = piece('oil:beam', accent, (k) => { airy(k); k.mine(() => k.box(0xffffff, 0.66, 0.05, 0.05, -0.02, -0.025)); k.slab(C.yellow, [[0.29, -0.13], [0.345, -0.13], [0.365, -0.04], [0.36, 0.05], [0.31, 0.09], [0.29, 0.06]], 0.06).box(C.dark, 0.05, 0.07, 0.07, -0.32, -0.035).bar(C.steel, [0.355, -0.12, 0], [0.34, -0.32, 0], 0.01); });
    const crank = piece('oil:crank', accent, (k) => { airy(k); for (const s of [-1, 1]) k.box(C.dark, 0.2, 0.03, 0.014, 0.02, -0.015, s * 0.075).slab(C.rust, [[-0.13, -0.05], [-0.04, -0.055], [-0.04, 0.055], [-0.13, 0.05]], 0.022, 0, 0, s * 0.09); });
    beam.scale.setScalar(s); crank.scale.setScalar(s);
    a.rock.push({ obj: put(g, beam, x + 0.02 * s, 0.47 * s, z + 0.1 * s), amp: 0.2, speed: 2.2, ph: ph + i * 2.1 });
    a.spin.push({ obj: put(g, crank, x - 0.24 * s, 0.13 * s, z + 0.1 * s), axis: 'z', speed: -2.2 });
  });
  return g;
}

/** Iron mine: one to three headframes with their turning wheels, the ore works, conveyors and the heap. */
export function mine(accent: string, a: Animated, n = 1) {
  const l = level(n), shafts = [[[-0.16, 0.02, 1]], [[-0.2, -0.04, 0.95], [-0.12, 0.27, 0.95]], [[-0.3, -0.06, 0.95], [-0.2, 0.2, 0.95], [0.03, 0.4, 0.95]]][l - 1];
  const g = piece('iron' + l, accent, (k) => {
    plot(k, SITE[l - 1], 0xa98f72); k.tour = 0.84;
    { const e = SITE[l - 1]; yard(k, { lamps: [[-e * 0.86, -e * 0.2], [e * 0.3, e * 0.8], [e * 0.72, -e * 0.5]], cars: [[-e * 0.72, -e * 0.62, 1.1]], crates: [[-e * 0.18, e * 0.76], [-e * 0.12, e * 0.82]], trees: [[-e * 0.5, -e * 0.78], [e * 0.4, -e * 0.82], [e * 0.85, -e * 0.2]], men: [[-e * 0.1, e * 0.42, e * 0.2, 3]] }); }
    k.base(0.17, 0.14, 0.06, [-0.2, -0.27, -0.33][l - 1]).base(0.16, 0.13, -0.3, [-0.22, -0.29, -0.35][l - 1]);
    for (const [x, z, s] of shafts) k.at(x, z, () => {
      k.lathe(0x6f5a47, [[0.12, 0], [0.09, 0.012]], 12, 0, 0.008, 0).disc(C.black, 0.05, 0, 0, 0.0205, 10);
      lattice(k, C.red, 0, 0, 0.085, 0.04, 0.46, 5, 0.018); beacon(k, 0.05, 0.483, 0.04); k.box(C.dark, 0.13, 0.018, 0.11, 0, 0.465, 0).box(C.steel, 0.012, 0.09, 0.07, 0, 0.48, 0);
      for (const s of [-1, 1]) k.bar(C.red, [0, 0.45, s * 0.04], [-0.2, 0.01, s * 0.05], 0.018);
    }, 0, s);
    k.at(0, [0, -0.07, -0.13][l - 1], () => {
      k.box(C.pale, 0.16, 0.12, 0.13, -0.3, 0.008, -0.22, 4).mine(() => k.gable(0xffffff, 0.18, 0.055, 0.15, -0.3, 0.128, -0.22));
      // the works: a tall washery with its hopper, another hall beside it when the mine is large
      for (let i = 0; i < Math.min(l, 2); i++) k.at(i * 0.2, i * 0.02, () => {
        k.box(C.steel, 0.17, 0.2, 0.14, 0.06, 0.008, -0.2).box(C.steel, 0.1, 0.09, 0.12, 0.095, 0.208, -0.2).mine(() => { k.box(0xffffff, 0.18, 0.018, 0.15, 0.06, 0.2, -0.2).box(0xffffff, 0.11, 0.014, 0.13, 0.095, 0.298, -0.2); });
        for (const x of [0.01, 0.06, 0.11]) k.box(C.glass, 0.03, 0.036, 0.004, x, 0.13, -0.129, 'glass'); caution(k, 0.17, 0.14, 0.06, -0.2, 0.0145, 0.008); ladder(k, 0.135, -0.129, 0.19); lamp(k, 0.02, 0.06, -0.128); k.fine(() => k.box(C.dark, 0.05, 0.045, 0.004, 0.03, 0.01, -0.1285));
      });
    });
    // belts: from every shaft up to the works, and out to the heap
    const wz = [-0.16, -0.23, -0.29][l - 1], hx = [0.27, 0.32, 0.36][l - 1], hz = [0.09, 0.08, 0.06][l - 1], big = [1, 1.2, 1.4][l - 1];
    for (const [x, z] of shafts) k.bar(C.iron, [x + 0.04, 0.07, z - 0.04], [0.05, 0.25, wz], 0.03);
    k.bar(C.iron, [0.13, 0.16, wz + 0.02], [hx, 0.235 * big, hz - 0.02], 0.032).bar(C.dark, [0.13, 0.178, wz + 0.02], [hx, 0.235 * big + 0.018, hz - 0.02], 0.018);
    k.bar(C.iron, [hx - 0.035, 0.21 * big, hz - 0.07], [hx - 0.035, 0.01, hz - 0.12], 0.012);
    k.heap(() => {
      k.lathe(C.ore, [[0.15 * big, 0], [0.1 * big, 0.075 * big], [0.035 * big, 0.145 * big], [0, 0.155 * big]], 9, hx, 0.008, hz, 0, { flat: true });
      k.lathe(0x8b7468, [[0.08, 0], [0.045, 0.045], [0, 0.065]], 7, [0.13, 0.17, 0.26][l - 1], 0.008, [0.2, 0.28, 0.3][l - 1], 0, { flat: true });
    });
    if (l === 1) {
      k.bar(C.iron, [-0.36, 0.012, 0.24], [0.1, 0.012, 0.36], 0.006).bar(C.iron, [-0.37, 0.012, 0.265], [0.09, 0.012, 0.385], 0.006);
      for (const q of [0.25, 0.45, 0.65]) k.at(-0.365 + q * 0.46, 0.252 + q * 0.12, () => k.box(C.dark, 0.06, 0.03, 0.036, 0, 0.008).box(C.ore, 0.05, 0.014, 0.028, 0, 0.038, 0, 0, { t: 0.5 }), -0.255, 1, 0.009);
    }
    truck(k, [-0.02, 0.06, 0.06][l - 1], [0.17, 0.12, 0.14][l - 1], 2.6); if (l > 1) truck(k, [0, 0.07, 0.2][l - 1], [0, 0.42, 0.42][l - 1], 0.5);
  });
  for (const [x, z, s] of shafts) {
    const wheel = piece('iron:wheel', accent, (k) => { airy(k); around(14, (q) => { const n = q + (2 * Math.PI) / 14, R = 0.075; k.bar(C.iron, [Math.cos(q) * R, Math.sin(q) * R, 0], [Math.cos(n) * R, Math.sin(n) * R, 0], 0.016); }); around(6, (q) => k.bar(C.steel, [0, 0, 0], [Math.cos(q) * 0.072, Math.sin(q) * 0.072, 0], 0.007)); });
    wheel.scale.setScalar(s); a.spin.push({ obj: put(g, wheel, x, 0.56 * s, z), axis: 'z', speed: 1.6 });
  }
  return g;
}

/** Farm: crops in strips, a red barn and hay; every level adds a belt of fields round it, a silo and a wind pump. */
export function farm(accent: string, a: Animated, n = 1) {
  const l = level(n), pumps = [[-0.21, -0.29], [-0.4, -0.24], [0.09, -0.5]].slice(0, l), silos = [[0.33, -0.1], [0.43, -0.16], [0.4, -0.29]].slice(0, l);
  const g = piece('grain' + l, accent, (k) => {
    plot(k, SITE[l - 1], C.meadow);
    k.box(C.white, 0.075, 0.05, 0.06, 0.02, 0.009, -0.29, 4).gable(C.brick, 0.085, 0.03, 0.07, 0.02, 0.059, -0.29).base(0.075, 0.06, 0.02, -0.29); lamp(k, 0.02, 0.045, -0.2585, 0.008);
    { const e = SITE[l - 1]; yard(k, { lamps: [[0.09, -0.24], [0.28, -0.02]], cars: [[0.08, -0.1, 1.9]], crates: [[0.24, -0.08], [0.25, -0.06]], men: [[0.05, -0.12, 0.05, 2], [-0.2, 0.15, 0.09, 2], [0.1, 0.3, 0.07, 1]] }); for (let i = 0; i < 9; i++) { const a = 2.1 + i * 0.27; k.prop('fence', Math.sin(a) * e * 0.93, Math.cos(a) * e * 0.93, a, S, 0.009, e * 0.26 / S); } }
    // the newer fields: rows that follow the round of the plot, cut by lanes
    for (let row = 0; row < (l - 1) * 2; row++) {
      const r = 0.462 + row * 0.038, m = 44, w = (2 * r * Math.PI) / m;
      for (let i = 0; i < m; i++) { const q = ((i + 0.5) / m) * 2 * Math.PI - Math.PI; if (Math.abs(q) > 1.62 || i % 11 === 5) continue; const kind = (Math.floor(i / 11) + (row >> 1)) % 2; k.box(kind ? C.wheat : 0x6fa043, w * 1.04, kind ? 0.034 : 0.024, 0.024, Math.sin(q) * r, 0.01, Math.cos(q) * r, 0, { ry: q, t: 1, td: 0.6 }); }
    }
    // fields: rows of standing crop cut to the round plot
    const field = (x0: number, x1: number, z0: number, z1: number, soil: number, crop: number, h: number, along: boolean) => {
      k.plate(soil, x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2, 0.0105);
      const n = Math.round((along ? z1 - z0 : x1 - x0) / 0.034);
      for (let i = 0; i < n; i++) { if (along) k.box(crop, x1 - x0 - 0.012, h, 0.02, (x0 + x1) / 2, 0.01, z0 + (i + 0.5) * 0.034, 0, { td: 0.6, t: 1 }); else k.box(crop, 0.02, h, z1 - z0 - 0.012, x0 + (i + 0.5) * 0.034, 0.01, (z0 + z1) / 2, 0, { t: 0.6, td: 1 }); }
    };
    field(-0.36, -0.06, 0.05, 0.25, 0xb08d50, C.wheat, 0.034, true); field(-0.02, 0.2, 0.05, 0.36, C.soil, 0x6fa043, 0.024, false);
    field(-0.36, -0.1, -0.2, 0.01, C.soil, 0x8dbb4a, 0.022, false); field(-0.2, -0.06, 0.28, 0.4, 0xb08d50, 0xeccf74, 0.03, true);
    // barn with white boards, silo, hay bales
    k.at(0.17, -0.18, () => { k.box(C.red, 0.2, 0.1, 0.15, 0, 0); k.gable(C.roof, 0.215, 0.075, 0.17, 0, 0.1, 0, 0, C.red); for (const z of [0.0755]) { k.box(C.white, 0.07, 0.075, 0.004, 0, 0, z).box(C.red, 0.058, 0.066, 0.005, 0, 0, z); k.bar(C.white, [-0.028, 0.004, z + 0.004], [0.028, 0.064, z + 0.004], 0.006).bar(C.white, [0.028, 0.004, z + 0.004], [-0.028, 0.064, z + 0.004], 0.006); } for (const x of [-0.07, 0.07]) k.box(C.white, 0.022, 0.022, 0.004, x, 0.05, 0.0755); }, -0.25, 1, 0.009);
    for (const [x, z] of silos) { k.cyl(C.pale, 0.05, 0.05, 0.2, x, 0.008, z, 14).mine(() => k.dome(0xffffff, 0.052, x, 0.208, z, 0.8, 14)); for (const y of [0.06, 0.11, 0.16]) k.lathe(C.steel, [[0.052, 0], [0.052, 0.007]], 14, x, 0.008 + y, z, 0, { open: true }); }
    for (const [x, z] of [[0.29, 0.06], [0.33, 0.12], [0.27, 0.14]]) k.at(x, z, () => k.lathe(0xd9b95c, [[0.024, 0], [0.024, 0.03]], 9), 0, 1, 0.009);
    k.at(0.09, 0.0, () => { k.box(C.red, 0.05, 0.018, 0.022, 0, 0.01).box(C.white, 0.018, 0.022, 0.02, -0.014, 0.026); for (const s of [-1, 1]) k.box(C.black, 0.022, 0.024, 0.007, -0.016, 0, s * 0.014).box(C.black, 0.013, 0.014, 0.007, 0.016, 0, s * 0.013); }, 0.4, 1, 0.009);
    for (const [x, z] of pumps) lattice(k, C.white, x, z, 0.034, 0.008, 0.27, 4, 0.008);
    for (const [x, z] of [[0.02, -0.33], [0.07, -0.36], [-0.33, -0.24], [0.3, 0.26], [0.36, 0.19], [-0.02, -0.4], [-0.3, -0.29]]) k.tree('round', x, z, 1.25);
  });
  for (const [x, z] of pumps) {
    const rotor = piece('grain:rotor', accent, (k) => { airy(k); around(10, (q) => { const c = Math.cos(q), s = Math.sin(q), w = 0.017; k.face(C.white, [[c * 0.02 + s * w * 0.4, s * 0.02 - c * w * 0.4, 0.004], [c * 0.085 + s * w, s * 0.085 - c * w, 0.008], [c * 0.085 - s * w, s * 0.085 + c * w, 0], [c * 0.02 - s * w * 0.4, s * 0.02 + c * w * 0.4, 0]]); }); k.mine(() => k.box(0xffffff, 0.028, 0.028, 0.02, 0, -0.014, 0)); });
    a.spin.push({ obj: put(g, rotor, x, 0.285, z + 0.022), axis: 'z', speed: 1.7 });
  }
  return g;
}

// ---------- defence ----------
/** Airbase: a marked runway, hangars in the owner's colour, jets on the apron and the control tower. */
export function airbase(accent: string) {
  return piece('airbase', accent, (k) => {
    plot(k, 0.5, 0x9fb272);
    k.fine(() => { for (let i = 0; i <= 14; i++) for (const s of [-1, 1]) k.box(i % 14 ? 0xffe0a8 : 0x5fd08a, 0.006, 0.004, 0.006, -0.42 + i * 0.06, 0.0108, 0.2 + s * 0.082, 'lamp'); for (const x of [-0.25, -0.05]) k.box(0xffd9a0, 0.1, 0.05, 0.003, x, 0.012, -0.1175, 'lamp').plate(C.yellow, 0.004, 0.2, x, 0.0, 0.0114); k.box(C.yellow, 0.56, 0.0012, 0.008, -0.02, 0.0112, -0.1, 'hazard'); });
    bays(k, 0.36, 0.06, 4); yard(k, { lamps: [[-0.36, -0.12], [0.08, -0.11], [0.3, -0.05]], crates: [[0.04, -0.12], [0.055, -0.1]], men: [[-0.12, 0.02, 0.1, 4, [[-0.2, 0.0, 0.5], [-0.09, 0.0, 0.5]]]] });
    k.at(0, 0.2, () => {
      k.plate(C.tar, 0.86, 0.15, 0, 0, 0.0108); for (let i = -4; i <= 4; i++) k.plate(C.white, 0.05, 0.009, i * 0.085, 0, 0.0118);
      for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) k.plate(C.white, 0.045, 0.012, s * 0.39, -0.045 + i * 0.03, 0.0118); k.plate(C.white, 0.82, 0.005, 0, s * 0.068, 0.0118); }
    });
    k.plate(0x7b8086, 0.6, 0.17, -0.02, -0.02, 0.0106).plate(0x7b8086, 0.07, 0.14, -0.26, 0.09, 0.0106).plate(0x7b8086, 0.07, 0.14, 0.2, 0.09, 0.0106).plate(0xd8c063, 0.56, 0.005, -0.02, 0.045, 0.0114);
    hangar(k, -0.25, -0.2, 0.09, 0.16); hangar(k, -0.05, -0.2, 0.09, 0.16);
    jet(k, -0.24, -0.02, 0.5); jet(k, -0.13, -0.02, 0.5); jet(k, -0.02, -0.02, 0.5); jet(k, 0.26, 0.2, Math.PI / 2);
    // tower: shaft, glazed cab, roof and mast
    k.at(0.22, -0.14, () => { k.box(C.pale, 0.14, 0.05, 0.09, 0.02, 0, -0.02, 1).cyl(C.white, 0.028, 0.024, 0.2, 0, 0, 0, 8).lathe(C.white, [[0.024, 0.2], [0.046, 0.215]], 8).lathe(C.glass, [[0.044, 0.215], [0.054, 0.255]], 8, 0, 0, 0, 'glass').lathe(C.dark, [[0.058, 0.255], [0.052, 0.268]], 8).mine(() => k.lathe(0xffffff, [[0.03, 0.268], [0.026, 0.28]], 8)); k.bar(C.steel, [0, 0.28, 0], [0, 0.35, 0], 0.006); beacon(k, 0, 0.35, 0); works(k, 0.1, 0.07, 0.03, -0.02, 0.05, 2); }, 0, 1, 0.009); k.base(0.14, 0.09, 0.24, -0.16);
    tank(k, 0.04, 0.05, 0.37, -0.05); tank(k, 0.04, 0.05, 0.36, -0.15);
    for (const [x, z] of [[0.1, -0.34], [0.17, -0.31], [-0.4, -0.07], [-0.36, -0.28], [0.03, 0.4], [0.12, 0.39], [-0.1, 0.4]]) k.tree('round', x, z, 1.1);
  });
}

/** Radar station: the dish turns on its pedestal (`userData.spin`), looking to +Z before it is turned. */
export function radar(accent: string) {
  const g = piece('radar', accent, (k) => {
    plot(k, 0.44, 0xa9ad84);
    yard(k, { lamps: [[-0.08, 0.27], [0.18, 0.3], [-0.3, -0.12]], cars: [[-0.1, 0.33, 1.2]], crates: [[0.14, 0.28]], trees: [[-0.3, -0.24], [0.12, -0.32], [-0.12, -0.34]], men: [[-0.02, 0.2, 0.05, 2]] }); beacon(k, 0.28, 0.308, -0.15); k.base(0.2, 0.1, -0.22, 0.18); works(k, 0.09, 0.08, -0.25, 0.18, 0.136, 2); lamp(k, -0.2, 0.045, 0.232, 0.014);
    k.lathe(C.concrete, [[0.2, 0], [0.18, 0.03]], 20, 0, 0.008, -0.02).lathe(C.white, [[0.075, 0], [0.055, 0.19]], 14, 0, 0.038, -0.02).mine(() => k.lathe(0xffffff, [[0.09, 0], [0.09, 0.022]], 16, 0, 0.215, -0.02));
    k.box(C.pale, 0.2, 0.075, 0.1, -0.22, 0.008, 0.18, 1).box(C.pale, 0.09, 0.045, 0.08, -0.25, 0.083, 0.18, 1).mine(() => { k.box(0xffffff, 0.21, 0.01, 0.11, -0.22, 0.083, 0.18).box(0xffffff, 0.1, 0.008, 0.09, -0.25, 0.128, 0.18); });
    k.cyl(C.stone, 0.05, 0.05, 0.03, 0.24, 0.008, 0.16, 12).ball(C.white, 0.062, 0.24, 0.085, 0.16, 14);
    lattice(k, C.red, 0.28, -0.15, 0.026, 0.007, 0.3, 5, 0.007); k.box(C.olive, 0.075, 0.045, 0.045, 0.04, 0.008, 0.26).box(C.moss, 0.08, 0.006, 0.05, 0.04, 0.053, 0.26);
    fence(k, 0.4, 0.42, 26);
  });
  const dish = piece('radar:dish', accent, (k) => {
    airy(k); k.box(C.steel, 0.13, 0.05, 0.09, 0, 0, 0); for (const s of [-1, 1]) k.box(C.steel, 0.022, 0.15, 0.06, s * 0.075, 0.03, -0.01);
    k.cyl(C.iron, 0.02, 0.02, 0.05, 0, 0.12, 0, 8);
  });
  const bowl = piece('radar:bowl', accent, (k) => {
    airy(k); const p = [[0, 0], [0.09, 0.012], [0.17, 0.042], [0.235, 0.088]] as [number, number][];
    k.lathe(C.pale, p, 24, 0, 0, 0, 0, { open: true }).lathe(C.white, [...p].reverse().map(([r, y]): [number, number] => [r * 0.99, y + 0.006]), 24, 0, 0, 0, 0, { open: true });
    k.mine(() => k.lathe(0xffffff, [[0.234, 0.084], [0.242, 0.09], [0.231, 0.1]], 24, 0, 0, 0, 0, { open: true }));
    around(4, (q) => k.bar(C.steel, [Math.cos(q) * 0.2, 0.07, Math.sin(q) * 0.2], [0, 0.17, 0], 0.007), 0.785); k.cyl(C.red, 0.018, 0.012, 0.03, 0, 0.155, 0, 8);
    around(8, (q) => k.bar(C.iron, [Math.cos(q) * 0.03, -0.012, Math.sin(q) * 0.03], [Math.cos(q) * 0.2, 0.05, Math.sin(q) * 0.2], 0.008)); k.box(C.iron, 0.12, 0.03, 0.12, 0, -0.03);
  });
  bowl.rotation.x = Math.PI / 2 - 0.42; put(dish, bowl, 0, 0.16, 0.02);
  dish.userData.spin = 'y'; put(g, dish, 0, 0.235, -0.02);
  return g;
}

/** Uranium enrichment: long centrifuge halls behind a fence, casks and one to three cooling towers that steam. */
export function enrichment(accent: string, a: Animated, n = 1) {
  const l = level(n), towers = [[-0.23, -0.17], [-0.34, 0.07], [-0.04, -0.41]].slice(0, l);
  const g = piece('enrichment' + l, accent, (k) => {
    plot(k, SITE[l - 1], 0xb3b5a4); k.tour = 0.84;
    { const e = SITE[l - 1]; k.base(0.36, 0.14, 0.13, -0.2).base(0.42, 0.14, 0.13, 0); yard(k, { lamps: [[-0.13, -0.09], [-0.1, 0.12], [0.18, 0.13]], cars: [[0.16, 0.23, 1.57]], trees: [[e * 0.55, -e * 0.62], [e * 0.3, -e * 0.78]], men: [[0.05, 0.12, 0.06, 3, [[-0.08, 0.14, 0], [0.02, 0.14, 0]]]] }); bays(k, 0.33, 0.13, 4); }
    for (const [x, z] of towers) coolingTower(k, x, z, 0.72);
    if (l > 1) k.at(0.13, 0.36, () => { k.box(C.white, 0.3, 0.09, 0.1).box(C.glass, 0.29, 0.024, 0.102, 0, 0.056, 0, 'glass'); k.mine(() => k.box(0xffffff, 0.302, 0.016, 0.105, 0, 0.018)); k.box(C.roof, 0.31, 0.014, 0.11, 0, 0.09); }, 0, 1, 0.008);
    for (const [z, w] of [[-0.2, 0.36], [0.0, 0.42]] as const) k.at(0.13, z, () => { k.box(C.white, w, 0.09, 0.14).box(C.glass, w * 0.96, 0.024, 0.142, 0, 0.056, 0, 'glass'); lamp(k, -w * 0.3, 0.04, 0.074); caution(k, w, 0.16, 0, 0, 0.0012, 0.008); k.fine(() => k.box(C.steel, 0.05, 0.036, 0.004, w * 0.3, 0.002, 0.0715)); for (let i = 0; i < 5; i++) k.gable(C.roof, 0.14, 0.03, w / 5, -w / 2 + (i + 0.5) * (w / 5), 0.09, 0, Math.PI / 2); k.mine(() => k.box(0xffffff, w * 1.005, 0.016, 0.145, 0, 0.018)); }, 0, 1, 0.008);
    // the hazard sign on the gable, and casks in rows
    k.at(-0.125, 0.0, () => { k.slab(C.yellow, [[-0.034, 0], [0.034, 0], [0, 0.058]], 0.006, 0, 0.02, 0); k.box(C.black, 0.008, 0.02, 0.008, 0, 0.032); }, -Math.PI / 2, 1, 0.008);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) k.cyl(i % 2 ? C.steel : C.white, 0.02, 0.02, 0.045, -0.12 + i * 0.055, 0.008, 0.18 + j * 0.055, 9).cyl(C.yellow, 0.021, 0.021, 0.007, -0.12 + i * 0.055, 0.04, 0.18 + j * 0.055, 9);
    k.box(C.pale, 0.09, 0.055, 0.07, 0.25, 0.008, 0.2, 1).mine(() => k.box(0xffffff, 0.1, 0.008, 0.08, 0.25, 0.063, 0.2)); pipe(k, [[-0.14, 0.05, -0.17], [-0.04, 0.05, -0.17]], 0.018);
    for (const [x, z] of [l > 1 ? [-0.3, 0.32] : [-0.35, 0.16], l > 1 ? [0.44, -0.02] : [0.36, -0.02]]) { lattice(k, C.iron, x, z, 0.02, 0.016, 0.11, 2, 0.006); k.box(C.pale, 0.05, 0.03, 0.05, x, 0.118, z).box(C.roof, 0.06, 0.012, 0.06, x, 0.148, z, 0, { t: 0.3 }); }
    fence(k, SITE[l - 1] - 0.04, 0.36, 28);
  });
  for (const [x, z] of towers) vent(g, a, x, 0.34, z, true, 0.12, 1.6, 0.3);
  return g;
}

/** Bunker: a concrete shelter under a grassed mound, its blast doors to the front. */
export function bunker(accent = '#9aa3b2') {
  return piece('bunker', accent, (k) => {
    plot(k, 0.4, 0x98a869);
    yard(k, { lamps: [[-0.2, 0.31], [0.2, 0.31]], crates: [[0.22, 0.24], [0.24, 0.26]], cars: [[0.12, 0.35, 1.7]], men: [[0, 0.33, 0.05, 2]] }); k.fine(() => k.box(C.yellow, 0.14, 0.012, 0.004, 0, 0.096, 0.2505, 'hazard').box(0xffd9a0, 0.03, 0.006, 0.006, 0, 0.112, 0.25, 'lamp'));
    k.lathe(0x7d9a4e, [[0.32, 0], [0.27, 0.07], [0.18, 0.13], [0.08, 0.158], [0, 0.163]], 18, 0, 0.008, -0.05).lathe(C.concrete, [[0.1, 0], [0.085, 0.045], [0, 0.06]], 12, 0, 0.15, -0.07).box(C.black, 0.12, 0.012, 0.02, 0, 0.172, 0.018);
    // the front: retaining walls, a lintel in the owner's colour, steel doors
    k.box(C.concrete, 0.3, 0.13, 0.12, 0, 0.008, 0.19, 0, { td: 0.75 }).box(C.dark, 0.12, 0.085, 0.01, 0, 0.008, 0.252).box(C.iron, 0.05, 0.075, 0.012, -0.028, 0.01, 0.254).box(C.iron, 0.05, 0.075, 0.012, 0.028, 0.01, 0.254);
    k.mine(() => k.box(0xffffff, 0.31, 0.02, 0.1, 0, 0.138, 0.19)); for (const s of [-1, 1]) k.box(C.concrete, 0.035, 0.09, 0.11, s * 0.165, 0.008, 0.24, 0, { ry: s * 0.45 }).box(C.black, 0.05, 0.012, 0.012, s * 0.105, 0.085, 0.247);
    for (let i = 0; i < 7; i++) for (const y of [0, 0.016]) k.box(0xbfa878, 0.036, 0.015, 0.024, -0.12 + i * 0.04 + (y ? 0.016 : 0), 0.009 + y, 0.33, 0, { t: 0.85 });
    for (const [x, z] of [[-0.14, -0.12], [0.15, -0.08]]) k.cyl(C.iron, 0.012, 0.012, 0.05, x, 0.12, z, 8).lathe(C.iron, [[0.022, 0], [0.004, 0.014]], 8, x, 0.17, z);
    k.bar(C.steel, [0.06, 0.18, -0.12], [0.06, 0.32, -0.12], 0.005).flag(-0.05, 0.19, -0.13, 1.2);
    for (const [x, z] of [[-0.33, 0.06], [0.33, 0.04], [-0.29, -0.2], [0.29, -0.22]]) k.tree('pine', x, z, 1.5);
  });
}

// ---------- power plants ----------
/** Thermal power station: boiler house, turbine hall, fuel tanks and two banded stacks that smoke. */
export function thermalPlant(accent: string, a: Animated) {
  const g = piece('thermal', accent, (k) => {
    plot(k, 0.46, 0xb4ae9c); k.tour = 0.82;
    k.base(0.34, 0.18, -0.08, 0.06).base(0.18, 0.17, -0.1, -0.14).base(0.17, 0.1, 0.155, -0.185); caution(k, 0.24, 0.12, -0.1, 0.27, 0.0112, 0.009); bays(k, 0.21, 0.32, 4); beacon(k, 0.1, 0.562, -0.165, 0.008); beacon(k, 0.21, 0.562, -0.135, 0.008);
    ladder(k, 0.1, -0.164, 0.5); ladder(k, 0.21, -0.134, 0.5); ladder(k, 0.24, 0.117, 0.07); works(k, 0.17, 0.15, -0.1, -0.14, 0.285); lamp(k, -0.02, 0.05, 0.1535, 0.03); k.fine(() => { k.box(C.dark, 0.05, 0.05, 0.003, -0.02, 0.008, 0.1515); for (const x of [-0.2, -0.13, -0.03, 0.04]) k.box(C.steel, 0.02, 0.008, 0.02, x, 0.172, 0.06); });
    yard(k, { lamps: [[-0.26, 0.31], [0.05, 0.22], [0.33, 0.1], [-0.26, -0.18]], crates: [[0.06, 0.18], [0.075, 0.2]], trees: [[-0.3, -0.28], [-0.2, -0.34], [0.32, -0.26], [0.36, -0.1]], men: [[0.06, 0.2, 0.05, 3]] });
    k.box(C.pale, 0.34, 0.12, 0.18, -0.08, 0.008, 0.06, 1).mine(() => k.gable(0xffffff, 0.35, 0.05, 0.19, -0.08, 0.128, 0.06)); k.box(C.steel, 0.18, 0.26, 0.17, -0.1, 0.008, -0.14).box(C.iron, 0.19, 0.016, 0.18, -0.1, 0.268, -0.14);
    for (const x of [-0.16, -0.1, -0.04]) k.box(C.glass, 0.022, 0.2, 0.004, x, 0.04, -0.0545, 'glass'); for (const y of [0.1, 0.19]) k.box(C.iron, 0.184, 0.01, 0.174, -0.1, y, -0.14);
    chimney(k, 0.1, -0.2, 0.55); chimney(k, 0.21, -0.17, 0.55); pipe(k, [[-0.01, 0.2, -0.17], [0.1, 0.16, -0.2]], 0.04, C.iron); pipe(k, [[0.1, 0.13, -0.2], [0.21, 0.13, -0.17]], 0.034, C.iron);
    tank(k, 0.065, 0.075, 0.24, 0.05); tank(k, 0.065, 0.075, 0.27, 0.2); pipe(k, [[0.24, 0.03, 0.05], [0.1, 0.03, 0.05]], 0.014);
    // switchyard
    k.plate(0x8f8f86, 0.24, 0.12, -0.1, 0.27, 0.0106); for (const x of [-0.17, -0.1, -0.03]) k.box(C.iron, 0.04, 0.035, 0.035, x, 0.009, 0.27).box(C.white, 0.008, 0.024, 0.008, x, 0.044, 0.27); pylon(k, -0.29, 0.21, 0.2); pylon(k, -0.36, -0.02, 0.2);
    truck(k, 0.1, 0.33, 0.3, C.black);
  });
  vent(g, a, 0.1, 0.56, -0.2, false, 0.13, 2.6); vent(g, a, 0.21, 0.56, -0.17, false, 0.13, 2.6);
  return g;
}

/** Nuclear power station: two cooling towers venting steam, the domed reactor and its turbine hall. */
export function nuclearPlant(accent: string, a: Animated) {
  const g = piece('nuclear', accent, (k) => {
    plot(k, 0.48, 0xaeb79a); k.tour = 0.82;
    k.base(0.28, 0.12, 0.05, 0.14).base(0.1, 0.08, 0.2, 0.2); works(k, 0.26, 0.11, 0.05, 0.14, 0.094); beacon(k, 0.25, 0.236, 0.04, 0.008); beacon(k, -0.24, 0.402, -0.026, 0.007); beacon(k, 0.04, 0.402, -0.156, 0.007); lamp(k, 0.0, 0.05, 0.202, 0.03); caution(k, 0.26, 0.13, -0.17, 0.29, 0.0112, 0.008); bays(k, 0.18, 0.31, 4);
    yard(k, { lamps: [[-0.06, 0.22], [0.12, 0.25], [-0.32, 0.18], [0.36, 0.1]], trees: [[0.2, -0.24], [0.28, -0.18], [-0.12, -0.34]], men: [[0.02, 0.27, 0.05, 3]] });
    coolingTower(k, -0.24, -0.12, 0.98); coolingTower(k, 0.04, -0.25, 0.98);
    k.cyl(C.white, 0.095, 0.095, 0.13, 0.25, 0.008, 0.04, 20).mine(() => k.lathe(0xffffff, [[0.098, 0], [0.098, 0.022]], 20, 0.25, 0.115, 0.04)); k.dome(C.white, 0.095, 0.25, 0.138, 0.04, 0.72, 20).cyl(C.red, 0.006, 0.006, 0.03, 0.25, 0.205, 0.04, 6);
    k.box(C.pale, 0.28, 0.075, 0.12, 0.05, 0.008, 0.14, 1).mine(() => k.box(0xffffff, 0.29, 0.01, 0.13, 0.05, 0.083, 0.14)); k.box(C.pale, 0.1, 0.05, 0.08, 0.2, 0.008, 0.2, 1);
    pipe(k, [[0.17, 0.09, 0.06], [0.1, 0.1, 0.1]], 0.02); pipe(k, [[-0.05, 0.04, 0.1], [-0.16, 0.04, 0.0]], 0.024, C.white); pipe(k, [[0.02, 0.04, 0.08], [0.03, 0.04, -0.09]], 0.024, C.white);
    k.at(-0.17, 0.29, () => { k.plate(C.stone, 0.24, 0.11, 0, 0, 0.0025).plate(C.water, 0.22, 0.09, 0, 0, 0.0035); }, 0.3, 1, 0.009); pylon(k, 0.05, 0.33, 0.19); pylon(k, 0.33, 0.24, 0.19);
    k.at(-0.02, 0.232, () => { k.slab(C.yellow, [[-0.024, 0], [0.024, 0], [0, 0.042]], 0.005); }, 0, 1, 0.009); fence(k, 0.45, 0.3, 30);
  });
  vent(g, a, -0.24, 0.4, -0.12, true, 0.2, 2.2, 0.34); vent(g, a, 0.04, 0.4, -0.25, true, 0.2, 2.2, 0.34);
  return g;
}

/** Wind and sun: rows of panels tilted south under three turning turbines. */
export function renewablePlant(accent: string, a: Animated) {
  const g = piece('renewable', accent, (k) => {
    plot(k, 0.46, C.meadow);
    k.base(0.09, 0.07, 0.27, 0.02); yard(k, { lamps: [[0.22, 0.08]], cars: [[0.3, 0.12, 2.6]], men: [[0.24, 0.16, 0.05, 2]] }); for (const [x, z] of [[-0.26, -0.26], [0.0, -0.3], [0.25, -0.2]]) { k.fine(() => k.box(C.dark, 0.012, 0.022, 0.002, x, 0.02, z + 0.0145)); beacon(k, x, 0.449, z - 0.012, 0.007); } for (let i = 0; i < 12; i++) { const a = -1.45 + i * 0.264; k.prop('hedge', Math.sin(a) * 0.43, Math.cos(a) * 0.43, a, S * 1.3); }
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const x = -0.24 + i * 0.13, z = -0.04 + j * 0.1; if (Math.hypot(x, z) > 0.39 || (i === 3 && j === 0)) continue;
      const w = 0.056, s = 0.032, h = 0.046; k.face(C.solar, [[x - w, 0.02, z + s], [x + w, 0.02, z + s], [x + w, h, z - s], [x - w, h, z - s]], [[129 + i, 1 + j], [137 + i, 1 + j], [137 + i, 6 + j], [129 + i, 6 + j]]).face(C.steel, [[x + w, 0.018, z + s], [x - w, 0.018, z + s], [x - w, h - 0.003, z - s], [x + w, h - 0.003, z - s]]);
      for (const q of [-1, 0, 1]) k.bar(0xb9d2ea, [x + q * w * 0.98, 0.0205, z + s], [x + q * w * 0.98, h + 0.0005, z - s], 0.004); for (const [yy, zz] of [[0.0205, s], [h, -s], [0.0335, 0]]) k.bar(0xb9d2ea, [x - w, yy, z + zz], [x + w, yy, z + zz], 0.0035);
      for (const q of [-0.7, 0.7]) k.bar(C.iron, [x + q * w, 0.008, z - s * 0.7], [x + q * w, h * 0.92, z - s * 0.7], 0.006);
    }
    for (const [x, z] of [[-0.26, -0.26], [0.0, -0.3], [0.25, -0.2]]) k.cyl(C.white, 0.015, 0.008, 0.42, x, 0.008, z, 10).cyl(C.concrete, 0.034, 0.03, 0.012, x, 0.008, z, 10).mine(() => k.box(0xffffff, 0.02, 0.022, 0.05, x, 0.426, z + 0.004));
    k.box(C.pale, 0.09, 0.055, 0.07, 0.27, 0.008, 0.02, 1).mine(() => k.box(0xffffff, 0.1, 0.008, 0.08, 0.27, 0.063, 0.02)); k.box(C.iron, 0.04, 0.03, 0.03, 0.34, 0.008, 0.08);
    for (const [x, z] of [[0.33, 0.18], [-0.38, -0.12], [-0.1, -0.38], [0.14, -0.36], [-0.38, 0.0]]) k.tree('round', x, z, 1.3);
  });
  for (const [i, [x, z]] of ([[-0.26, -0.26], [0.0, -0.3], [0.25, -0.2]] as const).entries()) {
    const rotor = piece('renewable:rotor', accent, (k) => { airy(k); around(3, (q) => { const c = Math.cos(q), s = Math.sin(q), P = (r: number, w: number, zz: number): V3 => [c * r - s * w, s * r + c * w, zz]; const f = [P(0.008, -0.007, 0.004), P(0.05, -0.013, 0.005), P(0.19, -0.002, 0.002), P(0.19, 0.002, 0), P(0.05, 0.006, 0), P(0.008, 0.006, 0)]; k.face(C.white, f).face(0xd9dfe4, [...f].reverse()); }); k.box(C.white, 0.022, 0.022, 0.016, 0, -0.011, 0.002); });
    rotor.rotation.z = i * 0.7; a.spin.push({ obj: put(g, rotor, x, 0.437, z + 0.036), axis: 'z', speed: -2 - i * 0.2, wind: true });
  }
  return g;
}

/** Space launch pad: a rocket at its lattice tower over the flame trench, fuel spheres and the assembly hall. */
export function launchPad(accent: string, a: Animated) {
  const g = piece('pad', accent, (k) => {
    plot(k, 0.46, 0xb9bba8); k.tour = 0.84;
    caution(k, 0.12, 0.28, 0.04, 0.12, 0.0432, 0.012); k.base(0.15, 0.14, -0.29, -0.13); beacon(k, -0.1, 0.84, -0.02); lamp(k, -0.29, 0.17, -0.0575, 0.05, 0.008); works(k, 0.13, 0.12, -0.29, -0.13, 0.221, 2); k.fine(() => { for (const y of [0.2, 0.34, 0.48, 0.62]) k.box(0xffd9a0, 0.01, 0.01, 0.01, -0.062, y, 0.018, 'lamp'); });
    bays(k, -0.12, 0.33, 4); yard(k, { lamps: [[-0.12, 0.2], [0.17, 0.26], [0.22, -0.14]], cars: [[0.2, 0.3, 1.2]], trees: [[-0.34, 0.12], [-0.38, 0.02], [0.1, -0.38], [-0.06, -0.38]], men: [[-0.1, 0.26, 0.05, 3]] });
    k.lathe(C.concrete, [[0.21, 0], [0.18, 0.035]], 8, 0.04, 0.008, 0.02, 0, { flat: true }).box(C.black, 0.07, 0.008, 0.26, 0.04, 0.036, 0.12).box(C.dark, 0.09, 0.03, 0.09, 0.04, 0.036, 0.02);
    lattice(k, C.red, -0.1, -0.02, 0.04, 0.034, 0.66, 9, 0.011, 0.04); k.box(C.red, 0.09, 0.012, 0.09, -0.1, 0.7, -0.02).bar(C.steel, [-0.1, 0.7, -0.02], [-0.1, 0.84, -0.02], 0.007);
    for (const y of [0.24, 0.42, 0.58]) k.box(C.steel, 0.1, 0.016, 0.022, -0.03, y, 0);
    // the rocket: two boosters, bands in the owner's colour, fairing
    const x = 0.04, z = 0.02; k.lathe(C.white, [[0.034, 0], [0.034, 0.44], [0.041, 0.47], [0.041, 0.54], [0.03, 0.59], [0.012, 0.63], [0, 0.638]], 16, x, 0.07, z).lathe(C.dark, [[0.03, 0], [0.018, 0.022]], 12, x, 0.05, z);
    k.mine(() => { for (const [y, h, r] of [[0.13, 0.026, 0.035], [0.4, 0.05, 0.035], [0.535, 0.012, 0.042]]) k.lathe(0xffffff, [[r, 0], [r, h]], 16, x, 0.07 + y - 0.03, z, 0, { open: true }); });
    for (const s of [-1, 1]) k.lathe(C.white, [[0.018, 0], [0.018, 0.23], [0, 0.28]], 10, x + s * 0.052, 0.062, z).mine(() => k.lathe(0xffffff, [[0.0188, 0], [0.0188, 0.02]], 10, x + s * 0.052, 0.24, z, 0, { open: true }));
    for (const [X, Z] of [[-0.16, -0.24], [0.2, -0.24], [0.27, 0.2]]) k.bar(C.white, [X, 0.01, Z], [X, 0.5, Z], 0.008).cyl(C.yellow, 0.006, 0.006, 0.02, X, 0.5, Z, 6);
    // fuel spheres and the hall where rockets are put together
    for (const [X, Z] of [[0.31, -0.09], [0.32, 0.05]]) { k.ball(C.white, 0.05, X, 0.072, Z, 12); for (const q of [-1, 1]) k.box(C.iron, 0.01, 0.04, 0.01, X + q * 0.035, 0.008, Z); pipe(k, [[X, 0.03, Z], [0.14, 0.03, 0.02]], 0.012); }
    k.box(C.white, 0.15, 0.2, 0.14, -0.29, 0.008, -0.13).box(C.iron, 0.06, 0.15, 0.004, -0.29, 0.01, -0.058).mine(() => { k.box(0xffffff, 0.155, 0.014, 0.145, -0.29, 0.205, -0.13).box(0xffffff, 0.024, 0.15, 0.005, -0.235, 0.03, -0.058); });
    k.plate(0x8d8f88, 0.05, 0.3, -0.2, 0.1, 0.0106, 0.9); k.box(C.pale, 0.12, 0.04, 0.06, -0.25, 0.008, 0.21, 1).mine(() => k.box(0xffffff, 0.13, 0.007, 0.07, -0.25, 0.048, 0.21));
  });
  vent(g, a, 0.04, 0.07, 0.2, true, 0.08, 0.7, 0.3);   // venting propellant now and then
  return g;
}

// ---------- at sea ----------
const sea = (k: CityKit, r: number) => { k.pad([[0, 0x2f7196], [r * 0.55, 0x4a97b9], [r, 0x3b7fa6]], 0.006, 1, 1, 32).room = r; };
/** Offshore oil rig: a deck on four legs with derrick, helipad and flare. */
export function rig(accent: string, a: Animated) {
  const g = piece('rig', accent, (k) => {
    beacon(k, -0.02, 0.58, -0.04); k.fine(() => { for (let i = 0; i < 8; i++) k.box(0xffd9a0, 0.005, 0.005, 0.005, -0.21 + i * 0.06, 0.244, 0.168, 'lamp').box(0xffd9a0, 0.005, 0.005, 0.005, -0.21 + i * 0.06, 0.244, -0.168, 'lamp'); k.lathe(C.yellow, [[0.086, 0], [0.086, 0.002]], 14, -0.2, 0.3835, 0.1, 'hazard', { open: true }); }); caution(k, 0.43, 0.33, 0, 0, 0.2405, 0.01);
    sea(k, 0.4); for (const [x, z] of [[-0.16, -0.12], [0.16, -0.12], [-0.16, 0.12], [0.16, 0.12]]) k.disc(C.foam, 0.05, x, z, 0.0085, 12).cyl(C.yellow, 0.026, 0.026, 0.2, x, 0.006, z, 10);
    for (const z of [-0.12, 0.12]) k.bar(C.yellow, [-0.16, 0.05, z], [0.16, 0.17, z], 0.014).bar(C.yellow, [0.16, 0.05, z], [-0.16, 0.17, z], 0.014);
    k.box(C.iron, 0.44, 0.034, 0.34, 0, 0.2).mine(() => k.box(0xffffff, 0.45, 0.014, 0.35, 0, 0.222)); k.box(C.stone, 0.43, 0.004, 0.33, 0, 0.236);
    lattice(k, C.red, -0.02, -0.04, 0.055, 0.012, 0.34, 6, 0.011, 0.24); k.box(C.white, 0.13, 0.075, 0.12, -0.14, 0.24, 0.07, 1).box(C.white, 0.09, 0.045, 0.08, -0.15, 0.315, 0.07, 1);
    for (const x of [0.06, 0.13]) k.cyl(C.steel, 0.028, 0.028, 0.06, x, 0.24, 0.1, 10); k.box(C.pale, 0.09, 0.05, 0.08, 0.1, 0.24, -0.09);
    k.lathe(C.iron, [[0.05, 0], [0.085, 0.022]], 14, -0.2, 0.36, 0.1).disc(0x5f8f5c, 0.078, -0.2, 0.1, 0.3835, 14).plate(C.white, 0.012, 0.06, -0.218, 0.1, 0.385).plate(C.white, 0.012, 0.06, -0.182, 0.1, 0.385).plate(C.white, 0.03, 0.012, -0.2, 0.1, 0.385);
    k.bar(C.steel, [0.2, 0.24, -0.1], [0.36, 0.4, -0.16], 0.014).bar(C.steel, [0.2, 0.3, -0.1], [0.36, 0.4, -0.16], 0.008).lathe(0xffa53c, [[0.004, 0], [0.018, 0.018], [0, 0.06]], 7, 0.36, 0.4, -0.16, 'lamp'); k.bar(C.yellow, [0.19, 0.24, 0.1], [0.19, 0.36, 0.1], 0.02).bar(C.yellow, [0.19, 0.35, 0.1], [0.32, 0.4, 0.2], 0.012);
  });
  vent(g, a, 0.36, 0.47, -0.16, false, 0.09, 1.8, 0.3);
  return g;
}
/** Fishing boats around their nets. */
export function fishery(accent: string) {
  return piece('fishery', accent, (k) => {
    sea(k, 0.36);
    const boat = (x: number, z: number, ry: number, s: number) => k.at(x, z, () => {
      k.pad([[0, C.foam], [0.1, C.foam], [0.15, 0x4a97b9]], 0.008, 1, 0.42, 16);
      const hull = (y: number, w: number, l: number): V3[] => [[-l, y, w], [l * 0.45, y, w], [l, y, 0], [l * 0.45, y, -w], [-l, y, -w]], lo = hull(0.006, 0.022, 0.085), hi = hull(0.042, 0.034, 0.11);
      k.mine(() => { for (let i = 0; i < 5; i++) { const j = (i + 1) % 5; k.face(0xffffff, [lo[i], lo[j], hi[j], hi[i]]); } }); k.face(C.wood, hi); for (let i = 0; i < 5; i++) k.bar(C.white, hi[i], hi[(i + 1) % 5], 0.007);
      k.box(C.white, 0.05, 0.045, 0.036, 0.02, 0.042, 0, 0).box(C.glass, 0.052, 0.014, 0.038, 0.02, 0.066, 0, 'glass').box(C.roof, 0.06, 0.006, 0.044, 0.02, 0.087);
      k.bar(C.wood, [-0.04, 0.042, 0], [-0.04, 0.16, 0], 0.007).bar(C.wood, [-0.04, 0.09, 0], [-0.12, 0.13, 0], 0.005).bar(C.steel, [-0.12, 0.13, 0], [-0.12, 0.03, 0], 0.003); for (const q of [-0.075, -0.06]) k.box(C.yellow, 0.02, 0.014, 0.02, q, 0.042, q === -0.06 ? 0.012 : -0.01);
    }, ry, s);
    boat(-0.1, 0.09, 0.35, 1.05); boat(0.13, -0.08, 2.7, 0.95); boat(-0.12, -0.17, -0.5, 0.8);
    around(7, (q) => k.ball(0xf0883e, 0.011, 0.16 + Math.cos(q) * 0.09, 0.012, 0.17 + Math.sin(q) * 0.07, 6));
  });
}
