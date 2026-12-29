/** What was built where: the buildings of the territory in front, and the list of everything the nation owns. */
import { useEffect, useMemo, useState } from 'react';
import type { GameState, Player } from '../shared/types';
import { TILES } from '../shared/map';
import { HOLD_KINDS, allHoldings, holdAbout, holdCount, holdName, holdingsAndRoom, matches, type Hit, type HoldKind, type Holding } from './holdings';
import { bare, say, type M } from './guide/say';
import { placeName, placeParts, t as tr } from './i18n';
import { Icon } from './ui-icons';
import { useLow } from './low';
import { Cost, canAfford } from './help';
import { act } from './net';
import { buyable, offerFor, refused, QB } from './quickBuy';

const T: Record<string, M> = {
  title: ['My buildings', '내 건축물', 'Мои постройки', '我的建筑'],
  all: ['All', '전체', 'Все', '全部'],
  hint: ['Pick a kind to mark it on the map. Tap a territory to go there.', '종류를 고르면 지도에 표시돼요. 영토를 누르면 그곳으로 가요.', 'Выберите вид — он отметится на карте. Нажмите на территорию, чтобы перейти.', '选择种类即可在地图上标出，点按地区可前往。'],
  sum: ['{n} in {t} territories', '영토 {t}곳에 {n}개', '{n} на {t} территориях', '{t} 个地区共 {n} 个'],
  more: ['Show all ({n})', '모두 보기 ({n})', 'Показать все ({n})', '全部显示（{n}）'],
  less: ['Show fewer', '접기', 'Свернуть', '收起'],
  here: ['Built here', '이곳에 있는 것', 'Что здесь построено', '此处建筑'],
  shared: ['shared territory', '여러 나라가 함께 있는 영토', 'спорная территория', '多国共处地区'],
  capital: ['capital', '수도', 'столица', '首都'],
};
export const HOLD_TITLE = T.title;
const Mark = ({ k, size = 14 }: { k: HoldKind; size?: number }) => { const h = HOLD_KINDS[k]; return h.ui ? <Icon n={h.ui as 'city'} size={size} /> : <span aria-hidden style={{ fontSize: size - 1 }}>{h.icon}</span>; };

/** The button that builds one more of what the open chip shows, with its price, or the reason why it cannot be built now. */
function BuyHere({ s, p, tile, kind }: { s: GameState; p: Player; tile: number; kind: HoldKind }) {
  const o = useMemo(() => offerFor(s, p, tile, kind), [s, p, tile, kind]);
  const no = useMemo(() => (o && 'act' in o ? refused(s, p, o) : null), [o]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!o) return null;
  if (!('act' in o)) return <p className="hold-no">{typeof o.why === 'string' ? tr(o.why) : say(o.why)}</p>;
  if (no) return <p className="hold-no">{tr(no)}</p>;
  return (
    <div className="hold-buy">
      {o.note && <p className="hold-no">{say(o.note)}</p>}
      <button className={'small' + (canAfford(o.cost, p.res) ? ' primary' : ' cantpay')} onClick={(e) => { e.stopPropagation(); void act(o.act); }}>{say(o.label, o.vars)}</button>
      <Cost c={o.cost} have={p.res} /><small className="muted">{say(QB.left, { n: o.left })}</small>
    </div>);
}

/** Buildings of one territory as chips, and what it still has room for (0/2); the one tapped on the globe comes open with what it does.
 *  A chip with a plus can be built on at once. */
export function HoldingsHere({ s, p, tile, hit }: { s: GameState; p?: Player; tile: number; hit?: Hit | null }) {
  const list = useMemo(() => holdingsAndRoom(s, tile), [s, tile]);
  const tapped = hit ? list.findIndex((h) => matches(h, hit)) : -1;
  const [open, setOpen] = useState(tapped);
  useEffect(() => setOpen(tapped), [tile, hit]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list.length) return null;
  const who = (o: string | null) => s.players.find((x) => x.id === o), sel = list[open];
  return (
    <div className="holds" data-notr>
      <div className="hold-chips" role="group" aria-label={say(T.here)}>{list.map((h, i) => (
        <button key={h.kind + h.owner + (h.design ?? '')} className={'hold' + (i === open ? ' on' : '') + (h.n ? '' : ' none')} aria-expanded={i === open} onClick={(e) => { e.stopPropagation(); setOpen(i === open ? -1 : i); }}>
          <Mark k={h.kind} /><span>{holdName(h)}{h.capital ? ' ★' : ''}</span>{holdCount(h) && <b>{holdCount(h)}</b>}{who(h.owner) && <i style={{ background: who(h.owner)!.color }} />}{p && buyable(s, p, tile, h.kind) && <em className="plus" aria-hidden>+</em>}
        </button>))}</div>
      {sel && <p className="hold-about">{sel.n > 0 && <b>{[who(sel.owner) ? bare(who(sel.owner)!.name) : say(T.shared), ...(sel.capital ? [say(T.capital)] : [])].join(' · ')}</b>} {holdAbout(sel)}</p>}
      {sel && p && <BuyHere s={s} p={p} tile={tile} kind={sel.kind} />}
    </div>
  );
}

