// What a city looks like depends on where it stands: how its streets run, what its houses are built of and which famous
// buildings it grows around. A style is shared by a country or a group of neighbours; some regions have their own.
import type { CityKit } from './kit';
import type { SightId } from './sights';

type House = (k: CityKit, h: number, pal: number[]) => void;
const pick = <T,>(k: CityKit, l: readonly T[]) => l[Math.floor(k.rnd() * l.length)];
const low = (k: CityKit, a = 0.03, b = 0.05) => a + k.rnd() * (b - a);

/** One building each, about 0.06 across, `h` the height wished for at this place in the city. */
export const HOUSES = {
  deco(k, h, p) {
    const c = pick(k, p), w = 0.056 + k.rnd() * 0.012; k.box(c, w, h * 0.42, w, 0, 0, 0, 1);
    if (h < 0.14) { k.box(0x8a8378, w * 0.5, 0.01, w * 0.4, 0, h * 0.42); return; }
    k.box(c, w * 0.74, h * 0.34, w * 0.74, 0, h * 0.42, 0, 1); k.box(c, w * 0.48, h * 0.16, w * 0.48, 0, h * 0.76, 0, 1);
    if (k.rnd() < 0.4) k.spire(0xb8c0c8, w * 0.3, h * 0.16, 0, h * 0.92); else k.box(0x7d766b, w * 0.3, h * 0.05, w * 0.3, 0, h * 0.92);
  },
  glass(k, h) {
    const c = pick(k, [0x9cc3dc, 0x7fa8c4, 0xb3cddb, 0x89b3b8, 0x6f94b5]), w = 0.046 + k.rnd() * 0.014, t = k.rnd();
    if (t < 0.3) k.lathe(c, [[w * 0.52, 0], [w * 0.5, h]], 10, 0, 0, 0, 2);
    else if (t < 0.6) k.box(c, w, h, w * 0.85, 0, 0, 0, 2, { t: 0.72 });
    else { k.box(c, w, h * 0.94, w * 0.8, 0, 0, 0, 2); k.box(0xdfe6ec, w * 0.5, h * 0.06, w * 0.4, 0, h * 0.94); }
    if (k.rnd() < 0.3) k.cyl(0xdfe6ec, 0.003, 0.001, h * 0.18, 0, h, 0, 4);
  },
  office(k, h, p) { const w = 0.054 + k.rnd() * 0.012, H = Math.max(0.05, h * 0.75), d = w * (0.7 + k.rnd() * 0.3); k.box(pick(k, p), w, H, d, 0, 0, 0, 1, { roof: 0x9b9a96 }); k.box(0xb7b6b1, w * 0.36, 0.012, d * 0.36, w * 0.14, H, -d * 0.1); },
  /** Korean-style blocks of flats: white slabs in a row, one coloured end wall. */
  apartments(k, h, p) { const H = 0.09 + Math.min(0.2, h * 0.5) + k.rnd() * 0.02, c = pick(k, p); for (const z of [-0.021, 0.021]) { k.box(0xf1efe9, 0.07, H, 0.016, 0, 0, z, 3); k.box(c, 0.004, H * 1.02, 0.0175, -0.036, 0, z); k.box(c, 0.07, 0.006, 0.0165, 0, H, z); } k.plate(0x6f9f55, 0.07, 0.02, 0, 0, 0.0125); },
  panel(k, h, p) { const H = 0.06 + Math.min(0.1, h * 0.35) + k.rnd() * 0.015; k.box(pick(k, p), 0.068, H, 0.022, 0, 0, -0.012, 3, { roof: 0x8d8c88 }); k.box(pick(k, p), 0.022, H * 0.8, 0.034, 0.022, 0, 0.018, 3, { roof: 0x8d8c88 }); },
  brown(k, _h, p) { const n = 3, H = low(k, 0.045, 0.075); for (let i = 0; i < n; i++) { const g = H * (0.85 + k.rnd() * 0.3); k.box(pick(k, p), 0.0205, g, 0.05, (i - 1) * 0.021, 0, 0, 4, { roof: 0x4a4744 }); k.box(0x3f3a36, 0.0215, 0.004, 0.052, (i - 1) * 0.021, g); } if (k.rnd() < 0.5) { k.cyl(0x7b5a3e, 0.0055, 0.0055, 0.011, 0.012, H + 0.008, -0.008, 6); k.cyl(0x5a4433, 0.0065, 0.0005, 0.005, 0.012, H + 0.019, -0.008, 6); } },
  mansard(k, _h, p) { const H = low(k, 0.05, 0.064), w = 0.066, d = 0.05; k.box(pick(k, p), w, H, d, 0, 0, 0, 4); k.box(0x66727f, w * 1.02, 0.017, d * 1.02, 0, H, 0, 4, { t: 0.86 }); k.box(0xb06a4a, 0.006, 0.01, 0.01, w * 0.3, H + 0.015); k.box(0xb06a4a, 0.006, 0.01, 0.01, -w * 0.3, H + 0.015); },
  gable(k, _h, p) { const H = low(k, 0.028, 0.048), w = 0.045 + k.rnd() * 0.015; k.box(pick(k, [0xf0e4cc, 0xe9d4ae, 0xf4efe4, 0xdcc6a4, 0xe6cfc0]), w, H, 0.036, 0, 0, 0, 4); k.gable(pick(k, p), w * 1.08, 0.026, 0.042, 0, H, 0, 0, 0xe9dcc4); },
  narrow(k, _h, p) { for (let i = 0; i < 3; i++) { const H = low(k, 0.045, 0.066), c = pick(k, p); k.box(c, 0.02, H, 0.045, (i - 1) * 0.021, 0, 0, 4); k.gable(0x8c4a35, 0.045, 0.019, 0.0205, (i - 1) * 0.021, H, 0, Math.PI / 2, c); } },
  terracotta(k, _h, p) { const H = low(k, 0.03, 0.06), w = 0.045 + k.rnd() * 0.018, d = 0.038 + k.rnd() * 0.012; k.box(pick(k, p), w, H, d, 0, 0, 0, 4); k.hip(pick(k, [0xc4693f, 0xb65c38, 0xcf7a4c]), w * 1.14, 0.017, d * 1.16, 0, H, 0, 0, 0.4); },
  /** Tiled roofs with swept eaves. */
  tiled(k, _h, p) { const H = low(k, 0.02, 0.032), w = 0.05 + k.rnd() * 0.016; k.box(pick(k, [0xe9dfca, 0xf0ebdf, 0xb27a55]), w * 0.78, H, 0.03, 0, 0, 0, 4); k.hip(pick(k, p), w * 1.12, 0.022, 0.054, 0, H, 0, 0, 0.68, true); },
  jpBlock(k, h, p) { const H = 0.045 + h * 0.5 + k.rnd() * 0.03, w = 0.042 + k.rnd() * 0.012; k.box(pick(k, p), w, H, 0.042, 0, 0, 0, k.rnd() < 0.5 ? 1 : 3, { roof: 0xb4b6b4 }); k.box(0x9fa3a5, w * 0.4, 0.01, 0.014, 0, H, -0.006); if (k.rnd() < 0.55) k.box(pick(k, [0xe8413c, 0x2fa7c9, 0xf2b632, 0xe65aa0, 0x5bc46b]), 0.005, H * 0.45, 0.012, w / 2 + 0.003, H * 0.42, 0.016); if (k.rnd() < 0.3) k.box(pick(k, [0xe8413c, 0x2f7fc9, 0xf2f2f2]), w * 0.7, 0.014, 0.003, 0, H + 0.004, 0.016); },
  adobe(k, _h, p) { const H = low(k, 0.026, 0.055), w = 0.042 + k.rnd() * 0.018, c = pick(k, p); k.box(c, w, H, 0.04, 0, 0, 0, 4); k.box(c, w * 0.5, 0.014, 0.02, -w * 0.16, H, -0.006, 4); if (k.rnd() < 0.16) k.dome(c, 0.013, w * 0.2, H, 0.005, 0.9, 8); },
  cube(k, _h, p) { const H = low(k, 0.026, 0.042); k.box(0xfafaf6, 0.042, H, 0.036, 0, 0, 0, 4); k.box(0xfafaf6, 0.022, 0.018, 0.022, 0.006, H, -0.004, 4); if (k.rnd() < 0.3) k.dome(pick(k, p), 0.012, -0.01, H, 0.005, 1, 8); else k.box(pick(k, p), 0.006, 0.012, 0.001, 0.01, 0, 0.0185); },
  colour(k, _h, p) { const H = low(k, 0.028, 0.05); for (const s of [-1, 1]) { const c = pick(k, p); k.box(c, 0.029, H, 0.04, s * 0.0155, 0, 0, 4); k.hip(0xb9603d, 0.033, 0.011, 0.045, s * 0.0155, H, 0, 0, 0.1); } },
  shack(k, _h, p) { for (let i = 0; i < 4; i++) k.box(pick(k, p), 0.022, 0.016 + k.rnd() * 0.022, 0.02, (i % 2) * 0.026 - 0.013, 0, Math.floor(i / 2) * 0.024 - 0.012, 4, { roof: pick(k, [0x9a8f84, 0xb06a4a, 0x8794a0]) }); },
  hut(k, _h, p) { for (const [x, z, r] of [[-0.012, 0, 0.018], [0.02, 0.012, 0.013]]) { k.cyl(pick(k, p), r, r, 0.016, x, 0, z, 8); k.cyl(0xb39452, r * 1.35, 0.001, r * 1.35, x, 0.016, z, 8); } },
  bure(k, _h, p) { k.box(pick(k, p), 0.044, 0.016, 0.03, 0, 0.004); k.gable(0xb1935a, 0.058, 0.034, 0.044, 0, 0.018, 0, 0, 0x8f7242); },
  cabin(k, _h, p) { const c = pick(k, p), w = 0.036 + k.rnd() * 0.012; k.box(c, w, 0.021, 0.028, 0, 0, 0, 4); k.gable(k.rnd() < 0.5 ? 0xf2f6f8 : 0x54606a, w * 1.1, 0.021, 0.034, 0, 0.021, 0, 0, c); },
  yurt(k) { k.cyl(0xf1ede2, 0.02, 0.02, 0.013, 0, 0, 0, 10); k.lathe(0xf8f5ec, [[0.021, 0], [0.005, 0.01], [0, 0.011]], 10, 0, 0.013); k.box(0xc4562f, 0.008, 0.011, 0.002, 0, 0, 0.02); },
  tube(k, _h, p) { for (let i = 0; i < 3; i++) { const H = low(k, 0.05, 0.1), c = pick(k, p); k.box(c, 0.0175, H, 0.045, (i - 1) * 0.019, 0, 0, 4); k.box(0xc26a45, 0.018, 0.006, 0.02, (i - 1) * 0.019, H, -0.006); } },
  tent(k) { const c = pick(k, [0xefe6d2, 0xd9643f, 0x3f8fae, 0xe8b93c]); k.box(c, 0.045, 0.02, 0.03, 0, 0.008, 0, 0, { t: 0.25 }); for (const s of [-1, 1]) k.box(0x6b5136, 0.002, 0.009, 0.002, s * 0.02, 0, 0.013); },
} satisfies Record<string, House>;
type HouseId = keyof typeof HOUSES;

