// Bank tab: interest rates (policy, commercial lending and deposits, government bonds), household loans and
// national debt, each against GDP, over time and next to other nations.
import type { GameState, Player } from '../shared/types';
import { TURNS_PER_YEAR, bankRates, banksTight, reservesOf, debtOf, finOf, foreignHeld, nominalGdp, rateOf, yieldParts } from '../shared/engine/finance';
import { has } from '../shared/tech';
import { Bars, Lines, ShareBar } from './charts';
import { loanSpending } from '../shared/engine/taxes';
import { Icon, Info } from './ui-icons';
import { WorldMoney } from './WorldMoney';
import { say, type M } from './guide/say';

const C = { policy: '#a78bfa', lend: '#22d3ee', deposit: '#4ade80', bond: '#fbbf24', gov: '#f472b6', hh: '#38bdf8' };
const pct = (x: number, d = 1) => `${x.toFixed(d)}%`;

function snapshot(s: GameState, p: Player) {
  const f = finOf(p), gdpYear = nominalGdp(p) * TURNS_PER_YEAR;
  const r = bankRates(s, p), debt = debtOf(p);
  const hh = f.household ?? 0.6 * gdpYear;
  const foreign = f.bonds.reduce((a, b) => a + foreignHeld(b), 0);
  return {
    gdpYear, policy: rateOf(p), lend: f.lendRate ?? r.lend, deposit: f.depositRate ?? r.deposit, spread: r.spread, bond: yieldParts(s, p).fair,
    hh, hhRatio: (100 * hh) / Math.max(1, gdpYear), growth: (f.creditGrowth ?? 0) * 100, delinq: f.delinq ?? 0.5,
    dsr: (100 * hh * ((f.lendRate ?? r.lend) / 100 + 0.05)) / Math.max(1, gdpYear),
    debt, govRatio: (100 * debt) / Math.max(1, gdpYear), foreignShare: debt > 0 ? (100 * foreign) / debt : 0, interest: f.lastCoupon ?? 0,
    avgRate: debt > 0 ? f.bonds.reduce((a, b) => a + b.amount * b.rate, 0) / debt : 0,
  };
}

const WHO = {
  policy: ['set by the central bank', '중앙은행이 정해요', 'задаёт центробанк', '由央行设定'], lend: ['when families borrow', '가계가 빌릴 때 내요', 'когда занимают семьи', '家庭借款时支付'],
  deposit: ['earned on savings', '저축하면 받아요', 'по вкладам', '存款所得'], bond: ['when the state borrows; larger loans pay more', '나라가 빌릴 때 기준이에요. 많이 빌리면 더 내요', 'когда занимает казна; крупный заём дороже', '国家借款的基准，借得多则更高'],
} satisfies Record<string, M>;
const POINTS: M = [' pts', '%p', ' п. п.', ' 个百分点'];
function Kpi({ label, v, prev, color, tip, who }: { label: string; v: number; prev?: number; color: string; tip?: string; who?: M }) {
  const ch = prev === undefined ? null : v - prev;
  return (
    <div className="kpi" data-tip={tip}>
      <span className="k"><i style={{ background: color }} />{label}</span>
      <b>{pct(v, 2)}</b>
      {ch !== null && Math.abs(ch) >= 0.005 && <small className={ch > 0 ? 'up' : 'down'}>{ch > 0 ? '▲' : '▼'} {Math.abs(ch).toFixed(2)}<span data-notr>{say(POINTS)}</span></small>}
      {who && <em data-notr>{say(who)}</em>}
    </div>
  );
}

const Soon = () => <div className="muted" style={{ fontSize: 12, padding: '6px 0' }}>📈 {'The chart fills in from the next turns.'}</div>;
const Row = ({ k, v, tip, warn }: { k: string; v: string; tip?: string; warn?: boolean }) => <><span data-tip={tip}>{k}</span><b className={warn ? 'warnv' : ''}>{v}</b></>;

