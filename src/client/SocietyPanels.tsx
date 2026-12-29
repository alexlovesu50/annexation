// Panels for the people (Nation tab), victory roads, mobilisation and intelligence (Military tab), the trade
// balance and tariffs (Trade tab), energy (Economy tab) and world crises (Command tab).
import { Check, Glide, Translate, scriptOf } from './motion';
import { L, getLang } from './i18n';
import { useState } from 'react';
import type { CrisisKind, GameState, MigrationPolicy, Player, PlantKind, SpyOp } from '../shared/types';
import { act } from './net';
import { Icon, Info } from './ui-icons';
import { Lines, ShareBar } from './charts';
import { NumInput } from './NumInput';
import { has } from '../shared/tech';
import { SKINS, facesOf, folkOf } from '../shared/people';
import { activeHumans, priceOf } from '../shared/engine/helpers';
import { say, type M } from './guide/say';
import { approvalDrivers, electionEvery, labour, societyOf } from '../shared/engine/society';
import { diploMarks, greatPower, hegemony, holdOf, OWN_ROADS, victoryProgress } from '../shared/engine/victory';
import { walked } from '../shared/paths';
import { PathMarks } from './PathPanel';
import { OPS, OPS_PER_TURN, cyberCost, opBlock, opChance } from '../shared/engine/intel';
import { MAX_TARIFF, tariffOn } from '../shared/engine/trade';
import { OIL_BASE, PLANTS, capacityOf, energyDemand, energyOf, oilPlan, reserveCover, weatherFactor } from '../shared/engine/energy';
import { CRISES } from '../shared/engine/crises';
import { finOf } from '../shared/engine/finance';
import { why } from './help';

const PARTY: Record<string, string> = { left: 'Left', centre: 'Centre', right: 'Right' };
const PARTY_C: Record<string, string> = { left: '#f472b6', centre: '#a78bfa', right: '#38bdf8' };
const DRIVER: Record<string, string> = { stability: 'Stability', prices: 'Prices', growth: 'Growth', war: 'War', hunger: 'Hunger', migration: 'Immigration', media: 'State media', mobilised: 'Mobilisation', season: 'Campaign season', taxes: 'Taxes', charm: 'Leader', hope: 'Promises' };
const Row = ({ k, v, tip, warn }: { k: string; v: string; tip?: string; warn?: boolean }) => <><span data-tip={tip}>{k}</span><b className={warn ? 'warnv' : ''}>{v}</b></>;
const Meter = ({ v, color, tip }: { v: number; color: string; tip?: string }) => (
  <div className="meter" data-tip={tip}><b style={{ width: `${Math.max(1, Math.min(100, v))}%`, background: `linear-gradient(90deg, ${color}66, ${color})` }} /></div>
);
const econ = (s: GameState) => s.phase.startsWith('econ_');

const VOTE = { info: [
  'Approval moves every turn with stability, prices, growth, war, hunger and immigration. Every {e} turns there is an election. Below 50% the government falls: for {n} turns a caretaker government runs the nation and you can only watch, then you return. Stability −4, and the new party changes the economy (left: steadier, slightly lower output; right: more output, a little more unrest). With press freedom under 25 elections are staged and always won, at a price: stability −8, and relations −5 with every nation whose press is free.',
  '지지율은 안정도·물가·성장·전쟁·굶주림·이민에 따라 턴마다 움직여요. {e}턴마다 선거가 있어요. 50%를 못 넘기면 정권을 잃어, {n}턴 동안 임시 정부가 나라를 운영하고 나는 지켜보기만 해요. 그 뒤 다시 돌아와요. 안정도도 4 떨어지고, 새 여당에 따라 경제가 달라져요(진보: 사회 안정, 생산 조금 감소 / 보수: 생산 증가, 불만 조금 증가). 언론 자유가 25 미만이면 선거를 조작해 항상 이기지만 대가가 커요: 안정도 −8, 언론이 자유로운 모든 나라와 관계 −5.',
  'Поддержка меняется каждый ход: стабильность, цены, рост, войны, голод и иммиграция. Выборы проходят раз в {e} ходов. Если поддержка ниже 50%, вы теряете власть: ходов под временным правительством — {n}, вы только наблюдаете, затем возвращаетесь. Стабильность −4, новая партия меняет экономику (левые: спокойнее, выпуск чуть ниже; правые: выпуск выше, недовольства чуть больше). При свободе прессы ниже 25 выборы поддельные и всегда выиграны, но дорого: стабильность −8 и отношения −5 с каждой страной со свободной прессой.',
  '支持率每回合随稳定度、物价、增长、战争、饥饿和移民变化。每 {e} 回合举行一次选举。低于 50% 就会下台：{n} 回合内由看守政府治国，你只能旁观，之后重新执政。稳定度 −4，新执政党也会改变经济（左翼：社会更稳，产出略低；右翼：产出更高，不满略增）。新闻自由低于 25 时选举由官方操控、必定获胜，但代价很大：稳定度 −8，与所有新闻自由的国家关系 −5。',
] } satisfies Record<string, M>;

