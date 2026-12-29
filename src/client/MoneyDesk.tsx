// The treasury's counters: gold, new bonds, and the central bank's two levers. Each reads from top to bottom: what is,
// how much, what follows, one button.
import { useState } from 'react';
import type { GameState, Player } from '../shared/types';
import { BOND_TERM, coupon, debtOf, defaulted, feeOf, finOf, goldPriceFor, yieldQuote } from '../shared/engine/finance';
import { Facts, Quick, Stepper } from './Amount';
import { BondAuctionView } from './MarketPanels';
import { Glide } from './motion';
import { why } from './help';
import { act } from './net';
import { Icon, Info } from './ui-icons';
import { say, type M } from './guide/say';

const r1 = (x: number) => Math.round(x * 10) / 10, down1 = (x: number) => Math.max(0, Math.floor(x * 10 + 1e-6) / 10);
const STEP = 'Only in the purchasing step of the economy phase';
const T = {
  have: ['You hold', '보유', 'В запасе', '持有'], price: ['Price', '시세', 'Цена', '价格'], perT: ['{n} / t', '{n} / t', '{n} / т', '{n} / 吨'], t: ['t', 't', 'т', '吨'], fee: ['Fee', '수수료', 'Комиссия', '手续费'],
  buy: ['Buy', '매수', 'Купить', '买入'], sell: ['Sell', '매도', 'Продать', '卖出'], tonnes: ['Tonnes of gold', '금 (톤)', 'Тонн золота', '黄金（吨）'],
  doBuy: ['Buy {n} t', '{n}t 매수', 'Купить {n} т', '买入 {n} 吨'], doSell: ['Sell {n} t', '{n}t 매도', 'Продать {n} т', '卖出 {n} 吨'],
  after: ['Then you have {m} money and {g} t of gold.', '거래 뒤 자금 {m}, 금 {g}t', 'После сделки: деньги {m}, золото {g} т.', '交易后：资金 {m}，黄金 {g} 吨'],
  issue: ['Issue bonds', '채권 발행', 'Выпуск облигаций', '发行债券'], amount: ['Amount to borrow', '빌릴 금액', 'Сумма займа', '借款金额'],
  rate: ['Yield', '이율', 'Доходность', '收益率'], year: ['{n}% a year', '연 {n}%', '{n}% в год', '年 {n}%'], interest: ['Interest', '이자', 'Проценты', '利息'], aTurn: ['{n} a turn', '턴마다 {n}', '{n} за ход', '每回合 {n}'],
  due: ['Repay', '상환', 'Погашение', '偿还'], onTurn: ['turn {n}', '{n}턴', 'ход {n}', '第 {n} 回合'], doIssue: ['Borrow {n}', '{n} 빌리기', 'Занять {n}', '借入 {n}'],
  who: ['Who buys, and why this yield', '누가 사고, 이율은 왜 이런지', 'Кто покупает и почему такая доходность', '谁在购买，收益率从何而来'],
  support: ['Supports the bond market: yields fall and the public calms down. Fades by half each turn.', '채권 시장을 떠받쳐 이율을 낮추고 민심을 달래요. 효과는 턴마다 절반씩 줄어요.', 'Поддерживает рынок облигаций: доходность падает, народ спокойнее. Каждый ход слабеет вдвое.', '支撑债券市场：收益率下降，民心安定。效果每回合减半。'],
  active: ['Working now: {n}', '지금 효과 {n}', 'Действует: {n}', '当前效果 {n}'],
  qe: ['Buys back your bonds with new money: debt falls at once, but prices rise and the currency weakens.', '새로 찍은 돈으로 내 채권을 사들여요. 빚은 바로 줄지만 물가가 오르고 통화가 약해져요.', 'Выкупает облигации на новые деньги: долг сразу падает, но растут цены и слабеет валюта.', '用新发货币回购债券：债务立即下降，但物价上涨、货币走弱。'],
} satisfies Record<string, M>;

