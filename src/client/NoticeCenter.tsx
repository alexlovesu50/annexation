/** Every notice of the game, newest first, apart from what people say to each other. */
import { useMemo, useRef } from 'react';
import { TILES } from '../shared/map';
import type { GameState } from '../shared/types';
import { placeName, t } from './i18n';
import type { Kind, Notice } from './notices';
import { Icon } from './ui-icons';
import { say, type M } from './guide/say';

export const NOTICES: M = ['Notices', '알림', 'События', '通知'];
const T = {
  none: ['Nothing has happened yet. What happens in the world is kept here.', '아직 알림이 없어요. 세계에서 일어난 일이 여기에 모여요.', 'Пока ничего не произошло. Всё, что случится в мире, сохранится здесь.', '还没有通知。世界上发生的事都会保存在这里。'],
  turn: ['Turn {n}', '{n}턴', 'Ход {n}', '第 {n} 回合'], before: ['Earlier', '이전', 'Ранее', '更早'],
  go: ['Open', '보기', 'Открыть', '查看'],
} satisfies Record<string, M>;
const KIND: Record<Kind, M> = {
  war: ['Military', '군사', 'Война', '军事'], nuclear: ['Nuclear', '핵', 'Ядерное оружие', '核武器'], trade: ['Trade', '통상', 'Торговля', '贸易'], economy: ['Economy', '경제', 'Экономика', '经济'],
  science: ['Science', '과학', 'Наука', '科学'], assembly: ['World Assembly', '국제기구', 'Ассамблея', '国际机构'], diplomacy: ['Diplomacy', '외교', 'Дипломатия', '外交'], victory: ['Victory', '승리', 'Победа', '胜利'], nation: ['Nations', '국가', 'Страны', '国家'],
};
/** The words of a notice without the sign they begin with (the card has its own), nations in their own colour. */
function Words({ s, text }: { s: GameState; text: string }) {
  const said = t(text).replace(/^[^\p{L}\p{N}"'«“(]+/u, ''), names = s.players.filter((p) => p.name.length > 1).sort((a, b) => b.name.length - a.name.length);
  if (!names.length) return <>{said}</>;
  return <>{said.split(new RegExp('(' + names.map((p) => p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')')).map((w, i) => {
    const p = i % 2 ? names.find((x) => x.name === w) : null;
    return p ? <b key={i} style={{ color: `color-mix(in srgb, ${p.color} 55%, #fff)` }}>{w}</b> : w;
  })}</>;
}

export function NoticeCenter({ s, list, readTo, go }: { s: GameState; list: Notice[]; readTo: number; go: (n: Notice) => void }) {
  const from = useRef(readTo).current;   // what was new when it was opened stays marked while it is open
  const turns = useMemo(() => {
    const out: { turn?: number; items: Notice[] }[] = [];
    for (const x of [...list].reverse()) { const g = out.at(-1); if (g && g.turn === x.turn) g.items.push(x); else out.push({ turn: x.turn, items: [x] }); }
    return out;
  }, [list]);
  if (!list.length) return <p className="muted" data-notr>{say(T.none)}</p>;
  return <div className="notices">{turns.map((g) => (
    <section key={g.items[0].id}>
      <h4 data-notr>{g.turn === undefined ? say(T.before) : say(T.turn, { n: g.turn })}</h4>
      {g.items.map((x) => { const to = !!x.tab || x.tile !== undefined; return (
        <article key={x.id} data-notr className={`notice k-${x.kind}` + (x.urgent ? ' urgent' : '') + (x.mine ? ' mine' : '') + (x.id > from ? ' new' : '')}>
          <i className="nsign" aria-hidden><Icon n={x.icon} size={19} style={{ color: 'var(--k)' }} /></i>
          <div className="nbody"><small><b>{say(KIND[x.kind])}</b>{x.tile !== undefined && <span>{placeName(TILES[x.tile].name)}</span>}</small><p><Words s={s} text={x.text} /></p></div>
          {to && <button className="ngo" onClick={() => go(x)}>{say(T.go)}<span aria-hidden>›</span></button>}
        </article>); })}
    </section>))}</div>;
}
