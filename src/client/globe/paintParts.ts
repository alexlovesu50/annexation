// Paint for the sculpted unit and structure models. Each arrives as one grey mesh with no textures, so its triangles
// are sorted into parts by where they sit and which way they face (running gear, hull, deck, glass, gun metal), and
// each part takes a colour from the shared palette (look.ts) with the shade of its corners baked in. A marking
// (turret roof, tail fin, mast top, cap) is painted in the owner's colour.
import * as THREE from 'three';
import { miniBody, shading, teamPaint } from './look';
import { axisOf, onSkin, type Skin } from './skins';
import { LAMP, lampsOf } from './lamps';

export type Part = 'body' | 'team' | 'rubber' | 'track' | 'gun' | 'glass' | 'deck' | 'hull' | 'antifoul' | 'boot'
  | 'super' | 'white' | 'solar' | 'gold' | 'helmet' | 'boots' | 'under' | 'nozzle' | 'fire' | 'window' | 'stone' | 'slate' | 'brick' | 'shell' | 'cloth' | 'skin';

/** Colour, roughness and how metallic: service paint, bare steel, rubber, glass. */
const PAINT: Record<Part, [number, number, number]> = {
  body: [0x6b7050, 0.62, 0.35], team: [0xffffff, 0.5, 0.35], rubber: [0x2a2b2c, 0.92, 0], track: [0x4a4744, 0.55, 0.75], gun: [0x555b5f, 0.38, 0.85], glass: [0x22333d, 0.07, 0.7],
  deck: [0x666a69, 0.85, 0.15], hull: [0x8b979f, 0.45, 0.55], antifoul: [0x6d3027, 0.7, 0.2], boot: [0x24282c, 0.5, 0.4], super: [0x9aa5ac, 0.42, 0.6], white: [0xb9bdb6, 0.5, 0.35],
  solar: [0x1d2f5c, 0.15, 0.7], gold: [0xd0a548, 0.28, 0.95], helmet: [0x4f5638, 0.8, 0.05], boots: [0x3a2f26, 0.85, 0], under: [0xa3adb3, 0.42, 0.55], nozzle: [0x4a4642, 0.32, 0.95], fire: [0x4a3a30, LAMP.fire, 0.9], window: [0x22333d, LAMP.warm, 0.3],
  stone: [0xc9c0ab, 0.9, 0], slate: [0x5e6972, 0.7, 0.05], brick: [0x8f5a41, 0.9, 0], shell: [0xe9e6dc, 0.35, 0.05], cloth: [0x5f6549, 0.95, 0], skin: [0xb98a68, 0.7, 0],
};

