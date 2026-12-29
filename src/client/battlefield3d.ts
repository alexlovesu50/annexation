// Realism v2 M4: high-quality 3D rendering of a generated battlefield.
import * as THREE from 'three';
import { onTouch } from './globe/pace';
import { COVER_NAME, Cover, type Battlefield } from '../shared/battlefield';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TILES } from '../shared/map';
import { styleOf, townPieces } from './globe/cities';
import { SKIN_GLSL, skinNo, skins, type Skin } from './globe/skins';
import { Mirror } from './mirror';
import { masonry } from './globe/finish';

export const VZ = 1.6 / 1000; // world units per metre of elevation (1 world unit = 1 km horizontally)
const RES = 2;                // render vertices per battlefield cell

const BASE: Record<string, [number, number, number]> = {
  water: [0.1, 0.24, 0.33], open: [0.5, 0.52, 0.32], farm: [0.55, 0.58, 0.3], forest: [0.13, 0.24, 0.11], urban: [0.46, 0.45, 0.43],
  desert: [0.8, 0.68, 0.48], wetland: [0.27, 0.35, 0.24], snow: [0.92, 0.94, 0.97], rock: [0.45, 0.42, 0.39], road: [0.33, 0.31, 0.29],
};
const FIELDS: [number, number, number][] = [[0.55, 0.5, 0.22], [0.3, 0.42, 0.15], [0.38, 0.29, 0.19], [0.6, 0.55, 0.28], [0.25, 0.36, 0.13], [0.45, 0.47, 0.2]];

const hashf = (a: number, b: number, s = 0) => {
  let h = (a * 374761393 + b * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const lerp3 = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Catmull-Rom sample of the field's height grid at fractional cell coordinates. */
function heightSampler(f: Battlefield) {
  const n = f.n;
  const H = (i: number, j: number) => f.height[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))];
  const cr = (p0: number, p1: number, p2: number, p3: number, t: number) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  return (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), tx = x - i, ty = y - j;
    const row = (jj: number) => cr(H(i - 1, jj), H(i, jj), H(i + 1, jj), H(i + 2, jj), tx);
    return cr(row(j - 1), row(j), row(j + 1), row(j + 2), ty);
  };
}

