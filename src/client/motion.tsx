// Motion: the small transitions that make the interface feel made by hand.
// Odometer numbers, decoding text, a toast stack, hold-to-confirm, a gliding tab pill, buttons that fill
// with progress, menus that grow from where you clicked, skeleton → content, drawn checkmarks, rows that
// collapse when removed, avatars that fan out, magnetic buttons and a circular wipe between map views.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { t, useLang } from './i18n';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- 1. number odometer ----------
/** A number whose digits roll to their new value; briefly tinted green going up, red going down. */
export function Odo({ value, format = String }: { value: number; format?: (n: number) => string }) {
  const text = format(value);
  const prev = useRef(value);
  const [dir, setDir] = useState<'' | 'up' | 'down'>('');
  useEffect(() => {
    if (value === prev.current) return;
    setDir(value > prev.current ? 'up' : 'down');
    prev.current = value;
    const id = setTimeout(() => setDir(''), 900);
    return () => clearTimeout(id);
  }, [value]);
  const chars = [...text];
  return (
    <span className={'odo ' + dir} aria-label={text} data-notr="">
      {chars.map((c, i) => {
        const key = chars.length - i;   // columns keep their place counted from the right
        return /\d/.test(c)
          ? <span key={key} className="odo-d" aria-hidden><span className="odo-s" style={{ transform: `translateY(${-Number(c)}em)` }}>{'0123456789'.split('').map((d) => <span key={d}>{d}</span>)}</span></span>
          : <span key={key + c} className="odo-c" aria-hidden>{c}</span>;
      })}
    </span>
  );
}

// ---------- 2. text decode ----------
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*@$?!/<>=+';
/** Text that resolves from scrambled glyphs, left to right, whenever it changes (translated first). */
export function Decode({ text, className, ms = 650 }: { text: string; className?: string; ms?: number }) {
  useLang();
  const target = t(text);
  const [shown, setShown] = useState(target);
  useEffect(() => {
    if (reduced()) { setShown(target); return; }
    const chars = [...target];
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      const done = Math.floor(k * chars.length);
      setShown(chars.map((c, i) => (i < done || c === ' ' ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join(''));
      if (k < 1) raf = requestAnimationFrame(step); else setShown(target);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return <span className={'decode' + (className ? ' ' + className : '')} aria-label={target} data-notr="">{shown}</span>;
}

// ---------- 3. toast stack ----------
export interface ToastItem { id: number; text: string; kind: 'info' | 'error' | 'event'; at: number }
let toasts: ToastItem[] = [];
let toastSeq = 0;
const toastSubs = new Set<() => void>();
const emit = () => toastSubs.forEach((f) => f());
export function pushToast(text: string, kind: ToastItem['kind'] = 'event', ms = kind === 'error' ? 4500 : 6500) {
  const item = { id: ++toastSeq, text, kind, at: Date.now() };
  toasts = [item, ...toasts].slice(0, 8);
  emit();
  setTimeout(() => dismissToast(item.id), ms);
}
export function dismissToast(id: number) { toasts = toasts.filter((x) => x.id !== id); emit(); }

/** Notifications pile up as a deck of cards; hover (or tap) fans the deck out into a list. */
export function ToastStack() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((x) => x + 1); toastSubs.add(f); return () => { toastSubs.delete(f); }; }, []);
  const [open, setOpen] = useState(false);
  const list = useExit(toasts, (x) => x.id, 320);
  if (!list.length) return null;
  let live = 0;
  return (
    <div className={'toasts' + (open ? ' open' : '')} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onClick={() => setOpen((o) => !o)} aria-live="polite">
      {list.map(({ item, leaving }) => {
        const i = leaving ? live : live++;
        return (
          <div key={item.id} className={'toastcard ' + item.kind + (i > 0 ? ' back' : '') + (leaving ? ' leaving' : '') + (i >= 4 ? ' hidden' : '')} style={{ ['--i' as string]: i }}>
            <span className="grow">{item.text}</span>
            <button className="small toastx" aria-label="Dismiss" onClick={(e) => { e.stopPropagation(); dismissToast(item.id); }}>✕</button>
          </div>
        );
      })}
    </div>
  );
}

// ---------- 4. hold to confirm ----------
/** A button that only fires after being held: the fill sweeps across, letting go early cancels. */
export function HoldButton({ onConfirm, children, className = 'small danger', ms = 900, tip, disabled }: {
  onConfirm: () => void; children: ReactNode; className?: string; ms?: number; tip?: string; disabled?: boolean;
}) {
  useLang();
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const start = () => {
    if (disabled || timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => { timer.current = undefined; setHolding(false); onConfirm(); }, ms);
  };
  const stop = () => { if (timer.current) { clearTimeout(timer.current); timer.current = undefined; } setHolding(false); };
  useEffect(() => stop, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button className={className + ' holdbtn' + (holding ? ' holding' : '')} style={{ ['--hold' as string]: `${ms}ms` }} disabled={disabled}
      data-tip={(tip ? t(tip) + ' ' : '') + t('Hold to confirm.')}
      onPointerDown={(e) => { if (e.button === 0) start(); }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); start(); } }}
      onKeyUp={(e) => { if (e.key === 'Enter' || e.key === ' ') stop(); }}
      onContextMenu={(e) => e.preventDefault()}>
      <span className="holdfill" aria-hidden /><span className="holdlbl">{children}</span>
    </button>
  );
}

