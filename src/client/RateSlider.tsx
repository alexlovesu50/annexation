/** The policy rate: drag for a rough value, − and + for the exact one. The number follows the hand at once;
 *  the server (and with it the whole screen) hears of it only when the hand rests. */
import { useEffect, useRef, useState } from 'react';
import { say, type M } from './guide/say';

const MIN = 0, MAX = 15, STEP = 0.25, REST = 450;
const LESS: M = ['Lower by 0.25', '0.25 내리기', 'Ниже на 0,25', '降低 0.25'];
const MORE: M = ['Raise by 0.25', '0.25 올리기', 'Выше на 0,25', '提高 0.25'];

export function RateSlider({ value, disabled, tip, onSet }: { value: number; disabled: boolean; tip: string; onSet: (rate: number) => Promise<boolean> }) {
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
  const v = draft ?? value;
  return (
    <div className="ratebox">
      <div className="ratehead"><span data-tip={tip}>Policy rate</span><b data-notr>{v.toFixed(2)}%</b></div>
      <div className="rateline">
        <button className="small" disabled={disabled || v <= MIN} aria-label={say(LESS)} onClick={() => move(v - STEP)} data-notr>−</button>
        <input type="range" min={MIN} max={MAX} step={STEP} value={v} disabled={disabled} aria-label="Policy rate"
          style={{ '--at': `${((v - MIN) / (MAX - MIN)) * 100}%` } as React.CSSProperties}
          onPointerDown={() => { held.current = true; }} onPointerUp={release} onPointerCancel={release} onBlur={release}
          onChange={(e) => move(+e.target.value)} />
        <button className="small" disabled={disabled || v >= MAX} aria-label={say(MORE)} onClick={() => move(v + STEP)} data-notr>+</button>
      </div>
    </div>
  );
}
