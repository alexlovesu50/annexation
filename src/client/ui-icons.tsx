// Small UI glyphs (16x16 viewBox) for resources and the key game concepts. Each has its own colour so a
// number can be read by shape and colour before the label: gold development, wheat grain, steel iron,
// black-green oil, radioactive uranium.
import type { CSSProperties } from 'react';

export type IconName =
  | 'dev' | 'grain' | 'iron' | 'oil' | 'uranium'
  | 'city' | 'upkeep' | 'people' | 'science' | 'shield'
  | 'land' | 'sea' | 'air' | 'airdef' | 'missile' | 'satellite' | 'power' | 'eye'
  | 'build' | 'trade' | 'battle' | 'log' | 'flag';

const C: Record<IconName, string> = {
  dev: '#f5c542', grain: '#e8c06a', iron: '#a9b7c6', oil: '#8fd18a', uranium: '#c6f04a',
  city: '#90caf9', upkeep: '#ffb74d', people: '#f48fb1', science: '#b39ddb', shield: '#80cbc4',
  land: '#a5d6a7', sea: '#64b5f6', air: '#b3e5fc', airdef: '#ffcc80', missile: '#ef9a9a', satellite: '#80deea',
  power: '#ffd54f', eye: '#cfd8dc',
  build: '#ffb74d', trade: '#81c784', battle: '#ef9a9a', log: '#bcaaa4', flag: '#fff176',
};

