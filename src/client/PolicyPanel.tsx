/** Nation status, economy (treasury, banks, markets) and science panels. */
import { Check, Glide } from './motion';
import { EnergyPanel } from './SocietyPanels';
import { NumInput } from './NumInput';
import { useState } from 'react';
import type { GameState, Player } from '../shared/types';
import { TECH, TECH_FIELDS, TECH_BY_ID, canResearch, has, inResearch, researchChance, researchCost, researchSlots, type TechId } from '../shared/tech';
import {
  BOND_TERM, INFLATION_TARGET, TURNS_PER_YEAR, coupon, culturePerTurn, debtOf, defaulted, finOf, goldPriceFor, holdingValue, inflationDrivers,
  marketIndex, stabilityOf, yieldQuote,
} from '../shared/engine/finance';
import { ART, ART_ORDER, artCost, tourismOf } from '../shared/engine/worldrules';
import { worksLeft } from '../shared/paths';
import { LANDMARK_IDS, LANDMARK_NAME, landmarkSite, landmarksOf, nextDesign } from '../shared/landmarks';
import { TILES } from '../shared/map';
import { buyingRoom, rushOf } from '../shared/engine/helpers';
import { act } from './net';
import { InRange, missileOfTech } from './MissilePanel';
import { Cost, canAfford, why } from './help';
import { Icon } from './ui-icons';
import { Info } from './ui-icons';
import { BondAuctionView, BondBook, SectorMarkets } from './MarketPanels';
import { BankPanel } from './BankPanel';

const OnlyInPurchase = ({ s, what }: { s: GameState; what: string }) => s.phase === 'econ_purchase' ? null
  : <p className="muted" style={{ fontSize: 12.5, margin: '0 0 6px' }}>{what}</p>;

/** Nation tab: how the country is doing (stability, prices, culture) and its arts. */
export function NationStatus({ s, p }: { s: GameState; p: Player }) {
  return <><StatePanel s={s} p={p} /><Arts s={s} p={p} buying={s.phase === 'econ_purchase'} /></>;
}

export type EconView = 'treasury' | 'bank' | 'markets' | 'energy';
/** Economy tab: treasury (bonds, gold, central bank), banks and reserves, and the markets. */
export function EconomyPanel({ s, p, view, setView }: { s: GameState; p: Player; view: EconView; setView: (v: EconView) => void }) {
  const buying = s.phase === 'econ_purchase';
  return (
    <>
      <Glide className="subtabs">
        {([['treasury', '🏛', 'Treasury'], ['bank', '🏦', 'Banks'], ['markets', '📈', 'Markets'], ['energy', '⚡', 'Energy']] as const).map(([k, ic, l]) => (
          <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{ic} {l}</button>))}
      </Glide>
      <OnlyInPurchase s={s} what="Bonds, gold and shares are traded in the purchasing step. You can look around now." />
      {view === 'treasury' && <Treasury s={s} p={p} buying={buying} />}
      {view === 'bank' && <BankPanel s={s} p={p} />}
      {view === 'energy' && <EnergyPanel s={s} p={p} />}
      {view === 'markets' && <><Markets s={s} p={p} /><StockTable s={s} p={p} buying={buying} /><SectorMarkets s={s} p={p} buying={buying} /></>}
    </>
  );
}

/** Science tab. */
export function SciencePanel({ s, p }: { s: GameState; p: Player }) {
  return <><OnlyInPurchase s={s} what="Research happens in the purchasing step. You can look around now." /><ScienceTree s={s} p={p} buying={s.phase === 'econ_purchase'} turn={s.turn} /></>;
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
        <span data-tip="Rise in prices, per year (4 turns = 1 year). 2% is healthy. Above 3% it erodes stability; above 5% people are angry and lenders demand more. Every money cost and upkeep rises with the price level.">Inflation</span>
        <b style={{ color: inflColor(f.inflation ?? INFLATION_TARGET) }}>{`${(f.inflation ?? INFLATION_TARGET).toFixed(1)}%/yr`}<small className="muted">{` · prices ×${(f.priceLevel ?? 1).toFixed(2)}`}</small></b>
        <span data-tip="Real output last turn (in starting prices): money plus half the raw resources.">Economy (GDP)</span>
        <b>{f.gdp}{f.prevGdp ? <small className="muted">{` (${f.gdp >= f.prevGdp ? '+' : ''}${Math.round(((f.gdp - f.prevGdp) / Math.max(1, f.prevGdp)) * 100)}%)`}</small> : null}</b>
        <span data-tip="Value of your currency (100 = par). Gold reserves, higher rates and stability strengthen it; debt and default weaken it. A strong currency buys gold and foreign shares cheaply.">Currency</span>
        <b>{f.currency}</b>
      </div>
      <InflationWhy s={s} p={p} />
    </div>
  );
}

