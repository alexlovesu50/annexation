// Long work in small steps: between two of them the page may draw a frame and answer a touch.
const wire = typeof MessageChannel === 'function' ? new MessageChannel() : null, waiting: (() => void)[] = [];
if (wire) wire.port1.onmessage = () => waiting.shift()?.();
/** The page's turn. (A message, as timers are held back to 4 ms and more once they follow each other.) */
export const breathe = () => new Promise<void>((r) => { if (wire) { waiting.push(r); wire.port2.postMessage(0); } else setTimeout(r); });
/** Do it all at once and hand back what it makes. */
export function atOnce<T>(work: Generator<unknown, T>): T { for (;;) { const r = work.next(); if (r.done) return r.value; } }
/** The same in small steps. */
export async function gently<T>(work: Generator<unknown, T>, ms = 8): Promise<T> {
  let t = performance.now();
  for (;;) { const r = work.next(); if (r.done) return r.value; if (performance.now() - t > ms) { await breathe(); t = performance.now(); } }
}
/** Go through `work`, giving way whenever `ms` have been used up. Stops early when `stop` says so. */
export async function steps(work: Iterable<unknown>, ms = 8, stop?: () => boolean) {
  let t = performance.now();
  for (const _ of work) if (performance.now() - t > ms) { await breathe(); if (stop?.()) return; t = performance.now(); }
}
