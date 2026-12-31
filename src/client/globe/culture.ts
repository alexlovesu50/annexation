// The cultural centers of a territory: one site that grows by a building with every center. The museum is a sculpted
// model (public/assets/structures/museum); the others are made of simple solids like the landmarks, about 1 unit wide,
// front towards +Z.
import * as THREE from 'three';
import type { HallKind } from '../culture';
import { realStructure } from './assets';
import { archway, around, erect, type Kit } from './landmarks';
import { piece, plot } from './look';

/** Playhouse: a columned front with a lit canopy, a mansard roof and the stage tower behind. */
function theatre(k: Kit) {
  k.box('stone', 0.92, 0.03, 0.74); k.box('sand', 0.74, 0.3, 0.5, 0, 0.03, -0.06); k.box('pale', 0.78, 0.022, 0.54, 0, 0.33, -0.06);
  // mansard with round windows
  k.add('roof', new THREE.CylinderGeometry(0.5, 0.6, 0.1, 4).rotateY(Math.PI / 4), [0, 0.402, -0.06], [0, 0, 0], [0.88, 1, 0.6]); k.box('pale', 0.6, 0.014, 0.41, 0, 0.452, -0.06);
  for (const x of [-0.24, 0, 0.24]) { k.box('pale', 0.07, 0.075, 0.03, x, 0.355, 0.19); k.add('dark', new THREE.CylinderGeometry(0.022, 0.022, 0.006, 14), [x, 0.395, 0.207], [Math.PI / 2, 0, 0]); }
  // stage tower
  k.box('brick', 0.36, 0.56, 0.2, 0, 0.03, -0.22); k.box('pale', 0.39, 0.022, 0.23, 0, 0.59, -0.22); k.box('roof', 0.3, 0.03, 0.15, 0, 0.612, -0.22);
  // the front: arched doors, columns above, a pediment
  k.slab('pale', [[-0.24, 0], [-0.24, 0.33], [0.24, 0.33], [0.24, 0]], 0.05, 0.19, [archway(-0.15, 0.09, 0.09), archway(0, 0.09, 0.09), archway(0.15, 0.09, 0.09)]);
  k.box('win', 0.44, 0.17, 0.012, 0, 0.03, 0.186);
  for (const x of [-0.15, 0, 0.15]) k.box('own', 0.05, 0.1, 0.008, x, 0.21, 0.244);
  for (let i = 0; i < 4; i++) { const x = -0.225 + i * 0.15; k.cyl('pale', 0.016, 0.014, 0.13, x, 0.195, 0.265, 12); k.box('pale', 0.042, 0.012, 0.042, x, 0.325, 0.265); }
  k.box('pale', 0.52, 0.03, 0.12, 0, 0.337, 0.23); k.slab('pale', [[-0.26, 0], [0.26, 0], [0, 0.1]].map(([x, y]) => [x, y + 0.367] as [number, number]), 0.11, 0.175); k.ball('gold', 0.018, 0, 0.475, 0.28);
  // canopy with bulbs, steps, side windows
  k.box('red', 0.48, 0.028, 0.13, 0, 0.165, 0.3); k.box('gold', 0.49, 0.008, 0.14, 0, 0.193, 0.3); for (let i = 0; i < 12; i++) k.ball('clock', 0.0085, -0.22 + i * 0.04, 0.178, 0.369);
  for (let i = 0; i < 3; i++) k.box('stone', 0.5 - i * 0.03, 0.013, 0.13 - i * 0.03, 0, 0.03 + i * 0.013, 0.29 - i * 0.012);
  for (const s of [-1, 1]) { for (const z of [-0.2, -0.06, 0.08]) { k.box('win', 0.006, 0.13, 0.055, s * 0.371, 0.13, z); k.box('pale', 0.014, 0.012, 0.075, s * 0.373, 0.262, z); } k.box('win', 0.06, 0.13, 0.006, s * 0.305, 0.13, 0.191); }
}
/** Library: tall windows between pilasters and a glass-ringed reading room under a copper dome. */
function library(k: Kit) {
  k.box('stone', 0.98, 0.03, 0.72); k.box('stone', 0.86, 0.02, 0.56, 0, 0.03, -0.05); k.box('pale', 0.82, 0.25, 0.48, 0, 0.05, -0.06);
  k.box('stone', 0.87, 0.024, 0.53, 0, 0.3, -0.06); k.box('pale', 0.8, 0.03, 0.46, 0, 0.324, -0.06); k.box('roof', 0.76, 0.008, 0.42, 0, 0.35, -0.06);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const x = s * (0.165 + i * 0.066); k.box('win', 0.034, 0.165, 0.006, x, 0.09, 0.181); k.box('stone', 0.014, 0.24, 0.018, x + s * 0.033, 0.05, 0.186); k.box('win', 0.034, 0.165, 0.006, x, 0.09, -0.301);
    if (i < 3) { k.box('win', 0.006, 0.165, 0.045, s * 0.411, 0.09, -0.2 + i * 0.13); k.box('stone', 0.018, 0.24, 0.016, s * 0.414, 0.05, -0.135 + i * 0.13); }
  }
  // the porch, with steps and two lions
  for (let i = 0; i < 4; i++) k.box('stone', 0.34, 0.014, 0.2 - i * 0.034, 0, 0.03 + i * 0.014, 0.28 - i * 0.017);
  for (const x of [-0.11, -0.037, 0.037, 0.11]) { k.cyl('pale', 0.018, 0.015, 0.2, x, 0.086, 0.235, 14); k.box('pale', 0.044, 0.012, 0.044, x, 0.284, 0.235); }
  k.box('win', 0.07, 0.15, 0.008, 0, 0.05, 0.182); k.box('pale', 0.3, 0.036, 0.11, 0, 0.296, 0.215); k.slab('pale', [[-0.155, 0.332], [0.155, 0.332], [0, 0.4]], 0.105, 0.165);
  for (const x of [-0.21, 0.21]) { k.box('stone', 0.05, 0.05, 0.12, x, 0.03, 0.29); k.ball('stone', 0.021, x, 0.1, 0.285, [0.85, 0.9, 1.9]); k.ball('stone', 0.02, x, 0.122, 0.325); }
  // the reading room
  k.cyl('pale', 0.205, 0.2, 0.05, 0, 0.35, -0.06, 32); k.cyl('glass', 0.18, 0.18, 0.07, 0, 0.4, -0.06, 32); around(16, (a) => k.box('pale', 0.012, 0.07, 0.012, Math.cos(a) * 0.184, 0.4, -0.06 + Math.sin(a) * 0.184, -a)); k.cyl('pale', 0.2, 0.2, 0.016, 0, 0.47, -0.06, 32);
  k.dome('copper', 0.19, 0, 0.486, -0.06, 0.72); around(12, (a) => { for (let i = 0; i < 5; i++) { const f = (t: number): [number, number, number] => [Math.cos(a) * 0.192 * Math.cos(t), 0.486 + Math.sin(t) * 0.139, -0.06 + Math.sin(a) * 0.192 * Math.cos(t)]; k.bar('pale', f((i * Math.PI) / 10), f(((i + 1) * Math.PI) / 10), 0.007); } });
  k.cyl('pale', 0.034, 0.03, 0.04, 0, 0.62, -0.06, 10); k.dome('gold', 0.032, 0, 0.66, -0.06, 1.1);
  for (const x of [-0.36, 0.36]) { k.bar('steel', [x, 0.33, 0.14], [x, 0.52, 0.14], 0.009); k.box('own', 0.09, 0.055, 0.005, x + 0.047, 0.455, 0.14); }
}
/** Art gallery: white boxes set across each other, a glazed corner, roof lights in rows and a sculpture in front. */
function gallery(k: Kit) {
  k.box('stone', 0.98, 0.024, 0.74); k.box('water', 0.34, 0.006, 0.14, -0.28, 0.022, 0.26);
  k.box('glass', 0.62, 0.15, 0.4, 0.06, 0.024, -0.08); for (let i = 0; i < 9; i++) k.box('steel', 0.007, 0.15, 0.007, -0.23 + i * 0.0725, 0.024, 0.122);
  k.box('pale', 0.3, 0.3, 0.46, -0.27, 0.024, -0.12); k.box('lamp', 0.2, 0.012, 0.006, -0.27, 0.26, 0.111); k.box('own', 0.09, 0.2, 0.006, -0.34, 0.05, 0.112);
  // the upper hall, reaching out over the entrance
  k.box('pale', 0.66, 0.17, 0.34, 0.12, 0.174, 0.02); k.box('win', 0.5, 0.07, 0.006, 0.14, 0.215, 0.191); k.box('steel', 0.5, 0.005, 0.01, 0.14, 0.25, 0.194);
  for (let i = 0; i < 6; i++) { const x = -0.14 + i * 0.1; k.slab('pale', [[x, 0.344], [x + 0.085, 0.344], [x, 0.405]], 0.28, -0.12); k.add('glass', new THREE.BoxGeometry(0.004, 0.05, 0.26), [x - 0.003, 0.374, 0.02]); }
  k.box('steel', 0.24, 0.05, 0.34, -0.27, 0.324, -0.12); for (let i = 0; i < 4; i++) k.box('glass', 0.2, 0.012, 0.05, -0.27, 0.372, -0.24 + i * 0.08);
  for (const x of [0.12, 0.4]) k.box('steel', 0.012, 0.15, 0.012, x, 0.024, 0.18);
  // red ring and a bent steel bar on the forecourt
  k.box('dark', 0.1, 0.02, 0.07, 0.26, 0.024, 0.29); k.ring('red', 0.055, 0.014, [0.26, 0.108, 0.29], [0, 0.5, 0], 28);
  k.bar('steel', [-0.02, 0.024, 0.3], [0.03, 0.13, 0.3], 0.016, 6); k.bar('steel', [0.03, 0.13, 0.3], [0.08, 0.05, 0.3], 0.016, 6); k.bar('steel', [0.08, 0.05, 0.3], [0.1, 0.16, 0.3], 0.016, 6);
}
/** Concert hall: an oval of tall fins over a glass foyer, under a roof that sweeps up towards the front. */
function concertHall(k: Kit) {
  const S: [number, number, number] = [1.3, 1, 1], N = 56, at = (a: number, r: number): [number, number] => [Math.cos(a) * r * 1.3, Math.sin(a) * r];
  const rise = (a: number) => 0.3 + 0.075 * Math.sin(a) + 0.025 * Math.cos(2 * a);   // height of the eave
  k.add('stone', new THREE.CylinderGeometry(0.37, 0.37, 0.024, 48), [0, 0.012, 0], [0, 0, 0], S); k.add('pale', new THREE.CylinderGeometry(0.33, 0.33, 0.02, 48), [0, 0.034, 0], [0, 0, 0], S);
  k.add('glass', new THREE.CylinderGeometry(0.27, 0.27, 0.1, 48), [0, 0.09, 0], [0, 0, 0], S); k.add('sand', new THREE.CylinderGeometry(0.275, 0.265, 0.13, 48), [0, 0.2, 0], [0, 0, 0], S);
  around(N, (a, i) => { const [x, z] = at(a, 0.3), [x1, z1] = at(a, 0.285); k.bar(i % 2 ? 'pale' : 'sand', [x1, 0.044, z1], [x, rise(a), z], 0.017, 4); });
  // the roof: one skin from the eave to a low crown
  const skin = (f: 'copper' | 'pale', r0: number, dy: number) => {
    const p: number[] = [], P = (a: number, t: number) => { const [x, z] = at(a, r0 * (1 - t)); return [x, rise(a) * (1 - t) + 0.385 * t + 0.05 * Math.sin(t * Math.PI) + dy, z]; };
    for (let i = 0; i < N; i++) for (let j = 0; j < 6; j++) { const a = (i * 2 * Math.PI) / N, b = ((i + 1) * 2 * Math.PI) / N, t = j / 6, u = (j + 1) / 6; p.push(...P(a, t), ...P(b, u), ...P(b, t), ...P(a, t), ...P(a, u), ...P(b, u)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); g.deleteAttribute('uv'); k.add(f, g);
  };
  skin('copper', 0.325, 0.012); around(N, (a) => { const b = a + (2 * Math.PI) / N, [x, z] = at(a, 0.325), [x1, z1] = at(b, 0.325); k.bar('pale', [x, rise(a) + 0.008, z], [x1, rise(b) + 0.008, z1], 0.02, 4); });
  k.add('own', new THREE.CylinderGeometry(0.272, 0.272, 0.016, 48), [0, 0.143, 0], [0, 0, 0], S);
  // way in: steps, a thin canopy, two masts
  k.box('stone', 0.26, 0.016, 0.1, 0, 0, 0.38); k.box('stone', 0.22, 0.03, 0.08, 0, 0, 0.36); k.box('win', 0.13, 0.07, 0.01, 0, 0.044, 0.272); k.box('pale', 0.22, 0.012, 0.12, 0, 0.122, 0.31);
  for (const x of [-0.095, 0.095]) k.cyl('steel', 0.005, 0.005, 0.1, x, 0.024, 0.36, 6);
}

const DRAW: Record<Exclude<HallKind, 'museum'>, (k: Kit) => void> = { theatre, library, gallery, concert_hall: concertHall };
/** One building by itself, about 1 unit wide; null while the museum's model is still on its way. */
export const hall = (kind: HallKind, color: string): THREE.Object3D | null => (kind === 'museum' ? realStructure('museum', color, 1) : erect('hall:' + kind, DRAW[kind], color).model);
/** Where they stand on the shared site, how large, and the radius of the site. */
const SITES: { r: number; k: number; at: [number, number][] }[] = [
  { r: 0.6, k: 1, at: [[0, 0]] }, { r: 0.72, k: 0.68, at: [[-0.35, -0.04], [0.35, -0.04]] }, { r: 0.8, k: 0.6, at: [[0, -0.36], [-0.36, 0.18], [0.36, 0.18]] },
];
export function culturalQuarter(kinds: HallKind[], color: string) {
  const g = new THREE.Group(), n = Math.min(kinds.length, SITES.length), site = SITES[n - 1];
  g.add(piece('plot:culture' + n, color, (q) => {
    plot(q, site.r, 0xbdb8a8); q.folk = 1.9;
    const lead = SITES[n - 1].at, size = SITES[n - 1].k;
    for (const [x, z] of lead) {
      const f = z + 0.47 * size; q.crowd(x, z + 0.4 * size, 0.13 * size, 5, [[x - 0.05, f - 0.05, Math.PI], [x + 0.06, f - 0.04, Math.PI], [x + 0.12 * size, f, 2.4]]);
      for (const s of [-1, 1]) { q.prop('lamp', x + s * 0.2 * size, f, s > 0 ? -1.57 : 1.57, 2.1).prop('bench', x + s * 0.3 * size, f - 0.01, Math.PI, 1.9).prop('tree', x + s * 0.42 * size, f - 0.02, 0, 1.9); q.prop('hedge', x + s * 0.36 * size, z + 0.4 * size, 0, 2.1); }
      q.prop('car', x + 0.5 * size, z + 0.1, Math.PI / 2, 1.7);
    }
    if (n > 1) for (const [x, z] of n === 2 ? [[0, 0.42], [-0.12, 0.44], [0.12, 0.44], [0, -0.42], [-0.13, -0.42], [0.13, -0.42]] : [[-0.42, -0.3], [-0.5, -0.2], [0.42, -0.3], [0.5, -0.2], [0, 0.42], [-0.05, 0.5], [0.06, 0.5]]) q.tree('round', x, z, 1.2);
  }));
  kinds.slice(0, n).forEach((kind, i) => {
    const m = hall(kind, color); if (!m) return;
    const on = new THREE.Group(); on.add(m); on.scale.setScalar(site.k); on.position.set(site.at[i][0], 0.008, site.at[i][1]); g.add(on);
  });
  return g;
}
