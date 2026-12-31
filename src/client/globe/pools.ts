// The ground under a nation's buildings in one territory: worn earth, paving or grass that fades into the land round
// it, and where sites meet they run together like drops of water, with one thin line in the owner's colour round the whole.
import * as THREE from 'three';
import { noise } from './ground';
import type { Disc } from './layout';
import { skinNo, skins } from './skins';

/** The line runs this far outside a site, as a part of its radius. */
export const RIM = 0.1;
/** A site; without `ground` (at sea) only the line is drawn. */
export type Site = Disc & { ground?: number; /** the height it is levelled to, on a slope */ level?: number };

let grain: THREE.Texture | null = null;
const mats = new Map<string, THREE.MeshStandardMaterial>();
function siteMat(color: string) {
  let m = mats.get(color);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, transparent: true, depthWrite: false });
  const own = new THREE.Color(color);
  m.onBeforeCompile = (s) => {
    s.uniforms.grain = { value: (grain ??= noise()) }; s.uniforms.own = { value: own }; s.uniforms.skins = { value: skins() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 soil; attribute vec3 place; varying vec4 vSoil; varying vec3 vPlace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoil = soil; vPlace = place;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSoil; varying vec3 vPlace; uniform sampler2D grain; uniform sampler2DArray skins; uniform vec3 own; vec4 sk;')
      .replace('#include <color_fragment>', `
        float a = texture2D(grain, vPlace.xy * 0.21).z, b = texture2D(grain, vPlace.xy * 0.83).z, d = vPlace.z;
        // paving, meadow or trodden earth, whichever the colour of the site stands for
        float on = vSoil.g > max(vSoil.r, vSoil.b) * 1.04 ? ${skinNo('grass')}.0 : vSoil.r > vSoil.b * 1.9 ? ${skinNo('soil')}.0 : ${skinNo('pave')}.0;
        sk = textureGrad(skins, vec3(vPlace.xy * 1.3, on), dFdx(vPlace.xy) * 1.3, dFdy(vPlace.xy) * 1.3); float c = mix(sk.z, 0.502, smoothstep(1.6, 2.6, vSoil.b / max(vSoil.r, 0.01)));   // water lies smooth
        float up = clamp((vSoil.a - 1.0) / 2.0, 0.0, 1.0), lie = max(1.0 - smoothstep(-0.3, 0.07, d + (a - 0.45) * 0.42 + (b - 0.45) * 0.3), up);
        vec3 land = mix(vec3(dot(vSoil.rgb, vec3(0.3, 0.59, 0.11))), vSoil.rgb, 0.7) * 0.62 * (0.42 + 0.5 * a + 0.45 * b + 0.17) * (1.0 + (c - 0.502) * 1.5);
        vec2 dd = vec2(dFdx(d), dFdy(d)), px = dFdx(vPlace.xy), py = dFdy(vPlace.xy);
        float unit = sqrt((dot(px, px) + dot(py, py)) * 0.5), off = abs(d - 0.1) / max(0.25, length(dd) / unit), line = 1.0 - smoothstep(0.013, 0.013 + unit * 1.2 + 0.004, off);
        diffuseColor = vec4(mix(land, own, line), max(lie * min(vSoil.a, 1.0) * mix(0.94, 1.0, up), line * 0.92));`);
  };
  m.customProgramCacheKey = () => 'site';
  mats.set(color, m); return m;
}

/** `at` gives the point on the globe for a point of the territory's map, `h` above the ground; `raised`: how much of
 *  that is a bank (0 … 1), which has to be seen whole, since the land below it is lower. */