export interface CityStyle {
  /** Streets: a grid, rings round the centre, or grown without a plan. */
  lay: 'grid' | 'rings' | 'loose';
  ground: number; lot: number;
  core: HouseId[]; edge: HouseId[];
  walls: number[]; roofs?: number[];
  tall: number;
  /** Famous buildings: which, from how many cities on, where (in city radii, +z to the south), room kept free. */
  sights: [SightId, number, number, number, number][];
  water?: 'river' | 'bay';
  tree?: 'round' | 'pine' | 'palm' | 'acacia'; trees?: number;
}

const STONE = [0xd9cfbd, 0xc9bda6, 0xb7a88f, 0xa86f55, 0xcfc9bf], CONCRETE = [0xc9c9c4, 0xb7bcc0, 0xd6d1c6, 0xa9afb5], BRICK = [0x9a5742, 0x8a4b3a, 0xb06a4e, 0x7d4a3c, 0xc0a184];
const CREAM = [0xf1e6cf, 0xeadcc0, 0xf4ecd9, 0xe6d6b8], SAND = [0xe0c79a, 0xd6b988, 0xe9d6b0, 0xcfae7c], MUD = [0xb98a5c, 0xc79a68, 0xa87c50, 0xd0a878], WHITE = [0xf6f2e8, 0xefe9da, 0xfaf7f0];
const GAY = [0xe8a84a, 0x5fb0b8, 0xe07a5f, 0xf0d58a, 0x8cc084, 0xd98cae, 0x6f9fd0], PASTEL = [0xe9c9b0, 0xc9d8c0, 0xb9cfdd, 0xe9dcae, 0xd9bcc4, 0xe8e2d2], NORD = [0xb23a2e, 0xe0a83a, 0x3f6f9c, 0xf1efe6, 0x4d8a63, 0xd0673a];
const RED = [0xb5512f, 0xa8472c, 0xc4623c], GREY = [0x434c52, 0x525b60, 0x3a4348];
const GR = 0x7e8078, ASPH = 0x595d63, GRASS = 0x7a9a58, DUST = 0xc2a273, SNOW = 0xe6eef2, EARTH = 0xa58a62;

const S = (s: Partial<CityStyle> & Pick<CityStyle, 'core' | 'edge' | 'sights'>): CityStyle => ({ lay: 'loose', ground: GR, lot: 0x9b9c94, walls: CONCRETE, tall: 0.4, tree: 'round', trees: 0.5, ...s });