// ---------- Nation tab ----------
export function SocietyPanel({ s, p }: { s: GameState; p: Player }) {
  const q = societyOf(p);
  const d = q.drivers ?? approvalDrivers(s, p);
  const [press, setPress] = useState(q.press);
  const left = q.nextElection - s.turn;
  const hist = q.hist ?? [];
  return (
    <>
      <div className="section soc">
        <h3><Icon n="vote" size={14} />{'Public opinion'}</h3>
        {s.settings.outTurns ? <span data-notr><Info text={say(VOTE.info, { n: s.settings.outTurns, e: electionEvery(s) })} /></span>
          : <Info text="Approval moves every turn with stability, prices, growth, war, hunger and immigration. Every two years there is an election: below 50% the government falls, the opposition takes over (stability −4) and its platform changes the economy. Left: steadier society, slightly lower output. Right: more output, a little more unrest. With press freedom under 25 elections are staged: always won, but they cost stability. Approval feeds back into stability every turn: keep prices down (a firm policy rate, a sound currency, cheap energy) and the public stays with you." />}
        <div className="row" style={{ alignItems: 'center', gap: 10 }}>
          <b style={{ fontSize: 24 }}>{q.approval.toFixed(0)}%</b>
          <div className="grow"><Meter v={q.approval} color={q.approval >= 50 ? '#4ade80' : '#f87171'} tip="Approval of the government" /></div>
        </div>
        <div className="chips">{Object.entries(d).filter(([, v]) => Math.abs(v) >= 0.5).sort((a, b) => a[1] - b[1]).map(([k, v]) => (
          <span key={k} className={'chip ' + (v > 0 ? 'pos' : 'neg')}>{DRIVER[k] ?? k} {v > 0 ? '+' : ''}{v.toFixed(1)}</span>))}</div>
        <div className="kv">
          <Row k="Governing party" v={PARTY[q.party]} />
          <Row k="Next election" v={left <= 0 ? '—' : `${left}`} tip="Turns until the vote" warn={left <= 1 && q.approval < 50} />
          {q.elections?.length ? <Row k="Last election" v={`${q.elections.at(-1)!.share.toFixed(0)}% · ${q.elections.at(-1)!.won ? '✓' : '✗'}`} /> : null}
        </div>
        {hist.length >= 2 && <Lines firstTurn={hist[0].turn} height={110} unit="" series={[
          { id: 'a', label: 'Approval', color: '#4ade80', pts: hist.map((h) => h.approval) },
          { id: 'w', label: 'War weariness', color: '#f87171', pts: hist.map((h) => h.weariness) },
        ]} />}
        <div className="fin-row"><span data-tip="High: free debate and culture, but above 85 the press can whip up the public (a media frenzy costs stability). Low (under 40): state media lift approval; under 25 elections are staged. Every cut shakes the country by how big it is, and the shock lingers a few turns.">{'Press freedom'}</span>
          <NumInput min={0} max={100} step={5} decimals={0} value={press} onChange={setPress} />
          <button className="small" disabled={!econ(s) || press === q.press} data-why={why([!econ(s), 'Only during the economy phase'], [press === q.press, 'Nothing changed yet'])} onClick={() => act({ t: 'setPress', level: press })}>{'Set'}</button></div>
      </div>
      <div className="section soc">
        <h3><Icon n="people" size={14} />{'Population'}</h3>
        <Info text="People work: income rises and falls with the working-age population. Births fall as the country ages; migrants arrive where incomes are higher and life is calm, and are mostly of working age. Too many newcomers at once (over 10-15% born abroad) strain stability and opinion, more so under a right-wing government. War and hunger drive refugees out." />
        <div className="kv">
          <Row k="Population" v={`${q.pop.toFixed(1)} M`} />
          <Row k="Working age" v={`${labour(q).toFixed(1)} M`} tip="Income follows this against where you started" />
          <Row k="Aged 65+" v={`${(q.old * 100).toFixed(1)}%`} warn={q.old > 0.2} />
          <Row k="Births" v={`${q.births.toFixed(1)}‰`} tip="Per 1000 people a year" />
          <Row k="Born abroad" v={`${(q.foreign * 100).toFixed(1)}%`} warn={q.foreign > 0.15} />
          <Row k="Migrants last turn" v={`${q.migrants >= 0 ? '+' : ''}${(q.migrants * 1000).toFixed(0)}k`} />
        </div>
        <Glide className="seg">{(['open', 'managed', 'closed'] as MigrationPolicy[]).map((m) => (
          <button key={m} className={q.immigration === m ? 'on' : ''} disabled={!econ(s)} data-why={'Only during the economy phase'} onClick={() => act({ t: 'setImmigration', policy: m })}>
            {m === 'open' ? '🚪' : m === 'managed' ? '🛂' : '🚫'} {m === 'open' ? 'Open borders' : m === 'managed' ? 'Managed' : 'Closed'}</button>))}</Glide>
        <Ranks p={p} />
      </div>
    </>
  );
}

