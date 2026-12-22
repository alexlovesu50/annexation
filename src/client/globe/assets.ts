// Realism v2 M3: optional high-fidelity assets. Everything here is a progressive upgrade —
// when a file is missing the game keeps using the procedural models and painted map.
import * as THREE from 'three';
import { paintParts } from './paintParts';
import { retry } from '../revive';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { UnitType } from '../../shared/types';

/** public/assets/units/manifest.json: { "tank": { "lods": ["lod0.glb", "lod1.glb"], "yaw": 0, "size": 1 } } */
/** `paint`: for untextured models (no TeamColor material), wash every surface this much toward the owner's colour. */
/** `cutBelow`: drop every triangle lying wholly below this height (model units) — trims display bases off sculpts. */
interface UnitEntry { lods: string[]; yaw?: number; size?: number; paint?: number; cutBelow?: number; credit?: string }
const entries = new Map<UnitType, UnitEntry>();
const BASE = '/assets/';
/** Players can keep the original procedural models (Settings: classic models). */
export const classicModels = () => { try { return localStorage.getItem('annex.models') === 'classic'; } catch { return false; } };
export function setClassicModels(on: boolean) { try { localStorage.setItem('annex.models', on ? 'classic' : 'new'); } catch { /* private mode */ } location.reload(); }

// ---------- earth imagery ----------
export interface EarthImages { color?: HTMLImageElement; night?: THREE.Texture }
let earth: Promise<EarthImages> | null = null;

function image(url: string) {
  return retry(() => new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = url;
  })).catch(() => undefined);
}
async function texture(url: string, srgb: boolean) {
  const im = await image(url);
  if (!im) return undefined;
  const t = new THREE.Texture(im);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Equirectangular (lon −180…180, lat 90…−90) satellite colour and night lights. */
export function loadEarth() {
  earth ??= (async () => {
    const [color, night] = await Promise.all([
      image(BASE + 'earth/color.jpg'), texture(BASE + 'earth/night.jpg', true),
    ]);
    if (!color || !night) earth = null;   // the next map to open asks again
    return { color, night };
  })();
  return earth;
}

// ---------- unit models ----------
const lodSets = new Map<UnitType, THREE.Object3D[]>();
let units: Promise<number> | null = null;

/** Loads every model listed in the manifest; resolves with how many unit types got a real model. */
export function loadUnitModels() {
  units ??= (async () => {
    if (classicModels()) return 0;
    let manifest: Record<string, UnitEntry>;
    try {
      const r = await retry(() => fetch(BASE + 'units/manifest.json'));
      if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return 0;
      manifest = await r.json();
    } catch { return 0; }
    const loader = new GLTFLoader();
    await Promise.all(Object.entries(manifest).map(async ([id, e]) => {
      try {
        const lods = await Promise.all(e.lods.map((f) => retry(() => loader.loadAsync(`${BASE}units/${id}/${f}`)).then((g) => paintParts(normalize(g.scene, e), id))));
        lodSets.set(id as UnitType, lods);
        entries.set(id as UnitType, e);
      } catch (err) { console.warn(`[assets] ${id}: falling back to procedural model`, err); }
    }));
    return lodSets.size;
  })();
  return units;
}

/** Rescale a model in metres to the procedural convention: ~`size` units long, standing on y=0, facing +X. */
function normalize(root: THREE.Object3D, e: UnitEntry) {
  if (e.cutBelow) cutBase(root, e.cutBelow);
  const wrap = new THREE.Group();
  root.rotation.y = ((e.yaw ?? 0) * Math.PI) / 180;
  wrap.add(root);
  const box = new THREE.Box3().setFromObject(wrap);
  const size = box.getSize(new THREE.Vector3());
  const k = (e.size ?? 1) / Math.max(size.x, size.z, 1e-6);
  root.scale.multiplyScalar(k);
  const b2 = new THREE.Box3().setFromObject(wrap);
  const c = b2.getCenter(new THREE.Vector3());
  root.position.set(-c.x, -b2.min.y, -c.z);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return wrap;
}

/** Remove the triangles that lie entirely below `y` (in the model's own space), e.g. a round display base. */
function cutBase(root: THREE.Object3D, y: number) {
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    let g = m.geometry as THREE.BufferGeometry;
    if (!g.index) { g = g.clone(); g.setIndex([...Array(g.attributes.position.count).keys()]); }
    const pos = g.attributes.position, idx = g.index!.array;
    const below = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) below[i] = v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).y < y ? 1 : 0;
    const keep: number[] = [];
    for (let t = 0; t < idx.length; t += 3) if (!(below[idx[t]] && below[idx[t + 1]] && below[idx[t + 2]])) keep.push(idx[t], idx[t + 1], idx[t + 2]);
    // keep only the vertices still used, so bounds (and the ground line) follow the trimmed shape
    const remap = new Map<number, number>();
    const index = keep.map((i) => { let n = remap.get(i); if (n === undefined) { n = remap.size; remap.set(i, n); } return n; });
    const out = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
      const k = attr.itemSize, dst = new Float32Array(remap.size * k);
      for (const [from, to] of remap) for (let c = 0; c < k; c++) dst[to * k + c] = attr.getComponent(from, c);
      out.setAttribute(name, new THREE.BufferAttribute(dst, k));
    }
    out.setIndex(index);
    out.computeBoundingBox(); out.computeBoundingSphere();
    m.geometry = out;
  });
}

