/** Diplomacy tab: the World Assembly (agenda, votes, speeches, resolutions in force), the state of the world
 *  (pollution, epidemics) and relations with each nation (embassies, aid, denunciations). */
import { Amt } from './Amount';
import { Talks } from './Talks';
import { Stepper } from './Amount';
import { useState } from 'react';
import type { GameState, Player, Proposal, ResolutionKind, Vote } from '../shared/types';
import { accordGain, COUNCIL_FROM, SESSION_EVERY, councilOf, embassyCost, nextSession, sessionOpen, strikesOf, tally } from '../shared/engine/assembly';
import {
  ACCORD_SHARES, FIELD_NAME, RESOLUTIONS, RESOLUTION_ORDER, hasEmbassy, inForce, influenceOf, relationLabel, relationOf, sanctioned, votesOf, type Field,
} from '../shared/engine/worldrules';
import { reserveAt } from '../shared/engine/reserve';
import { nominalGdp } from '../shared/engine/finance';
import { Glide } from './motion';
import { bare, say, type M } from './guide/say';
import { act } from './net';
import { Drop, useLow } from './low';
import { Cost, canAfford, why } from './help';
import { Icon } from './ui-icons';
import { CourtPanel } from './CourtPanel';
import { Info } from './ui-icons';
import { RelationsWeb, TreatiesSection } from './TreatyPanel';

const nameOf = (s: GameState, id?: string) => s.players.find((x) => x.id === id)?.name ?? '?';
const nations = (s: GameState) => s.players.filter((x) => x.alive && !x.isIndependent);
const FIELD_ICON: Record<Field, string> = { culture: '🎭', environment: '🌳', economy: '💹', health: '🩺', military: '🛡' };
const relColor = (r: number) => (r >= 20 ? 'var(--ok, #4ade80)' : r <= -20 ? '#f87171' : 'inherit');

export function AssemblyPanel({ s, p }: { s: GameState; p: Player }) {
  return (
    <>
      <RelationsWeb s={s} p={p} />
      <Talks s={s} p={p} />
      <Relations s={s} p={p} />
      <TreatiesSection s={s} p={p} />
      <Session s={s} p={p} />
      <CourtPanel s={s} p={p} />
      <World s={s} />
    </>
  );
}

function Session({ s, p }: { s: GameState; p: Player }) {
  const open = sessionOpen(s), low = useLow();
  const a = s.assembly;
  const agenda = a?.proposals ?? [];
  const mine = agenda.some((x) => x.by === p.id);
  const active = (a?.active ?? []).filter((r) => r.until >= s.turn);
  return (
    <div className="section">
      <h3><Icon n="globe" size={14} />World Assembly</h3>
      {low && open ? <Info text="In session: table a resolution, vote and speak. Votes are counted when the purchasing step ends." /> : <div className="muted" style={{ fontSize: 12.5 }}>
        {open ? 'In session: table a resolution, vote and speak. Votes are counted when the purchasing step ends.'
          : `Next session: turn ${nextSession(s)}. The Assembly meets every ${SESSION_EVERY} turns (twice a year).`}
      </div>}
      <div className="kv" style={{ fontSize: 12.5, marginTop: 4 }}>
        <span data-tip="Your weight in every vote: 1, plus up to 2 more from influence (culture, great works, embassies, aid), plus 0.5 with a Diplomatic Corps.">Your votes</span>
        <b>{votesOf(p)}</b>
        <span data-tip="Soft power: culture, great works of art, embassies and aid given.">Influence</span>
        <b>{influenceOf(p)}</b>
      </div>
      <div className="council" data-tip="Permanent members of the Security Council can veto a new seat. The first members are the nations with the most votes at the first session from turn 10; more join by a two-thirds vote. A seat is lost under sanctions, or by a two-thirds vote after using a nuclear weapon. Diplomatic victory needs one.">
        <span>🛡 {'Security Council'}</span>
        {councilOf(s).length ? councilOf(s).map((id) => { const n = s.players.find((x) => x.id === id); return n ? <span key={id} className="chip"><span className="swatch" style={{ background: n.color }} />{n.name}</span> : null; })
          : <span className="muted">{`Founded on turn ${Math.max(COUNCIL_FROM, nextSession(s))}`}</span>}
      </div>
      {agenda.map((x) => <Motion key={x.id} s={s} p={p} m={x} open={open} />)}
      {open && !mine && <Drop id="table" className="boxed" head={<b className="grow">{'Table a resolution'}</b>}><Table s={s} p={p} /></Drop>}
      {active.length > 0 && <Drop id="force" className="boxed" head={<><b className="grow">{'In force'}</b><span data-notr>{active.length}</span></>} wide={<div className="subhead">In force</div>}>
        {active.map((r) => (
          <div key={r.id} className="res-row" data-tip={RESOLUTIONS[r.kind].text}>
            <span>{FIELD_ICON[RESOLUTIONS[r.kind].field]}</span>
            <span className="grow"><span>{RESOLUTIONS[r.kind].name}</span>{r.target ? ` · ${nameOf(s, r.target)}` : ''}</span>
            <span className="muted">{`until turn ${r.until}`}</span>
            {r.members && <small className="accord-in" data-notr>{r.members.length ? say(A.members, { x: r.members.map((id) => bare(nameOf(s, id))).join(', ') }) : say(A.alone)}{r.share ? ` · ${r.share * 100}%` : ''}</small>}
          </div>))}
      </Drop>}
      <History s={s} />
    </div>
  );
}

