import { describe, expect, it } from 'vitest';
import { spreadOut } from '../src/client/globe/spread';

describe('unit stacks within a tile', () => {
  it('pushes stacks apart and off buildings until nothing overlaps', () => {
    const items = Array.from({ length: 9 }, (_, i) => ({ x: (i % 2) * 0.1, y: 0, r: 1 + (i % 3) * 0.3, air: false }));
    items.push({ x: 0, y: 0, r: 1, air: true });
    const fixed = [{ x: 0, y: 0, r: 1.5 }, { x: 3, y: 1, r: 1 }];
    spreadOut(items, fixed, 0.1);
    const g = items.filter((i) => !i.air);
    for (let i = 0; i < g.length; i++) {
      for (let j = i + 1; j < g.length; j++) expect(Math.hypot(g[i].x - g[j].x, g[i].y - g[j].y)).toBeGreaterThanOrEqual(g[i].r + g[j].r + 0.1 - 1e-3);
      for (const f of fixed) expect(Math.hypot(g[i].x - f.x, g[i].y - f.y)).toBeGreaterThanOrEqual(g[i].r + f.r + 0.1 - 1e-3);
    }
    expect(items[9]).toMatchObject({ x: 0, y: 0 });   // aircraft stay put
    // and they stay reasonably close together, not flung away
    expect(Math.max(...g.map((i) => Math.hypot(i.x, i.y)))).toBeLessThan(10);
  });
});

describe('stacks keep to their own territory', () => {
  it('never pushes a stack out of the tile (a ship onto the shore)', () => {
    // the sea is the half-plane x < 2; four ships want the same spot near the shore
    const inside = (x: number) => x < 2;
    const items = Array.from({ length: 4 }, () => ({ x: 1.5, y: 0, r: 1, air: false }));
    spreadOut(items, [], 0.1, (x) => inside(x), { x: -3, y: 0 });
    for (const it of items) expect(inside(it.x)).toBe(true);
    // with room to the side they still end up apart
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(Math.hypot(items[i].x - items[j].x, items[i].y - items[j].y)).toBeGreaterThan(1.5);
  });
});
