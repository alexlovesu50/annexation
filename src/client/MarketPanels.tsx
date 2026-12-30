// Sector stock markets and the government bond auction (Economy tab).
import { Amt } from './Amount';
import { Stepper } from './Amount';
import { say, type M } from './guide/say';
import { useState } from 'react';
import type { GameState, Player, Sector } from '../shared/types';
import { bondAuction, bondHoldings, holdingValue, offerParts } from '../shared/engine/finance';
import { DUMP_SHUN, dumpOf } from '../shared/engine/comeback';
import { SECTORS, SECTOR_ICON, SECTOR_NAME, techGap } from '../shared/engine/sectors';
import { has } from '../shared/tech';
import { act } from './net';
import { Icon, Info } from './ui-icons';

const sgn = (x: number, d = 1) => `${x >= 0 ? '+' : ''}${x.toFixed(d)}`;

function Spark({ pts, color }: { pts: number[]; color: string }) {
  if (pts.length < 2) return <svg className="spark" viewBox="0 0 60 18" />;
  const lo = Math.min(...pts), hi = Math.max(...pts), k = hi - lo || 1;
  const d = pts.map((v, i) => `${((58 * i) / (pts.length - 1) + 1).toFixed(1)},${(16 - (14 * (v - lo)) / k).toFixed(1)}`).join(' ');
  return <svg className="spark" viewBox="0 0 60 18" preserveAspectRatio="none"><polyline points={d} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" /></svg>;
}

