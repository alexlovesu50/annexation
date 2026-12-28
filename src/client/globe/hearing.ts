// What lies in the middle of the screen, for the sounds of the land (../land.ts).
import * as THREE from 'three';
import { clearPart } from '../clear';
import { TILES } from '../../shared/map';
import { AFAR, smooth, type Look } from '../land';
import { latOf, lonOf, mapX, mapY, pickTile } from './geo';

/** Desert, ice and tundra. The northern forests are poor land in the game, but there are birds in them. */
const barren = (t: number) => { const { desolate, y, country } = TILES[t], lat = latOf(y); return desolate && (lat <= 62 || lat > 68 || country === 'Greenland'); };
/** Past the edge of the territories: the Arctic Ocean with the north of Canada and Greenland, the Southern Ocean and Antarctica. */
const beyond = (x: number, y: number) => { const lat = latOf(y), lon = lonOf(x); return lat < -66 || (lat > 0 && lat < 83 && lon > -92 && lon < -18) ? 'bare' : 'sea'; };
/** Shares of sea, green and bare land over a few points of the map, the first counting most. */
function ground(points: [number, number][]) {
  const g = { sea: 0, green: 0, bare: 0 }; let sum = 0;
  points.forEach(([x, y], i) => { const t = pickTile(x, y), w = i ? 1 : 4; sum += w; g[t === null ? beyond(x, y) : TILES[t].kind === 'sea' ? 'sea' : barren(t) ? 'bare' : 'green'] += w; });
  g.sea /= sum; g.green /= sum; g.bare /= sum;
  return g;
}
const RING = Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3), Math.sin(i * Math.PI / 3)]);
/** How much of a town of `n` cities is heard when its middle is `off` away, it is `size` wide and `seen` reaches to the edge of the screen. */
const town = (off: number, size: number, seen: number, n: number) => (1 - smooth((off - size * 0.7) / (seen * 0.95))) * (0.72 + 0.28 * Math.min(1, (n - 1) / 4));

/** Over the globe: `high` is how far the orbit camera is from the centre of the Earth, `view` what is drawn. The spot listened to is
 *  the middle of the part of the map that no panel covers. It starts to be heard as the view starts to tilt. */
export function overGlobe(high: number, view: THREE.PerspectiveCamera, host: Element, things: THREE.Object3D[]): Look {
  const h = high - 1, near = smooth((0.6 - h) / 0.36);
  if (near <= 0) return AFAR;
  const { box, clear } = clearPart(host), ray = new THREE.Vector3((clear.l + clear.r) / box.width - 1, 1 - (clear.t + clear.b) / box.height, 0.5).unproject(view).sub(view.position).normalize();
  const along = -ray.dot(view.position), under = along * along - view.position.lengthSq() + 1;
  if (along < 0 || under < 0) return AFAR;   // only sky there
  const s = view.position.clone().addScaledVector(ray, along - Math.sqrt(under)).normalize(), east = new THREE.Vector3(0, 1, 0).cross(s).normalize(), north = s.clone().cross(east), p = new THREE.Vector3();
  const at = (a: number, b: number): [number, number] => { p.copy(s).addScaledVector(east, a).addScaledVector(north, b).normalize(); return [mapX(THREE.MathUtils.radToDeg(Math.atan2(p.z, -p.x)) - 180), mapY(THREE.MathUtils.radToDeg(Math.asin(p.y)))]; };
  let t = 0;
  for (const o of things) if (o.visible && o.userData.hit?.kind === 'city') t = Math.max(t, town(p.copy(o.position).normalize().distanceTo(s), o.userData.reach ?? 0.004, h * 0.34, o.userData.n ?? 1));
  return { near, town: t, ...ground([at(0, 0), ...RING.map(([a, b]) => at(a * h * 0.2, b * h * 0.2))]) };
}

/** Over the flat map: the middle and the height of what is seen, and how much of the whole that is. */
export function overMap(x: number, y: number, high: number, share: number, cities: (tile: number) => number): Look {
  const near = smooth((0.42 - share) / 0.24);
  if (near <= 0) return AFAR;
  let t = 0;
  for (const c of TILES) if (c.kind === 'land' && Math.abs(c.x - x) < high && Math.abs(c.y - y) < high) { const n = cities(c.id); if (n) t = Math.max(t, town(Math.hypot(c.x - x, c.y - y), 9, high / 2, n)); }
  return { near, town: t, ...ground([[x, y], ...RING.map(([a, b]) => [x + a * high * 0.28, y + b * high * 0.28] as [number, number])]) };
}
