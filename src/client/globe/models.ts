// Units on the map: the sculpted models (assets.ts), standing on y=0, facing +X, about 1 unit long.
import * as THREE from 'three';
import { KEPT } from '../revive';
import type { UnitType } from '../../shared/types';
import { realUnit } from './assets';
import type { Gear } from './gear';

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
 *  units read apart at a glance: a carrier is more than two destroyers long, a bomber spans twice a fighter,
 *  self-propelled artillery is a tenth longer than a tank. The models are drawn to these lengths. */
export const UNIT_LENGTH: Record<UnitType, number> = {infantry: 0.85, general: 0.6, mech: 1, tank: 1, artillery: 1.1, sam: 1.05, aaa: 0.9, fighter: 0.95, bomber: 1.9, submarine: 1, destroyer: 1.2, cruiser: 1.55, transport: 1.75, battleship: 2.2, carrier: 2.8};

/** `faces`: the skins of the people in it (people.ts). `far`: it is also seen from afar, in one piece. */
export function buildUnit(type: UnitType, color: string, gear?: Gear, faces?: number[], far = false) {
  const real = realUnit(type, color, gear, faces, far);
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

/** How many cities stand here: a dark plate under a skyline in the nation's colour. Troops are counted on a flag instead (see
 *  flagBadge), so that the two are told apart by their outline alone. `laurel`: the capital of a founding member. */
export function badge(n: number | string, color: string, capital = false, laurel = false) {
  return drawn(n + color + capital + laurel, (c) => {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    if (typeof n === 'string') { disc(c, 34, 25, '#0b1220', color, 6); c.fillStyle = '#fff'; c.font = '800 28px Inter, sans-serif'; c.fillText(n, 32, 36); return; }   // "+3": what found no room
    const gold = c.createLinearGradient(8, 6, 56, 62); gold.addColorStop(0, '#f6e7b8'); gold.addColorStop(0.45, '#c9a254'); gold.addColorStop(0.7, '#a37c35'); gold.addColorStop(1, '#ecd595');
    if (laurel) {
      for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
        const a = Math.PI / 2 - side * (0.22 + i * 0.36), x = 32 + Math.cos(a) * 26.5, y = 35 + Math.sin(a) * 26.5;
        for (const out of [1, -1]) { c.save(); c.translate(x, y); c.rotate(a - side * (Math.PI / 2 - out * 0.62)); c.beginPath(); c.ellipse(4, 0, 5.4 - i * 0.25, 2.1, 0, 0, Math.PI * 2); c.fillStyle = gold; c.strokeStyle = '#0a0e17'; c.lineWidth = 1.6; c.stroke(); c.fill(); c.restore(); }
      }
      c.translate(32, 35); c.scale(0.72, 0.72); c.translate(-32, -34);
    }
    // the skyline: of the capital the middle tower is left out for its star
    c.beginPath();
    for (const [x, y, w] of capital ? [[9, 17, 11], [44, 14, 11]] : [[10, 16, 11], [24, 4, 15], [42, 11, 11]]) c.rect(x, y, w, 30 - y);
    c.strokeStyle = '#0a0e17'; c.lineWidth = 5; c.stroke(); c.fillStyle = color; c.fill();
    c.beginPath(); c.roundRect(5, 25, 54, 36, 5); c.strokeStyle = '#0a0e17'; c.lineWidth = 5; c.stroke(); c.fillStyle = '#0b1220'; c.fill();
    c.strokeStyle = capital ? gold : color; c.lineWidth = 4; c.beginPath(); c.roundRect(6, 26, 52, 34, 4); c.stroke();
    if (capital) { c.strokeStyle = color; c.lineWidth = 2.6; c.beginPath(); c.roundRect(9.6, 29.6, 44.8, 26.8, 2); c.stroke(); }
    c.fillStyle = capital ? '#fbf3dc' : '#fff'; c.font = `800 ${capital ? 26 : 30}px Inter, sans-serif`; c.fillText(String(n), 32, 44.6);
    if (!capital) return;
    c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? 4.2 : 10; c.lineTo(32 + Math.cos(a) * q, 13 + Math.sin(a) * q); } c.closePath();
    c.strokeStyle = '#0a0e17'; c.lineWidth = 4; c.stroke(); c.fillStyle = gold; c.fill();
  });
}
/** How many units stand here: the colours of the nation on a staff. */
export function flagBadge(n: number, color: string) {
  return drawn('flag' + n + color, (c) => {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath(); c.moveTo(8, 5); c.lineTo(8, 60); c.strokeStyle = '#0a0e17'; c.lineWidth = 9; c.stroke();
    c.beginPath(); c.moveTo(9, 8); c.lineTo(61, 8); c.lineTo(52, 26); c.lineTo(61, 44); c.lineTo(9, 44); c.closePath();
    c.strokeStyle = '#0a0e17'; c.lineWidth = 6; c.stroke(); c.fillStyle = color; c.fill(); c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineWidth = 2.2; c.stroke();
    c.beginPath(); c.moveTo(8, 5); c.lineTo(8, 60); c.strokeStyle = '#f4f1e8'; c.lineWidth = 4; c.stroke();
    c.font = '800 31px Inter, sans-serif'; c.lineWidth = 6; c.strokeStyle = 'rgba(10,14,23,.9)'; c.strokeText(String(n), 31, 27.4); c.fillStyle = '#fff'; c.fillText(String(n), 31, 27.4);
  });
}

