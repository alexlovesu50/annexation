import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildCity } from '../src/client/globe/cities';
import { relief } from '../src/client/globe/cities/civic';
import { STYLES, type StyleId } from '../src/client/globe/cities/styles';
import { sheetOf } from '../src/client/globe/river';
import { TREES, treeShape } from '../src/client/globe/trees';
import { woodAt } from '../src/client/globe/woods';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });

const tris = (g: THREE.BufferGeometry) => (g.index?.count ?? g.attributes.position.count) / 3;
const sound = (g: THREE.BufferGeometry) => { for (const a of ['position', 'normal']) expect((g.attributes[a].array as Float32Array).every(Number.isFinite)).toBe(true); };

describe('trees, rivers and façades of the globe', () => {
  it('grows every tree one unit high, with fewer leaves the further off it is', () => {
    for (const k of TREES) {
      const [near, mid, far] = ([0, 1, 2] as const).map((d) => treeShape(k, d));
      for (const g of [near, mid, far]) { sound(g); g.computeBoundingBox(); expect(g.boundingBox!.max.y, k).toBeGreaterThan(0.6); expect(g.boundingBox!.max.y, k).toBeLessThan(1.5); expect(g.boundingBox!.min.y, k).toBeGreaterThan(-0.2); }
      expect(tris(near)).toBeGreaterThan(tris(mid)); expect(tris(mid)).toBeGreaterThan(tris(far)); expect(tris(far), k).toBeLessThan(40);
    }
  });
  it('plants woods where the ground is dark green, not on sand, snow or water', () => {
    const at = (hex: number) => { const c = new THREE.Color(hex); return woodAt(c.r, c.g, c.b); };
    expect(at(0x24401f)).toBeGreaterThan(0.5);
    for (const bare of [0xd8c090, 0xf4f6f8, 0x0b2a55]) expect(at(bare), bare.toString(16)).toBeLessThan(0.1);
  });
  it('gives towns on water a sheet to mirror them in, and leaves the others dry', () => {
    let wet = 0, dry = 0;
    for (const id of Object.keys(STYLES) as StyleId[]) { const life = buildCity(id, 6, false, 0); if (!life.water) { dry++; continue; } wet++; const g = sheetOf(life.water); sound(g); expect(g.attributes.bank.count).toBe(g.attributes.position.count); }
    expect(wet).toBeGreaterThan(0); expect(dry).toBeGreaterThan(0);
  });
  it('works façades out of plain blocks', () => {
    const block = { m: { x: 0, y: 0, z: 0, c: 1, s: 0, k: 1 }, w: 0.03, h: 0.08, d: 0.03, win: 1, hex: 0xffffff };
    const full = relief([block]), lean = relief([block], true);
    expect([...full.pos, ...full.nor].every(Number.isFinite)).toBe(true); expect(full.pos.length / 9).toBeGreaterThan(20); expect(lean.pos.length).toBeLessThanOrEqual(full.pos.length);
  });
});
