// Frontiers drawn as real lines over the globe, sharp at any zoom: a thin line between territories, and along the edge
// of every nation a band in its colour that fades inwards.
import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { TILES } from '../../shared/map';
import { K, latOf, mapToVec, pickTile, tileGeoms } from './geo';
import { atOnce } from './steps';
import { onGround } from './terrain';

const R = 1.0006;
interface Ring { tile: number; pts: [number, number][]; inward: [number, number][]; beyond: (number | null)[] }
let rings: Ring[] | null = null;

/** The outline of every land territory: at each corner the way inwards, and across each side the territory beyond. */
const outlines = () => rings ?? atOnce(tracing());
/** The work behind it, in steps. */
export function* tracing() {
  if (rings) return rings;
  const geoms = tileGeoms(), side = new Map<string, number[]>(), W = 360 * K;
  const key = (a: [number, number], b: [number, number]) => { const p = a.join(), q = b.join(); return p < q ? p + ';' + q : q + ';' + p; };
  TILES.forEach((t) => { if (t.kind === 'land') for (const r of geoms[t.id].rings) r.forEach((p, i) => { const k = key(p, r[(i + 1) % r.length]), l = side.get(k); if (l) l.push(t.id); else side.set(k, [t.id]); }); });
  const found: Ring[] = [];
  for (const t of TILES) {
    if (t.kind !== 'land') continue;
    yield;
    for (const raw of geoms[t.id].rings) {
      const pts = raw.filter((p, i) => { const q = raw[(i + 1) % raw.length]; return p[0] !== q[0] || p[1] !== q[1]; });
      if (pts.length < 3) continue;
      const n = pts.length, area = pts.reduce((s, [x, y], i) => { const [u, v] = pts[(i + 1) % n]; return s + x * v - u * y; }, 0), turn = area > 0 ? 1 : -1;
      const flat = Math.max(0.15, Math.cos((latOf(pts[0][1]) * Math.PI) / 180));   // map x closes in toward the poles
      const nor = pts.map(([x, y], i): [number, number] => { const [u, v] = pts[(i + 1) % n], dx = (u - x) * flat, dy = v - y, l = Math.hypot(dx, dy) || 1; return [(-dy / l) * turn, (dx / l) * turn]; });
      const inward = pts.map((_, i): [number, number] => {
        const a = nor[(i + n - 1) % n], b = nor[i], sx = a[0] + b[0], sy = a[1] + b[1], l = Math.hypot(sx, sy) || 1, m = Math.min(1.8, 2 / Math.max(0.3, l));
        return [((sx / l) * m) / flat, (sy / l) * m];
      });
      const beyond = pts.map((p, i) => {
        const q = pts[(i + 1) % n], other = side.get(key(p, q))?.find((x) => x !== t.id);
        if (other !== undefined) return other;
        const o = pickTile(((p[0] + q[0]) / 2 - (nor[i][0] / flat) * 0.5 + W) % W, (p[1] + q[1]) / 2 - nor[i][1] * 0.5);
        return o !== null && TILES[o].kind === 'land' ? o : null;
      });
      found.push({ tile: t.id, pts, inward, beyond });
    }
  }
  return (rings = found);
}

/** Points along a side, close enough together to follow the globe up hill and down. */
const along = (a: [number, number], b: [number, number]) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5)); return Array.from({ length: n + 1 }, (_, k): [number, number] => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); };

/** A line of steady width on screen along the outline of territories. */
export function fatLine(points: ArrayLike<number>, color: number, width: number, opacity: number) {
  const g = new LineSegmentsGeometry(); g.setPositions(points as Float32Array);
  const l = new LineSegments2(g, onGround(new LineMaterial({ color, linewidth: width, transparent: true, opacity, depthWrite: false }), true));
  l.raycast = () => {}; l.frustumCulled = false;
  return l;
}

