import { describe, expect, it } from 'vitest';
import { discsOf, heart, place, roomOf, type Disc, type Ring } from '../src/client/globe/layout';

const box = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const SIZES = [1, 0.8, 0.6, 0.5];

/** Everything placed lies inside the frontier, edge and all, and clear of the rest. */
function sound(rings: Ring[], items: Disc[], fit: ReturnType<typeof place>, taken: Disc[] = []) {
  const room = roomOf(rings), put = items.flatMap((it, i) => (fit.at[i] ? [{ ...it, ...fit.at[i]!, r: it.r * fit.size, rim: (it.rim ?? 0) * fit.size }] : []));
  put.forEach((a, i) => {
    expect(room.edge(a.x, a.y)).toBeGreaterThanOrEqual(a.r + a.rim - 1e-6);
    for (const b of [...put.slice(i + 1), ...taken]) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r - 1e-6);
  });
  return put.length;
}

describe('where things stand in a territory', () => {
  it('keeps a stack at its own spot when there is room', () => {
    const fit = place(roomOf([box(0, 0, 10, 10)]), [{ x: 7, y: 3, r: 1 }], [], { sizes: SIZES, gap: 0.1 });
    expect(fit).toEqual({ size: 1, at: [{ x: 7, y: 3 }] });
  });
  it('keeps everything apart, off the buildings and inside the frontier', () => {
    const rings = [box(0, 0, 10, 8)], items = Array.from({ length: 9 }, (_, i) => ({ x: 9.8, y: 4, r: 0.8 + (i % 3) * 0.2 })), taken = [{ x: 5, y: 4, r: 1.2, rim: 0.2 }];
    const fit = place(roomOf(rings), items, taken, { sizes: SIZES, gap: 0.1 });
    expect(sound(rings, items, fit, taken)).toBe(9);
  });
  it('draws a crowd smaller rather than over the frontier, and leaves out what still finds no room', () => {
    const rings = [box(0, 0, 4, 4)], items = Array.from({ length: 6 }, () => ({ x: 2, y: 2, r: 1 }));
    const fit = place(roomOf(rings), items, [], { sizes: SIZES, gap: 0 });
    expect(fit.size).toBeLessThan(1);
    expect(sound(rings, items, fit)).toBe(6);
    const many = Array.from({ length: 40 }, () => ({ x: 2, y: 2, r: 1 })), tight = place(roomOf(rings), many, [], { sizes: SIZES, gap: 0 });
    expect(tight.at).toHaveLength(40); expect(tight.at).toContain(null);
    sound(rings, many, tight);
  });
  it('gathers the plots of one nation side by side', () => {
    const items = [{ x: 5, y: 5, r: 1.5, rim: 0.2, team: 'a' }, { x: 5, y: 5, r: 1, rim: 0.2, team: 'a' }, { x: 5, y: 5, r: 1, rim: 0.2, team: 'b' }];
    const fit = place(roomOf([box(0, 0, 10, 10)]), items, [], { sizes: SIZES, gap: 0.3 }), [a, b, c] = fit.at.map((p) => p!);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(2.5, 1);   // touching
    expect(Math.hypot(a.x - c.x, a.y - c.y)).toBeGreaterThanOrEqual(3.2 - 1e-6);   // another nation keeps its distance, edges and all
  });
  it('turns a ship along a narrow channel, whole and at full size', () => {
    const rings = [box(0, 0, 2, 20)], room = roomOf(rings), ship = { x: 1, y: 6, r: 0.5, bow: { x: 2.5, y: 0 } };
    const fit = place(room, [ship, ship], [], { sizes: [1, 0.5], gap: 0.1 });
    expect(fit.size).toBe(1);
    const parts = fit.at.map((p) => discsOf({ ...ship, ...p! }));
    for (const d of parts.flat()) expect(room.edge(d.x, d.y)).toBeGreaterThanOrEqual(d.r - 1e-6);
    for (const a of parts[0]) for (const b of parts[1]) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(1 - 1e-6);
    expect(Math.abs(fit.at[0]!.bow!.y)).toBeCloseTo(2.5);
    const open = place(roomOf([box(0, 0, 12, 12)]), [{ ...ship, x: 6 }], [], { sizes: [1], gap: 0 });
    expect(open.at[0]!.bow).toEqual({ x: 2.5, y: 0 });   // room enough: it keeps its heading
  });
  it('sees no frontier between two parts of the same territory', () => {
    const room = roomOf([box(0, 0, 2, 4), [[2, 0], [4, 0], [4, 4], [2, 4]]]), h = heart(room);
    expect(room.edge(2, 2)).toBeCloseTo(2); expect(h.r).toBeCloseTo(2, 1);
  });
});
