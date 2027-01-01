// Things cut out of stone. Stone: a button for the solemn moments (taking office, opening the game), white marble with
// gilded letters, or black for the lesser choice. Slab: a small polished one. Ruby is the way out, back to the lobby.
// Carved: a slab with an inscription, no button. Each rises into view once its picture is ready; the plain one is seen only
// where no picture can be drawn. The state stands in data- attributes, which React leaves alone when a class changes.
import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode, type RefObject } from 'react';
import { getLang } from '../i18n';
import type { Cut } from './carve';

// the workshop is fetched early, so that the first button need not wait for it
if (typeof window !== 'undefined') setTimeout(() => void import('./carve').catch(() => { /* asked for again when needed */ }), 0);

/** Draws `block` as stone with `label` cut in, again whenever its words or its size change. `own`: words a player wrote. */
function useStone(block: RefObject<HTMLElement | null>, label: RefObject<HTMLElement | null>, picture: RefObject<HTMLCanvasElement | null>, words: string, cut: Cut, own = '') {
  const { tone, fine, large, cracked } = cut;
  useLayoutEffect(() => {
    let gone = false, size = '', release = () => {}, watch: ResizeObserver | undefined, again = 0, tries = 0, seen = () => {};
    const plain = (b = block.current) => { if (b && !gone && b.dataset.cut === undefined) b.dataset.plain = ''; }, late = window.setTimeout(plain, 6000);
    void import('./carve').then(async ({ carve, hold, letters, ownLetters, there }) => {
      const script = Promise.all([words ? letters(words) : '', own ? ownLetters(own) : '']).then(([a, b]) => ((words && !a) || (own && !b) ? '' : [a, b].filter(Boolean).join(', ')));
      let face = await Promise.race([script, new Promise<string>((r) => setTimeout(() => r(''), 2500))]);
      const b = block.current, l = label.current;
      if (gone || !b || !l) return;
      release = hold();
      l.style.fontFamily = face && `${face}, serif`;
      const draw = () => {
        const now = `${b.offsetWidth}x${b.offsetHeight}`;
        if (gone || now === size || !b.offsetWidth) return;
        delete b.dataset.plain;                    // the cut letters have their own size: measure with them on
        size = `${b.offsetWidth}x${b.offsetHeight}`;
        if (carve(b, l, picture.current!, { tone, fine, large, cracked })) { b.dataset.cut = ''; tries = 0; return; }
        // the graphics card may only be busy, or have been taken away for a moment: try twice more
        if (tries++ < 2) { clearTimeout(again); again = window.setTimeout(() => { size = ''; draw(); }, tries * 700); if (tries === 1) return; }
        delete b.dataset.cut; plain(b);
      };
      draw(); watch = new ResizeObserver(draw); watch.observe(b);
      // a phone that had the app in the background may come back with the pictures wiped
      seen = () => { if (!document.hidden && b.dataset.cut !== undefined && !there(picture.current)) { size = ''; draw(); } };
      document.addEventListener('visibilitychange', seen); window.addEventListener('pageshow', seen);
      if (!(words || own) || face || !(face = await script) || gone) return;
      l.style.fontFamily = `${face}, serif`; size = ''; draw();      // the letters came late: cut it again
    }).catch(() => plain());
    return () => { gone = true; clearTimeout(late); clearTimeout(again); document.removeEventListener('visibilitychange', seen); window.removeEventListener('pageshow', seen); watch?.disconnect(); release(); };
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
