// Trees, grown by rule: a trunk that forks into boughs, and sprays of leaves at their ends. Each kind has three shapes,
// for near by, for the middle distance and for afar; each shape is drawn many times over in one call (life.ts, woods.ts).
// A tree is 1 high, stands on y = 0, and its leaves are cut out of one small picture that is drawn here too.
import * as THREE from 'three';
import { KEPT } from '../revive';
import { rng, type V3 } from './cities/kit';
import { lit } from './glow';
import { onTouch } from './pace';

export type TreeKind = 'tree' | 'pine' | 'palm' | 'acacia';
export const TREES: TreeKind[] = ['tree', 'pine', 'palm', 'acacia'];
/** Near by, in the middle distance, from afar. */
export type Detail = 0 | 1 | 2;

// ---------- the picture the leaves are cut out of: 4 by 2 squares, in greys that take the colour of each tree ----------
const SPRAY = 0, NEEDLES = 1, FROND = 2, BARK = 3, BROAD = 4, FIR = 5, CROWN = 6, FEATHER = 7;
let sheet: THREE.Texture | null = null;
function leaves(): THREE.Texture {
  if (sheet) return sheet;
  const S = onTouch() ? 128 : 256, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 2;
  const c = cv.getContext('2d', KEPT)!, r = rng(41);
  const grey = (v: number) => { const g = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgb(${g},${g},${g})`; };
  const leaf = (x: number, y: number, l: number, w: number, a: number, v: number) => { c.fillStyle = grey(v); c.beginPath(); c.ellipse(x, y, l, w, a, 0, Math.PI * 2); c.fill(); };
  const cell = (n: number, f: () => void) => { c.save(); c.translate((n % 4) * S, Math.floor(n / 4) * S); c.beginPath(); c.rect(2, 2, S - 4, S - 4); c.clip(); c.scale(S / 256, S / 256); f(); c.restore(); };
  /** A heap of leaves, the lower ones in the shade of those above. */
  const heap = (x: number, y: number, rx: number, ry: number, n: number, size: number, from = 0.34, to = 0.95) => {
    for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()), px = x + Math.cos(a) * d * rx, py = y + Math.sin(a) * d * ry, up = (y + ry - py) / (2 * ry); leaf(px, py, size * (0.7 + r() * 0.6), size * 0.46, r() * 3.14, from + (to - from) * (0.25 * (i / n) + 0.5 * up + 0.25 * r())); }
  };
  cell(SPRAY, () => { c.strokeStyle = grey(0.3); c.lineWidth = 5; for (let i = 0; i < 7; i++) { const a = i * 0.9; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84); c.stroke(); } heap(128, 128, 104, 104, 190, 17); });
  cell(NEEDLES, () => {   // a bough seen from above, its tip at the top
    for (let i = 0; i < 26; i++) { const t = i / 25, y = 248 - t * 236, l = 100 * (1 - t) ** 0.8 * (0.8 + r() * 0.3) + 6; for (const s of [-1, 1]) { c.strokeStyle = grey(0.42 + 0.45 * r() + 0.1 * t); c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(128, y); c.quadraticCurveTo(128 + s * l * 0.5, y - 12, 128 + s * l, y - 20 - 12 * r()); c.stroke(); } }
    c.strokeStyle = grey(0.35); c.lineWidth = 6; c.beginPath(); c.moveTo(128, 254); c.lineTo(128, 20); c.stroke();
  });
  cell(FROND, () => {   // a palm leaf, its stalk at the foot
    for (let i = 0; i < 34; i++) { const t = i / 33, y = 250 - t * 240, l = 104 * Math.sin(Math.PI * (0.12 + 0.86 * t)) ** 0.7 + 4; for (const s of [-1, 1]) { c.strokeStyle = grey(0.5 + 0.4 * r()); c.lineWidth = 6.5; c.beginPath(); c.moveTo(128, y); c.lineTo(128 + s * l, y - 22 - 10 * r()); c.stroke(); } }
    c.strokeStyle = grey(0.95); c.lineWidth = 5; c.beginPath(); c.moveTo(128, 254); c.lineTo(128, 8); c.stroke();
  });
  cell(BARK, () => { c.fillStyle = grey(0.72); c.fillRect(0, 0, 256, 256); for (let i = 0; i < 260; i++) { c.fillStyle = grey(0.4 + r() * 0.55); c.fillRect(r() * 256, r() * 256, 3 + r() * 5, 18 + r() * 60); } });
  cell(BROAD, () => { c.fillStyle = grey(0.3); c.fillRect(119, 150, 18, 106); heap(128, 104, 100, 84, 420, 11, 0.22, 1); heap(88, 76, 44, 40, 70, 10, 0.5, 1); heap(168, 92, 46, 40, 70, 10, 0.42, 0.95); });
  cell(FIR, () => { c.fillStyle = grey(0.3); c.fillRect(121, 226, 14, 30); for (let i = 0; i < 620; i++) { const t = r(), tier = (t * 7) % 1, w = 92 * t * (0.72 + 0.34 * tier) + 3; leaf(128 + (r() * 2 - 1) * w, 8 + t * 222, 9, 4, 0.5 * (r() - 0.5), 0.24 + 0.5 * r() * (1 - 0.5 * tier) + 0.26 * (1 - tier)); } });
  cell(CROWN, () => heap(128, 128, 112, 112, 460, 11, 0.4, 1));
  cell(FEATHER, () => { for (let i = 0; i < 9; i++) heap(28 + i * 25, 128 + (r() - 0.5) * 50, 32, 34, 34, 8, 0.4, 0.95); });
  const t = new THREE.CanvasTexture(cv); t.premultiplyAlpha = true; t.anisotropy = 4; return (sheet = t);
}

// ---------- growing ----------
/** What a corner is: bark or leaf; how far the wind moves it stands beside it. */
class Growth {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private uv: number[] = []; private part: number[] = [];
  constructor(private r: () => number) {}
  private v(p: V3, n: V3, c: V3, cell: number, u: number, w: number, leaf: number) {
    const l = Math.hypot(...n) || 1; this.pos.push(...p); this.nor.push(n[0] / l, n[1] / l, n[2] / l); this.col.push(...c);
    this.uv.push(((cell % 4) + 0.01 + u * 0.98) / 4, 1 - (Math.floor(cell / 4) + 0.01 + (1 - w) * 0.98) / 2); this.part.push(leaf, Math.max(0, p[1] - 0.1) ** 1.5);
  }
  /** A length of wood from `a` to `b`, `n` sides round. */
  wood(a: V3, b: V3, ra: number, rb: number, n: number, c: V3) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(Math.abs(d.x) > 0.9 ? 0 : 1, 0, Math.abs(d.x) > 0.9 ? 1 : 0).cross(d).normalize(), q = d.clone().cross(s);
    const at = (o: V3, r: number, k: number): [V3, V3] => { const g = (k * 2 * Math.PI) / n, x = Math.cos(g), y = Math.sin(g), m: V3 = [s.x * x + q.x * y, s.y * x + q.y * y, s.z * x + q.z * y]; return [[o[0] + m[0] * r, o[1] + m[1] * r, o[2] + m[2] * r], m]; };
    for (let k = 0; k < n; k++) { const [A, B, C, D] = [at(a, ra, k), at(a, ra, k + 1), at(b, rb, k + 1), at(b, rb, k)]; for (const [[p, m], u, w] of [[A, k, 0], [B, k + 1, 0], [C, k + 1, 1], [A, k, 0], [C, k + 1, 1], [D, k, 1]] as [[V3, V3], number, number][]) this.v(p, m, c, BARK, u / n, w, 0); }
    return this;
  }
  /** A flat piece of the picture: its middle, half its width and half its height as arrows. `heart`: the middle of the
   *  crown, away from which its light falls, so that many flat pieces look like one round crown. */
  card(cell: number, m: V3, x: V3, y: V3, heart: V3, shade: number, tone: V3 = [1, 1, 1], low = 0) {
    const q: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [a, b] = q[i], p: V3 = [m[0] + x[0] * a + y[0] * b, m[1] + x[1] * a + y[1] * b, m[2] + x[2] * a + y[2] * b], k = shade * (b < 0 ? 1 - low : 1);
      this.v(p, [p[0] - heart[0], p[1] - heart[1] + 0.12, p[2] - heart[2]], [tone[0] * k, tone[1] * k, tone[2] * k], cell, (a + 1) / 2, (b + 1) / 2, 1);
    }
    return this;
  }
  /** A length of a leaf that runs from `a` to `b`, `x` to either side of it; `v`, `w`: from where to where on its picture. */
  strip(cell: number, a: V3, b: V3, x: V3, v: number, w: number, heart: V3, shade: number) {
    const q: [V3, number, number][] = [[a, -1, v], [a, 1, v], [b, 1, w], [b, -1, w]];
    for (const i of [0, 1, 2, 0, 2, 3]) { const [o, k, t] = q[i], p: V3 = [o[0] + x[0] * k, o[1] + x[1] * k, o[2] + x[2] * k]; this.v(p, [p[0] - heart[0], p[1] - heart[1], p[2] - heart[2]], [shade, shade, shade], cell, (k + 1) / 2, t, 1); }
    return this;
  }
  /** A spray of leaves round a point: a few pieces that cross each other at random. */
  spray(cell: number, m: V3, size: number, n: number, heart: V3, shade: number) {
    const e = new THREE.Euler(), x = new THREE.Vector3(), y = new THREE.Vector3(), from = this.r() * 3;
    for (let i = 0; i < n; i++) {
      e.set(i === 0 ? -1.2 + this.r() * 0.5 : this.r() * 0.8 - 0.4, from + (i * Math.PI) / n, this.r() * 0.7 - 0.35);
      x.set(size, 0, 0).applyEuler(e); y.set(0, size, 0).applyEuler(e);
      this.card(cell, m, x.toArray() as V3, y.toArray() as V3, heart, shade * (0.88 + this.r() * 0.24));
    }
    return this;
  }
  done() {
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['uv', this.uv, 2], ['part', this.part, 2]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    return g;
  }
}
const BROWN: V3 = [0.16, 0.115, 0.075], RED: V3 = [0.17, 0.1, 0.06], TAN: V3 = [0.3, 0.22, 0.14];

const GROW: Record<TreeKind, (g: Growth, d: Detail, r: () => number) => void> = {
  tree(g, d, r) {
    const heart: V3 = [0, 0.62, 0];
    if (d === 2) { for (const a of [0.3, 1.87]) g.card(BROAD, [0, 0.5, 0], [Math.cos(a) * 0.43, 0, Math.sin(a) * 0.43], [0, 0.5, 0], [0, 0.4, 0], 0.8, undefined, 0.4); g.card(CROWN, [0, 0.66, 0], [0.42, 0, 0], [0, 0.06, -0.42], [0, 0.2, 0], 0.8); return; }
    const fork: V3 = [0.02, 0.34, 0.01]; g.wood([0, 0, 0], fork, 0.042, 0.028, d ? 3 : 6, BROWN);
    const n = d ? 6 : 15;
    for (let i = 0; i < n; i++) {   // the ends of the boughs, spread evenly over an egg
      const y = 1 - (1.72 * (i + 0.5)) / n, a = i * 2.39996 + r() * 0.5, q = Math.sqrt(Math.max(0, 1 - y * y)), far = 0.84 + r() * 0.28;
      const m: V3 = [Math.cos(a) * q * 0.29 * far, 0.63 + y * 0.235 * far, Math.sin(a) * q * 0.29 * far];
      if (!d && i % 2 === 0) g.wood(fork, [m[0] * 0.8, m[1] - 0.05, m[2] * 0.8], 0.018, 0.006, 3, BROWN);
      g.spray(SPRAY, m, d ? 0.25 : 0.165, d ? 2 : 3, heart, 0.62 + 0.38 * ((m[1] - 0.38) / 0.5));
    }
    if (!d) g.spray(CROWN, [0, 0.6, 0], 0.24, 2, heart, 0.42);   // the dark inside
  },
  pine(g, d, r) {
    if (d === 2) { for (const a of [0.2, 1.77]) g.card(FIR, [0, 0.5, 0], [Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36], [0, 0.5, 0], [0, 0.1, 0], 0.95, undefined, 0.3); g.card(CROWN, [0, 0.3, 0], [0.25, 0, 0], [0, 0.03, -0.25], [0, 0, 0], 0.7); return; }
    g.wood([0, 0, 0], [0, 0.94, 0], 0.03, 0.004, d ? 3 : 5, RED);
    const tiers = d ? 4 : 8, round = d ? 4 : 6;
    for (let t = 0; t < tiers; t++) {
      const u = t / (tiers - 1), y = 0.17 + u * 0.7, l = (0.31 * (1 - u) ** 0.85 + 0.05) * (d ? 1.1 : 1);
      for (let i = 0; i < round; i++) {
        const a = (i * 2 * Math.PI) / round + t * 0.7 + r() * 0.3, c = Math.cos(a), s = Math.sin(a), long = l * (0.86 + r() * 0.28), drop = 0.34 + 0.2 * (1 - u), w = long * (d ? 0.8 : 0.6);
        // a bough, hanging a little at its tip
        g.card(NEEDLES, [c * long * 0.5, y - long * drop * 0.5, s * long * 0.5], [-s * w, 0, c * w], [c * long * 0.5, -long * drop * 0.5, s * long * 0.5], [0, y - 0.22, 0], 0.72 + 0.28 * u + r() * 0.1);
      }
    }
    g.card(NEEDLES, [0, 0.93, 0], [0.035, 0, 0], [0, 0.07, 0], [0, 0.6, 0], 1).card(NEEDLES, [0, 0.93, 0], [0, 0, 0.035], [0, 0.07, 0], [0, 0.6, 0], 1);
  },
  palm(g, d, r) {
    const bend = 0.07, steps = d ? 2 : 5; let from: V3 = [0, 0, 0];
    for (let i = 1; i <= steps; i++) { const t = i / steps, to: V3 = [bend * t * t, 0.86 * t, 0]; g.wood(from, to, 0.028 - 0.012 * ((i - 1) / steps) + (i === 1 ? 0.008 : 0), 0.028 - 0.012 * t, d ? 3 : 6, TAN); from = to; }
    const n = d === 0 ? 13 : d === 1 ? 7 : 5, bits = d === 0 ? 3 : d === 1 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + r() * 0.3, c = Math.cos(a), s = Math.sin(a), rise = d ? 0.35 : 0.75 - (i / n) * 0.95, l = 0.36 + r() * 0.06, w = d ? 0.11 : 0.085;
      // a leaf in a few lengths, arching over
      const at = (t: number): V3 => [from[0] + c * l * t, from[1] + l * (rise * t - (0.55 + rise * 0.5) * t * t), s * l * t];
      for (let b = 0; b < bits; b++) { const A = at(b / bits), B = at((b + 1) / bits); g.strip(FROND, A, B, [-s * w, 0, c * w], b / bits, (b + 1) / bits, [from[0], from[1] - 0.3, 0], 0.8 + r() * 0.25); }
    }
  },
  acacia(g, d, r) {
    const heart: V3 = [0, 0.45, 0];
    if (d === 2) { for (const a of [0.3, 1.87]) g.card(FEATHER, [0, 0.8, 0], [Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62], [0, 0.32, 0], heart, 0.9); g.card(CROWN, [0, 0.84, 0], [0.56, 0, 0], [0, 0.03, -0.56], [0, 0.2, 0], 0.95).wood([0, 0, 0], [0, 0.7, 0], 0.03, 0.02, 3, BROWN); return; }
    g.wood([0, 0, 0], [0.02, 0.4, 0], 0.036, 0.026, d ? 3 : 6, BROWN);
    const n = d ? 4 : 9;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, q = Math.sqrt((i + 0.4) / n) * 0.42, m: V3 = [Math.cos(a) * q, 0.82 + r() * 0.07 - q * 0.12, Math.sin(a) * q];
      if (i % 2 || d) g.wood([0.02, 0.4, 0], [m[0] * 0.85, m[1] - 0.03, m[2] * 0.85], 0.018, 0.006, 3, BROWN);
      const s = d ? 0.3 : 0.2; g.card(CROWN, m, [s, 0, 0], [0, 0.05, -s], heart, 0.9 + r() * 0.15); const b = r() * 3; g.card(FEATHER, m, [Math.cos(b) * s, 0, Math.sin(b) * s], [0, s * 0.5, 0], heart, 0.72);
    }
  },
};
const grown = new Map<string, THREE.BufferGeometry>();
/** One kind of tree; `n`: which of its shapes. A copy of its own, as every user hangs its own numbers on it. */
export function treeShape(kind: TreeKind, detail: Detail, n = 0) {
  const key = kind + detail + n; let g = grown.get(key);
  if (!g) { const r = rng(n * 131 + TREES.indexOf(kind) * 17 + 3), w = new Growth(r); GROW[kind](w, detail, r); g = w.done(); grown.set(key, g); }
  return g.clone();
}

/** Leaves and bark as the light finds them: bark is rough and dull; a leaf has a faint waxy shine, and the sun shows
 *  through it from behind. `dye` on every tree is its own colour (and how large it is, for the wind).
 *  `over`: in the open country, the colours of the map's nations and its fog lie on the trees too (ground.ts); `far`: how
 *  far off the last of them stand, and how tall they are now (0 … 1). Without it they come and go with the life of a town. */
export function leafage(over?: { value: THREE.Texture }, far?: { value: THREE.Vector2 }) {
  const soft = !onTouch();
  const m = new THREE.MeshStandardMaterial({ map: leaves(), vertexColors: true, roughness: 0.66, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: soft });
  m.userData.dim = true;
  m.onBeforeCompile = (s) => {
    if (over && far) { s.uniforms.over = over; s.uniforms.far = far; }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 part; attribute vec4 dye; uniform float clock; varying float vLeaf; varying vec3 vDye;${over ? ' uniform sampler2D over; uniform vec2 far; varying vec4 vVeil;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLeaf = part.x; vDye = mix(vec3(1.0), dye.rgb, part.x);
        vec3 root = instanceMatrix[3].xyz; float gust = clock * 1.1 + dot(root, vec3(310.0, 170.0, 230.0));
        transformed.xz += part.y * vec2(0.022 * sin(gust) + 0.012 * sin(gust * 2.3 + 1.0), 0.016 * cos(gust * 0.8)) + part.x * 0.006 * sin(clock * 3.1 + position.zx * 23.0 + gust);
        ${over ? `
        transformed *= far.y * smoothstep(far.x, far.x * 0.72, distance(cameraPosition, root));
        vec3 up = normalize(root); vec2 on = vec2(fract(atan(up.z, -up.x) / 6.2831853 + 1.0), asin(clamp(up.y, -1.0, 1.0)) / 3.1415927 + 0.5);
        vVeil = textureLod(over, on, 1.0); vVeil.rgb = min(vec3(1.0), vVeil.rgb / max(vVeil.a, 0.004)); vVeil.rgb = mix(vVeil.rgb / 12.92, pow((vVeil.rgb + 0.055) / 1.055, vec3(2.4)), step(0.04045, vVeil.rgb));
        vVeil.a *= 1.0 - mix(0.25, 0.86, smoothstep(0.03, 0.15, max(vVeil.r, max(vVeil.g, vVeil.b))));` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vLeaf; varying vec3 vDye;${over ? ' varying vec4 vVeil;' : ''}`)
      // the picture grows thinner as it gets smaller: what is left of it is made up for, or far trees would turn bald
      .replace('#include <map_fragment>', `
        vec4 cut = texture2D(map, vMapUv); cut.rgb /= max(cut.a, 0.004); { vec2 px = fwidth(vMapUv) * vec2(textureSize(map, 0)); cut.a *= 1.0 + 0.22 * max(0.0, log2(max(px.x, px.y))); }
        diffuseColor.rgb *= cut.rgb * cut.rgb * vDye; diffuseColor.a = vLeaf < 0.5 ? 1.0 : cut.a;`)
      .replace('#include <alphatest_fragment>', soft ? `
        diffuseColor.a = vLeaf < 0.5 ? 1.0 : clamp((diffuseColor.a - 0.5) / max(fwidth(diffuseColor.a), 0.001) + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.02) discard;` : 'if (diffuseColor.a < 0.5) discard;')
      .replace('#include <color_fragment>', `#include <color_fragment>${over ? `
        diffuseColor.rgb = mix(diffuseColor.rgb, vVeil.rgb * (0.25 + 1.2 * sqrt(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)))), vVeil.a);` : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.94, 0.58, vLeaf);')
      // leaves have no dark side: their light is that of the crown, whichever way the piece is turned
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3(mix(0.03, 0.045, vLeaf));')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += vLeaf * 0.32 * clamp(0.45 - 0.55 * dot(normal, directionalLights[0].direction), 0.0, 1.0) * directionalLights[0].color * BRDF_Lambert(diffuseColor.rgb * vec3(1.25, 1.2, 0.5));
        #endif`);
    if (!over) s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= live * 1.6) discard;');
    lit(m, s); s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = diffuseColor.a;');
  };
  m.customProgramCacheKey = () => 'leafage' + !!over;
  return m;
}
/** Greens of the leaves (and of needles, palms, dry country). */
export const LEAVES: Record<TreeKind, number[]> = {
  tree: [0x6f9440, 0x7fa148, 0x5f8538, 0x8ca650, 0x6b8a3a], pine: [0x46683c, 0x3e6040, 0x527246, 0x39583a],
  palm: [0x7f9f4a, 0x6f9444, 0x8aa552], acacia: [0x8d9a4c, 0x7f8f48, 0x9aa058],
};