/** Two dozen soldiers of the army, for the origins of its people. */
function Ranks({ p }: { p: Player }) {
  const f = folkOf(p), l = Array.from({ length: 6 }, (_, i) => facesOf(f, String.fromCharCode(i)).slice(0, 4)).flat().sort((a, b) => Number(b === f.own) - Number(a === f.own) || a - b);
  return (
    <div className="fin-row ranks"><span data-tip="The border policy shows in the faces of your soldiers after a few turns. Looks do not affect how well they fight.">Your soldiers</span>
      <i aria-hidden>{l.map((x, i) => <b key={i} style={{ background: SKINS[x] }} />)}</i></div>
  );
}

export function VictoryPanel({ s, p }: { s: GameState; p: Player }) {
  const v = victoryProgress(s, p);
  return (
    <div className="section roads">
      <h3><Icon n="trophy" size={14} />{'Roads to victory'}</h3>
      <span style={{ fontSize: 12 }}>• {'Be the last nation with a capital.'}</span>
      <span style={{ fontSize: 12 }}>• {'Fully annex every strategic resource tile.'}</span>
      {!walked(p, s.turn) && <GreatPower s={s} p={p} />}
      {p.path && <small className="muted">{'Your national path opens these roads and closes the others.'}</small>}
      {v.map((x) => (
        <div key={x.id} className="vic">
          <div className="row"><span className="grow">{x.label}</span><b>{Math.round(x.value * 100)}%</b></div>
          <Meter v={x.value * 100} color={x.value >= 0.75 ? '#fbbf24' : '#7c5cff'} />
          <small className="muted">{x.detail}</small>
          {OWN_ROADS.includes(x.id) && <PathMarks s={s} p={p} />}
          {x.id === 'econ' && <EconMarks s={s} p={p} />}
          {x.id === 'diplo' && <DiploMarks s={s} p={p} />}
          {x.holding !== undefined && <small className="good">⏳ {'Hold it'} {x.holding}/{holdOf(x.id)}</small>}
          {x.blocked && <small className="bad">{p.path ? walked(p, s.turn) ? 'Reached, but your standing in the world is too low for it.' : 'Reached, but your nation has not walked its path long enough.' : 'Reached, but you are not yet a world power (see above).'}</small>}
        </div>))}
      <RivalsNear s={s} p={p} />
    </div>
  );
}
const DIPLO_TEXT: Record<string, string> = {
  council: 'Permanent member of the Security Council',
  hostile: 'No hostile nation (relations above −50, no war)',
  culture: 'Culture: top two',
  military: 'Military: top two',
  landmarks: 'Landmarks (architecture works)',
  press: 'Press freedom 90 or more',
  stability: 'Stability 70 or more',
};
function DiploMarks({ s, p }: { s: GameState; p: Player }) {
  const d = diploMarks(s, p);
  return (
    <div className="marks">
      {d.list.map((x) => <div key={x.id} className="gprow"><Check ok={x.ok} /><span className="grow">{DIPLO_TEXT[x.id]}</span><b data-notr={x.id === 'hostile' ? '' : undefined}>{x.v}</b></div>)}
      <small className="muted">{'Plus an economy in the top two (second within 30% of the first).'}</small>
    </div>
  );
}
/** The four marks of financial hegemony. */
function EconMarks({ s, p }: { s: GameState; p: Player }) {
  const h = hegemony(s, p);
  const row = (ok: boolean, text: string, v: string) => <div className="gprow"><Check ok={ok} /><span className="grow">{text}</span><b>{v}</b></div>;
  return (
    <div className="marks">
      {row(h.lowestYield, 'Government bond yield within 1 point of the lowest in the world', `${h.yield.toFixed(1)}% (≤${h.yieldCap.toFixed(1)}%)`)}
      {row(h.topIndex, 'Highest stock index in the world', `${Math.round(h.index)}`)}
      {row(h.held, 'Two thirds of the other nations hold your bonds', `${h.holders}/${h.need}`)}
      {row(h.reserve, "Reserve currency (half of the world's money)", `${Math.round(s.reserve?.share[p.id] ?? 0)}%`)}
    </div>
  );
}
/** The standing every peaceful victory needs: a leading economy and the strongest armed forces (or an alliance with them). */
function GreatPower({ s, p }: { s: GameState; p: Player }) {
  const g = greatPower(s, p);
  const top = s.players.find((x) => x.id === g.milTop);
  return (
    <div className={'gp ' + (g.ok ? 'ok' : '')}>
      <div className="row"><b className="grow iconline"><Check ok={g.ok} /> {'World power standing'}</b></div>
      <small className="muted">{'Culture, science, diplomacy, the economy or arms alone do not make the leading nation. Every road below also needs both of these:'}</small>
      <div className="gprow"><Check ok={g.econOk} /><span className="grow">{'Economy: first, or second within 30% of the first'}</span>
        <b>{`#${g.econRank}`}{g.econRank > 1 && <small className="muted"> −{Math.round(g.gap * 100)}%</small>}</b></div>
      <div className="gprow"><Check ok={g.milOk} /><span className="grow">{'Military: strongest, or allied with the strongest'}</span>
        <b>{`#${g.milRank}`}{g.milRank > 1 && <small className="muted"> {Math.round(g.power)}/{Math.round(g.topPower)}</small>}</b></div>
      {g.milRank > 1 && top && <small className={g.allied ? 'good' : 'muted'}>{g.allied ? '🤝' : '⚔'} {top.name}: {g.allied ? 'allied' : 'not allied'}</small>}
      <small className={g.econOk && (g.milRank <= 2 || g.allied) ? 'good' : 'muted'}>{'Cultural victory and economic hegemony: second-strongest military is enough.'}</small>
    </div>
  );
}
function RivalsNear({ s, p }: { s: GameState; p: Player }) {
  const near = activeHumans(s).filter((x) => x.id !== p.id).flatMap((x) => victoryProgress(s, x).filter((v) => v.value >= 0.6).map((v) => ({ x, v })));
  // a nation holding a reached victory: the world has a few turns left to stop it
  if (!near.length) return null;
  return <div className="warnbox">{near.map(({ x, v }) => <div key={x.id + v.id}>⚠ <b>{x.name}</b> · {v.label} {Math.round(v.value * 100)}%{v.holding !== undefined && <> · ⏳ {v.holding}/{holdOf(v.id)}</>}</div>)}</div>;
}

