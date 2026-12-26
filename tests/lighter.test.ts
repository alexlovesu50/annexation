import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { coarse } from '../src/client/globe/coarse';
import { Sharpness } from '../src/client/globe/pace';

describe('lighter drawing on weak devices', () => {
  it('gets coarser only when frames keep coming late while the map moves, and stops at the last step', () => {
    const run = (s: Sharpness, ms: number, n: number, moving = true) => { let changed = 0; for (let i = 0; i < n; i++) if (s.frame(ms, moving)) changed++; return changed; };
    const quick = new Sharpness(); expect(run(quick, 16.7, 500)).toBe(0); expect(run(quick, 33, 500, false)).toBe(0); expect(quick.level).toBe(0);
    const slow = new Sharpness(); expect(run(slow, 33, 500)).toBe(2); expect(slow.level).toBe(2); expect(run(slow, 33, 500)).toBe(0);
  });
  it('keeps the shape, its size and its colour groups with far fewer triangles', () => {
    const g = new THREE.SphereGeometry(1, 64, 48), n = g.index!.count; g.addGroup(0, n / 2 - ((n / 2) % 3), 0); g.addGroup(n / 2 - ((n / 2) % 3), n, 1); g.groups[1].count = n - g.groups[1].start;
    const c = coarse(g, 12); c.computeBoundingBox();
    expect(c.index!.count).toBeLessThan(n / 4); expect(c.index!.count).toBeGreaterThan(0); expect(c.groups).toHaveLength(2);
    expect(c.boundingBox!.max.y).toBeGreaterThan(0.9); expect(c.boundingBox!.max.y).toBeLessThanOrEqual(1);
  });
});
