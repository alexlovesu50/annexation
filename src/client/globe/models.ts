// Procedural low-poly unit models. Built facing +X, standing on y=0, about 1 unit long.
import * as THREE from 'three';
import { KEPT } from '../revive';
import type { UnitType } from '../../shared/types';
import { realUnit } from './assets';

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const sph = new THREE.SphereGeometry(0.5, 12, 8);
const cone = new THREE.ConeGeometry(0.5, 1, 12);

const dark = new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.7, metalness: 0.3 });
const steel = new THREE.MeshStandardMaterial({ color: 0x8a93a3, roughness: 0.45, metalness: 0.6 });
const gold = new THREE.MeshStandardMaterial({ color: 0xf0b429, roughness: 0.3, metalness: 0.8, emissive: 0x442c00 });
const glass = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, roughness: 0.1, metalness: 0.2, emissive: 0x1a3a55 });
const owned = new Map<string, THREE.MeshStandardMaterial>();
export function ownerMat(color: string) {
  let m = owned.get(color);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.25, emissive: new THREE.Color(color).multiplyScalar(0.12) }); owned.set(color, m); }
  return m;
}

function p(g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, s: [number, number, number], at: [number, number, number], rot: [number, number, number] = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(...s); m.position.set(...at); m.rotation.set(...rot);
  m.castShadow = true;
  g.add(m);
  return m;
}
const H = Math.PI / 2;

function soldier(g: THREE.Group, c: THREE.Material, x: number, z: number) {
  p(g, cyl, c, [0.16, 0.42, 0.16], [x, 0.21, z]);
  p(g, sph, steel, [0.15, 0.13, 0.15], [x, 0.5, z]);
  p(g, box, dark, [0.36, 0.03, 0.03], [x + 0.12, 0.33, z + 0.08], [0, 0, 0.5]);
}
function wheels(g: THREE.Group, xs: number[], z: number, r: number) {
  for (const x of xs) for (const s of [-1, 1]) p(g, cyl, dark, [r * 2, 0.08, r * 2], [x, r, s * z], [H, 0, 0]);
}
function hull(g: THREE.Group, c: THREE.Material, len: number, w: number, h: number) {
  p(g, box, dark, [len, h, w], [0, h / 2, 0]);
  p(g, cone, dark, [w, len * 0.25, h * 1.6], [len / 2 + len * 0.12, h / 2, 0], [0, 0, -H]);
  p(g, box, c, [len * 0.98, 0.02, w * 0.9], [0, h + 0.01, 0]);
}
function turret(g: THREE.Group, x: number, y: number, len = 0.3) {
  p(g, cyl, steel, [0.14, 0.07, 0.14], [x, y, 0]);
  p(g, cyl, steel, [0.03, len, 0.03], [x + len / 2, y + 0.02, 0], [0, 0, -H]);
}