// ---------- Military tab ----------
export function MobilisePanel({ s, p }: { s: GameState; p: Player }) {
  const q = societyOf(p);
  return (
    <div className="section">
      <h3><Icon n="horn" size={14} />{'Mobilisation'}</h3>
      <Info text="General mobilisation: land units cost 1 money less, but factories lose workers (income −10%), energy demand rises 10%, approval drops 3 and war weariness grows every turn. War weariness builds with every battle and lost city and fades in peace; above 30 it erodes stability." />
      <div className="kv">
        <Row k="War weariness" v={`${q.weariness.toFixed(0)}`} warn={q.weariness > 30} />
      </div>
      <Meter v={q.weariness} color="#f87171" />
      <button className={q.mobilised ? 'primary' : ''} disabled={!econ(s)} data-why={'Only during the economy phase'} onClick={() => act({ t: 'setMobilisation', on: !q.mobilised })}>
        {q.mobilised ? 'Stand down' : 'Order general mobilisation'}</button>
    </div>
  );
}

const OP_ORDER: SpyOp[] = ['network', 'watch', 'steal_tech', 'sabotage', 'meddle', 'cyber_bank', 'cyber_grid', 'cyber_air'];
/** The operations that can be ordered against one nation (shown in the intelligence tab). */
export function OpsPanel({ s, p, t }: { s: GameState; p: Player; t: Player }) {
  const i = p.intel;
  const used = i?.opsTurn === s.turn ? i.opsCount ?? 0 : 0;
  const buying = s.phase === 'econ_purchase';
  return (
    <div className="section intel">
      <h3><Icon n="eye" size={14} />{'Order an operation'}</h3>
      <Info text="Plant agents in a nation first (a network of up to 3); then you can watch its forces, steal technology, sabotage, or meddle in its politics. With Computing you can launch cyber attacks. Every operation may be caught: relations fall 20-30 and the target rallies. A failed operation burns agents." />
      <div className="muted" style={{ fontSize: 12 }}>{'Operations this turn'} {used}/{OPS_PER_TURN}</div>
      <div className="ops">{OP_ORDER.map((op) => {
        const spec = OPS[op], block = opBlock(s, p, t, op);
        const ch = opChance(p, t, op);
        return (
          <div key={op} className={'op' + (block ? ' off' : '')} data-tip={spec.text}>
            <span className="grow">{spec.cyber ? '💻' : '🕵'} {spec.name}</span>
            <small className="muted">{block ?? `${Math.round(ch * 100)}%`}</small>
            <button className="small" disabled={!buying || !!block || p.res.dev < spec.dev * priceOf(p)} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [block, block ?? ''], [p.res.dev < spec.dev * priceOf(p), 'Not enough money'])} onClick={() => act({ t: 'spyOp', nation: t.id, op })}>{(spec.dev * priceOf(p)).toFixed(1)}</button>
          </div>);
      })}</div>
    </div>
  );
}
export function CyberDefence({ s, p }: { s: GameState; p: Player }) {
  const lvl = p.intel?.cyber ?? 0, buying = s.phase === 'econ_purchase';
  return (
    <div className="section">
      <div className="fin-row"><span data-tip="Each level makes enemy operations against you less likely to work and more likely to be caught.">{'Cyber defence'} {lvl}/3</span>
        <button className="small" disabled={!buying || lvl >= 3 || !has(p, 'computing')} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [lvl >= 3, 'Already at the highest level'], [!has(p, 'computing'), 'Needs the Computing research'])} onClick={() => act({ t: 'cyberDefense' })}>
          {has(p, 'computing') ? (lvl >= 3 ? '✓' : `+1 · ${(cyberCost(lvl).dev * priceOf(p)).toFixed(1)}`) : 'Requires Computing'}</button></div>
    </div>
  );
}

