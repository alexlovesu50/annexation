/** The desks of the nation as the trailer passes them: the game's own rate slider, treaty, hall, spy orders and front page,
 *  working by themselves. `t`: seconds since the picture came up. */
import { useEffect, useRef, useState } from 'react';
import type { SignatureInput, GameState } from '../../shared/types';
import { TREATIES } from '../../shared/engine/worldrules';
import { TECH_BY_ID, type TechId } from '../../shared/tech';
import { Hall } from '../Hall';
import { RateSlider } from '../RateSlider';
import { OpsPanel } from '../SpyDesk';
import { SignatureView } from '../TreatyPanel';
import { Lines } from '../charts';
import { say } from '../guide/say';
import { t as tr } from '../i18n';
import { Check } from '../motion';
import { Icon, type IconName } from '../ui-icons';
import { T } from './text';

const quiet = async () => true;
const part = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t - from) / (to - from)));
const tint = (c: string) => ({ color: `color-mix(in srgb, ${c} 55%, #fff)` });

const PRICES = [3.1, 4.4, 6.2, 7.8, 8.1, 6.6, 4.5, 2.9, 2.1];
/** The rate goes up and prices come down after it. */
export function Rate({ t }: { t: number }) {
  const rate = Math.round((2 + 4 * part(t, 0.7, 2.1)) * 4) / 4, n = 4 + Math.round(5 * part(t, 1.1, 3)), cut = (v: number[]) => v.map((x, i) => (i < n ? x : null));
  return (
    <div className="tr-pane">
      <RateSlider value={rate} disabled={false} onSet={quiet} spec={{ min: 0, max: 15, step: 0.25, name: say(T.rateName), less: '−', more: '+', show: (v) => `${v.toFixed(2)}%` }} />
      <Lines firstTurn={1} unit="%" height={150} series={[{ id: 'p', label: say(T.prices), color: '#f0a35e', pts: cut(PRICES) }, { id: 'r', label: say(T.rateShort), color: '#a78bfa', pts: cut([2, 2, 2, 3, 5, 6, 6, 6, 6]) }]} />
    </div>);
}

/** `hold`: behind the scenes, made ready while the part before it runs. */
export function Speech({ color, hold, ready }: { color: string; hold: boolean; ready: () => void }) {
  const [woman] = useState(() => Math.random() < 0.5);   // as often a woman as a man
  return <><div className={'tr-hall' + (hold ? ' off' : '')}><Hall mode="thanks" share={0.95} color={color} world={false} woman={woman} seed={41} secs={4.4} hold={hold} ready={ready} /></div>{!hold && <Figures list={[['people', say(T.approval), 31, 68]]} unit="%" secs={2.4} />}</>;
}

/** A name written by hand: loops that lean to the right, and a line under them. */
const hand = (seed: number): SignatureInput => {
  const a: number[] = [], b: number[] = [];
  for (let i = 0; i <= 90; i++) {
    const u = i / 90, w = u * (25 + seed * 14), tall = ((seed ? i > 40 && i < 58 : i < 22) ? 340 : 110 + 70 * Math.sin(u * 9 + seed * 2)) * (1 - u * (seed ? 0.1 : 0.35));
    a.push(Math.round(70 + 760 * u + 34 * Math.sin(w + 1.2)), Math.round(560 - tall * Math.cos(w)));
  }
  for (let i = 0; i <= 12; i++) b.push(Math.round(900 - i * 62), Math.round(seed ? 740 - i * 9 : 770 + 50 * Math.sin(i / 4)));
  return { method: 'drawn', strokes: [a, b] };
};
const HANDS: Record<string, SignatureInput> = { p1: hand(0), p2: hand(1) };
export function Treaty({ s, t }: { s: GameState; t: number }) {
  const spec = TREATIES.non_aggression;
  return (
    <div className="tr-paper"><div className="treaty">
      <div className="treaty-head"><span className="seal">📜</span><div className="grow"><div className="treaty-title">{tr(spec.name)}</div></div>{t > 2.9 && <span className="tstatus in_force">{say(T.force)}</span>}</div>
      <div className="treaty-body">{tr(spec.text)}</div>
      <div className="siglines">{(['p1', 'p2'] as const).map((id, i) => { const p = s.players.find((x) => x.id === id)!; return (
        <div key={id} className="sigline"><div className="sigslot">{t > 0.5 + i * 1.1 && <SignatureView sig={HANDS[id]} />}</div><div className="signame"><span className="swatch" style={{ background: p.color }} /> {p.name}</div></div>); })}</div>
    </div></div>);
}

