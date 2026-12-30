// Trading with another nation: who with, what goes, what comes, and what they think of it. Only what is on the table
// takes up room; everything else is one tap away as a chip.
import { useState } from 'react';
import type { GameState, Player } from '../shared/types';
import { TILES } from '../shared/map';
import { explainTrade } from '../shared/bot/personality';
import { fx } from '../shared/engine/finance';
import { relationOf } from '../shared/engine/worldrules';
import { Amt, Stepper } from './Amount';
import { compact, why } from './help';
import { Fold, useExit } from './motion';
import { act } from './net';
import { Blink } from './Waiting';
import { StepNote } from './Pebbles';
import { Icon, type IconName } from './ui-icons';
import { bare, say, type M } from './guide/say';
import { placeParts } from './i18n';

const placeOf = (tile: number) => { const n = placeParts(TILES[tile].name); return n.sub ?? n.main; };

const GOODS = ['dev', 'grain', 'iron', 'oil', 'uranium'] as const;
type Good = (typeof GOODS)[number];
type Basket = Partial<Record<Good, number>>;
const NAME: Record<Good, M> = { dev: ['Money', '자금', 'Деньги', '资金'], grain: ['Grain', '곡물', 'Зерно', '粮食'], iron: ['Iron', '철', 'Железо', '铁'], oil: ['Oil', '석유', 'Нефть', '石油'], uranium: ['Uranium', '우라늄', 'Уран', '铀'] };
const T = {
  who: ['Trade with', '거래 상대', 'С кем торговать', '交易对象'], give: ['You give', '내가 주는 것', 'Вы отдаёте', '你给出'], take: ['You get', '내가 받는 것', 'Вы получаете', '你得到'],
  pickGive: ['Tap what you want to give.', '줄 것을 눌러 담으세요.', 'Нажмите на то, что отдаёте.', '点选要给出的物品。'], pickTake: ['Tap what you want from {a}.', '{a}에게서 받을 것을 눌러 담으세요.', 'Нажмите на то, что хотите получить от {a}.', '点选想从 {a} 得到的物品。'],
  bare: ['{a} has nothing to trade.', '{a}에게는 거래할 것이 없어요.', 'У {a} нечего взять.', '{a} 没有可交易的物品。'],
  has: ['of {n}', '보유 {n}', 'из {n}', '共 {n}'], out: ['Take {a} off', '{a} 빼기', 'Убрать: {a}', '移除{a}'],
  cities: ['Cities in {p}', '{p} 도시', 'Города: {p}', '{p}的城市'], units: ['{n} selected units', '고른 유닛 {n}기', 'Выбранные войска: {n}', '所选部队 {n}'],
  map: ['To give a city or units, select them on the map first.', '도시나 유닛을 주려면 지도에서 먼저 고르세요.', 'Чтобы отдать город или войска, сначала выберите их на карте.', '要给出城市或部队，请先在地图上选中。'],
  yes: ['{a} would likely accept', '{a}: 받아들일 것 같아요', '{a}: скорее всего, согласие', '{a} 很可能接受'], no: ['{a} would likely refuse', '{a}: 거절할 것 같아요', '{a}: скорее всего, отказ', '{a} 很可能拒绝'], risk: ['The price suits them, but they may still refuse if they are eyeing your land.', '값은 마음에 들어 해요. 다만 우리 땅을 노리고 있다면 거절할 수도 있어요.', 'Цена их устраивает, но они могут отказать, если присматриваются к вашим землям.', '价格合适，但如果他们觊觎你的领土，仍可能拒绝。'], reasons: ['Why', '이유', 'Почему', '原因'],
  send: ['Send offer', '제안 보내기', 'Отправить предложение', '发送提议'], from: ['Offer from {a}', '{a}의 제안', 'Предложение от {a}', '{a} 的提议'], mine: ['Your offer to {a}', '{a}에게 보낸 제안', 'Ваше предложение для {a}', '你给 {a} 的提议'],
  units2: ['{n} units', '유닛 {n}기', 'войск: {n}', '部队 {n}'], cities2: ['{n} cities in {p}', '{p} 도시 {n}개', 'городов: {n} ({p})', '{p} {n} 座城市'], nothing: ['nothing', '없음', 'ничего', '无'],
} satisfies Record<string, M>;
const whole = (k: Good, n: number) => (k === 'dev' ? Math.floor(n * 10 + 1e-6) / 10 : Math.floor(n + 1e-6));

function Bundle({ b }: { b: GameState['trades'][number]['give'] }) {
  const res = GOODS.filter((k) => b.res[k]);
  return <span className="tradeitems">
    {res.map((k) => <span key={k} className="iconline"><Icon n={k} />{compact(b.res[k]!)}</span>)}
    {b.units.length > 0 && <span>{say(T.units2, { n: b.units.length })}</span>}
    {b.cities.map((c) => <span key={c.tile}>{say(T.cities2, { n: c.count, p: placeOf(c.tile) })}</span>)}
    {!res.length && !b.units.length && !b.cities.length && <span>{say(T.nothing)}</span>}
  </span>;
}

