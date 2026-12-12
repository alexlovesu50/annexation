// Realism v2 M4: high-quality 3D rendering of a generated battlefield.
import * as THREE from 'three';
import { COVER_NAME, Cover, type Battlefield } from '../shared/battlefield';
import { TILES } from '../shared/map';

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
  const lat = Math.abs(78 - TILES[f.tile].y / 6);
  const conifer = (h: number) => lat > 56 || h > 1300;
  const maxH = Math.max(...f.height);
  const lists = { con: [] as THREE.Matrix4[], leaf: [] as THREE.Matrix4[], trunk: [] as THREE.Matrix4[], house: [] as THREE.Matrix4[], roof: [] as THREE.Matrix4[], tower: [] as THREE.Matrix4[] };
  const tint = { con: [] as THREE.Color[], leaf: [] as THREE.Color[], house: [] as THREE.Color[], tower: [] as THREE.Color[] };
  const q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const tree = (x: number, z: number, k: number, hm: number) => {
    const y = heightAt(x, z), h = (0.05 + hashf(k, 1) * 0.05) * hm;
    q.setFromAxisAngle(Y, hashf(k, 2) * 6.28);
    if (conifer(maxH)) {
      lists.con.push(new THREE.Matrix4().compose(p.set(x, y + h * 0.55, z), q, s.set(h * 0.38, h, h * 0.38)));
      tint.con.push(new THREE.Color().setHSL(0.3 + hashf(k, 3) * 0.06, 0.45, 0.12 + hashf(k, 4) * 0.07));
    } else {
      lists.leaf.push(new THREE.Matrix4().compose(p.set(x, y + h * 0.75, z), q, s.set(h * 0.55, h * 0.48, h * 0.55)));
      tint.leaf.push(new THREE.Color().setHSL(0.22 + hashf(k, 3) * 0.1, 0.5, 0.15 + hashf(k, 4) * 0.1));
      lists.trunk.push(new THREE.Matrix4().compose(p.set(x, y + h * 0.25, z), q, s.set(h * 0.07, h * 0.5, h * 0.07)));
    }
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = f.cover[j * n + i], cx = (i / (n - 1) - 0.5) * size, cz = (j / (n - 1) - 0.5) * size, k0 = j * n + i;
    if (c === Cover.Forest || c === Cover.Wetland) {
      const count = c === Cover.Forest ? 4 : 1;
      for (let t = 0; t < count; t++) tree(cx + (hashf(k0, t * 2) - 0.5) * 0.13, cz + (hashf(k0, t * 2 + 1) - 0.5) * 0.13, k0 * 8 + t, 1);
    } else if ((c === Cover.Farm || c === Cover.Open) && hashf(k0, 9) < 0.12) {
      tree(cx + (hashf(k0, 10) - 0.5) * 0.1, cz + (hashf(k0, 11) - 0.5) * 0.1, k0 * 8 + 7, 0.8);
    } else if (c === Cover.Urban) {
      const dense = [-1, 1, -n, n].filter((d) => f.cover[k0 + d] === Cover.Urban).length >= 4;
      for (let t = 0; t < (dense ? 5 : 3); t++) {
        const hx = cx + (hashf(k0, 20 + t) - 0.5) * 0.11, hz = cz + (hashf(k0, 30 + t) - 0.5) * 0.11, y = heightAt(hx, hz);
        const tall = dense && hashf(k0, 40 + t) < 0.18;
        const w = 0.022 + hashf(k0, 50 + t) * 0.02, d = 0.022 + hashf(k0, 60 + t) * 0.02, h = tall ? 0.06 + hashf(k0, 70 + t) * 0.12 : 0.014 + hashf(k0, 70 + t) * 0.016;
        q.setFromAxisAngle(Y, Math.round(hashf(k0, 80) * 3) * 0.06);
        if (tall) {
          lists.tower.push(new THREE.Matrix4().compose(p.set(hx, y + h / 2, hz), q, s.set(w, h, d)));
          tint.tower.push(new THREE.Color().setHSL(0.58, 0.08, 0.45 + hashf(k0, 90 + t) * 0.25));
        } else {
          lists.house.push(new THREE.Matrix4().compose(p.set(hx, y + h / 2, hz), q, s.set(w, h, d)));
          tint.house.push(new THREE.Color().setHSL(0.08 + hashf(k0, 90 + t) * 0.05, 0.2, 0.62 + hashf(k0, 91 + t) * 0.2));
          lists.roof.push(new THREE.Matrix4().compose(p.set(hx, y + h + h * 0.35, hz), q, s.set(w * 0.75, h * 0.7, d * 0.75)));
        }
      }
    }
  }
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], colors?: THREE.Color[]) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((x, i) => { m.setMatrixAt(i, x); if (colors) m.setColorAt(i, colors[i]); });
    m.count = list.length; m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  const coneGeo = new THREE.ConeGeometry(0.5, 1, 7); coneGeo.translate(0, 0, 0);
  const leafGeo = new THREE.IcosahedronGeometry(0.5, 1);
  const roofGeo = new THREE.ConeGeometry(0.75, 1, 4); roofGeo.rotateY(Math.PI / 4);
  g.add(inst(coneGeo, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), lists.con, tint.con));
  g.add(inst(leafGeo, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), lists.leaf, tint.leaf));
  g.add(inst(new THREE.CylinderGeometry(0.5, 0.6, 1, 5), new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 1 }), lists.trunk));
  g.add(inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.85 }), lists.house, tint.house));
  g.add(inst(roofGeo, new THREE.MeshStandardMaterial({ color: 0x7a3b2a, roughness: 0.8, flatShading: true }), lists.roof));
  g.add(inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.5 }), lists.tower, tint.tower));
  return g;
}

/** Gradient sky dome with a soft sun glow. */
export function buildSky(sunDir: THREE.Vector3) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: sunDir.clone().normalize() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 sun; varying vec3 vDir;
      void main(){ float h = clamp(vDir.y, -0.1, 1.0);
        vec3 zen = vec3(0.24,0.45,0.78), hor = vec3(0.72,0.8,0.88);
        vec3 c = mix(hor, zen, pow(max(h,0.0), 0.55));
        float s = max(dot(vDir, sun), 0.0);
        c += vec3(1.0,0.85,0.6) * (pow(s, 600.0) * 2.0 + pow(s, 12.0) * 0.18);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(80, 32, 16), mat);
}
