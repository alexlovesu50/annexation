// Units on the map: the sculpted models (assets.ts), standing on y=0, facing +X, about 1 unit long.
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

/** Relative length of each unit (its longest side; for aircraft usually the wingspan), so big and small
 *  units read apart at a glance: a carrier is ~1.8 destroyers, a bomber spans twice a fighter, self-propelled
 *  artillery is a tenth longer than a tank. Commissioned models are normalized to this in the unit manifest. */
export const UNIT_LENGTH: Record<UnitType, number> = {infantry: 0.85, general: 0.6, mech: 1, tank: 1, artillery: 1.1, sam: 1.05, aaa: 0.9, fighter: 0.95, bomber: 1.9, submarine: 1.35, destroyer: 1.4, cruiser: 1.65, transport: 1.6, battleship: 2, carrier: 2.5};

export function buildUnit(type: UnitType, color: string) {
  const real = realUnit(type, color);
  if (real) return real;
  // the model is still on its way: a plain game piece in the owner's colour stands in
  const g = new THREE.Group(), c = ownerMat(color), k = UNIT_LENGTH[type];
  p(g, cyl, dark, [0.5 * k, 0.05, 0.5 * k], [0, 0.025, 0]);
  p(g, cyl, c, [0.34 * k, 0.16, 0.34 * k], [0, 0.13, 0]);
  p(g, sph, c, [0.24 * k, 0.2, 0.24 * k], [0, 0.26, 0]);
  const w = new THREE.Group(); w.add(g);   // callers set the scale of what they get back
  return w;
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