const tinted = new Map<string, THREE.Material>();
/** Body paint that takes a wash of the owner's colour, so whose unit it is reads from afar. */
const BODY = /^(hullgrey|olivegrey)/i;
/** Materials named TeamColor (asset-spec §1) take the owner's colour; the main body paint is washed with it. */
export function tint(obj: THREE.Object3D, color: string, wash = 0.6, all = false) {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const out = mats.map((mat) => {
      // realistically painted parts (paintParts.ts): each takes only its own share of the owner's colour
      if (mat.name.startsWith('part:')) {
        const w = mat.userData.wash ?? 0;
        if (!w) return mat;
        const key = mat.uuid + color;
        let t = tinted.get(key);
        if (!t) {
          const std = (t = mat.clone()) as THREE.MeshStandardMaterial;
          std.color.lerp(new THREE.Color(color), w);
          if (w >= 1) { std.emissive.set(color); std.emissiveIntensity = 0.15; }
          tinted.set(key, t);
        }
        return t;
      }
      const team = /teamcolor/i.test(mat.name);
      if (!team && !(wash > 0 && (all || BODY.test(mat.name)))) return mat;
      const key = mat.uuid + color + wash + all;
      let t = tinted.get(key);
      if (!t) {
        t = mat.clone();
        const std = t as THREE.MeshStandardMaterial;
        if (std.color) {
          if (team) { std.color.set(color); std.emissive?.set(color); std.emissiveIntensity = 0.18; }
          else if (all) {
            // untextured sculpt: a painted, slightly worn vehicle finish in the owner's colour
            std.color.setRGB(0.55, 0.57, 0.6).lerp(new THREE.Color(color), wash);
            std.roughness = 0.62; std.metalness = 0.28;
          } else std.color.lerp(new THREE.Color(color), wash);
        }
        tinted.set(key, t);
      }
      return t;
    });
    m.material = Array.isArray(m.material) ? out : out[0];
  });
  return obj;
}

/** LOD switch distances in world units (globe radius = 1, camera 1.08…4.5 from the centre). */
const LOD_DIST = [0, 0.35, 1.1];

/** A real model for this unit type, if one was loaded; otherwise null. */
export function realUnit(type: UnitType, color: string): THREE.Object3D | null {
  const lods = lodSets.get(type);
  if (!lods) return null;
  const e = entries.get(type);
  const paint = (m: THREE.Object3D) => (e?.paint ? tint(m, color, e.paint, true) : tint(m, color));
  if (lods.length === 1) return paint(lods[0].clone(true));
  const lod = new THREE.LOD();
  lods.forEach((m, i) => lod.addLevel(paint(m.clone(true)), LOD_DIST[Math.min(i, LOD_DIST.length - 1)] * (i >= LOD_DIST.length ? i : 1)));
  return lod;
}

// ---------- other models (public/assets/structures/<id>/model.glb) ----------
const structures = new Map<string, Promise<THREE.Object3D | null>>();
const loadedStructures = new Map<string, THREE.Object3D>();
/** A moving part cut out of a structure model (normalized: 1 unit long, ground at y = 0). */
interface SpinPart {
  /** pivot it turns about, and the axis through it */
  pivot: [number, number, number];
  axis: 'x' | 'y' | 'z';
  /** takes every triangle whose centre is above this height ... */
  above?: number;
  /** ... or the triangles connected to the pivot, within `radius` of it and between zMin and zMax */
  radius?: number;
  zMin?: number;
  zMax?: number;
}
interface StructureEntry extends UnitEntry { spin?: SpinPart[] }
const rotor = (x: number): SpinPart => ({ pivot: [x, 0.305, -0.19], axis: 'z', radius: 0.15, zMin: -0.206, zMax: -0.16 });
/** Facing, trimming and moving parts per structure model. */
const STRUCTURE: Record<string, StructureEntry> = {
  satellite: { lods: [] },
  // the dish and its yoke sit on a narrow pedestal neck: cut there and turn the dish about the neck
  radar: { lods: [], spin: [{ pivot: [0.007, 0, -0.06], axis: 'y', above: 0.47 }] },
  mrbm_launcher: { lods: [], yaw: 90 },
  // four wind turbines along the back, rotors facing +Z in front of their nacelles
  renewables: { lods: [], spin: [rotor(-0.397), rotor(-0.18), rotor(0.169), rotor(0.386)] },
};
/** Bake rigged (skinned) meshes into plain meshes in their bind pose, so they clone and scale like any model. */
function bakeSkins(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const skinned: THREE.SkinnedMesh[] = [];
  root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(o as THREE.SkinnedMesh); });
  for (const sm of skinned) {
    sm.skeleton.update();
    const g = sm.geometry.clone();
    const pos = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { sm.applyBoneTransform(i, v.fromBufferAttribute(pos, i)); pos.setXYZ(i, v.x, v.y, v.z); }
    g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
    g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, sm.material);
    m.position.copy(sm.position); m.quaternion.copy(sm.quaternion); m.scale.copy(sm.scale); m.name = sm.name;
    sm.parent!.add(m); sm.parent!.remove(sm);
  }
}
/** Cut moving parts out of a model: each becomes a group on its pivot with `userData.spin` = its axis, the rest stays.
 *  Each triangle goes by its centre; geometry is baked into the model's own space. */
