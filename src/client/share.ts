// Structural sharing for states arriving from the server. Every update is a freshly parsed object tree, so
// anything keyed on object identity (React memos and effects, globe rebuild checks) would redo its work even
// where nothing changed. Keeping the previous object wherever the new one is equal makes those checks cheap.

/** `next`, with every part that equals the same part of `prev` replaced by the `prev` object itself. */
export function share<T>(prev: T, next: T): T {
  if (prev === next) return prev;
  if (typeof prev !== 'object' || typeof next !== 'object' || prev === null || next === null) return next;
  if (Array.isArray(prev) !== Array.isArray(next)) return next;
  if (Array.isArray(prev)) {
    const a = prev as unknown[], b = next as unknown as unknown[];
    let same = a.length === b.length;
    const out = b.map((v, i) => { const s = i < a.length ? share(a[i], v) : v; if (s !== a[i]) same = false; return s; });
    return (same ? prev : out) as T;
  }
  const a = prev as Record<string, unknown>, b = next as Record<string, unknown>;
  const kb = Object.keys(b);
  let same = kb.length === Object.keys(a).length;
  const out: Record<string, unknown> = {};
  for (const k of kb) {
    const s = k in a ? share(a[k], b[k]) : b[k];
    if (s !== a[k]) same = false;
    out[k] = s;
  }
  return (same ? prev : out) as T;
}