let detailTex: THREE.Texture | null = null;
/** Tileable noise used as a fine-detail normal map on water. */
function detailNormal() {
  if (detailTex) return detailTex;
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d')!, img = c.createImageData(S, S);
  const h = new Float32Array(S * S);
  for (let o = 0, amp = 1, f = 8; o < 5; o++, amp *= 0.5, f *= 2) {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const gx = (x / S) * f, gy = (y / S) * f, xi = Math.floor(gx), yi = Math.floor(gy), tx = gx - xi, ty = gy - yi;
      const v = (a: number, b: number) => hashf(((a % f) + f) % f, ((b % f) + f) % f, o);
      const s = (t: number) => t * t * (3 - 2 * t);
      const top = v(xi, yi) + (v(xi + 1, yi) - v(xi, yi)) * s(tx), bot = v(xi, yi + 1) + (v(xi + 1, yi + 1) - v(xi, yi + 1)) * s(tx);
      h[y * S + x] += (top + (bot - top) * s(ty)) * amp;
    }
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)], dy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
    const k = (y * S + x) * 4, nx = -dx * 3, ny = -dy * 3, l = Math.hypot(nx, ny, 1);
    img.data[k] = (nx / l * 0.5 + 0.5) * 255; img.data[k + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[k + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  detailTex = new THREE.CanvasTexture(cv);
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  return detailTex;
}

/** The surfaces of open country, with how many squares of each go to a kilometre. */
const LAND: [Skin, number][] = [['grass', 4.6], ['soil', 5.5], ['rock', 3.2], ['sand', 2.3], ['snow', 1.8], ['pave', 14], ['leaf', 5]];
const LIES: Record<number, number> = { [Cover.Water]: 3, [Cover.Open]: 0, [Cover.Farm]: 1, [Cover.Forest]: 6, [Cover.Urban]: 5, [Cover.Desert]: 3, [Cover.Wetland]: 0, [Cover.Snow]: 4, [Cover.Rock]: 2, [Cover.Road]: 5 };
/** The ground of a battlefield: each corner says how much of each surface lies there (`lieA`, `lieB`); where two meet
 *  the higher parts of one show through the other. Steep faces are seen from the side, so nothing smears down a cliff. */
function landMaterial(lite: boolean) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.skins = { value: skins() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lieA; attribute vec3 lieB; varying vec4 vLieA; varying vec3 vLieB; varying vec3 vAt; varying vec3 vWay;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLieA = lieA; vLieB = lieB; vAt = position; vWay = normal;');
    const each = LAND.map(([on, k], i) => `lay(${i < 4 ? 'vLieA' : 'vLieB'}.${'xyzwxyz'[i]}, ${skinNo(on)}.0, ${k.toFixed(1)}, q, dx, dy, sum, all);`).join('\n');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vLieA; varying vec3 vLieB; varying vec3 vAt; varying vec3 vWay; ${SKIN_GLSL}
      void lay(float w, float on, float k, vec2 q, vec2 dx, vec2 dy, inout vec4 sum, inout float all) {
        if (w < 0.03) return;
        vec4 a = textureGrad(skins, vec3(q * k, on), dx * k, dy * k);
        ${lite ? '' : 'vec4 b = textureGrad(skins, vec3(q.yx * k * 0.19 + 0.37, on), dx.yx * k * 0.19, dy.yx * k * 0.19); a = vec4(a.xy * 0.62 + b.yx * 0.38, a.z * 0.55 + b.z * 0.45, a.w);'}
        w *= pow(a.z * 1.5 + 0.25, 3.0); sum += a * w; all += w;
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 face = abs(vWay), ax = dFdx(vAt), ay = dFdy(vAt); vec2 q, dx, dy;
        if (face.y > 0.55) { q = vAt.xz; dx = ax.xz; dy = ay.xz; } else if (face.x > face.z) { q = vAt.zy; dx = ax.zy; dy = ay.zy; } else { q = vAt.xy; dx = ax.xy; dy = ay.xy; }
        vec4 sum = vec4(0.0); float all = 0.0;
        ${each}
        vec4 sk = all > 0.0 ? sum / all : vec4(0.502);
        diffuseColor.rgb *= clamp(1.0 + (sk.z - 0.502) * 2.1, 0.12, 2.0);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (sk.w - 0.502) * 0.5, 0.2, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = leaned(normal, -vViewPosition, dx, dy, (sk.xy - 0.502) * 2.0);');
  };
  m.customProgramCacheKey = () => 'land' + lite;
  return m;
}

/** The height of the sea (metres), if the field has one: a little below its lowest dry land. */
function seaLevel(f: Battlefield, minH: number): number | null {
  const dry = [...f.height].filter((_, k) => f.cover[k] !== Cover.Water), low = dry.length ? Math.min(...dry) : minH + 31;   // out at sea there is only water
  return f.height.some((h, k) => f.cover[k] === Cover.Water && h < low - 3) ? low - 2 : null;
}

/** Where the land is cut off at the edge of the field, a rocky shore down into the sea: without it one sees under the land. */
function shoreWall(g: THREE.BufferGeometry, side: number, level: number, mat: THREE.Material) {
  const top = g.attributes.position, tint = g.attributes.color, ring: [number, number, number][] = [], e = side - 1;   // corner number, and which way is out
  for (let i = 0; i < e; i++) ring.push([i, i ? 0 : -1, -1]);
  for (let j = 0; j < e; j++) ring.push([j * side + e, 1, j ? 0 : -1]);
  for (let i = e; i > 0; i--) ring.push([e * side + i, i < e ? 0 : 1, 1]);
  for (let j = e; j > 0; j--) ring.push([j * side, -1, j < e ? 0 : 1]);
  const n = ring.length, rows = 6, pos: number[] = [], col: number[] = [], a: number[] = [], b: number[] = [], idx: number[] = [], rock = BASE.rock.map((x) => x ** 2.2);
  // coves and buttresses: how far the rock stands out goes up and down along the shore
  const out = (k: number, r: number) => { const w = (len: number, s: number) => { const x = k / len, i = Math.floor(x), t = x - i, m = Math.max(1, Math.round(n / len)); return hashf(i % m, s, r) * (1 - t) + hashf((i + 1) % m, s, r) * t; }; return w(9, 71) * 0.6 + w(3, 72) * 0.4; };
  for (let r = 0; r <= rows; r++) for (let k = 0; k < n; k++) {
    const [v, ox, oz] = ring[k], y = top.getY(v), foot = Math.min(level, y) - 0.12, t = r / rows, d = r ? (y - foot) * t * (0.25 + 0.5 * out(k, 0)) + 0.05 * out(k, r) : 0, bare = Math.min(1, r / 2);
    const wet = 1 - 0.55 * Math.max(0, Math.min(1, 1 - (y + (foot - y) * t - level) / 0.05));
    pos.push(top.getX(v) + ox * d, y + (foot - y) * t, top.getZ(v) + oz * d);
    for (let c = 0; c < 3; c++) col.push((tint.getComponent(v, c) * (1 - bare) + rock[c] * bare) * (r ? wet : 1));
    a.push(0, 0, 1, 0); b.push(0, 0, 0);
    if (r < rows) { const p = r * n + k, q = r * n + (k + 1) % n; idx.push(p, q, p + n, q, q + n, p + n); }
  }
  const w = new THREE.BufferGeometry(); w.setIndex(idx);
  w.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); w.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  w.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((_, i) => i % 3 ? [] : [pos[i], pos[i + 2]]), 2));
  w.setAttribute('lieA', new THREE.Float32BufferAttribute(a, 4)); w.setAttribute('lieB', new THREE.Float32BufferAttribute(b, 3)); w.computeVertexNormals();
  const m = new THREE.Mesh(w, mat); m.receiveShadow = true; return m;
}

