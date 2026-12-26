// Paint for the sculpted unit and structure models. Each arrives as one grey mesh with no textures, so its triangles
// are sorted into parts by where they sit and which way they face (running gear, hull, deck, glass, gun metal), and
// each part takes a colour from the shared palette (look.ts) with the shade of its corners baked in. A marking
// (turret roof, tail fin, mast top, cap) is painted in the owner's colour.
import * as THREE from 'three';
import { miniBody, occlusion, teamPaint } from './look';

export type Part = 'body' | 'team' | 'rubber' | 'track' | 'gun' | 'glass' | 'deck' | 'hull' | 'antifoul' | 'boot'
  | 'super' | 'white' | 'solar' | 'gold' | 'helmet' | 'boots' | 'under' | 'nozzle' | 'stone' | 'slate' | 'brick' | 'shell' | 'cloth' | 'skin';

/** Colour, roughness and how metallic: service paint, bare steel, rubber, glass. */
const PAINT: Record<Part, [number, number, number]> = {
  body: [0x6b7050, 0.62, 0.35], team: [0xffffff, 0.5, 0.35], rubber: [0x2a2b2c, 0.92, 0], track: [0x4a4744, 0.55, 0.75], gun: [0x555b5f, 0.38, 0.85], glass: [0x22333d, 0.07, 0.7],
  deck: [0x666a69, 0.85, 0.15], hull: [0x8b979f, 0.45, 0.55], antifoul: [0x6d3027, 0.7, 0.2], boot: [0x24282c, 0.5, 0.4], super: [0x9aa5ac, 0.42, 0.6], white: [0xb9bdb6, 0.5, 0.35],
  solar: [0x1d2f5c, 0.15, 0.7], gold: [0xd0a548, 0.28, 0.95], helmet: [0x4f5638, 0.8, 0.05], boots: [0x3a2f26, 0.85, 0], under: [0xa3adb3, 0.42, 0.55], nozzle: [0x4a4642, 0.32, 0.95],
  stone: [0xc9c0ab, 0.9, 0], slate: [0x5e6972, 0.7, 0.05], brick: [0x8f5a41, 0.9, 0], shell: [0xe9e6dc, 0.35, 0.05], cloth: [0x5f6549, 0.95, 0], skin: [0xb98a68, 0.7, 0],
};

/** Where a triangle sits in the model: u along the length (0 rear … 1 front, +X), h height (0 … 1),
 *  w distance from the centre line (0 … 1), and its face normal. */
interface Tri { u: number; h: number; w: number; n: THREE.Vector3 }
type Rule = (t: Tri) => Part;

const vehicle = (gear: 'track' | 'rubber', roof = 0.72): Rule => (t) => {
  if (t.h < 0.1 || (t.h < 0.3 && t.w > 0.6)) return gear;
  if (t.u > 0.8 && t.h > 0.45 && t.w < 0.25) return 'gun';
  if (t.n.y > 0.8 && t.h > roof && t.w < 0.5 && t.u > 0.2) return 'team';
  return 'body';
};
const ship = (deck: Part = 'deck', hull: Part = 'hull'): Rule => (t) => {
  if (t.h < 0.07) return 'antifoul';
  if (t.h < 0.11) return 'boot';
  if (t.h > 0.78 && t.n.y > 0.4) return 'team';
  if (t.n.y > 0.75 && t.h < 0.5) return t.u < 0.14 ? 'team' : deck;
  return t.h > 0.4 ? 'super' : hull;
};
const RULES: Record<string, Rule> = {
  tank: vehicle('track'),
  artillery: vehicle('track', 0.56),
  aaa: vehicle('track', 0.42),
  sam: (t) => (t.u > 0.78 && t.n.y > 0.7 && t.h > 0.2 ? 'team' : vehicle('rubber')(t)),
  mech: (t) => (t.n.y > 0.8 && t.h > 0.34 && t.u > 0.12 && t.u < 0.36 ? 'team' : vehicle('rubber', 0.52)(t)),
  mrbm_launcher: (t) => (t.h < 0.2 && t.w > 0.45) || t.h < 0.08 ? 'rubber' : t.h > 0.5 ? 'white' : t.n.y > 0.85 && t.h > 0.4 ? 'team' : 'body',
  destroyer: ship(), cruiser: ship(), battleship: ship(), transport: ship('deck', 'hull'),
  carrier: (t) => (t.h < 0.07 ? 'antifoul' : t.h < 0.11 ? 'boot' : t.n.y > 0.8 && t.h < 0.55 ? (t.u < 0.1 ? 'team' : 'deck') : t.h > 0.8 && t.n.y > 0.4 ? 'team' : t.h > 0.45 ? 'super' : 'hull'),
  submarine: (t) => (t.h < 0.12 ? 'antifoul' : t.h > 0.7 && t.n.y > 0.5 ? 'team' : 'boot'),
  fighter: (t) => {
    if (t.u < 0.05) return 'nozzle';
    if (t.u > 0.58 && t.u < 0.85 && t.h > 0.55 && t.w < 0.16) return 'glass';
    if ((t.u < 0.25 && t.h > 0.5 && t.w < 0.4) || t.w > 0.9) return 'team';
    return t.n.y < -0.5 ? 'under' : 'super';
  },
  bomber: (t) => {
    if (t.u > 0.85 && t.h > 0.45 && t.w < 0.12) return 'glass';
    if ((t.u < 0.18 && t.h > 0.5 && t.w < 0.35) || t.w > 0.86) return 'team';
    if (t.w > 0.2 && t.w < 0.45 && t.h < 0.45 && Math.abs(t.n.y) < 0.6) return 'nozzle';   // engine pods
    return t.n.y < -0.5 ? 'under' : 'hull';
  },
  infantry: (t) => (t.h < 0.1 ? 'boots' : t.h > 0.88 ? 'helmet' : t.h > 0.64 && t.h < 0.8 && t.n.y > 0.55 ? 'team' : t.h > 0.45 && t.h < 0.76 ? 'cloth' : 'body'),
  general: (t) => (t.h < 0.1 ? 'boots' : t.h > 0.9 ? 'team' : t.h > 0.83 ? 'skin' : 'cloth'),
  museum: (t) => (t.h > 0.66 ? 'team' : t.n.y > 0.55 && t.h > 0.4 ? 'slate' : 'stone'),
  opera: (t) => (t.h > 0.24 ? 'shell' : t.n.y > 0.8 ? 'stone' : t.h > 0.12 ? 'glass' : 'brick'),
  satellite: (t) => (t.w > 0.42 ? 'solar' : 'gold'),
};

