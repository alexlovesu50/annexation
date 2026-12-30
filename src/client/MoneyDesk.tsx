// The treasury's counters: gold, new bonds, and the central bank's two levers. Each reads from top to bottom: what is,
// how much, what follows, one button.
import { useState } from 'react';
import type { GameState, Player } from '../shared/types';
import { BOND_TERM, coupon, debtOf, defaulted, feeOf, finOf, foreignHeld, goldPriceFor, offerParts, offered, yieldParts, yieldQuote } from '../shared/engine/finance';
import { Amt, Facts, Quick, Stepper } from './Amount';
import { BondAuctionView } from './MarketPanels';
import { Glide } from './motion';
import { why } from './help';
import { act } from './net';
import { Icon, Info } from './ui-icons';
import { say, type M } from './guide/say';

const r1 = (x: number) => Math.round(x * 10) / 10, down1 = (x: number) => Math.max(0, Math.floor(x * 10 + 1e-6) / 10);
const STEP = 'Only in the purchasing step of the economy phase';
const T = {
  have: ['You hold', '보유', 'В запасе', '持有'], price: ['Price', '시세', 'Цена', '价格'], perT: ['/ t', '/ t', '/ т', '/ 吨'], fee: ['Fee', '수수료', 'Комиссия', '手续费'],
  buy: ['Buy', '매수', 'Купить', '买入'], sell: ['Sell', '매도', 'Продать', '卖出'], tonnes: ['Tonnes of gold', '금 (톤)', 'Тонн золота', '黄金（吨）'],
  doBuy: ['Buy {n} t', '{n}t 매수', 'Купить {n} т', '买入 {n} 吨'], doSell: ['Sell {n} t', '{n}t 매도', 'Продать {n} т', '卖出 {n} 吨'],
  after: ['After', '거래 뒤', 'После сделки', '交易后'],
  bonds: ['Government bonds', '국채', 'Гособлигации', '国债'], now: ['Interest rate if you borrow now', '지금 빌리면 낼 금리', 'Ставка, если занять сейчас', '现在借款的利率'],
  nowWhy: ['It stays the same until you repay. Loans you already have keep their own rate.', '갚을 때까지 이 금리로 고정돼요. 이미 빌린 돈의 금리는 그대로예요.', 'Она не меняется до погашения. По старым займам ставка прежняя.', '还清之前利率不变，已有债务的利率也不变。'],
  avg: ['Average rate', '평균 금리', 'Средняя ставка', '平均利率'], year: ['{n}% a year', '연 {n}%', '{n}% в год', '年 {n}%'],
  up: ['up {n} points since last turn', '지난 턴보다 {n}%p 올랐어요', '+{n} п. п. за ход', '比上回合高 {n} 个百分点'], down: ['down {n} points since last turn', '지난 턴보다 {n}%p 내렸어요', '−{n} п. п. за ход', '比上回合低 {n} 个百分点'], flat: ['same as last turn', '지난 턴과 같아요', 'как на прошлом ходу', '与上回合持平'],
  issue: ['Issue bonds', '국채 발행', 'Выпуск облигаций', '发行国债'], amount: ['Amount to borrow', '빌릴 금액', 'Сумма займа', '借款金额'],
  interest: ['Interest', '이자', 'Проценты', '利息'], aTurn: ['/ turn', '/ 턴', '/ ход', '/ 回合'],
  due: ['Repay', '갚는 때', 'Вернуть', '偿还'], after8: ['in {n} turns', '{n}턴 뒤', 'через {n} ходов', '{n} 回合后'], doIssue: ['Issue bonds and borrow', '국채 발행해서 빌리기', 'Занять под облигации', '发行国债借款'],
  dearer: ['{n} points dearer because you borrow a lot at once. Smaller loans over several turns cost less.', '한 번에 많이 빌려서 {n}%p 비싸졌어요. 여러 턴에 나눠 빌리면 싸져요.', 'На {n} п. п. дороже: сумма велика. Занимать частями в разные ходы дешевле.', '一次借得多，利率高了 {n} 个百分点。分几回合借更便宜。'],
  cheaper: ['Friendly nations lend to you {n} points cheaper.', '우호국 덕분에 {n}%p 싸게 빌려요.', 'Дружественные страны дают на {n} п. п. дешевле.', '友好国家让利率低了 {n} 个百分点。'],
  lift: ['Money borrowed in one turn has one rate, so the {m} you borrowed earlier this turn also goes to {n}%.', '같은 턴에 빌린 돈은 금리가 같아요. 이번 턴에 먼저 빌린 {m}도 연 {n}%가 돼요.', 'У займов одного хода одна ставка: занятые ранее в этот ход {m} тоже подорожают до {n}%.', '同一回合的借款利率相同：本回合先借的 {m} 也会变为 {n}%。'],
  owe: ['Debt to repay', '갚을 빚', 'Долг к возврату', '待还债务'], left: ['Still owed', '남은 빚', 'Осталось', '剩余债务'],
  dueIn: ['Due in {n} turns', '{n}턴 뒤 만기', 'Срок: ход {t}', '{n} 回合后到期'], dueNext: ['Due next turn', '다음 턴 만기', 'Срок: следующий ход', '下回合到期'],
  fixed: ['fixed at {n}% when borrowed', '빌릴 때 {n}%로 고정', 'ставка при займе: {n}%', '借入时锁定 {n}%'], repay: ['Repay', '갚기', 'Вернуть', '偿还'],
  fixedWhy: ['The yield is set on the day you borrow and stays until you repay. Later changes only affect new loans.', '금리는 빌린 날 정해져서 갚을 때까지 그대로예요. 나중에 국채 금리가 바뀌어도 새로 빌리는 돈만 달라져요.', 'Ставка фиксируется в день займа и не меняется до погашения. Текущая доходность влияет только на новые займы.', '利率在借入当天锁定，直到还清都不变。当前国债利率变动只影响新借款。'],
  lenders: ['Lent by', '빌려준 곳', 'Кредиторы', '出借方'], homeSavers: ['home savers', '국내', 'свои граждане', '国内'],
  bank: ['Central bank', '중앙은행', 'Центральный банк', '中央银行'],
  who: ['Who lends, and why this yield', '누가 빌려주고, 금리는 왜 이런지', 'Кто даёт в долг и почему под такую ставку', '谁在出借，利率从何而来'],
  lower: ['Make new loans cheaper', '새로 빌릴 금리 낮추기', 'Удешевить новые займы', '降低新借款的利率'], doLower: ['Lower it', '금리 낮추기', 'Снизить', '降低'], points: ['{n} points', '금리 {n}%p', '{n} п. п.', '利率 {n} 个百分点'],
  support: ['Paid from the treasury. Only loans you take from now on get cheaper; the debt you have stays as it is. The effect halves every turn, so do it just before you borrow. Stability also rises a little.', '국고의 돈을 써요. 앞으로 빌릴 돈의 금리만 내려가고 지금 있는 빚은 그대로예요. 효과가 턴마다 절반으로 줄어서 국채를 발행하기 직전에 쓰면 좋아요. 안정도도 조금 올라요.', 'Платит казна. Дешевеют только будущие займы, нынешний долг не меняется. Эффект каждый ход слабеет вдвое, поэтому делайте это прямо перед займом. Стабильность тоже немного растёт.', '由国库出钱。只降低今后借款的利率，现有债务不变。效果每回合减半，最好在发行国债前使用。稳定度也会略升。'],
  least: ['The yield will not fall any further this way.', '이 방법으로는 더 내려가지 않아요.', 'Так ставку больше не снизить.', '用这种方法已无法再降。'],
  print: ['Print money to cut debt (QE)', '돈 찍어 빚 줄이기 (양적완화)', 'Погасить долг новыми деньгами (QE)', '印钞减债（量化宽松）'], doPrint: ['Cut debt', '빚 줄이기', 'Сократить', '减债'],
  qe: ['Costs the treasury nothing: new money wipes out debt you have now. In return prices rise and the currency weakens.', '국고의 돈은 들지 않아요. 새 돈을 찍어 지금 있는 빚을 없애요. 대신 물가가 오르고 통화가 약해져요.', 'Казна ничего не тратит: нынешний долг гасят новые деньги. Зато растут цены и слабеет валюта.', '不花国库的钱：用新印的钱抵消现有债务。代价是物价上涨、货币走弱。'],
} satisfies Record<string, M>;

