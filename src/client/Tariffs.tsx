// Tariffs: one card a nation. A change waits for a yes, because raising one sours relations at once and lowering it again
// wins back only half; the card says how much before you agree.
import { useState } from 'react';
import type { GameState, Player } from '../shared/types';
import { activeHumans } from '../shared/engine/helpers';
import { MAX_TARIFF, tariffOn } from '../shared/engine/trade';
import { Stepper } from './Amount';
import { act } from './net';
import { Icon } from './ui-icons';
import { bare, say, type M } from './guide/say';

const T = {
  title: ['Tariffs', '관세', 'Пошлины', '关税'], about: ['A tariff earns money and keeps their goods out, but prices rise at home and relations sour every turn.', '관세를 매기면 수입이 줄고 돈이 들어오지만, 국내 물가가 오르고 관계가 턴마다 나빠져요.', 'Пошлина приносит деньги и сдерживает импорт, но цены дома растут, а отношения портятся каждый ход.', '关税带来收入并抑制进口，但国内物价上涨，关系每回合恶化。'],
  flows: ['Exports {x} · Imports {m}', '수출 {x} · 수입 {m}', 'Экспорт {x} · Импорт {m}', '出口 {x} · 进口 {m}'], mine: ['Mine', '내 관세', 'Моя', '我方'], theirs: ['Theirs', '상대 관세', 'Их', '对方'],
  effect: ['Relations {n}', '관계 {n}', 'Отношения {n}', '关系 {n}'], undo: ['Cancel', '취소', 'Отмена', '取消'], apply: ['Apply', '적용', 'Применить', '应用'], label: ['Your tariff on {a}', '{a}에 매기는 관세', 'Ваша пошлина для {a}', '你对 {a} 的关税'],
} satisfies Record<string, M>;

export function Tariffs({ s, p }: { s: GameState; p: Player }) {
  const open = s.phase.startsWith('econ_'), others = activeHumans(s).filter((x) => x.id !== p.id);
  const [draft, setDraft] = useState<Record<string, number>>({});
  const drop = (id: string) => setDraft((d) => { const n = { ...d }; delete n[id]; return n; });
  if (!others.length) return null;
  return (
    <div className="section duties">
      <h3><Icon n="trade" size={14} /><span data-notr>{say(T.title)}</span></h3>
      <small className="muted" data-notr>{say(T.about)}</small>
      {others.map((o) => {
        const now = tariffOn(p, o.id), v = draft[o.id] ?? now, back = tariffOn(o, p.id), pr = p.fin?.trade?.partners[o.id];
        const rel = v > now ? -Math.round((v - now) / 2) : Math.round((now - v) / 4);
        return (
          <div key={o.id} className="duty" data-notr>
            <div className="dutyhead"><i className="swatch" style={{ background: o.color }} /><b>{bare(o.name)}</b>{pr && <small>{say(T.flows, { x: pr.x.toFixed(1), m: pr.m.toFixed(1) })}</small>}</div>
            <div className="dutyline">
              <span><small>{say(T.mine)}</small><Stepper label={say(T.label, { a: bare(o.name) })} unit="%" max={MAX_TARIFF} step={5} value={v} disabled={!open} onChange={(n) => setDraft({ ...draft, [o.id]: n })} /></span>
              <span className="dutyback"><small>{say(T.theirs)}</small><b className={back ? 'warnv' : ''}>{back}%</b></span>
            </div>
            {v !== now && <div className="dutyask"><span>{now}% → <b>{v}%</b>{rel !== 0 && <small className={rel < 0 ? 'warnv' : ''}>{say(T.effect, { n: (rel > 0 ? '+' : '−') + Math.abs(rel) })}</small>}</span>
              <button onClick={() => drop(o.id)}>{say(T.undo)}</button>
              <button className="primary" disabled={!open} onClick={async () => { if (await act({ t: 'setTariff', nation: o.id, rate: v })) drop(o.id); }}>{say(T.apply)}</button></div>}
          </div>);
      })}
    </div>);
}
