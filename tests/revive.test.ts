import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { retry, watchContext } from '../src/client/revive';

// just enough of a browser: a page that can be hidden, a 3D canvas and one painted canvas
class Page extends EventTarget { hidden = false; free = true; createElement() { return { getContext: () => (this.free ? { getExtension: () => null } : null) }; } }
const canvas = () => Object.assign(new EventTarget(), { lost: false, getContext() { return { isContextLost: () => this.lost }; } });
let page: Page, el: EventTarget, gl: { lost: boolean }, map: ReturnType<typeof canvas>;
const repaint = vi.fn(), rebuild = vi.fn();
const go = (hidden: boolean) => { page.hidden = hidden; page.dispatchEvent(new Event('visibilitychange')); };
const watch = () => watchContext({ domElement: el, getContext: () => ({ isContextLost: () => gl.lost }) } as never, [map as never], repaint, rebuild);

describe('coming back from another app', () => {
  beforeEach(() => {
    vi.useFakeTimers(); repaint.mockClear(); rebuild.mockClear();
    page = new Page(); el = new EventTarget(); gl = { lost: false }; map = canvas();
    vi.stubGlobal('document', page); vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) }));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('paints the map again after a while away, not after a glance', () => {
    watch();
    go(true); vi.advanceTimersByTime(500); go(false);
    expect(repaint).not.toHaveBeenCalled();
    go(true); vi.advanceTimersByTime(60_000); go(false);
    expect(repaint).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000);
    expect(rebuild).not.toHaveBeenCalled();
  });
  it('paints again when the browser restores either kind of canvas', () => {
    watch();
    el.dispatchEvent(new Event('webglcontextrestored')); map.dispatchEvent(new Event('contextrestored'));
    expect(repaint).toHaveBeenCalledTimes(2);
  });
  it('builds the view again when the context never returns, once the browser allows one', () => {
    const stop = watch();
    gl.lost = true; page.free = false; el.dispatchEvent(new Event('webglcontextlost'));
    vi.advanceTimersByTime(6000); expect(rebuild).not.toHaveBeenCalled();
    page.free = true; vi.advanceTimersByTime(3000); expect(rebuild).toHaveBeenCalledTimes(1);
    stop(); el.dispatchEvent(new Event('webglcontextlost')); vi.advanceTimersByTime(9000);
    expect(rebuild).toHaveBeenCalledTimes(1);
  });
  it('downloads again what was cut off, waiting until the game is on screen', async () => {
    let n = 0; const load = vi.fn(async () => { if (n++ < 1) throw new Error('cut off'); return 'map'; });
    go(true); const got = retry(load);
    await vi.advanceTimersByTimeAsync(30_000); expect(load).toHaveBeenCalledTimes(1);
    go(false); expect(await got).toBe('map');
    const never = retry(async () => { throw new Error('gone'); }).catch((e) => e.message);
    await vi.advanceTimersByTimeAsync(30_000); expect(await never).toBe('gone');
  });
});
