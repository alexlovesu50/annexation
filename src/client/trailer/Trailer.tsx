/** What the game is, in three quarters of a minute: the game's own globe and battlefield, a camera that moves by itself and
 *  a line of text at a time. Time passes only while the picture is drawn, so nothing is missed in a hidden tab; a tap goes on. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Conditions } from '../../shared/wego/conditions';
import { WegoBattle } from '../WegoBattle';
import { useBack } from '../back';
import type { FieldScene } from '../fieldScene';
import { GlobeView } from '../globe/GlobeView';
import { freezeMap } from '../globe/pace';
import type { GlobeScene } from '../globe/scene';
import { S } from '../guide/chapters';
import { say, type M } from '../guide/say';
import { H } from '../home/text';
import { Emblem } from '../Intro';
import { Odo } from '../motion';
import { setScene } from '../music';
import { Slab, Stone } from '../stone/Stone';
import { Icon } from '../ui-icons';
import { T } from './text';
import { HOME, RIVAL, makeBattle, makeWorld, type Step } from './world';

type Shot = 'dawn' | 'land' | 'build' | 'talk' | 'war' | 'strike' | 'heal' | 'end';
/** How long each part takes, in seconds, and what changes in the world while it runs. */
const SHOTS: { id: Shot; sec: number; say: M; sub?: M; world: [number, Step][] }[] = [
  { id: 'dawn', sec: 4.6, say: T.dawn, sub: T.dawn2, world: [[0, 'dawn']] },
  { id: 'land', sec: 5, say: T.land, world: [[0, 'dawn']] },
  { id: 'build', sec: 6.4, say: T.build, world: [[0.4, 'town'], [2.2, 'growth'], [4, 'city']] },
  { id: 'talk', sec: 7, say: T.talk, world: [[0, 'city'], [5.2, 'army']] },
  { id: 'war', sec: 8.6, say: T.war, world: [[0, 'army']] },
  { id: 'strike', sec: 7.6, say: T.strike, world: [[0.5, 'launch'], [6, 'ruin']] },
  { id: 'heal', sec: 7.4, say: T.heal, world: [[0, 'ruin'], [1.6, 'mend1'], [2.9, 'mend2'], [4.2, 'mend3'], [5.5, 'mend4']] },
  { id: 'end', sec: 3, say: T.end, world: [[0, 'mend4']] },
];
const FAIR: Conditions = { hour: 15, sky: 'clear', lat: 46 }, NONE = new Set<number>(), TALK: [number, 'p1' | 'p2', M][] = [[0.7, 'p2', T.t1], [2.5, 'p1', T.t2], [4, 'p2', T.t3]];
const FIGURES: Partial<Record<Step, [number, number, number]>> = { dawn: [40, 8, 2], town: [64, 15, 5], growth: [118, 31, 9] };

