/** What the game is, in a minute: the game's own globe and battlefield, a camera that moves by itself and
 *  a line of text at a time. Time passes only while the picture is drawn, so nothing is missed in a hidden tab; a tap goes on. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Conditions } from '../../shared/wego/conditions';
import { WegoBattle } from '../WegoBattle';
import { useBack } from '../back';
import type { FieldScene } from '../fieldScene';
import { GlobeView } from '../globe/GlobeView';
import { freezeMap } from '../globe/pace';
import { DAY, type GlobeScene } from '../globe/scene';
import { S } from '../guide/chapters';
import { say, type M } from '../guide/say';
import { H } from '../home/text';
import { Emblem } from '../Intro';
import { t as tr } from '../i18n';
import { soundtrack, type Soundtrack } from '../music';
import { Slab, Stone } from '../stone/Stone';
import type { IconName } from '../ui-icons';
import { Icon } from '../ui-icons';
import { Figures, Front, Learnt, Rate, Speech, Spy, Treaty, Ways } from './Desk';
import { CUT, HIT, SHOTS_AT, SIGN, SKIP, begins, type Shot } from './cut';
import { T } from './text';
import { FIRST, HOME, OLD, RIVAL, makeBattle, volley, makeWorld, type Step } from './world';

type Desk = [IconName, string];   // the tab it is done in, as the game calls it
/** What is said in each part, and what changes in the world while it runs; how long it takes is in cut.ts. */
const PARTS: { id: Shot; tab?: Desk; say?: M; world: [number, Step][] }[] = [
  { id: 'promise', say: T.promise, world: [[0, 'gone']] },
  { id: 'fire', world: [[0, 'gone']] },
  { id: 'winter', say: T.winter, world: [[0, 'gone']] },
  { id: 'speech', tab: ['nation', 'Nation'], say: T.speech, world: [[0, 'gone'], [1, 'city'], [2.2, 'art3'], [3.4, 'dawn']] },   // somebody to believe in; the hall hides the globe, time to make the towns to come
  { id: 'dawn', say: T.dawn, world: [[0, 'dawn']] },
  { id: 'build', tab: ['order', 'Command'], say: T.build, world: [[1, 'town'], [2.3, 'growth'], [3.7, 'city']] },
  { id: 'rate', tab: ['dev', 'Economy'], say: T.rate, world: [[0, 'city']] },
  { id: 'culture', tab: ['nation', 'Nation'], say: T.culture, world: [[0, 'city'], [0.5, 'art1'], [1.4, 'art2'], [2.3, 'art3']] },
  { id: 'science', tab: ['science', 'Research & development'], say: T.science, world: [[0, 'art3'], [0.3, 'orbit1'], [1.6, 'orbit2']] },
  { id: 'spy', tab: ['eye', 'Intel'], say: T.spy, world: [[0, 'city']] },
  { id: 'talk', tab: ['globe', 'Foreign Affairs'], say: T.talk, world: [[0, 'city']] },   // signed last of all: the next page tears it up
  { id: 'news', tab: ['chat', 'News'], say: T.news, world: [[0, 'army']] },
  { id: 'war', tab: ['shield', 'Military'], say: T.war, world: [[0, 'army']] },
  { id: 'again', say: T.strike, world: [[0.3, 'launch']] },   // seen just as the first one was
  { id: 'strike', say: T.strike, world: [[0, 'launch'], [HIT, 'ruin']] },
  { id: 'heal', say: T.heal, world: [[0, 'ruin'], [1, 'mend1'], [2, 'mend2'], [3, 'mend3'], [4, 'mend4']] },
  { id: 'ways', say: T.ways, world: [[0, 'mend4']] },
  { id: 'end', say: T.end, world: [[0, 'mend4']] },
];
const SHOTS = CUT.map(([id, sec]) => ({ ...PARTS.find((x) => x.id === id)!, sec }));
const LENGTH = SHOTS.slice(0, -1).reduce((n, x) => n + x.sec, 0), BEFORE = SHOTS.map((_, i) => SHOTS.slice(0, i).reduce((n, x) => n + x.sec, 0));
const DAWN = SHOTS.findIndex((x) => x.id === 'dawn');
const FAIR: Conditions = { hour: 15, sky: 'clear', lat: 46 }, NONE = new Set<number>(), BOTH = [RIVAL, 30], TALK: [number, 'p1' | 'p2', M][] = [[0.3, 'p2', T.t1], [1.7, 'p1', T.t2]];

