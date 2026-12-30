// Opening title: the emblem and the name over the night side of the Earth, seen from orbit
// (a pre-baked picture, public/assets/earth/horizon.jpg). Little motion: a few fades and slow drifts,
// transforms and opacity only, so phones stay smooth. A tap skips it; reduced-motion shortens it. Where the browser keeps
// the music silent until someone touches the page, the title waits for that touch, and the theme rises as it opens.
import { useEffect, useRef, useState } from 'react';
import { say, type M } from './guide/say';
import { awaitsTap, onMusic, openMusic } from './music';

const TAP: M = ['Tap to begin', '화면을 눌러 시작', 'Коснитесь, чтобы начать', '轻触屏幕开始'], CLICK: M = ['Click to begin', '화면을 눌러 시작', 'Нажмите, чтобы начать', '点击屏幕开始'];
const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** `playing`: the page was opened straight into a running game, which is not kept waiting. */
export function Intro({ onDone, playing }: { onDone: () => void; playing: boolean }) {
  const busy = useRef(playing); busy.current = playing;
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const total = reduced ? 1000 : 2800;
  const [leaving, setLeaving] = useState(false);
  const [go, setGo] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const gone = useRef(false);
  const leave = (ms: number) => { if (gone.current) return; gone.current = true; setLeaving(true); setTimeout(onDone, ms); };
  useEffect(() => {
    // start once the first frame is on screen, so the app's start-up work does not eat the opening frames
    let a: ReturnType<typeof setTimeout> | undefined;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => {
      setGo(true); openMusic();
      a = setTimeout(() => { if (awaitsTap() && !busy.current) setWaiting(true); else leave(450); }, total - 450);
    }); });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); clearTimeout(a); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const skip = () => leave(waiting ? 1100 : 380);
  useEffect(() => {
    if (!waiting) return;
    const off = onMusic(() => { if (!awaitsTap()) leave(1100); });   // the sound came by itself after all
    window.addEventListener('keydown', skip);
    return () => { off(); window.removeEventListener('keydown', skip); };
  }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={'intro' + (go ? ' go' : '') + (leaving ? ' leaving' : '') + (waiting ? ' waits' : '') + (reduced ? ' reduced' : '')} onClick={skip} role="presentation">
      <div className="intro-earth" />
      <div className="intro-stage">
        <Emblem className="intro-emblem" />
        <h1 className="intro-title">ANNEXATION</h1>
        <p className="intro-tag" data-notr>v{__APP_VERSION__}</p>
        {waiting && <button type="button" className="intro-begin" data-notr>{say(touch ? TAP : CLICK)}</button>}
      </div>
    </div>
  );
}

/** The game's emblem: a globe inside a hexagon, crossed by an "A" chevron. */
export function Emblem({ className, size }: { className?: string; size?: number }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 100 100" aria-label="Annexation">
      <defs>
        <linearGradient id="emb-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--emb1, #38e1ff)' }} /><stop offset=".5" style={{ stopColor: 'var(--emb2, #a78bfa)' }} /><stop offset="1" style={{ stopColor: 'var(--emb3, #ff4fd8)' }} />
        </linearGradient>
        <radialGradient id="emb-r" cx=".5" cy=".42" r=".6">
          <stop offset="0" stopColor="#1b2a55" /><stop offset="1" stopColor="#070b18" />
        </radialGradient>
      </defs>
      <path d="M50 4 89.8 27v46L50 96 10.2 73V27z" fill="url(#emb-r)" stroke="url(#emb-g)" strokeWidth="3.2" strokeLinejoin="round" />
      <g fill="none" stroke="#5b7cc4" strokeWidth="1.3" opacity=".75">
        <circle cx="50" cy="50" r="27" />
        <ellipse cx="50" cy="50" rx="12" ry="27" />
        <path d="M23 50h54M27 36h46M27 64h46" />
      </g>
      <path d="M30 72 50 24l20 48M37.5 56h25" fill="none" stroke="url(#emb-g)" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