/** Line chart of every nation's stock index (or the world gold price), one point a turn. */
function Markets({ s, p }: { s: GameState; p: Player }) {
  const [view, setView] = useState<'stocks' | 'gold'>('stocks');
  const [only, setOnly] = useState<string | null>(null);
  const hist = s.marketHistory ?? {};
  const nations = s.players.filter((x) => !x.isIndependent && hist[x.id]?.length);
  const series = view === 'gold'
    ? [{ id: 'gold', name: 'Gold', color: '#eab308', pts: s.goldHistory ?? [] }]
    : nations.filter((x) => !only || x.id === only).map((x) => ({ id: x.id, name: x.name, color: x.color, pts: hist[x.id] }));
  const n = Math.max(0, ...series.map((x) => x.pts.length));
  const all = series.flatMap((x) => x.pts);
  const W = 300, H = 130, L = 30, B = 14;
  const lo = all.length ? Math.min(...all) : 0, hi = all.length ? Math.max(...all) : 1;
  const pad = (hi - lo) * 0.08 || 5, y0 = lo - pad, y1 = hi + pad;
  const X = (i: number, len: number) => L + ((W - L - 4) * (i + (n - len))) / Math.max(1, n - 1);
  const Y = (v: number) => 4 + (H - B - 8) * (1 - (v - y0) / (y1 - y0));
  const firstTurn = s.turn - n + 1;
  return (
    <div className="section">
      <h3><Icon n="dev" size={14} />Markets</h3>
      <div className="row" style={{ gap: 4 }}>
        <button className={'small' + (view === 'stocks' ? ' primary' : '')} onClick={() => setView('stocks')}>Stock indices</button>
        <button className={'small' + (view === 'gold' ? ' primary' : '')} onClick={() => setView('gold')}>Gold price</button>
      </div>
      {n < 2 ? <div className="muted" style={{ fontSize: 12 }}>Charts appear after a couple of turns of trading.</div> : (
        <svg viewBox={`0 0 ${W} ${H}`} className="mktchart">
          {[0, 0.5, 1].map((f) => { const v = y0 + (y1 - y0) * f; return <g key={f}><line x1={L} x2={W - 4} y1={Y(v)} y2={Y(v)} stroke="rgba(255,255,255,.08)" /><text x={L - 3} y={Y(v) + 3} textAnchor="end" fontSize={8} fill="currentColor" opacity={0.6}>{Math.round(v)}</text></g>; })}
          <text x={L} y={H - 2} fontSize={8} fill="currentColor" opacity={0.6}>{`T${firstTurn}`}</text>
          <text x={W - 4} y={H - 2} fontSize={8} textAnchor="end" fill="currentColor" opacity={0.6}>{`T${s.turn}`}</text>
          {series.map((x) => <polyline key={x.id} fill="none" stroke={x.color} strokeWidth={x.id === p.id ? 2.2 : 1.4} strokeLinejoin="round"
            points={x.pts.map((v, i) => `${X(i, x.pts.length).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')} />)}
        </svg>)}
      <div className="legend-row">
        {series.map((x) => {
          const last = x.pts.at(-1) ?? 0, prev = x.pts.at(-2) ?? last;
          const ch = prev ? ((last - prev) / prev) * 100 : 0;
          return (
            <span key={x.id} className={view === 'stocks' ? 'clickable' : ''} onClick={() => view === 'stocks' && setOnly(only === x.id ? null : x.id)} data-tip={view === 'stocks' ? 'Show only this market (click again for all)' : undefined}>
              <i style={{ background: x.color }} />{x.name} <b>{last}</b> <small style={{ color: ch >= 0 ? 'var(--ok, #4ade80)' : '#f87171' }}>{`${ch >= 0 ? '+' : ''}${ch.toFixed(1)}%`}</small>
            </span>);
        })}
        {only && <button className="small" onClick={() => setOnly(null)}>All</button>}
      </div>
    </div>
  );
}

function Arts({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const works = p.works ?? [];
  const doneNow = worksLeft(p, s.turn) <= 0;
  const t = Math.round(tourismOf(s, p) * 10) / 10;
  const [want, setWant] = useState<string>();
  const [at, setAt] = useState<number>();
  const mine = landmarksOf(p).map((w) => w.design), fresh = LANDMARK_IDS.filter((d) => !mine.includes(d)), designs = fresh.length ? fresh : LANDMARK_IDS;
  const design = nextDesign(p, want), site = landmarkSite(s, p, at);
  const sites = s.tiles.map((_, i) => i).filter((i) => landmarkSite(s, p, i) === i);
  return (
    <div className="section">
      <h3><Icon n="people" size={14} />Arts</h3>
      <Info text="Commission great works (landmarks stand on the globe): each adds culture every turn, draws tourists (money, more in peacetime) and raises your influence in the World Assembly. One a turn; each costs 15% more than the last." />
      {works.length > 0 && <div className="kv" style={{ fontSize: 12.5 }}>
        <span>Great works</span><b>{works.length}</b>
        <span data-tip="Money a turn from visitors (in starting prices). Sanctions stop it; war halves it.">Tourism</span><b>{`+${t}/turn`}</b>
      </div>}
      <div className="techlist">
        {ART_ORDER.map((k) => {
          const a = ART[k], ok = has(p, a.needs), cost = artCost(p, k);
          return (
            <div key={k} className={'tech' + (ok ? ' open' : ' locked')}>
              <div className="row" style={{ gap: 6 }}>
                <b className="grow">{a.name}</b>
                <button className={'small' + (ok && buying && !doneNow && canAfford(cost, p.res) ? ' primary' : '')} disabled={!ok || !buying || doneNow} data-why={why([!ok, 'Research the prerequisites first'], [!buying, 'Only in the purchasing step of the economy phase'], [doneNow, 'Already done this turn'])} onClick={() => act(k === 'architecture' ? { t: 'commissionWork', kind: k, design, ...(site !== null ? { tile: site } : {}) } : { t: 'commissionWork', kind: k })}>Commission</button>
              </div>
              <span className="teff">{`Culture +${a.culture}/turn · tourism +${a.tourism}`}</span>
              {k === 'architecture' && ok && <div className="lmpick">
                <select value={design} onChange={(e) => setWant(e.target.value)} aria-label="Landmark">{designs.map((d) => <option key={d} value={d}>{LANDMARK_NAME[d]}</option>)}</select>
                <select value={site ?? ''} onChange={(e) => setAt(Number(e.target.value))} aria-label="Where">{sites.map((i) => <option key={i} value={i}>{TILES[i].name}</option>)}</select>
              </div>}
              <div className="row" style={{ gap: 6, fontSize: 12 }}>
                <Cost c={cost} have={p.res} />
                {!ok && <span className="muted">{`needs ${TECH_BY_ID[a.needs].name}`}</span>}
              </div>
            </div>);
        })}
      </div>
      {works.length > 0 && <details className="more"><summary>Your collection</summary>
        {works.slice().reverse().map((w) => <div key={w.id} className="muted" style={{ fontSize: 12 }}><span>{w.title}</span> · <span>{ART[w.kind].name}</span> · <span>{`Turn ${w.turn}`}</span></div>)}
      </details>}
    </div>
  );
}

const inflColor = (x: number) => (x > 5 ? '#f87171' : x > 3 || x < 0 ? '#facc15' : 'var(--ok, #4ade80)');
const pct = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}`;

function InflationWhy({ s, p }: { s: GameState; p: Player }) {
  const d = inflationDrivers(s, p);
  const rows: [string, number][] = [
    ['Policy rate', d.rate], ['Borrowing this turn', d.borrowing], ['New money (bond buybacks)', d.money],
    ['War spending', d.war], ['Weak currency', d.currency], ['Boom', d.boom], ['Household credit', d.credit], ['Buying beyond output', d.rush], ['Energy prices', d.energy], ['Tariffs', d.tariffs],
  ];
  return (
    <details className="more">
      <summary>What moves inflation</summary>
      <div className="kv" style={{ fontSize: 12.5 }}>
        <span>Target</span><b>{`${INFLATION_TARGET}%`}</b>
        <span>Heading toward</span><b>{`${(INFLATION_TARGET + rows.reduce((t, [, v]) => t + v, 0)).toFixed(1)}%`}</b>
        {rows.filter(([, v]) => Math.abs(v) >= 0.05).map(([k, v]) => <Frag key={k} k={k} v={`${pct(v)}%p`} />)}
      </div>
      <Info text="Inflation moves 40% of the way toward this mix each turn. Raise the policy rate to cool it, borrow less, and keep the currency strong." />
    </details>
  );
}
const Frag = ({ k, v }: { k: string; v: string }) => <><span>{k}</span><b>{v}</b></>;
const r1 = (x: number) => Math.round(x * 10) / 10;

/** The nation's cash, and how much of it can be spent this turn before haste makes everything dearer. */
function Cash({ p }: { p: Player }) {
  const room = buyingRoom(p), spent = finOf(p).spent ?? 0, over = rushOf(p);
  return (
    <div className="cash">
      <div className="kv">
        <span>{'In the treasury'}</span><b data-notr>{p.res.dev}</b>
        <span data-tip="Your industry can only make so much in a turn: a quarter more than your output (twice, for a military power). What you buy beyond that comes from abroad in haste: dearer, up to double, and it pushes prices up.">{'Bought this turn'}</span><b data-notr style={over > 1 ? { color: '#facc15' } : undefined}>{r1(spent)} / {r1(room)}</b>
      </div>
      <div className="meter"><b style={{ width: `${Math.min(100, (100 * spent) / room)}%`, background: over > 1 ? '#facc15' : 'var(--ok, #4ade80)' }} /></div>
      <small className="muted">{over > 1 ? `Everything costs ${Math.round((over - 1) * 100)}% more until next turn.` : 'What you do not spend stays here. Inflation slowly eats it.'}</small>
    </div>);
}
/** In the purchasing step, only once haste has made things dearer. */
export function RushNote({ p }: { p: Player }) {
  const over = rushOf(p);
  return over > 1 ? <small className="rushnote">⏫ {`You are buying more than your industry can make: everything costs ${Math.round((over - 1) * 100)}% more until next turn.`}</small> : null;
}

function Treasury({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const f = finOf(p);
  const [amt, setAmt] = useState(10);
  const [tonnes, setTonnes] = useState(1);
  const [sup, setSup] = useState(5);
  const [qe, setQe] = useState(5);
  if (!has(p, 'banking')) return (
    <div className="section"><h3><Icon n="dev" size={14} />Treasury</h3>
      <Cash p={p} />
      <span className="muted" style={{ fontSize: 13 }}>Research Banking to issue government bonds and to hold gold, which inflation does not eat.</span></div>
  );
  const quote = yieldQuote(s, p, amt);
  const debt = debtOf(p);
  const goldPx = goldPriceFor(s, p);
  const others = s.players.filter((x) => !x.isIndependent && x.alive);
  return (<>
    <div className="section"><h3><Icon n="dev" size={14} />Cash</h3><Cash p={p} /></div>
    <div className="section golddesk">
      <h3>🪙 {'Buy & sell gold'}</h3>
      <div className="kv">
        <span>{'You hold'}</span><b>{f.gold} t</b>
        <span>{'Price'}</span><b>{goldPx} <small className="muted">{'per tonne'}</small></b>
      </div>
      <div className="fin-row">
        <span>{'Tonnes'}</span>
        <NumInput min={0.1} max={1000} step={0.1} value={tonnes} onChange={setTonnes} />
        <span className="muted">t</span>
        <button className="small" disabled={!buying || p.res.dev < r1(goldPx * tonnes * 1.01)} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [p.res.dev < r1(goldPx * tonnes * 1.01), 'Not enough money'])} onClick={() => act({ t: 'tradeGold', tonnes })}>{`Buy (${r1(goldPx * tonnes * 1.01)})`}</button>
        <button className="small" disabled={!buying || f.gold < tonnes} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [f.gold < tonnes, 'You do not hold that much gold'])} onClick={() => act({ t: 'tradeGold', tonnes: -tonnes })}>{`Sell (${r1(goldPx * tonnes * 0.99)})`}</button>
      </div>
    </div>
    <div className="section">
      <h3><Icon n="dev" size={14} />Treasury</h3>
      <div className="kv">
        <span data-tip="What new bonds would pay now, per year. Rises with debt against your economy, low stability, war, inflation above 2%, a weak currency, and large issues at once; gold reserves and credit support lower it.">Bond yield</span>
        <b>{`${yieldQuote(s, p)}%/yr`}</b>
        <span>Debt</span><b>{debt}{f.lastCoupon ? <small className="muted">{` · interest ${f.lastCoupon}/turn`}</small> : null}</b>
        <span data-tip="Gold keeps its value from turn to turn. Its price rises when the world is at war. It also lowers your bond yields and props up your currency.">Gold reserve</span>
        <b>{f.gold} t <small className="muted">{`· ${goldPx} per tonne`}</small></b>
      </div>
      {defaulted(s, p) && <div className="landbad">{`In default: no lending until turn ${f.defaultedUntil}.`}</div>}

      <div className="fin-row">
        <span>Issue bonds</span>
        <NumInput min={0.5} max={500} step={0.5} value={amt} onChange={setAmt} />
        <span className="muted">{`at ${quote}%/yr · pays ${coupon(amt, quote)}/turn for ${BOND_TERM / TURNS_PER_YEAR} years`}</span>
        <button className="small" disabled={!buying || defaulted(s, p)} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [defaulted(s, p), 'Your nation is in default'])} onClick={() => act({ t: 'issueBonds', amount: amt })}>Issue</button>
      </div>
      {!defaulted(s, p) && <BondAuctionView s={s} p={p} amount={amt} />}
      <Info text="Borrowed money can build (which heats prices), steady your markets, or be invested abroad." />
      {f.bonds.length > 0 && <div className="bondlist">
        {f.bonds.map((b) => (
          <div key={b.id} className="row" style={{ gap: 6, fontSize: 12.5 }}>
            <span className="grow">{`${b.amount} at ${b.rate}% · due turn ${b.due}`}{b.held ? <small className="muted"> 🌐</small> : null}</span>
            <button className="small" disabled={!buying || p.res.dev < b.amount} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [p.res.dev < b.amount, 'Not enough money'])} onClick={() => act({ t: 'repayBond', bondId: b.id })}>Repay</button>
          </div>))}
      </div>}

      <BondBook s={s} p={p} buying={buying} />


      {has(p, 'central_bank') ? (
        <div className="fin-row" data-tip="Higher rates cool inflation and strengthen the currency but slow income (-1.5% per point above 3%). Lower rates speed income but heat prices and weaken the currency. Rates far from 3% unsettle the public.">
          <span>Policy rate</span>
          <input type="range" min={0} max={15} step={0.25} value={f.policyRate} disabled={!buying} onChange={(e) => act({ t: 'setPolicyRate', rate: +e.target.value })} />
          <b>{f.policyRate}%</b>
        </div>
      ) : <div className="muted" style={{ fontSize: 12 }}>Research a Central Bank to set the policy interest rate.</div>}
      {has(p, 'central_bank') && <>
        <div className="fin-row" data-tip="Spend money backing the credit market. Bond yields fall while it lasts (it fades by half each turn) and the public is calmer.">
          <span>Credit support</span>
          <NumInput min={0.5} max={1000} step={0.5} value={sup} onChange={setSup} />
          <span className="muted">{(f.creditSupport ?? 0) > 0 ? `active ${f.creditSupport}` : ''}</span>
          <button className="small" disabled={!buying || p.res.dev < sup} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [p.res.dev < sup, 'Not enough money'])} onClick={() => act({ t: 'creditSupport', dev: sup })}>Support</button>
        </div>
        <div className="fin-row" data-tip="The central bank buys back government bonds with newly created money. Debt and interest fall at once, but inflation rises and the currency weakens. At most half a turn's output each turn.">
          <span>Bond buyback (QE)</span>
          <NumInput min={0.5} max={1000} step={0.5} value={qe} onChange={setQe} />
          <button className="small" disabled={!buying || debt < qe} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [debt < qe, 'Your debt is smaller than that'])} onClick={() => act({ t: 'quantitativeEasing', amount: qe })}>Buy back</button>
        </div>
      </>}

    </div>
  </>);
}