/** The newest file our agents brought home, arriving as a classified document translated from their language. */
export function Dossier({ s, p, nation }: { s: GameState; p: Player; nation: string }) {
  const op = (p.intel?.ops ?? []).filter((o) => !o.by && o.ok && o.op !== 'network' && !OPS[o.op].cyber && o.target === nation && o.turn >= s.turn - 1).slice(-1)[0];
  if (!op) return null;
  const them = s.players.find((x) => x.id === op.target);
  if (!them) return null;
  const n = them.name;
  const body: Record<string, [string, string][]> = {
    watch: [[`Troop positions and cities of ${n} mapped.`, `${n}의 병력 배치와 도시 위치 확보.`], ['Their forces stay visible to us for two turns.', '2턴 동안 적 병력이 지도에 드러남.']],
    steal_tech: [[`Research files copied from the laboratories of ${n}.`, `${n} 연구소의 기술 문서 복사 완료.`], ['Our scientists now hold the technology.', '해당 기술은 이제 우리 것.']],
    sabotage: [[`Charges set at an industrial site in ${n}.`, `${n}의 산업 시설에 폭약 설치.`], ['Production there is down.', '해당 시설 생산 중단.']],
    meddle: [[`Rumours planted in the press of ${n}.`, `${n} 언론에 소문 유포.`], ['Their government is losing approval.', '정부 지지율 하락 중.']],
  };
  const lines = body[op.op] ?? [[OPS[op.op].name, OPS[op.op].name]];
  const script = scriptOf(them.id, getLang());
  const k = `${op.turn}${op.op}${op.target}`;
  return (
    <div className="dossier" key={k}>
      <span className="stamp">{L('TOP SECRET', '극비')}</span>
      <div className="hd"><Translate text={L(`Intelligence report · ${n} · T${op.turn}`, `정보 보고 · ${n} · ${op.turn}턴`)} script={script} ms={600} /></div>
      {lines.map(([en, kr], i) => <p key={i}><Translate text={L(en, kr)} script={script} delay={500 + i * 500} ms={900} /></p>)}
    </div>
  );
}