/** Offers on the table. Each says what comes and what goes, from where you sit. */
function Offers({ s, p }: { s: GameState; p: Player }) {
  const offers = useExit(s.trades, (x) => x.id);
  if (!offers.length) return null;
  const who = (id: string) => s.players.find((x) => x.id === id);
  return (
    <div className="section offers"><h3><Icon n="trade" size={14} />Open offers</h3>
      {offers.map(({ item: t, leaving }) => {
        const toMe = t.to === p.id, o = who(toMe ? t.from : t.to);
        return (
          <Fold key={t.id} leaving={leaving}><div className="offercard">
            <div className="offerhead" data-notr><i className="swatch" style={{ background: o?.color }} /><b>{say(toMe ? T.from : T.mine, { a: bare(o?.name) })}</b></div>
            <div className="offerrow" data-notr><small>{say(T.take)}</small><Bundle b={toMe ? t.give : t.take} /></div>
            <div className="offerrow" data-notr><small>{say(T.give)}</small><Bundle b={toMe ? t.take : t.give} /></div>
            <div className="offeract">{toMe ? <><Blink /><button onClick={() => act({ t: 'respondTrade', tradeId: t.id, accept: false })}>Decline</button>
              <button className="primary" onClick={() => act({ t: 'respondTrade', tradeId: t.id, accept: true })}>Accept</button></>
              : <button onClick={() => act({ t: 'cancelTrade', tradeId: t.id })}>Withdraw</button>}</div>
          </div></Fold>);
      })}
    </div>);
}

/** One side of the deal: the chosen goods with their amounts, and chips for the rest. */
function Side({ title, hint, has, basket, set, children, chips }: { title: string; hint: string; has: Record<Good, number>; basket: Basket; set: (b: Basket) => void; children?: React.ReactNode; chips?: React.ReactNode }) {
  const inIt = GOODS.filter((k) => basket[k] !== undefined), rest = GOODS.filter((k) => basket[k] === undefined && whole(k, has[k]) > 0);
  const drop = (k: Good) => { const n = { ...basket }; delete n[k]; set(n); };
  return (
    <div className="tside" data-notr>
      <b className="tsidehead">{title}</b>
      {inIt.map((k) => {
        const max = Math.max(whole(k, has[k]), k === 'dev' ? 0.1 : 1);
        return (
          <div key={k} className="titem">
            <span className="tname" data-tip={say(NAME[k])}><Icon n={k as IconName} size={24} /><small>{say(T.has, { n: compact(has[k]) })}</small></span>
            <Stepper label={`${title}: ${say(NAME[k])}`} min={k === 'dev' ? 0.1 : 1} max={max} decimals={k === 'dev' ? 1 : 0} value={Math.min(basket[k]!, max)} onChange={(n) => set({ ...basket, [k]: n })} />
            <button className="tout" aria-label={say(T.out, { a: say(NAME[k]) })} onClick={() => drop(k)}>✕</button>
          </div>);
      })}
      {children}
      {!inIt.length && !children && <small className="muted">{hint}</small>}
      {(rest.length > 0 || chips) && <div className="tchips">
        {rest.map((k) => <button key={k} aria-label={say(NAME[k])} data-tip={say(NAME[k])} onClick={() => set({ ...basket, [k]: Math.min(10, whole(k, has[k])) })}><Amt of={k as IconName} size={19} n={compact(has[k])} /></button>)}
        {chips}
      </div>}
    </div>);
}

