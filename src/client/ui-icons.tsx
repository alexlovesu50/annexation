// Small UI glyphs (16x16 viewBox) for resources and the key game concepts. Each has its own colour so a
// number can be read by shape and colour before the label: gold money, wheat grain, steel iron,
// black-green oil, radioactive uranium.
import type { CSSProperties } from 'react';

export type IconName =
  | 'dev' | 'grain' | 'iron' | 'oil' | 'uranium'
  | 'city' | 'upkeep' | 'people' | 'science' | 'shield'
  | 'land' | 'sea' | 'air' | 'airdef' | 'missile' | 'satellite' | 'power' | 'eye'
  | 'build' | 'trade' | 'battle' | 'log' | 'flag'
  // the tabs, their pages and the steps of a turn: one sign each, the same wherever it is meant
  | 'order' | 'nation' | 'globe' | 'chat' | 'bell' | 'news' | 'treasury' | 'bank' | 'chart' | 'collect' | 'move' | 'regroup' | 'capital'
  | 'rank' | 'home' | 'court' | 'vote' | 'mic' | 'compass' | 'trophy' | 'plant' | 'art' | 'horn' | 'book' | 'infra' | 'budget' | 'health' | 'leaf' | 'pin';

const C: Record<IconName, string> = {
  dev: '#f5c542', grain: '#e8c06a', iron: '#a9b7c6', oil: '#8fd18a', uranium: '#c6f04a',
  city: '#90caf9', upkeep: '#ffb74d', people: '#f48fb1', science: '#b39ddb', shield: '#80cbc4',
  land: '#a5d6a7', sea: '#64b5f6', air: '#b3e5fc', airdef: '#ffcc80', missile: '#ef9a9a', satellite: '#80deea',
  power: '#ffd54f', eye: '#cfd8dc',
  build: '#ffb74d', trade: '#81c784', battle: '#ef9a9a', log: '#bcaaa4', flag: '#fff176',
  order: '#ff9e7a', nation: '#9fb8ff', globe: '#5fb4f0', chat: '#f29cc0', bell: '#f5c542', news: '#d8cfc0', treasury: '#f5c542', bank: '#ffcf87', chart: '#7ddc9a',
  collect: '#e8c06a', move: '#7cc4ff', regroup: '#8fd3c1', capital: '#f0cf7c', rank: '#ffd54f', home: '#ffb38a', court: '#e2c48d', vote: '#f29cc0',
  mic: '#f2a6a6', compass: '#9ad0c2', trophy: '#f0cf7c', plant: '#ffd54f', art: '#d7a6f0', horn: '#ffb74d', book: '#d8b48a', infra: '#8fc9d9', budget: '#f5c542', health: '#f28b9b', leaf: '#8ed38a', pin: '#ffb38a',
};

