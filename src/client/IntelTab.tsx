// The intelligence tab: everything we have learnt about the others in one place, whoever brought it home: agents,
// hackers, satellites or our own troops. One file per nation, then the operations that can be ordered, then the log.
import { UnitIcon } from './icons';
import { useEffect, useState } from 'react';
import { TILES } from '../shared/map';
import { UNITS, UNIT_ORDER } from '../shared/data';
import { TECH } from '../shared/tech';
import type { GameState, Player, SpyFinding, SpyOp, UnitType } from '../shared/types';
import { activeHumans } from '../shared/engine/helpers';
import { OPS } from '../shared/engine/intel';
import { satCoverage } from '../shared/engine/space';
import { relationOf } from '../shared/engine/worldrules';
import { L, getLang, placeName, t as tr } from './i18n';
import { Check, Glide } from './motion';
import { Dossier } from './SocietyPanels';
import { Counter, Ideas, OpsPanel, Plans, type Picked } from './SpyDesk';

const fly = (t: number) => window.dispatchEvent(new CustomEvent('annex:flyto', { detail: t }));
/** Sent here to order an operation (Roads to victory): the operations open, against that nation. */
let sent: { nation?: string } | null = null;
if (typeof window !== 'undefined') window.addEventListener('annex:gofor', (e) => { const d = (e as CustomEvent<{ el?: string; nation?: string }>).detail; sent = ['.section.intel', '.section.guard', '.section.plans'].includes(d?.el ?? '') ? { nation: d.nation } : null; });
type Op = NonNullable<NonNullable<Player['intel']>['ops']>[number];

