// Map-pixel <-> lon/lat <-> sphere. Must match scripts/gen-map.ts (equirectangular, K px/deg, cut at LON0).
import * as THREE from 'three';
import { TILES } from '../../shared/map';

export const K = 6, LON0 = -169, LAT_TOP = 78;
export const lonOf = (x: number) => ((x / K + LON0 + 540) % 360) - 180;
export const latOf = (y: number) => LAT_TOP - y / K;
export const mapX = (lon: number) => (((lon - LON0) % 360) + 360) % 360 * K;
export const mapY = (lat: number) => (LAT_TOP - lat) * K;

/** Matches THREE.SphereGeometry's uv layout, so the equirectangular texture lines up. */
export function lonLatToVec(lon: number, lat: number, r = 1, out = new THREE.Vector3()) {
  const phi = ((lon + 180) * Math.PI) / 180, la = (lat * Math.PI) / 180;
  return out.set(-Math.cos(phi) * Math.cos(la) * r, Math.sin(la) * r, Math.sin(phi) * Math.cos(la) * r);
}
export const mapToVec = (x: number, y: number, r = 1, out?: THREE.Vector3) => lonLatToVec(lonOf(x), latOf(y), r, out);
export const tileVec = (t: number, r = 1) => mapToVec(TILES[t].x, TILES[t].y, r);

/** uv from a raycast hit -> map pixel coords */
export function uvToMap(u: number, v: number) {
  return { x: mapX(u * 360 - 180), y: mapY(v * 180 - 90) };
}

/** Local frame at a surface point: x = east, y = up (normal), z = south. */
export function frameAt(p: THREE.Vector3) {
  const up = p.clone().normalize();
  const east = new THREE.Vector3(0, 1, 0).cross(up);
  if (east.lengthSq() < 1e-8) east.set(1, 0, 0);
  east.normalize();
  const south = east.clone().cross(up).normalize().negate();
  return { up, east, north: south.clone().negate(), m: new THREE.Matrix4().makeBasis(east, up, south) };
}

// ---- tile polygons (map coords), for picking and outlines ----
export interface TileGeom { rings: [number, number][][]; path: Path2D; box: [number, number, number, number] }
let geoms: TileGeom[] | null = null;
export function tileGeoms(): TileGeom[] {
  if (geoms) return geoms;
  geoms = TILES.map((t) => {
    const rings: [number, number][][] = [];
    for (const part of t.path.split('M').filter(Boolean)) {
      const pts = part.replace(/Z/g, '').split('L').map((p) => p.split(',').map(Number) as [number, number]).filter((p) => p.length === 2 && p.every(Number.isFinite));
      if (pts.length >= 2) rings.push(pts);
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const r of rings) for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { rings, path: new Path2D(t.path), box: [x0, y0, x1, y1] as [number, number, number, number] };
  });
  return geoms;
}

let pickCtx: CanvasRenderingContext2D | null = null;

/** Map point for a unit's normalized in-tile position, pulled toward the centre until it lies inside the tile. */
export function tilePoint(i: number, pos: { u: number; v: number }): [number, number] {
  pickCtx ??= document.createElement('canvas').getContext('2d');
  const g = tileGeoms()[i], t = TILES[i];
  const [x0, y0, x1, y1] = g.box;
  const tx = x0 + pos.u * (x1 - x0), ty = y0 + pos.v * (y1 - y0);
  for (const k of [0.8, 0.6, 0.4, 0.2]) {
    const x = t.x + (tx - t.x) * k, y = t.y + (ty - t.y) * k;
    if (pickCtx!.isPointInPath(g.path, x, y)) return [x, y];
  }
  return [t.x, t.y];
}
export function pickTile(x: number, y: number): number | null {
  pickCtx ??= document.createElement('canvas').getContext('2d');
  const g = tileGeoms();
  // land first (sea Voronoi cells are clipped around land, but borders are fuzzy)
  for (const pass of ['land', 'sea'] as const) {
    for (let i = 0; i < g.length; i++) {
      if (TILES[i].kind !== pass) continue;
      const [x0, y0, x1, y1] = g[i].box;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      if (pickCtx!.isPointInPath(g[i].path, x, y)) return i;
    }
  }
  return null;
}

/** Outline of a tile lifted slightly above the surface (line segments). */
export function outlinePoints(t: number, r = 1.0025): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (const ring of tileGeoms()[t].rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      // subdivide long edges so they follow the curve
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12));
      for (let k = 0; k < n; k++) {
        const f0 = k / n, f1 = (k + 1) / n;
        pts.push(mapToVec(a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0, r), mapToVec(a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1, r));
      }
    }
  }
  return pts;
}

/** Point along a great-circle arc from a to b (unit vectors), lifted by h(t). */
export function arcPoint(a: THREE.Vector3, b: THREE.Vector3, t: number, lift: number, out = new THREE.Vector3()) {
  const ang = a.angleTo(b);
  if (ang < 1e-6) out.copy(a);
  else {
    const s = Math.sin(ang);
    out.copy(a).multiplyScalar(Math.sin((1 - t) * ang) / s).addScaledVector(b, Math.sin(t * ang) / s);
  }
  return out.setLength(1 + lift * Math.sin(Math.PI * t));
}
/** Sphere point -> map pixel coords (inverse of mapToVec). */
export function vecToMap(p: THREE.Vector3): [number, number] {
  const v = p.clone().normalize();
  const lat = (Math.asin(Math.max(-1, Math.min(1, v.y))) * 180) / Math.PI;
  const lon = (Math.atan2(v.z, -v.x) * 180) / Math.PI - 180;
  return [mapX(lon), mapY(lat)];
}
/** Whether a map point lies inside territory `t` (so a ship stays on its sea, a tank on its land). */
export function inTile(t: number, x: number, y: number) {
  pickCtx ??= document.createElement('canvas').getContext('2d');
  const g = tileGeoms()[t];
  const W = 360 * K;
  // the map wraps at the date line: try the point one map-width either side too
  return [x, x - W, x + W].some((px) => px >= g.box[0] && px <= g.box[2] && y >= g.box[1] && y <= g.box[3] && pickCtx!.isPointInPath(g.path, px, y));
}
