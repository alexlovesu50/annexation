/** Policy tab: science tree, treasury (bonds, central bank, gold, stocks), culture and stability. */
import { useState } from 'react';
import type { GameState, Player } from '../shared/types';
import { TECH, TECH_FIELDS, TECH_BY_ID, canResearch, has, researchCost, researchSlots, type TechId } from '../shared/tech';
import {
  BOND_TERM, coupon, culturePerTurn, debtOf, defaulted, finOf, goldPriceFor, holdingValue, marketIndex, stabilityOf, yieldQuote,
} from '../shared/engine/finance';
import { act } from './net';
import { Cost, canAfford } from './help';
import { Icon } from './ui-icons';

export function PolicyPanel({ s, p }: { s: GameState; p: Player }) {
  const buying = s.phase === 'econ_purchase';
  return (
    <>
      {!buying && <p className="muted" style={{ fontSize: 12.5, margin: '0 0 6px' }}>Research, bonds, gold and shares are traded in the purchasing step. You can look around now.</p>}
      <StatePanel s={s} p={p} />
      <Treasury s={s} p={p} buying={buying} />
      <ScienceTree p={p} buying={buying} />
    </>
  );
}

function StatePanel({ s, p }: { s: GameState; p: Player }) {
  const st = stabilityOf(p);
  const f = finOf(p);
  return (
    <div className="section">
      <h3><Icon n="flag" size={14} />State of the nation</h3>
      <div className="kv">
        <span data-tip="Public order 0-100. Falls when cities are lost, on default, with extreme interest rates or a floating capital; culture and victories raise it. Below 50 it cuts income; it also moves bond yields.">Stability</span>
        <b style={{ color: st >= 60 ? 'var(--ok, #4ade80)' : st >= 40 ? '#facc15' : '#f87171' }}>{st}</b>
        <span data-tip="Culture made each turn: 1 per 8 cities, printing, cultural centers (2 each); broadcasting and the internet raise it by half each. Culture steadies the nation and impresses other nations.">Culture</span>
        <b>{p.culture ?? 0} <small className="muted">{`+${culturePerTurn(s, p)}/turn`}</small></b>
        <span data-tip="Output last turn: development plus half the raw resources.">Economy (GDP)</span>
        <b>{f.gdp}{f.prevGdp ? <small className="muted">{` (${f.gdp >= f.prevGdp ? '+' : ''}${Math.round(((f.gdp - f.prevGdp) / Math.max(1, f.prevGdp)) * 100)}%)`}</small> : null}</b>
        <span data-tip="Value of your currency (100 = par). Gold reserves, higher rates and stability strengthen it; debt and default weaken it. A strong currency buys gold and foreign shares cheaply.">Currency</span>
        <b>{f.currency}</b>
      </div>
    </div>
  );
}