export function buildTerrain(f: Battlefield) {
  const n = f.n, size = (n * f.cell) / 1000, segs = (n - 1) * RES;
  const g = new THREE.PlaneGeometry(size, size, segs, segs);
  g.rotateX(-Math.PI / 2);
  const sample = heightSampler(f);
  const minH = Math.min(...f.height), maxH = Math.max(...f.height), relief = Math.max(1, maxH - minH);
  const pos = g.attributes.position as THREE.BufferAttribute, sea = seaLevel(f, minH);
  const col = new Float32Array(pos.count * 3);
  const cellCol = (i: number, j: number) => {
    i = Math.max(0, Math.min(n - 1, i)); j = Math.max(0, Math.min(n - 1, j));
    const c = f.cover[j * n + i];
    if (c === Cover.Farm) {
      // irregular strip fields: each band has its own width and offset
      const band = Math.floor((j + hashf(Math.floor(i / 9), 8, f.tile) * 3) / 3);
      const w = 2 + Math.floor(hashf(band, 5, f.tile) * 5), field = Math.floor((i + hashf(band, 6, f.tile) * w) / w);
      return FIELDS[Math.floor(hashf(field, band, f.tile) * FIELDS.length)];
    }
    const b = BASE[COVER_NAME[c]], v = 0.92 + hashf(i, j, 7) * 0.16;
    return [b[0] * v, b[1] * v, b[2] * v];
  };
  const lieA = new Float32Array(pos.count * 4), lieB = new Float32Array(pos.count * 3);
  const lay = (k: number, on: number, w: number) => { if (on < 4) lieA[k * 4 + on] += w; else lieB[k * 3 + on - 4] += w; };
  const lies = (k: number, i: number, j: number, w: number) => { const c = f.cover[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))]; if (c === Cover.Farm) { lay(k, 1, w * 0.6); lay(k, 0, w * 0.4); } else lay(k, LIES[c], w); };
  const verts = segs + 1;
  for (let vj = 0; vj < verts; vj++) for (let vi = 0; vi < verts; vi++) {
    const k = vj * verts + vi, x = vi / RES, y = vj / RES;
    const micro = (hashf(vi, vj, 3) - 0.5) * Math.min(6, relief * 0.01);
    const h = sample(x, y) + micro;
    pos.setY(k, (h - minH) * VZ);
    // blend the four surrounding cells so cover boundaries are soft
    const i0 = Math.floor(x), j0 = Math.floor(y), tx = x - i0, ty = y - j0;
    let c = lerp3(lerp3(cellCol(i0, j0), cellCol(i0 + 1, j0), tx), lerp3(cellCol(i0, j0 + 1), cellCol(i0 + 1, j0 + 1), tx), ty);
    // rivers and roads stay crisp
    const near = f.cover[Math.min(n - 1, Math.round(y)) * n + Math.min(n - 1, Math.round(x))];
    if (near === Cover.Water || near === Cover.Road) c = BASE[COVER_NAME[near]];
    else if (near === Cover.Farm) c = cellCol(Math.round(x), Math.round(y)); // crisp field edges
    if (near === Cover.Water || near === Cover.Road || near === Cover.Farm) lies(k, Math.round(x), Math.round(y), 1);
    else { lies(k, i0, j0, (1 - tx) * (1 - ty)); lies(k, i0 + 1, j0, tx * (1 - ty)); lies(k, i0, j0 + 1, (1 - tx) * ty); lies(k, i0 + 1, j0 + 1, tx * ty); }
    const slope = Math.hypot(sample(x + 0.5, y) - sample(x - 0.5, y), sample(x, y + 0.5) - sample(x, y - 0.5)) / f.cell;
    if (slope > 0.3) { const bare = Math.min(1, (slope - 0.3) * 2.2); for (let q = 0; q < 4; q++) lieA[k * 4 + q] *= 1 - bare; for (let q = 0; q < 3; q++) lieB[k * 3 + q] *= 1 - bare; lay(k, 2, bare); }
    if (slope > 0.3 && near !== Cover.Water) c = lerp3(c, BASE.rock, Math.min(1, (slope - 0.3) * 2.2));
    // a shore is rock or sand down to the water, wet at its foot; the blue is the water's own
    if (sea !== null && near === Cover.Water) c = lerp3([0.1, 0.17, 0.19], slope > 0.3 ? BASE.rock : [0.7, 0.62, 0.46], Math.max(0, Math.min(1, (h - sea + 4) / 14)));
    const alt = (h - minH) / relief;
    c = lerp3(c, [c[0] * 0.92 + 0.05, c[1] * 0.92 + 0.05, c[2] * 0.95 + 0.07], alt * 0.5);
    // palette is authored in sRGB; lighting works in linear space
    col.set([c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2], k * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('lieA', new THREE.BufferAttribute(lieA, 4)); g.setAttribute('lieB', new THREE.BufferAttribute(lieB, 3));
  g.computeVertexNormals();
  const terrain = new THREE.Mesh(g, landMaterial(onTouch()));
  terrain.receiveShadow = true;
  if (sea !== null) terrain.add(shoreWall(g, segs + 1, (sea - minH) * VZ, terrain.material as THREE.Material));
  const heightAt = (wx: number, wz: number) => (sample((wx / size + 0.5) * (n - 1), (wz / size + 0.5) * (n - 1)) - minH) * VZ;
  const dry = [...f.height].filter((_, k) => f.cover[k] !== Cover.Water);
  const base = dry.length ? (dry.reduce((a, x) => a + x, 0) / dry.length - minH) * VZ : 0;
  return { terrain, heightAt, base, minH };
}

export function buildWater(f: Battlefield, minH: number) {
  const size = (f.n * f.cell) / 1000;
  const level = seaLevel(f, minH), sea = level !== null;
  // out to where the haze swallows it: an edge would show as a line under the sky
  const wide = size * 24, nm = detailNormal().clone(); nm.repeat.setScalar(wide * 0.95); nm.needsUpdate = true; nm.anisotropy = 8;
  const lite = onTouch(), mirror = new Mirror(lite ? 0.36 : 0.5), u = { mirror: { value: mirror.target.texture }, reflects: { value: mirror.matrix } };
  const mat = new THREE.MeshStandardMaterial({ color: 0x12384a, roughness: 0.12, metalness: 0, normalMap: nm, normalScale: new THREE.Vector2(0.35, 0.35) });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 reflects; varying vec4 vShown;').replace('#include <project_vertex>', '#include <project_vertex>\nvShown = reflects * modelMatrix * vec4(position, 1.0);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D mirror; varying vec4 vShown;')
      // small waves on long swell, each going its own way
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz + texture2D(normalMap, vNormalMapUv.yx * 0.31 + 0.2).xyz + texture2D(normalMap, vNormalMapUv * 0.073 - 0.4).xyz * 0.6 - 1.3;
        mapN.xy *= normalScale; normal = normalize(tbn * vec3(mapN.xy, 1.0));`)
      // water is a mirror when seen from low down and dark from above
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float seen = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), back = 0.03 + 0.97 * pow(1.0 - seen, 4.0);
        // several looks along the way a wave throws the picture: still an image, but soft as on open water
        vec2 at = vShown.xy / vShown.w, way = mapN.xy * vec2(0.03, 0.06); vec3 shown = vec3(0.0);
        for (int i = 0; i < ${lite ? 2 : 5}; i++) shown += texture2D(mirror, at + way * (${lite ? '0.35 + 0.65' : '0.2 + 0.25'} * float(i))).rgb;
        shown /= ${lite ? '2.0' : '5.0'};
        reflectedLight.indirectSpecular = shown * back; reflectedLight.indirectDiffuse *= 1.0 - back; reflectedLight.directDiffuse *= 1.0 - back;`);
  };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide), mat);
  m.rotation.x = -Math.PI / 2; m.position.y = ((level ?? minH) - minH) * VZ;
  m.visible = sea;
  m.receiveShadow = true;
  const box = new THREE.Box3(new THREE.Vector3(-wide / 2, m.position.y - 0.01, -wide / 2), new THREE.Vector3(wide / 2, m.position.y + 0.01, wide / 2)), sees = new THREE.Frustum(); let turn = 0;
  /** Draw what the water shows, before the picture itself; phones do it every other time and leave the woods out. */
  const reflect = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, woods: THREE.Object3D) => {
    if (!sea || (lite && turn++ % 2)) return;
    camera.updateMatrixWorld();
    if (!sees.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsBox(box)) return;
    mirror.draw(renderer, scene, camera, m.position.y, lite ? [m, woods] : [m]);
  };
  return { mesh: m, level: sea ? m.position.y : null, reflect, dispose: () => mirror.dispose(), tick: (t: number) => { nm.offset.set(t * 0.004, t * 0.0025); } };
}