/** The band along each side of each territory, worked out once. */
let strips: { tile: number; beyond: number | null; pos: Float32Array; alpha: Float32Array }[] | null = null;
const bands = () => strips ?? atOnce(banding());
export function* banding() {
  if (strips) return strips;
  const found: { tile: number; beyond: number | null; pos: Float32Array; alpha: Float32Array }[] = [], all = yield* tracing(), v = new THREE.Vector3();
  for (const { tile, pts, inward, beyond } of all) {
    yield;
    // never wider than the piece of land it runs around
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), slim = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 0.4;
    const w = Math.min(3.1, 0.7 + Math.sqrt(TILES[tile].area) * 1.7, slim), n = pts.length;
    pts.forEach((p, i) => {
      const j = (i + 1) % n, s = along(p, pts[j]), last = s.length - 1, P: number[] = [], A: number[] = [];
      const at = (k: number, d: number, alpha: number) => { const f = k / last, nx = inward[i][0] * (1 - f) + inward[j][0] * f, ny = inward[i][1] * (1 - f) + inward[j][1] * f; mapToVec(s[k][0] + nx * d, s[k][1] + ny * d, R - 0.0001, v); P.push(v.x, v.y, v.z); A.push(alpha); };
      // a firm edge, then the fade
      for (const [d0, a0, d1, a1] of [[0, 0.95, w * 0.22, 0.8], [w * 0.22, 0.55, w, 0]]) for (let k = 0; k < last; k++) { at(k, d0, a0); at(k + 1, d0, a0); at(k + 1, d1, a1); at(k, d0, a0); at(k + 1, d1, a1); at(k, d1, a1); }
      found.push({ tile, beyond: beyond[i], pos: new Float32Array(P), alpha: new Float32Array(A) });
    });
  }
  return (strips = found);
}

export class Borders {
  readonly group = new THREE.Group();
  private bands: THREE.Mesh;
  private lines: LineSegments2; private shore: LineSegments2;
  private key = '';
  constructor() {
    const inner: number[] = [], coast: number[] = [], seen = new Set<string>(), v = new THREE.Vector3();
    for (const { tile, pts, beyond } of outlines()) pts.forEach((p, i) => {
      const o = beyond[i], q = pts[(i + 1) % pts.length];
      if (o === null) { const s = along(p, q); for (let k = 0; k + 1 < s.length; k++) for (const e of [s[k], s[k + 1]]) { mapToVec(e[0], e[1], R - 0.0001, v); coast.push(v.x, v.y, v.z); } return; }
      const id = [Math.min(tile, o), ...[p.join(), q.join()].sort()].join(';');
      if (seen.has(id)) return; seen.add(id);
      const s = along(p, q); for (let k = 0; k + 1 < s.length; k++) for (const e of [s[k], s[k + 1]]) { mapToVec(e[0], e[1], R, v); inner.push(v.x, v.y, v.z); }
    });
    this.lines = fatLine(inner, 0x0a1018, 1.3, 0.62); this.lines.renderOrder = 1;
    this.bands = new THREE.Mesh(new THREE.BufferGeometry(), onGround(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })));
    this.bands.renderOrder = 0; this.bands.raycast = () => {}; this.bands.frustumCulled = false;
    const shore = (this.shore = fatLine(coast, 0x0c2430, 1.2, 0.4)); shore.renderOrder = -0.5;
    this.group.add(shore, this.bands, this.lines);
  }
  /** How clearly they are seen, 0 to 1. */
  fade(k: number) { this.lines.material.opacity = 0.62 * k; this.shore.material.opacity = 0.4 * k; (this.bands.material as THREE.Material).opacity = k; }
  /** One colour per territory (null: nobody's); sides between equal colours get no band. */
  paint(colors: (string | null)[]) {
    const key = colors.join(); if (key === this.key) return; this.key = key;
    const show = bands().filter((b) => { const own = colors[b.tile]; return own && !(b.beyond !== null && colors[b.beyond] === own); });
    const n = show.reduce((a, b) => a + b.pos.length / 3, 0), P = new Float32Array(n * 3), C = new Float32Array(n * 4), c = new THREE.Color(); let at = 0;
    for (const b of show) {
      c.set(colors[b.tile]!); P.set(b.pos, at * 3);
      for (let k = 0; k < b.alpha.length; k++) { const q = (at + k) * 4; C[q] = c.r; C[q + 1] = c.g; C[q + 2] = c.b; C[q + 3] = b.alpha[k]; }
      at += b.alpha.length;
    }
    const g = this.bands.geometry; g.dispose();
    const next = new THREE.BufferGeometry();
    next.setAttribute('position', new THREE.BufferAttribute(P, 3)); next.setAttribute('color', new THREE.BufferAttribute(C, 4));
    this.bands.geometry = next;
  }
}