export function IntelTab({ s, p }: { s: GameState; p: Player }) {
  const lang = getLang();
  const others = activeHumans(s).filter((x) => x.id !== p.id);
  const i = p.intel, ops = i?.ops ?? [];
  const [pick, setPick] = useState<string>(sent?.nation ?? '');
  const newest = [...ops].reverse().find((o) => !o.by)?.target;
  const t = others.find((x) => x.id === pick) ?? others.find((x) => x.id === newest) ?? others[0];
  const [all, setAll] = useState(false);
  const [view, setView] = useState<'file' | 'ops' | 'log'>(sent ? 'ops' : 'file');
  useEffect(() => { const open = () => { if (sent) { setView('ops'); if (sent.nation) setPick(sent.nation); } sent = null; }; open(); window.addEventListener('annex:gofor', open); return () => window.removeEventListener('annex:gofor', open); }, []);
  const [openOp, setOpenOp] = useState<SpyOp | null>(null);
  const pickIdea = (x: Picked) => {
    setPick(x.nation); setView('ops'); setOpenOp(x.op);
    setTimeout(() => document.querySelector(`.oprow[data-op=${x.op}]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
  };
  if (!t) return <div className="muted">{L('There is nobody left to spy on.', '첩보 대상이 남아 있지 않아요.')}</div>;

  const place = (k: number) => placeName(TILES[k].name, lang);
  const nm = (id?: string) => s.players.find((x) => x.id === id)?.name ?? '?';
  const unit = (u: UnitType) => tr(UNITS[u].name);
  const net = (id: string) => i?.nets[id] ?? 0;
  const watchUntil = i?.watch?.[t.id] ?? -1, watching = watchUntil >= s.turn;
  const sats = (s.satellites ?? []).filter((x) => x.owner === p.id);
  const satTiles = new Set(sats.flatMap((x) => satCoverage(s, x)));
  const land = s.tiles.map((ts, k) => ((ts.cities[t.id] ?? 0) > 0 ? k : -1)).filter((k) => k >= 0);

  // forces we can see right now, by territory, and who sees them
  const units = Object.values(s.units).filter((u) => u.owner === t.id);
  const count = (list: { type: UnitType }[]) => UNIT_ORDER.map((u) => [u, list.filter((x) => x.type === u).length] as const).filter(([, n]) => n > 0);
  const byTile = new Map<number, typeof units>();
  for (const u of units) byTile.set(u.tile, [...(byTile.get(u.tile) ?? []), u]);
  const spots = [...byTile].sort((a, b) => b[1].length - a[1].length);
  const source = (k: number) => (watching ? 'spy' : satTiles.has(k) ? 'sat' : 'eye');
  const SRC = { spy: L('Agents', '요원'), sat: L('Satellite', '위성'), eye: L('Own sight', '아군 시야') };

  /** What an operation brought in or did, in a few words. */
  const result = (o: Op): string => {
    if (o.foiled) return L('Uncovered while it was being prepared', '준비 중에 발각됨');
    if (!o.ok) return o.caught ? L('Failed, and we were caught', '실패, 발각됨') : L('Failed', '실패');
    const g: SpyFinding = o.got ?? {};
    switch (o.op) {
      case 'network': return L('Agents in place', '요원 침투 성공');
      case 'watch': return g.units ? L(`${sum(g)} units found`, `병력 ${sum(g)}기 확인`) : L('Forces mapped', '병력 위치 확보');
      case 'steal_tech': { const x = TECH.find((k) => k.id === g.tech); return x ? L(`Stole ${x.name}`, `${tr(x.name)} 기술 확보`) : L('Technology stolen', '기술 확보'); }
      case 'sabotage': return g.tile !== undefined ? L(`${g.src === 'oil' ? 'Oil well' : 'Mine'} wrecked in ${place(g.tile)}`, `${place(g.tile)} ${g.src === 'oil' ? '유정' : '광산'} 파괴`) : L('They lose 2 money', '상대 자금 2 손실');
      case 'hinder': return L(`${g.n ?? 0} projects set back, launches −${Math.round((g.k ?? 1) * 20 + 5)}%`, `연구 ${g.n ?? 0}건 지연, 발사 성공률 −${Math.round((g.k ?? 1) * 20 + 5)}%p`);
      case 'meddle': return L(`Government approval −${g.n ?? 10}`, `정부 지지율 −${g.n ?? 10}`);
      case 'cyber_bank': return L(`Shares −${8 * (g.k ?? 1)}%, currency −${3 * (g.k ?? 1)}%`, `주가 −${8 * (g.k ?? 1)}%, 통화 가치 −${3 * (g.k ?? 1)}%`);
      case 'cyber_grid': return L(`Next income −${15 * (g.k ?? 1)}%`, `다음 수입 −${15 * (g.k ?? 1)}%`);
      case 'cyber_air': return L('Radars blinded for the turn', '이번 턴 레이더 무력화');
    }
  };
  const sum = (g: SpyFinding) => Object.values(g.units ?? {}).reduce((a, b) => a + (b ?? 0), 0);
  const cyber = (op: SpyOp) => !!OPS[op].cyber;
  const Line = ({ o, who }: { o: Op; who?: boolean }) => (
    <li className={o.by ? 'against' : o.ok ? 'good' : 'bad'}>
      <span className="it-t">{L(`T${o.turn}`, `${o.turn}턴`)}</span>
      <span className="it-k">{o.by ? L('Against us', '피습') : cyber(o.op) ? L('Cyber', '사이버') : L('Agents', '요원')}</span>
      <span className="grow">{who && <b>{o.by ? nm(o.by) : nm(o.target)} </b>}{tr(OPS[o.op].name)}
        <small>{o.by ? o.foiled ? L('Uncovered before it began', '시작 전에 적발') : L('We caught them', '우리가 적발') : result(o)}{!o.by && o.ok && o.caught ? L(' · exposed', ' · 발각됨') : ''}</small></span>
      {!o.by && <Check ok={o.ok} />}
    </li>);

  const report = [...ops].reverse().find((o) => !o.by && o.ok && o.op === 'watch' && o.target === t.id && o.got?.units);
  const found = ops.filter((o) => !o.by && o.target === t.id).slice().reverse(), hits = ops.filter((o) => o.by === t.id).slice().reverse();
  const log = ops.slice().reverse(), rel = Math.round(relationOf(s, p.id, t.id));
  const nets = others.reduce((a, x) => a + net(x.id), 0);

  return (
    <div className="inteltab">
      <div className="it-sum" data-notr>
        <div><b>{nets}</b><span>{L('Agent networks', '요원망')}</span></div>
        <div><b>{others.filter((x) => (i?.watch?.[x.id] ?? -1) >= s.turn).length}</b><span>{L('Nations watched', '감시 중인 나라')}</span></div>
        <div><b>{sats.length}</b><span>{L('Satellites', '위성')}</span></div>
        <div><b>{i?.cyber ?? 0}/3</b><span>{L('Cyber defence', '사이버 방어')}</span></div>
      </div>
      <div className="it-pick" data-notr>{others.map((x) => (
        <button key={x.id} className={'small' + (x.id === t.id ? ' on' : '')} onClick={() => { setPick(x.id); setAll(false); }}>
          <span className="swatch" style={{ background: x.color }} />{x.name}<span className="dots" aria-label={L(`Agent network ${net(x.id)} of 3`, `요원망 3 중 ${net(x.id)}`)}>{'●'.repeat(net(x.id))}{'○'.repeat(3 - net(x.id))}</span></button>))}</div>

      <Glide className="subtabs">{([['file', L('What we know', '파악한 정보')], ['ops', L('Operations', '작전')], ['log', L('History', '기록')]] as const).map(([k, label]) => (
        <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)} data-notr>{label}</button>))}</Glide>

      {view === 'file' && <Dossier s={s} p={p} nation={t.id} />}
      {view === 'file' && <div className="section it-file" data-notr>
        <h3><span className="swatch" style={{ background: t.color }} />{L(`File: ${t.name}`, `${t.name} 파일`)}</h3>
        <div className="it-src">
          <span className={net(t.id) ? 'on' : ''}>{L('Agents', '요원')} {net(t.id)}/3{watching ? L(`, watching until T${watchUntil}`, `, ${watchUntil}턴까지 감시`) : ''}</span>
          <span className={land.some((k) => satTiles.has(k)) ? 'on' : ''}>{L('Satellite', '위성')} {land.filter((k) => satTiles.has(k)).length}/{land.length}{L(' territories', '곳')}</span>
          <span>{L('Relations', '관계')} {rel > 0 ? '+' : ''}{rel}</span>
        </div>

        <h4>{L('Forces in view now', '지금 보이는 병력')} <b>{units.length}</b></h4>
        {units.length ? <>
          <div className="it-units">{count(units).map(([u, n]) => <span key={u}><UnitIcon type={u} size={18} color={t.color} />{unit(u)} <b>{n}</b></span>)}</div>
          <ul className="it-spots">{(all ? spots : spots.slice(0, 5)).map(([k, list]) => (
            <li key={k}><button onClick={() => fly(k)}><span className="grow"><b>{place(k)}</b><small>{count(list).map(([u, n]) => `${unit(u)} ${n}`).join(', ')}</small></span><i className={'src ' + source(k)}>{SRC[source(k)]}</i></button></li>))}</ul>
          {spots.length > 5 && <button className="small it-more" onClick={() => setAll((x) => !x)}>{all ? L('Show fewer', '접기') : L(`Show all ${spots.length} places`, `${spots.length}곳 모두 보기`)}</button>}
        </> : <p className="muted">{L('None of their forces are in view. Plant agents and watch them, or put a satellite overhead.', '보이는 병력이 없어요. 요원을 심어 감시하거나 위성을 띄워 보세요.')}</p>}

        {report && !watching && <><h4>{L(`Last agent report, turn ${report.turn}`, `마지막 요원 보고 (${report.turn}턴)`)}</h4>
          <div className="it-units old">{UNIT_ORDER.filter((u) => report.got!.units![u]).map((u) => <span key={u}><UnitIcon type={u} size={18} color={t.color} />{unit(u)} <b>{report.got!.units![u]}</b></span>)}</div>
          {!!report.got!.where?.length && <p className="muted">{L('Mostly in ', '주요 위치: ')}{report.got!.where.slice(0, 3).map(([k, n]) => `${place(k)} (${n})`).join(', ')}</p>}</>}

        <h4>{L('Operations against them', '우리가 벌인 작전')}</h4>
        {found.length ? <ul className="it-log">{found.slice(0, 8).map((o, k) => <Line key={k} o={o} />)}</ul> : <p className="muted">{L('None yet.', '아직 없어요.')}</p>}
        {hits.length > 0 && <><h4>{L('Caught spying on us', '우리를 노리다 적발')}</h4><ul className="it-log">{hits.slice(0, 5).map((o, k) => <Line key={k} o={o} />)}</ul></>}
      </div>}

      {view === 'ops' && <><Plans s={s} p={p} /><Ideas s={s} p={p} pick={pickIdea} /><OpsPanel s={s} p={p} t={t} open={openOp} setOpen={setOpenOp} /><Counter s={s} p={p} /></>}
      {view === 'file' && !found.length && <Ideas s={s} p={p} only={t.id} most={2} pick={pickIdea} />}
      {view === 'log' && !log.length && <Ideas s={s} p={p} pick={pickIdea} />}
      {view === 'log' && <div className="section" data-notr>{log.length > 0 ? <ul className="it-log">{log.map((o, k) => <Line key={k} o={o} who />)}</ul> : <p className="muted">{L('No operations yet.', '아직 벌인 작전이 없어요.')}</p>}</div>}
    </div>
  );
}
