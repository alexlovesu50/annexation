/** What was built where: the buildings of the territory in front. */
import { useEffect, useMemo, useState } from 'react';
import type { GameState, Player } from '../shared/types';
import { HOLD_KINDS, holdAbout, holdCount, holdName, holdingsAndRoom, matches, type Hit, type HoldKind } from './holdings';
import { bare, say, type M } from './guide/say';
import { t as tr } from './i18n';
import { Icon } from './ui-icons';
import { Cost, canAfford } from './help';
import { act } from './net';
import { buyable, offerFor, refused, QB } from './quickBuy';

const T: Record<string, M> = {
  here: ['Built here', '이곳에 있는 것', 'Что здесь построено', '此处建筑'],
  shared: ['shared territory', '여러 나라가 함께 있는 영토', 'спорная территория', '多国共处地区'],
  capital: ['capital', '수도', 'столица', '首都'],
};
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
