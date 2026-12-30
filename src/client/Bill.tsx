/** A resolution of the World Assembly laid out to be read at a glance: what it is about, what it takes to pass (with how far
 *  it has come), and what it does once passed. The same for one on the agenda, one being drafted and one in force. */
import type { ReactNode } from 'react';
import type { GameState, Player, Proposal, ResolutionKind } from '../shared/types';
import { tally } from '../shared/engine/assembly';
import { RESOLUTIONS, votesOf, type Field } from '../shared/engine/worldrules';
import { t as tr } from './i18n';
import { say, type M } from './guide/say';
import { Icon, type IconName } from './ui-icons';
import { BILL as T, EFFECTS, ONCE } from './resolutionText';

export const FIELD_SIGN: Record<Field, IconName> = { culture: 'art', environment: 'leaf', economy: 'chart', health: 'health', military: 'shield' };
export const inkOf = (c: string) => ({ color: `color-mix(in srgb, ${c} 55%, #fff)` });
export const Who = ({ n }: { n?: Pick<Player, 'name' | 'color'> }) => n ? <b className="who" style={inkOf(n.color)}>{n.name}</b> : <>?</>;
/** A sentence with a nation in it, the nation in its own colour. */
export function With({ m, n }: { m: M; n?: Pick<Player, 'name' | 'color'> }) {
  return <>{say(m).split(/\{\w+\}/).map((w, i) => <span key={i}>{i > 0 && <Who n={n} />}{w}</span>)}</>;
}
const num = (x: number) => (Math.round(x * 10) / 10).toString();

export function BillHead({ kind, target, side, children }: { kind: ResolutionKind; target?: Player; side?: ReactNode; children?: ReactNode }) {
  return (
    <div className="billhead" data-notr>
      <i className="nsign" aria-hidden><Icon n={FIELD_SIGN[RESOLUTIONS[kind].field]} size={18} /></i>
      <div className="grow"><b>{tr(RESOLUTIONS[kind].name)}{target && <> · <Who n={target} /></>}</b>{children && <small>{children}</small>}</div>
      {side}
    </div>);
}
/** What it does once passed. `only` keeps some of the lines, when the others are told elsewhere. */
export function BillDoes({ kind, target, only, bare }: { kind: ResolutionKind; target?: Player; only?: number[]; bare?: boolean }) {
  const once = ONCE[kind], n = RESOLUTIONS[kind].turns;
  return (
    <section className="billpart" data-notr>
      {!bare && <h5>{say(T.does)}<small>{once ? say(T[once]) : say(T.turns, { n })}</small></h5>}
      <ul>{EFFECTS[kind].filter((_, i) => !only || only.includes(i)).map(([icon, m], i) => <li key={i}><Icon n={icon} size={14} /><span><With m={m} n={target} /></span></li>)}</ul>
    </section>);
}
/** What it takes to pass; with the votes so far when it is on the agenda. */
export function BillNeeds({ s, kind, m, me }: { s: GameState; kind: ResolutionKind; m?: Proposal; me: Player }) {
  const spec = RESOLUTIONS[kind], big = !!(spec.grand || spec.judged || spec.veto), c = m && tally(s, m), part = big ? 2 / 3 : 0.4;
  const need = c ? Math.ceil(c.total * part * 10 - 1e-6) / 10 : 0;
  const rows: { ok?: boolean; bad?: boolean; text: string; v?: string }[] = [
    { ok: c && c.yes > 0 && c.yes >= need, text: say(spec.judged ? T.shareOthers : T.share, { f: big ? '2/3' : '40%' }), v: c && `${num(c.yes)} / ${num(need)}` },
  ];
  if (!big) rows.push({ ok: c && c.yes > c.no, text: say(T.more), v: c && `${num(c.yes)} : ${num(c.no)}` });
  if (spec.veto) rows.push(c?.vetoedBy.length ? { bad: true, text: say(T.vetoed, { x: c.vetoedBy.map((id) => s.players.find((x) => x.id === id)?.name ?? '?').join(', ') }) } : { ok: c && true, text: say(T.noveto) });
  return (
    <section className="billpart" data-notr>
      <h5>{say(T.needs)}{big && !spec.veto && <small>{say(T.cantveto)}</small>}</h5>
      {c && <div className="votebar" role="img" aria-label={`${say(T.yes)} ${num(c.yes)}, ${say(T.no)} ${num(c.no)}, ${say(T.needMark, { x: num(need) })}`}>
        <i className="y" style={{ width: `${(c.yes / c.total) * 100}%` }} /><i className="n" style={{ width: `${(c.no / c.total) * 100}%` }} /><em style={{ left: `${part * 100}%` }} />
      </div>}
      {c && <div className="votekey"><span className="y">{say(T.yes)} <b>{num(c.yes)}</b></span><span className="n">{say(T.no)} <b>{num(c.no)}</b></span><span>{say(T.hall)} <b>{num(c.total)}</b></span></div>}
      <ul className="needs">{rows.map((r, i) => <li key={i} className={r.bad ? 'bad' : r.ok ? 'ok' : ''}><i aria-hidden>{r.bad ? '✕' : r.ok ? '✓' : ''}</i><span>{r.text}</span>{r.v && <b>{r.v}</b>}</li>)}</ul>
      {spec.judged && m?.target === me.id && <p className="billnote">{say(T.accused)}</p>}
    </section>);
}
/** Who voted how, each nation by name with the weight of its vote. */
export function BillVotes({ s, m }: { s: GameState; m: Proposal }) {
  const all = s.players.filter((x) => x.alive && !x.isIndependent && !(RESOLUTIONS[m.kind].judged && x.id === m.target));
  return (
    <section className="billpart" data-notr>
      <h5>{say(T.votes)}</h5>
      <div className="votes">{all.map((n) => { const v = m.votes[n.id]; return (
        <span key={n.id} className={'vote ' + (v ?? 'none')}><i aria-hidden>{v === 'yes' ? '✓' : v === 'no' ? '✕' : v === 'abstain' ? '–' : '○'}</i><Who n={n} /><small>{votesOf(n)}</small></span>); })}</div>
    </section>);
}
