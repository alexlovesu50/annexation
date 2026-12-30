import { beforeEach, describe, expect, it, vi } from 'vitest';

const sent: number[][] = [];
let kept: Record<string, string>;
const load = async () => { vi.resetModules(); return import('../src/client/haptic'); };
beforeEach(() => {
  sent.length = 0; kept = {};
  vi.stubGlobal('navigator', { vibrate: (p: number[]) => { if (Array.isArray(p)) sent.push(p); return true; } });
  vi.stubGlobal('document', { hidden: false });
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => { kept[k] = v; } });
});

describe('haptics', () => {
  it('are taps, never a buzz', async () => {
    const { TOUCH } = await load();
    for (const p of Object.values(TOUCH)) p.forEach((ms, i) => (i % 2 ? expect(ms).toBeGreaterThanOrEqual(30) : expect(ms).toBeLessThanOrEqual(28)));
  });
  it('stay apart in a hail of hits, and only something stronger breaks in', async () => {
    const { feel, TOUCH } = await load();
    expect([feel('knock', 0), feel('knock', 60), feel('tap', 100), feel('thud', 120), feel('knock', 200), feel('knock', 900)]).toEqual([true, false, false, true, false, true]);
    expect(sent).toEqual([[...TOUCH.knock], [...TOUCH.thud], [...TOUCH.knock]]);
  });
  it('can be switched off, and that is remembered', async () => {
    const a = await load(); a.setHaptics(false);
    expect(a.feel('quake', 5000)).toBe(false);
    const b = await load(); expect(b.feel('quake', 5000)).toBe(false);
    b.setHaptics(true); expect(sent).toHaveLength(1);
    expect((await load()).feel('tap', 9000)).toBe(true);
  });
  it('do nothing where the phone has none', async () => {
    vi.stubGlobal('navigator', {});
    const { canFeel, feel } = await load(); expect(canFeel()).toBe(false); expect(feel('blow', 0)).toBe(false);
  });
  it('know whose missile it is and whether it came through', async () => {
    const { touchOfStrike: f } = await load(), e = { kind: 'IRBM' as never, stop: 1, result: 'hit', victim: 'me', owner: 'x' };
    expect([f(e, 'me'), f({ ...e, nuclear: true }, 'me'), f({ ...e, stop: 0.8 }, 'me'), f({ ...e, leg: 'up' }, 'me'), f(e, 'x'), f(e, 'other'), f({ ...e, kind: 'ASAT', result: 'missed' }, 'me')]).toEqual(['blow', 'quake', 'tap', null, 'tap', null, 'tap']);
  });
  it('know whose unit is hit in a battle', async () => {
    const { touchOfEvent: f } = await load(), side = (id?: string) => id?.[0];
    expect([f({ k: 'loss', a: 'D1', b: 'A1' }, 'A', side), f({ k: 'loss', a: 'A1', b: 'D1' }, 'A', side), f({ k: 'kill', b: 'A1' }, 'A', side), f({ k: 'kill', b: 'D1' }, 'A', side), f({ k: 'strike', a: 'D9', b: 'A1' }, 'A', side), f({ k: 'fire', a: 'D1', b: 'A1' }, 'A', side), f({ k: 'kill', b: 'A1' }, null, side)])
      .toEqual(['knock', null, 'thud', 'tap', 'thud', null, null]);
  });
});
