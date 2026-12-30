// How a unit lies on the ground: a vehicle tips with the slope under it, people stand upright with their feet on it.
import * as THREE from 'three';
import type { UnitType } from '../shared/types';

/** No steeper than this, or it would look like falling over. */
const MOST = Math.tan((40 * Math.PI) / 180);
export interface Slope { y: number; x: number; z: number }
/** The plane that fits the ground best under a footprint of half-lengths `a` (along x) and `b` (along z). `h` gives the
 *  height at a place in it. A bump that stands out of the plane lifts it a little, so that it does not swallow the unit. */
export function slopeUnder(h: (x: number, z: number) => number, a: number, b: number): Slope {
  let y = 0, x = 0, z = 0;
  const at: number[] = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const v = h(i * a, j * b); at.push(v); y += v / 9; x += (i * v) / (6 * a); z += (j * v) / (6 * b); }
  const k = Math.hypot(x, z); if (k > MOST) { x *= MOST / k; z *= MOST / k; }
  let over = 0, n = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) over = Math.max(over, at[n++] - (y + x * i * a + z * j * b));
  return { y: y + over * 0.4, x, z };
}

const UP = new THREE.Vector3(0, 1, 0), to = new THREE.Vector3();
export const onFoot = (type: UnitType) => type === 'infantry' || type === 'general';
/** Lays `o` (what stands on the ground, in a frame whose y points up) on the slope. */
export function layOn(o: THREE.Object3D, s: Slope, foot: boolean) {
  if (foot) {   // the ground slants under them, they do not
    o.matrixAutoUpdate = false; o.matrix.set(1, 0, 0, 0, s.x, 1, s.z, s.y, 0, 0, 1, 0, 0, 0, 0, 1); o.matrixWorldNeedsUpdate = true;
    return;
  }
  o.position.y = s.y; o.quaternion.setFromUnitVectors(UP, to.set(-s.x, 1, -s.z).normalize());
}
