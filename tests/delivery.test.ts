import { describe, expect, it } from 'vitest';
import { hear, judge, pitchOf, standing, type Sample } from '../src/client/delivery';

/** A made-up talk with syllables four times a second (`swing` dB deep) and consonants between them: phrases of `say` seconds with `rest` seconds between, for `secs` in all. */
function talk(secs: number, say: number, rest: number, loud: number, swing: number, notes: number): Sample[] {
  const out: Sample[] = Array.from({ length: 12 }, () => ({ db: -62 }));
  for (let i = 0; i < secs * 20; i++) {
    const t = (i / 20) % (say + rest);
    out.push(t < say ? { db: loud + swing * Math.sin(i * 1.3), edge: -14 - swing * Math.sin(i * 1.3), hz: 150 * 2 ** (notes * Math.sin(i * 0.31) / 12) } : { db: -61 });
  }
  return out;
}
describe('judging a speech', () => {
  it('a lively talk with pauses beats a flat, hurried or mumbled one', () => {
    const good = judge(talk(30, 3.2, 0.8, -24, 9, 7))!, flat = judge(talk(24, 3.4, 0.8, -26, 0.5, 0.3))!, rush = judge(talk(8, 8, 0, -24, 9, 7))!, mumble = judge(talk(24, 3.4, 0.8, -47, 2, 1))!;
    expect(good.score).toBeGreaterThan(0.85);
    for (const x of [flat, rush, mumble]) expect(x.score).toBeLessThan(good.score - 0.2);
    expect(rush.pause).toBe(0);
    expect(flat.diction).toBeLessThan(0.3); expect(good.diction).toBeGreaterThan(0.8);
    // an ordinary reading is far from the top, and hardly anything brings the whole hall to its feet
    const plain = judge(talk(20, 3.2, 0.8, -30, 6.5, 4))!;
    expect(plain.score).toBeGreaterThan(0.35); expect(plain.score).toBeLessThan(0.7);
  });
  it('the hall rises more and more, and never quite all of it for less than the best', () => {
    expect([0.3, 0.5, 0.7, 0.85, 0.95].map(standing).every((x, i, a) => !i || x > a[i - 1])).toBe(true);
    expect(standing(0.3)).toBe(0); expect(standing(0.5)).toBeLessThan(0.2); expect(standing(0.9)).toBeLessThan(0.9);
    const hiss = hear(Float32Array.from({ length: 2048 }, () => (Math.random() - 0.5) * 0.2), 48000), hum = hear(Float32Array.from({ length: 2048 }, (_, i) => 0.1 * Math.sin(i * 0.02)), 48000);
    expect(hiss.edge!).toBeGreaterThan(hum.edge! + 15);
  });
  it('silence is no speech', () => { expect(judge(talk(20, 0, 1, -26, 5, 2))).toBeNull(); expect(judge([])).toBeNull(); });
  it('hears the pitch of a voice', () => {
    const tone = (hz: number) => Float32Array.from({ length: 2048 }, (_, i) => 0.3 * Math.sin(2 * Math.PI * hz * i / 48000) + 0.12 * Math.sin(4 * Math.PI * hz * i / 48000));
    for (const hz of [95, 140, 220, 300]) expect(Math.abs(12 * Math.log2(pitchOf(tone(hz), 48000)! / hz))).toBeLessThan(0.6);
    expect(pitchOf(new Float32Array(2048), 48000)).toBeUndefined();
  });
});
