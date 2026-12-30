// Moving about the map by hand on a computer: W A S D glide it, the wheel comes nearer or goes back. Shared by the globe
// and the flat map, which each turn what comes out of here into their own movement.
import { clearPart } from './clear';

const WAYS: Record<string, [number, number]> = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };   // places on the keyboard, whatever language it writes
const writing = (t: EventTarget | null) => {
  const e = t instanceof Element ? t : null;
  return !!e?.closest('textarea, select, [contenteditable=""], [contenteditable="true"]') || (e instanceof HTMLInputElement && !/^(checkbox|radio|range|button)$/.test(e.type));
};
/** Whether something else (settings, a battle, the newspaper) lies over the map. */
function covered(map: Element | null) {
  if (!map) return true;
  const { box, clear } = clearPart(map), y = box.top + (clear.t + clear.b) / 2;
  return ![0.3, 0.5, 0.7].some((f) => { const e = document.elementFromPoint(box.left + clear.l + (clear.r - clear.l) * f, y); return !!e && map.contains(e); });
}

export class Steer {
  private down = new Set<string>(); private x = 0; private y = 0;
  constructor(private map: () => Element | null, private wake?: () => void) {
    window.addEventListener('keydown', this.key); window.addEventListener('keyup', this.up); window.addEventListener('blur', this.off);
  }
  private key = (e: KeyboardEvent) => {
    if (!WAYS[e.code] || this.down.has(e.code) || e.ctrlKey || e.metaKey || e.altKey || writing(e.target) || covered(this.map())) return;
    this.down.add(e.code); this.wake?.();
  };
  private up = (e: KeyboardEvent) => { this.down.delete(e.code); };
  private off = () => this.down.clear();
  get busy() { return this.down.size > 0 || this.x !== 0 || this.y !== 0; }
  /** How fast to go now, east and north (up to 1): it gathers way and runs out softly. */
  step(dt: number): [number, number] {
    let x = 0, y = 0;
    for (const k of this.down) { x += WAYS[k][0]; y += WAYS[k][1]; }
    const l = Math.hypot(x, y) || 1, k = 1 - Math.exp(-dt / 0.11), go = (now: number, to: number) => { const v = now + (to - now) * k; return !to && Math.abs(v) < 0.004 ? 0 : v; };
    this.x = go(this.x, x / l); this.y = go(this.y, y / l);
    return [this.x, this.y];
  }
  dispose() { window.removeEventListener('keydown', this.key); window.removeEventListener('keyup', this.up); window.removeEventListener('blur', this.off); }
}

/** How much farther (over 1) or nearer (under 1) a turn of the wheel wants to go; two fingers on a touchpad come as many small turns, a pinch with ctrl. */
export function rolled(e: WheelEvent) {
  const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
  return Math.exp(Math.max(-240, Math.min(240, d)) * (e.ctrlKey ? 0.01 : 0.0021));
}
/** The share of the way to go in `dt` seconds so that a jump of the wheel becomes a glide. */
export const ease = (dt: number) => 1 - Math.exp(-dt / 0.085);
