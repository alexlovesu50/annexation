import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cutOut, readIndex } from '../src/client/song';

describe('songs in pieces', () => {
  for (const name of ['triumph-title', 'quietly-the-world-unfolds', 'ah-ah-ah', 'triumph-of-civilization']) it(`${name}: a piece holds exactly its own packets`, () => {
    const file = new Uint8Array(readFileSync(`public/assets/audio/${name}.m4a`)), x = readIndex(file)!;
    expect(x.rate).toBe(48000);
    expect((x.sizes.length * x.per) / x.rate).toBeGreaterThan(100);
    const n = x.sizes.length;
    for (const [a, b] of [[0, 502], [487, 1003], [n - 40, n]]) {
      const cut = cutOut(file, x, a, b), y = readIndex(cut)!;
      expect(y.sizes).toEqual(x.sizes.slice(a, b));
      expect([y.rate, y.per]).toEqual([x.rate, x.per]);
      for (const i of [0, 7, b - a - 1]) expect(Buffer.from(cut.subarray(y.at[i], y.at[i] + y.sizes[i])).equals(Buffer.from(file.subarray(x.at[a + i], x.at[a + i] + x.sizes[a + i])))).toBe(true);
      expect(y.at.at(-1)! + y.sizes.at(-1)!).toBe(cut.length);
    }
  });
  it('anything else is left to be read whole', () => expect(readIndex(new Uint8Array(64))).toBeNull());
});
