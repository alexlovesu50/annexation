// Mountain ranges standing on the globe where the map has them, in the painted look of everything else.
import * as THREE from 'three';
import { MAP, TILES } from '../../shared/map';
import { CityKit, cityMats, geometryOf, rng } from './cities/kit';
import { frameAt, mapToVec } from './geo';

/** A cluster of peaks with snow on top. */
function range(seed: number) {
  const r = rng(seed), k = new CityKit(r); k.dusk = 0.25;
  const peak = (x: number, z: number, h: number, w: number) => {
    const n = 7, a0 = r() * 6, R = Array.from({ length: n }, () => w * (0.8 + r() * 0.45)), at = (i: number, q: number): [number, number, number] => { const a = a0 + ((i % n) * 2 * Math.PI) / n, s = R[i % n] * (1 - q) * (1 - 0.35 * q); return [x + Math.sin(a) * s, h * q, z + Math.cos(a) * s]; };
    for (let i = 0; i < n; i++) {
      const snow = 0.62 + ((i * 37) % 10) / 60, snow2 = 0.62 + (((i + 1) % n) * 37 % 10) / 60, rock = [0x8d8272, 0x7f7566, 0x988d7b][i % 3];
      k.face(rock, [at(i, 0), at(i + 1, 0), at(i + 1, snow2), at(i, snow)]).face(0xf6f8fa, [at(i, snow), at(i + 1, snow2), [x, h, z]]);
    }
  };
  peak(0, 0, 0.44, 0.26); peak(0.26, 0.05, 0.31, 0.2); peak(-0.25, -0.03, 0.34, 0.21); peak(0.1, 0.18, 0.2, 0.15); peak(-0.13, 0.17, 0.17, 0.14);
  return geometryOf(k.body);
}

export function mountains(size: number) {
  const seen = new Set<string>(), spots = MAP.mountainMarks.filter((m) => { const k = `${Math.round(m.x / 6)},${Math.round(m.y / 6)}`; if (seen.has(k)) return false; seen.add(k); return !TILES.some((t) => t.kind === 'land' && Math.hypot(t.x - m.x, t.y - m.y) < 7); });
  const g = new THREE.Group(), kinds = 3, mat = cityMats('#fff')[0];
  for (let v = 0; v < kinds; v++) {
    const mine = spots.filter((_, i) => i % kinds === v), mesh = new THREE.InstancedMesh(range(v + 3), mat, mine.length), m4 = new THREE.Matrix4();
    mine.forEach((m, i) => { const p = mapToVec(m.x, m.y, 1.0002), f = frameAt(p), s = size * (0.48 + ((i * 7) % 5) * 0.05); m4.copy(f.m).multiply(new THREE.Matrix4().makeRotationY(i * 1.3)).scale(new THREE.Vector3(s, s, s)).setPosition(p); mesh.setMatrixAt(i, m4); });
    mesh.castShadow = mesh.receiveShadow = true; mesh.raycast = () => {}; g.add(mesh);
  }
  return g;
}
