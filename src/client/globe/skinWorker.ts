import { bakeSkins, SKINS } from './skinBake';
/** Draws the surfaces from `from` on, every `of`-th: several workers share the stack between them. */
self.onmessage = (e: MessageEvent<{ size: number; from: number; of: number }>) => {
  const { size, from, of } = e.data, mine = SKINS.map((_, i) => i).filter((i) => i % of === from);
  for (const i of mine) { const d = bakeSkins(size, [i]); (self as unknown as Worker).postMessage({ i, d }, [d.buffer]); }
  (self as unknown as Worker).postMessage(null);
};
