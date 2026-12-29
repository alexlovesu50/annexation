/** National paths: choosing what kind of country to become, and how far along it is (rules in shared/paths.ts). */
import { Icon, Info } from './ui-icons';
import { useLow } from './low';
import { useState } from 'react';
import type { GameState, Player } from '../shared/types';
import { PATHS, PATH_FROM, PATH_IDS, PATH_WALK, type PathId } from '../shared/paths';
import { pathMarks, victoryProgress } from '../shared/engine/victory';
import { Check } from './motion';
import { act } from './net';
import { why } from './help';
import { O } from './guide/office';
import { say } from './guide/say';
import { useKept } from './guide/state';

/** The victories a path leads to, named as the victory list names them. */
const ROAD: Record<string, string> = {
  military: 'Military supremacy', sphere: 'Sphere of influence', econ: 'Economic hegemony', diplo: 'Diplomatic victory', hub: 'Centre of world trade',
  culture: 'Cultural victory', science: 'Scientific victory', endure: 'Unbowed nation',
};
export const MARK_TEXT: Record<string, string> = {
  sphere: 'Half of the other nations in your sphere', strongest: 'Strongest military', wins: 'Battles won',
  wealth: 'Treasury and reserves worth a year of output', trader: 'Most trade of any nation', friends: 'Two thirds of the nations friendly (relations 20 or more)', peace: 'At peace',
  food: 'Grain reserve full', power: 'No oil bought, no power cuts', debt: 'No bonds held abroad', calm: 'Stability 80 or more', output: 'Output near the world average (90%)',
};
export function PathMarks({ s, p }: { s: GameState; p: Player }) {
  const list = pathMarks(s, p);
  if (!list.length) return null;
  return <div className="marks">{list.map((m) => <div key={m.id} className="gprow"><Check ok={m.ok} /><span className="grow">{MARK_TEXT[m.id]}</span><b data-notr>{m.v}</b></div>)}</div>;
}

export function PathPanel({ s, p }: { s: GameState; p: Player }) {
  const [look, setLook] = useState<PathId | null>(null);
  const [sure, setSure] = useState(false), aim = useKept().aim;
  const econ = s.phase.startsWith('econ_'), early = s.turn < PATH_FROM, low = useLow();
  const about = early ? `From turn ${PATH_FROM} you can choose what kind of country to become. Once chosen, it stays.` : 'Choose what kind of country to become. Once chosen, it stays: its own rules and victories open, the others close.';
  if (p.path) {
    const c = PATHS[p.path], left = PATH_WALK - (s.turn - (p.pathTurn ?? s.turn));
    return (
      <div className="section path">
        <h3><Icon n="compass" size={14} />{'National path'}</h3>
        <div className="pathhead"><b><i aria-hidden>{c.icon}</i> {c.name}</b><small className="muted">{c.text}</small></div>
        {left > 0 ? <small className="muted">{`Its own victories open in ${left} turns.`}</small>
          : <div className="pathroads">{victoryProgress(s, p).map((v) => <span key={v.id}><span className="grow">{v.label}</span><b data-notr>{Math.round(v.value * 100)}%</b></span>)}</div>}
        {!!p.tribute && <small className="good">{`Tribute this turn: +${p.tribute}`}</small>}
        <details className="more"><summary>Rules of this path</summary><Effects id={p.path} /></details>
      </div>);
  }
  return (
    <div className="section path">
      <h3><Icon n="compass" size={14} />{'National path'}</h3>
      {low && !early ? <Info text={about} /> : <small className="muted">{about}</small>}
      <div className="pathgrid">{PATH_IDS.map((id) => (
        <button key={id} className={look === id ? 'on' : ''} aria-pressed={look === id} onClick={() => { setLook(look === id ? null : id); setSure(false); }}><i aria-hidden>{PATHS[id].icon}</i><span>{PATHS[id].name}</span>{aim === id && <small className="pathaim" data-notr>{say(O.yours)}</small>}</button>))}</div>
      {look && <div className="pathlook">
        <small>{PATHS[look].text}</small>
        <Effects id={look} />
        {!early && (sure
          ? <div className="row"><button className="small primary grow" onClick={() => act({ t: 'choosePath', path: look })}>Yes, for good</button><button className="small" onClick={() => setSure(false)}>Not yet</button></div>
          : <button className="primary" disabled={!econ} data-why={why([!econ, 'Only during the economy phase'])} onClick={() => setSure(true)}>Choose this path</button>)}
      </div>}
    </div>);
}
const Effects = ({ id }: { id: PathId }) => (
  <ul className="patheff">
    {PATHS[id].gains.map((g) => <li key={g} className="up">{g}</li>)}
    {PATHS[id].costs.map((g) => <li key={g} className="down">{g}</li>)}
    <li className="goal"><span>{'Victories'}</span>{PATHS[id].roads.map((r) => <b key={r}>{ROAD[r]}</b>)}</li>
  </ul>);
