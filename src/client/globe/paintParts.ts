// Paint for the sculpted unit and structure models. Each arrives as one grey mesh with no textures, so its triangles
// are sorted into parts by where they sit and which way they face (running gear, hull, deck, glass, gun metal), and
// each part takes a colour from the shared palette (look.ts) with the shade of its corners baked in. The markings in
// the owner's colour are laid over it with straight edges of their own (livery.ts).
import * as THREE from 'three';
import { miniBody, shading } from './look';
import { axisOf, onSkin, type Skin } from './skins';
import { LAMP, lampsOf } from './lamps';
import { flush, isFigure, sorted, type Spot } from './figures';
import { bandsOf, cutsOf, inside } from './livery';

export type Part = 'body' | 'rubber' | 'track' | 'gun' | 'glass' | 'deck' | 'turret' | 'hull' | 'antifoul' | 'boot'
  | 'super' | 'white' | 'solar' | 'gold' | 'helmet' | 'boots' | 'under' | 'nozzle' | 'fire' | 'window' | 'stone' | 'slate' | 'brick' | 'shell' | 'cloth' | 'skin'
  | 'hair' | 'eye' | 'rifle' | 'tube' | 'web' | 'leather' | 'tablet' | 'peak';

/** Colour, roughness and how metallic: service paint, bare steel, rubber, glass. */
export const PAINT: Record<Part, [number, number, number]> = {
  body: [0x6b7050, 0.62, 0.35], rubber: [0x2a2b2c, 0.92, 0], track: [0x4a4744, 0.55, 0.75], gun: [0x555b5f, 0.38, 0.85], glass: [0x22333d, 0.07, 0.7],
  // a ship: the deck is rough and dull, the hull painted steel, the upper works smoother, the turrets bare dark steel, and what the sea washes is wet
  deck: [0x666a69, 0.94, 0.06], turret: [0x59646c, 0.34, 0.84], hull: [0x8b979f, 0.52, 0.56], antifoul: [0x6d3027, 0.3, 0.15], boot: [0x24282c, 0.24, 0.35], super: [0x9aa5ac, 0.4, 0.62], white: [0xb9bdb6, 0.5, 0.35],
  solar: [0x1d2f5c, 0.15, 0.7], gold: [0xd0a548, 0.28, 0.95], helmet: [0x4f5638, 0.8, 0.05], boots: [0x3a2f26, 0.85, 0], under: [0xa3adb3, 0.42, 0.55], nozzle: [0x4a4642, 0.32, 0.95], fire: [0x4a3a30, LAMP.fire, 0.9], window: [0x22333d, LAMP.warm, 0.3],
  stone: [0xc9c0ab, 0.9, 0], slate: [0x5e6972, 0.7, 0.05], brick: [0x8f5a41, 0.9, 0], shell: [0xe9e6dc, 0.35, 0.05], cloth: [0x5f6549, 0.95, 0], skin: [0xb98a68, 0.46, 0],
  hair: [0x2a221d, 0.7, 0], eye: [0x8f8276, 0.14, 0], rifle: [0x33363a, 0.42, 0.45], tube: [0x545c3e, 0.55, 0.2], web: [0x6a6448, 0.95, 0], leather: [0x4b3222, 0.45, 0], tablet: [0x26292d, 0.3, 0.3], peak: [0x17181b, 0.16, 0.1],
};

/** What each part is made of, and how many squares of that surface go to one length of the model. */
export const MADE: Record<Part, [Skin, number]> = {
  body: ['plate', 1.9], rubber: ['tread', 1.6], track: ['tread', 1.6], gun: ['paint', 3], glass: ['paint', 0], deck: ['deck', 3.2], turret: ['plate', 3.4], hull: ['hull', 2.6], antifoul: ['hull', 2.6], boot: ['hull', 2.6],
  super: ['plate', 2.6], white: ['airframe', 2.2], solar: ['concrete', 3.5], gold: ['paint', 2], helmet: ['cloth', 3], boots: ['paint', 2], under: ['airframe', 1.7], nozzle: ['ribbed', 4], fire: ['paint', 0], window: ['paint', 0],
  stone: ['ashlar', 5], slate: ['tile', 7], brick: ['brick', 9], shell: ['tile', 6], cloth: ['cloth', 3.2], skin: ['paint', 1],
  hair: ['ribbed', 6], eye: ['paint', 0], rifle: ['paint', 4], tube: ['paint', 3], web: ['cloth', 4.5], leather: ['paint', 3], tablet: ['paint', 3], peak: ['paint', 0],
};
/** Models whose paint lies on something else than armour plate. */
const OTHER: Record<string, Partial<Record<Part, [Skin, number]>>> = {
  fighter: { super: ['airframe', 1.7] }, bomber: { hull: ['airframe', 2.6], under: ['airframe', 2.6] },
};

