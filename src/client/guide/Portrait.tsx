/** Elena, the chief of staff, drawn in the flat style of the emblem. */
import { useId } from 'react';

export function Portrait({ size = 40, className = '' }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg className={'elena ' + className} width={size} height={size} viewBox="0 0 96 96" aria-hidden>
      <defs>
        <linearGradient id={id + 'b'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3b5b8f" /><stop offset="1" stopColor="#1b2844" /></linearGradient>
        <linearGradient id={id + 'h'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5a3a34" /><stop offset="1" stopColor="#2d1c1c" /></linearGradient>
        <clipPath id={id + 'c'}><circle cx="48" cy="48" r="46" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="96" height="96" fill={`url(#${id}b)`} />
        <path d="M24 60V41c0-15 10-25 24-25s24 10 24 25v19c0 5-5 8-9 8H33c-4 0-9-3-9-8z" fill={`url(#${id}h)`} />
        <path d="M41 56h14v16H41z" fill="#e0a98c" />
        <path d="M10 98c2-19 14-25 27-28l11 9 11-9c13 3 25 9 27 28z" fill="#1d2536" />
        <path d="M37 70l11 10 11-10 4 3-11 17h-8L33 73z" fill="#eef2f8" />
        <path d="M33 72l-5 5 13 21h7zM63 72l5 5-13 21h-7z" fill="#2c3750" />
        <path d="M33 40c0-10 6-17 15-17s15 7 15 17c0 12-7 22-15 22S33 52 33 40z" fill="#f1c3a4" />
        <path d="M31 44c-1-14 5-23 17-23s18 9 17 23c-2-6-5-10-9-13-6 4-14 6-20 6-3 2-4 4-5 7z" fill={`url(#${id}h)`} />
        <path d="M38.5 42.5q3-1.6 6 0M51.5 42.5q3-1.6 6 0" fill="none" stroke="#4a2f29" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="41.6" cy="45.8" r="1.7" fill="#2a2030" /><circle cx="54.4" cy="45.8" r="1.7" fill="#2a2030" />
        <path d="M43.5 54.5q4.5 3 9 0" fill="none" stroke="#b45a4e" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M65 46v5q0 7-8 8" fill="none" stroke="#cfd8ea" strokeWidth="1.5" strokeLinecap="round" /><circle cx="56.4" cy="59" r="1.7" fill="#cfd8ea" />
        <path d="M66 80l3.5 2-3.5 2-3.5-2z" fill="#f0b429" />
      </g>
      <circle cx="48" cy="48" r="46" fill="none" stroke="#f0b429" strokeWidth="2.5" />
    </svg>
  );
}