function Treasury({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const f = finOf(p);
  const [amt, setAmt] = useState(10);
  const [tonnes, setTonnes] = useState(1);
  const [inv, setInv] = useState(5);
  if (!has(p, 'banking')) return (
    <div className="section"><h3><Icon n="dev" size={14} />Treasury</h3>
      <span className="muted" style={{ fontSize: 13 }}>Research Banking to issue government bonds and hold gold. Development left unspent is lost at the end of each turn; gold and shares keep their value.</span></div>
  );
  const quote = yieldQuote(s, p, amt);
  const debt = debtOf(p);
  const goldPx = goldPriceFor(s, p);
  const others = s.players.filter((x) => !x.isIndependent && x.alive);
  return (
    <div className="section">
      <h3><Icon n="dev" size={14} />Treasury</h3>
      <div className="kv">
        <span data-tip="What new bonds would pay now. Rises with debt against your economy, low stability, war, a weak currency, and large issues at once; gold reserves lower it.">Bond yield</span>
        <b>{yieldQuote(s, p)}%</b>
        <span>Debt</span><b>{debt}{f.lastCoupon ? <small className="muted">{` · interest ${f.lastCoupon}/turn`}</small> : null}</b>
        <span data-tip="Gold keeps its value from turn to turn. Its price rises when the world is at war. It also lowers your bond yields and props up your currency.">Gold reserve</span>
        <b>{f.gold} t <small className="muted">{`· ${Math.round(goldPx * 10) / 10} per tonne`}</small></b>
      </div>
      {defaulted(s, p) && <div className="landbad">{`In default: no lending until turn ${f.defaultedUntil}.`}</div>}

      <div className="fin-row">
        <span>Issue bonds</span>
        <input type="number" min={1} max={200} value={amt} onChange={(e) => setAmt(Math.max(1, Math.min(200, Math.round(+e.target.value || 1))))} />
        <span className="muted">{`at ${quote}% · pays ${coupon(amt, quote)}/turn for ${BOND_TERM} turns`}</span>
        <button className="small" disabled={!buying || defaulted(s, p)} onClick={() => act({ t: 'issueBonds', amount: amt })}>Issue</button>
      </div>
      {quote - yieldQuote(s, p) >= 2 && <div className="muted" style={{ fontSize: 12 }}>Issuing this much at once pushes the yield up sharply. Smaller issues over several turns are cheaper.</div>}
      {f.bonds.length > 0 && <div className="bondlist">
        {f.bonds.map((b) => (
          <div key={b.id} className="row" style={{ gap: 6, fontSize: 12.5 }}>
            <span className="grow">{`${b.amount} at ${b.rate}% · due turn ${b.due}`}</span>
            <button className="small" disabled={!buying || p.res.dev < b.amount} onClick={() => act({ t: 'repayBond', bondId: b.id })}>Repay</button>
          </div>))}
      </div>}

      <div className="fin-row">
        <span>Gold</span>
        <input type="number" min={1} value={tonnes} onChange={(e) => setTonnes(Math.max(1, Math.round(+e.target.value || 1)))} />
        <span className="muted">t</span>
        <button className="small" disabled={!buying || p.res.dev < Math.ceil(goldPx * tonnes * 1.01)} onClick={() => act({ t: 'tradeGold', tonnes })}>{`Buy (${Math.ceil(goldPx * tonnes * 1.01)})`}</button>
        <button className="small" disabled={!buying || f.gold < tonnes} onClick={() => act({ t: 'tradeGold', tonnes: -tonnes })}>{`Sell (${Math.floor(goldPx * tonnes * 0.99)})`}</button>
      </div>

      {has(p, 'central_bank') ? (
        <div className="fin-row" data-tip="Higher rates strengthen the currency and raise bond yields but slow income (-1.5% per point above 3%). Lower rates speed income but weaken the currency. Rates far from 3% unsettle the public.">
          <span>Policy rate</span>
          <input type="range" min={0} max={15} step={0.5} value={f.policyRate} disabled={!buying} onChange={(e) => act({ t: 'setPolicyRate', rate: +e.target.value })} />
          <b>{f.policyRate}%</b>
        </div>
      ) : <div className="muted" style={{ fontSize: 12 }}>Research a Central Bank to set the policy interest rate.</div>}

      <details className="more" open={has(p, 'stock_exchange')}>
        <summary>Stock markets</summary>
        <table className="mkt">
          <thead><tr><th /><th>Index</th><th>Held</th><th /></tr></thead>
          <tbody>
            {others.map((x) => {
              const held = f.stocks[x.id] ?? 0;
              return (
                <tr key={x.id}>
                  <td><span className="swatch" style={{ background: x.color }} /> {x.name}</td>
                  <td>{marketIndex(s, x.id)}</td>
                  <td>{held ? `${holdingValue(s, x.id, held)}` : '—'}</td>
                  <td className="row" style={{ gap: 4 }}>
                    {has(p, 'stock_exchange') && <>
                      <button className="small" disabled={!buying || p.res.dev < inv} onClick={() => act({ t: 'invest', nation: x.id, dev: inv })}>{`+${inv}`}</button>
                      {held > 0 && <button className="small" disabled={!buying} onClick={() => act({ t: 'divest', nation: x.id, shares: held })}>Sell</button>}
                    </>}
                  </td>
                </tr>);
            })}
          </tbody>
        </table>
        {has(p, 'stock_exchange')
          ? <div className="fin-row"><span>Invest per click</span><input type="number" min={1} value={inv} onChange={(e) => setInv(Math.max(1, Math.round(+e.target.value || 1)))} /></div>
          : <div className="muted" style={{ fontSize: 12 }}>Research a Stock Exchange to buy shares. Markets rise with growth and stability, and crash with lost cities and default.</div>}
      </details>
    </div>
  );
}

function ScienceTree({ p, buying }: { p: Player; buying: boolean }) {
  const left = researchSlots(p) - (p.researchedThisTurn ?? 0);
  const done = p.research?.length ?? 0;
  return (
    <div className="section">
      <h3><Icon n="science" size={14} />Science <span className="muted" style={{ textTransform: 'none' }}>{` · ${done}/${TECH.length} · ${left} this turn`}</span></h3>
      {TECH_FIELDS.map((fd) => (
        <details key={fd.id} className="more techfield" open={fd.id === 'naval' || fd.id === 'economy'}>
          <summary>{fd.name}</summary>
          <div className="techlist">
            {TECH.filter((t) => t.field === fd.id).map((t) => {
              const got = has(p, t.id), ok = canResearch(p, t.id), cost = researchCost(p, t.id);
              return (
                <div key={t.id} className={'tech' + (got ? ' got' : ok ? ' open' : ' locked')}>
                  <div className="row" style={{ gap: 6 }}>
                    <b className="grow">{t.name}</b>
                    {got ? <span className="muted">✓</span>
                      : <button className={'small' + (ok && buying && left > 0 && canAfford(cost, p.res) ? ' primary' : '')} disabled={!ok || !buying || left <= 0} onClick={() => act({ t: 'research', tech: t.id as TechId })}>Research</button>}
                  </div>
                  <span className="teff">{t.effect}</span>
                  {!got && <div className="row" style={{ gap: 6, fontSize: 12 }}>
                    <Cost c={cost} have={p.res} />
                    {!ok && <span className="muted">{`needs ${t.requires.filter((r) => !has(p, r)).map((r) => TECH_BY_ID[r].name).join(', ')}`}</span>}
                  </div>}
                </div>);
            })}
          </div>
        </details>
      ))}
    </div>
  );
}
