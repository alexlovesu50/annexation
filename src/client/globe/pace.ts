// How often the globe draws on a phone. A finger on a panel gets the whole frame: the map behind it waits until the
// scroll, drag or tab change is over. Left alone it idles at 30 frames a second; touched or in flight it runs at 60.
const touch = typeof matchMedia === 'function' ? matchMedia('(pointer: coarse)') : null;
export const onTouch = () => !!touch?.matches;

let until = 0;
/** Keep the map still for the next `ms` (touch screens only). */
export const holdMap = (ms: number) => { until = Math.max(until, performance.now() + ms); };

/** Hold the map while anything outside it scrolls or is dragged. */
export function watchPanels(map: HTMLElement) {
  const scroll = () => holdMap(140);
  const move = (e: PointerEvent) => { if (e.pointerType !== 'mouse' && !map.contains(e.target as Node)) holdMap(140); };
  document.addEventListener('scroll', scroll, { capture: true, passive: true });
  document.addEventListener('pointermove', move, { capture: true, passive: true });
  return () => { document.removeEventListener('scroll', scroll, true); document.removeEventListener('pointermove', move, true); };
}

/** Should a frame at `now` be skipped, the last one having been drawn at `drawn`? */
export function skipFrame(now: number, drawn: number, lively: boolean) {
  if (!onTouch()) return false;
  return now < until || now - drawn < (lively ? 10 : 30);
}