// ---------- 5. tab pill glide ----------
/** Put on a row of buttons: a highlight glides to whichever child has the class "on". */
export function useGlide<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    placeGlide(el);
    if (!glideObs.has(el)) {
      const ro = new ResizeObserver(() => placeGlide(el));
      ro.observe(el);
      glideObs.set(el, ro);
      el.classList.add('glide');
      requestAnimationFrame(() => el.classList.add('glide-ready'));   // no slide on first paint
    }
  });
  return ref;
}
const glideObs = new WeakMap<HTMLElement, ResizeObserver>();
function placeGlide(el: HTMLElement) {
  const on = el.querySelector<HTMLElement>(':scope > .on');
  if (!on) { el.style.setProperty('--gw', '0px'); return; }
  el.style.setProperty('--gx', `${on.offsetLeft}px`);
  el.style.setProperty('--gy', `${on.offsetTop}px`);
  el.style.setProperty('--gw', `${on.offsetWidth}px`);
  el.style.setProperty('--gh', `${on.offsetHeight}px`);
}

// ---------- 6. button to progress ----------
/** A button that turns into a progress bar while it waits (e.g. "Ready" → 3 of 5 nations ready). */
export function ProgressButton({ active, progress, label, activeLabel, onClick, className = '', tip }: {
  active: boolean; progress: number; label: ReactNode; activeLabel: ReactNode; onClick: () => void; className?: string; tip?: string;
}) {
  return (
    <button className={'progbtn ' + (active ? 'active ' : '') + className} data-tip={tip} onClick={onClick} style={{ ['--p' as string]: Math.max(0, Math.min(1, progress)) }}>
      <span className="progfill" aria-hidden />
      <span className="proglbl">{active ? activeLabel : label}</span>
    </button>
  );
}

// ---------- 7. origin-aware menus ----------
/** Modals and menus grow out of the point that was last clicked (set as CSS variables on the page). */
export function trackOrigin() {
  const set = (e: PointerEvent) => {
    const r = document.documentElement.style;
    r.setProperty('--ox', `${e.clientX - innerWidth / 2}px`);
    r.setProperty('--oy', `${e.clientY - innerHeight / 2}px`);
    r.setProperty('--cx', `${e.clientX}px`);
    r.setProperty('--cy', `${e.clientY}px`);
  };
  addEventListener('pointerdown', set, true);
  return () => removeEventListener('pointerdown', set, true);
}

// ---------- 8. skeleton handoff ----------
/** A shimmering placeholder until the content arrives, which then fades in in its place. */
export function Skeleton({ ready, children, width = '70%', lines = 1 }: { ready: boolean; children: ReactNode; width?: string; lines?: number }) {
  if (!ready) return <span className="skel-wrap" aria-busy="true">{Array.from({ length: lines }, (_, i) => <span key={i} className="skel" style={{ width: i === lines - 1 ? width : '100%' }} />)}</span>;
  return <span className="skel-in">{children}</span>;
}

// ---------- 9. checkmark draw ----------
/** A tick that draws itself in when the condition becomes true; a quiet cross otherwise. */
export function Check({ ok, size = 13 }: { ok: boolean; size?: number }) {
  return ok
    ? <svg className="chk" viewBox="0 0 16 16" width={size} height={size} aria-label="✓" role="img"><path d="M3 8.5l3.2 3.2L13 4.8" /></svg>
    : <svg className="chk no" viewBox="0 0 16 16" width={size} height={size} aria-label="✗" role="img"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" /></svg>;
}