const builders: Record<UnitType, (c: THREE.Material) => THREE.Group> = {
  infantry: (c) => { const g = new THREE.Group(); soldier(g, c, -0.2, -0.15); soldier(g, c, 0.15, 0.12); soldier(g, c, -0.25, 0.25); return g; },
  mech: (c) => {
    const g = new THREE.Group();
    p(g, box, c, [0.9, 0.3, 0.46], [0, 0.32, 0]);
    p(g, box, c, [0.3, 0.16, 0.46], [0.42, 0.25, 0], [0, 0, 0.6]);
    wheels(g, [-0.3, 0, 0.3], 0.25, 0.1);
    turret(g, -0.05, 0.52, 0.25);
    return g;
  },
  tank: (c) => {
    const g = new THREE.Group();
    p(g, box, dark, [0.95, 0.16, 0.18], [0, 0.1, 0.24]); p(g, box, dark, [0.95, 0.16, 0.18], [0, 0.1, -0.24]);
    p(g, box, c, [0.9, 0.18, 0.5], [0, 0.26, 0]);
    p(g, box, c, [0.42, 0.16, 0.36], [-0.05, 0.43, 0]);
    p(g, cyl, steel, [0.05, 0.6, 0.05], [0.45, 0.44, 0], [0, 0, -H]);
    return g;
  },
  artillery: (c) => {
    const g = new THREE.Group();
    wheels(g, [-0.1], 0.22, 0.17);
    p(g, box, c, [0.08, 0.3, 0.42], [0.05, 0.3, 0]);
    p(g, cyl, steel, [0.07, 0.8, 0.07], [0.15, 0.45, 0], [0, 0, -H + 0.5]);
    p(g, box, dark, [0.6, 0.05, 0.06], [-0.4, 0.1, 0.1], [0, 0.3, 0.15]);
    p(g, box, dark, [0.6, 0.05, 0.06], [-0.4, 0.1, -0.1], [0, -0.3, 0.15]);
    return g;
  },
  general: (c) => {
    const g = new THREE.Group();
    p(g, cyl, gold, [0.5, 0.08, 0.5], [0, 0.04, 0]);
    p(g, cyl, steel, [0.03, 0.9, 0.03], [0, 0.5, 0]);
    p(g, box, c, [0.42, 0.26, 0.02], [0.22, 0.8, 0]);
    p(g, sph, gold, [0.08, 0.08, 0.08], [0, 0.96, 0]);
    soldier(g, c, -0.15, 0.12);
    return g;
  },
  cruiser: (c) => { const g = new THREE.Group(); hull(g, c, 0.9, 0.24, 0.12); p(g, box, steel, [0.25, 0.16, 0.14], [-0.05, 0.2, 0]); turret(g, 0.25, 0.15); turret(g, -0.3, 0.15); return g; },
  destroyer: (c) => { const g = new THREE.Group(); hull(g, c, 0.75, 0.18, 0.1); p(g, box, steel, [0.18, 0.13, 0.1], [-0.1, 0.17, 0]); p(g, cyl, dark, [0.06, 0.15, 0.06], [-0.2, 0.25, 0]); turret(g, 0.2, 0.13, 0.2); return g; },
  battleship: (c) => {
    const g = new THREE.Group(); hull(g, c, 1.1, 0.3, 0.14);
    p(g, box, steel, [0.3, 0.22, 0.18], [-0.05, 0.25, 0]); p(g, box, steel, [0.12, 0.2, 0.1], [-0.05, 0.45, 0]);
    turret(g, 0.3, 0.18, 0.35); turret(g, 0.12, 0.2, 0.3); turret(g, -0.38, 0.18, 0.35);
    return g;
  },
  carrier: (c) => {
    const g = new THREE.Group();
    p(g, box, dark, [1.1, 0.14, 0.3], [0, 0.07, 0]);
    p(g, box, c, [1.2, 0.03, 0.38], [0.02, 0.15, 0]);
    p(g, box, steel, [0.16, 0.2, 0.06], [-0.1, 0.27, -0.15]);
    p(g, box, glass, [1.0, 0.005, 0.01], [0.02, 0.17, 0]);
    return g;
  },
  submarine: (c) => {
    const g = new THREE.Group();
    p(g, cyl, dark, [0.18, 0.75, 0.18], [0, 0.05, 0], [0, 0, H]);
    p(g, sph, dark, [0.18, 0.18, 0.18], [0.37, 0.05, 0]); p(g, sph, dark, [0.18, 0.18, 0.18], [-0.37, 0.05, 0]);
    p(g, box, c, [0.18, 0.16, 0.06], [0.05, 0.18, 0]);
    return g;
  },
  transport: (c) => {
    const g = new THREE.Group(); hull(g, c, 0.85, 0.26, 0.12);
    for (const x of [0.2, 0, -0.2]) p(g, box, c, [0.16, 0.1, 0.18], [x, 0.18, 0]);
    p(g, box, steel, [0.12, 0.2, 0.2], [-0.35, 0.22, 0]);
    return g;
  },
  fighter: (c) => {
    const g = new THREE.Group();
    p(g, cyl, c, [0.12, 0.7, 0.12], [0, 0, 0], [0, 0, -H]);
    p(g, cone, c, [0.12, 0.22, 0.12], [0.46, 0, 0], [0, 0, -H]);
    p(g, box, c, [0.26, 0.02, 0.7], [-0.05, 0, 0]);
    p(g, box, c, [0.14, 0.02, 0.3], [-0.32, 0, 0]);
    p(g, box, c, [0.14, 0.18, 0.02], [-0.32, 0.08, 0]);
    p(g, sph, glass, [0.14, 0.08, 0.08], [0.18, 0.06, 0]);
    return g;
  },
  sam: (c) => {
    const g = new THREE.Group();
    p(g, box, c, [0.9, 0.22, 0.4], [0, 0.28, 0]);
    wheels(g, [-0.3, 0, 0.3], 0.22, 0.1);
    for (const z of [-0.09, 0.09]) for (const y of [0, 0.1]) p(g, cyl, steel, [0.07, 0.75, 0.07], [-0.05, 0.55 + y, z], [0, 0, -H + 0.7]);
    p(g, box, dark, [0.18, 0.12, 0.3], [0.38, 0.44, 0]);
    return g;
  },
  aaa: (c) => {
    const g = new THREE.Group();
    p(g, box, dark, [0.85, 0.16, 0.16], [0, 0.1, 0.22]); p(g, box, dark, [0.85, 0.16, 0.16], [0, 0.1, -0.22]);
    p(g, box, c, [0.8, 0.18, 0.44], [0, 0.26, 0]);
    p(g, box, c, [0.34, 0.2, 0.34], [-0.05, 0.45, 0]);
    for (const z of [-0.07, 0.07]) p(g, cyl, steel, [0.035, 0.6, 0.035], [0.18, 0.66, z], [0, 0, -H + 0.8]);
    p(g, cyl, steel, [0.2, 0.03, 0.2], [-0.15, 0.6, 0]);
    return g;
  },
  bomber: (c) => {
    const g = new THREE.Group();
    p(g, cyl, c, [0.17, 0.95, 0.17], [0, 0, 0], [0, 0, -H]);
    p(g, sph, c, [0.17, 0.17, 0.17], [0.47, 0, 0]);
    p(g, box, c, [0.24, 0.025, 1.15], [0.02, 0, 0]);
    p(g, box, c, [0.14, 0.02, 0.42], [-0.42, 0, 0]);
    p(g, box, c, [0.14, 0.2, 0.02], [-0.42, 0.09, 0]);
    for (const z of [-0.42, -0.2, 0.2, 0.42]) p(g, cyl, steel, [0.06, 0.16, 0.06], [0.08, -0.04, z], [0, 0, -H]);
    return g;
  },
};