export function BankPanel({ s, p }: { s: GameState; p: Player }) {
  const f = finOf(p), x = snapshot(s, p);
  const hist = f.bankHist ?? [];
  const prev = hist.filter((h) => h.turn < s.turn).at(-1);
  const first = hist[0]?.turn ?? s.turn;
  const line = (id: keyof typeof C, label: string, get: (h: (typeof hist)[number]) => number) => ({ id, label, color: C[id], pts: hist.map(get) });
  const nations = s.players.filter((q) => q.alive && !q.isIndependent && q.fin);
  const cmp = nations.map((q) => ({ q, v: snapshot(s, q) }));
  return (
    <>
      <div className="section bank">
        <h3><Icon n="bank" size={14} />{'Interest rates'}</h3>
        <Info text="Commercial banks lend at the policy rate plus a spread: it widens with unrest, heavy household debt, loans in arrears and default. Deposits pay a little under the policy rate. Two-year government bonds follow the policy rate plus a risk premium. Raise the policy rate to cool borrowing and prices; cut it to make loans cheap." />
        <div className="kpis">
          <Kpi who={WHO.policy} label="Policy rate" v={x.policy} prev={prev?.policy} color={C.policy} tip={has(p, 'central_bank') ? 'Set by your central bank (Economy tab, Treasury).' : 'Without a central bank, the neutral 3%. Research a Central Bank to set it.'} />
          <Kpi who={WHO.lend} label="Bank lending" v={x.lend} prev={prev?.lend} color={C.lend} tip={`Policy rate + spread ${x.spread.toFixed(2)}%p`} />
          <Kpi who={WHO.deposit} label="Deposits" v={x.deposit} color={C.deposit} />
          <Kpi who={WHO.bond} label="New bond yield" v={x.bond} prev={prev?.bond} color={C.bond} />
        </div>
        {hist.length < 2 ? <Soon /> : <Lines firstTurn={first} unit="%" height={130} series={[line('policy', 'Policy', (h) => h.policy), line('lend', 'Lending', (h) => h.lend), line('bond', 'Bonds', (h) => h.bond)]} />}
      </div>

      <WorldMoney s={s} p={p} />
      <Reserves s={s} p={p} gdpYear={x.gdpYear} />

      <div className="section bank">
        <h3><Icon n="home" size={14} />{'Household loans'}</h3>
        <Info text="Families borrow more when loans are cheap and the economy grows, which lifts spending (the consumer sector) and prices. They also borrow when it shrinks, to get by. If the slump lasts more than three quarters, or over 4% of loans are in arrears, banks hold back and loans shrink. Above 3% in arrears, people grow restless." />
        <div className="kv">
          <Row k="Outstanding" v={x.hh.toFixed(1)} />
          <Row k="Against GDP" v={pct(x.hhRatio, 0)} tip="Household loans against a year's output" warn={x.hhRatio > 100} />
          <Row k="Growth this quarter" v={`${x.growth >= 0 ? '+' : ''}${x.growth.toFixed(1)}%`} />
          {(f.livingLoans ?? 0) >= 0.0005 && <Row k="For living costs" v={`+${(f.livingLoans! * 100).toFixed(1)}%`} tip="Loans taken this quarter to get by. They appear when the economy shrinks." />}
          {banksTight(p) && <Row k="Banks' lending" v="Held back" tip="The slump has lasted more than three quarters, or over 4% of loans are in arrears." warn />}
          {Math.abs(loanSpending(p) - 1) >= 0.0005 && <Row k="Effect on sales tax" v={`${loanSpending(p) >= 1 ? '+' : ''}${((loanSpending(p) - 1) * 100).toFixed(1)}%`} tip="Families spend what they borrow, so sales and food taxes bring in more while loans grow, and less when they shrink." />}
          <Row k="Repayment burden" v={pct(x.dsr)} tip="Interest and principal due in a year, against a year's output" warn={x.dsr > 10} />
          <Row k="In arrears" v={pct(x.delinq)} tip="Share of household loans behind on payments. Above 3% it unsettles the public." warn={x.delinq > 3} />
        </div>
      </div>

      <div className="section bank">
        <h3><Icon n="log" size={14} />{'National debt'}</h3>
        <div className="kv">
          <Row k="Outstanding" v={x.debt.toFixed(1)} />
          <Row k="Against GDP" v={pct(x.govRatio, 0)} tip="Government bonds against a year's output. Lenders charge more as it climbs." warn={x.govRatio > 90} />
          <Row k="Held abroad" v={pct(x.foreignShare, 0)} />
          <Row k="Average rate on debt" v={x.debt > 0 ? pct(x.avgRate, 2) : '—'} tip="What you pay on average for money borrowed before. New loans pay the bond yield of the day." />
          <Row k="Interest / turn" v={x.interest.toFixed(1)} />
        </div>
        <h4 className="sub">{'Debt against GDP'}</h4>
        {hist.length < 2 ? <Soon /> : <Lines firstTurn={first} unit="%" height={120} series={[line('gov', 'Government', (h) => h.gov), line('hh', 'Households', (h) => h.hh)]} />}
      </div>

      {cmp.length > 1 && <div className="section bank">
        <h3><Icon n="globe" size={14} />{'Compared with other nations'}</h3>
        <h4 className="sub">{'National debt / GDP'}</h4>
        <Bars unit="%" data={[...cmp].sort((a, b) => b.v.govRatio - a.v.govRatio).map(({ q, v }) => ({ id: q.id, label: q.name, value: Math.round(v.govRatio), color: q.color, me: q.id === p.id }))} />
        <h4 className="sub">{'Household loans / GDP'}</h4>
        <Bars unit="%" data={[...cmp].sort((a, b) => b.v.hhRatio - a.v.hhRatio).map(({ q, v }) => ({ id: q.id, label: q.name, value: Math.round(v.hhRatio), color: q.color, me: q.id === p.id }))} />
        <h4 className="sub">{'Bank lending rate'}</h4>
        <Bars unit="%" fmt={(v) => pct(v, 2)} data={[...cmp].sort((a, b) => b.v.lend - a.v.lend).map(({ q, v }) => ({ id: q.id, label: q.name, value: v.lend, color: q.color, me: q.id === p.id }))} />
      </div>}
    </>
  );
}

