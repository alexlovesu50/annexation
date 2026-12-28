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
/** Whether the map shows through the panels, whichever look is chosen. Unless it was set, only where there is a mouse:
 *  phones start with solid panels, which are easier to read and to draw. */
export const getGlass = () => !document.documentElement.classList.contains('solid');
export function setGlass(on: boolean) {
  document.documentElement.classList.toggle('solid', !on);
  try { localStorage.setItem('annex.glass', on ? 'on' : 'off'); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
const useLook = <T,>(get: () => T) => {
  const [t, set] = useState(get);
  useEffect(() => { const f = () => set(get()); subs.add(f); return () => { subs.delete(f); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return t;
};
export const useTheme = () => useLook(getTheme);
export const useGlass = () => useLook(getGlass);
