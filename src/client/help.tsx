// Player guidance: explanations for every number and choice, and alerts when a resource runs short.
import { useEffect, useState } from 'react';
import { Icon } from './ui-icons';
import { onToasts, pushToast } from './motion';
import { markSeen, readTime, wasSeen } from './seen';
import { t } from './i18n';

export type ResKey = 'dev' | 'grain' | 'iron' | 'oil' | 'uranium';

export const RES_HELP: Record<ResKey, string> = {
  dev: 'Money: what the treasury holds. Your cities bring it in every turn; it pays for almost everything, upkeep too. What you do not spend stays, but inflation eats it.',
  grain: 'Grain: food. Every territory rich in grain gives it each turn (1-3 by ★) to a nation with a city there; grain sources add more. Needed for infantry, artillery, generals and some ships.',
  iron: 'Iron: steel for armour and guns. Iron-rich territories where you have a city give 1-3 per turn (★); iron sources add more. Needed for tanks, artillery, warships and buildings.',
  oil: 'Oil: fuel. Oil-rich territories where you have a city give 1-3 per turn (★); oil sources add more. Needed for tanks, aircraft and submarines; during movement 1 oil buys an extra destination or +2 movement.',
  uranium: 'Uranium: produced by enrichment centers (needs Enrichment Technology). Used for nuclear tests, weapons and power plants.',
};
const RES_ICON = new Set<string>(['dev', 'grain', 'iron', 'oil', 'uranium']);
const RES_NAME: Record<string, string> = { dev: 'money', grain: 'grain', iron: 'iron', oil: 'oil', uranium: 'uranium' };
export const RES_SHORT: Record<ResKey, string> = { dev: 'D', grain: 'G', iron: 'I', oil: 'O', uranium: 'U' };

export const HELP = {
  cities: 'Cities you own in total. Each city produces money every turn and lets its territory place one purchase per turn.',
  upkeep: 'Money you pay at the start of every turn to keep your units. Heavier units cost more: infantry 0.5, tanks 1.5, fighters 2.5, battleships 4.5, carriers 5. Engines also burn fuel from your oil every turn (tanks 0.3, fighters 0.4, battleships and carriers 0.8; infantry none); oil you lack is imported at the world price and added to the money bill. If you cannot pay, you must disband units. Fighting costs extra: units that fought use up grain, iron or oil at the end of the turn.',
  ready: 'Press when you are done with this step. The game moves on once every player is ready.',
  readyNow: 'Everyone else is ready: the game is waiting for you.',
  doneMoving: 'You will not move again this turn: when the move comes round it skips you. Press again to take it back.',
  endTurn: 'Lets the next nation move. This does not end your turn: the move comes back to you, until every nation in a row has nothing more to move.',
  placed: 'Purchases placed in this territory this turn / the most it may place (one per city you own here).',
  sources: 'How many sources of each resource (grain, iron, oil) are spread over the map.',
  independents: 'Neutral AI nations on the map. They defend themselves and can be won over with gifts.',
  negotiationSec: 'Length of each negotiation pause, in seconds.',
  tier: 'City stacks every player starts with: tier 3 = territories holding 3 cities, tier 2 = 2 cities, tier 1 = 1 city.',
  startRes: 'Resources every player starts the game with.',
  startUnits: 'Units every player places during setup.',
  // battle
  round: 'Both sides have 30 seconds to give orders, then the round plays out at the same time. At most 8 rounds.',
  clock: 'Planning time left for this round: 30 seconds, or a minute for a commander with several battles at once. Orders not sent by then stand as they are; units keep doing what they were told last.',
  sight: 'How far units can see compared with a clear day. Lower at dusk, night, fog and in rain or snow. Within 350 m nobody stays hidden.',
  strength: 'Total strength of the units still fighting (each unit has up to 3 points).',
  strengthSeen: 'Strength of the enemy units your troops can see right now. There may be more out of sight.',
  move: 'Move at normal speed along the best path (M).',
  fast: 'Move as fast as possible. Units cannot fire while moving fast and are easy to spot (F).',
  careful: 'Move slowly, using cover. Harder to spot, sees further, can stop to fire (C).',
  assault: 'Advance on the enemy, stopping to fire. Infantry that sees an enemy within 500 m charges: 1.5× as fast and hit 40% less often, but its own fire on the run is half as accurate (A).',
  overwatch: 'Hold and watch an arc. The first enemy that enters it is fired on with an ambush bonus (O).',
  hold: 'Stay in place and fire at anything in range (H).',
  dig: 'Dig in where the unit stands. Each round of digging adds protection (up to 3 levels) (D).',
  fire: 'Artillery fire mission on a point. The shells land early next round, so aim where the enemy will be.',
  smoke: 'Artillery smoke screen on a point. Blocks line of sight for a while.',
  retreat: 'Pull back to your own map edge. If every unit retreats, your side withdraws in good order and the battle ends.',
} as const;

