// Realistic paint for the sculpted unit and structure models. Each model arrives as one grey mesh with no
// textures, so its triangles are sorted into parts by where they sit and which way they face — running gear,
// hull, deck, glass, gun metal, solar cells — and each part gets its own material. Only a small marking
// (turret roof, tail fin, mast top, cap) carries the full national colour; the body takes a light wash of it.
import * as THREE from 'three';

export type Part = 'body' | 'team' | 'rubber' | 'track' | 'gun' | 'glass' | 'deck' | 'hull' | 'antifoul' | 'boot'
  | 'super' | 'white' | 'solar' | 'gold' | 'helmet' | 'boots' | 'under' | 'nozzle' | 'ground' | 'stone' | 'slate' | 'brick' | 'shell';

/** Base finish per part; `wash` is how much of the owner's colour the part takes (team = all of it). */
const FINISH: Record<Part, { color: number; rough: number; metal: number; wash: number }> = {
  body: { color: 0x596043, rough: 0.7, metal: 0.25, wash: 0.1 },     // olive drab, lightly washed
  team: { color: 0xffffff, rough: 0.5, metal: 0.2, wash: 1 },
  rubber: { color: 0x1b1c1e, rough: 0.95, metal: 0, wash: 0 },
  track: { color: 0x3a3936, rough: 0.6, metal: 0.65, wash: 0 },
  gun: { color: 0x2c2f33, rough: 0.45, metal: 0.7, wash: 0 },
  glass: { color: 0x1a3350, rough: 0.08, metal: 0.85, wash: 0 },
  deck: { color: 0x4b5057, rough: 0.85, metal: 0.15, wash: 0.08 },
  hull: { color: 0x7f8891, rough: 0.6, metal: 0.35, wash: 0.14 },     // haze grey
  antifoul: { color: 0x7a2b25, rough: 0.8, metal: 0.1, wash: 0 },
  boot: { color: 0x17181a, rough: 0.7, metal: 0.2, wash: 0 },
  super: { color: 0x9aa2ab, rough: 0.55, metal: 0.35, wash: 0.1 },
  white: { color: 0xe9ecef, rough: 0.45, metal: 0.15, wash: 0 },
  solar: { color: 0x1a2a52, rough: 0.2, metal: 0.7, wash: 0 },
  gold: { color: 0xc8a13a, rough: 0.35, metal: 0.9, wash: 0 },
  helmet: { color: 0x434a31, rough: 0.75, metal: 0.15, wash: 0.05 },
  boots: { color: 0x2b241f, rough: 0.85, metal: 0.05, wash: 0 },
  under: { color: 0xaab2bb, rough: 0.55, metal: 0.4, wash: 0.05 },
  nozzle: { color: 0x2a2b2e, rough: 0.5, metal: 0.8, wash: 0 },
  ground: { color: 0x6d7366, rough: 0.95, metal: 0, wash: 0 },
  stone: { color: 0xd8ccb4, rough: 0.85, metal: 0, wash: 0 },
  slate: { color: 0x5d6b73, rough: 0.7, metal: 0.15, wash: 0 },
  brick: { color: 0xa97457, rough: 0.9, metal: 0, wash: 0 },
  shell: { color: 0xf6f3ea, rough: 0.35, metal: 0.05, wash: 0 },
};
const PARTS = Object.keys(FINISH) as Part[];

/** Where a triangle sits in the model: u along the length (0 rear … 1 front, +X), h height (0 … 1),
 *  w distance from the centre line (0 … 1), and its face normal. */
interface Tri { u: number; h: number; w: number; n: THREE.Vector3 }
type Rule = (t: Tri) => Part;

