/** Diplomacy tab: the World Assembly (agenda, votes, speeches, resolutions in force), the state of the world
 *  (pollution, epidemics) and relations with each nation (embassies, aid, denunciations). */
import { Talks } from './Talks';
import { NumInput } from './NumInput';
import { useState } from 'react';
import type { GameState, Player, Proposal, ResolutionKind, Vote } from '../shared/types';
import { COUNCIL_FROM, SESSION_EVERY, councilOf, embassyCost, nextSession, sessionOpen, strikesOf, tally } from '../shared/engine/assembly';
import {
  FIELD_NAME, RESOLUTIONS, RESOLUTION_ORDER, hasEmbassy, inForce, influenceOf, relationLabel, relationOf, sanctioned, votesOf, type Field,
} from '../shared/engine/worldrules';
import { act } from './net';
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
      <History s={s} />
    </>
  );
}

function Session({ s, p }: { s: GameState; p: Player }) {
  const open = sessionOpen(s);
  const a = s.assembly;
  const agenda = a?.proposals ?? [];
  const mine = agenda.some((x) => x.by === p.id);
  const active = (a?.active ?? []).filter((r) => r.until >= s.turn);
  return (
    <div className="section">
      <h3><Icon n="globe" size={14} />World Assembly</h3>
      <div className="muted" style={{ fontSize: 12.5 }}>
        {open ? 'In session: table a resolution, vote and speak. Votes are counted when the purchasing step ends.'
          : `Next session: turn ${nextSession(s)}. The Assembly meets every ${SESSION_EVERY} turns (twice a year).`}
      </div>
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
      {open && !mine && <Table s={s} p={p} />}
      {active.length > 0 && <>
        <div className="subhead">In force</div>
        {active.map((r) => (
          <div key={r.id} className="res-row" data-tip={RESOLUTIONS[r.kind].text}>
            <span>{FIELD_ICON[RESOLUTIONS[r.kind].field]}</span>
            <span className="grow"><span>{RESOLUTIONS[r.kind].name}</span>{r.target ? ` · ${nameOf(s, r.target)}` : ''}</span>
            <span className="muted">{`until turn ${r.until}`}</span>
          </div>))}
      </>}
    </div>
  );
}

function Motion({ s, p, m, open }: { s: GameState; p: Player; m: Proposal; open: boolean }) {
  const spec = RESOLUTIONS[m.kind];
  const [speech, setSpeech] = useState('');
  const t = tally(s, m);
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
      {spec.veto && <div className="muted" style={{ fontSize: 11.5 }}>{'Needs two thirds of the votes; a permanent member can veto it.'}{t.vetoedBy?.length ? <b className="bad"> ⛔ {'Veto'}: {t.vetoedBy.map((id) => nameOf(s, id)).join(', ')}</b> : null}</div>}
      {spec.judged && <div className="muted" style={{ fontSize: 11.5 }}>{accused ? 'You stand accused: you may speak, but you have no vote.' : 'Needs two thirds of the votes of the other nations; nobody can veto it.'}</div>}
      <div className="muted" style={{ fontSize: 12 }}><span>{m.by === 'assembly' ? 'Tabled by the Assembly itself.' : `Tabled by ${nameOf(s, m.by)}.`}</span> <span>{spec.text}</span></div>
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
            <button key={v} className={'small' + (mine === v ? ' primary' : '')} aria-pressed={mine === v} onClick={() => send(v)}>{v === 'yes' ? 'For' : v === 'no' ? 'Against' : accused ? 'Speak' : 'Abstain'}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function Table({ s, p }: { s: GameState; p: Player }) {
  const [kind, setKind] = useState<ResolutionKind>('free_trade');
  const spec = RESOLUTIONS[kind];
  const others = nations(s).filter((x) => x.id !== p.id);
  const guilty = others.filter((x) => strikesOf(s, x.id).length > 0);
  const choices = kind === 'nuclear_censure' ? guilty : spec.target === 'host' ? nations(s) : others;
  const [target, setTarget] = useState<string>('');
  const tgt = spec.target ? (choices.some((x) => x.id === target) ? target : choices[0]?.id) : undefined;
  const fields = Object.keys(FIELD_NAME) as Field[];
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
        <button className="small primary" disabled={inForce(s, kind, tgt)} data-why={'Already in force'} onClick={() => act({ t: 'propose', kind, target: tgt })}>Table</button>
      </div>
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
      <h3><Icon n="eye" size={14} />The world</h3>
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
  const [aid, setAid] = useState(5);
  const others = nations(s).filter((x) => x.id !== p.id);
  const cost = embassyCost(p);
  return (
    <div className="section">
      <h3><Icon n="people" size={14} />Relations</h3>
      <Info text="Trade, aid, embassies and voting together warm relations; attacks and denunciations sour them. AI nations trade more generously with friends and are slower to attack them." />
      <table className="mkt rel">
        <thead><tr><th /><th>Relation</th><th>Votes</th><th /></tr></thead>
        <tbody>
          {others.map((o) => {
            const r = relationOf(s, p.id, o.id);
            return (
              <tr key={o.id}>
                <td><span className="swatch" style={{ background: o.color }} /> {o.name}{sanctioned(s, o.id) ? ' 🚫' : ''}</td>
                <td style={{ color: relColor(r) }} data-tip={relationLabel(r)}>{`${r > 0 ? '+' : ''}${r}`}</td>
                <td>{votesOf(o)}</td>
                <td className="row" style={{ gap: 4 }}>
                  {hasEmbassy(p, o.id) ? <span className="muted" data-tip="You have an embassy here: relations settle warmer.">🏛✓</span>
                    : <button className="small" disabled={!buying || !canAfford(cost, p.res)} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [!canAfford(cost, p.res), 'Not enough resources'])} data-tip="Open an embassy: relations +10 and settle warmer; adds influence." onClick={() => act({ t: 'openEmbassy', nation: o.id })}>Embassy <Cost c={cost} /></button>}
                  <button className="small" disabled={!buying || p.res.dev < aid || sanctioned(s, o.id)} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [p.res.dev < aid, 'Not enough money'], [sanctioned(s, o.id), 'You are under their sanctions'])} data-tip="Send money as aid: relations and influence rise." onClick={() => act({ t: 'sendAid', nation: o.id, dev: aid })}>{`Aid ${aid}`}</button>
                  <button className="small" disabled={!buying} data-why={'Only in the purchasing step of the economy phase'} data-tip="Denounce publicly: relations -20, their stability -2." onClick={() => act({ t: 'denounce', nation: o.id })}>Denounce</button>
                </td>
              </tr>);
          })}
        </tbody>
      </table>
      <div className="fin-row"><span>Aid per click</span><NumInput min={0.5} max={1000} step={0.5} value={aid} onChange={setAid} /></div>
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
