// The Earth at daybreak behind the home screen and the waiting room: the globe the game is played on, seen from orbit.
// A ready-made picture (assets-src/home), one wide and one tall, shows at once; over it the globe itself turns slowly, and a
// hand can turn it (globe.ts).
import { useEffect, useRef } from 'react';
import { turn } from './globe';
const DIR = '/assets/home/earth-';

/** `strip`: only a band of it shows above the page on phones. */
export function Earth({ strip }: { strip?: boolean }) {
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => { const im = img.current, page = im?.closest<HTMLElement>('.home, .onearth'); if (im && page) return turn(im, page); }, []);
  return (
    <div className={'orbit' + (strip ? ' strip' : '')} aria-hidden>
      <picture>
        {!strip && <source media="(max-aspect-ratio: 1/1)" srcSet={`${DIR}tall.webp`} />}
        <img ref={img} src={`${DIR}wide.webp`} alt="" decoding="async" draggable={false} />
      </picture>
    </div>
  );
}
