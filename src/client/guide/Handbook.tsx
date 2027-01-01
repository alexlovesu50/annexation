/** The handbook: opened from Elena's card, the settings and the home screen. In a game it opens on the step and the turn in
 *  front, shows how far each victory is, and leads to the place where a thing is done. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GameState, Phase, Player } from '../../shared/types';
import { HOLD_TURNS, victoryProgress } from '../../shared/engine/victory';
import { PATHS } from '../../shared/paths';
import { useBack } from '../back';
import { t as tr } from '../i18n';
import { Glide } from '../motion';
import { stepOf } from '../Pebbles';
import { Icon } from '../ui-icons';
import { Portrait } from './Portrait';
import { Story } from './Story';
import { TOUR, startTour } from './Tour';
import { B, TIMES, TROUBLES, TURN, WINS, type Act, type Page } from './bookText';
import type { Go } from './brief';
import { S } from './chapters';
import { say, type M } from './say';
import { keep } from './state';

type Tab = 'turn' | 'time' | 'win' | 'help';
const WIN_NAME: Record<string, string> = { military: 'Military supremacy', econ: 'Economic hegemony', culture: 'Cultural victory', diplo: 'Diplomatic victory', science: 'Scientific victory', sphere: 'Sphere of influence', hub: 'Centre of world trade', endure: 'Unbowed nation' };
const CONQUEST: M = ['Conquest', '정복 승리', 'Завоевание', '征服胜利'];

export function Handbook({ s, p, go, onClose }: { s?: GameState; p?: Player; go?: (g: Go) => void; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('turn');
  const [story, setStory] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  useBack(true, onClose);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !story) onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose, story]);
  useEffect(() => { const b = body.current, on = b?.querySelector<HTMLElement>('details[open]'); if (b) b.scrollTop = on ? Math.max(0, on.offsetTop - b.offsetTop - 8) : 0; }, [tab]);
  const playing = !!s && !!p && s.phase !== 'lobby';
  const to = playing && go && p!.alive ? (g: Go) => { onClose(); go(g); } : undefined;
  const page = (x: Page, i: number, on: boolean) => (
    <details key={i} className="bk-page" open={on || undefined}>
      <summary><i aria-hidden>{'phases' in x ? <Icon n={stepOf((x as { phases: Phase[] }).phases[0])!.icon} size={18} /> : x.icon}</i><b>{say(x.title)}</b>{on && playing && <em>{say(B.now)}</em>}</summary>
      <p>{say(x.intro)}</p>
      <h5>{say(B.can)}</h5><Acts list={x.acts} to={to} />
      <h5>{say(B.helps)}</h5><p className="bk-why">{say(x.why)}</p>
    </details>);
  const step = playing ? TURN.findIndex((x) => x.phases.includes(s!.phase)) : -1;
  const turn = playing ? (s!.phase.startsWith('setup') ? 0 : s!.turn) : -1;
  const prog = playing ? victoryProgress(s!, p!) : [];
  return createPortal(
    <div className="modal-back" onClick={onClose}>
      <div className="modal book" role="dialog" aria-label={say(B.title)} data-notr onClick={(e) => e.stopPropagation()}>
        <div className="bk-head"><Portrait size={34} /><h3 className="grow">{say(B.title)}</h3><button className="small" aria-label={say(S.close)} onClick={onClose}>✕</button></div>
        <Glide className="subtabs">{(['turn', 'time', 'win', 'help'] as const).map((k) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{say(B[k])}</button>)}</Glide>
        <div className="bk-body" ref={body} key={tab}>
          {tab === 'turn' && TURN.map((x, i) => page(x, i, i === (step >= 0 ? step : 0)))}
          {tab === 'time' && TIMES.map((x, i) => page(x, i, turn >= 0 ? turn >= x.from && turn <= x.to : i === 0))}
          {tab === 'win' && <>
            <p className="bk-why">{say(B.hold, { n: HOLD_TURNS })}</p>
            {WINS.map((w) => {
              const v = prog.find((x) => x.id === w.id), own = w.path && p?.path !== w.path;
              const shut = playing && !!p!.path && !v && w.id !== 'conquest';
              return (
                <div key={w.id} className={'bk-win' + (shut ? ' shut' : '')}>
                  <div className="bk-wh"><i aria-hidden>{w.icon}</i><b>{w.id === 'conquest' ? say(CONQUEST) : tr(WIN_NAME[w.id])}</b>{v && <em>{Math.round(v.value * 100)}%</em>}</div>
                  {v && <span className="bk-bar"><i style={{ width: `${Math.min(100, v.value * 100)}%` }} /></span>}
                  {shut ? <small>{say(B.closed)}</small> : own && <small>{say(B.ownPath, { p: tr(PATHS[w.path!].name) })}</small>}
                  <p>{say(w.need)}</p>
                  <Acts list={w.how} to={shut ? undefined : to} />
                </div>);
            })}</>}
          {tab === 'help' && <>{TROUBLES.map((x, i) => (
            <div key={i} className="bk-win"><div className="bk-wh"><i aria-hidden>{x.icon}</i><b>{say(x.title)}</b>{to && <button className="small" onClick={() => to(x.go)}>{say(S.open)}</button>}</div><p>{say(x.text)}</p></div>))}</>}
        </div>
        <div className="bk-foot">
          <button className="small" onClick={() => setStory(true)}>🎬 {say(B.replay)}</button>
          {playing && <button className="small" onClick={() => { onClose(); setTimeout(startTour, 60); }}>{say(TOUR.open)}</button>}
          {playing && <button className="small" onClick={() => { keep({ guide: 'on', game: undefined, done: [] }); onClose(); }}>🎓 {say(B.again)}</button>}
        </div>
      </div>
      {story && <div onClick={(e) => e.stopPropagation()}><Story s={playing ? s : undefined} p={playing ? p : undefined} replay onDone={() => setStory(false)} /></div>}
    </div>, document.body);
}
const Acts = ({ list, to }: { list: Act[]; to?: (g: Go) => void }) => (
  <ul className="bk-acts">{list.map((a, i) => <li key={i}><span>{say(a.text)}</span>{to && a.go && <button className="small" onClick={() => to(a.go!)}>{say(S.open)}</button>}</li>)}</ul>);