/** What each part is made of, and how many squares of that surface go to one length of the model. */
const MADE: Record<Part, [Skin, number]> = {
  body: ['plate', 1.9], team: ['plate', 1.9], rubber: ['tread', 1.6], track: ['tread', 1.6], gun: ['paint', 3], glass: ['paint', 0], deck: ['deck', 3.2], hull: ['hull', 2.6], antifoul: ['hull', 2.6], boot: ['hull', 2.6],
  super: ['plate', 2.6], white: ['airframe', 2.2], solar: ['concrete', 3.5], gold: ['cloth', 2], helmet: ['cloth', 1.4], boots: ['paint', 2], under: ['airframe', 1.7], nozzle: ['ribbed', 4], fire: ['paint', 0], window: ['paint', 0],
  stone: ['ashlar', 5], slate: ['tile', 7], brick: ['brick', 9], shell: ['tile', 6], cloth: ['cloth', 1.4], skin: ['paint', 1],
};
/** Models whose paint lies on something else than armour plate. */
const OTHER: Record<string, Partial<Record<Part, [Skin, number]>>> = {
  infantry: { body: ['cloth', 1.4], team: ['cloth', 1.4] }, general: { team: ['cloth', 1.4] },
  fighter: { super: ['airframe', 1.7], team: ['airframe', 1.7] }, bomber: { hull: ['airframe', 2.6], under: ['airframe', 2.6], team: ['airframe', 2.6] },
  museum: { team: ['tile', 6] }, submarine: { team: ['hull', 2.6] },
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
  // its flag stands twice as high as the hull
  mech: (t) => (t.h > 0.66 || (t.n.y > 0.8 && t.h > 0.41 && t.h < 0.56 && t.w < 0.6) ? 'team' : t.h < 0.19 && (t.w > 0.6 || t.h < 0.06) ? 'rubber' : 'body'),
  mrbm_launcher: (t) => (t.h < 0.2 && t.w > 0.45) || t.h < 0.08 ? 'rubber' : t.h > 0.5 ? 'white' : t.n.y > 0.85 && t.h > 0.4 ? 'team' : 'body',
  destroyer: ship(), cruiser: ship(), battleship: ship(), transport: ship('deck', 'hull'),
  carrier: (t) => (t.h < 0.07 ? 'antifoul' : t.h < 0.11 ? 'boot' : t.n.y > 0.8 && t.h < 0.55 ? (t.u < 0.1 ? 'team' : 'deck') : t.h > 0.8 && t.n.y > 0.4 ? 'team' : t.h > 0.45 ? 'super' : 'hull'),
  submarine: (t) => (t.h < 0.12 ? 'antifoul' : t.h > 0.7 && t.n.y > 0.5 ? 'team' : 'boot'),
  fighter: (t) => {
    if (t.u < 0.05) return t.n.x < -0.35 && t.w < 0.4 ? 'fire' : 'nozzle';
    if (t.u > 0.58 && t.u < 0.85 && t.h > 0.55 && t.w < 0.16) return 'glass';
    if ((t.u < 0.25 && t.h > 0.5 && t.w < 0.4) || t.w > 0.9) return 'team';
    return t.n.y < -0.5 ? 'under' : 'super';
  },
  bomber: (t) => {
    if (t.u > 0.85 && t.h > 0.45 && t.w < 0.12) return 'glass';
    if ((t.u < 0.18 && t.h > 0.5 && t.w < 0.35) || t.w > 0.86) return 'team';
    if (t.w > 0.2 && t.w < 0.45 && t.h < 0.45 && Math.abs(t.n.y) < 0.6) return t.n.x < -0.35 && t.u > 0.24 ? 'fire' : 'nozzle';   // engine pods
    return t.n.y < -0.5 ? 'under' : 'hull';
  },
  infantry: (t) => (t.h < 0.1 ? 'boots' : t.h > 0.88 ? 'helmet' : t.h > 0.64 && t.h < 0.8 && t.n.y > 0.55 ? 'team' : t.h > 0.45 && t.h < 0.76 ? 'cloth' : 'body'),
  general: (t) => (t.h < 0.1 ? 'boots' : t.h > 0.9 ? 'team' : t.h > 0.83 ? 'skin' : 'cloth'),
  museum: (t) => (t.h > 0.66 ? 'team' : t.n.y > 0.55 && t.h > 0.4 ? 'slate' : 'stone'),
  opera: (t) => (t.h > 0.24 ? 'shell' : t.n.y > 0.8 ? 'stone' : t.h > 0.12 ? 'window' : 'brick'),
  satellite: (t) => (Math.abs(t.u - 0.5) > 0.14 ? 'solar' : t.w > 0.72 ? 'white' : 'gold'),   // panels to both sides, the dish in front
};