const P: Record<IconName, JSX.Element> = {
  health: <path d="M5.9 1.6h4.2v4.3h4.3v4.2h-4.3v4.3H5.9v-4.3H1.6V5.9h4.3z" />,
  leaf: <><path d="M14.2 1.8C6.4 1.6 2 4.4 2 9.2c0 2.7 2 4.6 4.6 4.6 5 0 7.8-4.4 7.6-12z" /><path d="M1.8 14.8C4 10.6 6.8 7.8 10.6 5.6" fill="none" stroke="#17351a" strokeWidth="1.2" strokeLinecap="round" /></>,
  pin: <><path d="M8 1.2a5 5 0 0 0-5 5c0 3.6 5 8.8 5 8.8s5-5.2 5-8.8a5 5 0 0 0-5-5z" /><circle cx="8" cy="6.2" r="1.9" fill="#1b2334" /></>,
  // gold coin with a gear notch: money = money + industry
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
  // money in, money out
  budget: <><path d="M4.6 14.2V2.6M1.4 5.8l3.2-3.4 3.2 3.4" fill="none" stroke="#7ddc9a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /><path d="M11.4 1.8v11.6M8.2 10.2l3.2 3.4 3.2-3.4" fill="none" stroke="#ffab91" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></>,
  // hammer
  build: <><path d="M2.2 13.3l6.4-6.4 1.5 1.5-6.4 6.4a1.06 1.06 0 0 1-1.5-1.5z" /><path d="M7.6 3.2l3-2 4.6 4.6-1.6 1.6-1.4-1.1-1.5 1.5-3-3 .9-.9z" /></>,
  // two arrows swapping
  trade: <path d="M2 5h9.2L9 2.8 10 1.8l4 4-4 4-1-1L11.2 6.6H2zM14 11H4.8L7 13.2 6 14.2l-4-4 4-4 1 1L4.8 9.4H14z" />,
  // crossed swords
  battle: <path d="M2 1.5l3.5.4 6.3 6.3-1.6 1.6-6.3-6.3zM14 1.5l-.4 3.5-3.4 3.4-1.6-1.6 3.4-3.4zM6.4 9.2l1.6 1.6-1.9 1.9 1.1 1.1-1 1-1.4-1.4L3.1 15 1.9 13.8l1.6-1.7L2.1 10.7l1-1 1.1 1.1zM9.6 9.2l2.2 1.5 1.1-1.1 1 1-1.4 1.4 1.6 1.7L12.9 15l-1.7-1.6-1.4 1.4-1-1 1.1-1.1-1.9-1.9z" />,
  // scroll
  log: <><path d="M4 2h8.5A1.5 1.5 0 0 1 14 3.5V5h-2v8.5A1.5 1.5 0 0 1 10.5 15H3.5A1.5 1.5 0 0 1 2 13.5V12h2z" /><path d="M5.8 5.5h4.4M5.8 8h4.4M5.8 10.5h3" stroke="#3e2723" strokeWidth="1" /></>,
  flag: <><rect x="2.4" y="1.5" width="1.4" height="13.5" rx=".5" /><path d="M3.8 2.2h9.6l-2.4 3.4 2.4 3.4H3.8z" /></>,
  // crosshair: orders for the place you tapped
  order: <><circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" strokeWidth="1.6" /><circle cx="8" cy="8" r="1.7" /><path d="M8 .8v3.4M8 11.8v3.4M.8 8h3.4M11.8 8h3.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></>,
  // a government house: pediment and columns
  nation: <path d="M8 1.2l6.6 3.6v1.5H1.4V4.8zM2.6 7.4h2v4.6h-2zM7 7.4h2v4.6H7zM11.4 7.4h2v4.6h-2zM1.2 13h13.6v1.8H1.2z" />,
  globe: <><circle cx="8" cy="8" r="6.4" fill="currentColor" fillOpacity=".22" stroke="currentColor" strokeWidth="1.4" /><path d="M1.6 8h12.8M8 1.6c-4 3.6-4 9.2 0 12.8M8 1.6c4 3.6 4 9.2 0 12.8" fill="none" stroke="currentColor" strokeWidth="1.2" /></>,
  bell: <><path d="M8 1.4a4.4 4.4 0 0 0-4.4 4.4v3L2.2 11.2a.7.7 0 0 0 .6 1.1h10.4a.7.7 0 0 0 .6-1.1l-1.4-2.4v-3A4.4 4.4 0 0 0 8 1.4z" /><path d="M6.2 13.2a1.9 1.9 0 0 0 3.6 0z" /></>,
  chat: <><path d="M3 2h10a1.8 1.8 0 0 1 1.8 1.8v5.4A1.8 1.8 0 0 1 13 11H7.6L4 14.4V11H3a1.8 1.8 0 0 1-1.8-1.8V3.8A1.8 1.8 0 0 1 3 2z" /><path d="M4.4 5.2h7.2M4.4 7.8h4.8" stroke="#2a1420" strokeOpacity=".7" strokeWidth="1.1" strokeLinecap="round" /></>,
  news: <><path d="M1.4 2.4h10.8v10.2c0 .5.3 1 .8 1H3a1.6 1.6 0 0 1-1.6-1.6z" /><path d="M13 5h1.6v7.4a1.1 1.1 0 0 1-1.6 1z" opacity=".75" /><path d="M3.3 4.9h7M3.3 7.6h2.8M3.3 9.6h2.8M3.3 11.6h2.8" stroke="#2b2620" strokeWidth="1.1" /><rect x="7.2" y="7" width="3.2" height="4.8" fill="#2b2620" opacity=".75" /></>,
  // gold bars
  treasury: <><path d="M5.4 3h5.2l1.6 4.2H3.8z" /><path d="M2 8.4h5l1.2 4.6H.6zM9 8.4h5l1.4 4.6H7.8z" transform="translate(0 .4)" /><path d="M6.4 4.4h2.4" stroke="#fff" strokeOpacity=".65" strokeWidth=".9" strokeLinecap="round" /></>,
  // per cent: loans and interest
  bank: <><circle cx="4.4" cy="4.4" r="2.3" fill="none" stroke="currentColor" strokeWidth="1.7" /><circle cx="11.6" cy="11.6" r="2.3" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M13 2.6L3 13.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></>,
  chart: <><path d="M1.6 1.6v12.8h12.8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity=".7" /><path d="M3.8 11l3-3.8 2.4 2 4.4-5.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></>,
  // income falling into the tray
  collect: <><path d="M8 1.4v6.8M5 5.6l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><path d="M1.6 9h2.2l1.2 2.2h6L12.2 9h2.2v4.4a1 1 0 0 1-1 1H2.6a1 1 0 0 1-1-1z" /></>,
  // an arrow leaving its post
  move: <><circle cx="3" cy="12.6" r="1.9" /><path d="M4.6 11C5.4 6.6 8 4.6 12 4.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M10.4 1.4l4.4 3.2-4.4 3.2z" /></>,
  // round and back to the start
  regroup: <><path d="M13.2 6.4A5.6 5.6 0 0 0 3.2 5M2.8 9.6A5.6 5.6 0 0 0 12.8 11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M1.8 1.8l.6 4.6 4-2.2zM14.2 14.2l-.6-4.6-4 2.2z" /></>,
  capital: <path d="M8 1l2.1 4.6 5 .6-3.7 3.4 1 5L8 12.1l-4.4 2.5 1-5L.9 6.2l5-.6z" />,
  rank: <path d="M6 3h4v12H6zM1 7.4h4V15H1zM11 9.6h4V15h-4z" />,
  home: <path d="M8 1.6L15 8h-1.8v6.4H9.6v-4H6.4v4H2.8V8H1z" />,
  court: <><path d="M8 1.2v12.4M3 4.2h10M4.6 14.2h6.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /><path d="M3 4.6L.9 9.4h4.2zM13 4.6l-2.1 4.8h4.2z" fill="none" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" /><path d="M.7 9.4h4.6a2.3 2.3 0 0 1-4.6 0zM10.7 9.4h4.6a2.3 2.3 0 0 1-4.6 0z" /></>,
  // a ballot going into the box
  vote: <><path d="M4.6 1.2h6.8v6H4.6z" /><path d="M6.2 4l1.3 1.3L10 2.8" fill="none" stroke="#3a1426" strokeWidth="1.2" strokeLinecap="round" /><path d="M1.4 8.2h13.2v5.4a1 1 0 0 1-1 1H2.4a1 1 0 0 1-1-1z" /><path d="M4.2 10h7.6" stroke="#3a1426" strokeWidth="1.2" strokeLinecap="round" /></>,
  mic: <><rect x="5.6" y="1" width="4.8" height="8.4" rx="2.4" /><path d="M3 7.4a5 5 0 0 0 10 0M8 12.4v2.2M5.4 14.8h5.2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></>,
  compass: <><circle cx="8" cy="8" r="6.4" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M11.6 4.4L9.4 9.4 4.4 11.6 6.6 6.6z" /></>,
  trophy: <><path d="M4.4 1.6h7.2v4.6a3.6 3.6 0 0 1-7.2 0z" /><path d="M4.4 3H1.8c0 2.6 1 4 3 4.2M11.6 3h2.6c0 2.6-1 4-3 4.2" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="M7.2 9.6h1.6v2.6h2.4v2.2H4.8v-2.2h2.4z" /></>,
  // works with a chimney
  plant: <><path d="M1.4 14.6V8.2l3.8 2.4V8.2L9 10.6V3.2h2.8v7.4h2.8v4z" /><path d="M10.2 1.8c.8-1 1.8-.4 2.6-.8" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity=".7" /></>,
  art: <><path d="M8 1.4c-4 0-6.8 2.8-6.8 6.4 0 3.8 3 6.8 6.4 6.8 1.4 0 1.8-.8 1.6-1.8-.3-1.3.4-2 1.6-2h1.6c1.6 0 2.4-1 2.4-2.6 0-3.8-3-6.8-6.8-6.8z" /><g fill="#2c1836"><circle cx="4.6" cy="7.4" r="1.1" /><circle cx="7" cy="4.4" r="1.1" /><circle cx="10.6" cy="5" r="1.1" /></g></>,
  horn: <><path d="M1.4 6.2h3.4L12 2.4v10.8L4.8 9.8H1.4z" /><path d="M3.4 10.4l1 4h2l-1-3.6M13.4 6a2.2 2.2 0 0 1 0 3.8" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></>,
  // a bridge over water: roads, water and power
  infra: <><path d="M.8 9.2h14.4v1.9H.8z" /><path d="M4 2.4h1.5v11.8H4zM10.5 2.4H12v11.8h-1.5z" /><path d="M.9 8.8C2.7 7.6 4 5.6 4.7 3c.9 3.3 2 4.7 3.3 4.7S10.4 6.3 11.3 3c.7 2.6 2 4.6 3.8 5.8" fill="none" stroke="currentColor" strokeWidth="1.1" /></>,
  book: <><path d="M1.4 2.8c2.4-.8 4.6-.6 6.6.8v10.6c-2-1.4-4.2-1.6-6.6-.8zM14.6 2.8c-2.4-.8-4.6-.6-6.6.8v10.6c2-1.4 4.2-1.6 6.6-.8z" /><path d="M8 3.8v10" stroke="#33251a" strokeWidth="1" /></>,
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

/** The signs the maps draw, as symbols: `<use href="#i-city">`. */
export const IconSymbols = () => <>{(['city', 'grain', 'iron', 'oil'] as const).map((n) => <symbol key={n} id={`i-${n}`} viewBox="0 0 16 16" fill="currentColor" style={{ color: C[n] }}>{P[n]}</symbol>)}</>;

export const iconColor = (n: IconName) => C[n];

/** A small ⓘ that explains on hover, focus or tap, in place of a paragraph of text. */
export function Info({ text }: { text: string }) {
  return <span className="infomark" tabIndex={0} role="note" aria-label={text} data-tip={text}>i</span>;
}
