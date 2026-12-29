/** The one way to enter an amount: − number +, one capsule wide enough for a thumb. Tap the number to type it, hold − or +
 *  to run, or take one of the ready amounts below it. */
import { useEffect, useRef, type ReactNode } from 'react';
import { NumInput } from './NumInput';
import { say, type M } from './guide/say';
import { Icon, type IconName } from './ui-icons';

const LESS: M = ['Less', '줄이기', 'Меньше', '减少'], MORE: M = ['More', '늘리기', 'Больше', '增加'], MAX: M = ['Max', '최대', 'Макс.', '最大'];

export interface AmountProps { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; decimals?: number; unit?: string; icon?: IconName; label: string; disabled?: boolean }
export function Stepper({ value, onChange, min = 0, max = Infinity, step = 1, decimals = 0, unit, icon, label, disabled }: AmountProps) {
  const live = useRef({ value, onChange }), hold = useRef(0), ran = useRef(false);
  live.current = { value, onChange };
  useEffect(() => () => clearTimeout(hold.current), []);
  const move = (dir: 1 | -1, by = step) => {
    const v = live.current.value, k = 10 ** decimals;
    // from 7 in steps of 5 the next stop is 10, not 12
    const next = dir > 0 ? Math.floor(v / by + 1e-6) * by + by : Math.ceil(v / by - 1e-6) * by - by;
    const n = Math.min(max, Math.max(min, Math.round(next * k) / k));
    if (n !== v) live.current.onChange(n);
  };
  const stop = () => clearTimeout(hold.current);
  const press = (dir: 1 | -1) => {
    ran.current = false; stop();
    let n = 0;
    const run = () => { ran.current = true; n++; move(dir, n > 10 ? step * 5 : step); hold.current = window.setTimeout(run, 90); };
    hold.current = window.setTimeout(run, 380);
  };
  const button = (dir: 1 | -1) => (
    <button type="button" aria-label={say(dir > 0 ? MORE : LESS)} disabled={disabled || (dir > 0 ? value >= max : value <= min)}
      onPointerDown={() => press(dir)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (ran.current) ran.current = false; else move(dir); }}>{dir > 0 ? '+' : '−'}</button>);
  return (
    <div className="stepper" data-notr>
      {button(-1)}
      <label>{icon && <Icon n={icon} size={17} />}<NumInput fit min={min} max={max} step={step} decimals={decimals} value={value} onChange={onChange} disabled={disabled} label={label} />{unit && <i>{unit}</i>}</label>
      {button(1)}
    </div>);
}

/** Ready amounts under a stepper; `max` adds "Max" for all there is. */
export function Quick({ vals, value, onPick, max, unit = '' }: { vals: number[]; value: number; onPick: (n: number) => void; max?: number; unit?: string }) {
  return (
    <div className="quick" data-notr>
      {vals.map((v) => <button type="button" key={v} aria-pressed={v === value} disabled={max !== undefined && v > max} onClick={() => onPick(v)}>{v}{unit}</button>)}
      {max !== undefined && <button type="button" aria-pressed={max > 0 && value === max && !vals.includes(max)} disabled={max <= 0} onClick={() => onPick(max)}>{say(MAX)}</button>}
    </div>);
}

/** An amount of something, told by its picture. */
export const Amt = ({ n, of, size = 15 }: { n: ReactNode; of: IconName; size?: number }) => <span className="amt"><Icon n={of} size={size} />{n}</span>;

/** A few figures side by side: what is, or what follows from the amount above. */
export const Facts = ({ of }: { of: [name: string, value: ReactNode, tip?: string][] }) => (
  <dl className="facts" data-notr>{of.map(([k, v, tip]) => <div key={k} data-tip={tip}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>);