/** Turn round every normal that points into the model, against the faces it belongs to: they came dark and unlit. */
function outward(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, idx = g.index!, along = new Float32Array(p.count);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3();
  for (let t = 0; t < idx.count; t += 3) {
    const tri = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
    a.fromBufferAttribute(p, tri[0]); b.fromBufferAttribute(p, tri[1]).sub(a); c.fromBufferAttribute(p, tri[2]).sub(a); b.cross(c);
    for (const i of tri) along[i] += b.dot(q.fromBufferAttribute(n, i));
  }
  for (let i = 0; i < p.count; i++) if (along[i] < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
}

/** Paint a model: its colours go into the mesh itself, which keeps two materials, paint and the owner's colour. */
export function* painting(root: THREE.Object3D, id: string) {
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
    outward(g);
    for (let i = 0; i < g.attributes.position.count; i++) {
      v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m.matrixWorld); P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z);
    }
    for (let i = 0; i < g.index!.count; i++) I.push(from + g.index!.getX(i));
    meshes.push({ m, g, from });
  });
  yield;
  const light = yield* shading(new Float32Array(P), new Float32Array(N), I);
  const made = { ...MADE, ...OTHER[id] }, long = Math.max(size.x, size.y, size.z) || 1;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), col = new THREE.Color();
  for (const { m, g, from } of meshes) {
    yield;
    const idx = g.index!.array, paint: number[] = [], team: number[] = [];
    // a corner shared by two parts is doubled, so that colours meet in a sharp line
    const src: number[] = [], rgb: number[] = [], surf: number[] = [], skin: number[] = [], known = new Map<string, number>();
    const corner = (i: number, part: Part, side: number) => {
      const key = i + part + side;
      let n = known.get(key);
      if (n === undefined) {
        n = src.length; known.set(key, n); src.push(i);
        const lit = 0.3 + 0.75 * light[from + i], up = N[(from + i) * 3 + 1];
        col.set(PAINT[part][0]).multiplyScalar(lit * (0.94 + 0.1 * up)); rgb.push(col.r, col.g, col.b); surf.push(PAINT[part][1], PAINT[part][2]);
        // the sides of wheels and tracks are plain; only what rolls on the ground has a tread
        const [on, k] = (part === 'track' || part === 'rubber') && side === 2 ? (['paint', 2] as const) : made[part]; skin.push(...onSkin(P.slice((from + i) * 3, (from + i) * 3 + 3), side, on, k / long));
      }
      return n;
    };
    for (let t = 0; t < idx.length; t += 3) {
      if (t % 768 === 0) yield;
      const [i, j, l] = [idx[t], idx[t + 1], idx[t + 2]];
      a.fromArray(P, (from + i) * 3); b.fromArray(P, (from + j) * 3); c.fromArray(P, (from + l) * 3);
      const n = e1.subVectors(b, a).cross(e2.subVectors(c, a)).normalize();
      const x = (a.x + b.x + c.x) / 3, y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3;
      const part = rule({ u: (x - min.x) / (size.x || 1), h: (y - min.y) / (size.y || 1), w: Math.abs(z - cz) / ((size.z || 1) / 2), n });
      const side = axisOf([n.x, n.y, n.z]);
      (part === 'team' ? team : paint).push(corner(i, part, side), corner(j, part, side), corner(l, part, side));
    }
    // its lamps, set on the last mesh in the measure of that mesh
    yield;
    const more = { position: [] as number[], normal: [] as number[] };
    if (m === meshes[meshes.length - 1].m) {
      const home = m.matrixWorld.clone().invert(), turn = new THREE.Matrix3().getNormalMatrix(home);
      for (const q of lampsOf(id, P, I, box.min.toArray(), box.max.toArray())) {
        const k = src.length + more.position.length / 3;
        for (const p of q.corners) { more.position.push(...v.fromArray(p).applyMatrix4(home).toArray()); more.normal.push(...v.fromArray(q.n).applyMatrix3(turn).normalize().toArray()); rgb.push(0.2, 0.2, 0.2); surf.push(q.lamp, q.power); skin.push(...onSkin(p, 1, 'paint', 0)); }
        paint.push(k, k + 1, k + 2, k, k + 2, k + 3);
      }
    }
    yield;
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal'] as const) {
      const from = g.attributes[name], arr = new Float32Array(src.length * 3 + more[name].length); arr.set(more[name], src.length * 3);
      src.forEach((i, n) => { arr[n * 3] = from.getX(i); arr[n * 3 + 1] = from.getY(i); arr[n * 3 + 2] = from.getZ(i); });
      out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
    }
    out.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    out.setAttribute('surf', new THREE.Float32BufferAttribute(surf, 2));
    out.setAttribute('skin', new THREE.Float32BufferAttribute(skin, 4));
    out.setIndex([...paint, ...team]);
    if (paint.length) out.addGroup(0, paint.length, 0);
    if (team.length) out.addGroup(paint.length, team.length, 1);
    out.computeBoundingBox(); out.computeBoundingSphere();
    m.geometry = out; m.material = [miniBody(), teamPaint];
  }
  return root;
}