/** Each nation's market split into six sectors, with what moved each one last turn. */
export function SectorMarkets({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const nations = s.players.filter((x) => !x.isIndependent && x.alive && x.fin?.sectors);
  const [who, setWho] = useState(p.id);
  const [amt, setAmt] = useState(5);
  const n = nations.find((x) => x.id === who) ?? nations[0];
  if (!n) return null;
  const canTrade = has(p, 'stock_exchange') && buying;
  const f = p.fin;
  return (
    <div className="section">
      <h3><Icon n="chart" size={14} />{'Shares by industry'}</h3>
      <Info text="Each market is six sectors. A sector's price follows its earnings (what it produces and how fast consumers spend as the economy grows) times what investors will pay for its future: government investment in the sector, its technology lead or gap against the best rival nation, stability and interest rates. The national index is their weighted mix." />
      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
        {nations.map((x) => <button key={x.id} className={'small' + (x.id === n.id ? ' on' : '')} onClick={() => setWho(x.id)}><span className="swatch" style={{ background: x.color }} /> {x.name}</button>)}
      </div>
      <div className="sectors">
        {SECTORS.map((sec) => {
          const st = n.fin!.sectors![sec];
          if (!st) return null;
          const d = st.drivers ?? {};
          const gap = techGap(s, n, sec);
          const key = `${n.id}.${sec}`, held = f?.stocks[key] ?? 0;
          return (
            <SectorRow key={sec} sec={sec} color={n.color} idx={st.idx} hist={st.hist ?? []} change={d.change ?? 0}
              drivers={[['🏭', 'Output', d.output ?? 0], ['🛍', 'Consumers', d.consumers ?? 0], ['🏗', 'Government investment', d.invest ?? 0], ['🔬', 'Tech lead (+) / gap (−) vs the best rival', gap * 100]]}
              trade={canTrade ? <>
                <button className="small tobuy" disabled={p.res.dev < amt} data-why={'Not enough money'} onClick={() => act({ t: 'invest', nation: n.id, dev: amt, sector: sec })}>+ <Amt of="dev" n={amt} /></button>
                {held > 0 && <button className="small tosell" onClick={() => act({ t: 'divest', nation: key, shares: held })} data-tip={`Sell all (worth ${holdingValue(s, p, key, held)})`}>{'Sell'}</button>}
              </> : held > 0 ? <span className="muted">{holdingValue(s, p, key, held)}</span> : null} />
          );
        })}
      </div>
      {canTrade && <div className="fin-row"><span>{'Invest per click'}</span><Stepper label="Invest per click" min={0.5} max={1000} decimals={1} value={amt} onChange={setAmt} /></div>}
    </div>
  );
}

function SectorRow({ sec, color, idx, hist, change, drivers, trade }: { sec: Sector; color: string; idx: number; hist: number[]; change: number; drivers: [string, string, number][]; trade: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <span className="clickable" onClick={() => setOpen(!open)} data-tip="Show what moved it">{SECTOR_ICON[sec]} {SECTOR_NAME[sec]}</span>
      <Spark pts={hist} color={color} />
      <span><b>{Math.round(idx)}</b> <small className={change >= 0 ? 'up' : 'down'}>{sgn(change)}%</small></span>
      <span className="row" style={{ gap: 3 }}>{trade}</span>
      {open && <div className="secdrv">{drivers.map(([ic, label, v]) => <span key={label} data-tip={label} className={v >= 0.05 ? 'up' : v <= -0.05 ? 'down' : ''}>{ic} {sgn(v, 0)}</span>)}</div>}
    </>
  );
}

const nameOf = (s: GameState, id: string) => (id === 'home' ? 'Home savers' : id === 'market' ? 'Open market' : s.players.find((x) => x.id === id)?.name ?? id);
const colorOf = (s: GameState, id: string) => (id === 'home' ? '#64748b' : id === 'market' ? '#ef4444' : s.players.find((x) => x.id === id)?.color ?? '#999');

/** Where the policy rate puts your yield, and who would buy an issue of `amount` at what yield. */
export function BondAuctionView({ s, p, amount }: { s: GameState; p: Player; amount: number }) {
  const parts = offerParts(s, p);
  const auc = bondAuction(s, p, amount);
  return (
    <div>
      <div className="muted" style={{ fontSize: 12 }} data-tip="Two-year bonds follow your policy rate (and a little of the world's), plus what lenders charge for your risk.">
        {'Policy-rate base'} {parts.policy.toFixed(2)}% {parts.premium >= 0 ? '+' : '−'} {'risk premium'} {Math.abs(parts.premium).toFixed(2)}%p = <b>{parts.fair}%</b>
      </div>
      <div className="ytrack" data-tip={`Bid-to-cover ${auc.cover}: bids for ${auc.cover}× the issue`}>
        {auc.fills.map((x, i) => <i key={i} style={{ width: `${(100 * x.amount) / amount}%`, background: colorOf(s, x.by) }} data-tip={`${nameOf(s, x.by)}: ${x.amount} at ${x.ask}%`} />)}
      </div>
      <div className="auction">
        <span className="hd">{'Buyer'}</span><span className="hd">{'Amount'}</span><span className="hd">{'Asks'}</span>
        {auc.fills.map((x, i) => <Frag3 key={i} a={<><span className="swatch" style={{ background: colorOf(s, x.by) }} /> {nameOf(s, x.by)}</>} b={x.amount} c={`${x.ask}%`} />)}
        <span className="clear">{'Clearing yield'}</span><span /><span className="clear">{auc.rate}%</span>
      </div>
      <div className="muted" style={{ fontSize: 11.5 }}>{'Bid-to-cover'} {auc.cover} · {'Everyone gets the last accepted yield: the less others buy, the more you pay.'}</div>
    </div>
  );
}
const Frag3 = ({ a, b, c }: { a: React.ReactNode; b: number; c: string }) => <><span>{a}</span><span>{b}</span><span>{c}</span></>;

const BID = { title: ["Other nations' bonds", '다른 나라 국채', 'Облигации других стран', '他国国债'], about: ['Lend your money to other nations and earn interest.', '다른 나라에 돈을 빌려주고 이자를 받아요.', 'Давайте деньги в долг другим странам и получайте проценты.', '把钱借给其他国家，赚取利息。'],
  back: ['Money to come back', '돌려받을 돈', 'Вам вернут', '待收回'], gets: ['{r}% a year', '연 {r}%', '{r}% в год', '年 {r}%'], dueIn: ['in {n} turns', '{n}턴 뒤', 'ход {t}', '{n} 回合后'], dueNext: ['next turn', '다음 턴', 'след. ход', '下回合'],
  dump: ['Sell all of {n}', '{n} 국채 모두 팔기', 'Продать все: {n}', '全部抛售：{n}'], dumpTip: ['Sold at nine tenths of their worth.', '제값의 90%에 팔려요.', 'Продажа за 90% стоимости.', '按价值的九成售出。'],
  dumpAbout: ['Selling them all weakens that nation: its currency and shares fall, and you no longer count as a holder. Relations −10, and you buy none of its bonds for {n} turns.', '모두 팔면 그 나라의 통화와 주가가 떨어지고, 우리는 보유국에서 빠져요. 관계 −10, {n}턴 동안 그 나라 국채를 사지 않아요.', 'Распродажа бьёт по этой стране: её валюта и акции падают, а вы больше не держатель. Отношения −10, и {n} ходов вы не покупаете её облигаций.', '全部抛售会打击该国：其货币与股价下跌，我方不再算作持有国。关系 −10，且 {n} 回合内不再购买其国债。'],
  auto: ['Buy automatically', '자동으로 사기', 'Покупать автоматически', '自动买入'], on: ['On: up to {n} a turn at {r}% or more', '켜짐: 턴마다 {n}까지, 금리 {r}% 이상', 'Включено: до {n} за ход, от {r}%', '已开启：每回合最多 {n}，利率不低于 {r}%'],
  most: ['At most a turn', '턴마다 최대', 'Не больше за ход', '每回合最多'], least: ['Yield at least', '최소 금리', 'Доходность от', '最低利率'], start: ['Turn on', '켜기', 'Включить', '开启'], change: ['Change', '바꾸기', 'Изменить', '修改'], stop: ['Turn off', '끄기', 'Выключить', '关闭'] } satisfies Record<string, M>;
/** Lending to other nations: what comes back to you, and the standing order that buys their new bonds. */
export function BondBook({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const f = p.fin!, mine = bondHoldings(s, p.id).sort((a, b) => a.bond.due - b.bond.due);
  const [budget, setBudget] = useState(f.bondBid?.budget ?? 5);
  const [minY, setMinY] = useState(f.bondBid?.minYield ?? 4);
  const STEP = 'Only in the purchasing step of the economy phase';
  return (
    <div className="section lending">
      <h3><Icon n="globe" size={14} /><span data-notr>{say(BID.title)}</span></h3>
      <small className="muted" data-notr>{say(BID.about)}</small>
      {mine.length > 0 && <>
        <h4 data-notr>{say(BID.back)}</h4>
        <ul className="debts lent" data-notr>{mine.map((h) => { const n = h.bond.due - s.turn; return (
          <li key={h.bond.id}><b><Amt of="dev" n={h.amount} /></b><span style={{ color: `color-mix(in srgb, ${colorOf(s, h.issuer)} 55%, #fff)` }}>{nameOf(s, h.issuer)}</span><small>{say(BID.gets, { r: h.bond.rate })} · {n <= 1 ? say(BID.dueNext) : say(BID.dueIn, { n, t: h.bond.due })}</small></li>); })}</ul>
        <div className="dumps" data-notr>{[...new Set(mine.map((h) => h.issuer))].map((id) => <button key={id} className="small" disabled={!buying} data-why={STEP} data-tip={say(BID.dumpTip, { n: DUMP_SHUN })} onClick={() => act({ t: 'dumpBonds', nation: id })}><span>{say(BID.dump, { n: nameOf(s, id) })}</span><Amt of="dev" n={dumpOf(s, p, id).worth} /></button>)}</div>
        <small className="muted" data-notr>{say(BID.dumpAbout, { n: DUMP_SHUN })}</small>
      </>}
      <div className="lever bid" data-tip="A standing order: whenever another nation sells bonds, buy up to this much a turn if they pay at least this yield. Bots bid on their own."><b data-notr>{say(BID.auto)}</b>
        {f.bondBid && <small data-notr>{say(BID.on, { n: f.bondBid.budget, r: f.bondBid.minYield })}</small>}
        <div className="levertwo" data-notr>
          <span><small>{say(BID.most)}</small><Stepper label={say(BID.most)} max={1000} value={budget} onChange={setBudget} /></span>
          <span><small>{say(BID.least)}</small><Stepper label={say(BID.least)} unit="%" max={30} step={0.25} decimals={2} value={minY} onChange={setMinY} /></span>
        </div>
        <div className="leverbtns">
          {f.bondBid && <button disabled={!buying} data-why={STEP} onClick={() => act({ t: 'setBondBid', budget: 0, minYield: 0 })} data-notr>{say(BID.stop)}</button>}
          <button disabled={!buying} data-why={STEP} onClick={() => act({ t: 'setBondBid', budget, minYield: minY })} data-notr>{say(f.bondBid ? BID.change : BID.start)}</button>
        </div>
      </div>
    </div>
  );
}
