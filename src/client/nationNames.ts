/** A nation's name is written in that nation's colour wherever no swatch beside it shows the colour already.
 *  The text stays plain text: the browser paints the names (CSS custom highlights), so it works the same in chat, news,
 *  the log, cards and buttons, in every language. Browsers without the feature show the names as before. */
import type { Player } from '../shared/types';
import { bare } from './guide/say';

type Hue = 'light' | 'dark';                      // light letters on a dark panel, dark letters on paper
interface Nation { name: string; marks: Record<Hue, Highlight> }
const supported = typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined';
/** Names that carry their colour another way: beside a swatch, on a flag-coloured ground, in a field being typed in. */
const SHOWN = '.swatch, .dot, i[style*="background"]', SKIP = 'script, style, textarea, input, select, svg, .bside-card, .fp-mast, .primary, .foundername, [data-plain]';

let nations: Nation[] = [], find: RegExp | null = null, sheet: HTMLStyleElement | null = null;
let ranges = new WeakMap<Text, [Highlight, Range][]>();

/** The strongest channel: a deep red on a dark panel is not dark ink. */
const lift = (rgb: string) => Math.max(...(rgb.match(/[\d.]+/g) ?? ['255']).slice(0, 3).map(Number)) * (rgb.startsWith('color(') ? 255 : 1);
const clear = (t: Text) => { for (const [h, r] of ranges.get(t) ?? []) h.delete(r); ranges.delete(t); };

function paint(t: Text) {
  clear(t);
  const text = t.data, el = t.parentElement;
  if (!find || !el || text.length < 2 || !el.isConnected) return;
  find.lastIndex = 0;
  let m = find.exec(text);
  if (!m || el.closest(SKIP)) return;
  // a swatch in the same little row already says whose name this is
  for (let up: Element | null = el, k = 0; up && k < 2; up = up.parentElement, k++) if ([...up.children].some((c) => c.matches(SHOWN))) return;
  const hue: Hue = lift(getComputedStyle(el).color) > 110 ? 'light' : 'dark', mine: [Highlight, Range][] = [];
  for (; m; m = find.exec(text)) {
    const n = nations.find((x) => x.name === bare(m![0])); if (!n) continue;
    const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length);
    n.marks[hue].add(r); mine.push([n.marks[hue], r]);
  }
  if (mine.length) ranges.set(t, mine);
}
function walk(root: Node, f: (t: Text) => void) {
  if (root.nodeType === Node.TEXT_NODE) return f(root as Text);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) f(w.currentNode as Text);
}

let queue = new Set<Node>(), due = 0;
const watch = typeof MutationObserver === 'undefined' ? null : new MutationObserver((list) => {
  for (const m of list) { if (m.type === 'characterData') queue.add(m.target); else { m.addedNodes.forEach((n) => queue.add(n)); m.removedNodes.forEach((n) => walk(n, clear)); } }
  // after React and the translation are done with this frame
  if (queue.size && !due) due = requestAnimationFrame(() => { due = 0; const q = queue; queue = new Set(); q.forEach((n) => walk(n, paint)); });
});

/** Tell it who plays; returns the way to stop. */
export function colourNames(players: Pick<Player, 'name' | 'color' | 'isIndependent'>[]) {
  if (!supported || !watch) return () => {};
  const list = players.filter((p) => !p.isIndependent && bare(p.name).length > 1);
  nations = list.map((p) => ({ name: bare(p.name), marks: { light: new Highlight(), dark: new Highlight() } }));
  if (!nations.length) return () => {};
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), names = nations.map((n) => n.name).sort((a, b) => b.length - a.length);
  // not inside another word; a Korean particle may follow a name directly
  find = new RegExp(`(?<![\\p{L}\\p{N}])(?:AI\\s+)?(?:${names.map((n) => esc(n) + (/[a-z\d]$/i.test(n) ? '(?![A-Za-z0-9])' : '')).join('|')})`, 'gu');
  sheet ??= document.head.appendChild(document.createElement('style'));
  sheet.textContent = list.map((p, i) => `::highlight(nation-${i}-light) { color: color-mix(in srgb, ${p.color} 62%, #fff); } ::highlight(nation-${i}-dark) { color: color-mix(in srgb, ${p.color} 72%, #000); }`).join('\n');
  nations.forEach((n, i) => (['light', 'dark'] as Hue[]).forEach((h) => CSS.highlights.set(`nation-${i}-${h}`, n.marks[h])));
  const count = nations.length;
  walk(document.body, paint);
  watch.observe(document.body, { subtree: true, childList: true, characterData: true });
  return () => {
    watch.disconnect(); queue.clear(); find = null; ranges = new WeakMap(); nations = [];
    for (let i = 0; i < count; i++) for (const h of ['light', 'dark']) CSS.highlights.delete(`nation-${i}-${h}`);
  };
}