export function TradeOffer({ s, p, sel, selUnits }: { s: GameState; p: Player; sel: number | null; selUnits: Set<string> }) {
  const others = s.players.filter((x) => !x.isIndependent && x.alive && x.id !== p.id);
  const [pick, setPick] = useState('');
  const o = others.find((x) => x.id === pick) ?? others[0];
  const [give, setGive] = useState<Basket>({});
  const [take, setTake] = useState<Basket>({});
  const [cities, setCities] = useState(0);
  const [withUnits, setWithUnits] = useState(false);
  const open = s.phase.startsWith('econ_');
  if (!o) return <Offers s={s} p={p} />;
  const own = sel !== null ? s.tiles[sel].cities[p.id] ?? 0 : 0, land = Math.min(cities, own), troops = withUnits ? [...selUnits] : [];
  // what is held may have shrunk since the amount was set
  const fit = (b: Basket, x: Player) => Object.fromEntries(GOODS.filter((k) => b[k]).map((k) => [k, Math.min(b[k]!, whole(k, x.res[k]))] as const).filter(([, n]) => n > 0));
  const deal = { give: { res: fit(give, p), units: troops, cities: land && sel !== null ? [{ tile: sel, count: land }] : [] }, take: { res: fit(take, o), units: [], cities: [] } };
  const empty = !Object.keys(deal.give.res).length && !troops.length && !land && !Object.keys(deal.take.res).length;
  const verdict = o.isBot && !empty ? explainTrade(s, o, { id: 'draft', from: p.id, to: o.id, ...deal }) : null;
  const send = async () => { if (await act({ t: 'proposeTrade', to: o.id, ...deal })) { setGive({}); setTake({}); setCities(0); setWithUnits(false); } };
  const out = (a: string, on: () => void) => <button className="tout" aria-label={say(T.out, { a })} onClick={on}>✕</button>;
  const gm = deal.give.res.dev ?? 0, tm = deal.take.res.dev ?? 0;
  const items = [
    land > 0 && <div key="c" className="titem"><span className="tname"><Icon n="city" size={18} /><span>{say(T.cities, { p: placeOf(sel!) })}<small>{say(T.has, { n: own })}</small></span></span>
      <Stepper label={say(T.cities, { p: placeOf(sel!) })} min={1} max={own} value={land} onChange={setCities} />{out(say(T.cities, { p: placeOf(sel!) }), () => setCities(0))}</div>,
    troops.length > 0 && <div key="u" className="titem"><span className="tname"><Icon n="land" size={18} /><span>{say(T.units, { n: troops.length })}</span></span>{out(say(T.units, { n: troops.length }), () => setWithUnits(false))}</div>,
  ].filter(Boolean);
  const chips = [
    own > 0 && !land && <button key="c" onClick={() => setCities(1)}><Icon n="city" size={15} />{say(T.cities, { p: placeOf(sel!) })}<small>{own}</small></button>,
    selUnits.size > 0 && !withUnits && <button key="u" onClick={() => setWithUnits(true)}><Icon n="land" size={15} />{say(T.units, { n: selUnits.size })}</button>,
  ].filter(Boolean);
  return (
    <>
      <Offers s={s} p={p} />
      <div className="section newoffer"><h3><Icon n="trade" size={14} />Make an offer</h3>
        {!open && <StepNote phase="econ_purchase">Trading opens during the economic phase.</StepNote>}
        <div className="natpick" role="radiogroup" aria-label={say(T.who)} data-notr>{others.map((x) => (
          <button key={x.id} role="radio" aria-checked={x.id === o.id} onClick={() => { if (x.id !== o.id) { setPick(x.id); setTake({}); } }}><i className="swatch" style={{ background: x.color }} />{bare(x.name)}</button>))}</div>
        <Side title={say(T.give)} hint={say(T.pickGive)} has={p.res} basket={give} set={setGive} chips={chips.length ? chips : undefined}>{items.length ? items : undefined}</Side>
        <i className="tswap" aria-hidden>⇅</i>
        <Side title={say(T.take)} hint={GOODS.some((k) => whole(k, o.res[k]) > 0) ? say(T.pickTake, { a: bare(o.name) }) : say(T.bare, { a: bare(o.name) })} has={o.res} basket={take} set={setTake} />
        {verdict && <div className={'tradeodds ' + (verdict.accept ? 'yes' : 'no')}>
          <b data-notr>{verdict.accept ? '✓' : '✗'} {say(verdict.accept ? T.yes : T.no, { a: bare(o.name) })}</b>
          {verdict.accept && o.botStyle === 'opportunist' && relationOf(s, o.id, p.id) < 40 && <span data-notr>{say(T.risk)}</span>}
          {!verdict.accept && <span>{verdict.reasons.at(-1)}</span>}
          {(verdict.accept || verdict.reasons.length > 1) && <details><summary data-notr>{say(T.reasons)}</summary>{(verdict.accept ? verdict.reasons : verdict.reasons.slice(0, -1)).map((r, i) => <span key={i}>{r}</span>)}</details>}
        </div>}
        <button className="primary deskgo" disabled={!open || empty} data-why={why([!open, 'Trading opens during the economic phase.'], [empty, 'Add something to the offer first'])} onClick={send} data-notr><span>{say(T.send)}</span><b>{bare(o.name)}</b></button>
        {(gm > 0 || tm > 0) && <small className="muted">{gm > 0 && <span>{`Your ${gm} is worth ${Math.round(gm * fx(p, o) * 10) / 10} in their money.`} </span>}{tm > 0 && <span>{`Their ${tm} is worth ${Math.round(tm * fx(o, p) * 10) / 10} in your money.`}</span>}</small>}
        <small className="muted" data-notr>{own || selUnits.size ? '' : say(T.map)}</small>
        <details className="more"><summary>How AI nations judge trades</summary>
          <ul className="tradehelp">
            <li>Money counts at the exchange rate, and a little more when their treasury runs dry.</li>
            <li>Each resource is worth 1 to them, up to 2 when they hold less than 20 of it. Uranium is worth 3, units twice their strength, a city 6.</li>
            <li>Neutral states accept small losses (up to 25%). Opportunists want an even deal. Merchants want 10% profit, expansionists 30%.</li>
            <li>Dictatorships swing with their mood: generous when cordial, demanding (50% profit) when hostile.</li>
            <li>Nobody trades with a nation they are about to attack or that attacked them in the last 3 turns, except neutral states. Making peace in chat lifts this.</li>
            <li>They must actually own what you ask for.</li>
          </ul>
        </details>
      </div>
    </>);
}
