import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { flush, gaze, sorted, type Piece } from '../src/client/globe/figures';

/** The mesh of a sculpted figure as the game stands it: turned a quarter, any base cut away, at its size in the game, in its own box. */
function mesh(id: string) {
  const { cutBelow: base = -1, size: long } = JSON.parse(readFileSync('public/assets/units/manifest.json', 'utf8'))[id];
  const b = readFileSync(`public/assets/units/${id}/lod0.glb`), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n), q = j.meshes[0].primitives[0];
  const at = (i: number) => (j.bufferViews[j.accessors[i].bufferView].byteOffset ?? 0) + (j.accessors[i].byteOffset ?? 0), pos = at(q.attributes.POSITION), idx = at(q.indices), step = j.bufferViews[j.accessors[q.attributes.POSITION].bufferView].byteStride ?? 12;
  const P: number[] = [], I: number[] = [];
  for (let i = 0; i < j.accessors[q.attributes.POSITION].count; i++) { const [x, y, z] = [0, 4, 8].map((k) => bin.readFloatLE(pos + i * step + k)); P.push(z, y, -x); }
  for (let t = 0; t < j.accessors[q.indices].count; t += 3) { const l = [0, 1, 2].map((k) => bin.readUInt32LE(idx + (t + k) * 4)); if (l.some((i) => P[i * 3 + 1] >= base)) I.push(...l); }
  const used = [...new Set(I)], wide = Math.max(...[0, 2].map((k) => Math.max(...used.map((i) => P[i * 3 + k])) - Math.min(...used.map((i) => P[i * 3 + k]))));
  P.forEach((v, i) => { P[i] = (v * long) / wide; });
  const lo = [0, 1, 2].map((k) => Math.min(...used.map((i) => P[i * 3 + k]))), size = [0, 1, 2].map((k) => Math.max(...used.map((i) => P[i * 3 + k])) - lo[k]);
  const go = sorted(id, P, I, lo as [number, number, number], size as [number, number, number]); let r = go.next(); while (!r.done) r = go.next();
  return { P, I, lo, size: size as [number, number, number], out: r.value as Piece[] };
}
const count = (l: Piece[], part: string, r?: number) => l.filter((p) => p.part === part && (r === undefined || p.r === r)).length;

describe('what people are made of', () => {
  it('each of the four soldiers has a face and hands of skin, a helmet of the nation and a rifle', () => {
    const { out } = mesh('infantry');
    for (const r of [1, 2, 3, 4]) expect(count(out, 'skin', r), 'soldier ' + r).toBeGreaterThan(80);
    expect(count(out, 'helmet', 0)).toBeGreaterThan(500);
    expect(count(out, 'rifle')).toBeGreaterThan(900);
    expect(count(out, 'cloth')).toBeGreaterThan(out.length / 3);
    expect(count(out, 'skin') / out.length).toBeLessThan(0.3);
  });
  it('both eyes of each soldier lie on the skin of his own face', () => {
    const { out, I, P, lo, size } = mesh('infantry');
    const seen = [0, 1, 2, 3].map(() => [0, 0]);
    out.forEach((p, t) => {
      if (p.part !== 'skin') return;
      const c = [0, 1, 2].map((q) => { const i = I[t * 3 + q] * 3; return [(P[i] - lo[0]) / size[0], (P[i + 1] - lo[1]) / size[1], ((P[i + 2] - lo[2]) / size[2]) * 2 - 1]; });
      const l = c.map((x) => gaze(p.r - 1).map((g) => g[0] * x[0] + g[1] * x[1] + g[2] * x[2] + g[3]));
      if (l.some((x) => x[2] < 1)) return;
      for (const side of [0, 1]) {   // is the middle of the eye within this triangle, seen from the front?
        const x = side ? 1.35 : -1.35, w = [0, 1, 2].map((q) => { const [a, b] = [l[(q + 1) % 3], l[(q + 2) % 3]]; return (a[0] - x) * b[1] - (b[0] - x) * a[1]; });
        if (w.every((v) => v > 0) || w.every((v) => v < 0)) seen[p.r - 1][side]++;
      }
    });
    for (const s of seen) for (const n of s) expect(n).toBeGreaterThan(0);
  });
  it('the general has eyes, hair, a badge and bare hands', () => {
    const { out, I, P, lo, size } = mesh('general');
    for (const part of ['eye', 'hair', 'gold', 'peak', 'leather', 'tablet']) expect(count(out, part), part).toBeGreaterThan(3);
    const hands = out.filter((p, t) => p.part === 'skin' && (P[I[t * 3] * 3] - lo[0]) / size[0] > 0.68).length;
    expect(hands).toBeGreaterThan(200);
    expect(count(out, 'skin') - hands).toBeGreaterThan(300);
  });
  it('lips are red, a shaven jaw is not', () => {
    const size: [number, number, number] = [0.6, 1.038, 0.545], s = -0.12;
    expect(flush('general', { u: 0.54, h: 0.857, s, c: 9586, size })).toBeGreaterThan(0.5);
    expect(flush('general', { u: 0.52, h: 0.843, s, c: 9586, size })).toBeLessThan(0);
  });
});
