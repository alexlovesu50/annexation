// The launch trucks of one nation stand together on one site that hardly grows.
import { describe, expect, it } from 'vitest';
import { park, TRUCKS } from '../src/client/globe/park';

describe('the launch site', () => {
  it('has a truck for every missile, all inside one circle and none in another', () => {
    for (let n = 1; n <= TRUCKS; n++) {
      const { at, size, room } = park(n); expect(at.length).toBe(n); expect(room).toBeLessThan(0.75);
      for (const [x, z] of at) expect(Math.hypot(Math.abs(x) + 0.5 * size, Math.abs(z) + 0.14 * size)).toBeLessThanOrEqual(room + 1e-9);
      for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) expect(Math.abs(at[i][0] - at[j][0]) > size || Math.abs(at[i][1] - at[j][1]) > 0.28 * size).toBe(true);
    }
  });
  it('takes far less ground than a site for each', () => { for (let n = 2; n <= TRUCKS; n++) expect(park(n).room ** 2).toBeLessThan(0.6 * n * park(1).room ** 2); expect(park(40).at.length).toBe(TRUCKS); });
});
