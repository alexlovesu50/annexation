// Realism v2 M3: optional high-fidelity assets. Everything here is a progressive upgrade —
// when a file is missing the game keeps using the procedural models and painted map.
import * as THREE from 'three';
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
export interface EarthImages { color?: HTMLImageElement; bump?: THREE.Texture; night?: THREE.Texture }
let earth: Promise<EarthImages> | null = null;

function image(url: string) {
  return new Promise<HTMLImageElement | undefined>((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(undefined);
    im.src = url;
  });
}
async function texture(url: string, srgb: boolean) {
  const im = await image(url);
  if (!im) return undefined;
  const t = new THREE.Texture(im);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Equirectangular (lon −180…180, lat 90…−90) satellite colour, elevation bump and night lights. */
export function loadEarth() {
  earth ??= (async () => {
    const [color, bump, night] = await Promise.all([
      image(BASE + 'earth/color.jpg'), texture(BASE + 'earth/bump.jpg', false), texture(BASE + 'earth/night.jpg', true),
    ]);
    return { color, bump, night };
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
      const r = await fetch(BASE + 'units/manifest.json');
      if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return 0;
      manifest = await r.json();
    } catch { return 0; }
    const loader = new GLTFLoader();
    await Promise.all(Object.entries(manifest).map(async ([id, e]) => {
      try {
        const lods = await Promise.all(e.lods.map((f) => loader.loadAsync(`${BASE}units/${id}/${f}`).then((g) => normalize(g.scene, e))));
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
/** Facing and trimming per structure model (same meaning as in the unit manifest). */
interface StructureEntry extends UnitEntry {
  /** Split off everything above height `y` (normalized model, 1 unit long) as a part named Spin that turns about (x, z). */
  spin?: { y: number; x: number; z: number };
}
const STRUCTURE: Record<string, StructureEntry> = {
  satellite: { lods: [] },
  // the dish and its yoke sit on a narrow pedestal neck: cut there and turn the dish about the neck
  radar: { lods: [], spin: { y: 0.47, x: 0.007, z: -0.06 } },
  mrbm_launcher: { lods: [], yaw: 90 },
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
/** Split a model in two at height `cut.y`: the base, and a part named Spin on a pivot at (x, z) that can turn about Y.
 *  Each triangle goes to the part its centre lies in; geometry is baked into the model's own space. */
function splitSpin(root: THREE.Object3D, cut: { y: number; x: number; z: number }) {
  root.updateMatrixWorld(true);
  const out = new THREE.Group();
  const spin = new THREE.Group(); spin.name = 'Spin'; spin.position.set(cut.x, 0, cut.z); out.add(spin);
  const shift = new THREE.Matrix4().makeTranslation(-cut.x, 0, -cut.z);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
    const pos = g.attributes.position;
    const parts = [[], []] as number[][];
    for (let t = 0; t < pos.count; t += 3) {
      const cy = (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3;
      parts[cy > cut.y ? 1 : 0].push(t);
    }
    parts.forEach((tris, top) => {
      if (!tris.length) return;
      const arr = new Float32Array(tris.length * 9);
      tris.forEach((t, k) => { for (let v = 0; v < 3; v++) { arr[k * 9 + v * 3] = pos.getX(t + v); arr[k * 9 + v * 3 + 1] = pos.getY(t + v); arr[k * 9 + v * 3 + 2] = pos.getZ(t + v); } });
      let pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      pg = mergeVertices(pg); pg.computeVertexNormals();
      if (top) pg.applyMatrix4(shift);
      pg.computeBoundingBox(); pg.computeBoundingSphere();
      const mesh = new THREE.Mesh(pg, m.material); mesh.castShadow = mesh.receiveShadow = true;
      (top ? spin : out).add(mesh);
    });
  });
  return out;
}
/** Loads one structure model; resolves null (and the procedural model stays) when it is missing. */
export function loadStructure(id: string) {
  let p = structures.get(id);
  if (!p && classicModels()) { p = Promise.resolve(null); structures.set(id, p); }
  if (!p) {
    p = new GLTFLoader().loadAsync(`${BASE}structures/${id}/model.glb`)
      .then((g) => {
        bakeSkins(g.scene);
        const spec = STRUCTURE[id] ?? { lods: [] };
        let m = normalize(g.scene, { size: 1, ...spec });
        if (spec.spin) m = splitSpin(m, spec.spin);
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