export function GoldDesk({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const f = finOf(p), px = goldPriceFor(s, p), fee = feeOf(p);
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [want, setWant] = useState(1);
  const max = side === 'buy' ? down1(p.res.dev / (px * (1 + fee))) : f.gold;
  const n = max >= 0.1 ? Math.min(want, max) : want;
  const sum = r1(px * n * (side === 'buy' ? 1 + fee : 1 - fee)), short = max < 0.1 || n > max;
  return (
    <div className="section golddesk desk">
      <h3><Icon n="treasury" size={14} />{'Buy & sell gold'}</h3>
      <Facts of={[[say(T.have), `${f.gold} ${say(T.t)}`], [say(T.price), say(T.perT, { n: px })], [say(T.fee), `${Math.round(fee * 1000) / 10}%`]]} />
      <Glide className="seg">{(['buy', 'sell'] as const).map((k) => <button key={k} className={side === k ? 'on' : ''} aria-pressed={side === k} onClick={() => setSide(k)} data-notr>{say(T[k])}</button>)}</Glide>
      <Stepper label={say(T.tonnes)} unit={say(T.t)} min={0.1} max={max >= 0.1 ? max : undefined} decimals={1} value={n} onChange={setWant} />
      <Quick vals={[1, 5, 10]} value={n} onPick={setWant} max={max} unit={say(T.t)} />
      <button className="primary deskgo" disabled={!buying || short} data-why={why([!buying, STEP], [short, side === 'buy' ? 'Not enough money' : 'You do not hold that much gold'])} data-notr
        onClick={() => act({ t: 'tradeGold', tonnes: side === 'buy' ? n : -n })}><span>{say(side === 'buy' ? T.doBuy : T.doSell, { n })}</span><b>{side === 'buy' ? '−' : '+'}{sum}</b></button>
      {!short && <small className="muted deskafter" data-notr>{say(T.after, { m: r1(p.res.dev + (side === 'buy' ? -sum : sum)), g: r1(f.gold + (side === 'buy' ? n : -n)) })}</small>}
    </div>);
}

export function BondDesk({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const [amt, setAmt] = useState(10);
  const broke = defaulted(s, p);
  if (broke) return null;
  const rate = yieldQuote(s, p, amt);
  return (
    <div className="section bonddesk desk">
      <h3><Icon n="treasury" size={14} /><span data-notr>{say(T.issue)}</span></h3>
      <Info text="Borrowed money can build (which heats prices), steady your markets, or be invested abroad." />
      <Stepper label={say(T.amount)} min={0.5} max={500} decimals={1} value={amt} onChange={setAmt} />
      <Quick vals={[10, 25, 50, 100]} value={amt} onPick={setAmt} />
      <Facts of={[[say(T.rate), say(T.year, { n: rate })], [say(T.interest), say(T.aTurn, { n: coupon(amt, rate) })], [say(T.due), say(T.onTurn, { n: s.turn + BOND_TERM })]]} />
      <button className="primary deskgo" disabled={!buying} data-why={STEP} data-notr onClick={() => act({ t: 'issueBonds', amount: amt })}><span>{say(T.doIssue, { n: amt })}</span><b>+{amt}</b></button>
      <details className="more"><summary data-notr>{say(T.who)}</summary><BondAuctionView s={s} p={p} amount={amt} /></details>
    </div>);
}

/** The central bank's credit support and bond buyback. */
export function BankLevers({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const f = finOf(p), debt = debtOf(p);
  const [sup, setSup] = useState(5);
  const [qe, setQe] = useState(5);
  void s;
  return (<>
    <div className="lever"><b>Credit support</b>{(f.creditSupport ?? 0) > 0 && <em data-notr>{say(T.active, { n: f.creditSupport! })}</em>}<small data-notr>{say(T.support)}</small>
      <div className="leverline"><Stepper label="Credit support" min={0.5} max={1000} decimals={1} value={sup} onChange={setSup} />
        <button disabled={!buying || p.res.dev < sup} data-why={why([!buying, STEP], [p.res.dev < sup, 'Not enough money'])} onClick={() => act({ t: 'creditSupport', dev: sup })}>Support</button></div></div>
    <div className="lever"><b>Bond buyback (QE)</b><small data-notr>{say(T.qe)}</small>
      <div className="leverline"><Stepper label="Bond buyback (QE)" min={0.5} max={1000} decimals={1} value={qe} onChange={setQe} />
        <button disabled={!buying || debt < qe} data-why={why([!buying, STEP], [debt < qe, 'Your debt is smaller than that'])} onClick={() => act({ t: 'quantitativeEasing', amount: qe })}>Buy back</button></div></div>
  </>);
}
