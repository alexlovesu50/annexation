// A lighter version of a shape for when it is small on screen: corners that fall into the same cell of a coarse grid
// become one, and the triangles that vanish with them are left out.
import * as THREE from 'three';
import { inside } from './livery';
import { atOnce } from './steps';
import { slid } from './skins';

export const coarse = (g: THREE.BufferGeometry, cells: number) => atOnce(coarser(g, cells));
/** The same in steps. */
export function* coarser(g: THREE.BufferGeometry, cells: number): Generator<unknown, THREE.BufferGeometry> {
  g.computeBoundingBox();
  const box = g.boundingBox!, size = box.getSize(new THREE.Vector3()), step = Math.max(size.x, size.y, size.z, 1e-6) / cells;
  const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count, cell = new Int32Array(n), at = new Int32Array(n);
  const surf = g.attributes.surf;   // paint and bare metal: two parts of a model never share a corner, or their colours run
  const skin = g.attributes.skin, band = g.attributes.band, uv = g.attributes.uv;
  const ids = new Map<number, number>(), sum: number[] = [], corners = new Map<string, number>(), src: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i % 2000 === 1999) yield;
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = (Math.round((x - box.min.x) / step) * 1024 + Math.round((y - box.min.y) / step)) * 1024 + Math.round((z - box.min.z) / step);
    const own = surf && surf.getX(i) > 5.5 ? -1 - i : k;   // identification lamps are kept whole: from afar they matter most
    let c = ids.get(own); if (c === undefined) { c = ids.size; ids.set(own, c); sum.push(0, 0, 0, 0); }
    sum[c * 4] += x; sum[c * 4 + 1] += y; sum[c * 4 + 2] += z; sum[c * 4 + 3]++; cell[i] = c;
    // faces that look different ways keep their own corner, so edges stay sharp
    const a = nor.getX(i), b = nor.getY(i), d = nor.getZ(i), A = Math.abs(a), B = Math.abs(b), D = Math.abs(d), way = B >= A && B >= D ? (b > 0 ? 0 : 1) : A >= D ? (a > 0 ? 2 : 3) : d > 0 ? 4 : 5;
    const key = c + ':' + way + (surf ? ':' + surf.getX(i).toFixed(2) + surf.getY(i).toFixed(2) : '') + (skin ? ':' + skin.getZ(i) : '') + (uv && uv.getX(i) > 32 ? 'k' + Math.floor(uv.getX(i) / 64) : '') + (band ? ':' + Math.floor(band.getW(i)) : ''); let m = corners.get(key); if (m === undefined) { m = src.length; corners.set(key, m); src.push(i); }
    at[i] = m;
  }
  const idx = g.index, total = idx ? idx.count : n, groups = g.groups.length ? g.groups : [{ start: 0, count: total, materialIndex: 0 }];
  const out = new THREE.BufferGeometry(), index: number[] = [];
  for (const gr of groups) {
    const from = index.length, seen = new Set<string>();
    for (let t = gr.start; t < gr.start + gr.count; t += 3) {
      if (t % 6000 === 5997) yield;
      const [i, j, k] = [0, 1, 2].map((q) => (idx ? idx.getX(t + q) : t + q)), a = cell[i], b = cell[j], c = cell[k];
      if (a === b || b === c || a === c) continue;
      const key = [a, b, c].sort((x, y) => x - y).join() + ':' + at[i];
      if (seen.has(key)) continue; seen.add(key);
      index.push(at[i], at[j], at[k]);
    }
    if (g.groups.length) out.addGroup(from, index.length - from, gr.materialIndex);
  }
  for (const [name, attr] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
    yield;
    const w = attr.itemSize, arr = new Float32Array(src.length * w);
    src.forEach((i, m) => { for (let q = 0; q < w; q++) arr[m * w + q] = name === 'position' ? sum[cell[i] * 4 + q] / sum[cell[i] * 4 + 3] : attr.getComponent(i, q); });
    out.setAttribute(name, new THREE.BufferAttribute(arr, w));
  }
  // a corner that has moved lies elsewhere on its surface
  if (skin) {
    const to = out.attributes.skin, p = out.attributes.position;
    src.forEach((i, m) => { const [u, v] = slid([p.getX(m) - pos.getX(i), p.getY(m) - pos.getY(i), p.getZ(m) - pos.getZ(i)], [nor.getX(i), nor.getY(i), nor.getZ(i)], skin.getZ(i), skin.getW(i)); to.setXY(m, to.getX(m) + u, to.getY(m) + v); });
  }
  // and the edges of the markings stay where they were
  if (band) {
    const to = out.attributes.band, l = g.userData.bands as THREE.Vector4[][]; out.userData.bands = l;
    src.forEach((i, m) => { const w = band.getW(i); if (w >= 1 || band.getX(i) || band.getY(i)) to.setXYZW(m, ...(inside(l[Math.floor(w) % 8], out.attributes.position, m) as [number, number, number]), w); });
  }
  out.setIndex(index); out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}
