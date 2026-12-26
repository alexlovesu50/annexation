import { describe, expect, it } from 'vitest';
import { ADS, NO_AD, adFor } from '../src/client/ads';

describe('newspaper advertisements', () => {
  const quiet = new Set<string>();
  it('are written in all four languages', () => {
    for (const a of [...ADS, NO_AD]) for (const m of [a.h, a.t, ...(a.s ? [a.s] : [])]) {
      expect(m).toHaveLength(4);
      expect(new Set(m).size).toBe(4);
      expect(m[0]).not.toMatch(/[가-힣]/);
    }
  });
  it('do not come back before a paper has shown them all', () => {
    const n = ADS.filter((a) => !a.when).length;
    for (const paper of [0, 5, 4294967295]) expect(new Set(Array.from({ length: n }, (_, k) => adFor(paper, k + 1, quiet))).size).toBe(n);
  });
  it('answer the news, and fall silent after a nuclear strike or a famine', () => {
    const seen = Array.from({ length: 9 }, (_, k) => adFor(3, k, new Set(['blackout'])));
    expect(seen.some((a) => a.when?.includes('blackout'))).toBe(true);
    for (const k of ['nuke_strike', 'hunger']) expect(adFor(3, 2, new Set([k, 'treaty']))).toBe(NO_AD);
  });
});