export function pool(plots: Site[], color: string, at: (x: number, y: number, h: number) => THREE.Vector3, h: number, raised?: (x: number, y: number) => number) {
  const mean = plots.reduce((a, p) => a + p.r, 0) / plots.length, rim = mean * RIM, soft = plots.length > 1 ? mean * 0.19 : 1;
  const far = (x: number, y: number) => { if (plots.length === 1) return Math.hypot(x - plots[0].x, y - plots[0].y) - plots[0].r; let s = 0; for (const p of plots) s += Math.exp(-(Math.hypot(x - p.x, y - p.y) - p.r) / soft); return -soft * Math.log(s); };
  const pad = rim * 2.2, x0 = Math.min(...plots.map((p) => p.x - p.r)) - pad, x1 = Math.max(...plots.map((p) => p.x + p.r)) + pad, y0 = Math.min(...plots.map((p) => p.y - p.r)) - pad, y1 = Math.max(...plots.map((p) => p.y + p.r)) + pad;
  const step = Math.max(Math.min(...plots.map((p) => p.r)) * (raised ? 0.085 : 0.14), Math.max(x1 - x0, y1 - y0) / (raised ? 110 : 70)), nx = Math.ceil((x1 - x0) / step), ny = Math.ceil((y1 - y0) / step);
  const f = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => far(x0 + i * step, y0 + j * step)));
  // a gap closed in on all sides is filled
  const open = new Set<number>([0]), todo = [0];
  while (todo.length) { const c = todo.pop()!, i = c % (nx + 1), j = (c - i) / (nx + 1); for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { const k = b * (nx + 1) + a; if (a >= 0 && b >= 0 && a <= nx && b <= ny && f[b][a] > 0 && !open.has(k)) { open.add(k); todo.push(k); } } }
  f.forEach((row, j) => row.forEach((v, i) => { if (v > 0 && !open.has(j * (nx + 1) + i)) row[i] = -rim * 0.01; }));
  const o = at((x0 + x1) / 2, (y0 + y1) / 2, 0), pos: number[] = [], nor: number[] = [], soil: number[] = [], place: number[] = [], index: number[] = [], known = new Map<number, number>();
  const tones = plots.map((p) => new THREE.Color(p.ground ?? 0));
  const corner = (i: number, j: number) => {
    const key = j * (nx + 1) + i; let n = known.get(key); if (n !== undefined) return n;
    n = pos.length / 3; known.set(key, n);
    const x = x0 + i * step, y = y0 + j * step, v = at(x, y, h), up = v.clone().normalize(); pos.push(v.x - o.x, v.y - o.y, v.z - o.z); nor.push(up.x, up.y, up.z);
    // its colour comes from the sites near by, the nearest most
    let r = 0, g = 0, b = 0, a = 0, sum = 0;
    plots.forEach((p, q) => { const w = Math.exp(-(Math.hypot(x - p.x, y - p.y) - p.r) / (mean * 0.14)); r += tones[q].r * w; g += tones[q].g * w; b += tones[q].b * w; a += (p.ground === undefined ? 0 : 1) * w; sum += w; });
    soil.push(r / sum, g / sum, b / sum, a / sum + 4 * (raised?.(x, y) ?? 0)); place.push(x / mean, y / mean, f[j][i] / mean); return n;
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (Math.min(f[j][i], f[j][i + 1], f[j + 1][i], f[j + 1][i + 1]) > rim * 1.5) continue;
    const q = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)]; index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
  const g = new THREE.BufferGeometry();
  // which way round the cells lie depends on the map: the front is the side that looks up
  const V = (n: number) => new THREE.Vector3().fromArray(pos, n * 3), [p0, p1, p2] = index, face = V(p1).sub(V(p0)).cross(V(p2).sub(V(p0)));
  if (face.dot(o) < 0) index.reverse();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('soil', new THREE.Float32BufferAttribute(soil, 4)); g.setAttribute('place', new THREE.Float32BufferAttribute(place, 3)); g.setIndex(index);
  const m = new THREE.Mesh(g, siteMat(color)); m.receiveShadow = true; m.raycast = () => {}; m.renderOrder = 1; m.position.copy(o);
  return m;
}
