import { describe, expect, it } from 'vitest';
import { PATH_IDS } from '../src/shared/paths';
import { AIDES, AIDE_IDS } from '../src/client/guide/aides';
import { AIM, ANY, DIFFS, NAMES, O } from '../src/client/guide/office';

const lines = (x: unknown): string[][] => (Array.isArray(x) && x.every((y) => typeof y === 'string') ? [x as string[]]
  : x && typeof x === 'object' ? Object.values(x).flatMap(lines) : []);
const holes = (t: string) => (t.match(/\{\w+\}/g) ?? []).sort().join();

describe('taking office', () => {
  it('offers two women and two men as chief of staff', () => {
    expect(AIDE_IDS).toHaveLength(4);
    expect(AIDE_IDS.filter((x) => AIDES[x].woman)).toHaveLength(2);
  });
  it('has advice for every goal and every step of setting up', () => {
    for (const id of PATH_IDS) expect(Object.keys(AIM[id].tips)).toEqual(['setup_capitals', 'setup_cities', 'setup_units']);
  });
  it('says every line in all four languages, with the same blanks', () => {
    for (const m of [AIDES, O, NAMES, DIFFS, AIM, ANY].flatMap(lines)) {
      expect(m).toHaveLength(4);
      for (const t of m) { expect(t.trim()).not.toBe(''); expect(holes(t)).toBe(holes(m[0])); }
      expect(m[1]).toMatch(/[가-힣]/); expect(m[2]).toMatch(/[а-яё]/i); expect(m[3]).toMatch(/[\u4e00-\u9fff]/);
    }
  });
  it('offers names that fit the name field', () => {
    for (const m of NAMES) for (const n of m) expect(n.length).toBeLessThanOrEqual(20);
  });
});