function Motion({ s, p, m, open }: { s: GameState; p: Player; m: Proposal; open: boolean }) {
  const spec = RESOLUTIONS[m.kind];
  const [speech, setSpeech] = useState('');
  const t = tally(s, m), low = useLow();
  const mine = m.votes[p.id], accused = !!spec.judged && m.target === p.id;
  const send = (v: Vote) => { act({ t: 'vote', proposalId: m.id, vote: v, speech: speech.trim() || undefined }); setSpeech(''); };
  return (
    <div className="motion">
      <div className="row" style={{ gap: 6 }}>
        <span>{FIELD_ICON[spec.field]}</span>
        <b className="grow"><span>{spec.name}</span>{m.target ? ` · ${nameOf(s, m.target)}` : ''}</b>
        <span className={t.passes ? 'landok' : 'landbad'} style={{ fontSize: 11.5 }}>{`${t.yes} for · ${t.no} against`}</span>
      </div>
      {spec.grand && <div className="muted" style={{ fontSize: 11.5 }}>{'Needs two thirds of the votes; nobody can veto it.'}</div>}
      {spec.veto && (!low || !!t.vetoedBy?.length) && <div className="muted" style={{ fontSize: 11.5 }}>{'Needs two thirds of the votes; a permanent member can veto it.'}{t.vetoedBy?.length ? <b className="bad"> ⛔ {'Veto'}: {t.vetoedBy.map((id) => nameOf(s, id)).join(', ')}</b> : null}</div>}
      {spec.judged && <div className="muted" style={{ fontSize: 11.5 }}>{accused ? 'You stand accused: you may speak, but you have no vote.' : 'Needs two thirds of the votes of the other nations; nobody can veto it.'}</div>}
      <div className="muted" style={{ fontSize: 12 }}><span>{m.by === 'assembly' ? 'Tabled by the Assembly itself.' : `Tabled by ${nameOf(s, m.by)}.`}</span>{m.kind !== 'reserve_currency' && <> <span>{spec.text}</span></>}</div>
      {m.kind === 'reserve_currency' && <Accord s={s} p={p} m={m} />}
      <div className="votes">
        {nations(s).map((n) => {
          const v = m.votes[n.id];
          return <span key={n.id} className={'vote ' + (v ?? 'none')} data-tip={`${n.name}: ${v ?? 'not voted yet'} (${votesOf(n)} votes)`}><span className="swatch" style={{ background: n.color }} />{v === 'yes' ? '✓' : v === 'no' ? '✗' : v === 'abstain' ? '–' : '…'}</span>;
        })}
      </div>
      {m.speeches.map((sp, i) => (
        <div key={i} className="speech"><b>{nameOf(s, sp.by)}</b>: “<span>{sp.text}</span>”</div>
      ))}
      {open && m.by !== p.id && (
        <div className="ballot">
          <input placeholder="Speech (optional)" maxLength={240} value={speech} onChange={(e) => setSpeech(e.target.value)} />
          {((accused ? ['abstain'] : ['yes', 'no', 'abstain']) as Vote[]).map((v) => (
            <button key={v} className={'small' + (mine === v ? ' on' : '')} aria-pressed={mine === v} onClick={() => send(v)}>{v === 'yes' ? 'For' : v === 'no' ? 'Against' : accused ? 'Speak' : 'Abstain'}</button>
          ))}
        </div>
      )}
    </div>
  );
}

