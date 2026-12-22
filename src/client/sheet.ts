// The bottom sheet on phones. Moving it by its height would lay out the whole page again on every frame, so while a
// finger drags it, and while it settles, only `translate` changes: the layout is worked out once, before and after.
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { holdMap } from './globe/pace';

const EASE = 'cubic-bezier(.2,.7,.2,1)', MS = 280, LEGEND_GAP = 10;
const floats = (game: HTMLElement) => [...game.querySelectorAll<HTMLElement>('.mapwrap .legend, .mapwrap .movebar, .zoomctl')];
/** The sheet's height by the style sheet, read off the legend, which always sits just above it. */
const restOf = (game: HTMLElement) => {
  const l = game.querySelector<HTMLElement>('.mapwrap .legend');
  return l ? parseFloat(getComputedStyle(l).bottom) - LEGEND_GAP : 0;
};

/** `level` names the sheet's resting height; when it changes the sheet glides there. */
export function useSheet(ref: RefObject<HTMLDivElement>, on: boolean, level: string) {
  const rest = useRef(0), base = useRef(0), max = useRef(0);
  const dragging = useRef(false), anims = useRef<Animation[]>([]);
  const gameOf = () => ref.current?.closest<HTMLElement>('.game') ?? null;

  const stop = () => {
    anims.current.forEach((a) => a.cancel()); anims.current = [];
    if (ref.current) { ref.current.style.height = ''; ref.current.style.translate = ''; }
  };
  const glide = (from: number) => {
    const side = ref.current, game = gameOf();
    if (!side || !game) return;
    const to = restOf(game), d = to - from;
    rest.current = to;
    if (Math.abs(d) < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    holdMap(MS + 60);
    const opt: KeyframeAnimationOptions = { duration: MS, easing: EASE, fill: 'both' };
    // going down, it keeps its old height until it has arrived, so no gap opens under it
    if (d < 0) side.style.height = `${from}px`;
    const own = side.animate(d > 0 ? [{ translate: `0 ${d}px` }, { translate: '0 0' }] : [{ translate: '0 0' }, { translate: `0 ${-d}px` }], opt);
    anims.current = [own, ...floats(game).map((f) => f.animate([{ translate: `0 ${d}px` }, { translate: '0 0' }], opt))];
    own.onfinish = stop;
  };

  useLayoutEffect(() => {
    const game = gameOf();
    if (!on || !game) return;
    if (dragging.current) { base.current = restOf(game); return; }   // opened by the drag itself: the finger leads
    const from = rest.current;
    stop();
    if (from) glide(from); else rest.current = restOf(game);
  }, [on, level]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const side = ref.current;
    if (!on || !side) { rest.current = 0; return; }
    const ro = new ResizeObserver(() => { if (!dragging.current && !side.style.height) rest.current = side.offsetHeight; });
    ro.observe(side);
    return () => { ro.disconnect(); stop(); };
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    /** The height on screen right now, wherever a glide has got to. */
    height: () => { const g = gameOf(), s = ref.current; return g && s ? g.getBoundingClientRect().bottom - s.getBoundingClientRect().top : 0; },
    start: (top: number) => {
      const side = ref.current, game = gameOf();
      if (!side || !game) return;
      stop();
      dragging.current = true; max.current = top; base.current = restOf(game);
      side.style.height = `${top}px`;
    },
    move: (h: number) => {
      const side = ref.current, game = gameOf();
      if (!side || !game) return;
      holdMap(200);
      side.style.translate = `0 ${max.current - h}px`;
      for (const f of floats(game)) f.style.translate = `0 ${base.current - h}px`;
    },
    /** Let go at height `h`: `settle` applies the new resting height, then the sheet glides to it. */
    end: (h: number, settle: () => void) => {
      const game = gameOf();
      stop();
      if (game) for (const f of floats(game)) f.style.translate = '';
      settle();
      dragging.current = false;
      glide(h);
    },
  };
}
