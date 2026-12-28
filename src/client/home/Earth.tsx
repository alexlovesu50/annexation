// The Earth at daybreak behind the home screen and the waiting room: the globe the game is played on, seen from orbit.
// Ready-made pictures (assets-src/home), one wide and one tall, so phones only show them.
const DIR = '/assets/home/earth-';

/** `strip`: only a band of it shows above the page on phones. */
export function Earth({ strip }: { strip?: boolean }) {
  return (
    <div className={'orbit' + (strip ? ' strip' : '')} aria-hidden>
      <picture>
        {!strip && <source media="(max-aspect-ratio: 1/1)" srcSet={`${DIR}tall.webp`} />}
        <img src={`${DIR}wide.webp`} alt="" decoding="async" draggable={false} />
      </picture>
    </div>
  );
}
