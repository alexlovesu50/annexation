// Opening title: the emblem and the name over the night side of the Earth, seen from orbit
// (a pre-baked picture, public/assets/earth/horizon.jpg). Little motion: a few fades and slow drifts,
// transforms and opacity only, so phones stay smooth. A tap skips it; reduced-motion shortens it.
import { useEffect, useState } from 'react';

export function Intro({ onDone }: { onDone: () => void }) {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const total = reduced ? 1000 : 2800;
  const [leaving, setLeaving] = useState(false);
  const [go, setGo] = useState(false);
  useEffect(() => {
    // start once the first frame is on screen, so the app's start-up work does not eat the opening frames
    let a: ReturnType<typeof setTimeout> | undefined, b: ReturnType<typeof setTimeout> | undefined;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => {
      setGo(true);
      a = setTimeout(() => setLeaving(true), total - 450);
      b = setTimeout(onDone, total);
    }); });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); clearTimeout(a); clearTimeout(b); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const skip = () => { if (!leaving) { setLeaving(true); setTimeout(onDone, 380); } };
  return (
    <div className={'intro' + (go ? ' go' : '') + (leaving ? ' leaving' : '') + (reduced ? ' reduced' : '')} onClick={skip} role="presentation">
      <div className="intro-earth" />
      <div className="intro-stage">
        <Emblem className="intro-emblem" />
        <h1 className="intro-title">ANNEXATION</h1>
        <p className="intro-tag">Diplomacy · Culture · Economy · Military</p>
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
