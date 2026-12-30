/** What a tab's red number stands for: a red dot blinks beside the thing to do. A question keeps its dot until it is
 *  answered; news has one beside the heading it belongs to, with its first words, until it is tapped. */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { sessionOpen } from '../shared/engine/assembly';
import type { GameState } from '../shared/types';
import { t as tr } from './i18n';
import type { Notice, Place } from './notices';

export const Blink = () => <i className="blink" aria-hidden />;

/** Questions put to this nation, by the tab on which they are answered. The panels show the dot at the same ones. */
export const toVote = (s: GameState, me: string) => (sessionOpen(s) ? (s.assembly?.proposals ?? []).filter((x) => x.by !== me && !x.votes[me]) : []);
export function asksOn(s: GameState, me: string): Partial<Record<Place, number>> {
  return {
    assembly: toVote(s, me).length + (s.treaties ?? []).filter((t) => t.status === 'draft' && t.parties.includes(me) && !t.signatures.some((x) => x.by === me)).length
      + (s.referendums ?? []).filter((r) => r.owner === me && r.status === 'asked').length,
    trade: s.trades.filter((t) => t.to === me).length,
  };
}

interface Spot { h: HTMLElement; host: HTMLElement; items: Notice[] }
/** Hangs the dots of the news on the headings of the tab that is open, wherever its panels have drawn them. */
export function NewsDots({ box, news, open }: { box: RefObject<HTMLDivElement>; news: Notice[]; open: (list: Notice[]) => void }) {
  const [spots, setSpots] = useState<Spot[]>([]), now = useRef<Spot[]>([]);
  const hang = useRef(() => {});
  hang.current = () => {
    const el = box.current; if (!el) return;
    const at = new Map<HTMLElement, Notice[]>(), first = [...el.querySelectorAll<HTMLElement>('.section h3')].find((h) => h.offsetParent !== null);
    for (const x of news) { const h = (x.el && el.querySelector<HTMLElement>(x.el + ' h3')) || first; if (h) { const l = at.get(h); if (l) l.unshift(x); else at.set(h, [x]); } }
    const key = (h: HTMLElement, l: Notice[]) => l.map((x) => x.id).join();
    if (now.current.length === at.size && now.current.every((o) => o.h.contains(o.host) && at.has(o.h) && key(o.h, at.get(o.h)!) === key(o.h, o.items))) return;
    const next = [...at].map(([h, items]) => { const host = now.current.find((o) => o.h === h)?.host ?? document.createElement('span'); host.className = 'newsat'; if (!h.contains(host)) h.append(host); return { h, host, items }; });
    for (const o of now.current) if (!next.some((n) => n.host === o.host)) o.host.remove();
    now.current = next; setSpots(next);
  };
  useLayoutEffect(() => hang.current());
  useEffect(() => {   // a panel may change what it shows on its own
    const el = box.current; if (!el) return;
    let timer = 0;
    const mo = new MutationObserver(() => { clearTimeout(timer); timer = window.setTimeout(() => hang.current(), 60); });
    mo.observe(el, { childList: true, subtree: true });
    return () => { mo.disconnect(); clearTimeout(timer); for (const o of now.current) o.host.remove(); now.current = []; };
  }, [box]);
  useEffect(() => { window.dispatchEvent(new Event('annex:dots')); }, [spots]);
  return <>{spots.map((o, k) => createPortal(
    <button className="newsdot" data-notr onClick={(e) => { e.stopPropagation(); open(o.items); }}><Blink /><span>{tr(o.items[0].text).replace(/^[^\p{L}\p{N}"'«“(]+/u, '')}</span>{o.items.length > 1 && <b>+{o.items.length - 1}</b>}</button>, o.host, String(k)))}</>;
}
/** Is there something to answer or to read under this heading? */
export const waitsUnder = (h: HTMLElement) => !!h.closest('.section')?.querySelector('.blink');
