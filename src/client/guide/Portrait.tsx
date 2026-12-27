/** The chief of staff the player chose, as a small painted bust. */
import { useId, type ReactNode } from 'react';
import type { AideId } from './aides';
import { useKept } from './state';

interface Look { skin: [string, string, string]; line: string; lip: [string, string]; iris: string; hair: [string, string, string]; brow: string; sky: [string, string]; jaw: 'soft' | 'square'; lid: number }
const LOOK: Record<AideId, Look> = {
  elena: { skin: ['#f8d3b8', '#ecb797', '#c98a6c'], line: '#9a5f49', lip: ['#b9584f', '#cf7468'], iris: '#5b7f8c', hair: ['#8a5a42', '#5b372b', '#331d18'], brow: '#5a3a2c', sky: ['#48699d', '#17233d'], jaw: 'soft', lid: 0 },
  amara: { skin: ['#a86b46', '#875033', '#55301f'], line: '#4a281a', lip: ['#7d3a35', '#a4544b'], iris: '#3a2216', hair: ['#3d2c27', '#211715', '#0f0a0a'], brow: '#1d1210', sky: ['#4c7d73', '#13302f'], jaw: 'soft', lid: 0 },
  minjun: { skin: ['#f6d5b3', '#e7b98f', '#bd8a63'], line: '#8d6144', lip: ['#b0665a', '#c98073'], iris: '#33241c', hair: ['#3b3a42', '#1b1b21', '#0b0b0f'], brow: '#1e1b1c', sky: ['#5d6d86', '#1b2433'], jaw: 'square', lid: 0.9 },
  karim: { skin: ['#dcab80', '#c08a5f', '#8b5b3b'], line: '#6d4128', lip: ['#96584a', '#ad6c5b'], iris: '#4b3320', hair: ['#5a5654', '#2f2b2b', '#171414'], brow: '#231b19', sky: ['#8a6f52', '#2f241b'], jaw: 'square', lid: 0.2 },
};
const FACE = {
  soft: 'M31.6 40C31 51.500 34.500 61 41.500 66.600C45.500 69.800 50.500 69.800 54.500 66.600C61.500 61 65 51.500 64.400 40C63.900 27.500 57 21 48 21S32.100 27.500 31.600 40Z',
  square: 'M31 40C30.700 50.500 32.600 58.800 37.600 64C42.200 69.600 53.800 69.600 58.400 64C63.400 58.800 65.300 50.500 65 40C64.500 27 57 20.500 48 20.500S31.500 27 31 40Z',
};

