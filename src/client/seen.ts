// Hints that are worth reading once. Remembered on this device until "Explain this screen again" is pressed.
const KEY = 'annex.seen';
let known: Set<string> | null = null;
const all = () => {
  if (!known) { try { known = new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]); } catch { known = new Set(); } }
  return known;
};
/** The same hint with other numbers in it is still the same hint. */
const idOf = (text: string) => text.replace(/\d[\d.,]*/g, '#').slice(0, 70);
export const wasSeen = (text: string) => all().has(idOf(text));
export function markSeen(text: string) {
  if (wasSeen(text)) return;
  all().add(idOf(text));
  try { localStorage.setItem(KEY, JSON.stringify([...all()].slice(-400))); } catch { /* private mode */ }
}
export function forgetSeen() { known = new Set(); try { localStorage.removeItem(KEY); } catch { /* private mode */ } }

/** How long a bubble opened by a tap stays: long enough to read it, never until the next tap. */
export const readTime = (text: string, most: number) => {
  const wide = (text.match(/[\u1100-\uffdc]/g) ?? []).length;   // Korean and Chinese say more per character
  return Math.min(most, Math.max(1800, 900 + (text.length - wide) * 32 + wide * 70));
};
