// The International Court of Justice in the Diplomacy tab: cases brought against you (accept or refuse the
// court, then comply or defy), your own cases, the bench of fifteen judges voting one by one, and new claims.
import { useState } from 'react';
import { TILES } from '../shared/map';
import type { CourtCase, GameState, Player } from '../shared/types';
import { COUNSEL_COST, COURT_KIND, FILING_COST, JUDGES, casesOf, courtClaims, courtOdds, winChance } from '../shared/engine/court';
import { priceOf } from '../shared/engine/helpers';
import { act } from './net';
import { getLang, placeName } from './i18n';
import { Info } from './ui-icons';

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Fifteen judges' seats; on a fresh ruling each vote lights up in turn, then the verdict lands. */
function Bench({ c, ko, fresh }: { c: CourtCase; ko: boolean; fresh: boolean }) {
  const r = c.ruling!;
  const yes = r.votes.filter(Boolean).length;
  const order = r.votes.map((v, i) => ({ v, i })).sort((a, b) => Number(b.v === r.forBy) - Number(a.v === r.forBy) || a.i - b.i);
  return (
    <div className={'bench' + (fresh ? ' fresh' : '')} data-notr="">
      <div className="seats">{order.map(({ v }, k) => (
        <i key={k} className={v ? 'by' : 'vs'} style={{ animationDelay: fresh ? `${k * 110}ms` : '0ms' }} />))}</div>
      <div className="verdict" style={{ animationDelay: fresh ? `${JUDGES * 110 + 200}ms` : '0ms' }}>
        <span className="gavel" aria-hidden>⚖️</span> {r.forBy ? yes : JUDGES - yes}–{r.forBy ? JUDGES - yes : yes}
      </div>
    </div>
  );
}