/** Relative length of each unit (its longest side; for aircraft usually the wingspan), so big and small
 *  units read apart at a glance: a carrier is ~1.8 destroyers, a bomber spans twice a fighter, self-propelled
 *  artillery is a tenth longer than a tank. Commissioned models are normalized to this in the unit manifest. */
export const UNIT_LENGTH: Record<UnitType, number> = {infantry: 0.85, general: 0.6, mech: 1, tank: 1, artillery: 1.1, sam: 1.05, aaa: 0.9, fighter: 0.95, bomber: 1.9, submarine: 1.35, destroyer: 1.4, cruiser: 1.65, transport: 1.6, battleship: 2, carrier: 2.5};

export function buildUnit(type: UnitType, color: string) {
  const real = realUnit(type, color);
  if (real) return real;
  const m = builders[type](ownerMat(color));
  m.scale.multiplyScalar(UNIT_LENGTH[type]);
  const g = new THREE.Group(); g.add(m);   // callers set the scale of what they get back
  return g;
}

// count badge sprites
const badgeCache = new Map<string, THREE.SpriteMaterial>();
export function badge(n: number, color: string) {
  const key = n + color;
  let m = badgeCache.get(key);
  if (!m) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d', KEPT)!;
    c.fillStyle = '#0b1220'; c.strokeStyle = color; c.lineWidth = 6;
    c.beginPath(); c.arc(32, 32, 27, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.font = '800 34px Inter, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(n), 32, 34);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true });
    badgeCache.set(key, m);
  }
  const s = new THREE.Sprite(m);
  s.renderOrder = 10;
  return s;
}