const P: Record<IconName, JSX.Element> = {
  // gold coin with a gear notch: development = money + industry
  dev: <><circle cx="8" cy="8" r="6.2" /><path d="M8 4.2v7.6M10.3 5.6c-.5-.6-1.3-.9-2.3-.9-1.3 0-2.2.7-2.2 1.6 0 2.1 4.6 1.2 4.6 3.4 0 .9-1 1.7-2.4 1.7-1.1 0-2-.4-2.5-1.1" fill="none" stroke="#3a2a00" strokeWidth="1.3" strokeLinecap="round" /></>,
  // ear of wheat
  grain: <><path d="M8 15V5" fill="none" stroke="currentColor" strokeWidth="1.3" /><ellipse cx="8" cy="3.2" rx="1.3" ry="2" /><ellipse cx="6" cy="6.2" rx="1.2" ry="1.9" transform="rotate(-35 6 6.2)" /><ellipse cx="10" cy="6.2" rx="1.2" ry="1.9" transform="rotate(35 10 6.2)" /><ellipse cx="6" cy="9.4" rx="1.2" ry="1.9" transform="rotate(-35 6 9.4)" /><ellipse cx="10" cy="9.4" rx="1.2" ry="1.9" transform="rotate(35 10 9.4)" /></>,
  // stacked ingots
  iron: <><path d="M1.5 13.5l1.6-3.6h4.4l1.6 3.6z" /><path d="M7 13.5l1.6-3.6H13l1.6 3.6z" /><path d="M4.2 9.3l1.6-3.6h4.4l1.6 3.6z" /><path d="M5.8 5.7h4.4" stroke="#fff" strokeOpacity=".5" strokeWidth=".7" /></>,
  // oil drop
  oil: <><path d="M8 1.5S3.2 7.2 3.2 10.2a4.8 4.8 0 0 0 9.6 0C12.8 7.2 8 1.5 8 1.5z" /><path d="M5.8 10.1c0 1.3.8 2.3 1.9 2.6" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.1" strokeLinecap="round" /></>,
  // radiation trefoil
  uranium: <><circle cx="8" cy="8" r="1.3" /><path d="M8 8L5.2 3.2a5.6 5.6 0 0 1 5.6 0zM8 8l5.6.1a5.6 5.6 0 0 1-2.8 4.8zM8 8l-2.8 4.9a5.6 5.6 0 0 1-2.8-4.8z" /></>,
  // skyline
  city: <path d="M1 15V8h3V4.5h3V15h1V2h4.5v13H13V7h2v8z" />,
  // coins leaving: upkeep
  upkeep: <><ellipse cx="6.5" cy="11.5" rx="4.5" ry="2" /><ellipse cx="6.5" cy="9" rx="4.5" ry="2" opacity=".8" /><path d="M11 3.5h4M13.2 1.5l2 2-2 2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></>,
  people: <><circle cx="5.2" cy="4.6" r="2.1" /><circle cx="11" cy="5.2" r="1.8" /><path d="M1.2 14c0-3 1.8-5 4-5s4 2 4 5zM8.8 14c.2-2.4 1-4.3 2.4-4.3 1.6 0 3 1.8 3 4.3z" /></>,
  // atom
  science: <><circle cx="8" cy="8" r="1.4" /><g fill="none" stroke="currentColor" strokeWidth="1.1"><ellipse cx="8" cy="8" rx="6.5" ry="2.5" /><ellipse cx="8" cy="8" rx="6.5" ry="2.5" transform="rotate(60 8 8)" /><ellipse cx="8" cy="8" rx="6.5" ry="2.5" transform="rotate(-60 8 8)" /></g></>,
  shield: <path d="M8 1.2l5.8 2.2v4.2c0 3.6-2.5 6.1-5.8 7.2-3.3-1.1-5.8-3.6-5.8-7.2V3.4z" />,
  // tank
  land: <><path d="M4.5 6h5l1 2h-7z" /><rect x="9.5" y="6.2" width="5.5" height="1" rx=".4" /><rect x="1.5" y="8.6" width="12" height="4" rx="2" /></>,
  // ship hull
  sea: <><path d="M1 9.5h14l-2.2 4H3.2z" /><path d="M5 9.5V6.5h5l1.5 3" /><rect x="7" y="3.5" width="1.2" height="3" /></>,
  // jet
  air: <path d="M8 1c.7 0 1.1 1 1.1 2.4v2.9l5.6 3.3v1.5l-5.6-1.6v2.8l1.8 1.3V15L8 14.3 5.1 15v-1.4l1.8-1.3v-2.8l-5.6 1.6V9.6l5.6-3.3V3.4C6.9 2 7.3 1 8 1z" />,
  // dish + radar arc
  airdef: <><path d="M3 14l3-5h4l3 5z" /><path d="M8 9L11.5 3" stroke="currentColor" strokeWidth="1.3" /><path d="M9.5 2.2a4 4 0 0 1 4.3 2.5M10.2 .8a5.6 5.6 0 0 1 5.2 3.2" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" /></>,
  missile: <><path d="M8 .8c1.4 1.3 2 3 2 5v5.4H6V5.8c0-2 .6-3.7 2-5z" /><path d="M6 8.5L3.6 11v1.6L6 11.6zM10 8.5l2.4 2.5v1.6L10 11.6z" /><path d="M6.8 12.6h2.4L8.8 15.2H7.2z" fill="#ff7043" /></>,
  satellite: <><rect x="6.2" y="6.2" width="3.6" height="3.6" rx=".6" transform="rotate(45 8 8)" /><path d="M1.2 4.6l2.6-2.6 3 3-2.6 2.6zM11.8 15.4l-3-3 2.6-2.6 3 3z" opacity=".85" /><path d="M10.6 5.4l2.4-2.4" stroke="currentColor" strokeWidth="1" /></>,
  power: <path d="M9.2 1L3 9.2h4.2L6.6 15l6.4-8.4H8.6z" />,
  // hammer
  build: <><path d="M2.2 13.3l6.4-6.4 1.5 1.5-6.4 6.4a1.06 1.06 0 0 1-1.5-1.5z" /><path d="M7.6 3.2l3-2 4.6 4.6-1.6 1.6-1.4-1.1-1.5 1.5-3-3 .9-.9z" /></>,
  // two arrows swapping
  trade: <path d="M2 5h9.2L9 2.8 10 1.8l4 4-4 4-1-1L11.2 6.6H2zM14 11H4.8L7 13.2 6 14.2l-4-4 4-4 1 1L4.8 9.4H14z" />,
  // crossed swords
  battle: <path d="M2 1.5l3.5.4 6.3 6.3-1.6 1.6-6.3-6.3zM14 1.5l-.4 3.5-3.4 3.4-1.6-1.6 3.4-3.4zM6.4 9.2l1.6 1.6-1.9 1.9 1.1 1.1-1 1-1.4-1.4L3.1 15 1.9 13.8l1.6-1.7L2.1 10.7l1-1 1.1 1.1zM9.6 9.2l2.2 1.5 1.1-1.1 1 1-1.4 1.4 1.6 1.7L12.9 15l-1.7-1.6-1.4 1.4-1-1 1.1-1.1-1.9-1.9z" />,
  // scroll
  log: <><path d="M4 2h8.5A1.5 1.5 0 0 1 14 3.5V5h-2v8.5A1.5 1.5 0 0 1 10.5 15H3.5A1.5 1.5 0 0 1 2 13.5V12h2z" /><path d="M5.8 5.5h4.4M5.8 8h4.4M5.8 10.5h3" stroke="#3e2723" strokeWidth="1" /></>,
  flag: <><rect x="2.4" y="1.5" width="1.4" height="13.5" rx=".5" /><path d="M3.8 2.2h9.6l-2.4 3.4 2.4 3.4H3.8z" /></>,
  eye: <><path d="M8 3.5C4.4 3.5 1.6 6.5 1 8c.6 1.5 3.4 4.5 7 4.5s6.4-3 7-4.5c-.6-1.5-3.4-4.5-7-4.5z" /><circle cx="8" cy="8" r="2.2" fill="#263238" /></>,
};

export function Icon({ n, size = 15, style, title }: { n: IconName; size?: number; style?: CSSProperties; title?: string }) {
  return (
    <svg className="ico" viewBox="0 0 16 16" width={size} height={size} fill="currentColor" style={{ color: C[n], ...style }} aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title && <title>{title}</title>}
      {P[n]}
    </svg>
  );
}

export const iconColor = (n: IconName) => C[n];

/** A small ⓘ that explains on hover, focus or tap, in place of a paragraph of text. */
export function Info({ text }: { text: string }) {
  return <span className="info" tabIndex={0} role="note" aria-label={text} data-tip={text}>i</span>;
}
