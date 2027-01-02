// How often the globe draws on a phone. Left alone it idles at 30 frames a second; touched or in flight it runs
// at 60. While a finger is busy on a panel it draws a little less often, so that the scroll, drag or tab change stays smooth,
// but it never stands still: a world that stops at every tap looks broken.
const touch = typeof matchMedia === 'function' ? matchMedia('(pointer: coarse)') : null;
export const onTouch = () => !!touch?.matches;

let easy = 0, hidden = 0;
/** The next `ms` belong to a panel: the map draws less often (touch screens only). */
export const easeMap = (ms: number) => { easy = Math.max(easy, performance.now() + ms); };
/** Something covers the map for the next `ms`: it need not be drawn (touch screens only). */
export const coverMap = (ms: number) => { hidden = Math.max(hidden, performance.now() + ms); };

let frozen = 0;
/** Something lies over the whole map: it stands still, on every device, until the returned way back is taken. */
export const freezeMap = () => { let on = true; frozen++; return () => { if (on) { on = false; frozen--; } }; };
export const mapFrozen = () => frozen > 0;

/** Ease the map while anything outside it scrolls or is dragged. */
export function watchPanels(map: HTMLElement) {
  const scroll = () => easeMap(140);
  const move = (e: PointerEvent) => { if (e.pointerType !== 'mouse' && !map.contains(e.target as Node)) easeMap(140); };
  document.addEventListener('scroll', scroll, { capture: true, passive: true });
  document.addEventListener('pointermove', move, { capture: true, passive: true });
  return () => { document.removeEventListener('scroll', scroll, true); document.removeEventListener('pointermove', move, true); };
}

/** Should a frame at `now` be skipped, the last one having been drawn at `drawn`? */
export function skipFrame(now: number, drawn: number, lively: boolean) {
  if (!onTouch()) return false;
  return now < hidden || now - drawn < (now < easy ? (lively ? 30 : 42) : lively ? 10 : 30);
}

/** Sharpness that follows what the device can draw: when frames keep coming late while the map moves, the picture gets
 *  a little coarser. The next visit starts one step above where the last one ended, in case it was a bad day. */
export const SHARP = [2, 1.6, 1.3];
export class Sharpness {
  private late: number[] = [];
  private rest = 0;
  constructor(public level = 0) {}
  get ratio() { return SHARP[this.level]; }
  /** Tell it how long the last frame took; true when the sharpness has just changed. */
  frame(ms: number, moving: boolean) {
    if (!moving || ms > 250) { this.late.length = 0; return false; }
    if (this.rest > 0) { this.rest -= ms; return false; }   // just changed: let it settle
    this.late.push(ms);
    if (this.late.length < 40) return false;
    const mid = [...this.late].sort((a, b) => a - b)[20]; this.late.length = 0;
    // a large screen shows a coarse picture more: there the last step is only for a machine that is far behind
    if (mid < (this.level && !onTouch() ? 30 : 21) || this.level === SHARP.length - 1) return false;
    this.level++; this.rest = 600; return true;
  }
}