export const STYLES = {
  // ---------- North America ----------
  newYork: S({ lay: 'grid', ground: ASPH, lot: 0xa9a59b, core: ['deco', 'deco', 'glass', 'office'], edge: ['brown', 'brown', 'office', 'deco'], walls: [...STONE, ...BRICK], tall: 0.6, water: 'bay', trees: 0.4,
    sights: [['empire', 1, -0.18, -0.06, 0.09], ['liberty', 2, 0.55, 1.02, 0.09], ['oneWtc', 3, 0.3, 0.32, 0.08], ['chrysler', 4, 0.2, -0.34, 0.075]] }),
  america: S({ lay: 'grid', ground: ASPH, lot: 0xa9a59b, core: ['glass', 'deco', 'office'], edge: ['brown', 'gable', 'office'], walls: [...STONE, ...BRICK], roofs: [0x5a5450, 0x7a4b3a, 0x6a6f70], tall: 0.48, trees: 0.8,
    sights: [['capitol', 1, 0, 0.45, 0.13], ['chrysler', 3, -0.2, -0.2, 0.075]] }),
  midwest: S({ lay: 'grid', ground: ASPH, lot: 0xa9a59b, core: ['glass', 'deco', 'office'], edge: ['brown', 'gable', 'gable'], walls: [...STONE, ...BRICK], roofs: [0x5a5450, 0x7a4b3a, 0x6a6f70], tall: 0.44, water: 'river', trees: 0.8,
    sights: [['gatewayArch', 1, 0, 0.3, 0.13], ['capitol', 3, -0.1, -0.4, 0.13]] }),
  california: S({ lay: 'grid', ground: 0x7d7a6c, lot: 0xbcae92, core: ['glass', 'office', 'glass'], edge: ['colour', 'terracotta', 'office'], walls: [...PASTEL, ...CREAM], tall: 0.44, water: 'bay', tree: 'palm', trees: 0.9,
    sights: [['goldenGate', 1, 0, 0.93, 0.05], ['pyramidTower', 2, 0.05, -0.12, 0.09]] }),
  hawaii: S({ ground: 0x86a565, lot: 0xcdbb92, core: ['glass', 'office', 'terracotta'], edge: ['colour', 'bure', 'terracotta'], walls: WHITE, tall: 0.3, water: 'bay', tree: 'palm', trees: 1.6, sights: [['volcano', 1, -0.35, -0.6, 0.17]] }),
  canada: S({ lay: 'grid', ground: ASPH, lot: 0xa9aca8, core: ['glass', 'glass', 'office'], edge: ['brown', 'gable', 'office'], walls: [...CONCRETE, ...BRICK], roofs: [0x5c6468, 0x7d4b3c, 0x4d5a50], tall: 0.48, water: 'bay', tree: 'pine', trees: 1,
    sights: [['cnTower', 1, 0.05, 0.3, 0.13], ['gothic', 4, -0.45, -0.15, 0.13]] }),
  quebec: S({ ground: GR, lot: 0xa9aca8, core: ['glass', 'brown', 'office'], edge: ['gable', 'brown'], walls: [...STONE, ...BRICK], roofs: [0x5f8a78, 0x5c6468, 0x7d4b3c], tall: 0.36, water: 'river', tree: 'pine', trees: 1, sights: [['castle', 1, 0, -0.2, 0.17], ['gothic', 3, 0.42, 0.05, 0.12]] }),
  arctic: S({ ground: SNOW, lot: 0xf2f6f8, core: ['cabin', 'cabin', 'panel'], edge: ['cabin'], walls: NORD, tall: 0.1, tree: 'pine', trees: 0.5, sights: [['igloos', 1, 0.35, 0.45, 0.13], ['spireChurch', 2, -0.1, -0.1, 0.12]] }),
  // ---------- Latin America ----------
  mexico: S({ lay: 'grid', ground: 0x8f8168, lot: 0xc2ad86, core: ['office', 'glass', 'colour'], edge: ['colour', 'adobe'], walls: GAY, tall: 0.36, sights: [['sunPyramid', 1, 0.3, 0.38, 0.18], ['goldAngel', 2, -0.35, 0.25, 0.06], ['latinoTower', 3, -0.15, -0.25, 0.08]] }),
  caribbean: S({ ground: 0x8aa062, lot: 0xd6c79c, core: ['colour', 'colour', 'office'], edge: ['colour', 'bure'], walls: GAY, tall: 0.2, water: 'bay', tree: 'palm', trees: 1.4, sights: [['colonialChurch', 1, -0.1, -0.05, 0.12], ['lighthouse', 2, 0.62, 0.55, 0.04]] }),
  cuba: S({ lay: 'grid', ground: 0x8f8168, lot: 0xd0be96, core: ['colour', 'office'], edge: ['colour'], walls: GAY, tall: 0.2, water: 'bay', tree: 'palm', trees: 1.1, sights: [['capitol', 1, 0, 0.05, 0.14], ['lighthouse', 2, 0.62, 0.55, 0.04]] }),
  andes: S({ ground: 0x9a8a66, lot: 0xbfa882, core: ['terracotta', 'office', 'terracotta'], edge: ['terracotta', 'shack'], walls: [...BRICK, ...CREAM], tall: 0.26, trees: 0.4, sights: [['colonialChurch', 1, 0.1, 0.1, 0.12], ['mountains', 2, -0.1, -0.95, 0.2]] }),
  peru: S({ ground: 0x9a8a66, lot: 0xbfa882, core: ['terracotta', 'office', 'colour'], edge: ['terracotta', 'shack'], walls: [...CREAM, 0xe0b05c, 0xd98a5f], tall: 0.26, trees: 0.4, sights: [['terraces', 1, -0.3, -0.35, 0.2], ['colonialChurch', 2, 0.2, 0.2, 0.12]] }),
  brazil: S({ ground: 0x7f8f60, lot: 0xb9b6a4, core: ['office', 'panel', 'glass'], edge: ['shack', 'terracotta', 'colour'], walls: [...WHITE, ...PASTEL], tall: 0.42, water: 'bay', tree: 'palm', trees: 1, sights: [['redeemer', 1, -0.35, -0.38, 0.19], ['favela', 2, 0.55, -0.15, 0.12], ['brasiliaCathedral', 4, 0.12, 0.3, 0.09]] }),
  argentina: S({ lay: 'grid', ground: 0x85877c, lot: 0xb5ae9c, core: ['mansard', 'office', 'glass'], edge: ['mansard', 'colour', 'brown'], walls: CREAM, tall: 0.36, water: 'river', trees: 0.9, sights: [['obelisk', 1, 0, 0.1, 0.07], ['colonialChurch', 3, -0.4, -0.1, 0.12]] }),
  patagonia: S({ ground: 0x9aa07c, lot: 0xb8b59c, core: ['cabin', 'gable'], edge: ['cabin'], walls: NORD, roofs: [0xb23a2e, 0x4d6f8a, 0x4d8a63], tall: 0.1, tree: 'pine', trees: 0.7, sights: [['mountains', 1, 0, -0.95, 0.2], ['lighthouse', 1, 0.6, 0.5, 0.04]] }),
  chile: S({ lay: 'grid', ground: 0x8f8a72, lot: 0xb9b19a, core: ['glass', 'office'], edge: ['colour', 'terracotta'], walls: [...PASTEL, ...GAY], tall: 0.4, trees: 0.6, sights: [['andesTower', 1, 0.1, 0, 0.08], ['mountains', 1, 0, -1, 0.2], ['colonialChurch', 3, -0.35, 0.25, 0.12]] }),
  // ---------- East Asia ----------
  seoul: S({ ground: 0x7c8078, lot: 0xa8aaa0, core: ['glass', 'office', 'glass', 'apartments'], edge: ['apartments', 'apartments', 'apartments', 'tiled'], walls: [...CONCRETE, 0x5b8fc0, 0xd98a4f], roofs: GREY, tall: 0.44, water: 'river', trees: 0.9,
    sights: [['namsan', 1, -0.02, -0.12, 0.15], ['palaceKr', 1, -0.42, -0.5, 0.17], ['lotteTower', 3, 0.52, 0.6, 0.12]] }),
  pyongyang: S({ lay: 'grid', ground: 0x8a8c84, lot: 0xb0b2a8, core: ['panel', 'panel', 'office'], edge: ['panel', 'tiled'], walls: PASTEL, roofs: [0x4f7f74, 0x434c52], tall: 0.3, water: 'river', trees: 0.8, sights: [['ryugyong', 1, -0.1, -0.2, 0.14], ['juche', 2, 0.42, 0.55, 0.07], ['arcTriomphe', 4, 0.4, -0.35, 0.11]] }),
  tokyo: S({ ground: 0x767a7c, lot: 0x9fa3a3, core: ['glass', 'jpBlock', 'jpBlock', 'office'], edge: ['jpBlock', 'jpBlock', 'tiled'], walls: [0xe6e4de, 0xd3d6d6, 0xc2b8ab, 0xb6c2c9, 0xddd2c2], roofs: [0x42525c, 0x4d5a5e, 0x5a4a44], tall: 0.36, water: 'bay', trees: 0.7,
    sights: [['tokyoTower', 1, 0.02, 0.1, 0.1], ['pagodaJp', 1, -0.5, 0.22, 0.1], ['skytree', 3, 0.5, -0.32, 0.09], ['torii', 2, -0.42, 0.6, 0.07]] }),
  sapporo: S({ lay: 'grid', ground: 0xdfe8ec, lot: 0xeaf0f2, core: ['jpBlock', 'office', 'glass'], edge: ['jpBlock', 'tiled', 'cabin'], walls: [0xe6e4de, 0xd3d6d6, 0xb06a4e, 0xb6c2c9], roofs: [0xeef3f5, 0x42525c], tall: 0.28, tree: 'pine', trees: 1.2, sights: [['tokyoTower', 1, 0, 0.1, 0.1], ['castleJp', 2, -0.42, 0.25, 0.12]] }),
  shanghai: S({ ground: 0x767a7c, lot: 0xa3a5a0, core: ['glass', 'glass', 'office'], edge: ['apartments', 'panel', 'brown'], walls: [...CONCRETE, 0xc98a5c, 0x7fa0b8], tall: 0.5, water: 'river', trees: 0.6, sights: [['pearl', 1, 0.05, 0.12, 0.08], ['shanghaiTower', 2, 0.42, -0.1, 0.08], ['bottleOpener', 3, 0.2, -0.38, 0.07]] }),
  beijing: S({ lay: 'grid', ground: 0x85837a, lot: 0xaaa598, core: ['office', 'glass', 'tiled'], edge: ['apartments', 'tiled', 'tiled'], walls: [...CONCRETE, 0xb06a4e], roofs: [0x5a6064, 0x6c7072], tall: 0.36, trees: 0.7, sights: [['forbidden', 1, 0, 0.08, 0.2], ['heavenTemple', 2, 0.5, 0.52, 0.13], ['cctv', 3, 0.55, -0.3, 0.1]] }),
  china: S({ ground: 0x85877c, lot: 0xa8aa9f, core: ['glass', 'office', 'apartments'], edge: ['apartments', 'tiled', 'panel'], walls: [...CONCRETE, 0xc98a5c], roofs: GREY, tall: 0.4, water: 'river', trees: 0.8, sights: [['pagodaJp', 1, -0.3, 0.05, 0.1], ['bottleOpener', 3, 0.3, -0.1, 0.07]] }),
  harbin: S({ ground: SNOW, lot: 0xeaf0f2, core: ['office', 'panel', 'glass'], edge: ['panel', 'apartments', 'gable'], walls: [...PASTEL, 0xc98a5c], roofs: [0xeef3f5, 0x4f7f74], tall: 0.32, tree: 'pine', trees: 0.9, sights: [['onionChurch', 1, 0, 0.15, 0.12], ['pagodaJp', 3, -0.4, -0.2, 0.1]] }),
  tibet: S({ ground: 0xa3987c, lot: 0xbfb294, core: ['adobe'], edge: ['adobe', 'tent'], walls: WHITE, tall: 0.1, trees: 0.3, sights: [['potala', 1, 0, -0.3, 0.2], ['stupa', 2, 0.35, 0.4, 0.1], ['mountains', 1, 0.05, -1.05, 0.2]] }),
  taipei: S({ ground: 0x7a8274, lot: 0xa6a99d, core: ['office', 'glass', 'jpBlock'], edge: ['jpBlock', 'tube', 'tiled'], walls: [...CONCRETE, 0xc2a184], roofs: [0xb5532f, 0x434c52], tall: 0.3, trees: 1.1, sights: [['taipei101', 1, 0.1, 0, 0.1], ['pagodaJp', 3, -0.42, 0.25, 0.1]] }),
  steppe: S({ ground: 0xa9a56c, lot: 0xbdb47e, core: ['panel', 'office', 'yurt'], edge: ['yurt'], walls: PASTEL, tall: 0.2, trees: 0.15, sights: [['yurts', 1, 0.2, 0.42, 0.13], ['stupa', 2, -0.3, 0, 0.1]] }),
  // ---------- Russia, Eastern Europe ----------
  moscow: S({ lay: 'rings', ground: 0x85877f, lot: 0xacaca2, core: ['office', 'mansard', 'panel', 'glass'], edge: ['panel', 'panel', 'mansard'], walls: [...CREAM, 0xe3c07a, 0xc98a6a], tall: 0.36, water: 'river', tree: 'pine', trees: 0.9, sights: [['basil', 1, 0.02, 0.12, 0.12], ['kremlin', 1, -0.4, 0.02, 0.16], ['sevenSister', 2, 0.35, -0.4, 0.14], ['onionChurch', 5, -0.35, -0.5, 0.12]] }),
  russia: S({ ground: 0x8f9488, lot: 0xb0b3a8, core: ['panel', 'office', 'mansard'], edge: ['panel', 'cabin', 'gable'], walls: PASTEL, roofs: [0x4f7f74, 0x8a4b3a, 0x5c6468], tall: 0.26, tree: 'pine', trees: 1.2, sights: [['onionChurch', 1, 0, 0.1, 0.12], ['sevenSister', 4, -0.35, -0.25, 0.14]] }),
  siberia: S({ ground: SNOW, lot: 0xeaf0f2, core: ['panel', 'panel', 'cabin'], edge: ['cabin', 'panel'], walls: PASTEL, tall: 0.16, tree: 'pine', trees: 1.6, sights: [['onionChurch', 1, 0, 0.1, 0.12]] }),
  kyiv: S({ ground: 0x86907a, lot: 0xb0b0a2, core: ['mansard', 'office', 'panel'], edge: ['panel', 'gable'], walls: PASTEL, roofs: [0x4f8a78, 0xa8472c], tall: 0.28, water: 'river', trees: 1.2, sights: [['onionChurch', 1, -0.05, 0, 0.12], ['sevenSister', 3, 0.35, -0.25, 0.14]] }),
  balkan: S({ ground: 0x8c9272, lot: 0xb8b199, core: ['terracotta', 'office', 'terracotta'], edge: ['terracotta', 'gable'], walls: CREAM, roofs: RED, tall: 0.22, trees: 1, sights: [['onionChurch', 1, 0.05, 0.05, 0.12], ['castle', 3, -0.42, -0.3, 0.16]] }),
  bucharest: S({ ground: 0x8c9272, lot: 0xb8b199, core: ['mansard', 'office'], edge: ['terracotta', 'panel'], walls: CREAM, tall: 0.24, trees: 1, sights: [['bucharest', 1, 0, 0.05, 0.17], ['onionChurch', 3, -0.42, -0.25, 0.12]] }),
  // ---------- Western and Central Europe ----------
  london: S({ ground: 0x777b76, lot: 0xa5a498, core: ['glass', 'brown', 'mansard', 'office'], edge: ['brown', 'brown', 'gable'], walls: [...BRICK, 0xd9cfbd], roofs: [0x5a5450, 0x7a4b3a], tall: 0.36, water: 'river', trees: 0.9, sights: [['bigBen', 1, -0.38, 0.2, 0.14], ['gherkin', 3, 0.28, -0.2, 0.06], ['shard', 2, 0.35, 0.72, 0.08], ['eye', 2, -0.12, 0.76, 0.1]] }),
  dublin: S({ ground: GRASS, lot: 0xa9ab98, core: ['brown', 'mansard'], edge: ['brown', 'gable'], walls: [...BRICK, ...PASTEL], roofs: [0x5a5450, 0x6a6f70], tall: 0.14, water: 'river', trees: 1.1, sights: [['spireChurch', 1, 0, -0.05, 0.12], ['castle', 3, -0.4, -0.35, 0.16]] }),
  paris: S({ lay: 'rings', ground: 0x8b8b80, lot: 0xb9b5a4, core: ['mansard'], edge: ['mansard', 'mansard', 'brown'], walls: CREAM, tall: 0.1, water: 'river', trees: 1.2, sights: [['eiffel', 1, -0.3, 0.12, 0.15], ['arcTriomphe', 2, 0.3, -0.12, 0.12], ['sacreCoeur', 3, 0.1, -0.62, 0.14]] }),
  berlin: S({ ground: 0x7f857a, lot: 0xacaca0, core: ['mansard', 'office', 'glass'], edge: ['mansard', 'gable', 'panel'], walls: [...CREAM, ...PASTEL], roofs: RED, tall: 0.24, water: 'river', trees: 1.2, sights: [['fernsehturm', 1, 0.22, -0.12, 0.07], ['brandenburg', 1, -0.3, 0.12, 0.12], ['reichstag', 3, -0.35, -0.35, 0.14]] }),
  centralEurope: S({ lay: 'rings', ground: 0x8c9272, lot: 0xbab49c, core: ['gable', 'narrow', 'mansard'], edge: ['gable', 'gable', 'terracotta'], walls: PASTEL, roofs: RED, tall: 0.14, water: 'river', trees: 1.1, sights: [['gothic', 1, 0.08, 0, 0.13], ['castle', 2, -0.42, -0.32, 0.17]] }),
  warsaw: S({ ground: 0x86907a, lot: 0xb4b19f, core: ['glass', 'mansard', 'gable'], edge: ['gable', 'panel'], walls: PASTEL, roofs: RED, tall: 0.32, trees: 1, sights: [['sevenSister', 1, 0.02, -0.1, 0.14], ['castle', 3, -0.45, 0.2, 0.16]] }),
  budapest: S({ ground: 0x8c9272, lot: 0xb8b199, core: ['mansard', 'mansard', 'gable'], edge: ['terracotta', 'gable'], walls: CREAM, roofs: RED, tall: 0.14, water: 'river', trees: 1, sights: [['parliamentHu', 1, 0.02, 0.08, 0.17], ['castle', 2, -0.4, -0.45, 0.17]] }),
  alpine: S({ ground: GRASS, lot: 0xb2b494, core: ['gable', 'mansard'], edge: ['gable', 'cabin'], walls: [0x8a5a3c, 0xa87048, 0xf0e4cc], roofs: [0x7a4b3a, 0x5a4438, 0xa8472c], tall: 0.14, water: 'river', tree: 'pine', trees: 1.6, sights: [['mountains', 1, 0, -0.95, 0.22], ['spireChurch', 1, 0.05, 0.05, 0.12], ['castle', 4, -0.45, 0, 0.16]] }),
  lowCountries: S({ lay: 'rings', ground: 0x7f9a62, lot: 0xa9a48f, core: ['narrow', 'narrow', 'mansard'], edge: ['narrow', 'narrow', 'gable'], walls: [...BRICK, 0xe9dcc4, 0x4f5f58, 0xc98a5c], roofs: RED, tall: 0.12, water: 'river', trees: 1.1, sights: [['spireChurch', 1, 0.05, -0.1, 0.12], ['windmillNl', 1, -0.55, 0.62, 0.06], ['windmillNl', 3, 0.6, 0.66, 0.06]] }),
  brussels: S({ ground: 0x86907a, lot: 0xb0ab98, core: ['narrow', 'mansard', 'office'], edge: ['narrow', 'gable'], walls: [...BRICK, ...CREAM], roofs: RED, tall: 0.2, trees: 1, sights: [['atomium', 1, 0.32, 0.38, 0.11], ['gothic', 1, -0.15, -0.1, 0.13]] }),
  nordic: S({ ground: 0x86a070, lot: 0xb4b8a4, core: ['mansard', 'narrow', 'office'], edge: ['cabin', 'gable', 'narrow'], walls: NORD, roofs: [0x54606a, 0x8a4b3a], tall: 0.16, water: 'bay', tree: 'pine', trees: 1.6, sights: [['cityHallSe', 1, -0.1, 0.15, 0.13], ['spireChurch', 2, 0.35, -0.2, 0.12]] }),
  reykjavik: S({ ground: 0x8f9c7a, lot: 0xb8bfae, core: ['cabin', 'office'], edge: ['cabin'], walls: NORD, tall: 0.12, water: 'bay', tree: 'pine', trees: 0.3, sights: [['hallgrims', 1, 0, -0.05, 0.13], ['volcano', 2, -0.35, -0.8, 0.17]] }),
  // ---------- Mediterranean ----------
  rome: S({ ground: 0x9a9272, lot: 0xc0b394, core: ['terracotta', 'terracotta', 'mansard'], edge: ['terracotta'], walls: [0xe3b98a, 0xd99a6a, 0xecd2a4, 0xc97f56], tall: 0.12, water: 'river', trees: 0.9, sights: [['colosseum', 1, 0.2, 0.18, 0.13], ['peters', 1, -0.42, -0.1, 0.14], ['pisa', 3, 0.42, -0.42, 0.06]] }),
  barcelona: S({ lay: 'grid', ground: 0x8f8a74, lot: 0xbcae92, core: ['mansard', 'office', 'terracotta'], edge: ['terracotta', 'mansard'], walls: [0xe9cf9c, 0xe0b98a, 0xf0e0be, 0xd99f74], tall: 0.18, water: 'bay', tree: 'palm', trees: 0.8, sights: [['sagrada', 1, 0, 0, 0.13], ['colonialChurch', 4, -0.45, 0.2, 0.12]] }),
  lisbon: S({ ground: 0x9a9272, lot: 0xc0b394, core: ['terracotta', 'colour'], edge: ['terracotta', 'colour'], walls: [...PASTEL, ...WHITE], tall: 0.12, water: 'bay', trees: 0.8, sights: [['redBridge', 1, 0.1, 0.93, 0.05], ['belem', 1, -0.5, 0.42, 0.08], ['castle', 3, 0.1, -0.35, 0.16]] }),
  athens: S({ ground: 0xb0a583, lot: 0xd6ccb0, core: ['cube', 'office'], edge: ['cube'], walls: [0x3b78b8, 0x4a90c9, ...WHITE], tall: 0.08, water: 'bay', trees: 0.6, sights: [['parthenon', 1, 0, -0.15, 0.18], ['windmillNl', 3, 0.6, 0.35, 0.06]] }),
  adriatic: S({ ground: 0x8f9a6c, lot: 0xc0b89a, core: ['terracotta'], edge: ['terracotta', 'gable'], walls: CREAM, roofs: RED, tall: 0.12, water: 'bay', tree: 'pine', trees: 1, sights: [['spireChurch', 1, 0, 0, 0.12], ['castle', 2, -0.42, -0.3, 0.16]] }),
  istanbul: S({ ground: 0x8f8a74, lot: 0xb9af96, core: ['terracotta', 'office', 'terracotta'], edge: ['terracotta', 'colour'], walls: [...CREAM, ...PASTEL], tall: 0.24, water: 'bay', trees: 0.8, sights: [['hagia', 1, -0.15, 0.12, 0.15], ['blueMosque', 3, 0.42, -0.12, 0.15], ['galata', 2, 0.35, 0.42, 0.05]] }),
  // ---------- Middle East, North Africa ----------
  cairo: S({ ground: DUST, lot: 0xd0b283, core: ['adobe', 'office', 'adobe'], edge: ['adobe'], walls: SAND, tall: 0.24, tree: 'palm', trees: 0.5, sights: [['pyramids', 1, -0.3, 0.62, 0.22], ['mosque', 1, 0.15, -0.1, 0.12], ['cairoTower', 3, -0.35, -0.3, 0.06]] }),
  maghreb: S({ ground: DUST, lot: 0xdcc59a, core: ['adobe', 'cube', 'office'], edge: ['adobe', 'cube'], walls: [...WHITE, 0xd99a6a, 0xe0c79a], tall: 0.18, tree: 'palm', trees: 0.7, sights: [['mudMosqueTower', 1, 0, 0, 0.12], ['tent', 3, -0.4, 0.4, 0.08]] }),
  jerusalem: S({ ground: 0xb8a881, lot: 0xd9ccaf, core: ['adobe', 'office', 'glass'], edge: ['adobe'], walls: [0xe9dcc0, 0xdccba6, 0xf1e8d2], tall: 0.32, trees: 0.6, sights: [['goldDome', 1, -0.12, 0.18, 0.13], ['whiteCity', 2, 0.35, -0.25, 0.1]] }),
  levant: S({ ground: 0xb8a881, lot: 0xd9ccaf, core: ['adobe', 'office', 'terracotta'], edge: ['adobe', 'terracotta'], walls: [0xe9dcc0, 0xdccba6, 0xe6c79c], tall: 0.24, trees: 0.6, sights: [['mosque', 1, 0, 0.05, 0.12], ['castle', 3, -0.42, -0.25, 0.16]] }),
  petra: S({ ground: DUST, lot: 0xdcc59a, core: ['adobe', 'office'], edge: ['adobe', 'tent'], walls: [0xe9dcc0, 0xdccba6, 0xd99a6a], tall: 0.2, trees: 0.2, sights: [['petra', 1, 0, -0.4, 0.16], ['mosque', 2, 0.25, 0.25, 0.12]] }),
  dubai: S({ ground: 0xd6bd8c, lot: 0xe0cda2, core: ['glass', 'glass', 'office'], edge: ['adobe', 'glass', 'cube'], walls: [...SAND, ...WHITE], tall: 0.56, water: 'bay', tree: 'palm', trees: 0.9, sights: [['burjKhalifa', 1, 0, -0.1, 0.13], ['burjArab', 2, 0.52, 0.72, 0.08], ['mosque', 4, -0.45, 0.25, 0.12]] }),
  gulf: S({ ground: 0xd6bd8c, lot: 0xe0cda2, core: ['glass', 'office', 'glass'], edge: ['adobe', 'cube'], walls: [...SAND, ...WHITE], tall: 0.44, water: 'bay', tree: 'palm', trees: 0.7, sights: [['kuwaitTowers', 1, 0.3, 0.4, 0.11], ['mosque', 2, -0.3, 0.1, 0.12]] }),
  riyadh: S({ lay: 'grid', ground: 0xd0b07c, lot: 0xdcc494, core: ['glass', 'office', 'adobe'], edge: ['adobe'], walls: SAND, tall: 0.36, tree: 'palm', trees: 0.5, sights: [['kingdomCentre', 1, 0, -0.1, 0.09], ['faisaliah', 2, 0.35, 0.3, 0.08], ['mosque', 3, -0.4, 0.25, 0.12]] }),
  sanaa: S({ ground: 0xb89a6c, lot: 0xc9a878, core: ['adobe'], edge: ['adobe'], walls: MUD, tall: 0.1, trees: 0.2, sights: [['mudTowers', 1, 0, -0.05, 0.15], ['mosque', 2, 0.35, 0.4, 0.12]] }),
  tehran: S({ ground: 0xb09a72, lot: 0xc9b48c, core: ['office', 'adobe', 'glass'], edge: ['adobe', 'office'], walls: [...SAND, ...CONCRETE], tall: 0.28, trees: 0.7, sights: [['azadi', 1, 0, 0.35, 0.14], ['miladTower', 2, -0.35, -0.2, 0.07], ['registan', 4, 0.42, -0.3, 0.15], ['mountains', 1, 0.05, -1.05, 0.2]] }),
  baghdad: S({ ground: DUST, lot: 0xd0b283, core: ['adobe', 'office'], edge: ['adobe'], walls: SAND, tall: 0.18, water: 'river', tree: 'palm', trees: 0.8, sights: [['malwiya', 1, -0.25, -0.1, 0.1], ['ziggurat', 2, 0.35, -0.3, 0.16], ['mosque', 3, 0.2, 0.18, 0.12]] }),
  samarkand: S({ ground: 0xb8a272, lot: 0xccb584, core: ['adobe', 'office', 'panel'], edge: ['adobe', 'adobe'], walls: SAND, tall: 0.18, trees: 0.7, sights: [['registan', 1, 0, 0.05, 0.16], ['mosque', 3, -0.42, -0.25, 0.12]] }),
  astana: S({ ground: 0xa9a56c, lot: 0xbdb890, core: ['glass', 'panel', 'office'], edge: ['panel', 'yurt'], walls: PASTEL, tall: 0.32, trees: 0.4, sights: [['bayterek', 1, 0, 0.2, 0.08], ['tent', 2, -0.38, -0.2, 0.12], ['yurts', 1, 0.45, 0.55, 0.12]] }),
  kabul: S({ ground: 0xb09a72, lot: 0xc4a878, core: ['adobe'], edge: ['adobe', 'tent'], walls: MUD, tall: 0.08, trees: 0.2, sights: [['mosque', 1, 0, 0.1, 0.12], ['mountains', 1, 0, -1, 0.2]] }),
  baku: S({ ground: 0xb8a881, lot: 0xcfc09c, core: ['glass', 'adobe', 'office'], edge: ['adobe', 'terracotta'], walls: SAND, tall: 0.3, water: 'bay', trees: 0.5, sights: [['flameTowers', 1, -0.05, -0.15, 0.13], ['mosque', 3, 0.42, 0.15, 0.12]] }),
  caucasus: S({ ground: 0x8f9a6c, lot: 0xbab394, core: ['terracotta', 'gable'], edge: ['terracotta', 'gable'], walls: [0xd6b98c, 0xe0c79a, 0xc98a6a], roofs: RED, tall: 0.14, trees: 0.9, sights: [['coneChurch', 1, 0, 0.05, 0.1], ['mountains', 1, 0, -1, 0.2], ['castle', 3, -0.42, -0.2, 0.16]] }),
  // ---------- South Asia ----------
  delhi: S({ ground: 0xa89a72, lot: 0xc4b48c, core: ['office', 'adobe', 'colour'], edge: ['adobe', 'colour', 'shack'], walls: [...PASTEL, 0xd98a5f, 0xe9d6b0], tall: 0.26, trees: 0.9, sights: [['taj', 1, 0.12, 0.12, 0.19], ['indiaGate', 2, -0.45, 0.3, 0.09], ['gopuram', 4, -0.35, -0.35, 0.08]] }),
  kolkata: S({ ground: 0x8f9a68, lot: 0xbfb490, core: ['office', 'colour', 'adobe'], edge: ['colour', 'shack', 'adobe'], walls: [...PASTEL, 0xd98a5f, 0xe9d6b0], tall: 0.24, water: 'river', tree: 'palm', trees: 1.1, sights: [['howrah', 1, 0, 0.42, 0.05], ['gopuram', 1, -0.3, -0.1, 0.09], ['capitol', 3, 0.35, -0.3, 0.14]] }),
  dhaka: S({ ground: 0x7f9a62, lot: 0xb8b08c, core: ['colour', 'office'], edge: ['shack', 'bure', 'colour'], walls: PASTEL, tall: 0.2, water: 'river', tree: 'palm', trees: 1.4, sights: [['mosque', 1, 0, -0.05, 0.12]] }),
  lahore: S({ ground: 0xb09a72, lot: 0xc9b48c, core: ['adobe', 'office'], edge: ['adobe', 'shack'], walls: [...SAND, 0xc78e70], tall: 0.2, trees: 0.6, sights: [['badshahi', 1, 0, 0.12, 0.17], ['mosque', 4, -0.45, -0.25, 0.12]] }),
  colombo: S({ ground: 0x7f9a62, lot: 0xbdb48e, core: ['office', 'colour', 'glass'], edge: ['terracotta', 'bure'], walls: [...WHITE, ...PASTEL], tall: 0.26, water: 'bay', tree: 'palm', trees: 1.6, sights: [['lotusTower', 1, 0.2, -0.1, 0.07], ['stupa', 1, -0.3, 0.15, 0.1]] }),
  himalaya: S({ ground: 0x8f9a6c, lot: 0xb8ae8c, core: ['terracotta', 'tiled'], edge: ['tiled', 'terracotta'], walls: [0xb5714f, 0xe9dfca, 0xc98a6a], roofs: [0x7b4a34, 0x8c5a3c], tall: 0.1, trees: 0.8, sights: [['stupa', 1, 0.15, 0.2, 0.11], ['pagodaNp', 1, -0.32, 0, 0.1], ['mountains', 1, 0, -1, 0.24]] }),
  // ---------- Southeast Asia, Oceania ----------
  bangkok: S({ ground: 0x86946a, lot: 0xb4b092, core: ['glass', 'office', 'tube'], edge: ['tube', 'colour', 'tiled'], walls: PASTEL, roofs: [0xd5702f, 0x4d8a63], tall: 0.36, water: 'river', tree: 'palm', trees: 1.1, sights: [['watArun', 1, -0.15, 0.12, 0.12], ['thaiTemple', 1, 0.38, 0.05, 0.11], ['goldStupa', 3, 0.05, -0.45, 0.11]] }),
  yangon: S({ ground: 0x86946a, lot: 0xb4b092, core: ['colour', 'office', 'tiled'], edge: ['bure', 'tiled'], walls: PASTEL, roofs: [0xa8472c, 0x8c5a3c], tall: 0.18, tree: 'palm', trees: 1.4, sights: [['goldStupa', 1, 0, -0.02, 0.13], ['thaiTemple', 3, 0.42, 0.2, 0.11]] }),
  angkor: S({ ground: 0x86a060, lot: 0xb4b092, core: ['colour', 'tiled'], edge: ['bure', 'tiled'], walls: PASTEL, roofs: [0xc4623c, 0x8c5a3c], tall: 0.14, tree: 'palm', trees: 1.6, sights: [['angkor', 1, 0, 0.1, 0.19], ['goldStupa', 3, -0.42, -0.3, 0.11]] }),
  hanoi: S({ ground: 0x84946a, lot: 0xb0ae92, core: ['tube', 'glass', 'office'], edge: ['tube', 'tube', 'tiled'], walls: [...PASTEL, 0xf0d58a, 0x8cc084], roofs: [0xb5532f], tall: 0.3, water: 'river', trees: 1.1, sights: [['onePillar', 1, -0.3, 0.12, 0.08], ['landmark81', 2, 0.25, -0.15, 0.09], ['pagodaJp', 3, -0.35, -0.38, 0.1]] }),
  kualaLumpur: S({ ground: 0x7f9a62, lot: 0xb0b098, core: ['glass', 'office', 'glass'], edge: ['colour', 'tiled', 'office'], walls: PASTEL, roofs: [0xb5532f, 0x8c5a3c], tall: 0.4, tree: 'palm', trees: 1.3, sights: [['petronas', 1, 0, -0.05, 0.12], ['mosque', 2, -0.4, 0.32, 0.12]] }),
  brunei: S({ ground: 0x7f9a62, lot: 0xb8b494, core: ['colour', 'office'], edge: ['bure', 'colour'], walls: WHITE, tall: 0.14, water: 'bay', tree: 'palm', trees: 1.6, sights: [['goldMosque', 1, 0, 0.1, 0.15]] }),
  jakarta: S({ ground: 0x84946a, lot: 0xb4ac90, core: ['glass', 'office', 'terracotta'], edge: ['terracotta', 'shack', 'terracotta'], walls: [...WHITE, ...PASTEL], tall: 0.34, tree: 'palm', trees: 1.3, sights: [['monas', 1, 0, 0.12, 0.09], ['borobudur', 2, -0.4, 0.3, 0.16], ['mosque', 4, 0.42, -0.2, 0.12]] }),
  borneo: S({ ground: 0x6f9550, lot: 0xada882, core: ['colour', 'office'], edge: ['bure', 'bure', 'terracotta'], walls: [...WHITE, 0x9c7a4a], tall: 0.16, water: 'river', tree: 'palm', trees: 2, sights: [['mosque', 1, 0, 0, 0.12]] }),
  manila: S({ ground: 0x84946a, lot: 0xb4ac90, core: ['glass', 'office', 'colour'], edge: ['shack', 'colour', 'terracotta'], walls: PASTEL, tall: 0.34, water: 'bay', tree: 'palm', trees: 1.2, sights: [['colonialChurch', 1, -0.1, 0.15, 0.12]] }),
  pacific: S({ ground: 0x82a45c, lot: 0xdccb98, core: ['bure', 'colour'], edge: ['bure'], walls: [...WHITE, 0xc9a878], tall: 0.08, water: 'bay', tree: 'palm', trees: 2.2, sights: [['spiritHouse', 1, 0, 0, 0.1], ['volcano', 2, -0.3, -0.75, 0.17]] }),
  sydney: S({ lay: 'grid', ground: 0x838a70, lot: 0xb8b296, core: ['glass', 'office', 'glass'], edge: ['terracotta', 'brown', 'gable'], walls: [...CREAM, ...BRICK], roofs: RED, tall: 0.46, water: 'bay', trees: 1, sights: [['sydneyOpera', 1, 0.38, 0.62, 0.12], ['harbourBridge', 1, -0.3, 0.92, 0.05], ['skyTower', 3, -0.05, -0.1, 0.06]] }),
  outback: S({ lay: 'grid', ground: 0xb56a3c, lot: 0xc98a58, core: ['terracotta', 'office'], edge: ['gable', 'terracotta'], walls: CREAM, roofs: [0x8d99a3, 0xb5512f], tall: 0.12, tree: 'acacia', trees: 1, sights: [['uluru', 1, 0.1, -0.62, 0.15]] }),
  auckland: S({ ground: GRASS, lot: 0xb4b698, core: ['glass', 'office'], edge: ['gable', 'gable', 'cabin'], walls: [...WHITE, ...PASTEL], roofs: [0x8a4b3a, 0x54606a, 0xa8472c], tall: 0.32, water: 'bay', trees: 1.5, sights: [['skyTower', 1, 0, -0.05, 0.07], ['volcano', 1, -0.4, -0.7, 0.17]] }),
  // ---------- Africa ----------
  sahel: S({ ground: 0xc79f66, lot: 0xd6b27c, core: ['adobe'], edge: ['adobe', 'hut', 'tent'], walls: MUD, tall: 0.1, tree: 'acacia', trees: 0.5, sights: [['djenne', 1, 0, 0.05, 0.15]] }),
  westAfrica: S({ ground: 0x9a9460, lot: 0xc4ab78, core: ['office', 'colour', 'glass'], edge: ['shack', 'colour', 'hut'], walls: [...GAY, ...CREAM], tall: 0.28, tree: 'palm', trees: 1.2, sights: [['unityArch', 1, 0.05, 0.2, 0.08], ['mosque', 3, -0.4, -0.2, 0.12]] }),
  ivory: S({ ground: 0x8f9a5c, lot: 0xc4ab78, core: ['office', 'glass', 'colour'], edge: ['shack', 'hut', 'colour'], walls: CREAM, tall: 0.3, water: 'bay', tree: 'palm', trees: 1.4, sights: [['basilicaAf', 1, 0, 0.05, 0.14]] }),
  congo: S({ ground: 0x6f9550, lot: 0xb09468, core: ['office', 'colour'], edge: ['hut', 'shack', 'hut'], walls: [...GAY, 0xc99a6a], tall: 0.22, water: 'river', tree: 'palm', trees: 2, sights: [['unityArch', 1, 0, 0.05, 0.08], ['spireChurch', 3, -0.38, -0.2, 0.12]] }),
  eastAfrica: S({ ground: 0xa99a5a, lot: 0xc4a470, core: ['office', 'glass', 'colour'], edge: ['shack', 'hut', 'terracotta'], walls: [...CREAM, 0xd98a5f], tall: 0.28, tree: 'acacia', trees: 1.4, sights: [['kicc', 1, -0.02, -0.05, 0.1], ['rondavels', 1, 0.45, 0.5, 0.11]] }),
  ethiopia: S({ ground: 0xa99a5a, lot: 0xc4a470, core: ['office', 'colour'], edge: ['hut', 'adobe', 'hut'], walls: [...CREAM, 0xc78e70], tall: 0.2, tree: 'acacia', trees: 1, sights: [['axum', 1, 0, 0.1, 0.15], ['coneChurch', 3, -0.4, -0.2, 0.1]] }),
  nubia: S({ ground: 0xc9a066, lot: 0xd6b27c, core: ['adobe'], edge: ['adobe', 'hut'], walls: SAND, tall: 0.1, water: 'river', tree: 'palm', trees: 0.5, sights: [['meroe', 1, 0.2, -0.25, 0.15], ['mosque', 2, -0.35, 0.08, 0.12]] }),
  capeTown: S({ lay: 'grid', ground: 0x92986a, lot: 0xbcb294, core: ['glass', 'office', 'terracotta'], edge: ['gable', 'colour', 'shack'], walls: [...WHITE, ...GAY], roofs: [0x8a4b3a, 0x6a6f70], tall: 0.36, water: 'bay', trees: 0.9, sights: [['tableMountain', 1, 0, -0.95, 0.22], ['stadiumZa', 2, -0.45, 0.35, 0.11]] }),
  savanna: S({ ground: 0xaf9a5a, lot: 0xc4a470, core: ['office', 'colour'], edge: ['hut', 'hut', 'shack'], walls: [...CREAM, 0xc99a6a], tall: 0.2, tree: 'acacia', trees: 1.6, sights: [['rondavels', 1, 0.05, 0.12, 0.12], ['spireChurch', 3, -0.4, -0.2, 0.12]] }),
  madagascar: S({ ground: 0xb07a4a, lot: 0xc49a68, core: ['terracotta', 'office'], edge: ['terracotta', 'hut'], walls: [0xc98a5c, 0xe0b98a], tall: 0.14, tree: 'palm', trees: 0.9, sights: [['baobabs', 1, 0.3, 0.35, 0.13], ['colonialChurch', 2, -0.2, -0.1, 0.12]] }),
  // ---------- small outposts ----------
  outpost: S({ ground: 0x9aa886, lot: 0xb8bfa4, core: ['cabin'], edge: ['cabin'], walls: NORD, tall: 0.06, tree: 'pine', trees: 0.2, sights: [['lighthouse', 1, 0.45, 0.35, 0.05], ['spireChurch', 3, -0.1, -0.1, 0.12]] }),
} satisfies Record<string, CityStyle>;
export type StyleId = keyof typeof STYLES;