// ---------- Trade tab ----------
export function TradeBalance({ s, p }: { s: GameState; p: Player }) {
  const f = finOf(p), t = f.trade;
  const others = activeHumans(s).filter((x) => x.id !== p.id);
  const [rates, setRates] = useState<Record<string, number>>(() => Object.fromEntries(others.map((o) => [o.id, tariffOn(p, o.id)])));
  const hist = f.tradeHist ?? [];
  return (
    <div className="section trade">
      <h3><Icon n="trade" size={14} />{'Trade balance'}</h3>
      <Info text="Goods flow between nations every turn: big economies on good terms trade most, sea lanes add 30% while pirates leave them open, war and sanctions nearly stop it. Goods traded by direct offers count toward your trade volume. A weaker currency sells more abroad. Trade adds income (more from exports). Tariffs keep a nation's goods out and earn revenue, but raise prices at home and sour relations every turn. Exports, imports, oil bought and sold, and income from foreign assets make the current account: a surplus lifts your currency, a deficit weakens it." />
      {t ? <div className="kpis">
        <div className="kpi"><span className="k"><i style={{ background: '#4ade80' }} />{'Exports'}</span><b>{t.x.toFixed(1)}</b></div>
        <div className="kpi"><span className="k"><i style={{ background: '#f87171' }} />{'Imports'}</span><b>{t.m.toFixed(1)}</b></div>
        <div className="kpi"><span className="k"><i style={{ background: '#fbbf24' }} />{'Trade balance'}</span><b className={t.nx < 0 ? 'warnv' : ''}>{t.nx >= 0 ? '+' : ''}{t.nx.toFixed(1)}</b></div>
        <div className="kpi" data-tip="Trade balance plus income from foreign bonds minus interest paid abroad"><span className="k"><i style={{ background: '#a78bfa' }} />{'Current account'}</span><b className={t.ca < 0 ? 'warnv' : ''}>{t.ca >= 0 ? '+' : ''}{t.ca.toFixed(1)}</b></div>
      </div> : <span className="muted" style={{ fontSize: 12 }}>{'Trade figures appear from next turn.'}</span>}
      {!!t?.deals && <div className="fin-row"><span className="grow" data-tip="Goods and arms traded by accepted offers. They count toward your trade volume, up to as much as your everyday trade.">{'Direct deals (a turn, over the last year)'}</span><b>{t.deals.toFixed(1)}</b></div>}
      {hist.length >= 2 && <Lines firstTurn={hist[0].turn} height={110} series={[
        { id: 'x', label: 'Exports', color: '#4ade80', pts: hist.map((h) => h.x) },
        { id: 'm', label: 'Imports', color: '#f87171', pts: hist.map((h) => h.m) },
      ]} />}
      <table className="mkt duty">
        <thead><tr><th /><th>{'Exports'}</th><th>{'Imports'}</th><th data-tip="Your tariff on their goods / theirs on yours">{'Tariff'}</th><th /></tr></thead>
        <tbody>{others.map((o) => {
          const pr = t?.partners[o.id];
          return (
            <tr key={o.id}>
              <td><span className="swatch" style={{ background: o.color }} /> {o.name}</td>
              <td>{pr ? pr.x.toFixed(1) : '—'}</td><td>{pr ? pr.m.toFixed(1) : '—'}</td>
              <td><NumInput min={0} max={MAX_TARIFF} step={5} decimals={0} value={rates[o.id] ?? 0} onChange={(v) => setRates({ ...rates, [o.id]: v })} style={{ width: 52 }} />
                <small className={tariffOn(o, p.id) ? 'warnv' : 'muted'}> / {tariffOn(o, p.id)}%</small></td>
              <td><button className="small" disabled={!econ(s) || (rates[o.id] ?? 0) === tariffOn(p, o.id)} data-why={why([!econ(s), 'Only during the economy phase'], [(rates[o.id] ?? 0) === tariffOn(p, o.id), 'Nothing changed yet'])} onClick={() => act({ t: 'setTariff', nation: o.id, rate: rates[o.id] ?? 0 })}>{'Set'}</button></td>
            </tr>);
        })}</tbody>
      </table>
    </div>
  );
}