export function CourtPanel({ s, p }: { s: GameState; p: Player }) {
  const ko = getLang() === 'ko';
  const name = (id: string) => s.players.find((x) => x.id === id)?.name ?? id;
  const place = (t?: number) => (t === undefined ? '' : placeName(TILES[t].name));
  const kind = (k: CourtCase['kind']) => `${COURT_KIND[k].icon} ${ko ? COURT_KIND[k].ko : COURT_KIND[k].name}`;
  const sitting = s.phase.startsWith('econ_') || s.phase.startsWith('mil_');
  const all = casesOf(s);
  const mine = all.filter((c) => c.by === p.id || c.vs === p.id);
  const open = mine.filter((c) => c.status !== 'closed');
  const rulings = all.filter((c) => c.ruling).slice(-3).reverse();
  const claims = courtClaims(s, p.id).map((c) => ({ ...c, w: winChance(courtOdds(s, { merit: c.merit, counsel: {} })) })).sort((a, b) => b.w - a.w).slice(0, 6);
  const [showClaims, setShowClaims] = useState(false);
  const cost = (dev: number) => (dev * priceOf(p)).toFixed(1);
  const title = (c: CourtCase) => <><b>{name(c.by)}</b> v. <b>{name(c.vs)}</b> · {kind(c.kind)}{c.tile !== undefined ? ` · ${place(c.tile)}` : ''}</>;
  return (
    <div className="section court" data-notr="">
      <h3>⚖️ {ko ? '국제사법재판소' : 'International Court of Justice'}</h3>
      <Info text={ko
        ? '분쟁 수역, 무력으로 빼앗긴 영토, 조약 파기 직후의 공격, 적발된 간첩 행위를 제소할 수 있어요. 피고국은 재판 관할권을 받아들이거나 거부할 수 있지만, 거부해도 재판은 열리고 세계의 시선이 나빠져요. 다음 턴 시작에 재판관 15명이 판결해요. 패소국은 2턴 안에 판결을 이행해야 하고, 불복하면 모든 나라와 관계가 나빠져요.'
        : 'Bring disputed waters, land taken by force, an attack right after a renounced treaty, or caught spies before the court. The respondent may accept or refuse the court; if it refuses, the case goes on and the world takes note. Fifteen judges rule at the start of next turn. A losing respondent has two turns to comply; defying the court sours relations with every nation.'} />

      {open.map((c) => {
        const side = c.by === p.id ? 'by' : 'vs';
        const w = winChance(courtOdds(s, c));
        const myW = side === 'by' ? w : 1 - w;
        return (
          <div key={c.id} className={'case ' + c.status + (side === 'vs' ? ' against' : '')}>
            <div className="case-hd">{title(c)}</div>
            {c.status === 'filed' && <>
              <div className="muted small">{ko ? `다음 턴 판결 · 우리 승소 가능성 ${pct(myW)}` : `Ruling next turn · our chance ${pct(myW)}`}
                {c.accepted === false && <> · {ko ? '피고 불출석' : 'respondent absent'}</>}</div>
              <div className="row" style={{ gap: 6 }}>
                {side === 'vs' && c.accepted === undefined && <>
                  <button className="small primary" onClick={() => act({ t: 'answerCase', id: c.id, accept: true })}>{ko ? '관할권 수락' : 'Accept the court'}</button>
                  <button className="small danger" data-tip={ko ? '재판은 그대로 열려요. 모든 나라와 관계가 조금 나빠져요.' : 'The case goes on without you; every nation thinks a little less of you.'}
                    onClick={() => act({ t: 'answerCase', id: c.id, accept: false })}>{ko ? '거부' : 'Refuse'}</button></>}
                {!c.counsel[side] && (side === 'by' || c.accepted !== false) && <button className="small" data-tip={ko ? '판사 한 명 한 명의 판단에 6%p 유리' : 'Each judge 6 points likelier to side with you'}
                  disabled={p.res.dev < COUNSEL_COST.dev * priceOf(p)} data-why={'Not enough development'} onClick={() => act({ t: 'hireCounsel', id: c.id })}>👔 {ko ? '변호인단' : 'Counsel'} {cost(COUNSEL_COST.dev)}</button>}
                {c.counsel[side] && <span className="muted small">👔 {ko ? '변호인단 선임' : 'Counsel hired'}</span>}
              </div>
            </>}
            {c.status === 'pending' && <>
              <Bench c={c} ko={ko} fresh={c.ruling!.turn === s.turn} />
              <div className="small">{ko ? COURT_KIND[c.kind].remedyKo : COURT_KIND[c.kind].remedy} <b>{ko ? `${c.due}턴까지` : `Due turn ${c.due}`}</b></div>
              {side === 'vs' && <div className="row" style={{ gap: 6 }}>
                <button className="small primary" onClick={() => act({ t: 'complyRuling', id: c.id })}>{ko ? '판결 이행' : 'Comply'}</button>
                <button className="small danger" data-tip={ko ? '원고국 관계 −15, 다른 모든 나라 −6, 국내 안정 −4' : 'Applicant −15, every other nation −6, stability −4'}
                  onClick={() => act({ t: 'defyRuling', id: c.id })}>{ko ? '불복' : 'Defy'}</button></div>}
              {side === 'by' && <div className="muted small">{ko ? `${name(c.vs)}의 이행을 기다리는 중` : `Waiting for ${name(c.vs)} to comply`}</div>}
            </>}
          </div>
        );
      })}

      {rulings.filter((c) => c.status === 'closed').map((c) => (
        <div key={c.id} className="case closed">
          <div className="case-hd">{title(c)}</div>
          <Bench c={c} ko={ko} fresh={c.ruling!.turn === s.turn} />
          <div className="muted small">{ko ? `${c.ruling!.turn}턴 판결 · ` : `Ruled turn ${c.ruling!.turn} · `}{name(c.ruling!.forBy ? c.by : c.vs)} {ko ? '승소' : 'won'}
            {c.outcome === 'complied' && <> · {ko ? '이행됨' : 'complied'}</>}{c.outcome === 'defied' && <b className="warnv"> · {ko ? '불복' : 'defied'}</b>}</div>
        </div>))}

      {sitting && (claims.length ? <>
        <button className="small" onClick={() => setShowClaims(!showClaims)}>{showClaims ? '▾' : '▸'} {ko ? `제소할 수 있는 사건 ${claims.length}건` : `${claims.length} cases you could bring`}</button>
        {showClaims && <div className="claims">{claims.map((c, k) => (
          <div key={k} className="claim">
            <div className="case-hd">{kind(c.kind)} · <b>{name(c.vs)}</b>{c.tile !== undefined ? ` · ${place(c.tile)}` : ''}</div>
            <div className="muted small">{ko ? c.facts[1] : c.facts[0]}</div>
            <div className="row" style={{ gap: 6, alignItems: 'center' }}>
              <span className="grow small">{ko ? '승소 가능성' : 'Chance to win'} <b className={c.w >= 0.6 ? 'goodv' : c.w < 0.4 ? 'warnv' : ''}>{pct(c.w)}</b></span>
              <button className="small primary" disabled={p.res.dev < FILING_COST.dev * priceOf(p)} data-why={'Not enough development'} data-tip={ko ? COURT_KIND[c.kind].remedyKo : COURT_KIND[c.kind].remedy}
                onClick={() => act({ t: 'fileCase', kind: c.kind, vs: c.vs, tile: c.tile, evidence: c.evidence })}>⚖️ {ko ? '제소' : 'File'} {cost(FILING_COST.dev)}</button>
            </div>
          </div>))}</div>}
      </> : !open.length && !rulings.length && <div className="muted small">{ko ? '지금은 제소할 사건이 없어요.' : 'No case to bring right now.'}</div>)}
    </div>
  );
}