/** Style of each country; the rest of the key's neighbours follow the same one. */
const BY_COUNTRY: Record<string, StyleId> = {};
const group = (style: StyleId, names: string) => { for (const n of names.split(', ')) BY_COUNTRY[n] = style; };
group('america', 'USA'); group('canada', 'Canada'); group('mexico', 'Mexico'); group('cuba', 'Cuba');
group('caribbean', 'Haiti, Dominican Rep., Bahamas, Puerto Rico, Jamaica, Panama, Costa Rica, Nicaragua, Honduras, El Salvador, Guatemala, Belize, Guyana, Suriname');
group('andes', 'Bolivia, Colombia, Ecuador, Venezuela'); group('peru', 'Peru'); group('brazil', 'Brazil'); group('argentina', 'Argentina, Uruguay, Paraguay'); group('chile', 'Chile');
group('seoul', 'South Korea'); group('pyongyang', 'North Korea'); group('tokyo', 'Japan'); group('china', 'China'); group('taipei', 'Taiwan'); group('steppe', 'Mongolia');
group('russia', 'Russia'); group('kyiv', 'Ukraine, Belarus, Moldova'); group('balkan', 'Serbia, Bulgaria, Macedonia, Montenegro, Kosovo, Albania, Bosnia'); group('bucharest', 'Romania');
group('london', 'UK'); group('dublin', 'Ireland'); group('paris', 'France'); group('berlin', 'Germany'); group('warsaw', 'Poland'); group('budapest', 'Hungary'); group('alpine', 'Switzerland, Austria, Slovenia');
group('centralEurope', 'Czechia, Slovakia, Lithuania, Latvia, Estonia'); group('lowCountries', 'Netherlands, Denmark'); group('brussels', 'Belgium'); group('nordic', 'Norway, Sweden, Finland'); group('reykjavik', 'Iceland');
group('rome', 'Italy'); group('barcelona', 'Spain'); group('lisbon', 'Portugal'); group('athens', 'Greece'); group('adriatic', 'Croatia'); group('istanbul', 'Turkey');
group('cairo', 'Egypt'); group('maghreb', 'Morocco, Algeria, Tunisia, Libya, W. Sahara'); group('jerusalem', 'Israel'); group('levant', 'Lebanon, Syria'); group('petra', 'Jordan'); group('dubai', 'United Arab Emirates'); group('gulf', 'Qatar, Kuwait, Oman');
group('riyadh', 'Saudi Arabia'); group('sanaa', 'Yemen'); group('tehran', 'Iran'); group('baghdad', 'Iraq'); group('samarkand', 'Uzbekistan, Turkmenistan, Tajikistan, Kyrgyzstan'); group('astana', 'Kazakhstan'); group('kabul', 'Afghanistan'); group('baku', 'Azerbaijan'); group('caucasus', 'Georgia, Armenia');
group('delhi', 'India'); group('dhaka', 'Bangladesh'); group('lahore', 'Pakistan'); group('colombo', 'Sri Lanka'); group('himalaya', 'Nepal, Bhutan');
group('bangkok', 'Thailand'); group('yangon', 'Myanmar'); group('angkor', 'Cambodia'); group('hanoi', 'Vietnam'); group('kualaLumpur', 'Malaysia'); group('brunei', 'Brunei'); group('jakarta', 'Indonesia'); group('manila', 'Philippines'); group('pacific', 'Fiji, Papua New Guinea, Solomon Is., New Caledonia, East Timor');
group('yangon', 'Laos, Myanmar'); group('sydney', 'Australia'); group('auckland', 'New Zealand');
group('sahel', 'Mali, Mauritania, Niger, Burkina Faso, Chad, Senegal, Gambia'); group('westAfrica', 'Nigeria, Ghana, Togo, Benin, Guinea, Guinea-Bissau, Sierra Leone, Liberia'); group('ivory', 'Ivory Coast'); group('congo', 'DR Congo, Congo, Gabon, Eq. Guinea, Cameroon, C. African Rep., Angola');
group('eastAfrica', 'Kenya, Tanzania, Uganda, Rwanda, Burundi, Somalia, Somaliland, Djibouti'); group('ethiopia', 'Ethiopia, Eritrea'); group('nubia', 'Sudan'); group('savanna', 'South Sudan, Zambia, Malawi, Mozambique, Zimbabwe, Botswana, Namibia, eSwatini, Lesotho'); group('capeTown', 'South Africa'); group('madagascar', 'Madagascar');
group('arctic', 'Greenland'); group('outpost', 'Falklands, Kerguelen');

