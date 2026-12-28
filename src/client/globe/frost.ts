// Frosted glass for phones. Blurring a moving map with CSS costs a phone most of its frame, so the globe is copied
// instead, a few times a second, into pictures some thirty dots wide that lie under the two big panels; drawn out to
// the panels' size they are the blur. Each copy is laid thinly over the last one, so the glow behind the glass drifts.
import { onTouch } from './pace';

const EVERY = 110, WIDE = 30;
interface Pane { shown: HTMLCanvasElement; small: HTMLCanvasElement }
export class Frost {
  private next = 0;
  private panes = new Map<HTMLElement, Pane>();
  /** Call right after the globe is drawn, in the same frame: its picture is gone afterwards. */
  draw(globe: HTMLCanvasElement, now: number) {
    if (now < this.next || !onTouch() || document.documentElement.classList.contains('solid')) return;
    this.next = now + EVERY;
    const map = globe.getBoundingClientRect(); if (!map.width || !map.height) return;
    for (const el of document.querySelectorAll<HTMLElement>('.game .frost')) {
      const box = el.getBoundingClientRect(); if (box.width < 2 || box.height < 2) continue;
      let p = this.panes.get(el); const fresh = !p;
      if (!p) { p = { shown: el.querySelector('canvas')!, small: document.createElement('canvas') }; this.panes.set(el, p); }
      const w = WIDE, h = Math.max(4, Math.min(80, Math.round((WIDE * box.height) / box.width))), { shown, small } = p;
      const resized = shown.width !== w || shown.height !== h; if (resized) { shown.width = small.width = w; shown.height = small.height = h; }
      const a = small.getContext('2d')!, b = shown.getContext('2d')!, k = globe.width / map.width;
      a.imageSmoothingQuality = 'high';
      a.drawImage(globe, (box.left - map.left) * k, (box.top - map.top) * k, box.width * k, box.height * k, 0, 0, w, h);
      // five copies, a dot apart, each counting for as much as the rest: the last of the detail goes
      const keep = fresh || resized ? 1 : 0.4;
      [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]].forEach(([x, y], i) => { b.globalAlpha = keep === 1 ? 1 / (i + 1) : keep / 5 / (1 - (keep / 5) * (4 - i)); b.drawImage(small, x, y); });
      b.globalAlpha = 1;
      el.classList.add('on');
    }
    for (const el of this.panes.keys()) if (!el.isConnected) this.panes.delete(el);
  }
  dispose() { for (const el of this.panes.keys()) el.classList.remove('on'); this.panes.clear(); }
}