function splitSpin(root: THREE.Object3D, specs: SpinPart[]) {
  root.updateMatrixWorld(true);
  const out = new THREE.Group();
  const groups = specs.map((s) => { const g = new THREE.Group(); g.name = 'Spin'; g.userData.spin = s.axis; g.position.set(...s.pivot); out.add(g); return g; });
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
    const pos = g.attributes.position, n = pos.count / 3;
    const cen = (t: number) => new THREE.Vector3((pos.getX(3 * t) + pos.getX(3 * t + 1) + pos.getX(3 * t + 2)) / 3, (pos.getY(3 * t) + pos.getY(3 * t + 1) + pos.getY(3 * t + 2)) / 3, (pos.getZ(3 * t) + pos.getZ(3 * t + 1) + pos.getZ(3 * t + 2)) / 3);
    const owner = new Int16Array(n).fill(-1);
    // triangles sharing a corner, for growing a connected part out from its pivot
    const key = (i: number) => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    let byCorner: Map<string, number[]> | null = null;
    const corners = () => {
      if (byCorner) return byCorner;
      byCorner = new Map();
      for (let i = 0; i < pos.count; i++) { const k = key(i), l = byCorner.get(k); if (l) l.push(Math.floor(i / 3)); else byCorner.set(k, [Math.floor(i / 3)]); }
      return byCorner;
    };
    specs.forEach((s, si) => {
      const p = new THREE.Vector3(...s.pivot);
      if (s.above !== undefined) { for (let t = 0; t < n; t++) if (owner[t] < 0 && cen(t).y > s.above) owner[t] = si; return; }
      const fits = (t: number) => { const c = cen(t); return owner[t] < 0 && c.z > s.zMin! && c.z < s.zMax! && Math.hypot(c.x - p.x, c.y - p.y) < s.radius!; };
      const queue: number[] = [];
      for (let t = 0; t < n; t++) if (fits(t) && Math.hypot(cen(t).x - p.x, cen(t).y - p.y) < 0.025) { owner[t] = si; queue.push(t); }
      const cm = corners();
      while (queue.length) {
        const t = queue.pop()!;
        for (let v = 0; v < 3; v++) for (const u of cm.get(key(3 * t + v))!) if (fits(u)) { owner[u] = si; queue.push(u); }
      }
    });
    for (let part = -1; part < specs.length; part++) {
      const tris: number[] = [];
      for (let t = 0; t < n; t++) if (owner[t] === part) tris.push(t);
      if (!tris.length) continue;
      const arr = new Float32Array(tris.length * 9);
      tris.forEach((t, k) => { for (let v = 0; v < 9; v++) arr[k * 9 + v] = pos.array[t * 9 + v]; });
      let pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      pg = mergeVertices(pg); pg.computeVertexNormals();
      if (part >= 0) pg.translate(-specs[part].pivot[0], -specs[part].pivot[1], -specs[part].pivot[2]);
      pg.computeBoundingBox(); pg.computeBoundingSphere();
      const mesh = new THREE.Mesh(pg, m.material); mesh.castShadow = mesh.receiveShadow = true;
      (part >= 0 ? groups[part] : out).add(mesh);
    }
  });
  return out;
}
/** Every moving part of a structure copy, with the axis it turns about. */
export function spinParts(obj: THREE.Object3D) {
  const parts: { obj: THREE.Object3D; axis: 'x' | 'y' | 'z' }[] = [];
  obj.traverse((o) => { if (o.userData.spin) parts.push({ obj: o, axis: o.userData.spin }); });
  return parts;
}
/** Loads one structure model; resolves null (and the procedural model stays) when it is missing. */
export function loadStructure(id: string) {
  let p = structures.get(id);
  if (!p && classicModels()) { p = Promise.resolve(null); structures.set(id, p); }
  if (!p) {
    p = retry(() => new GLTFLoader().loadAsync(`${BASE}structures/${id}/model.glb`))
      .then((g) => {
        bakeSkins(g.scene);
        const spec = STRUCTURE[id] ?? { lods: [] };
        let m = normalize(g.scene, { size: 1, ...spec });
        if (spec.spin) m = splitSpin(m, spec.spin);
        paintParts(m, id);
        loadedStructures.set(id, m); return m;
      })
      .catch(() => null);
    structures.set(id, p);
  }
  return p;
}
/** A copy of a loaded structure, `length` world units long, in the owner's colour; null if not loaded. */
export function realStructure(id: string, color: string, length: number, paint = 0) {
  const m = loadedStructures.get(id);
  if (!m) return null;
  const c = paint ? tint(m.clone(true), color, paint, true) : tint(m.clone(true), color, 0);
  c.scale.setScalar(length);
  return c;
}