const num = (x: number) => (Math.round(x * 10) / 10).toString();
const A: Record<string, M> = {
  offer: ['What you promise those who vote for it, each turn', '찬성한 나라에 매 턴 나눠 줄 몫', 'Что вы обещаете проголосовавшим «за» каждый ход', '每回合分给赞成国的份额'], none: ['Nothing', '없음', 'Ничего', '无'],
  cost: ['About {x} money a turn, shared among them for 12 turns.', '12턴 동안 매 턴 약 {x}을 찬성한 나라들이 나눠 받아요.', 'Около {x} ден. ед. за ход на всех, 12 ходов.', '12 回合内每回合约 {x} 资金，由赞成国平分。'],
  free: ['They only borrow cheaper. Rivals will want more than that.', '국채 금리만 낮아져요. 경쟁국은 더 바랄 거예요.', 'Им лишь дешевле занимать. Соперники захотят большего.', '他们只能更便宜地借款。竞争对手会要求更多。'],
  yes: ['If you vote for it', '찬성하면', 'Если вы «за»', '若赞成'], no: ['If you do not', '찬성하지 않으면', 'Если нет', '若不赞成'],
  gain: ['About +{x} money a turn for 12 turns', '12턴 동안 매 턴 돈 약 +{x}', 'Около +{x} ден. ед. за ход, 12 ходов', '12 回合内每回合约 +{x} 资金'],
  rate: ['Your bonds pay 0.5 points less', '우리 국채 금리 0.5%p 낮아짐', 'Ваши облигации платят на 0,5 пункта меньше', '我国国债利率降低 0.5 个百分点'],
  safe: ['If {a} attacks you, the accord ends and its money loses trust', '{a}이(가) 우리를 공격하면 협정이 깨지고 그 돈의 신뢰도 떨어짐', 'Если {a} нападёт на вас, соглашению конец, а её деньгам — меньше веры', '{a} 若攻击我国，协定终止，其货币信誉受损'],
  out: ['None of this, even if it passes', '통과돼도 혜택 없음', 'Ничего из этого, даже если примут', '即使通过也没有这些好处'],
  mark: ['The money of {a} is {x}% of the world\'s now. The accord makes it grow faster; at {n}% it becomes the reserve currency.', '지금 {a}의 돈은 세계의 {x}%예요. 협정이 통과되면 더 빨리 커지고, {n}%가 되면 기축통화가 돼요.', 'Сейчас деньги страны {a} — {x}% мировых. С соглашением доля растёт быстрее; при {n}% они станут резервной валютой.', '{a} 的货币目前占世界的 {x}%。协定会加快其增长，达到 {n}% 即成为储备货币。'],
  yours: ['You promised {x} money a turn to those who vote for it.', '찬성한 나라들에 매 턴 {x}을 나눠 주기로 했어요.', 'Вы обещали проголосовавшим «за» {x} ден. ед. за ход.', '你承诺每回合向赞成国分发 {x} 资金。'],
  bare: ['You promised no money: the others gain only cheaper loans.', '돈은 약속하지 않았어요. 다른 나라들은 금리 혜택만 받아요.', 'Денег вы не обещали: остальным достанутся лишь дешёвые займы.', '你没有承诺资金：他国只享受低息借款。'],
  members: ['Members: {x}', '회원: {x}', 'Участники: {x}', '成员：{x}'], alone: ['No members', '회원 없음', 'Участников нет', '无成员'],
};
/** Why vote for a rival's money: what a yes brings this nation, and what it gives away. */
function Accord({ s, p, m }: { s: GameState; p: Player; m: Proposal }) {
  const host = s.players.find((x) => x.id === m.target);
  if (!host) return null;
  if (host.id === p.id) return <div className="accord" data-notr><small>{m.share ? say(A.yours, { x: num(nominalGdp(p) * m.share) }) : say(A.bare)}</small></div>;
  const a = bare(host.name), x = Math.round(s.reserve?.share[host.id] ?? 0), n = reserveAt(nations(s).length);
  const sharers = nations(s).filter((x) => x.id !== host.id && x.id !== p.id && m.votes[x.id] === 'yes').length + 1;
  return (
    <div className="accord ballotwhy" data-notr>
      <div><b className="good">{say(A.yes)}</b><ul>{!!m.share && <li>{say(A.gain, { x: num(accordGain(host, p, m.share, sharers)) })}</li>}<li>{say(A.rate)}</li><li>{say(A.safe, { a })}</li></ul></div>
      <div><b>{say(A.no)}</b><ul><li>{say(A.out)}</li></ul></div>
      <small>⚖ {say(A.mark, { a, x, n })}</small>
    </div>
  );
}

