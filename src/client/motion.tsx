// Motion: the small transitions that make the interface feel made by hand.
// Odometer numbers, decoding text, a toast stack, hold-to-confirm, a gliding tab pill, buttons that fill
// with progress, menus that grow from where you clicked, skeleton → content, drawn checkmarks, rows that
// collapse when removed, avatars that fan out, magnetic buttons and a circular wipe between map views.
import { startTransition, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { easeMap } from './globe/pace';
import { flushSync } from 'react-dom';
import { t, useLang } from './i18n';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- 1. number odometer ----------
/** A number whose digits roll to their new value; briefly tinted green going up, red going down. At rest it is plain text:
 *  strips of digits left standing were drawn askew on some phones. */
export function Odo({ value, format = String }: { value: number; format?: (n: number) => string }) {
  const text = format(value);
  const prev = useRef({ value, text });
  const [roll, setRoll] = useState<{ from: string; dir: 'up' | 'down'; n: number } | null>(null);
  useLayoutEffect(() => {
    const was = prev.current; prev.current = { value, text };
    if (value === was.value) return;
    setRoll((r) => ({ from: was.text, dir: value > was.value ? 'up' : 'down', n: (r?.n ?? 0) + 1 }));
    const id = setTimeout(() => setRoll(null), 900);
    return () => { clearTimeout(id); setRoll(null); };
  }, [value, text]);
  if (!roll) return <span className="odo" data-notr="">{text}</span>;
  const chars = [...text], old = [...roll.from];
  return (
    <span className={'odo ' + roll.dir} aria-label={text} data-notr="">
      {chars.map((c, i) => {
        const key = `${roll.n}.${chars.length - i}`, from = old[old.length - chars.length + i] ?? '0';   // columns keep their place counted from the right
        return /\d/.test(c) && c !== from && /\d/.test(from)
          ? <span key={key} className="odo-d" aria-hidden><span className="odo-s" style={{ transform: `translateY(${-Number(c)}em)`, '--from': `${-Number(from)}em` } as CSSProperties}>{'0123456789'.split('').map((d) => <span key={d}>{d}</span>)}</span></span>
          : <span key={key + c} className="odo-c" aria-hidden>{c}</span>;
      })}
    </span>
  );
}

// ---------- 2. translation ----------
/** Foreign scripts a nation's documents are written in (picked per nation, never the reader's own). */
const SCRIPTS = [
  'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЫЭЮЯбвгджзклмнпрстфхцчшщыэюя',
  'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρστυφχψω',
  'ابتثجحخدذرزسشصضطظعغفقكلمنهوي',
  'अआइईउऊएऐओकखगघचछजझटठडढणतथदधनपफबभमयरलवशषसह',
  'אבגדהוזחטיכלמנסעפצקרשת',
  'აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ',
  'กขฃคฅฆงจฉชซฌญฎฏฐฑฒณดตถทธนบปผฝพฟภมยรลวศษสหฬอฮ',
  'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん',
  'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ가나다라마바사아자차카타파하고노도로모보소오조초',
];
const OWN: Record<string, number> = { ru: 0, ko: SCRIPTS.length - 1 };
/** The script a nation writes in: stable for its id, and never the reader's own language. */
export function scriptOf(id: string, lang: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const others = SCRIPTS.filter((_, i) => i !== OWN[lang]);
  return others[h % others.length];
}
const pick = (g: string) => [...g][(Math.random() * [...g].length) | 0];

/** Foreign text being translated: it starts in the source nation's script, and a flickering cursor turns it
 * into the reader's language left to right. Use only for things written abroad (foreign papers, stolen files). */
export function Translate({ text, script, className, ms = 900, delay = 0 }: { text: string; script: string; className?: string; ms?: number; delay?: number }) {
  useLang();
  const target = t(text);
  const glyphs = [...script];
  const foreign = () => [...target].map((c) => (/[\s.,:;!?()'"“”‘’%\d—–-]/.test(c) ? c : glyphs[(Math.random() * glyphs.length) | 0])).join('');
  const [shown, setShown] = useState<{ done: string; edge: string; rest: string }>(() => (reduced() ? { done: target, edge: '', rest: '' } : { done: '', edge: '', rest: foreign() }));
  useEffect(() => {
    if (reduced()) { setShown({ done: target, edge: '', rest: '' }); return; }
    const chars = [...target], src = [...foreign()];
    const start = performance.now() + delay;
    setShown({ done: '', edge: '', rest: src.join('') });
    let raf = 0, last = 0;
    const step = (now: number) => {
      const k = Math.max(0, Math.min(1, (now - start) / ms));
      const done = Math.floor(k * chars.length);
      if (now - last > 45 || k >= 1) {
        last = now;
        const edge = chars.slice(done, done + 3).map((c) => (c === ' ' ? c : pick(script))).join('');
        setShown({ done: chars.slice(0, done).join(''), edge, rest: src.slice(done + 3).join('') });
      }
      if (k < 1) raf = requestAnimationFrame(step); else setShown({ done: target, edge: '', rest: '' });
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, script, ms, delay]);
  const busy = !!(shown.edge || shown.rest);
  return (
    <span className={'xlate' + (busy ? ' busy' : '') + (className ? ' ' + className : '')} aria-label={target} data-notr="">
      {shown.done}<span className="xl-edge" aria-hidden>{shown.edge}</span><span className="xl-src" aria-hidden>{shown.rest}</span>
    </span>
  );
}

// ---------- 3. toast stack ----------
export interface ToastItem { id: number; text: string; kind: 'info' | 'error' | 'event'; at: number; go?: () => void }
let toasts: ToastItem[] = [];
let toastSeq = 0;
let toastHeld = false;
const toastSubs = new Set<() => void>();
const emit = () => toastSubs.forEach((f) => f());
export function pushToast(text: string, kind: ToastItem['kind'] = 'event', ms = kind === 'error' ? 4500 : 6500, go?: () => void) {
  const item = { id: ++toastSeq, text, kind, at: Date.now(), go };
  toasts = [item, ...toasts].slice(0, 30);
  emit();
  // while someone is reading the open list, nothing disappears under their finger
  const expire = () => { if (toastHeld) setTimeout(expire, 1500); else dismissToast(item.id); };
  setTimeout(expire, ms);
}
/** Calls `f` whenever the notices on screen change. */
export function onToasts(f: () => void) { toastSubs.add(f); return () => { toastSubs.delete(f); }; }
export function dismissToast(id: number) { toasts = toasts.filter((x) => x.id !== id); emit(); }

/** Notifications pile up as a deck of cards. Point at it, pull it down or tap it and it opens into a list that scrolls
 * when it is long; any card can be swiped away to the side. */
export function ToastStack() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((x) => x + 1); toastSubs.add(f); return () => { toastSubs.delete(f); }; }, []);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; el: HTMLElement; x: number; y: number; at: number; dir: '' | 'x' | 'y' } | null>(null);
  const tall = useRef(0);
  const moved = useRef(false);   // the click that ends a drag is not a tap
  const list = useExit(toasts, (x) => x.id, 320);

  useEffect(() => { toastHeld = open; return () => { toastHeld = false; }; }, [open]);
  useEffect(() => { if (!toasts.length) setOpen(false); }, [toasts.length]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);
  // cards differ in height, so the open list is laid out from what they really measure
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let y = 0;
    el.querySelectorAll<HTMLElement>('.toastcard:not(.leaving)').forEach((c) => { c.style.setProperty('--y', y + 'px'); y += c.offsetHeight + 6; });
    tall.current = y;
    el.style.setProperty('--list-h', y + 'px');
    if (!open) el.style.setProperty('--deck-h', (el.querySelector<HTMLElement>('.toastcard:not(.leaving)')?.offsetHeight ?? 40) + 'px');
    if (!open) el.scrollTop = 0;
    edge();
  });
  const edge = () => { const el = box.current; if (el) el.classList.toggle('more', open && el.scrollTop + el.clientHeight < tall.current - 8); };

  const down = (id: number) => (e: RPointerEvent<HTMLElement>) => {
    moved.current = false;
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    drag.current = { id, el: e.currentTarget, x: e.clientX, y: e.clientY, at: performance.now(), dir: '' };
  };
  const move = (e: RPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.dir) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      d.dir = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      moved.current = true;
      if (d.dir === 'x') { d.el.setPointerCapture(e.pointerId); d.el.classList.add('dragging'); }
    }
    if (d.dir === 'x') { d.el.style.setProperty('--dx', dx + 'px'); d.el.style.setProperty('--fade', String(Math.max(.25, 1 - Math.abs(dx) / 320))); }
    else if (!open && dy > 24) { setOpen(true); drag.current = null; }
  };
  const drop = (e: RPointerEvent<HTMLElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.dir !== 'x') return;
    const dx = e.clientX - d.x, fast = Math.abs(dx) / Math.max(1, performance.now() - d.at) > .5;
    const away = e.type === 'pointerup' && (Math.abs(dx) > 90 || (fast && Math.abs(dx) > 30));
    d.el.classList.remove('dragging');
    d.el.style.removeProperty('--fade');
    d.el.style.setProperty('--dx', away ? (dx > 0 ? '110%' : '-110%') : '0px');
    if (away) dismissToast(d.id);
  };

  if (!list.length) return null;
  let live = 0;
  return (
    <div ref={box} className={'toasts' + (open ? ' open' : '')} aria-live="polite" onScroll={edge}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(true); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse' && !drag.current) setOpen(false); }}
      onClickCapture={(e) => { if (moved.current) { moved.current = false; e.stopPropagation(); } }}
      onClick={(e) => { if ((e.nativeEvent as PointerEvent).pointerType !== 'mouse') setOpen((o) => !o); }}>
      {list.map(({ item, leaving }) => {
        const i = leaving ? live : live++;
        return (
          <div key={item.id} className={'toastcard ' + item.kind + (item.go ? ' go' : '') + (i > 0 ? ' back' : '') + (leaving ? ' leaving' : '') + (i >= 4 && !open ? ' hidden' : '')} style={{ ['--i' as string]: i }}
            onPointerDown={down(item.id)} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}
            onClick={item.go && (open || i === 0) ? (e) => { e.stopPropagation(); item.go!(); dismissToast(item.id); } : undefined}>
            <span className="grow">{item.text}</span>
            {item.go && <span className="toastgo">{'Go there'} ›</span>}
            {!open && !leaving && i === 0 && toasts.length > 1 && <button className="small toastmore" aria-label="Show all notifications" onClick={(e) => { e.stopPropagation(); setOpen(true); }} data-notr="">+{toasts.length - 1}</button>}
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
    el.classList.add('glide');   // before measuring: it makes the row the origin of its buttons' places
    placeGlide(el);
    if (!glideObs.has(el)) {
      const ro = new ResizeObserver(() => placeGlide(el));
      ro.observe(el);
      glideObs.set(el, ro);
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
      // near means near the edge, and the lean is a few pixels at most: a wide button must not slide over its neighbours
      const near = Math.abs(dx) < r.width / 2 + 30 && Math.abs(dy) < r.height / 2 + 30;
      const lean = (v: number) => `${Math.max(-4, Math.min(4, v * 0.2))}px`;
      if (near && !reduced()) { el.style.setProperty('--mx', lean(dx)); el.style.setProperty('--my', lean(dy)); el.classList.add('pulled'); }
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

/**
 * A row of tabs. The tapped one lights up at once; the page behind it is drawn as a transition, in slices, so a heavy
 * page never holds the tap back.
 */
export function TabRow({ className, on, items, onPick }: { className: string; on: string; items: { id: string; label: ReactNode }[]; onPick: (id: string) => void }) {
  const [want, setWant] = useState<string | null>(null);
  useEffect(() => setWant(null), [on]);
  const cur = want ?? on;
  return <Glide className={className}>{items.map((x) => (
    <button key={x.id} className={x.id === cur ? 'on' : ''} onClick={() => { setWant(x.id); easeMap(400); startTransition(() => onPick(x.id)); }}>{x.label}</button>))}</Glide>;
}

/** A row of buttons (tabs, segmented control) with the gliding highlight. */
export function Glide({ className, children }: { className: string; children: ReactNode }) {
  const ref = useGlide<HTMLDivElement>();
  return <div ref={ref} className={className}>{children}</div>;
}