/** Hair behind the head, clothes, hair in front, and what each of them wears. */
function parts(who: AideId, u: (x: string) => string): { back: ReactNode; wear: ReactNode; front: ReactNode; extra: ReactNode } {
  const hair = u('h'), l = LOOK[who];
  switch (who) {
    case 'elena': return {
      back: <path d="M25.500 74C20 52 22 14 48 13.500C74 14 76 52 70.500 74C66 80 58 79 56 73H40C38 79 30 80 25.500 74Z" fill={hair} />,
      wear: <><path d="M7 98C9 81 21 75.500 36 72L48 82L60 72C75 75.500 87 81 89 98Z" fill="#26334f" /><path d="M36.500 70.500L48 84L59.500 70.500L64 74L52 98H44L32 74Z" fill="#f2f4f8" /><path d="M33 72L26 80L40 98H47.500ZM63 72L70 80L56 98H48.500Z" fill="#34446a" /><path d="M7 98C9 81 21 75.500 33 72L26 80L40 98Z" fill="#fff" opacity=".05" /></>,
      front: <><path d="M29.800 50C26 27 37 14.500 50 15C64 15.500 70 29 66.200 50C66 41 62 33.500 55 28.500C49 33.800 40 35.200 35.400 37.200C32 40 30.600 45 29.800 50Z" fill={hair} /><path d="M55 28.500C47 26 38 29 33 38M40 18.500C33 22.500 29.500 30 29.800 39M58 18.500C64.500 23 67.500 31 66.900 41" fill="none" stroke={l.hair[0]} strokeWidth="1" opacity=".75" strokeLinecap="round" /></>,
      extra: <><circle cx="31.600" cy="54" r="1.300" fill="#f3e2b0" /><circle cx="64.400" cy="54" r="1.300" fill="#f3e2b0" /></> };
    case 'amara': return {
      back: <><ellipse cx="48" cy="33" rx="28.500" ry="26" fill={hair} /><path d="M22 27q3-6 7-8M27 47q-6-6-6-13M69 19q5 4 6.500 10M75.500 38q-1 6-5 10M36 11.500q6-3 12-2.500M55 9.500q7 1 11 5" fill="none" stroke={l.hair[0]} strokeWidth="1.600" strokeLinecap="round" opacity=".8" /></>,
      wear: <><path d="M7 98C9 81 21 76 36.500 72.500L48 80L59.500 72.500C75 76 87 81 89 98Z" fill="#7c2f3a" /><path d="M36.500 71C40 79 56 79 59.500 71L64 74C60 86 36 86 32 74Z" fill="#e2b04e" /><path d="M35 77l4 4 4-3 5 4 5-4 4 3 4-4" fill="none" stroke="#7c2f3a" strokeWidth="1.300" /><path d="M7 98C9 81 21 76 33 73L30 98Z" fill="#fff" opacity=".06" /></>,
      front: <><path d="M30.600 45C28 31 35 21.500 48 21C61 21.500 68 31 65.400 45C64.500 36.500 60.500 30.500 48 30C35.500 30.500 31.500 36.500 30.600 45Z" fill={hair} /><path d="M34 31q2-4 6-5.500M43 24.500q5-1.500 9 0M57 26q4 2 5.500 6" fill="none" stroke={l.hair[0]} strokeWidth="1.400" strokeLinecap="round" opacity=".8" /></>,
      extra: <><path d="M31 54.500v6M65 54.500v6" stroke="#f0c45a" strokeWidth="1.700" strokeLinecap="round" /><circle cx="31" cy="62" r="1.900" fill="#f0c45a" /><circle cx="65" cy="62" r="1.900" fill="#f0c45a" /></> };
    case 'minjun': return {
      back: null,
      wear: <><path d="M5 98C7 81 20 75.500 36 72L48 81L60 72C76 75.500 89 81 91 98Z" fill="#1e2733" /><path d="M36.500 69.500L48 80L59.500 69.500L63 73.500L52 98H44L33 73.500Z" fill="#eef1f6" /><path d="M45.300 79.500H50.700L52 83L50.600 98H45.400L44 83Z" fill="#27496d" /><path d="M33.500 71.500L25.500 79L39 98H46ZM62.500 71.500L70.500 79L57 98H50Z" fill="#2c3848" /></>,
      front: <><path d="M29.600 45C26 25 36 13 50.500 13.500C64.500 14 70.500 26 66.400 45L64.700 44C64.600 37 63.200 32 60.500 28.800C54 31.500 44 30.500 38 25.800C34.500 30 31.900 36 31.300 44Z" fill={hair} /><path d="M38 25.800C42 20 49 17.500 57 18.500M33 29C34.500 22.500 39 18 45 16.500M61 28C62 25 62 23 60.500 21" fill="none" stroke={l.hair[0]} strokeWidth="1.100" opacity=".9" strokeLinecap="round" /></>,
      extra: <g fill="none" stroke="#20242c" strokeWidth="1.250"><rect x="34.700" y="39.700" width="11.600" height="8.800" rx="3.400" fill="#fff" fillOpacity=".08" /><rect x="49.700" y="39.700" width="11.600" height="8.800" rx="3.400" fill="#fff" fillOpacity=".08" /><path d="M46.300 43q1.700-1.200 3.400 0M34.700 42.600L31.200 42M61.300 42.600L64.800 42" /></g> };
    case 'karim': return {
      back: null,
      wear: <><path d="M4 98C6 80 19 75 35 71.500L48 80L61 71.500C77 75 90 80 92 98Z" fill="#3a4034" /><path d="M36 69.500L48 82L60 69.500L64 74L50 98H46L32 74Z" fill="#dfe3dc" /><path d="M33 71L24 79L40 98H47.300ZM63 71L72 79L56 98H48.700Z" fill="#4b5344" /><path d="M64.500 78.500l1 2 2.200.3-1.600 1.500.4 2.200-2-1-2 1 .4-2.200-1.600-1.500 2.200-.3z" fill="#d9b45a" /></>,
      front: <><path d="M30.500 47C31 57.500 32.700 61.500 37.200 65.500C42 70.800 54 70.800 58.800 65.500C63.300 61.500 65 57.500 65.500 47C64 52.500 61.500 55.500 58.300 56C55.500 54.300 51.500 54.400 48 55.500C44.500 54.400 40.500 54.300 37.700 56C34.500 55.500 32 52.500 30.500 47Z" fill={hair} /><path d="M39 65.500q1-3 .5-5M44 68.300v-3.500M48 69v-4M52 68.300v-3.500M57 65.500q-1-3-.5-5" fill="none" stroke="#a09a94" strokeWidth="1.100" opacity=".55" strokeLinecap="round" /><path d="M30.200 45C27.500 27 36 15.500 48.500 15.500S68.500 27 65.800 45L64.400 44.500C64.200 37 62.500 32 58.500 28.500C52 29.500 43.500 29.500 37.500 28.500C33.500 32 31.800 37 31.600 44.500Z" fill={hair} /><path d="M36 25q4-5 10-6M46 24.500q5-4.500 11-3.500M59 25q3 2 4.500 6" fill="none" stroke={l.hair[0]} strokeWidth="1.300" opacity=".9" strokeLinecap="round" /><path d="M31.300 37.500q-.6 4-.2 7M64.700 37.500q.6 4 .2 7" stroke="#b3aca5" strokeWidth="1.700" opacity=".7" strokeLinecap="round" /></>,
      extra: null };
  }
}