// ---- resource shortage alerts ----
type Short = { res: ResKey; need: number; at: number };
const listeners = new Set<(s: Short) => void>();
export function flashShort(res: ResKey, need: number) { const s = { res, need, at: Date.now() }; listeners.forEach((f) => f(s)); }

/** Recognise the engine's "not enough" errors and point at the resource that ran short. */
export function shortFromError(e: string) {
  const keys = '(dev|money|grain|iron|oil|uranium)';
  const norm = (k: string): ResKey => (k === 'money' ? 'dev' : k) as ResKey;
  let m = e.match(new RegExp(`Not enough ${keys}.*need ([\\d.]+), have ([\\d.]+)`));
  if (m) return flashShort(norm(m[1]), +m[2] - +m[3]);
  m = e.match(new RegExp(`Needs ([\\d.]+) ${keys}`));
  if (m) return flashShort(norm(m[2]), +m[1]);
  m = e.match(new RegExp(`Upkeep is ([\\d.]+) ${keys}`));
  if (m) return flashShort(norm(m[2]), +m[1]);
  m = e.match(new RegExp(`lacks ([\\d.]+) ${keys}`));
  if (m) return flashShort(norm(m[2]), +m[1]);
}

/** The latest shortage per resource, cleared a few seconds after it was raised. */
export function useShortages() {
  const [shorts, setShorts] = useState<Partial<Record<ResKey, Short>>>({});
  useEffect(() => {
    const f = (s: Short) => {
      setShorts((x) => ({ ...x, [s.res]: s }));
      setTimeout(() => setShorts((x) => (x[s.res]?.at === s.at ? { ...x, [s.res]: undefined } : x)), 3500);
    };
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  return shorts;
}

/** The viewing player's price level: money costs shown and checked here grow with it (set by Game each render). */
let PRICE = 1;
export const setPriceLevel = (x: number | undefined) => { PRICE = x ?? 1; };
const real = (c: Partial<Record<string, number>>) => (c.dev ? { ...c, dev: Math.round(c.dev * PRICE * 10) / 10 } : c);

/** A cost such as "4D 3I 1O" with the parts you cannot pay marked. Money is shown at today's prices. */
export function Cost({ c: c0, have }: { c: Partial<Record<string, number>>; have?: Partial<Record<ResKey, number>> }) {
  const c = real(c0);
  const parts = Object.entries(c).filter(([, v]) => v) as [ResKey, number][];
  return (
    <span className="cost">
      {parts.map(([k, v], i) => {
        const lack = have ? Math.round(Math.max(0, v - (have[k] ?? 0)) * 10) / 10 : 0;
        return <span key={k} className={'costpart' + (lack ? ' lack' : '')} data-tip={`${v} ${RES_NAME[k] ?? k}${lack ? ` — you are ${lack} short` : ''}`}>{RES_ICON.has(k) ? <Icon n={k} size={13} /> : (RES_SHORT[k] ?? k)}{v}</span>;
      })}
    </span>
  );
}

export const canAfford = (c: Partial<Record<string, number>>, have: Partial<Record<ResKey, number>>) =>
  Object.entries(real(c)).every(([k, v]) => (have[k as ResKey] ?? 0) + 1e-9 >= (v ?? 0));

/** The first reason whose condition holds: `data-why={why([cond, 'reason'], ...)}` on a disabled button. */
export const why = (...c: [unknown, string][]): string | undefined => c.find(([x]) => x)?.[1];

/** Tapping a disabled button says why it is disabled (its data-why, else its title, else the resources it lacks). */
export function WhyDisabled() {
  useEffect(() => {
    let down: { x: number; y: number; el: Element } | null = null, last = '';
    const reason = (b: Element) => {
      const own = b.getAttribute('data-why') || b.getAttribute('title');
      if (own) return own;
      const lack = [...(b.closest('.row, .buildgrid, li, tr, .section') ?? b).querySelectorAll('.costpart.lack')].map((x) => x.getAttribute('data-tip')).filter(Boolean);
      return lack.length ? lack.join(' · ') : t('Not available right now');
    };
    const pd = (e: PointerEvent) => { const b = (e.target as Element)?.closest?.('button:disabled, input:disabled'); down = b ? { x: e.clientX, y: e.clientY, el: b } : null; };
    const pu = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) return;
      const text = reason(down.el); down = null;
      if (text === last) return;
      last = text; setTimeout(() => { if (last === text) last = ''; }, 2500);
      pushToast('🔒 ' + text, 'info', 3000);
    };
    document.addEventListener('pointerdown', pd, true); document.addEventListener('pointerup', pu, true);
    return () => { document.removeEventListener('pointerdown', pd, true); document.removeEventListener('pointerup', pu, true); };
  }, []);
  return null;
}

