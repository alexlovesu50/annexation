// Clouds to fly among, and the word over the target: what the battle in the air adds to the field below it.
import * as THREE from 'three';
import { KEPT } from './revive';
import type { Conditions, Sky2 } from '../shared/wego/conditions';

const MANY: Record<Sky2, number> = { clear: 9, haze: 9, overcast: 20, rain: 20, storm: 22, fog: 16, snow: 18 };

/** A soft heap of vapour, lit from above. */
function heap(k: number) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d', KEPT)!;
  const r = (n: number) => { const h = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return h - Math.floor(h); };
  for (let i = 0; i < 46; i++) {
    const t = r(i), wide = Math.sin(Math.PI * t), px = 34 + t * 188, py = 92 - r(i + 50) * 52 * wide, s = 12 + r(i + 99) * 24 * (0.4 + wide), up = 1 - py / 128, v = Math.round(205 + up * 60);
    const g = x.createRadialGradient(px, py, 0, px, py, s); g.addColorStop(0, `rgba(${Math.min(255, v)},${Math.min(255, v + 2)},${Math.min(255, v + 6)},.5)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    x.fillStyle = g; x.fillRect(px - s, py - s, s * 2, s * 2);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Heaps of cloud round the field at the height of the aircraft, thin ones below them: never in front of the fight. */
export function cloudBank(cond: Conditions, floor: number, size: number, lite: boolean, light: { sun: THREE.Color; sky: THREE.Color }) {
  const g = new THREE.Group(), n = Math.round(MANY[cond.sky] * (lite ? 0.6 : 1)), tex = [0, 1, 2].map(heap), r = (i: number) => { const h = Math.sin(i * 78.233 + 4.1) * 43758.5453; return h - Math.floor(h); };
  const c = light.sky.clone().multiplyScalar(0.8).add(light.sun.clone().multiplyScalar(0.55)), most = Math.max(c.r, c.g, c.b, 0.001); if (most > 1) c.multiplyScalar(1 / most);
  const dim = cond.sky === 'storm' ? 0.5 : cond.sky === 'rain' ? 0.7 : 1; c.multiplyScalar(dim);
  const put = (x: number, y: number, z: number, w: number, o: number, k: number) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex[k % 3], color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: true })); s.position.set(x, y, z); s.scale.set(w, w * 0.45, 1); g.add(s);
  };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r(i) * 0.5, d = size * (0.62 + r(i + 30) * 0.75), y = floor + 0.2 + r(i + 60) * 2.6, w = 2.6 + r(i + 90) * 3.4;
    put(Math.cos(a) * d, y, Math.sin(a) * d, w, 0.85, i); put(Math.cos(a) * d + w * 0.35, y - 0.12, Math.sin(a) * d + 0.4, w * 0.7, 0.8, i + 1);
  }
  for (let i = 0; i < n / 2; i++) put((r(i + 200) - 0.5) * size * 0.95, floor + 0.05, (r(i + 240) - 0.5) * size * 0.95, 1.5 + r(i + 270) * 1.6, cond.sky === 'clear' ? 0.28 : 0.42, i);
  return g;
}

/** A word that stays the same size on the screen. */
export function wordSprite(text: string, col = '#ffcf8a') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d', KEPT)!;
  x.font = '800 34px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 8; x.strokeStyle = 'rgba(0,0,0,.75)'; x.strokeText(text, 128, 34); x.fillStyle = col; x.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false, fog: false })); s.scale.set(0.11, 0.0275, 1); s.renderOrder = 5; return s;
}
