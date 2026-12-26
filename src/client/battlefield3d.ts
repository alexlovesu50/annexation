// Realism v2 M4: high-quality 3D rendering of a generated battlefield.
import * as THREE from 'three';
import { onTouch } from './globe/pace';
import { COVER_NAME, Cover, type Battlefield } from '../shared/battlefield';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TILES } from '../shared/map';
import { styleOf, townPieces } from './globe/cities';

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
/** Tileable noise used as a fine-detail normal map on terrain and water. */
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

export function buildTerrain(f: Battlefield) {
  const n = f.n, size = (n * f.cell) / 1000, segs = (n - 1) * RES;
  const g = new THREE.PlaneGeometry(size, size, segs, segs);
  g.rotateX(-Math.PI / 2);
  const sample = heightSampler(f);
  const minH = Math.min(...f.height), maxH = Math.max(...f.height), relief = Math.max(1, maxH - minH);
  const pos = g.attributes.position as THREE.BufferAttribute;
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
    const slope = Math.hypot(sample(x + 0.5, y) - sample(x - 0.5, y), sample(x, y + 0.5) - sample(x, y - 0.5)) / f.cell;
    if (slope > 0.3 && near !== Cover.Water) c = lerp3(c, BASE.rock, Math.min(1, (slope - 0.3) * 2.2));
    const alt = (h - minH) / relief;
    c = lerp3(c, [c[0] * 0.92 + 0.05, c[1] * 0.92 + 0.05, c[2] * 0.95 + 0.07], alt * 0.5);
    // palette is authored in sRGB; lighting works in linear space
    col.set([c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2], k * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const nm = detailNormal().clone(); nm.repeat.set(40, 40); nm.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, normalMap: nm, normalScale: new THREE.Vector2(0.55, 0.55) });
  const terrain = new THREE.Mesh(g, mat);
  terrain.receiveShadow = true;
  const heightAt = (wx: number, wz: number) => (sample((wx / size + 0.5) * (n - 1), (wz / size + 0.5) * (n - 1)) - minH) * VZ;
  const dry = [...f.height].filter((_, k) => f.cover[k] !== Cover.Water);
  const base = dry.length ? (dry.reduce((a, x) => a + x, 0) / dry.length - minH) * VZ : 0;
  return { terrain, heightAt, base, minH };
}

export function buildWater(f: Battlefield, minH: number) {
  const size = (f.n * f.cell) / 1000;
  const dry = [...f.height].filter((_, k) => f.cover[k] !== Cover.Water);
  const lowDry = dry.length ? Math.min(...dry) : minH;
  const sea = f.height.some((h, k) => f.cover[k] === Cover.Water && h < lowDry - 3);
  const nm = detailNormal().clone(); nm.repeat.set(18, 18); nm.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ color: 0x1d4a66, roughness: 0.08, metalness: 0.35, normalMap: nm, normalScale: new THREE.Vector2(0.35, 0.35), transparent: true, opacity: 0.9 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.6, size * 1.6), mat);
  m.rotation.x = -Math.PI / 2; m.position.y = (lowDry - minH - 2) * VZ;
  m.visible = sea;
  m.receiveShadow = true;
  return { mesh: m, tick: (t: number) => { nm.offset.set(t * 0.004, t * 0.0025); } };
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
    const m = new THREE.Mesh(s.shape, town.paint); m.position.set(spot.x, heightAt(spot.x, spot.z) - 0.004, spot.z); m.castShadow = m.receiveShadow = true; g.add(m);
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
  const con = shaded((lite ? [[0.5, 0.75, -0.12], [0.32, 0.6, 0.2]] : [[0.5, 0.55, -0.22], [0.38, 0.5, 0.06], [0.25, 0.42, 0.3]]).map(([r, h, y]) => new THREE.ConeGeometry(r, h, lite ? 5 : 7, 1, lite).translate(0, y, 0)));
  const leaf = shaded(lite ? [new THREE.IcosahedronGeometry(0.5, 0).scale(1, 0.85, 1), new THREE.OctahedronGeometry(0.34).translate(0.2, 0.2, 0.08)] : [new THREE.IcosahedronGeometry(0.46, 1).scale(1, 0.85, 1), new THREE.IcosahedronGeometry(0.3, 0).translate(0.24, 0.2, 0.1), new THREE.IcosahedronGeometry(0.28, 0).translate(-0.2, 0.26, -0.14)]);
  const wood = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true, vertexColors: true });
  g.add(inst(con, wood, lists.con, tint.con));
  g.add(inst(leaf, wood, lists.leaf, tint.leaf));
  g.add(inst(new THREE.CylinderGeometry(0.5, 0.6, 1, lite ? 3 : 5, 1, true), new THREE.MeshStandardMaterial({ color: 0x7a5a40, roughness: 1 }), lists.trunk));
  [...town.houses, ...town.blocks].forEach((shape, i) => { if (homes[i].length) g.add(inst(shape, town.paint, homes[i])); });
  return g;
}
