// Units on the map: the sculpted models (assets.ts), standing on y=0, facing +X, about 1 unit long.
import * as THREE from 'three';
import { KEPT } from '../revive';
import type { UnitType } from '../../shared/types';
import { realUnit } from './assets';

const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const sph = new THREE.SphereGeometry(0.5, 12, 8);

const dark = new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.7, metalness: 0.3 });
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
function drawn(key: string, draw: (c: CanvasRenderingContext2D) => void) {
  let m = badgeCache.get(key);
  if (!m) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d', KEPT)!;
    c.scale(2, 2); draw(c);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true });
    badgeCache.set(key, m);
  }
  const s = new THREE.Sprite(m);
  s.renderOrder = 10;
  return s;
}
const disc = (c: CanvasRenderingContext2D, y: number, r: number, fill: string, line: string, w: number) => { c.beginPath(); c.arc(32, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); c.strokeStyle = line; c.lineWidth = w; c.stroke(); };

export function badge(n: number | string, color: string, capital = false) {
  return drawn(n + color + capital, (c) => {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (!capital) { disc(c, 34, 25, '#0b1220', color, 6); c.fillStyle = '#fff'; c.font = '800 32px Inter, sans-serif'; c.fillText(String(n), 32, 36); return; }
    // the seat of government: the same badge within a fine ring of old gold, a small star set into it
    const gold = c.createLinearGradient(8, 6, 56, 62); gold.addColorStop(0, '#f6e7b8'); gold.addColorStop(0.45, '#c9a254'); gold.addColorStop(0.7, '#a37c35'); gold.addColorStop(1, '#ecd595');
    c.beginPath(); c.arc(32, 36, 26.6, 0, Math.PI * 2); c.fillStyle = 'rgba(8,11,18,.92)'; c.fill();
    c.beginPath(); c.arc(32, 36, 25, 0, Math.PI * 2); c.strokeStyle = gold; c.lineWidth = 2.8; c.stroke();
    disc(c, 36, 19.6, '#0b1220', color, 5);
    c.fillStyle = '#fbf3dc'; c.font = '700 25px Inter, sans-serif'; c.fillText(String(n), 32, 37.6);
    const star = (r: number) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; c.lineTo(32 + Math.cos(a) * q, 10.5 + Math.sin(a) * q); } c.closePath(); };
    star(7.4); c.lineJoin = 'round'; c.strokeStyle = '#0a0e17'; c.lineWidth = 4; c.stroke(); c.fillStyle = gold; c.fill();
  });
}

/** What hangs over a territory: next turn's weather, pirates, radiation with the turns it lasts. */
export type Mark = { tile: number; kind: 'cloudy' | 'storm' | 'pirates' | 'fallout'; n?: number };
export function markBadge({ kind, n }: Mark) {
  return drawn(kind + (n ?? ''), (c) => {
    const cloud = (x: number, y: number, k: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.arc(x - 9 * k, y, 6.5 * k, 0, 7); c.arc(x - 1 * k, y - 5 * k, 9 * k, 0, 7); c.arc(x + 9 * k, y - 0.5 * k, 7 * k, 0, 7); c.fill(); c.beginPath(); c.roundRect(x - 15.5 * k, y - 1 * k, 31.5 * k, 7.5 * k, 3.7 * k); c.fill(); };
    if (kind === 'cloudy') { disc(c, 32, 25, '#23364f', '#a9bdd3', 3); c.fillStyle = '#ffd24a'; c.beginPath(); c.arc(41, 24, 7.5, 0, 7); c.fill(); cloud(30, 36, 1, '#eef4fa'); }
    if (kind === 'storm') {
      disc(c, 32, 25, '#1b2436', '#ffce45', 3); cloud(32, 27, 1, '#c3cedb');
      c.strokeStyle = '#7cc4f5'; c.lineWidth = 2.6; c.lineCap = 'round'; for (const x of [22, 43]) { c.beginPath(); c.moveTo(x + 1.5, 38); c.lineTo(x - 1.5, 45); c.stroke(); }
      c.fillStyle = '#ffd24a'; c.beginPath(); for (const [x, y] of [[35, 31], [26.5, 42], [32, 42], [29, 52], [39, 39], [33, 39]]) c.lineTo(x, y); c.closePath(); c.fill();
    }
    if (kind === 'pirates') {
      disc(c, 32, 25, '#1a1114', '#e0564f', 3); c.fillStyle = '#f3efe6'; c.beginPath(); c.arc(32, 28, 13, 0, 7); c.fill(); c.beginPath(); c.roundRect(25, 36, 14, 10, 2.5); c.fill();
      c.fillStyle = '#1a1114'; for (const x of [26.8, 37.2]) { c.beginPath(); c.arc(x, 28.5, 3.8, 0, 7); c.fill(); } c.beginPath(); c.moveTo(32, 32); c.lineTo(29.8, 36); c.lineTo(34.2, 36); c.fill(); for (const x of [29.2, 33.6]) c.fillRect(x, 41, 1.6, 5);
    }
    if (kind === 'fallout') {
      disc(c, 26, 22, '#facc15', '#15130a', 3); c.fillStyle = '#15130a';
      for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + Math.PI / 3 + (i * 2 * Math.PI) / 3; c.beginPath(); c.arc(32, 26, 17, a - Math.PI / 6, a + Math.PI / 6); c.arc(32, 26, 6, a + Math.PI / 6, a - Math.PI / 6, true); c.fill(); }
      c.beginPath(); c.arc(32, 26, 3.6, 0, 7); c.fill();
      if (n) { c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 19px Inter, sans-serif'; c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = '#15130a'; c.strokeText(String(n), 32, 53); c.fillStyle = '#fde047'; c.fillText(String(n), 32, 53); }
    }
  });
}