/** Ships of a kind have decks of their own, told apart at a glance: pale steel, dark grey, teak. */
const COATS: Record<string, Partial<Record<Part, number>>> = {
  destroyer: { deck: 0x7d8583, hull: 0x97a3aa, super: 0xa6b0b6 }, cruiser: { deck: 0x3f4b55, hull: 0x76848f, super: 0x84919b },
  battleship: { deck: 0x7a6750, hull: 0x7d8890 }, carrier: { deck: 0x4a4f52 }, transport: { deck: 0x56645f, hull: 0x5d6a72 },
};

/** Where a triangle sits in the model: u along the length (0 rear … 1 front, +X), h height (0 … 1),
 *  w distance from the centre line (0 … 1), and its face normal. */
interface Tri { u: number; h: number; w: number; n: THREE.Vector3 }
type Rule = (t: Tri) => Part;

const vehicle = (gear: 'track' | 'rubber', skirt = 0.3): Rule => (t) => {
  if (t.h < 0.1 || (t.h < skirt && t.w > 0.6)) return gear;
  if (t.u > 0.8 && t.h > 0.45 && t.w < 0.25) return 'gun';
  return 'body';
};
/** Where the gun turrets of a ship stand: from – to along it, how far from the middle, and above which height. */
const TURRETS: Record<string, [number, number, number, number, number, number][]> = {
  battleship: [[0.115, 0.275, 0, 0.45, 0.235, 0.36], [0.63, 0.885, 0, 0.42, 0.24, 0.46], [0.255, 0.325, 0, 0.2, 0.28, 0.42], [0.345, 0.415, 0.5, 1, 0.235, 0.36], [0.5, 0.575, 0.5, 1, 0.235, 0.36]],
  cruiser: [[0.77, 0.87, 0, 0.25, 0.225, 0.36]], destroyer: [[0.81, 0.9, 0, 0.36, 0.285, 0.38], [0.21, 0.27, 0, 0.3, 0.37, 0.48]],
};
const ship = (id = ''): Rule => (t) => {
  if (TURRETS[id]?.some(([a, b, c, d, e, f]) => t.u > a && t.u < b && t.w >= c && t.w < d && t.h > e && t.h < f)) return 'turret';
  if (t.h < 0.07) return 'antifoul';
  if (t.h < 0.11) return 'boot';
  if (t.n.y > 0.75 && t.h < 0.5) return 'deck';
  return t.h > 0.4 ? 'super' : 'hull';
};
const RULES: Record<string, Rule> = {
  tank: vehicle('track'),
  artillery: vehicle('track'), aaa: vehicle('track', 0.25), sam: vehicle('rubber'),
  mech: (t) => (t.h < 0.19 && (t.w > 0.6 || t.h < 0.06) ? 'rubber' : 'body'),
  mrbm_launcher: (t) => (t.h < 0.2 && t.w > 0.45) || t.h < 0.08 ? 'rubber' : t.h > 0.5 ? 'white' : 'body',
  destroyer: ship('destroyer'), cruiser: ship('cruiser'), battleship: ship('battleship'), transport: ship(),
  carrier: (t) => (t.h < 0.07 ? 'antifoul' : t.h < 0.11 ? 'boot' : t.n.y > 0.8 && t.h < 0.55 ? 'deck' : t.h > 0.45 ? 'super' : 'hull'),
  submarine: (t) => (t.h < 0.12 ? 'antifoul' : 'boot'),
  fighter: (t) => {
    if (t.u < 0.05) return t.n.x < -0.35 && t.w < 0.4 ? 'fire' : 'nozzle';
    if (t.u > 0.58 && t.u < 0.85 && t.h > 0.55 && t.w < 0.16) return 'glass';
    return t.n.y < -0.5 ? 'under' : 'super';
  },
  bomber: (t) => {
    if (t.u > 0.85 && t.h > 0.45 && t.w < 0.12) return 'glass';
    if (t.w > 0.2 && t.w < 0.45 && t.h < 0.45 && Math.abs(t.n.y) < 0.6) return t.n.x < -0.35 && t.u > 0.24 ? 'fire' : 'nozzle';   // engine pods
    return t.n.y < -0.5 ? 'under' : 'hull';
  },
  infantry: () => 'cloth', general: () => 'cloth',   // told by figures.ts
  museum: (t) => (t.n.y > 0.55 && t.h > 0.4 ? 'slate' : 'stone'),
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

/** Split every triangle that a plane passes through, along the plane. Neighbours are split at the same point of the edge they share. */
function divide(g: THREE.BufferGeometry, e: THREE.Vector4) {
  const p = [...(g.attributes.position.array as Float32Array)], n = [...(g.attributes.normal.array as Float32Array)], idx = g.index!, out: number[] = [], cut = new Map<string, number>();
  const d = Array.from({ length: p.length / 3 }, (_, i) => e.x * p[i * 3] + e.y * p[i * 3 + 1] + e.z * p[i * 3 + 2] + e.w);
  const mid = (i: number, j: number): number => {
    if (i > j) return mid(j, i);
    const key = i + ':' + j; let k = cut.get(key);
    if (k === undefined) { k = p.length / 3; cut.set(key, k); const t = d[i] / (d[i] - d[j]); for (const l of [p, n]) for (let a = 0; a < 3; a++) l.push(l[i * 3 + a] + (l[j * 3 + a] - l[i * 3 + a]) * t); }
    return k;
  };
  for (let t = 0; t < idx.count; t += 3) {
    const c = [0, 1, 2].map((q) => idx.getX(t + q)), one = c.findIndex((i, q) => (d[i] > 0) !== (d[c[(q + 1) % 3]] > 0) && (d[i] > 0) !== (d[c[(q + 2) % 3]] > 0));
    if (one < 0) { out.push(...c); continue; }
    const [i, j, k] = [c[one], c[(one + 1) % 3], c[(one + 2) % 3]], x = mid(i, j), y = mid(i, k);
    out.push(i, x, y, x, j, k, x, k, y);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(out);
}

/** Paint a model: its colours go into the mesh itself, and so do the edges of the markings in the owner's colour. */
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
    for (const u of cutsOf(id)) divide(g, new THREE.Vector4(1, 0, 0, -(min.x + u * size.x)).applyMatrix4(m.matrixWorld.clone().transpose()));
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
  const of: [number, number, number] = [size.x, size.y, size.z], told = isFigure(id) ? yield* sorted(id, P, I, [min.x, min.y, min.z], of) : null; let first = 0;
  const spot = (i: number): Spot => ({ u: (P[i * 3] - min.x) / size.x, h: (P[i * 3 + 1] - min.y) / size.y, s: (P[i * 3 + 2] - cz) / (size.z / 2), c: 0, size: of });
  const bands = bandsOf(id), made = { ...MADE, ...OTHER[id] }, long = Math.max(size.x, size.y, size.z) || 1;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), col = new THREE.Color();
  for (const { m, g, from } of meshes) {
    yield;
    const idx = g.index!.array, paint: number[] = [];
    // a corner shared by two parts is doubled, so that colours meet in a sharp line
    const src: number[] = [], rgb: number[] = [], surf: number[] = [], skin: number[] = [], band: number[] = [], known = new Map<string, number>();
    const own = bands.map((b) => b.planes.map((q) => new THREE.Vector4(q[0] / (size.x || 1), q[1] / (size.y || 1), (q[2] * 2) / (size.z || 1), q[3] - (q[0] * min.x) / (size.x || 1) - (q[1] * min.y) / (size.y || 1) - (q[2] * 2 * cz) / (size.z || 1)).applyMatrix4(m.matrixWorld.clone().transpose())));
    const corner = (i: number, part: Part, side: number, r: number) => {
      const key = i + part + side + ':' + r;
      let n = known.get(key);
      if (n === undefined) {
        n = src.length; known.set(key, n); src.push(i);
        const lit = part === 'skin' || part === 'eye' ? 0.5 + 0.5 * light[from + i] : 0.3 + 0.75 * light[from + i], up = N[(from + i) * 3 + 1];
        col.set(COATS[id]?.[part] ?? PAINT[part][0]).multiplyScalar(lit * (0.94 + 0.1 * up)); rgb.push(col.r, col.g, col.b); if (bands.length) band.push(...inside(own[r], g.attributes.position, i), (r < 0 ? 0 : r + 8 * ((bands[r].tone ?? -1) + 1)) + (lit * (0.94 + 0.1 * up)) / 2); surf.push(PAINT[part][1], part === 'skin' ? flush(id, spot(from + i)) : PAINT[part][2]);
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
      const u = (x - min.x) / (size.x || 1), h = (y - min.y) / (size.y || 1), s = (z - cz) / ((size.z || 1) / 2), it = told?.[first + t / 3], part = it?.part ?? rule({ u, h, w: Math.abs(s), n });
      const side = axisOf([n.x, n.y, n.z]), r = it ? it.r : bands.findIndex((q) => !q.on || q.on(u, h, s));
      paint.push(corner(i, part, side, r), corner(j, part, side, r), corner(l, part, side, r));
    }
    first += idx.length / 3;
    // its lamps, set on the last mesh in the measure of that mesh
    yield;
    const more = { position: [] as number[], normal: [] as number[] };
    if (m === meshes[meshes.length - 1].m) {
      const home = m.matrixWorld.clone().invert(), turn = new THREE.Matrix3().getNormalMatrix(home);
      for (const q of lampsOf(id, P, I, box.min.toArray(), box.max.toArray())) {
        const k = src.length + more.position.length / 3;
        for (const p of q.corners) { more.position.push(...v.fromArray(p).applyMatrix4(home).toArray()); more.normal.push(...v.fromArray(q.n).applyMatrix3(turn).normalize().toArray()); rgb.push(0.2, 0.2, 0.2); surf.push(q.lamp, q.power); if (bands.length) band.push(0, 0, 0, 0); skin.push(...onSkin(p, 1, 'paint', 0)); }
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
    if (bands.length) { out.setAttribute('band', new THREE.Float32BufferAttribute(band, 4)); out.userData.bands = own; }
    out.setIndex(paint);
    out.addGroup(0, paint.length, 0);
    out.computeBoundingBox(); out.computeBoundingSphere();
    m.geometry = out; m.material = [miniBody()];
  }
  return root;
}
