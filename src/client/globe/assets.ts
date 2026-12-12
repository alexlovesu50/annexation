// Realism v2 M3: optional high-fidelity assets. Everything here is a progressive upgrade —
// when a file is missing the game keeps using the procedural models and painted map.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { UnitType } from '../../shared/types';

/** public/assets/units/manifest.json: { "tank": { "lods": ["lod0.glb", "lod1.glb"], "yaw": 0, "size": 1 } } */
interface UnitEntry { lods: string[]; yaw?: number; size?: number; credit?: string }
const BASE = '/assets/';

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
      } catch (err) { console.warn(`[assets] ${id}: falling back to procedural model`, err); }
    }));
    return lodSets.size;
  })();
  return units;
}

/** Rescale a model in metres to the procedural convention: ~`size` units long, standing on y=0, facing +X. */
function normalize(root: THREE.Object3D, e: UnitEntry) {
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

const tinted = new Map<string, THREE.Material>();
/** Materials named TeamColor (asset-spec §1) take the owner's colour. */
function tint(obj: THREE.Object3D, color: string) {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const out = mats.map((mat) => {
      if (!/teamcolor/i.test(mat.name)) return mat;
      const key = mat.uuid + color;
      let t = tinted.get(key);
      if (!t) {
        t = mat.clone();
        const std = t as THREE.MeshStandardMaterial;
        if (std.color) std.color.set(color);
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
  if (lods.length === 1) return tint(lods[0].clone(true), color);
  const lod = new THREE.LOD();
  lods.forEach((m, i) => lod.addLevel(tint(m.clone(true), color), LOD_DIST[Math.min(i, LOD_DIST.length - 1)] * (i >= LOD_DIST.length ? i : 1)));
  return lod;
}
