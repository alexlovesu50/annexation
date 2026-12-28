// The valley behind the home screen and the waiting room. Ready-made pictures (assets-src/home), so phones only show them:
// one wide and one tall, by day and in the evening, after the clock of whoever is playing.
const DIR = '/assets/home/';
const evening = () => { const h = new Date().getHours(); return h >= 17 || h < 6; };

/** `strip`: only a band of it shows above the page on phones. */
export function Valley({ strip }: { strip?: boolean }) {
  const name = `${DIR}valley-${evening() ? 'dusk' : 'day'}`;
  return (
    <div className={'valley' + (strip ? ' strip' : '')} aria-hidden>
      <picture>
        {!strip && <source media="(max-aspect-ratio: 1/1)" srcSet={`${name}-tall.webp`} />}
        <img src={`${name}.webp`} alt="" decoding="async" draggable={false} />
      </picture>
      {!strip && <div className="birds">{[0, 1, 2].map((i) => <svg key={i} viewBox="0 0 24 10"><path d="M1 3C5 0 9 2 12 7C15 2 19 0 23 3C19 2.500 15 4.500 12 9C9 4.500 5 2.500 1 3Z" /></svg>)}</div>}
    </div>
  );
}