export function Trailer({ onDone }: { onDone: (start: boolean) => void }) {
  const [i, setI] = useState(0), [t, setT] = useState(0), shot = SHOTS[i], last = i === SHOTS.length - 1;
  const world = useMemo(() => makeWorld([say(T.me), say(T.other)]), []), film = useMemo(makeBattle, []);
  const step = shot.world.reduce<Step>((a, [from, k]) => (t >= from ? k : a), i ? SHOTS[i - 1].world.at(-1)![1] : 'gone'), s = world[step];
  const globe = useRef<GlobeScene | null>(null), field = useRef<FieldScene | null>(null), [ready, setReady] = useState(false), [fought, setFought] = useState(0);
  const go = useCallback((k: number) => { at.current = 0; setT(0); setI(Math.min(SHOTS.length - 1, k)); }, []);
  const tape = useRef<Soundtrack | null>(null), at = useRef(0), now = useRef({ i, ready }); now.current = { i, ready };
  const house = useRef(false), seated = useCallback(() => { house.current = true; }, []);   // the hall is full and lit
  useEffect(() => { if (shot.id !== 'winter' && shot.id !== 'speech') house.current = false; }, [shot.id]);
  const [battle, setBattle] = useState(false);   // the battlefield stands and is being filmed
  useEffect(() => { if (shot.id !== 'war' && shot.id !== 'news') { setBattle(false); field.current = null; setFought(0); } }, [shot.id]);

  // the clock: it waits for the title of the app, for the globe and for the battlefield
  useEffect(() => {
    let raf = 0, was = performance.now(), held = 0;
    const tick = (ms: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.8, (ms - was) / 1000), { i: k, ready: open } = now.current; was = ms;
      if (document.querySelector('.intro')) return;
      const stuck = (k === 0 && at.current > 0.3 && !open) || (SHOTS[k].id === 'war' && at.current > 0.9 && !field.current) || (SHOTS[k].id === 'speech' && at.current > 0.1 && held < 8 && !house.current);
      held = stuck ? held + dt : 0;
      if (stuck && held < 25) return;
      at.current += dt; if (k || open) tape.current?.at(SKIP + begins(SHOTS[k].id) + at.current);
      const f = field.current;
      if (f && SHOTS[k].id === 'war') {   // round the fight, slowly nearer
        const q = Math.min(1, at.current / SHOTS[k].sec), a = Math.PI * (0.78 + q * 0.3), r = 2.9 - q * 0.9, tall = f.camera.aspect < 1 ? 1.1 : 1;
        const c = f.toWorld(...film.middle); f.controls.target.copy(c); f.camera.position.set(c.x + Math.cos(a) * r * tall, c.y + (1.15 - q * 0.45) * tall, c.z + Math.sin(a) * r * tall);
      }
      if (at.current >= SHOTS[k].sec && k < SHOTS.length - 1) { go(k + 1); return; }
      setT(Math.floor(at.current * 10) / 10);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [go, film]);

  // its own sound: the songs of the game and everything that bangs, claps and hammers, made to this cut; the shots of the fight are heard as they fall
  const field3d = shot.id === 'war';
  useEffect(() => { const s = tape.current = soundtrack('trailer', 91); return () => { s.stop(); tape.current = null; }; }, []);
  const fight = useRef(field3d); fight.current = field3d;
  const heard = useMemo(() => { const last = { gun: 0, rifle: 0, blast: 0 }; return (k: 'gun' | 'rifle' | 'blast', side: number) => { const ms = performance.now(); if (!fight.current || ms - last[k] < (k === 'gun' ? 260 : 340)) return; last[k] = ms; const [from, secs] = SHOTS_AT[k === 'gun' && Math.random() < 0.5 ? 'gun2' : k]; tape.current?.once(from, secs, k === 'blast' ? 0.5 : k === 'gun' ? 0.34 : 0.4, side * 0.7); }; }, []);
  // one picture at a time: the globe rests while the battlefield covers it
  useEffect(() => { if ((battle && field3d) || shot.id === 'speech') return freezeMap(); }, [battle, field3d, shot.id]);

  // the camera over the globe
  useEffect(() => {
    const g = globe.current; if (!g) return;
    const at = (x: Shot, f: () => void) => { if (shot.id === x) f(); };
    // the last night of the old world, and the same view ten years later
    const wide = () => { g.glide(HOME, 1.56, 0, { lean: 0.3, turn: -0.3, to: BOTH }); g.glide(HOME, 1.49, 4.5, { lean: 0.36, turn: -0.2, to: BOTH }); };
    at('promise', () => { g.calm(); g.mood({ night: 0.94, lamps: 4.5, ash: 0 }, 0); g.setRelics(OLD); wide(); g.salvo([FIRST]); });
    at('fire', () => { g.mood({ night: 0.9, lamps: 3, ash: 0.1 }, 3); g.glide(HOME, 2.7, 3.2, { lean: 0.1 }); g.salvo(volley(matchMedia('(pointer: coarse)').matches ? 12 : 20)); });
    at('winter', () => { g.mood({ night: 0.35, lamps: 0, ash: 1 }, 2.6); g.glide(HOME, 2.95, 4); });
    at('dawn', () => { g.calm(); g.mood({ night: 0.35, lamps: 0, ash: 1 }, 0); g.mood(DAY, 2.6); g.glide(HOME, 2.2, 3.4); });
    if (i > DAWN) g.calm();
    at('again', wide);
    at('build', () => g.glide(HOME, 1.062, 4.8, { lean: 0.98, turn: 0.5, town: 'p1' })); at('rate', () => g.glide(HOME, 1.11, 6, { lean: 0.8, turn: 0.95, town: 'p1' }));
    at('talk', () => { g.glide(RIVAL, 1.12, 0, { lean: 0.9, turn: -0.2, town: 'p2' }); g.glide(RIVAL, 1.085, 7.5, { lean: 0.94, turn: 0.35, town: 'p2' }); });
    at('culture', () => { g.glide(HOME, 1.15, 0, { lean: 0.8, turn: -0.6, town: 'p1' }); g.glide(HOME, 1.115, 4.6, { lean: 0.88, turn: 0.1, town: 'p1' }); });
    at('science', () => g.glide(HOME, 2.3, 4.2, { lean: 0.5, turn: -0.4 }));
    at('spy', () => { g.glide(RIVAL, 1.13, 0, { lean: 0.9, turn: 0.9, town: 'p2' }); g.glide(RIVAL, 1.09, 6, { lean: 0.96, turn: 0.5, town: 'p2' }); });
    at('strike', () => { g.glide(HOME, 1.1, 0, { lean: 0.95, turn: 0.95, town: 'p1' }); g.glide(HOME, 1.075, 6.5, { lean: 0.98, turn: 0.7, town: 'p1' }); });
    at('heal', () => g.glide(HOME, 1.058, 5.6, { lean: 1, turn: 0.45, town: 'p1' })); at('ways', () => g.glide(HOME, 2.9, 7));
  }, [shot.id, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (shot.id === 'winter' && t >= 1.5) globe.current?.setRelics(null); }, [shot.id, t >= 1.5]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const rounds = film.rounds, k = Math.min(fought, rounds.length - 1);
  const open = useCallback((g: GlobeScene) => { globe.current = g; setReady(true); }, []);
  const map = useMemo(() => <GlobeView s={s} me="" selected={null} highlight={NONE} attackable={NONE} mode="political" onTile={() => {}} stage={open} />, [s, open]);   // drawn anew only when the world changes, not with every tick
  const desk = ['rate', 'talk', 'spy', 'news', 'ways'].includes(shot.id);
  return createPortal(
    <div className={'trailer at-' + shot.id} role="dialog" aria-modal aria-label={say(T.what)} data-notr onClick={next}>
      {i < 2 && <div className="tr-sky" />}
      <div className={'tr-globe' + (ready && shot.id !== 'war' && shot.id !== 'speech' ? ' on' : '')}>{map}</div>
      {(shot.id === 'news' || shot.id === 'war') && <div className={'tr-field' + (battle && shot.id === 'war' ? ' on' : '')}>
        <WegoBattle s={world.army} b={{ ...film.b, wego: rounds[k] }} me="" filmed={FAIR}
          film={{ i: k, n: rounds.length, first: 1, ground: true, running: shot.id === 'war', go: () => {}, run: () => {}, ended: () => setFought((n) => n + 1), me: '', see, heard, speed: 1.6 }} />
      </div>}
      <div className={'tr-shade' + (desk ? ' deep' : '')} />
      {shot.id === 'build' && <Figures list={[['city', '', 2, 14], ['dev', '', 40, 206], ['grain', '', 8, 58]]} />}
      {shot.id === 'rate' && <Rate t={t} />}
      {(shot.id === 'winter' || shot.id === 'speech') && <Speech key="hall" color={s.players[0].color} hold={shot.id === 'winter'} ready={seated} />}
      {shot.id === 'talk' && (t < SIGN ? <div className="tr-talk">{TALK.filter(([from]) => t >= from).map(([from, who, m]) => { const p = s.players.find((x) => x.id === who)!; return <p key={from} className={who === 'p1' ? 'mine' : ''}><b style={{ color: `color-mix(in srgb, ${p.color} 55%, #fff)` }}>{p.name}</b>{say(m)}</p>; })}</div> : <Treaty s={s} t={t - SIGN} />)}
      {shot.id === 'culture' && <Figures list={[['art', say(T.culture2), 40, 130]]} />}
      {shot.id === 'science' && <Learnt t={t} />}
      {shot.id === 'spy' && <Spy s={s} t={t} />}
      {shot.id === 'news' && <Front />}
      {shot.id === 'ways' && <Ways t={t} />}
      {last ? <div className="tr-end">
        <Emblem size={74} /><h2>ANNEXATION</h2><p>{say(T.end)}</p>
        <Stone onClick={(e) => { e.stopPropagation(); onDone(true); }}>{say(H.office)}</Stone>
        <button type="button" className="linkish" onClick={(e) => { e.stopPropagation(); go(0); }}>{say(T.again)}</button>
      </div> : shot.say && (i > 0 || ready) && <div className="tr-say" key={shot.say[0]}>{shot.tab && <span><Icon n={shot.tab[0]} size={17} />{tr(shot.tab[1])}</span>}<h2>{say(shot.say)}</h2></div>}
      <Slab className="tr-close" onClick={(e) => { e.stopPropagation(); close(); }}>{say(last ? S.close : S.skip)}</Slab>
      {!last && <div className="tr-line" aria-hidden><b style={{ transform: `scaleX(${Math.min(1, (BEFORE[i] + Math.min(t, shot.sec)) / LENGTH)})` }} /></div>}
    </div>, document.body);
}