/** Foreign reserves: what they are made of and how they hold up the currency. */
function Reserves({ s, p, gdpYear }: { s: GameState; p: Player; gdpYear: number }) {
  const f = finOf(p), r = reservesOf(s, p);
  const ratio = (100 * r.total) / Math.max(1, gdpYear);
  const flow = f.fxFlow ?? 0;
  return (
    <div className="section bank">
      <h3><Icon n="treasury" size={14} />{'Foreign reserves'}</h3>
      <Info text="Gold, other nations' bonds and foreign shares, valued in your money. Reserves hold up your currency, soften its falls (your central bank sells them to defend it) and lower your bond yields. Buying foreign assets sends money abroad: your currency dips a little and theirs rises; selling them brings it back. If a nation whose bonds you hold defaults, your reserves take the loss." />
      <div className="kv">
        <Row k="Total" v={r.total.toFixed(1)} />
        <Row k="Against GDP" v={pct(ratio, 0)} tip="Reserves against a year's output. Up to 50% of a fall in the currency can be absorbed." />
        <Row k="Currency value" v={f.currency.toFixed(1)} tip="100 = par. Higher means imports and foreign assets are cheaper for you." warn={f.currency < 85} />
        {Math.abs(flow) >= 0.1 && <Row k="Sent abroad this turn" v={(-flow).toFixed(1)} />}
      </div>
      {r.total > 0 && <ShareBar total={r.total} parts={[
        { id: 'gold', label: 'Gold', value: Math.round(r.gold * 10) / 10, color: '#eab308' },
        { id: 'bonds', label: 'Foreign bonds', value: Math.round(r.bonds * 10) / 10, color: '#38bdf8' },
        { id: 'stocks', label: 'Foreign shares', value: Math.round(r.stocks * 10) / 10, color: '#a78bfa' },
      ]} />}
    </div>
  );
}