const BY_REGION: Record<string, StyleId> = {
  'New York': 'newYork', California: 'california', Hawaii: 'hawaii', Alaska: 'arctic', 'Western Alaska': 'arctic', 'St. Lawrence Island': 'arctic', Iowa: 'midwest', Kentucky: 'midwest',
  Quebec: 'quebec', 'New Brunswick': 'quebec', Labrador: 'arctic', Newfoundland: 'nordic', 'Northwest Territories': 'arctic', Yukon: 'arctic', Nunavut: 'arctic', 'Banks Island': 'arctic', 'Victoria Island': 'arctic', 'Melville Island': 'arctic', 'Prince of Wales Island': 'arctic', 'Devon Island': 'arctic', 'Somerset Island': 'arctic', 'Baffin Island': 'arctic', 'Ellesmere Island': 'arctic', 'Southampton Island': 'arctic',
  'Tierra del Fuego': 'patagonia', Magallanes: 'patagonia', 'French Guiana': 'caribbean', Hokkaido: 'sapporo',
  Shanghai: 'shanghai', Beijing: 'beijing', Heilongjiang: 'harbin', Tibet: 'tibet', Xinjiang: 'samarkand', 'West Bengal': 'kolkata',
  Moscow: 'moscow', Kaliningrad: 'centralEurope', Chukotka: 'siberia', Mirny: 'siberia', Oymyakon: 'siberia', Norilsk: 'siberia', Yakutsk: 'siberia', Yamal: 'siberia', Evenkia: 'siberia', Magadan: 'siberia', Kamchatka: 'siberia', 'Novaya Zemlya': 'arctic', 'New Siberian Islands': 'arctic', Svalbard: 'arctic',
  Kalimantan: 'borneo', Sulawesi: 'borneo', Papua: 'pacific', Sarawak: 'borneo', 'Northern Territory': 'outback', 'South Australia': 'outback', 'Western Australia': 'outback',
};
/** The style of a territory by its map name ("USA — New York"). */
export function styleOf(name: string): StyleId {
  const [country, part] = name.split(' — ');
  return (part && BY_REGION[part]) || BY_COUNTRY[country] || 'balkan';
}
export const hasStyle = (name: string) => { const [c, p] = name.split(' — '); return !!((p && BY_REGION[p]) || BY_COUNTRY[c]); };
