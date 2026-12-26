// Mountain ranges standing on the globe where the map has them, weathered like everything else.
import * as THREE from 'three';
import { MAP, TILES } from '../../shared/map';
import { CityKit, cityMats, geometryOf } from './cities/kit';
import { massif } from './cities/rock';
import { frameAt, mapToVec } from './geo';

export function mountains(size: number) {
  const seen = new Set<string>(), spots = MAP.mountainMarks.filter((m) => { const k = `${Math.round(m.x / 6)},${Math.round(m.y / 6)}`; if (seen.has(k)) return false; seen.add(k); return !TILES.some((t) => t.kind === 'land' && Math.hypot(t.x - m.x, t.y - m.y) < 7); });
  const g = new THREE.Group(), kinds = 3, mat = cityMats('#fff')[0];
  for (let v = 0; v < kinds; v++) {
    const mine = spots.filter((_, i) => i % kinds === v), mesh = new THREE.InstancedMesh(geometryOf(new CityKit().solid(massif(v + 3)).body), mat, mine.length), m4 = new THREE.Matrix4();
    mine.forEach((m, i) => { const p = mapToVec(m.x, m.y, 1.0002), f = frameAt(p), s = size * (0.48 + ((i * 7) % 5) * 0.05); m4.copy(f.m).multiply(new THREE.Matrix4().makeRotationY(i * 1.3)).scale(new THREE.Vector3(s, s, s)).setPosition(p); mesh.setMatrixAt(i, m4); });
    mesh.castShadow = mesh.receiveShadow = true; mesh.raycast = () => {}; g.add(mesh);
  }
  return g;
}
