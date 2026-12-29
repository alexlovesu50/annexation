// A button for the solemn moments (taking office, opening the game): white marble with gilded letters, or black
// marble for the lesser choice. An ordinary button until its picture is ready, and wherever it cannot be drawn.
import { useLayoutEffect, useRef, type ButtonHTMLAttributes } from 'react';
import { getLang } from '../i18n';

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { children: string; black?: boolean };

export function Stone({ children, black = false, className = '', ...rest }: Props) {
  const button = useRef<HTMLButtonElement>(null), label = useRef<HTMLSpanElement>(null), picture = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    let gone = false, size = '', release = () => {}, watch: ResizeObserver | undefined;
    void import('./carve').then(async ({ carve, hold, letters }) => {
      const face = await letters(children), b = button.current, l = label.current;
      if (gone || !b || !l) return;
      release = hold();
      l.style.fontFamily = face ? `"${face}", serif` : '';
      const draw = () => {
        const now = `${b.offsetWidth}x${b.offsetHeight}`;
        if (gone || now === size || !b.offsetWidth) return;
        b.classList.add('cut');                    // the cut letters have their own size: measure with them on
        size = `${b.offsetWidth}x${b.offsetHeight}`;
        if (!carve(b, l, picture.current!, black)) b.classList.remove('cut');
      };
      draw(); watch = new ResizeObserver(draw); watch.observe(b);
    }).catch(() => { /* the plain button stays */ });
    return () => { gone = true; watch?.disconnect(); release(); };
  }, [children, black]);
  return (
    <button ref={button} {...rest} className={`stone ${black ? 'black' : 'primary'} ${className}`} data-notr>
      <canvas ref={picture} aria-hidden /><span ref={label} className={`st-${getLang()}`}>{children}</span>
    </button>
  );
}