/** What hangs over a territory: next turn's weather, pirates, radiation with the turns it lasts. */
export type Mark = { tile: number; kind: 'overcast' | 'rain' | 'storm' | 'snow' | 'fog' | 'haze' | 'pirates' | 'fallout'; n?: number };
export function markBadge({ kind, n }: Mark) {
  return drawn(kind + (n ?? ''), (c) => {
    /** An enamelled disc: lit from above, a fine rim, its own shadow. */
    const face = (top: string, foot: string, rim: string) => {
      const g = c.createLinearGradient(0, 7, 0, 57); g.addColorStop(0, top); g.addColorStop(1, foot);
      c.save(); c.shadowColor = 'rgba(0,0,0,.65)'; c.shadowBlur = 7; c.shadowOffsetY = 2; c.beginPath(); c.arc(32, 32, 26, 0, 7); c.fillStyle = '#070b13'; c.fill(); c.restore();
      c.beginPath(); c.arc(32, 32, 24, 0, 7); c.fillStyle = g; c.fill(); c.strokeStyle = rim; c.lineWidth = 2.4; c.stroke();
    };
    const cloud = (x: number, y: number, k: number, top: string, foot: string) => {
      const g = c.createLinearGradient(0, y - 14 * k, 0, y + 7 * k); g.addColorStop(0, top); g.addColorStop(1, foot); c.fillStyle = g;
      c.beginPath(); c.arc(x - 9 * k, y, 6.8 * k, 0, 7); c.arc(x - 1 * k, y - 5 * k, 9.2 * k, 0, 7); c.arc(x + 9.4 * k, y - 0.6 * k, 7.2 * k, 0, 7); c.roundRect(x - 15.8 * k, y - 1 * k, 32.4 * k, 7.8 * k, 3.9 * k); c.fill();
    };
    const lines = (list: [number, number, number, number][], color: string, w: number) => { c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; for (const [x, y, u, v] of list) { c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.stroke(); } };
    if (kind === 'overcast') { face('#5d7086', '#2f3d50', '#c4d0dc'); cloud(38, 27, 0.78, '#a9b7c6', '#8494a6'); cloud(29.5, 37, 1.02, '#ffffff', '#cfd9e3'); }
    if (kind === 'rain') { face('#3f78b4', '#17355c', '#8cc4f2'); cloud(32, 28, 1.02, '#ffffff', '#c3d3e4'); lines([[23, 41, 20.6, 48], [32, 41, 29, 50], [41, 41, 38.6, 48]], '#9fdcff', 3.2); }
    if (kind === 'storm') {
      face('#4b4470', '#17142c', '#ffd257'); cloud(32, 27, 1.02, '#d6d9e8', '#8d92ac'); lines([[21.5, 41, 19.5, 47], [44, 41, 42, 47]], '#9fdcff', 3);
      c.beginPath(); for (const [x, y] of [[35.5, 28], [25, 42.5], [31.4, 42.5], [28, 54], [40.5, 38.6], [33.8, 38.6]]) c.lineTo(x, y); c.closePath(); c.lineJoin = 'round'; c.strokeStyle = '#17142c'; c.lineWidth = 2.6; c.stroke(); c.fillStyle = '#ffd646'; c.fill();
    }
    if (kind === 'snow') {
      face('#7fb4d8', '#3a6a93', '#eef8ff'); cloud(32, 27, 1.02, '#ffffff', '#dbe8f3');
      for (const [x, y, r] of [[22.5, 43, 3.6], [33, 47.5, 4], [43, 42.5, 3.6]]) lines([0, 1, 2].map((q) => { const a = (q * Math.PI) / 3 + Math.PI / 6; return [x - Math.cos(a) * r, y - Math.sin(a) * r, x + Math.cos(a) * r, y + Math.sin(a) * r]; }), '#ffffff', 1.7);
    }
    if (kind === 'fog') { face('#8b98a5', '#4d5966', '#e4eaef'); lines([[21, 22, 40, 22], [16.5, 29, 34, 29], [41, 29, 47, 29], [18, 36, 24, 36], [31, 36, 47.5, 36], [22, 43, 42, 43]], '#ffffff', 3.4); }
    if (kind === 'haze') {
      face('#c99a55', '#6d4a25', '#f4d9a4'); const g = c.createLinearGradient(0, 15, 0, 36); g.addColorStop(0, '#fff0bd'); g.addColorStop(1, '#ffb84d');
      c.beginPath(); c.arc(32, 31, 11, Math.PI, 0); c.fillStyle = g; c.fill(); lines([[17, 36, 47, 36], [20, 42.5, 33, 42.5], [39, 42.5, 44, 42.5], [26, 49, 38, 49]], '#fff3d8', 3);
    }
    if (kind === 'pirates') {
      face('#4a1f26', '#14090c', '#ec5f57'); c.fillStyle = '#f7f2e7'; c.beginPath(); c.arc(32, 28, 13, 0, 7); c.fill(); c.beginPath(); c.roundRect(25, 36, 14, 10, 2.5); c.fill();
      c.fillStyle = '#1a1114'; for (const x of [26.8, 37.2]) { c.beginPath(); c.arc(x, 28.5, 3.8, 0, 7); c.fill(); } c.beginPath(); c.moveTo(32, 32); c.lineTo(29.8, 36); c.lineTo(34.2, 36); c.fill(); for (const x of [29.2, 33.6]) c.fillRect(x, 41, 1.6, 5);
    }
    if (kind === 'fallout') {
      disc(c, 26, 23, '#fff3b0', '#15130a', 3); disc(c, 26, 20.5, '#facc15', '#facc15', 1); c.fillStyle = '#15130a';
      for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + Math.PI / 3 + (i * 2 * Math.PI) / 3; c.beginPath(); c.arc(32, 26, 17, a - Math.PI / 6, a + Math.PI / 6); c.arc(32, 26, 6, a + Math.PI / 6, a - Math.PI / 6, true); c.fill(); }
      c.beginPath(); c.arc(32, 26, 3.6, 0, 7); c.fill();
      if (n) { c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 19px Inter, sans-serif'; c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = '#15130a'; c.strokeText(String(n), 32, 53); c.fillStyle = '#fde047'; c.fillText(String(n), 32, 53); }
    }
  });
}
