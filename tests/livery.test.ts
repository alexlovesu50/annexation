import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bandsOf, cutsOf, inside } from '../src/client/globe/livery';
import { coarse } from '../src/client/globe/coarse';
import type { UnitType } from '../src/shared/types';

const UNITS: UnitType[] = ['infantry', 'general', 'mech', 'tank', 'artillery', 'aaa', 'sam', 'fighter', 'bomber', 'transport', 'destroyer', 'cruiser', 'battleship', 'carrier', 'submarine'];
const own = (id: string) => bandsOf(id).filter((b) => b.tone === undefined);

describe('markings of a nation', () => {
  it('every unit carries one, and each lies somewhere on the model', () => {
    for (const id of UNITS) {
      expect(own(id).length, id).toBeGreaterThan(0);
      for (const b of bandsOf(id)) {
        let hit = false;
        for (let u = 0; u <= 1; u += 0.01) for (let h = 0; h <= 1; h += 0.02) for (let s = -1; s <= 1; s += 0.05) if ((!b.on || b.on(u, h, s)) && b.planes.every((p) => p[0] * u + p[1] * h + p[2] * s + p[3] > 0)) hit = true;
        expect(hit, id).toBe(true);
      }
    }
  });
  it('warships are told apart by the number of bands: one, two, three', () => {
    expect(['destroyer', 'cruiser', 'battleship'].map((id) => own(id).length)).toEqual([1, 2, 3]);
    // the hull is divided between two bands, clear of both
    for (const id of ['cruiser', 'battleship']) for (const u of cutsOf(id)) for (const b of own(id)) expect(b.planes.slice(0, 2).every((p) => p[0] * u + p[3] > 0), id).toBe(false);
    for (const id of ['cruiser', 'battleship']) expect(cutsOf(id).length).toBe(own(id).length - 1);
  });
  it('the four faces of a squad differ', () => {
    expect(new Set(bandsOf('infantry').map((b) => b.tone).filter((t) => t !== undefined)).size).toBe(4);
  });
  it('a lighter model keeps the edges where they were', () => {
    const g = new THREE.PlaneGeometry(1, 1, 40, 40), edge = [[new THREE.Vector4(1, 0, 0, 0.21), new THREE.Vector4(-1, 0, 0, 0.13)]], p = g.attributes.position, band: number[] = [];
    for (let i = 0; i < p.count; i++) band.push(...inside(edge[0], p, i), 0.4);
    g.setAttribute('band', new THREE.Float32BufferAttribute(band, 4)); g.userData.bands = edge;
    const c = coarse(g, 9), q = c.attributes.position, b = c.attributes.band;
    expect(q.count).toBeLessThan(p.count / 4);
    for (let i = 0; i < q.count; i++) { expect(b.getX(i)).toBeCloseTo(q.getX(i) + 0.21, 5); expect(b.getY(i)).toBeCloseTo(0.13 - q.getX(i), 5); }
  });
});
