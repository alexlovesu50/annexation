// The surfaces of skinBake.ts on the graphics card: one stack of repeating squares that every material picks from by
// number. They are drawn in a worker while the game loads; until then everything has a plain, even surface.
import * as THREE from 'three';
import { onTouch } from './pace';
import { SKINS, skinNo, type Skin } from './skinBake';

export { skinNo, type Skin };

let stack: THREE.DataArrayTexture | null = null, drawn: () => void;
/** Once the surfaces are in place of the plain grey they start as. */
export const skinned = new Promise<void>((r) => { drawn = r; });
export function skins() {
  if (stack) return stack;
  const N = SKINS.length, S = onTouch() ? 256 : 512, t = new THREE.DataArrayTexture(new Uint8Array(N * 4).fill(128), 1, 1, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = onTouch() ? 2 : 8;
  t.needsUpdate = true; stack = t;
  if (typeof Worker === 'undefined') { drawn(); return t; }
  const all = new Uint8Array(S * S * 4 * N).fill(128), of = Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2))); let busy = of;
  const end = (w: Worker) => { w.terminate(); if (--busy) return; t.dispose(); t.image = { data: all, width: S, height: S, depth: N }; t.needsUpdate = true; drawn(); };
  for (let from = 0; from < of; from++) {
    const w = new Worker(new URL('./skinWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ i: number; d: Uint8Array } | null>) => { if (e.data) all.set(e.data.d, e.data.i * S * S * 4); else end(w); };
    w.onerror = () => end(w);   // what it had not drawn stays plain
    w.postMessage({ size: S, from, of });
  }
  return t;
}

/** For the fragment shader: look a surface up, and lean the normal as it says (`q` = where on the surface). */
export const SKIN_GLSL = `
  uniform sampler2DArray skins;
  vec3 leaned(vec3 n, vec3 eye, vec2 dx, vec2 dy, vec2 slope) {
    vec3 a = dFdx(eye), b = dFdy(eye), p = cross(b, n), q = cross(n, a), T = p * dx.x + q * dy.x, B = p * dx.y + q * dy.y;
    float d = max(dot(T, T), dot(B, B));
    return d > 0.0 ? normalize(n + (T * slope.x + B * slope.y) * inversesqrt(d) * (gl_FrontFacing ? 1.0 : -1.0)) : n;
  }`;

// How a model wears its surfaces: `skin` on every corner holds where it lies there, which surface it is (with the way
// it was laid on, times 32) and how many squares go to one unit of the model.
/** Which axis a face looks along: 0 the x axis, 1 up, 2 the z axis. */
export const axisOf = (n: ArrayLike<number>) => (Math.abs(n[1]) > 0.62 ? 1 : Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2);
/** Laid on flat along one of the axes. */
export function onSkin(p: ArrayLike<number>, axis: number, on: Skin, k: number): [number, number, number, number] {
  return [(axis ? p[0] : p[2]) * k, (axis === 1 ? p[2] : p[1]) * k, skinNo(on) + 32 * axis, k];
}
/** Laid on a flat face of any direction: one way runs level, the other straight up the slope. */
export function onFace(p: ArrayLike<number>, n: ArrayLike<number>, on: Skin, k: number): [number, number, number, number] {
  return [...level(p, n, k), skinNo(on) + 96, k];
}
function level(p: ArrayLike<number>, n: ArrayLike<number>, k: number): [number, number] {
  const l = Math.hypot(n[0], n[2]);
  if (l < 0.05) return [p[0] * k, -p[2] * k];
  return [((p[0] * n[2] - p[2] * n[0]) / l) * k, (l * p[1] - (n[1] * (n[0] * p[0] + n[2] * p[2])) / l) * k];
}
/** How far a corner slides on its surface when it is moved by `d`. */
export function slid(d: ArrayLike<number>, n: ArrayLike<number>, code: number, k: number): [number, number] {
  const way = Math.floor(code / 32);
  return way === 3 ? level(d, n, k) : [(way ? d[0] : d[2]) * k, (way === 1 ? d[2] : d[1]) * k];
}