export function buildScatter(f: Battlefield, heightAt: (x: number, z: number) => number) {
  const size = (f.n * f.cell) / 1000, n = f.n, g = new THREE.Group();
  const lite = onTouch();   // phones: fewer trees of fewer faces, or the woods alone take millions of triangles
  const lat = Math.abs(78 - TILES[f.tile].y / 6);
  const conifer = (h: number) => lat > 56 || h > 1300;
  const maxH = Math.max(...f.height);
  const lists = { con: [] as THREE.Matrix4[], leaf: [] as THREE.Matrix4[], trunk: [] as THREE.Matrix4[] };
  const tint = { con: [] as THREE.Color[], leaf: [] as THREE.Color[] };
  // towns are built like the cities of the country they stand in, its famous buildings in the biggest of them
  const town = townPieces(styleOf(TILES[f.tile].name)), homes = [...town.houses, ...town.blocks].map(() => [] as THREE.Matrix4[]);
  const paint = masonry((town.paint as THREE.MeshStandardMaterial).clone()); g.userData.windows = paint;   // its own: windows are lit by the hour here
  const famous: { x: number; z: number; r: number }[] = [], urban = (i: number, j: number) => i >= 0 && j >= 0 && i < n && j < n && f.cover[j * n + i] === Cover.Urban;
  for (const s of town.sights) {
    let best = -1, spot = { x: 0, z: 0 };
    for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) {
      if (!urban(i, j)) continue;
      const x = (i / (n - 1) - 0.5) * size, z = (j / (n - 1) - 0.5) * size;
      if (famous.some((q) => Math.hypot(q.x - x, q.z - z) < 1.2)) continue;
      let c = 0; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (urban(i + a, j + b)) c++;
      if (c + hashf(i, j, 5) > best) { best = c + hashf(i, j, 5); spot = { x, z }; }
    }
    if (best < 14) break;
    famous.push({ ...spot, r: s.room });
    const m = new THREE.Mesh(s.shape, paint); m.position.set(spot.x, heightAt(spot.x, spot.z) - 0.004, spot.z); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  const q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const tree = (x: number, z: number, k: number, hm: number) => {
    const y = heightAt(x, z), h = (0.05 + hashf(k, 1) * 0.05) * hm;
    q.setFromAxisAngle(Y, hashf(k, 2) * 6.28);
    if (conifer(maxH)) {
      lists.con.push(new THREE.Matrix4().compose(p.set(x, y + h * 0.55, z), q, s.set(h * 0.38, h, h * 0.38)));
      tint.con.push(new THREE.Color().setHSL(0.33 + hashf(k, 3) * 0.05, 0.42, 0.12 + hashf(k, 4) * 0.07));
    } else {
      lists.leaf.push(new THREE.Matrix4().compose(p.set(x, y + h * 0.75, z), q, s.set(h * 0.55, h * 0.48, h * 0.55)));
      tint.leaf.push(new THREE.Color().setHSL(0.21 + hashf(k, 3) * 0.08, 0.62, 0.13 + hashf(k, 4) * 0.09));
      lists.trunk.push(new THREE.Matrix4().compose(p.set(x, y + h * 0.25, z), q, s.set(h * 0.07, h * 0.5, h * 0.07)));
    }
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = f.cover[j * n + i], cx = (i / (n - 1) - 0.5) * size, cz = (j / (n - 1) - 0.5) * size, k0 = j * n + i;
    if (c === Cover.Forest || c === Cover.Wetland) {
      const count = c === Cover.Forest ? (lite ? 3 : 4) : 1;
      for (let t = 0; t < count; t++) tree(cx + (hashf(k0, t * 2) - 0.5) * 0.13, cz + (hashf(k0, t * 2 + 1) - 0.5) * 0.13, k0 * 8 + t, lite ? 1.15 : 1);
    } else if ((c === Cover.Farm || c === Cover.Open) && hashf(k0, 9) < 0.12) {
      tree(cx + (hashf(k0, 10) - 0.5) * 0.1, cz + (hashf(k0, 11) - 0.5) * 0.1, k0 * 8 + 7, 0.8);
    } else if (c === Cover.Urban) {
      const dense = [-1, 1, -n, n].filter((d) => f.cover[k0 + d] === Cover.Urban).length >= 4;
      for (let t = 0; t < (dense ? 3 : 2); t++) {
        const hx = cx + (hashf(k0, 20 + t) - 0.5) * 0.1, hz = cz + (hashf(k0, 30 + t) - 0.5) * 0.1;
        if (famous.some((q) => Math.hypot(q.x - hx, q.z - hz) < q.r + 0.03)) continue;
        const tall = dense && hashf(k0, 40 + t) < 0.42, kind = (tall ? town.houses.length : 0) + Math.floor(hashf(k0, 50 + t) * (tall ? town.blocks.length : town.houses.length)), w = 0.78 + hashf(k0, 60 + t) * 0.25;
        q.setFromAxisAngle(Y, Math.round(hashf(k0, 80) * 3) * 0.12 + (hashf(k0, 82 + t) < 0.5 ? Math.PI / 2 : 0));
        homes[kind].push(new THREE.Matrix4().compose(p.set(hx, heightAt(hx, hz) - 0.003, hz), q, s.set(w, w, w)));
      }
    }
  }
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], colors?: THREE.Color[]) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((x, i) => { m.setMatrixAt(i, x); if (colors) m.setColorAt(i, colors[i]); });
    m.count = list.length; m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  // trees in tiers and lumps, darker underneath
  const shaded = (parts: THREE.BufferGeometry[]) => {
    const geo = mergeGeometries(parts.map((x) => { const y = x.index ? x.toNonIndexed() : x; y.deleteAttribute('uv'); return y; }))!, y = geo.attributes.position, c = new Float32Array(y.count * 3);
    for (let i = 0; i < y.count; i++) c.fill(0.55 + 0.4 * Math.max(0, Math.min(1, y.getY(i) + 0.5)), i * 3, i * 3 + 3);
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
  };
  const cone = (lite: boolean) => shaded((lite ? [[0.5, 0.75, -0.12], [0.32, 0.6, 0.2]] : [[0.5, 0.55, -0.22], [0.38, 0.5, 0.06], [0.25, 0.42, 0.3]]).map(([r, h, y]) => new THREE.ConeGeometry(r, h, lite ? 5 : 7, 1, lite).translate(0, y, 0)));
  const crown = (lite: boolean) => shaded(lite ? [new THREE.IcosahedronGeometry(0.5, 0).scale(1, 0.85, 1), new THREE.OctahedronGeometry(0.34).translate(0.2, 0.2, 0.08)] : [new THREE.IcosahedronGeometry(0.46, 1).scale(1, 0.85, 1), new THREE.IcosahedronGeometry(0.3, 0).translate(0.24, 0.2, 0.1), new THREE.IcosahedronGeometry(0.28, 0).translate(-0.2, 0.26, -0.14)]);
  const wood = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true, vertexColors: true });
  for (const [make, list, colors] of [[cone, lists.con, tint.con], [crown, lists.leaf, tint.leaf]] as const) {
    const m = inst(make(lite), wood, list, colors); g.add(m);
    if (lite || !list.length) continue;
    // what the water shows of them is small and blurred: the same trees with far fewer faces
    const thin = new THREE.InstancedMesh(make(true), wood, m.count); thin.instanceMatrix = m.instanceMatrix; thin.instanceColor = m.instanceColor;
    thin.receiveShadow = true; thin.visible = false; m.userData.inMirror = thin; g.add(thin);
  }
  g.add(inst(new THREE.CylinderGeometry(0.5, 0.6, 1, lite ? 3 : 5, 1, true), new THREE.MeshStandardMaterial({ color: 0x7a5a40, roughness: 1 }), lists.trunk));
  [...town.houses, ...town.blocks].forEach((shape, i) => { if (homes[i].length) g.add(inst(shape, paint, homes[i])); });
  return g;
}