/** Paint a model: its colours go into the mesh itself, which keeps two materials, paint and the owner's colour. */
export function paintParts(root: THREE.Object3D, id: string) {
  const rule = RULES[id];
  if (!rule) return root;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3()), min = box.min, cz = (box.min.z + box.max.z) / 2;
  // all meshes in one frame, so that a turret shades the hull below it
  const meshes: { m: THREE.Mesh; g: THREE.BufferGeometry; from: number }[] = [], P: number[] = [], N: number[] = [], I: number[] = [], v = new THREE.Vector3();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.clone() as THREE.BufferGeometry, from = P.length / 3, nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    if (!g.attributes.normal) g.computeVertexNormals();
    for (let i = 0; i < g.attributes.position.count; i++) {
      v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m.matrixWorld); P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z);
    }
    for (let i = 0; i < g.index!.count; i++) I.push(from + g.index!.getX(i));
    meshes.push({ m, g, from });
  });
  const light = occlusion(new Float32Array(P), new Float32Array(N), I);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), col = new THREE.Color();
  for (const { m, g, from } of meshes) {
    const idx = g.index!.array, paint: number[] = [], team: number[] = [];
    // a corner shared by two parts is doubled, so that colours meet in a sharp line
    const src: number[] = [], rgb: number[] = [], surf: number[] = [], known = new Map<string, number>();
    const corner = (i: number, part: Part) => {
      const key = i + part;
      let n = known.get(key);
      if (n === undefined) {
        n = src.length; known.set(key, n); src.push(i);
        const l = light[from + i], k = 0.3 + 0.75 * l, up = N[(from + i) * 3 + 1];
        col.set(PAINT[part][0]).multiplyScalar(k * (0.94 + 0.1 * up)); rgb.push(col.r, col.g, col.b); surf.push(PAINT[part][1], PAINT[part][2]);
      }
      return n;
    };
    for (let t = 0; t < idx.length; t += 3) {
      const [i, j, l] = [idx[t], idx[t + 1], idx[t + 2]];
      a.fromArray(P, (from + i) * 3); b.fromArray(P, (from + j) * 3); c.fromArray(P, (from + l) * 3);
      const n = e1.subVectors(b, a).cross(e2.subVectors(c, a)).normalize();
      const x = (a.x + b.x + c.x) / 3, y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3;
      const part = rule({ u: (x - min.x) / (size.x || 1), h: (y - min.y) / (size.y || 1), w: Math.abs(z - cz) / ((size.z || 1) / 2), n });
      (part === 'team' ? team : paint).push(corner(i, part), corner(j, part), corner(l, part));
    }
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal']) {
      const from = g.attributes[name], arr = new Float32Array(src.length * 3);
      src.forEach((i, n) => { arr[n * 3] = from.getX(i); arr[n * 3 + 1] = from.getY(i); arr[n * 3 + 2] = from.getZ(i); });
      out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
    }
    out.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    out.setAttribute('surf', new THREE.Float32BufferAttribute(surf, 2));
    out.setIndex([...paint, ...team]);
    if (paint.length) out.addGroup(0, paint.length, 0);
    if (team.length) out.addGroup(paint.length, team.length, 1);
    out.computeBoundingBox(); out.computeBoundingSphere();
    m.geometry = out; m.material = [miniBody(), teamPaint];
  }
  return root;
}
