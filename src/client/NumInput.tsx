// A number field that lets you type freely (clear it, type "0.", backspace) and only clamps when you leave it.
// Plain controlled <input type="number"> fields that clamp on every keystroke turn "5" into "0.15" after clearing.
import { useEffect, useRef, useState, type CSSProperties } from 'react';

export function NumInput({ value, onChange, min = 0, max = Infinity, step, decimals = 1, disabled, style }: {
  value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; decimals?: number; disabled?: boolean; style?: CSSProperties;
}) {
  const [text, setText] = useState(String(value));
  const editing = useRef(false);
  useEffect(() => { if (!editing.current) setText(String(value)); }, [value]);
  const fix = (n: number) => { const k = 10 ** decimals; return Math.min(max, Math.max(min, Math.round(n * k) / k)); };
  return (
    <input type="number" inputMode="decimal" min={min} max={Number.isFinite(max) ? max : undefined} step={step} disabled={disabled} style={style} value={text}
      onFocus={() => { editing.current = true; }}
      onChange={(e) => { setText(e.target.value); const n = parseFloat(e.target.value); if (Number.isFinite(n)) onChange(fix(n)); }}
      onBlur={() => { editing.current = false; const n = parseFloat(text); const v = Number.isFinite(n) ? fix(n) : value; onChange(v); setText(String(v)); }} />
  );
}
