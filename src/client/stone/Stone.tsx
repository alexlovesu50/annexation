// A button for the solemn moments (taking office, opening the game): white marble with gilded letters, or black
// marble for the lesser choice. An ordinary button until its picture is ready, and wherever it cannot be drawn.
import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode, type RefObject } from 'react';
import { getLang } from '../i18n';

/** Draws `block` as marble with `label` cut in, again whenever its words or its size change. */
function useStone(block: RefObject<HTMLElement | null>, label: RefObject<HTMLElement | null>, picture: RefObject<HTMLCanvasElement | null>, words: string, black: boolean, fine: boolean) {
  useLayoutEffect(() => {
    let gone = false, size = '', release = () => {}, watch: ResizeObserver | undefined;
    void import('./carve').then(async ({ carve, hold, letters }) => {
      const script = words ? letters(words) : Promise.resolve('');
      let face = await Promise.race([script, new Promise<string>((r) => setTimeout(() => r(''), 2500))]);
      const b = block.current, l = label.current;
      if (gone || !b || !l) return;
      release = hold();
      l.style.fontFamily = face ? `"${face}", serif` : '';
      const draw = () => {
        const now = `${b.offsetWidth}x${b.offsetHeight}`;
        if (gone || now === size || !b.offsetWidth) return;
        b.classList.add('cut');                    // the cut letters have their own size: measure with them on
        size = `${b.offsetWidth}x${b.offsetHeight}`;
        if (!carve(b, l, picture.current!, black, fine)) b.classList.remove('cut');
      };
      draw(); watch = new ResizeObserver(draw); watch.observe(b);
      if (!words || face || !(face = await script) || gone) return;
      l.style.fontFamily = `"${face}", serif`; size = ''; draw();      // the letters came late: cut it again
    }).catch(() => { /* the plain button stays */ });
    return () => { gone = true; watch?.disconnect(); release(); };
  }, [words, black, fine]);
}

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { children: string; black?: boolean };

export function Stone({ children, black = false, className = '', ...rest }: Props) {
  const button = useRef<HTMLButtonElement>(null), label = useRef<HTMLSpanElement>(null), picture = useRef<HTMLCanvasElement>(null);
  useStone(button, label, picture, children, black, false);
  return (
    <button ref={button} {...rest} className={`stone ${black ? 'black' : 'primary'} ${className}`} data-notr>
      <canvas ref={picture} aria-hidden /><span ref={label} className={`st-${getLang()}`}>{children}</span>
    </button>
  );
}

/** The small sister for everything that is not a decision: a polished slab of black marble. */
export function Slab({ children, icon, className = '', ...rest }: Omit<Props, 'children' | 'black'> & { children?: string; icon?: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null), label = useRef<HTMLSpanElement>(null), picture = useRef<HTMLCanvasElement>(null);
  useStone(button, label, picture, children ?? '', true, true);
  return <button ref={button} {...rest} className={`small stone slab ${className}`} data-notr><canvas ref={picture} aria-hidden /><span ref={label}>{icon}{children}</span></button>;
}

/** A slab lying under a real drop-down list: the phone's own list still opens. */
export function SlabUnder({ words, children }: { words: string; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null), label = useRef<HTMLSpanElement>(null), picture = useRef<HTMLCanvasElement>(null);
  useStone(box, label, picture, words, true, true);
  return <span ref={box} className="stone slab slabunder" data-notr><canvas ref={picture} aria-hidden /><span ref={label} aria-hidden>{words}<svg viewBox="0 0 10 10" width={10} height={10} fill="none" stroke="currentColor"><path strokeWidth={1.7} d="M1.5 3.2L5 6.8L8.5 3.2" /></svg></span>{children}</span>;
}
