import { describe, expect, it } from 'vitest';
import { judge, pitchOf, type Sample } from '../src/client/delivery';

/** A made-up talk: phrases of `say` seconds with `rest` seconds between, for `secs` in all. */
function talk(secs: number, say: number, rest: number, loud: number, swing: number, notes: number): Sample[] {
  const out: Sample[] = Array.from({ length: 12 }, () => ({ db: -62 }));
  for (let i = 0; i < secs * 20; i++) {
    const t = (i / 20) % (say + rest);
    out.push(t < say ? { db: loud + swing * Math.sin(i * 0.7), hz: 150 * 2 ** (notes * Math.sin(i * 0.31) / 12) } : { db: -61 });
  }
  return out;
}
describe('judging a speech', () => {
  it('a lively talk with pauses beats a flat, hurried or mumbled one', () => {
    const good = judge(talk(24, 3.4, 0.8, -26, 7, 4))!, flat = judge(talk(24, 3.4, 0.8, -26, 0.5, 0.3))!, rush = judge(talk(8, 8, 0, -26, 7, 4))!, mumble = judge(talk(24, 3.4, 0.8, -47, 2, 1))!;
    expect(good.score).toBeGreaterThan(0.85);
    for (const x of [flat, rush, mumble]) expect(x.score).toBeLessThan(good.score - 0.2);
    expect(rush.pause).toBe(0);
  });
  it('silence is no speech', () => { expect(judge(talk(20, 0, 1, -26, 5, 2))).toBeNull(); expect(judge([])).toBeNull(); });
  it('hears the pitch of a voice', () => {
    const tone = (hz: number) => Float32Array.from({ length: 2048 }, (_, i) => 0.3 * Math.sin(2 * Math.PI * hz * i / 48000) + 0.12 * Math.sin(4 * Math.PI * hz * i / 48000));
    for (const hz of [95, 140, 220, 300]) expect(Math.abs(12 * Math.log2(pitchOf(tone(hz), 48000)! / hz))).toBeLessThan(0.6);
    expect(pitchOf(new Float32Array(2048), 48000)).toBeUndefined();
  });
});