// ---------- 10. delete collapse ----------
/** Keep removed items around briefly, flagged as leaving, so their rows can fold shut. */
export function useExit<T>(items: T[], key: (x: T) => string | number, ms = 280, scope?: unknown) {
  const [gone, setGone] = useState<Map<string | number, { item: T; index: number }>>(new Map());
  const last = useRef<T[]>(items);
  const lastScope = useRef(scope);
  if (lastScope.current !== scope) { lastScope.current = scope; last.current = items; if (gone.size) setGone(new Map()); }
  const now = new Set(items.map(key));
  const removed = last.current.filter((x) => !now.has(key(x)));
  if (removed.length) {
    const next = new Map(gone);
    removed.forEach((x) => next.set(key(x), { item: x, index: last.current.indexOf(x) }));
    last.current = items;
    setGone(next);
  } else if (last.current !== items) last.current = items;
  useEffect(() => {
    if (!gone.size) return;
    const id = setTimeout(() => setGone(new Map()), ms);
    return () => clearTimeout(id);
  }, [gone, ms]);
  const out: { item: T; leaving: boolean }[] = items.map((item) => ({ item, leaving: false }));
  [...gone.entries()].filter(([k]) => !now.has(k)).sort((a, b) => a[1].index - b[1].index)
    .forEach(([, g]) => out.splice(Math.min(g.index, out.length), 0, { item: g.item, leaving: true }));
  return out;
}
/** Wrapper whose height folds to nothing when leaving. */
export function Fold({ leaving, children, className }: { leaving: boolean; children: ReactNode; className?: string }) {
  return <div className={'fold' + (leaving ? ' leaving' : '') + (className ? ' ' + className : '')}><div>{children}</div></div>;
}

// ---------- 11. avatar fan-out ----------
/** Overlapping nation badges that spread apart (with names) on hover or focus. */
export function AvatarStack({ people, label }: { people: { id: string; name: string; color: string }[]; label?: string }) {
  if (!people.length) return null;
  return (
    <span className="avstack" tabIndex={0} aria-label={(label ? label + ' ' : '') + people.map((x) => x.name).join(', ')}>
      {label && <span className="avlabel">{label}</span>}
      {people.map((x, i) => (
        <span key={x.id} className="av" style={{ background: x.color, ['--i' as string]: i, zIndex: people.length - i }} data-tip={x.name}>
          {x.name.replace(/^AI\s+/, '').slice(0, 1).toUpperCase()}<i className="avname">{x.name}</i>
        </span>))}
    </span>
  );
}

// ---------- 12. toggle squash ---------- (pure CSS on input.switch)

// ---------- 13. magnetic buttons ----------
/** Buttons with the class "magnet" lean toward a nearby cursor (fine pointers only). */
export function trackMagnets() {
  if (!matchMedia('(pointer: fine)').matches) return () => {};
  let raf = 0, x = 0, y = 0;
  const run = () => {
    raf = 0;
    document.querySelectorAll<HTMLElement>('.magnet').forEach((el) => {
      const r = el.getBoundingClientRect();
      const dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
      const reach = Math.max(r.width, r.height) / 2 + 40;
      const d = Math.hypot(dx, dy);
      if (d < reach && !reduced()) { el.style.setProperty('--mx', `${dx * 0.22}px`); el.style.setProperty('--my', `${dy * 0.3}px`); el.classList.add('pulled'); }
      else if (el.classList.contains('pulled')) { el.style.setProperty('--mx', '0px'); el.style.setProperty('--my', '0px'); el.classList.remove('pulled'); }
    });
  };
  const move = (e: PointerEvent) => { x = e.clientX; y = e.clientY; if (!raf) raf = requestAnimationFrame(run); };
  addEventListener('pointermove', move, { passive: true });
  return () => { removeEventListener('pointermove', move); cancelAnimationFrame(raf); };
}

// ---------- 14. circular wipe ----------
/** Switch the view with a circle that opens from the clicked control (View Transitions where supported). */
export function wipe(e: { clientX: number; clientY: number } | null, change: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => Promise<void> | void) => unknown };
  if (!doc.startViewTransition || reduced()) { change(); return; }
  const r = document.documentElement.style;
  const x = e?.clientX ?? innerWidth / 2, y = e?.clientY ?? innerHeight / 2;
  r.setProperty('--wx', `${x}px`);
  r.setProperty('--wy', `${y}px`);
  r.setProperty('--wr', `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
  // rendering is paused inside the callback (no animation frames): change synchronously and let the snapshot follow
  doc.startViewTransition(() => { flushSync(change); });
}

/** A row of buttons (tabs, segmented control) with the gliding highlight. */
export function Glide({ className, children }: { className: string; children: ReactNode }) {
  const ref = useGlide<HTMLDivElement>();
  return <div ref={ref} className={className}>{children}</div>;
}
