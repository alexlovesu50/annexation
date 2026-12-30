/** A rate (the policy rate, or a tax): drag for a rough value, − and + for the exact one. The number follows the hand at once;
 *  the server (and with it the whole screen) hears of it only when the hand rests. */
import { useEffect, useRef, useState } from 'react';
import { say, type M } from './guide/say';

const REST = 450;
const LESS: M = ['Lower by 0.25', '0.25 내리기', 'Ниже на 0,25', '降低 0.25'];
const MORE: M = ['Raise by 0.25', '0.25 올리기', 'Выше на 0,25', '提高 0.25'];

interface Spec { min: number; max: number; step: number; name: string; less: string; more: string; show: (v: number) => string; note?: (v: number) => string }
/** The colour of the track at one point: green at the low end, yellow half way, red at the top (as in styles.css). */
const tone = (at: number) => {
  const [a, b] = at < 0.5 ? [[70, 176, 120], [226, 186, 76]] : [[226, 186, 76], [220, 72, 64]], k = at < 0.5 ? at * 2 : at * 2 - 1;
  return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * k)).join(',')})`;
};

export function RateSlider({ value, disabled, tip, onSet, spec }: { value: number; disabled: boolean; tip?: string; onSet: (rate: number) => Promise<boolean>; spec?: Spec }) {
  const { min: MIN, max: MAX, step: STEP, show, less, more } = spec ?? { min: 0, max: 15, step: 0.25, show: (v: number) => `${v.toFixed(2)}%`, less: say(LESS), more: say(MORE) };
  const [draft, setDraft] = useState<number | null>(null);
  const want = useRef<number | null>(null), held = useRef(false), timer = useRef(0);
  const send = useRef(() => {});
  send.current = () => {
    clearTimeout(timer.current);
    const v = want.current;
    if (v === null) return;
    want.current = null;
    if (v === value) { setDraft(null); return; }
    // the new state arrives before the answer: from then on the real value shows (also when it was refused)
    void onSet(v).then(() => { if (want.current === null) setDraft(null); });
  };
  const move = (v: number) => {
    v = Math.min(MAX, Math.max(MIN, Math.round(v / STEP) * STEP));
    want.current = v; setDraft(v);
    clearTimeout(timer.current);
    if (!held.current) timer.current = window.setTimeout(() => send.current(), REST);
  };
  const release = () => { held.current = false; send.current(); };
  useEffect(() => () => send.current(), []);   // leaving the page keeps what was set
  const v = draft ?? value, part = (v - MIN) / (MAX - MIN);
  return (
    <div className="ratebox">
      <div className="ratehead"><span data-tip={tip}>{spec?.name ?? 'Policy rate'}</span>{spec?.note && <small className="rategain" data-notr>{spec.note(v)}</small>}<b data-notr>{show(v)}</b></div>
      <div className="rateline">
        <button className="small" disabled={disabled || v <= MIN} aria-label={less} onClick={() => move(v - STEP)} data-notr>−</button>
        <input type="range" min={MIN} max={MAX} step={STEP} value={v} disabled={disabled} aria-label={spec?.name ?? 'Policy rate'}
          style={{ '--at': `calc(14px + (100% - 28px) * ${part})`, '--tone': tone(part) } as React.CSSProperties}
          onPointerDown={() => { held.current = true; }} onPointerUp={release} onPointerCancel={release} onBlur={release}
          onChange={(e) => move(+e.target.value)} />
        <button className="small" disabled={disabled || v >= MAX} aria-label={more} onClick={() => move(v + STEP)} data-notr>+</button>
      </div>
    </div>
  );
}