let kept: HoldKind | 'all' = 'all';   // the kind last looked at, so coming back from a territory finds the list as it was
/** Nation tab: everything this nation has built, by kind, and where. */
export function HoldingsPanel({ s, p }: { s: GameState; p: Player }) {
  const mine = useMemo(() => allHoldings(s).filter((h) => h.owner === p.id || (h.owner === null && (s.tiles[h.tile].cities[p.id] ?? 0) > 0)), [s, p.id]);
  const [kind, setKind] = useState(kept), [full, setFull] = useState(false), few = useLow() ? 4 : 7;
  const kinds = (Object.keys(HOLD_KINDS) as HoldKind[]).map((k) => ({ k, n: mine.reduce((a, h) => a + (h.kind === k ? h.n : 0), 0) })).filter((x) => x.n > 0);
  const now = kind !== 'all' && !kinds.some((x) => x.k === kind) ? 'all' : kind;
  const list = now === 'all' ? mine : mine.filter((h) => h.kind === now);
  const places = useMemo(() => {
    const by = new Map<number, Holding[]>(); for (const h of list) { const l = by.get(h.tile); if (l) l.push(h); else by.set(h.tile, [h]); }
    const sum = (l: Holding[]) => l.reduce((a, h) => a + h.n, 0);
    return [...by].sort((a, b) => sum(b[1]) - sum(a[1]) || placeName(TILES[a[0]].name).localeCompare(placeName(TILES[b[0]].name)));
  }, [mine, now]); // eslint-disable-line react-hooks/exhaustive-deps
  // the kind looked at is marked on the map for as long as the list is open
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('annex:pins', { detail: now === 'all' ? [] : list.map((h) => ({ tile: h.tile, kind: h.kind, design: h.design, text: HOLD_KINDS[h.kind].icon + (h.n > 1 ? ' ' + h.n : '') })) }));
  }, [mine, now]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { window.dispatchEvent(new CustomEvent('annex:pins', { detail: [] })); }, []);
  if (!mine.length) return null;
  const go = (t: number) => { window.dispatchEvent(new CustomEvent('annex:select', { detail: t })); window.dispatchEvent(new CustomEvent('annex:flyto', { detail: t })); };
  const pick = (k: typeof kind) => { kept = k; setKind(k); setFull(false); };
  const shown = full ? places : places.slice(0, few);
  return (
    <div className="section holdings" data-notr>
      <h3><Icon n="build" size={14} />{say(T.title)}</h3>
      <div className="hold-chips">
        <button className={'hold' + (now === 'all' ? ' on' : '')} aria-pressed={now === 'all'} onClick={() => pick('all')}><span>{say(T.all)}</span></button>
        {kinds.map(({ k, n }) => <button key={k} className={'hold' + (now === k ? ' on' : '')} aria-pressed={now === k} aria-label={`${say(HOLD_KINDS[k].name)} ${n}`} onClick={() => pick(now === k ? 'all' : k)}><Mark k={k} /><span>{say(HOLD_KINDS[k].name)}</span><b>{n}</b></button>)}
      </div>
      <small className={'muted' + (now === 'all' ? ' hold-hint' : '')}>{now === 'all' ? say(T.hint) : say(T.sum, { n: list.reduce((a, h) => a + h.n, 0), t: places.length })}</small>
      <div className="hold-list">{shown.map(([t, l]) => { const { main, sub } = placeParts(TILES[t].name); return (
        <button key={t} className="hold-row" onClick={() => go(t)}>
          <span className="hold-place">{sub ?? main}{sub && <small>{main}</small>}</span>
          <span className="hold-items">{l.map((h) => <span key={h.kind + (h.design ?? '')} title={holdName(h)}><Mark k={h.kind} size={13} />{h.design && now !== 'all' ? holdName(h) : h.max ? `${h.n}/${h.max}` : h.n}</span>)}</span>
        </button>); })}</div>
      {places.length > few && <button className="small" onClick={() => setFull(!full)}>{full ? say(T.less) : say(T.more, { n: places.length })}</button>}
    </div>
  );
}
