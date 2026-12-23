import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetSeen, markSeen, readTime, wasSeen } from '../src/client/seen';

describe('hints shown once', () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
    forgetSeen();
  });
  afterEach(() => vi.unstubAllGlobals());
  it('knows a hint again whatever numbers it carries', () => {
    expect(wasSeen('Pay 3 iron, 1.5 oil')).toBe(false);
    markSeen('Pay 3 iron, 1.5 oil');
    expect(wasSeen('Pay 12 iron, 2 oil')).toBe(true);
    expect(wasSeen('Pay 12 grain')).toBe(false);
    expect(JSON.parse(localStorage.getItem('annex.seen')!)).toHaveLength(1);
    forgetSeen();
    expect(wasSeen('Pay 3 iron, 1.5 oil')).toBe(false);
  });
  it('leaves time to read, within limits', () => {
    expect(readTime('다른 모두가 준비됐어요. 당신을 기다리는 중이에요.', 3500)).toBeLessThanOrEqual(3500);
    expect(readTime('Ready', 3500)).toBe(1800);
    expect(readTime('x'.repeat(400), 9000)).toBe(9000);
  });
});