/** One floating explanation for whatever element with `data-tip` is under the pointer (or reached by keyboard); kept
 * inside the window. A mouse gets it for as long as it points. A finger gets it by tapping, for as long as it takes to
 * read; a button, which is tapped to do something, explains itself the first time only and never over a notice. */
export function TipLayer() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; above: boolean } | null>(null);
  useEffect(() => {
    let cur: Element | null = null, timer = 0, touch = false, down: { x: number; y: number; el: Element | null } | null = null;
    const hide = () => { clearTimeout(timer); cur = null; setTip(null); };
    const place = (t: Element, text: string) => {
      const r = t.getBoundingClientRect(), above = r.bottom + 120 > window.innerHeight;
      let y = above ? r.top - 8 : r.bottom + 8;
      // below the notices, not on top of them
      if (!above) for (const c of document.querySelectorAll('.toastcard:not(.leaving):not(.hidden)')) { const q = c.getBoundingClientRect(); if (q.bottom > y && q.top < y + 60) y = q.bottom + 8; }
      setTip({ text, x: r.left + r.width / 2, y, above });
    };
    const show = (el: Element | null) => {
      const t = el?.closest('[data-tip]') ?? null;
      if (t === cur) return;
      const text = t?.getAttribute('data-tip');
      if (!t || !text) return hide();
      cur = t; place(t, text);
    };
    const over = (e: PointerEvent) => { if (e.pointerType === 'mouse') show(e.target as Element); };
    const focus = (e: Event) => { if (!touch && (e.target as Element).matches(':focus-visible')) show(e.target as Element); };
    const press = (e: PointerEvent) => {
      touch = e.pointerType !== 'mouse';
      const was = cur, el = e.target as Element;
      hide();
      if (!touch) cur = el.closest('[data-tip]');   // clicked: quiet until the mouse comes back to it
      // tapping what is being explained closes the explanation
      else down = { x: e.clientX, y: e.clientY, el: was && was.contains(el) ? null : el };
    };
    const lift = (e: PointerEvent) => {
      const d = down; down = null;
      if (!touch || !d?.el || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
      const t = d.el.closest('[data-tip]'), text = t?.getAttribute('data-tip');
      if (!t || !text) return;
      const button = t.closest('button');
      if (button?.disabled) return;   // WhyDisabled answers
      const once = !!button && !button.classList.contains('holdbtn');
      if (once && (wasSeen(text) || document.querySelector('.toastcard:not(.leaving)'))) return;
      if (once) markSeen(text);
      cur = t; place(t, text);
      timer = window.setTimeout(hide, readTime(text, once ? 3500 : 9000));
    };
    // a notice arrived: a button's bubble makes way, any other moves below it
    const notice = () => requestAnimationFrame(() => {
      if (!touch || !cur) return;
      if (cur.closest('button')) return hide();
      const text = cur.getAttribute('data-tip');
      if (text && cur.isConnected) place(cur, text); else hide();
    });
    const quiet = onToasts(notice);
    document.addEventListener('pointerover', over);
    document.addEventListener('focusin', focus);
    document.addEventListener('scroll', hide, true);
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('pointerup', lift, true);
    return () => {
      quiet(); clearTimeout(timer);
      document.removeEventListener('pointerover', over); document.removeEventListener('focusin', focus); document.removeEventListener('scroll', hide, true);
      document.removeEventListener('pointerdown', press, true); document.removeEventListener('pointerup', lift, true);
    };
  }, []);
  if (!tip) return null;
  const W = 280, x = Math.max(8 + W / 2, Math.min(window.innerWidth - 8 - W / 2, tip.x));
  return <div className={'tipbubble' + (tip.above ? ' above' : '')} style={{ left: x - W / 2, top: tip.y, width: W }}><span>{tip.text}</span></div>;
}

/** A stock in as few characters as it needs. */
export const compact = (v: number) => (Math.abs(v) >= 9999 ? Math.round(v / 1000) + 'k' : Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + 'k' : Math.abs(v) >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10));
