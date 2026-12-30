// Things cut out of stone. Stone: a button for the solemn moments (taking office, opening the game), white marble with
// gilded letters, or black for the lesser choice. Slab: a small polished one. Ruby is the way out, back to the lobby.
// Carved: a slab with an inscription, no button. Each is plain until its picture is ready, and wherever it cannot be drawn.
import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode, type RefObject } from 'react';
import { getLang } from '../i18n';
import type { Cut } from './carve';

/** Draws `block` as stone with `label` cut in, again whenever its words or its size change. `own`: words a player wrote. */
function useStone(block: RefObject<HTMLElement | null>, label: RefObject<HTMLElement | null>, picture: RefObject<HTMLCanvasElement | null>, words: string, cut: Cut, own = '') {
  const { tone, fine, large, cracked } = cut;
  useLayoutEffect(() => {
    let gone = false, size = '', release = () => {}, watch: ResizeObserver | undefined;
    void import('./carve').then(async ({ carve, hold, letters, ownLetters }) => {
      const script = Promise.all([words ? letters(words) : '', own ? ownLetters(own) : '']).then(([a, b]) => ((words && !a) || (own && !b) ? '' : [a, b].filter(Boolean).join(', ')));
      let face = await Promise.race([script, new Promise<string>((r) => setTimeout(() => r(''), 2500))]);
      const b = block.current, l = label.current;
      if (gone || !b || !l) return;
      release = hold();
      l.style.fontFamily = face && `${face}, serif`;
      const draw = () => {
        const now = `${b.offsetWidth}x${b.offsetHeight}`;
        if (gone || now === size || !b.offsetWidth) return;
        b.classList.add('cut');                    // the cut letters have their own size: measure with them on
        size = `${b.offsetWidth}x${b.offsetHeight}`;
        if (!carve(b, l, picture.current!, { tone, fine, large, cracked })) b.classList.remove('cut');
      };
      draw(); watch = new ResizeObserver(draw); watch.observe(b);
      if (!(words || own) || face || !(face = await script) || gone) return;
      l.style.fontFamily = `${face}, serif`; size = ''; draw();      // the letters came late: cut it again
    }).catch(() => { /* the plain one stays */ });
    return () => { gone = true; watch?.disconnect(); release(); };
  }, [words, own, tone, fine, large, cracked]);
}

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { children: string; black?: boolean; ruby?: boolean };

export function Stone({ children, black, ruby, className = '', ...rest }: Props) {
  const button = useRef<HTMLButtonElement>(null), label = useRef<HTMLSpanElement>(null), picture = useRef<HTMLCanvasElement>(null);
  useStone(button, label, picture, children, { tone: ruby ? 'ruby' : black ? 'black' : 'white' });
  return (
    <button ref={button} {...rest} className={`stone ${ruby ? 'ruby' : black ? 'black' : 'primary'} ${className}`} data-notr>
      <canvas ref={picture} aria-hidden /><span ref={label} className={`st-${getLang()}`}>{children}</span>
    </button>
  );
}

/** The small sister for everything that is not a decision: a polished slab of black marble, or of ruby for leaving. */
export function Slab({ children, icon, ruby, className = '', ...rest }: Omit<Props, 'children' | 'black'> & { children?: string; icon?: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null), label = useRef<HTMLSpanElement>(null), picture = useRef<HTMLCanvasElement>(null);
  useStone(button, label, picture, children ?? '', { tone: ruby ? 'ruby' : 'black', fine: true });
  return <button ref={button} {...rest} className={`small stone slab ${ruby ? 'ruby ' : ''}${className}`} data-notr><canvas ref={picture} aria-hidden /><span ref={label}>{icon}{children && <span className="lbl">{children}</span>}</span></button>;
}

/** An inscription. `words` and `own` are the text in it (`own`: what a player wrote); .st-keep lies on the stone uncut. */
export function Carved({ words, own, cut, className = '', children }: { words: string; own?: string; cut: Cut; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), label = useRef<HTMLDivElement>(null), picture = useRef<HTMLCanvasElement>(null);
  useStone(box, label, picture, words, cut, own);
  return <div ref={box} className={`stone carved ${cut.tone} ${className}`} data-notr><canvas ref={picture} aria-hidden /><div ref={label}>{children}</div></div>;
}

/** A slab lying under a real drop-down list: the phone's own list still opens. */
export function SlabUnder({ words, children }: { words: string; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null), label = useRef<HTMLSpanElement>(null), picture = useRef<HTMLCanvasElement>(null);
  useStone(box, label, picture, words, { tone: 'black', fine: true });
  return <span ref={box} className="stone slab slabunder" data-notr><canvas ref={picture} aria-hidden /><span ref={label} aria-hidden>{words}<svg viewBox="0 0 10 10" width={10} height={10} fill="none" stroke="currentColor"><path strokeWidth={1.7} d="M1.5 3.2L5 6.8L8.5 3.2" /></svg></span>{children}</span>;
}