function Table({ s, p }: { s: GameState; p: Player }) {
  const [kind, setKind] = useState<ResolutionKind>('free_trade');
  const spec = RESOLUTIONS[kind];
  const others = nations(s).filter((x) => x.id !== p.id);
  const guilty = others.filter((x) => strikesOf(s, x.id).length > 0);
  const choices = kind === 'nuclear_censure' ? guilty : spec.target === 'host' ? nations(s) : others;
  const [target, setTarget] = useState<string>(''), [share, setShare] = useState(ACCORD_SHARES[1]);
  const tgt = spec.target ? (choices.some((x) => x.id === target) ? target : choices[0]?.id) : undefined;
  const fields = Object.keys(FIELD_NAME) as Field[], offer = kind === 'reserve_currency' && tgt === p.id;
  return (
    <div className="motion table">
      <div className="subhead">Table a resolution</div>
      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
        <select value={kind} onChange={(e) => setKind(e.target.value as ResolutionKind)}>
          {fields.map((f) => (
            <optgroup key={f} label={FIELD_NAME[f]}>
              {RESOLUTION_ORDER.filter((k) => RESOLUTIONS[k].field === f && (k !== 'nuclear_censure' || guilty.length > 0)).map((k) => <option key={k} value={k}>{RESOLUTIONS[k].name}</option>)}
            </optgroup>))}
        </select>
        {spec.target && <select value={tgt} onChange={(e) => setTarget(e.target.value)}>
          {choices.map((x) => <option key={x.id} value={x.id}>{x.id === p.id ? `${x.name} (yours)` : x.name}</option>)}
        </select>}
        <button className="small primary" disabled={inForce(s, kind, tgt)} data-why={'Already in force'} onClick={() => act({ t: 'propose', kind, target: tgt, ...(offer ? { share } : {}) })}>Table</button>
      </div>
      {offer && <div className="accord" data-notr>
        <b>{say(A.offer)}</b>
        <Glide className="seg">{ACCORD_SHARES.map((x) => <button key={x} className={share === x ? 'on' : ''} onClick={() => setShare(x)}>{x ? `${x * 100}%` : say(A.none)}</button>)}</Glide>
        <small>{share ? say(A.cost, { x: num(nominalGdp(p) * share) }) : say(A.free)}</small>
      </div>}
      <div className="muted" style={{ fontSize: 12 }}><span>{spec.text}</span> <span>{`Lasts ${spec.turns} turn${spec.turns > 1 ? 's' : ''}.`}</span></div>
    </div>
  );
}