export function GoldDesk({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const f = finOf(p), px = goldPriceFor(s, p), fee = feeOf(p);
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [want, setWant] = useState(1);
  const max = side === 'buy' ? down1(p.res.dev / (px * (1 + fee))) : f.gold;
  const n = max >= 0.1 ? Math.min(want, max) : want;
  const sum = r1(px * n * (side === 'buy' ? 1 + fee : 1 - fee)), short = max < 0.1 || n > max;
  return (
    <div className="section golddesk desk" data-side={side}>
      <h3><Icon n="treasury" size={14} />{'Buy & sell gold'}</h3>
      <Info text="Gold keeps its value from turn to turn. Its price rises when the world is at war. It also lowers your bond yields and props up your currency." />
      <Facts of={[[say(T.have), <Amt of="treasury" n={f.gold} />], [say(T.price), <><Amt of="dev" n={px} /> {say(T.perT)}</>], [say(T.fee), `${Math.round(fee * 1000) / 10}%`]]} />
      <Glide className="seg">{(['buy', 'sell'] as const).map((k) => <button key={k} className={side === k ? 'on' : ''} aria-pressed={side === k} onClick={() => setSide(k)} data-notr>{say(T[k])}</button>)}</Glide>
      <Stepper label={say(T.tonnes)} icon="treasury" min={0.1} max={max >= 0.1 ? max : undefined} decimals={1} value={n} onChange={setWant} />
      <Quick vals={[1, 5, 10]} value={n} onPick={setWant} max={max} />
      <button className={'primary deskgo ' + side} disabled={!buying || short} aria-label={say(side === 'buy' ? T.doBuy : T.doSell, { n })} data-why={why([!buying, STEP], [short, side === 'buy' ? 'Not enough money' : 'You do not hold that much gold'])} data-notr
        onClick={() => act({ t: 'tradeGold', tonnes: side === 'buy' ? n : -n })}><span>{say(T[side])}</span><b><Amt of={side === 'buy' ? 'dev' : 'treasury'} n={'−' + (side === 'buy' ? sum : n)} /><i aria-hidden>→</i><Amt of={side === 'buy' ? 'treasury' : 'dev'} n={'+' + (side === 'buy' ? n : sum)} /></b></button>
      {!short && <small className="muted deskafter" data-notr>{say(T.after)} <Amt of="dev" n={r1(p.res.dev + (side === 'buy' ? -sum : sum))} /><Amt of="treasury" n={r1(f.gold + (side === 'buy' ? n : -n))} /></small>}
    </div>);
}

const HOW = 'What new bonds would pay now, per year. Rises with debt against your economy, low stability, war, inflation above 2%, a weak currency, and large issues at once; gold reserves and backing the bond market lower it.';

/** One figure leads, and only one: what the nation pays if it borrows the chosen sum now. How it comes about is folded away. */
export function BondDesk({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const [amt, setAmt] = useState(10);
  const f = finOf(p), fair = yieldQuote(s, p), was = f.bankHist?.filter((h) => h.turn < s.turn).at(-1)?.bond, ch = was === undefined ? null : r1(fair - was);
  const broke = defaulted(s, p), rate = yieldQuote(s, p, amt), gap = r1(rate - offerParts(s, p).fair);
  const early = offered(p).filter((b) => b.rate < rate), lifted = r1(early.reduce((a, b) => a + b.amount, 0));
  return (
    <div className="section bonddesk desk">
      <h3><Icon n="log" size={14} /><span data-notr>{say(T.bonds)}</span></h3>
      <Info text={HOW} />
      <div className="ratenow" data-notr><span>{say(T.now)}</span><b>{say(T.year, { n: broke ? fair : rate })}</b>
        {ch !== null && <small className={ch > 0 ? 'down' : ch < 0 ? 'up' : ''}>{ch ? (ch > 0 ? '▲ ' : '▼ ') + say(ch > 0 ? T.up : T.down, { n: Math.abs(ch) }) : say(T.flat)}</small>}
        <small className="ratenote">{say(T.nowWhy)}</small></div>
      {broke ? <div className="landbad">{`In default: no lending until turn ${f.defaultedUntil}.`}</div> : <>
        <h4 data-notr>{say(T.issue)}</h4>
        <Stepper label={say(T.amount)} icon="dev" min={0.5} max={500} decimals={1} value={amt} onChange={setAmt} />
        <Quick vals={[10, 25, 50, 100]} value={amt} onPick={setAmt} />
        <Facts of={[[say(T.interest), <><Amt of="dev" n={coupon(amt, rate)} /> {say(T.aTurn)}</>], [say(T.due), say(T.after8, { n: BOND_TERM })]]} />
        {(gap >= 0.5 || gap <= -0.1) && <small className="muted ratewhy" data-notr>{say(gap > 0 ? T.dearer : T.cheaper, { n: Math.abs(gap) })}</small>}
        {lifted > 0 && <small className="muted ratewhy" data-notr>{say(T.lift, { m: lifted, n: rate })}</small>}
        <button className="primary deskgo" disabled={!buying} data-why={STEP} data-notr onClick={() => act({ t: 'issueBonds', amount: amt })}><span>{say(T.doIssue)}</span><b><Amt of="dev" n={'+' + amt} /></b></button>
        <details className="more"><summary data-notr>{say(T.who)}</summary><BondAuctionView s={s} p={p} amount={amt} /></details>
      </>}
    </div>);
}

/** What was borrowed before: how much is left, what it costs a turn and when it falls due, the soonest first. */
export function DebtDesk({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const list = [...finOf(p).bonds].sort((a, b) => a.due - b.due);
  if (!list.length) return null;
  const when = (due: number) => (due - s.turn <= 1 ? say(T.dueNext) : say(T.dueIn, { n: due - s.turn, t: due }));
  const abroad: Record<string, number> = {};
  for (const b of list) for (const [id, a] of Object.entries(b.held ?? {})) abroad[id] = (abroad[id] ?? 0) + a;
  const home = r1(list.reduce((a, b) => a + b.amount - foreignHeld(b), 0));
  return (
    <div className="section debtdesk">
      <h3><Icon n="collect" size={14} /><span data-notr>{say(T.owe)}</span></h3>
      <Info text={say(T.fixedWhy)} />
      <Facts of={[[say(T.left), <Amt of="dev" n={debtOf(p)} />], [say(T.avg), say(T.year, { n: r1(list.reduce((a, b) => a + b.amount * b.rate, 0) / list.reduce((a, b) => a + b.amount, 0)) })], [say(T.interest), <><Amt of="dev" n={r1(list.reduce((a, b) => a + coupon(b.amount, b.rate), 0))} /> {say(T.aTurn)}</>]]} />
      <ul className="debts" data-notr>{list.map((b) => (
        <li key={b.id}>
          <b><Amt of="dev" n={b.amount} /></b>
          <span>{when(b.due)}<small>{say(T.fixed, { n: b.rate })}</small></span>
          <button className="small" disabled={!buying || p.res.dev < b.amount} data-why={why([!buying, STEP], [p.res.dev < b.amount, 'Not enough money'])} onClick={() => act({ t: 'repayBond', bondId: b.id })}>{say(T.repay)}</button>
        </li>))}</ul>
      <small className="muted lenders" data-notr>{say(T.lenders)}: {[...(home > 0 ? [<span key="home">{say(T.homeSavers)} {home}</span>] : []), ...Object.entries(abroad).map(([id, a]) => { const q = s.players.find((x) => x.id === id); return <span key={id} style={{ color: `color-mix(in srgb, ${q?.color ?? '#999'} 55%, #fff)` }}>{q?.name ?? id} {r1(a)}</span>; })].flatMap((x, k) => (k ? [' · ', x] : [x]))}</small>
    </div>);
}

export const CENTRAL_BANK = T.bank;
/** The central bank's two levers: treasury money makes new loans cheaper, new money wipes out old ones. */
export function BankLevers({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const f = finOf(p), debt = debtOf(p);
  const [sup, setSup] = useState(5);
  const [qe, setQe] = useState(5);
  const was = yieldParts(s, p).fair, will = yieldParts(s, { ...p, fin: { ...f, creditSupport: (f.creditSupport ?? 0) + sup } }).fair;
  return (<>
    <div className="lever one told"><b data-notr>{say(T.lower)}</b><em data-notr className={will < was ? 'up' : ''}>{will < was && say(T.points, { n: '−' + r1(was - will) })}</em><small data-notr>{say(T.support)}{will >= was && ' ' + say(T.least)}</small>
      <div className="leverline"><Stepper label={say(T.lower)} icon="dev" min={0.5} max={1000} decimals={1} value={sup} onChange={setSup} />
        <button disabled={!buying || p.res.dev < sup} data-why={why([!buying, STEP], [p.res.dev < sup, 'Not enough money'])} onClick={() => act({ t: 'creditSupport', dev: sup })} data-notr>{say(T.doLower)}</button></div></div>
    <div className="lever one told"><b data-notr>{say(T.print)}</b>{debt > 0 && <em data-notr>{say(T.owe)} {debt} → {r1(Math.max(0, debt - qe))}</em>}<small data-notr>{say(T.qe)}</small>
      <div className="leverline"><Stepper label={say(T.print)} icon="dev" min={0.5} max={1000} decimals={1} value={qe} onChange={setQe} />
        <button disabled={!buying || debt < qe} data-why={why([!buying, STEP], [debt < qe, 'Your debt is smaller than that'])} onClick={() => act({ t: 'quantitativeEasing', amount: qe })} data-notr>{say(T.doPrint)}</button></div></div>
  </>);
}