export function Portrait({ size = 40, className = '', who }: { size?: number; className?: string; who?: AideId }) {
  const id = useId().replace(/:/g, ''), kept = useKept(), w = who ?? kept.aide ?? 'elena', l = LOOK[w];
  const u = (x: string) => `url(#${id}${x})`, { back, wear, front, extra } = parts(w, u), dy = l.lid;
  const eye = (x: number) => (
    <g transform={`translate(${x} 44.200)`}>
      <path d={`M-4.200 .5Q-.3 ${-3.4 + dy} 4.200 .3Q.2 ${2.7 - dy * 0.5} -4.200 .5Z`} fill="#f7f3ee" />
      <circle cy={-0.2 + dy * 0.25} r="1.950" fill={l.iris} /><circle cy={-0.2 + dy * 0.25} r=".95" fill="#120d0c" /><circle cx=".75" cy="-.9" r=".5" fill="#fff" />
      <path d={`M-4.500 .7Q-.3 ${-3.7 + dy} 4.500 .4`} fill="none" stroke="#2a1b17" strokeWidth="1.150" strokeLinecap="round" />
    </g>);
  return (
    <svg className={'elena ' + className} width={size} height={size} viewBox="0 0 96 96" aria-hidden>
      <defs>
        <radialGradient id={id + 'b'} cx=".32" cy=".25" r=".95"><stop offset="0" stopColor={l.sky[0]} /><stop offset="1" stopColor={l.sky[1]} /></radialGradient>
        <linearGradient id={id + 'h'} x1=".15" y1="0" x2=".85" y2="1"><stop offset="0" stopColor={l.hair[0]} /><stop offset=".45" stopColor={l.hair[1]} /><stop offset="1" stopColor={l.hair[2]} /></linearGradient>
        <radialGradient id={id + 's'} cx=".36" cy=".34" r=".8"><stop offset="0" stopColor={l.skin[0]} /><stop offset=".55" stopColor={l.skin[1]} /><stop offset="1" stopColor={l.skin[2]} /></radialGradient>
        <linearGradient id={id + 'n'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={l.skin[2]} /><stop offset="1" stopColor={l.skin[1]} /></linearGradient>
        <clipPath id={id + 'c'}><circle cx="48" cy="48" r="46" /></clipPath>
      </defs>
      <g clipPath={u('c')}>
        <rect width="96" height="96" fill={u('b')} />
        {back}
        <path d="M39.500 58h17v13.500Q48 82 39.500 71.500Z" fill={u('n')} />
        {wear}
        <ellipse cx="31" cy="46.500" rx="2.700" ry="4.800" fill={l.skin[1]} /><ellipse cx="65" cy="46.500" rx="2.700" ry="4.800" fill={l.skin[2]} />
        <path d={FACE[l.jaw]} fill={u('s')} />
        <ellipse cx="38" cy="53" rx="4.200" ry="2.800" fill={l.lip[1]} opacity=".16" /><ellipse cx="58" cy="53" rx="4.200" ry="2.800" fill={l.lip[1]} opacity=".14" />
        {eye(40.6)}{eye(55.4)}
        <path d="M35.600 39.300Q40 36.300 45.200 38.600M50.800 38.600Q56 36.300 60.400 39.300" fill="none" stroke={l.brow} strokeWidth={l.jaw === 'square' ? 1.9 : 1.4} strokeLinecap="round" opacity=".92" />
        <path d="M49.300 43.500Q50.300 49.500 51.300 51.800Q50.500 53.800 48 53.900Q45.900 53.800 45.100 52.500" fill="none" stroke={l.line} strokeWidth="1" strokeLinecap="round" opacity=".6" />
        {front}
        <path d="M42.600 58.900Q46 58.200 48 58.900Q50 58.200 53.400 58.900Q48 61.600 42.600 58.900Z" fill={l.lip[0]} /><path d="M43 59.200Q48 64.600 53 59.200Q48 61.900 43 59.200Z" fill={l.lip[1]} />
        <path d="M42.500 59q-.8-.2-1.100-.9M53.500 59q.8-.2 1.100-.9" fill="none" stroke={l.line} strokeWidth=".8" strokeLinecap="round" opacity=".7" />
        {extra}
      </g>
      <circle cx="48" cy="48" r="46" fill="none" stroke="#d9a53a" strokeWidth="2.200" />
    </svg>
  );
}