// ---------- Economy tab: energy ----------
const PLANT_ORDER: PlantKind[] = ['thermal', 'renewable', 'nuclear'];
export function EnergyPanel({ s, p }: { s: GameState; p: Player }) {
  const e = energyOf(p), l = e.last, plan = oilPlan(s, p), cap = capacityOf(s, p);
  const [reserve, setReserve] = useState(e.reserveTurns);
  const buying = s.phase === 'econ_purchase';
  const cover = reserveCover(s, p);
  const hist = e.hist ?? [];
  const oilHist = s.oilHistory ?? [];
  return (
    <>
      <div className="section energy">
        <h3><Icon n="power" size={14} />{'Energy'}</h3>
        <Info text="The economy runs on energy, and demand grows with output and industry. The old grid can make only 6 energy a turn: build power plants from the start, or demand goes unmet. Solar and wind farms and nuclear plants need no oil, so they keep the lights on in an oil shock (when exporters hold back half their oil); thermal plants (2.5 energy an oil, 3 with Power Grid) and the old grid (2) burn it. Oil you lack is bought on the world market at whatever it costs, which pushes prices up. If the market has none or you cannot pay, factories stop: next turn's income falls and stability drops. Oil above your reserve is offered to the world. Oil is priced in world money: a weak currency makes every barrel dearer, so a sound currency (a firm policy rate, low debt, reserves, a current-account surplus) is energy security." />
        <div className="kpis">
          <div className="kpi"><span className="k"><i style={{ background: '#fbbf24' }} />{'Demand'}</span><b>{energyDemand(p).toFixed(1)}</b></div>
          <div className="kpi" data-tip="What your plants and the old grid can make in a turn, with fuel"><span className="k"><i style={{ background: '#a3e635' }} />{'Capacity'}</span><b className={cap < energyDemand(p) ? 'warnv' : ''}>{cap.toFixed(1)}</b></div>
          <div className="kpi" data-tip="Energy produced last turn"><span className="k"><i style={{ background: '#4ade80' }} />{'Generation'}</span><b>{l ? (l.demand * (1 - l.short)).toFixed(1) : '—'}</b></div>
          <div className="kpi" data-tip="Oil in store, and how many turns it lasts at today's burn"><span className="k"><i style={{ background: '#38bdf8' }} />{'Oil reserve'}</span><b className={cover < 2 ? 'warnv' : ''}>{p.res.oil.toFixed(0)}</b><small className="muted">{cover >= 99 ? '∞' : cover.toFixed(1)} {'turns'}</small></div>
          <div className="kpi" data-tip={`World oil price per barrel (base ${OIL_BASE})`}><span className="k"><i style={{ background: '#f87171' }} />{'Oil price'}</span><b className={(s.oilPrice ?? OIL_BASE) > OIL_BASE * 1.8 ? 'warnv' : ''}>{(s.oilPrice ?? OIL_BASE).toFixed(2)}</b></div>
        </div>
        {plan.unserved > 0 && <div className="warnbox">⚡ {'Not enough power plants'}: {plan.unserved.toFixed(1)} {'energy of demand has no plant to make it. Build plants below before the turn ends, or factories stop.'}</div>}
        {l && l.short > 0 && <div className="warnbox">🔌 {'Shortage'}: {Math.round(l.short * 100)}% {'of demand unmet. Income falls next turn.'}</div>}
        {l && <ShareBar total={Math.max(0.1, l.demand)} parts={[
          { id: 'th', label: 'Oil (thermal & grid)', value: l.thermal, color: '#f97316' },
          { id: 'rn', label: 'Solar & wind', value: l.renewable, color: '#4ade80' },
          { id: 'nu', label: 'Nuclear', value: l.nuclear, color: '#a78bfa' },
          ...(l.short > 0 ? [{ id: 'sh', label: 'Shortage', value: Math.round(l.short * l.demand * 10) / 10, color: '#ef4444', hatch: true }] : []),
        ]} />}
        <div className="kv">
          <Row k="Oil burned per turn" v={plan.oil.toFixed(1)} />
          <Row k="Oil produced last turn" v={`${finOf(p).lastIncome?.oil ?? 0}`} />
          {l && l.bought > 0 && <Row k="Bought abroad" v={`${l.bought.toFixed(1)} · −${l.cost.toFixed(1)}`} warn />}
          {l && l.sold > 0 && <Row k="Sold abroad" v={`${l.sold.toFixed(1)} · +${l.revenue.toFixed(1)}`} />}
          {e.plants.nuclear > 0 && <Row k="Uranium per turn" v={`${Math.ceil(e.plants.nuclear / 2)} (${Math.round(p.res.uranium * 10) / 10})`} warn={p.res.uranium < Math.ceil(e.plants.nuclear / 2)} />}
          {e.plants.renewable > 0 && <Row k="Weather for solar & wind" v={`${Math.round(weatherFactor(s, p) * 100)}%`} />}
        </div>
        <div className="fin-row"><span data-tip="Oil kept back; anything above it is offered on the world market">{'Reserve to keep (turns)'}</span>
          <NumInput min={0} max={20} step={1} decimals={0} value={reserve} onChange={setReserve} />
          <label className="row" style={{ gap: 4, fontSize: 12 }}><input type="checkbox" checked={e.sell} onChange={(x) => act({ t: 'setEnergy', reserveTurns: reserve, sell: x.target.checked })} />{'Sell surplus'}</label>
          <button className="small" disabled={reserve === e.reserveTurns} data-why={'Nothing changed yet'} onClick={() => act({ t: 'setEnergy', reserveTurns: reserve, sell: e.sell })}>{'Set'}</button></div>
        {hist.length >= 2 && <Lines firstTurn={hist[0].turn} height={110} series={[
          { id: 'd', label: 'Demand', color: '#fbbf24', pts: hist.map((h) => h.demand) },
          { id: 'g', label: 'Supply', color: '#4ade80', pts: hist.map((h) => h.supply) },
          { id: 'o', label: 'Oil stock', color: '#38bdf8', pts: hist.map((h) => h.stock) },
        ]} />}
        {oilHist.length >= 2 && <Lines firstTurn={s.turn - oilHist.length + 1} height={90} series={[{ id: 'p', label: 'Oil price', color: '#f87171', pts: oilHist }]} />}
      </div>
      <div className="section">
        <h3><Icon n="plant" size={14} />{'Power plants'}</h3>
        {PLANT_ORDER.map((k) => {
          const spec = PLANTS[k], ok = !spec.tech || has(p, spec.tech);
          return (
            <div key={k} className="row plant" data-tip={spec.text}>
              <span className="grow">{spec.icon} {spec.name} <b>×{e.plants[k]}</b></span>
              {ok ? <button className="small" disabled={!buying || p.res.dev < spec.cost.dev * priceOf(p) || p.res.iron < spec.cost.iron} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [p.res.dev < spec.cost.dev * priceOf(p), 'Not enough money'], [p.res.iron < spec.cost.iron, 'Not enough iron'])} onClick={() => act({ t: 'buildPlant', kind: k })}>
                + {(spec.cost.dev * priceOf(p)).toFixed(1)}💰 {spec.cost.iron}⛏</button>
                : <small className="muted">{'Research'} {spec.tech === 'renewable_energy' ? 'Renewable Energy' : 'Nuclear Power'}</small>}
            </div>);
        })}
      </div>
      <EnergyWorld s={s} p={p} />
    </>
  );
}
function EnergyWorld({ s, p }: { s: GameState; p: Player }) {
  const all = activeHumans(s);
  return (
    <div className="section">
      <h3><Icon n="globe" size={14} />{'World energy'}</h3>
      <table className="mkt"><thead><tr><th /><th>{'Demand'}</th><th>{'Oil reserve'}</th><th>{'Net oil trade'}</th></tr></thead>
        <tbody>{all.map((x) => { const l = x.energy?.last; return (
          <tr key={x.id} className={x.id === p.id ? 'me' : ''}><td><span className="swatch" style={{ background: x.color }} /> {x.name}</td>
            <td>{l ? l.demand.toFixed(1) : '—'}</td><td>{x.res.oil.toFixed(0)}</td>
            <td className={l && l.bought > l.sold ? 'warnv' : ''}>{l ? (l.sold - l.bought >= 0 ? '+' : '') + (l.sold - l.bought).toFixed(1) : '—'}</td></tr>); })}</tbody></table>
    </div>
  );
}

// ---------- Command tab: crises to answer ----------
export function CrisisCards({ s, p }: { s: GameState; p: Player }) {
  const mine = (s.world?.crises ?? []).filter((c) => c.nations.includes(p.id));
  if (!mine.length) return null;
  return <>{mine.map((c) => {
    const spec = CRISES[c.kind as CrisisKind], chosen = c.choices[p.id];
    const origin = c.origin ? s.players.find((x) => x.id === c.origin)?.name : null;
    return (
      <div key={c.id} className="section crisis">
        <h3>{spec.icon} {spec.name}{origin ? ` · ${origin}` : ''}</h3>
        <span style={{ fontSize: 13 }}>{spec.text}</span>
        {spec.choices.map((ch, k) => (
          <button key={ch.id} className={'choice' + (chosen === ch.id ? ' on' : '')} disabled={!!chosen} data-why={'Already chosen'} onClick={() => act({ t: 'respondCrisis', id: c.id, choice: ch.id })}>
            <b>{ch.name}</b>{k === 0 && !chosen ? <small className="muted"> ({'default'})</small> : null}<small>{ch.text}</small></button>))}
        {!chosen && <small className="muted">{'If you do not answer this turn, the first option applies.'}</small>}
      </div>);
  })}</>;
}
