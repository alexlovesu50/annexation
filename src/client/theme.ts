// Look of the interface: "calm" (muted slate, no glow; easy on the eyes, the default) or "neon".
// index.html applies the saved choice before the first paint, so there is no flash.
import { useEffect, useState } from 'react';

export type Theme = 'calm' | 'neon';
const KEY = 'annex.theme';
const subs = new Set<() => void>();
export const getTheme = (): Theme => (document.documentElement.classList.contains('calm') ? 'calm' : 'neon');
export function setTheme(t: Theme) {
  document.documentElement.classList.toggle('calm', t === 'calm');
  try { localStorage.setItem(KEY, t); } catch { /* private mode */ }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'calm' ? '#16191e' : '#0e1628');
  subs.forEach((f) => f());
}
export function useTheme() {
  const [t, set] = useState(getTheme);
  useEffect(() => { const f = () => set(getTheme()); subs.add(f); return () => { subs.delete(f); }; }, []);
  return t;
}