export function Trailer({ onDone }: { onDone: (start: boolean) => void }) {
  const [i, setI] = useState(0), [t, setT] = useState(0), shot = SHOTS[i], last = i === SHOTS.length - 1;
  const world = useMemo(() => makeWorld([say(T.me), say(T.other)]), []), film = useMemo(makeBattle, []);
  const step = shot.world.reduce<Step>((a, [from, k]) => (t >= from ? k : a), i ? SHOTS[i - 1].world.at(-1)![1] : 'dawn'), s = world[step];
  const globe = useRef<GlobeScene | null>(null), field = useRef<FieldScene | null>(null), [ready, setReady] = useState(false), [fought, setFought] = useState(0);
  const go = useCallback((k: number) => { at.current = 0; setT(0); setI(Math.min(SHOTS.length - 1, k)); }, []);
  const at = useRef(0), now = useRef({ i, ready }); now.current = { i, ready };
  const [battle, setBattle] = useState(false);   // the battlefield stands and is being filmed
  useEffect(() => { if (shot.id !== 'war') { setBattle(false); field.current = null; } setFought(0); }, [shot.id]);

  // the clock: it waits for the title of the app, for the globe and for the battlefield
  useEffect(() => {
    let raf = 0, was = performance.now(), held = 0;
    const tick = (ms: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (ms - was) / 1000), { i: k, ready: open } = now.current; was = ms;
      if (document.querySelector('.intro')) return;
      const stuck = (SHOTS[k].id === 'dawn' && at.current > SHOTS[k].sec - 0.2 && !open) || (SHOTS[k].id === 'war' && at.current > 0.9 && !field.current);
      held = stuck ? held + dt : 0;
      if (stuck && held < 25) return;
      at.current += dt;
      const f = field.current;
      if (f && SHOTS[k].id === 'war') {   // round the fight, slowly nearer
        const q = Math.min(1, at.current / SHOTS[k].sec), a = Math.PI * (0.62 + q * 0.34), r = 2.9 - q * 0.9, tall = f.camera.aspect < 1 ? 1.1 : 1;
        const c = f.toWorld(...film.middle); f.controls.target.copy(c); f.camera.position.set(c.x + Math.cos(a) * r * tall, c.y + (1.15 - q * 0.45) * tall, c.z + Math.sin(a) * r * tall);
      }
      if (at.current >= SHOTS[k].sec && k < SHOTS.length - 1) { go(k + 1); return; }
      setT(Math.floor(at.current * 10) / 10);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [go, film]);

  // the songs of the game: one for peace, one for war
  const fighting = shot.id === 'war' || shot.id === 'strike';
  useEffect(() => { setScene(fighting ? 'battle' : 'home'); }, [fighting]);
  useEffect(() => () => setScene('home'), []);
  // one picture at a time: the globe rests while the battlefield covers it
  useEffect(() => { if (battle) return freezeMap(); }, [battle]);

  // the camera over the globe
  useEffect(() => {
    const g = globe.current; if (!g) return;
    if (shot.id === 'dawn') g.glide(HOME, 3.1, 9);
    if (shot.id === 'land') g.glide(HOME, 1.2, 5, { lean: 0.35, town: 'p1' });
    if (shot.id === 'build') g.glide(HOME, 1.062, 6, { lean: 0.98, turn: 0.5, town: 'p1' });
    if (shot.id === 'talk') g.glide(RIVAL, 1.085, 5, { lean: 0.92, turn: 0.35, town: 'p2' });
    if (shot.id === 'strike') { g.glide(HOME, 1.1, 0.01, { lean: 0.95, turn: 0.95, town: 'p1' }); setTimeout(() => { if (globe.current === g) g.glide(HOME, 1.075, 6.5, { lean: 0.98, turn: 0.7, town: 'p1' }); }, 120); }
    if (shot.id === 'heal') g.glide(HOME, 1.058, 7, { lean: 1, turn: 0.45, town: 'p1' });
    if (shot.id === 'end') g.glide(HOME, 3.3, 8);
  }, [shot.id, ready]);

  const close = () => onDone(false), next = () => { if (!last) go(i + 1); };
  useBack(true, close);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight' || e.key === ' ') next(); else if (e.key === 'ArrowLeft') go(Math.max(0, i - 1)); else return; e.preventDefault(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  const see = useCallback((f: FieldScene) => {
    f.controls.enabled = false;
    const drawn = () => { if (f.renderer.info.render.frame > 2) { field.current = f; setBattle(true); } else if (f.renderer.domElement.isConnected) setTimeout(drawn, 60); };
    setTimeout(drawn, 60);
  }, []);
  const [dev, grain, towns] = FIGURES[step] ?? [206, 58, 14];
  const rounds = film.rounds, k = Math.min(fought, rounds.length - 1);
  return createPortal(
    <div className={'trailer at-' + shot.id} role="dialog" aria-modal aria-label={say(T.what)} data-notr onClick={next}>
      {i < 2 && <div className="tr-sky" />}
      <div className={'tr-globe' + (ready && i > 0 && shot.id !== 'war' ? ' on' : '')}>
        <GlobeView s={s} me="" selected={null} highlight={NONE} attackable={NONE} mode="political" onTile={() => {}} stage={(g) => { globe.current = g; setReady(true); }} />
      </div>
      {shot.id === 'war' && <div className={'tr-field' + (battle ? ' on' : '')}>
        <WegoBattle s={world.army} b={{ ...film.b, wego: rounds[k] }} me="" filmed={FAIR}
          film={{ i: k, n: rounds.length, first: 2, ground: true, running: true, go: () => {}, run: () => {}, ended: () => setFought((n) => n + 1), me: '', see, speed: 1.6 }} />
      </div>}
      <div className="tr-shade" />
      {shot.id === 'build' && <div className="tr-figures">{([['city', towns], ['dev', dev], ['grain', grain]] as const).map(([n, v]) => <span key={n}><Icon n={n} size={20} /><b><Odo value={v} /></b></span>)}</div>}
      {shot.id === 'talk' && <div className="tr-talk">{TALK.filter(([from]) => t >= from).map(([from, who, m]) => { const p = s.players.find((x) => x.id === who)!; return <p key={from} className={who === 'p1' ? 'mine' : ''}><b style={{ color: `color-mix(in srgb, ${p.color} 55%, #fff)` }}>{p.name}</b>{say(m)}</p>; })}</div>}
      {last ? <div className="tr-end">
        <Emblem size={74} /><h2>ANNEXATION</h2><p>{say(shot.say)}</p><small>{say(T.end2)}</small>
        <Stone onClick={(e) => { e.stopPropagation(); onDone(true); }}>{say(H.office)}</Stone>
        <button type="button" className="linkish" onClick={(e) => { e.stopPropagation(); go(0); }}>{say(T.again)}</button>
      </div> : <div className="tr-say" key={shot.id}><h2>{say(shot.say)}</h2>{shot.sub && <p>{say(shot.sub)}</p>}</div>}
      <Slab className="tr-close" onClick={(e) => { e.stopPropagation(); close(); }}>{say(last ? S.close : S.skip)}</Slab>
      {!last && <div className="tr-line" aria-hidden>{SHOTS.slice(0, -1).map((x, n) => <i key={x.id}><b style={{ transform: `scaleX(${n < i ? 1 : n > i ? 0 : Math.min(1, t / x.sec)})` }} /></i>)}</div>}
    </div>, document.body);
}
