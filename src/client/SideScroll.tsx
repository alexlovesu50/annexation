// Scrolling in the side panel: every tab (and every territory in Command) keeps its own place, and a long tab gets a
// row of section names on top to jump by.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { waitsUnder } from './Waiting';

/** Remembers how far the panel was scrolled for each `view`; a view seen for the first time starts at the top. */
export function useScrollMemory(box: RefObject<HTMLDivElement>, view: string, reset: string) {
  const seen = useRef(new Map<string, number>()), now = useRef(view), era = useRef(reset);
  if (era.current !== reset) { era.current = reset; for (const k of [...seen.current.keys()]) if (k.startsWith('command')) seen.current.delete(k); }
  useLayoutEffect(() => {
    now.current = view;
    if (box.current) box.current.scrollTop = seen.current.get(view) ?? 0;
  }, [view, reset, box]);
  return () => { if (box.current) seen.current.set(now.current, box.current.scrollTop); };
}

const known = new Map<string, string[]>();   // so a tab seen before opens with its row in place and nothing shifts
export function SectionNav({ box, id }: { box: RefObject<HTMLDivElement>; id: string }) {
  const [names, setNames] = useState<string[]>(() => known.get(id) ?? []);   // "name|icon": the heading's own sign goes with its name
  const [at, setAt] = useState(0);
  const row = useRef<HTMLDivElement>(null), [, dots] = useState(0);
  useEffect(() => { const h = () => dots((n) => n + 1); window.addEventListener('annex:dots', h); return () => window.removeEventListener('annex:dots', h); }, []);
  const heads = () => [...(box.current?.querySelectorAll<HTMLElement>('.section h3') ?? [])].filter((h) => h.offsetParent !== null && !h.closest('details:not([open])'));
  const label = (h: HTMLElement) => [...h.childNodes].map((n) => (n.nodeType === Node.TEXT_NODE ? n.nodeValue : (n as HTMLElement).matches?.('.swatch, .honortag, .medal, .muted, .newsat, small, button, svg, [class*="info"]') ? '' : n.textContent)).join('').replace(/^[^\p{L}\d]+/u, '').trim();
  // read the headings after every change, once the translator has been over them
  useEffect(() => {
    const timer = setTimeout(() => {
      const el = box.current;
      if (!el) return;
      const list = el.scrollHeight > el.clientHeight * 1.9 ? heads().map((h) => label(h) + (waitsUnder(h) ? '\u0001' : '') + '|' + (h.querySelector('svg.ico')?.outerHTML ?? '')) : [];
      known.set(id, list);
      setNames((cur) => (cur.join() === list.join() ? cur : list));
    }, 90);
    return () => clearTimeout(timer);
  });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const on = () => {
      const top = el.getBoundingClientRect().top + (row.current?.offsetHeight ?? 44) + 30;   // a heading sits a little under the bar once it is tapped
      let k = 0;
      heads().forEach((h, i) => { if (h.getBoundingClientRect().top <= top) k = i; });
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2 && el.scrollTop > 0) k = heads().length - 1;
      setAt(k);
    };
    on();
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, [names]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const r = row.current, b = r?.children[at] as HTMLElement | undefined; if (r && b) r.scrollTo({ left: b.offsetLeft - r.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' }); }, [at, names]);
  // a dot on a name that the row has no room for gets a way to it at the end of the row
  const [away, setAway] = useState(-1);
  useEffect(() => {
    const r = row.current; if (!r) return;
    const on = () => setAway(names.findIndex((x, k) => { const b = r.children[k] as HTMLElement; return x.includes('\u0001') && !!b && (b.offsetLeft - r.offsetLeft + b.offsetWidth > r.scrollLeft + r.clientWidth + 4 || b.offsetLeft - r.offsetLeft + b.offsetWidth < r.scrollLeft + 12); }));
    on(); r.addEventListener('scroll', on, { passive: true });
    return () => r.removeEventListener('scroll', on);
  }, [names]);
  if (names.length < 3) return null;
  const go = (k: number) => {
    const el = box.current, h = heads()[k]?.closest<HTMLElement>('.section');
    if (!el || !h) return;
    el.scrollTo({ top: el.scrollTop + h.getBoundingClientRect().top - el.getBoundingClientRect().top - (row.current?.offsetHeight ?? 40) - 6, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  return <div className="secnav" ref={row} data-notr>{names.map((x, k) => { const cut = x.indexOf('|'), n = x.slice(0, cut).replace('\u0001', ''), ico = x.slice(cut + 1); return (
    <button key={k + n} className={k === at ? 'on' : ''} onClick={() => go(k)}>{ico && <i aria-hidden dangerouslySetInnerHTML={{ __html: ico }} />}{n}{x[cut - 1] === '\u0001' && <i className="blink" />}</button>); })}
    {away >= 0 && <button className="sn-away" aria-label={names[away].split('\u0001')[0]} onClick={() => go(away)}><i className="blink" />›</button>}</div>;
}
