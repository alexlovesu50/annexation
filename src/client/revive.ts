// Coming back from another app. While the game is in the background a phone may take back graphics memory: the 3D
// context is lost, and the canvases our textures are painted on can come back empty. three.js uploads its textures
// again by itself, but from those canvases, so whatever is painted has to be painted once more. If the browser never
// returns the context, the view is built afresh.
import type * as THREE from 'three';

const AWAY = 2000;    // shorter trips lose nothing
const PATIENCE = 2500; // how long the browser gets to restore a context by itself

/** Canvases that are painted once and kept: held in ordinary memory, which survives the background. */
export const KEPT: CanvasRenderingContext2DSettings = { willReadFrequently: true };

const lost2d = (cv: HTMLCanvasElement) => (cv.getContext('2d') as (CanvasRenderingContext2D & { isContextLost?: () => boolean }) | null)?.isContextLost?.() ?? false;

/** Will the browser hand out a 3D context just now? Right after a loss it may refuse for a while. */
function available() {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!gl;
}

/** `repaint` when painted content may be gone, `rebuild` when the view cannot be saved. Returns the way to stop watching. */
export function watchContext(renderer: Pick<THREE.WebGLRenderer, 'domElement' | 'getContext'>, painted: HTMLCanvasElement[], repaint: () => void, rebuild: () => void) {
  const el = renderer.domElement;
  let timer = 0, left: number | null = document.hidden ? Date.now() : null;
  const check = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (document.hidden || !(renderer.getContext().isContextLost() || painted.some(lost2d))) return;
      if (available()) rebuild(); else check();
    }, PATIENCE);
  };
  const back = () => {
    if (document.hidden) { left = Date.now(); return; }
    if (left !== null && Date.now() - left > AWAY) repaint();
    left = null;
    check();
  };
  // a page kept whole while another was shown (Safari) returns without a visibility change
  const shown = (e: PageTransitionEvent) => { if (e.persisted) { repaint(); check(); } };
  el.addEventListener('webglcontextlost', check);
  el.addEventListener('webglcontextrestored', repaint);
  for (const cv of painted) { cv.addEventListener('contextlost', check); cv.addEventListener('contextrestored', repaint); }
  document.addEventListener('visibilitychange', back);
  window.addEventListener('pageshow', shown);
  return () => {
    clearTimeout(timer);
    el.removeEventListener('webglcontextlost', check);
    el.removeEventListener('webglcontextrestored', repaint);
    for (const cv of painted) { cv.removeEventListener('contextlost', check); cv.removeEventListener('contextrestored', repaint); }
    document.removeEventListener('visibilitychange', back);
    window.removeEventListener('pageshow', shown);
  };
}

const onScreen = () => new Promise<void>((res) => {
  if (!document.hidden) return res();
  const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); res(); } };
  document.addEventListener('visibilitychange', f);
});

/** Downloads are cut off when the game leaves the screen: try a few more times, only while it is on screen. */
export async function retry<T>(load: () => Promise<T>, waits = [800, 2500, 6000]): Promise<T> {
  for (const ms of waits) {
    try { return await load(); } catch { await new Promise((r) => setTimeout(r, ms)); await onScreen(); }
  }
  return load();
}
