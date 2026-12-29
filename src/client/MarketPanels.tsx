// Sector stock markets and the government bond auction (Economy tab).
import { Amt } from './Amount';
import { Stepper } from './Amount';
import { say, type M } from './guide/say';
import { useState } from 'react';
import type { GameState, Player, Sector } from '../shared/types';
import { bondAuction, bondHoldings, foreignHeld, holdingValue, yieldParts } from '../shared/engine/finance';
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
      <h3><Icon n="chart" size={14} />{'Sectors'}</h3>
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
  const parts = yieldParts(s, p);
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

const BID = { most: ['At most a turn', '턴마다 최대', 'Не больше за ход', '每回合最多'], least: ['Yield at least', '최소 이율', 'Доходность от', '最低收益率'], start: ['Place standing order', '자동 매수 걸기', 'Поставить заявку', '设置自动买入'], change: ['Change order', '주문 바꾸기', 'Изменить заявку', '修改委托'], stop: ['Stop', '그만두기', 'Отменить', '停止'] } satisfies Record<string, M>;
/** Who holds your debt, your standing order for others' bonds, and the foreign bonds you own. */
export function BondBook({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const f = p.fin!;
  const abroad: Record<string, number> = {};
  for (const b of f.bonds) for (const [id, a] of Object.entries(b.held ?? {})) abroad[id] = (abroad[id] ?? 0) + a;
  const total = f.bonds.reduce((a, b) => a + b.amount, 0);
  const foreign = f.bonds.reduce((a, b) => a + foreignHeld(b), 0);
  const mine = bondHoldings(s, p.id);
  const [budget, setBudget] = useState(f.bondBid?.budget ?? 5);
  const [minY, setMinY] = useState(f.bondBid?.minYield ?? 4);
  return (
    <>
      {total > 0 && <div style={{ fontSize: 12 }}>
        <span className="muted">{'Who holds your debt'}: </span>
        {'Home'} {Math.round((total - foreign) * 10) / 10}{Object.entries(abroad).map(([id, a]) => <span key={id}> · <span className="swatch" style={{ background: colorOf(s, id) }} /> {nameOf(s, id)} {Math.round(a * 10) / 10}</span>)}
      </div>}
      <div className="lever bid" data-tip="A standing order: whenever another nation sells bonds, buy up to this much a turn if they pay at least this yield. Bots bid on their own."><b>{'Buy others\' bonds'}</b>
        <div className="levertwo" data-notr>
          <span><small>{say(BID.most)}</small><Stepper label={say(BID.most)} max={1000} value={budget} onChange={setBudget} /></span>
          <span><small>{say(BID.least)}</small><Stepper label={say(BID.least)} unit="%" max={30} step={0.25} decimals={2} value={minY} onChange={setMinY} /></span>
        </div>
        <div className="leverbtns">
          {f.bondBid && <button disabled={!buying} data-why={'Only in the purchasing step of the economy phase'} onClick={() => act({ t: 'setBondBid', budget: 0, minYield: 0 })} data-notr>{say(BID.stop)}</button>}
          <button disabled={!buying} data-why={'Only in the purchasing step of the economy phase'} onClick={() => act({ t: 'setBondBid', budget, minYield: minY })} data-notr>{say(f.bondBid ? BID.change : BID.start)}</button>
        </div>
      </div>
      {f.bondBid && <div className="muted" style={{ fontSize: 11.5 }}>{'Standing order'}: {f.bondBid.budget}/{'turn'} · ≥{f.bondBid.minYield}%</div>}
      {mine.length > 0 && <div className="bondlist">
        {mine.map((h) => <div key={h.bond.id} style={{ fontSize: 12.5 }}><span className="swatch" style={{ background: colorOf(s, h.issuer) }} /> {nameOf(s, h.issuer)} {h.amount} · {h.bond.rate}% · {'due turn'} {h.bond.due}</div>)}
      </div>}
    </>
  );
}
