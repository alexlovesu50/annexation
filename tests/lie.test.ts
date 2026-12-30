import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { layOn, slopeUnder } from '../src/client/lie';

describe('how a unit lies on the ground', () => {
  it('finds the slope under it, and ignores what is level', () => {
    const s = slopeUnder((x, z) => 0.5 + 0.3 * x - 0.2 * z, 0.4, 0.2);
    expect([s.y, s.x, s.z].map((v) => +v.toFixed(6))).toEqual([0.5, 0.3, -0.2]);
    const level = slopeUnder(() => 1, 1, 1);
    expect([level.y, level.x, level.z].map((v) => +v.toFixed(9) + 0)).toEqual([1, 0, 0]);
    const steep = slopeUnder((x) => 3 * x, 1, 1);
    expect(Math.atan(steep.x) * 180 / Math.PI).toBeCloseTo(40);
  });
  it('a vehicle rests on the plane; people stay upright on it', () => {
    const s = { y: 0.1, x: 0.4, z: -0.25 }, car = new THREE.Group(), men = new THREE.Group();
    layOn(car, s, false); layOn(men, s, true); car.updateMatrixWorld(true); men.updateMatrixWorld(true);
    for (const [x, z] of [[1, 0], [0, 1], [-0.6, 0.3]]) {
      const p = new THREE.Vector3(x, 0, z).applyMatrix4(car.matrixWorld), q = new THREE.Vector3(x, 0, z).applyMatrix4(men.matrixWorld);
      expect(p.y).toBeCloseTo(s.y + s.x * p.x + s.z * p.z);
      expect(q.y).toBeCloseTo(s.y + s.x * x + s.z * z);
      expect([q.x, q.z]).toEqual([x, z]);
    }
    const head = new THREE.Vector3(0, 1, 0).applyMatrix4(men.matrixWorld);
    expect([head.x, head.z]).toEqual([0, 0]);
  });
});
