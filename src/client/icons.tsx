// Unit silhouettes (24x24, white on the owner's colour). Rendered once as <symbol>s, used everywhere via <use>.
import { IconSymbols } from './ui-icons';
import type { UnitType } from '../shared/types';

const SHAPES: Record<UnitType, JSX.Element> = {
  // soldier with rifle
  infantry: (
    <g>
      <circle cx="11" cy="4.5" r="2.6" />
      <path d="M7.5 9.2c0-1.1.9-2 2-2h3c1.1 0 2 .9 2 2v5.3h-1.6V22h-2.2v-5.6h-.4V22H8.1v-7.5H7.5z" />
      <path d="M15.6 6.2l1.3-.4 2.4 9.5-1.3.3z" />
    </g>
  ),
  // wheeled APC
  mech: (
    <g>
      <path d="M2.5 15.5V11l3-3h9.5l4 3h2.5v4.5z" />
      <rect x="9" y="5.5" width="5" height="2.5" rx=".5" />
      <circle cx="6" cy="17.6" r="2.2" /><circle cx="12" cy="17.6" r="2.2" /><circle cx="18" cy="17.6" r="2.2" />
    </g>
  ),
  // turret + long barrel + tracks
  tank: (
    <g>
      <path d="M7 8.5h7.5l1.5 2.8H6z" />
      <rect x="15" y="9" width="8" height="1.5" rx=".6" />
      <path d="M2.5 12.2h18l-1.6 3H4.1z" />
      <rect x="2.5" y="15.5" width="18" height="4.5" rx="2.25" />
    </g>
  ),
  // field gun: angled barrel, shield, wheel
  artillery: (
    <g>
      <path d="M5 13.5l14.5-8 1 1.7-14 8.6z" />
      <path d="M6.5 11h5v5h-5z" />
      <circle cx="9" cy="17.5" r="3.6" fill="none" stroke="#fff" strokeWidth="1.8" />
      <path d="M2 21l6-4.3 1 1.3-5.8 4z" />
    </g>
  ),
  // general's star
  general: <path d="M12 2.2l2.9 6.2 6.8.8-5 4.6 1.4 6.7L12 17.1l-6.1 3.4 1.4-6.7-5-4.6 6.8-.8z" />,
  // slim hull, small superstructure, one gun
  destroyer: (
    <g>
      <path d="M1 14h22l-3 4.5H4z" />
      <path d="M9 10h5v4H9z" /><rect x="11" y="7" width="1.4" height="3" />
      <path d="M15.5 12.4h3.5v1.6h-3.5z" /><rect x="18.5" y="12.8" width="3.3" height=".9" />
    </g>
  ),
  // longer hull, two turrets, mast
  cruiser: (
    <g>
      <path d="M.8 13.8h22.4l-2.8 4.7H3.6z" />
      <path d="M8.5 9.5h6v4.3h-6z" /><rect x="11" y="5.5" width="1.3" height="4" />
      <path d="M3.5 12h3.4v1.8H3.5zM16.3 12h3.4v1.8h-3.4z" />
      <rect x="1" y="12.4" width="2.6" height=".8" /><rect x="19.6" y="12.4" width="3" height=".8" />
    </g>
  ),
  // big hull, three heavy turrets, tall tower
  battleship: (
    <g>
      <path d="M.5 13.5h23l-2.6 5.5H3.1z" />
      <path d="M8.5 7h6.5v6.5H8.5z" /><path d="M10 4h3.5v3H10z" /><rect x="11.2" y="1.5" width="1.2" height="2.6" />
      <path d="M2.5 11.3h4.4v2.2H2.5zM16.8 11.3h4.4v2.2h-4.4zM16.8 9.2h3.6v2.1h-3.6z" />
      <rect x=".4" y="11.8" width="2.4" height="1" /><rect x="21" y="11.8" width="2.8" height="1" />
    </g>
  ),
  // flat deck with island
  carrier: (
    <g>
      <path d="M.5 12.5h23v2.2h-1.5l-2.2 3.8H4.2L2 14.7H.5z" />
      <path d="M15 7.5h3.5v5H15z" /><rect x="16.3" y="4.8" width="1" height="2.8" />
      <rect x="3" y="11.6" width="10" height=".6" fill="#000" opacity=".35" />
    </g>
  ),
  // cigar hull + sail
  submarine: (
    <g>
      <path d="M2 15c0-2 2.5-3.2 6-3.2h9.5c3 0 5 1.4 5 3.2s-2 3.2-5 3.2H8c-3.5 0-6-1.2-6-3.2z" />
      <path d="M10 8.5h4l.8 3.4H9.3z" /><rect x="11.3" y="5.5" width="1" height="3.2" />
      <path d="M1 13.6l2 1.4-2 1.4z" />
    </g>
  ),
  // hull with cargo boxes
  transport: (
    <g>
      <path d="M1 14h22l-3.2 4.8H4.2z" />
      <rect x="3" y="9.5" width="4.4" height="4" /><rect x="8" y="9.5" width="4.4" height="4" /><rect x="5.5" y="5.4" width="4.4" height="4" />
      <path d="M15 8h4.5v6H15z" /><rect x="16.6" y="5" width="1.3" height="3" />
    </g>
  ),
  // jet fighter, top view
  fighter: (
    <path d="M12 1.5c.9 0 1.4 1.4 1.4 3.4v4.4l7.6 5.4v2l-7.6-2.4v4l2.4 1.9v1.6l-3.8-1-3.8 1v-1.6l2.4-1.9v-4L3 16.7v-2l7.6-5.4V4.9c0-2 .5-3.4 1.4-3.4z" />
  ),
  // heavy bomber, wide straight wings, four engines
  bomber: (
    <g>
      <path d="M11 1.5h2l.6 4v3.3l9.4 2.6v2.2l-9.4-1v5.2l3.2 2v1.6l-4.8-.8-4.8.8v-1.6l3.2-2v-5.2l-9.4 1v-2.2l9.4-2.6V5.5z" />
      <rect x="3.6" y="9.8" width="1.6" height="3" rx=".6" /><rect x="7" y="8.9" width="1.6" height="3" rx=".6" />
      <rect x="15.4" y="8.9" width="1.6" height="3" rx=".6" /><rect x="18.8" y="9.8" width="1.6" height="3" rx=".6" />
    </g>
  ),
  // missile launcher on a truck, missiles angled up
  sam: (
    <g>
      <rect x="2" y="15" width="16" height="3.5" rx="1" />
      <circle cx="5.5" cy="19.6" r="1.8" /><circle cx="14.5" cy="19.6" r="1.8" />
      <path d="M7 14.5l9.5-9 1.4 1.4-9.5 9z" /><path d="M9.5 14.5l9.5-9 1.4 1.4-9.5 9z" />
      <path d="M17 4.8l2.8-1.3-1.3 2.8z" /><path d="M19.5 4.8l2.8-1.3-1.3 2.8z" />
    </g>
  ),
  // twin-barrel flak gun on tracks
  aaa: (
    <g>
      <rect x="3" y="15.5" width="18" height="4.5" rx="2.2" />
      <path d="M7 15.5v-3.5h8v3.5z" />
      <path d="M12 12.5l6.5-8 1.2 1-6.5 8z" /><path d="M10 12l6.5-8 1.2 1-6.5 8z" />
    </g>
  ),
};

/** Hidden sprite sheet; mount once near the app root. */
export function UnitSymbols() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <defs>
        {(Object.keys(SHAPES) as UnitType[]).map((t) => (
          <symbol key={t} id={`u-${t}`} viewBox="0 0 24 24" fill="#fff">{SHAPES[t]}</symbol>
        ))}
        <IconSymbols />
      </defs>
    </svg>
  );
}

/** Standalone HTML icon (for panels, battle board). */
export function UnitIcon({ type, size = 18, color, title }: { type: UnitType; size?: number; color?: string; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ flex: 'none', display: 'inline-block', verticalAlign: 'middle' }}>
      {title && <title>{title}</title>}
      {color && <rect x="0" y="0" width="24" height="24" rx="5" fill={color} stroke="rgba(0,0,0,.5)" />}
      <use href={`#u-${type}`} x={color ? 3 : 0} y={color ? 3 : 0} width={color ? 18 : 24} height={color ? 18 : 24}
        style={color ? undefined : { fill: 'currentColor' }} />
    </svg>
  );
}