const vehicle = (gear: 'track' | 'rubber', bodyColor?: Part): Rule => (t) => {
  if (t.h < 0.1 || (t.h < 0.3 && t.w > 0.6)) return gear;
  if (t.u > 0.8 && t.h > 0.45 && t.w < 0.25) return 'gun';
  if (t.n.y > 0.8 && t.h > 0.72) return 'team';
  return bodyColor ?? 'body';
};
const ship = (deck: Part = 'deck', hull: Part = 'hull'): Rule => (t) => {
  if (t.h < 0.07) return 'antifoul';
  if (t.h < 0.11) return 'boot';
  if (t.h > 0.78 && t.n.y > 0.4) return 'team';
  if (t.n.y > 0.75 && t.h < 0.5) return deck;
  return t.h > 0.4 ? 'super' : hull;
};
const RULES: Record<string, Rule> = {
  tank: vehicle('track'),
  artillery: vehicle('track'),
  aaa: vehicle('track'),
  sam: vehicle('rubber'),
  mech: vehicle('rubber'),
  mrbm_launcher: (t) => (t.h < 0.2 && t.w > 0.45) || t.h < 0.08 ? 'rubber' : t.h > 0.5 ? 'white' : t.n.y > 0.85 && t.h > 0.4 ? 'team' : 'body',
  destroyer: ship(), cruiser: ship(), battleship: ship(), transport: ship('deck', 'hull'),
  carrier: (t) => (t.h < 0.07 ? 'antifoul' : t.h < 0.11 ? 'boot' : t.n.y > 0.8 && t.h < 0.55 ? 'deck' : t.h > 0.8 && t.n.y > 0.4 ? 'team' : t.h > 0.45 ? 'super' : 'hull'),
  submarine: (t) => (t.h < 0.12 ? 'antifoul' : t.h > 0.7 && t.n.y > 0.5 ? 'team' : 'boot'),
  fighter: (t) => {
    if (t.u < 0.05) return 'nozzle';
    if (t.u > 0.58 && t.u < 0.85 && t.h > 0.55 && t.w < 0.16) return 'glass';
    if ((t.u < 0.25 && t.h > 0.5 && t.w < 0.4) || t.w > 0.9) return 'team';
    return t.n.y < -0.5 ? 'under' : 'super';
  },
  bomber: (t) => {
    if (t.u > 0.85 && t.h > 0.45 && t.w < 0.12) return 'glass';
    if (t.u < 0.18 && t.h > 0.5 && t.w < 0.35) return 'team';
    if (t.w > 0.2 && t.w < 0.45 && t.h < 0.45 && Math.abs(t.n.y) < 0.6) return 'nozzle';   // engine pods
    return t.n.y < -0.5 ? 'under' : 'hull';
  },
  infantry: (t) => (t.h < 0.1 ? 'boots' : t.h > 0.86 ? 'helmet' : 'body'),
  general: (t) => (t.h < 0.1 ? 'boots' : t.h > 0.9 ? 'team' : 'body'),
  renewables: (t) => (t.h > 0.3 ? 'white' : t.n.y > 0.7 && t.h > 0.03 ? 'solar' : 'ground'),
  radar: (t) => (t.h > 0.47 ? 'white' : t.h > 0.3 && t.h < 0.36 ? 'team' : 'super'),
  museum: (t) => (t.h > 0.66 ? 'team' : t.n.y > 0.55 && t.h > 0.4 ? 'slate' : 'stone'),
  opera: (t) => (t.h > 0.24 ? 'shell' : t.n.y > 0.8 ? 'stone' : t.h > 0.12 ? 'glass' : 'brick'),
  satellite: (t) => (t.w > 0.42 ? 'solar' : 'gold'),
};

/** Sort each mesh's triangles into parts and give it one material per part (named "part:<id>"). */
export function paintParts(root: THREE.Object3D, id: string) {
  const rule = RULES[id];
  if (!rule) return root;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3()), min = box.min;
  const cz = (box.min.z + box.max.z) / 2;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    let g = m.geometry as THREE.BufferGeometry;
    if (!g.index) { g = g.clone(); g.setIndex([...Array(g.attributes.position.count).keys()]); }
    const pos = g.attributes.position, idx = g.index!.array;
    const byPart = new Map<Part, number[]>();
    for (let t = 0; t < idx.length; t += 3) {
      a.fromBufferAttribute(pos, idx[t]).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(pos, idx[t + 1]).applyMatrix4(m.matrixWorld);
      c.fromBufferAttribute(pos, idx[t + 2]).applyMatrix4(m.matrixWorld);
      const n = e1.subVectors(b, a).cross(e2.subVectors(c, a)).normalize();
      const x = (a.x + b.x + c.x) / 3, y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3;
      const part = rule({ u: (x - min.x) / (size.x || 1), h: (y - min.y) / (size.y || 1), w: Math.abs(z - cz) / ((size.z || 1) / 2), n: n.clone() });
      let l = byPart.get(part);
      if (!l) byPart.set(part, (l = []));
      l.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    const out = g.clone();
    const index: number[] = [];
    const mats: THREE.Material[] = [];
    out.clearGroups();
    for (const part of PARTS) {
      const l = byPart.get(part);
      if (!l?.length) continue;
      out.addGroup(index.length, l.length, mats.length);
      for (const v of l) index.push(v);
      mats.push(partMat(part));
    }
    out.setIndex(index);
    m.geometry = out;
    m.material = mats;
  });
  return root;
}

const base = new Map<Part, THREE.MeshStandardMaterial>();
function partMat(part: Part) {
  let m = base.get(part);
  if (!m) {
    const f = FINISH[part];
    m = new THREE.MeshStandardMaterial({ color: f.color, roughness: f.rough, metalness: f.metal });
    m.name = part === 'team' ? 'part:team TeamColor' : `part:${part}`;
    m.userData.wash = f.wash;
    base.set(part, m);
  }
  return m;
}