function World({ s }: { s: GameState }) {
  const w = s.world ?? { pollution: 10 };
  const sick = Object.keys(w.epidemic?.cases ?? {});
  const level = w.pollution > 60 ? '#f87171' : w.pollution > 30 ? '#facc15' : 'var(--ok, #4ade80)';
  return (
    <div className="section">
      <h3><Icon n="eye" size={14} />Environment and epidemics</h3>
      <div className="kv" style={{ fontSize: 12.5 }}>
        <span data-tip="Builds up from oil and industry; renewables and the Climate Accord slow it, reforestation lowers it. Above 30 it spoils harvests; above 50 it brings climate disasters; above 60 it unsettles every nation.">Pollution</span>
        <b style={{ color: level }}>{`${w.pollution} / 100`}</b>
        <span data-tip="Epidemics cut income and stability where they strike, and spread between nations. Public Health and Vaccines help; the Assembly can prepare or vaccinate the world.">Epidemic</span>
        <b>{sick.length ? sick.map((id) => nameOf(s, id)).join(', ') : 'None'}</b>
      </div>
      {(w.events ?? []).slice(-4).reverse().map((e, i) => <div key={i} className="muted" style={{ fontSize: 12 }}><span>{`Turn ${e.turn}`}</span>: <span>{e.text}</span></div>)}
    </div>
  );
}

function Relations({ s, p }: { s: GameState; p: Player }) {
  const buying = s.phase === 'econ_purchase';
  const [aid, setAid] = useState(5), low = useLow();
  const others = nations(s).filter((x) => x.id !== p.id);
  const cost = embassyCost(p);
  return (
    <div className="section relations">
      <h3><Icon n="people" size={14} />Relations by nation</h3>
      <Info text="Trade, aid, embassies and voting together warm relations; attacks and denunciations sour them. AI nations trade more generously with friends and are slower to attack them." />
      <table className="mkt rel">
        <thead><tr><th /><th>Relation</th><th>Votes</th><th /></tr></thead>
        <tbody>
          {others.map((o) => {
            const r = relationOf(s, p.id, o.id);
            return (
              <tr key={o.id}>
                <td><span className="swatch" style={{ background: o.color }} /> {low ? bare(o.name) : o.name}{sanctioned(s, o.id) ? ' 🚫' : ''}</td>
                <td style={{ color: relColor(r) }} data-tip={relationLabel(r)}>{`${r > 0 ? '+' : ''}${r}`}</td>
                <td>{votesOf(o)}</td>
                <td className="row" style={{ gap: 4 }}>
                  {hasEmbassy(p, o.id) ? <span className="muted" data-tip="You have an embassy here: relations settle warmer.">🏛✓</span>
                    : <button className="small" disabled={!buying || !canAfford(cost, p.res)} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [!canAfford(cost, p.res), 'Not enough resources'])} data-tip="Open an embassy: relations +10 and settle warmer; adds influence." onClick={() => act({ t: 'openEmbassy', nation: o.id })}>Embassy <Cost c={cost} /></button>}
                  <button className="small" disabled={!buying || p.res.dev < aid || sanctioned(s, o.id)} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [p.res.dev < aid, 'Not enough money'], [sanctioned(s, o.id), 'You are under their sanctions'])} data-tip="Send money as aid: relations and influence rise." onClick={() => act({ t: 'sendAid', nation: o.id, dev: aid })}>{'Aid'} <Amt of="dev" n={aid} /></button>
                  <button className="small" disabled={!buying} data-why={'Only in the purchasing step of the economy phase'} data-tip="Denounce publicly: relations -20, their stability -2." onClick={() => act({ t: 'denounce', nation: o.id })}>Denounce</button>
                </td>
              </tr>);
          })}
        </tbody>
      </table>
      <div className="fin-row"><span>Aid per click</span><Stepper label="Aid per click" min={0.5} max={1000} decimals={1} value={aid} onChange={setAid} /></div>
      {!buying && <div className="muted" style={{ fontSize: 12 }}>Embassies, aid and denunciations happen in the purchasing step.</div>}
    </div>
  );
}

function History({ s }: { s: GameState }) {
  const h = (s.assembly?.history ?? []).slice(-8).reverse();
  if (!h.length) return null;
  return (
    <details className="more">
      <summary>Past votes</summary>
      {h.map((r, i) => (
        <div key={i} className="res-row" style={{ fontSize: 12 }}>
          <span>{r.passed ? '✅' : '❌'}</span>
          <span className="grow"><span>{RESOLUTIONS[r.kind].name}</span>{r.target ? ` · ${nameOf(s, r.target)}` : ''}</span>
          <span className="muted">{`T${r.turn} · ${r.yes}:${r.no}`}</span>
        </div>))}
    </details>
  );
}