function ScienceTree({ s, p, buying, turn }: { s: GameState; p: Player; buying: boolean; turn: number }) {
  const left = researchSlots(p) - (p.projects?.length ?? 0);
  const done = p.research?.length ?? 0;
  return (
    <div className="section">
      <h3><Icon n="science" size={14} />Science <span className="muted" style={{ textTransform: 'none' }}>{` · ${done}/${TECH.length} · labs ${p.projects?.length ?? 0}/${researchSlots(p)}`}</span></h3>
      <div className="muted" style={{ fontSize: 12 }}>{'Research takes time: pay to start a project, then each turn it may succeed, more likely the longer it runs.'}</div>
      {(p.projects ?? []).map((x) => {
        const n = turn - x.started + 1, ch = researchChance(p, x.tech, n);
        return (
          <div key={x.tech} className="project">
            <span>🔬</span><b className="grow">{TECH_BY_ID[x.tech].name}</b>
            <span className="muted">{`turn ${n}`}</span>
            <span data-tip="Chance it is ready at the start of next turn.">{`${Math.round(ch * 100)}%`}</span>
            <button className="small" disabled={!buying} data-why={'Only in the purchasing step of the economy phase'} data-tip="Stop to free the laboratory. The money spent is lost." onClick={() => act({ t: 'cancelResearch', tech: x.tech })}>✕</button>
          </div>);
      })}
      {TECH_FIELDS.map((fd) => (
        <details key={fd.id} className="more techfield" open={fd.id === 'naval' || fd.id === 'economy'}>
          <summary>{fd.name}</summary>
          <div className="techlist">
            {TECH.filter((t) => t.field === fd.id).map((t) => {
              const got = has(p, t.id), busy = inResearch(p, t.id), ok = canResearch(p, t.id), cost = researchCost(p, t.id);
              return (
                <div key={t.id} className={'tech' + (got ? ' got' : busy ? ' busy' : ok ? ' open' : ' locked')}>
                  <div className="row" style={{ gap: 6 }}>
                    <b className="grow">{t.name}</b>
                    {got ? <Check ok /> : busy ? <span className="muted">🔬</span>
                      : <button className={'small' + (ok && buying && left > 0 && canAfford(cost, p.res) ? ' primary' : '')} disabled={!ok || !buying || left <= 0} onClick={() => act({ t: 'research', tech: t.id as TechId })}>Start research</button>}
                  </div>
                  <span className="teff">{t.effect}</span>
                  {!got && missileOfTech(t.id) && <InRange s={s} p={p} k={missileOfTech(t.id)!} />}
                  {!got && !busy && <div className="row" style={{ gap: 6, fontSize: 12 }}>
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

/** National stock indices: buy and sell a whole market. */
function StockTable({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const f = finOf(p);
  const [inv, setInv] = useState(5);
  const others = s.players.filter((x) => !x.isIndependent && x.alive);
  return (
    <div className="section">
      <h3><Icon n="dev" size={14} />Stock markets</h3>
        <table className="mkt">
          <thead><tr><th /><th>Index</th><th>Held</th><th /></tr></thead>
          <tbody>
            {others.map((x) => {
              const held = f.stocks[x.id] ?? 0;
              return (
                <tr key={x.id}>
                  <td data-tip={x.id === p.id ? 'Buying your own market props it up and calms the public.' : undefined}><span className="swatch" style={{ background: x.color }} /> {x.id === p.id ? `${x.name} (yours)` : x.name}</td>
                  <td>{marketIndex(s, x.id)}</td>
                  <td>{held ? `${holdingValue(s, p, x.id, held)}` : '—'}</td>
                  <td className="row" style={{ gap: 4 }}>
                    {has(p, 'stock_exchange') && <>
                      <button className="small" disabled={!buying || p.res.dev < inv} data-why={why([!buying, 'Only in the purchasing step of the economy phase'])} onClick={() => act({ t: 'invest', nation: x.id, dev: inv })}>{`+${inv}`}</button>
                      {held > 0 && <button className="small" disabled={!buying} data-why={'Only in the purchasing step of the economy phase'} onClick={() => act({ t: 'divest', nation: x.id, shares: held })}>Sell</button>}
                    </>}
                  </td>
                </tr>);
            })}
          </tbody>
        </table>
        {has(p, 'stock_exchange')
          ? <div className="fin-row"><span>Invest per click</span><NumInput min={0.5} max={1000} step={0.5} value={inv} onChange={setInv} /></div>
          : <div className="muted" style={{ fontSize: 12 }}>Research a Stock Exchange to buy shares. Markets rise with growth and stability, and crash with lost cities and default.</div>}
        {has(p, 'stock_exchange') && <Info text={"Big orders move a market: buying lifts it, selling pushes it down. Foreign shares are priced in their currency."} />}
    </div>
  );
}