/** Orders for agents, the chance of each, and what one of them brought home. */
export function Spy({ s, t }: { s: GameState; t: number }) {
  const [p, a] = s.players, [, none] = useState(null);
  return (
    <div className="tr-pane tr-spy">
      <OpsPanel s={s} p={p} t={a} open={t > 1 ? 'steal_tech' : null} setOpen={() => none(null)} picker={<p className="tr-target" style={tint(a.color)}>{a.name}</p>} />
      {t > 2.4 && <p className="tr-got"><Check ok />{say(T.stolen, { x: tr(TECH_BY_ID.rocketry.name) })}</p>}
    </div>);
}

const LEARNT: TechId[] = ['computing', 'rocketry', 'guidance_control'];
export const Learnt = ({ t }: { t: number }) => <div className="tr-figures">{LEARNT.map((id, i) => <span key={id} className={t > 0.5 + i * 0.8 ? '' : 'dim'}><Check ok={t > 0.5 + i * 0.8} /><small>{tr(TECH_BY_ID[id].name)}</small></span>)}</div>;

/** A figure that climbs in one go, a little in every frame, in room enough for its last value. */
function Climb({ from, to, secs }: { from: number; to: number; secs: number }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0, was = 0, t = -0.4;
    const tick = (ms: number) => {
      t += was ? Math.min(0.1, (ms - was) / 1000) : 0; was = ms;
      const u = part(t, 0, secs); if (el.current) el.current.textContent = String(Math.round(from + (to - from) * u * (1.5 - 0.5 * u * u)));   // off at once, gently to rest
      if (u < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [from, to, secs]);
  return <span ref={el} style={{ minWidth: String(to).length + 'ch' }}>{from}</span>;
}
export const Figures = ({ list, unit = '', secs = 3.4 }: { list: [IconName, string, number, number][]; unit?: string; secs?: number }) =>
  <div className="tr-figures">{list.map(([n, name, from, to]) => <span key={n}><Icon n={n} size={20} />{name && <small>{name}</small>}<b><Climb from={from} to={to} secs={secs} />{unit}</b></span>)}</div>;

export const Front = () => (
  <div className="tr-paper tr-front"><div className="paper"><article className="fp lean-left">
    <div className="mh-name">{say(T.paper)}</div><div className="fp-date"><span>{say(T.issue)}</span><span>{say(T.page)}</span></div>
    <section className="fp-lead"><div className="kick">{say(T.kick)}</div><h1>{say(T.head)}</h1><p className="deck">{say(T.deck)}</p></section>
  </article></div></div>);

const WAYS: [IconName, string | null][] = [['flag', null], ['battle', 'Military supremacy'], ['bank', 'Economic hegemony'], ['art', 'Cultural victory'], ['vote', 'Diplomatic victory'], ['satellite', 'Scientific victory'], ['globe', 'Sphere of influence'], ['trade', 'Centre of world trade'], ['grain', 'Unbowed nation']];
export const Ways = ({ t }: { t: number }) => <div className="tr-ways">{WAYS.map(([n, name], i) => t > 0.3 + i * 0.22 && <span key={n}><Icon n={n} size={34} /><b>{name ? tr(name) : say(T.conquest)}</b></span>)}</div>;
