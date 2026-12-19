// Opening title: the Annexation emblem, the game's four pillars (diplomacy, culture, economy, military)
// lighting up around it, then the name — about three seconds, then it fades into the game list.
// Only transforms and opacity animate (cheap on phones); a tap skips it; reduced-motion shortens it.
import { useEffect, useState } from 'react';

const PILLARS = [
  { key: 'diplomacy', label: 'Diplomacy', color: '#38e1ff', icon: <Handshake /> },
  { key: 'culture', label: 'Culture', color: '#ff4fd8', icon: <Laurel /> },
  { key: 'economy', label: 'Economy', color: '#ffd23f', icon: <Growth /> },
  { key: 'military', label: 'Military', color: '#ff5a4f', icon: <Swords /> },
] as const;

export function Intro({ onDone }: { onDone: () => void }) {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const total = reduced ? 1200 : 3000;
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
      <div className="intro-grid" />
      <div className="intro-stage">
        <div className="intro-orbit">
          {PILLARS.map((p, i) => (
            <div key={p.key} className={`intro-pillar p${i}`} style={{ ['--c' as string]: `var(--pc${i}, ${p.color})`, ['--i' as string]: i }}>
              <div className="intro-pillar-icon">{p.icon}</div>
              <span>{p.label}</span>
            </div>
          ))}
          <svg className="intro-links" viewBox="-100 -100 200 200" aria-hidden>
            {PILLARS.map((p, i) => {
              const a = (-135 + i * 90) * (Math.PI / 180);
              return <line key={p.key} className={`l${i}`} x1={Math.cos(a) * 30} y1={Math.sin(a) * 30} x2={Math.cos(a) * 66} y2={Math.sin(a) * 66} style={{ stroke: `var(--pc${i}, ${p.color})` }} />;
            })}
          </svg>
          <Emblem className="intro-emblem" />
        </div>
        <h1 className="intro-title">{'ANNEXATION'.split('').map((ch, i) => <span key={i} style={{ ['--i' as string]: i }}>{ch}</span>)}</h1>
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

function Handshake() {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 18l8-6 8 3 6-3 8 1 10 7" />
      <path d="M4 18l7 12 4 1M44 20l-6 11-4 1" />
      <path d="M20 15l-6 7c-1 1.4 0 3.4 1.8 3.2L22 22l9 9c1.2 1.2 3.1.4 3.1-1.2M27 26l4 4M23 29l4 4c1 1 2.6.6 3-.8M19 31l3 3c.9.9 2.4.6 2.8-.6" />
    </svg>
  );
}
function Laurel() {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M17 42C8 36 6 24 11 12M31 42c9-6 11-18 6-30" />
      <path d="M11 34c-4 0-6-2-6-4 3-1 6 0 7 3M9 26c-4-1-5-4-5-6 3 0 6 2 6 5M10 18c-3-2-3-5-2-7 3 1 4 4 3 7M37 34c4 0 6-2 6-4-3-1-6 0-7 3M39 26c4-1 5-4 5-6-3 0-6 2-6 5M38 18c3-2 3-5 2-7-3 1-4 4-3 7" />
      <path d="M24 9l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z" />
    </svg>
  );
}
function Growth() {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 42h36" />
      <rect x="9" y="30" width="6" height="12" rx="1" /><rect x="21" y="23" width="6" height="19" rx="1" /><rect x="33" y="15" width="6" height="27" rx="1" />
      <path d="M8 22 19 13l7 5 14-12M33 6h7v7" />
    </svg>
  );
}
function Swords() {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M8 6l22 22M8 6h6l20 20M40 6L18 28M40 6h-6L14 26" />
      <path d="M27 31l4-4 6 6-4 4zM21 31l-4-4-6 6 4 4z" />
      <path d="M35 37l5 5M13 37l-5 5" />
    </svg>
  );
}
