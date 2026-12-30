// What you know about one nation: tap its name in the map legend. Built only from the state the server
// sends you, so anything hidden by the fog of war stays hidden here too.
import { PATHS } from '../shared/paths';
import { createPortal } from 'react-dom';
import type { GameState } from '../shared/types';
import { TILES } from '../shared/map';
import { UNITS } from '../shared/data';
import { relationLabel, relationOf, treatiesOf, TREATIES, hasEmbassy, sanctioned } from '../shared/engine/worldrules';
import { OPS } from '../shared/engine/intel';
import { satCoverage } from '../shared/engine/space';
import { BOT_STYLES } from '../shared/bot/styles';
import { CharacterCard, NameBadges } from './end/badges';
import { nationPower } from './PowerPanel';
import { PersonButton, isPerson } from './Safety';
import { OUT } from './guide/Ousted';
import { EX } from './guide/Exile';
import { say } from './guide/say';

const PARTY: Record<string, string> = { left: 'Left', centre: 'Centre', right: 'Right' };
const fly = (t: number | null) => t !== null && window.dispatchEvent(new CustomEvent('annex:flyto', { detail: t }));

export function NationCard({ s, me, id, onClose }: { s: GameState; me: string; id: string; onClose: () => void }) {
  const n = s.players.find((x) => x.id === id);
  const p = s.players.find((x) => x.id === me);
  if (!n || !p) return null;
  const mine = n.id === me;
  const pw = nationPower(s, me).find((x) => x.id === id);
  const name = (o: string) => s.players.find((x) => x.id === o)?.name ?? o;
  const color = (o: string) => s.players.find((x) => x.id === o)?.color ?? '#888';
  const dot = (o: string) => <i className="nc-dot" style={{ background: color(o) }} />;
  const soc = n.soc;
  // government
  const press = soc?.press;
  const regime = n.botStyle === 'dictator' ? 'Dictatorship' : press !== undefined && press < 25 ? 'Authoritarian state' : press !== undefined && press < 40 ? 'Flawed democracy' : 'Democracy';
  const style = n.isBot ? BOT_STYLES.find((b) => b.id === n.botStyle) : undefined;
  // diplomacy
  const rel = relationOf(s, me, id);
  const treaties = treatiesOf(s, id);
  const others = s.players.filter((x) => x.alive && !x.isIndependent && x.id !== id);
  // conflicts
  const battles = Object.values(s.battles ?? {}).filter((b) => b.attacker === id || b.defender === id);
  const contested = s.tiles.map((t, k) => ({ k, owners: Object.entries(t.cities).filter(([, c]) => (c ?? 0) > 0).map(([o]) => o) }))
    .filter((x) => x.owners.includes(id) && x.owners.length > 1);
  // intelligence
  const net = p.intel?.nets[id] ?? 0;
  const watching = (p.intel?.watch?.[id] ?? -1) >= s.turn;
  const ops = (p.intel?.ops ?? []).filter((o) => !o.by && o.target === id).slice(-3).reverse();
  const theirOps = (p.intel?.ops ?? []).filter((o) => o.by === id && o.caught).slice(-2).reverse();
  const satTiles = new Set((s.satellites ?? []).filter((x) => x.owner === me).flatMap((x) => satCoverage(s, x)));
  const theirTiles = s.tiles.map((t, k) => ((t.cities[id] ?? 0) > 0 ? k : -1)).filter((k) => k >= 0);
  const satSeen = theirTiles.filter((k) => satTiles.has(k));
  const units = Object.values(s.units).filter((u) => u.owner === id);
  const seenOnSat = units.filter((u) => satTiles.has(u.tile)).length;
  const byDomain = (d: string) => units.filter((u) => UNITS[u.type].domain === d).length;
  return createPortal(
    <div className="modal-back" onClick={onClose}>
      <div className="modal nationcard" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={n.name}>
        <div className="nc-head" style={{ borderColor: n.color }}>
          <span className="nc-flag" style={{ background: n.color }} />
          <div className="grow"><h3 data-notr><span className={n.founder ? 'foundername' : ''}>{n.name}</span> <NameBadges p={n} size={22} full />{!n.alive && ' ☠'}</h3>
            <small className="muted">{n.capitalTile !== null ? <>★ <span>{TILES[n.capitalTile].name}</span></> : '—'}{style && <> · <span>{style.label}</span></>}</small></div>
          {n.capitalTile !== null && <button className="small" onClick={() => { fly(n.capitalTile); onClose(); }}>📍 {'Capital'}</button>}
          <button className="small" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {isPerson(n, me) && <div className="nc-person"><span className="muted grow">{'Played by a person'}</span><PersonButton s={s} me={me} id={id} label /></div>}
        {n.card && !mine && <CharacterCard card={n.card} />}

        {pw && <section><h4>{'Overview'}</h4><div className="nc-grid">
          <span>{'Power index'}</span><b data-notr>{pw.index}</b>
          <span>{'Cities'}</span><b data-notr>{pw.cities}</b>
          <span>{'Population'}</span><b data-notr>{pw.pop}M</b>
          <span>{'Money / turn'}</span><b data-notr>{pw.income.dev}</b>
          <span>{'Technology'}</span><b data-notr>{pw.tech}/{pw.techMax}</b>
          <span>{'Space · nuclear'}</span><b>{pw.space ? '🛰' : '—'} · {pw.enrich ? '☢' : '—'}</b>
        </div></section>}

        <section><h4>{'Government'}</h4><div className="nc-grid">
          {n.path && <><span>{'National path'}</span><b>{PATHS[n.path].name}</b></>}
          <span>{'System'}</span><b>{regime}</b>
          {n.exile && !n.alive && <><span data-notr>{say(EX.go)}</span><b data-notr>{n.exile.host ? name(n.exile.host) : '—'}</b></>}
          {n.ousted && <><span data-notr>{say(OUT.card)}</span><b data-notr>{say(OUT.until, { t: n.ousted.until })}</b></>}
          {soc && <><span>{'Ruling party'}</span><b>{PARTY[soc.party]}</b>
            <span>{'Approval'}</span><b data-notr>{Math.round(soc.approval)}%</b>
            <span>{'Next election'}</span><b>{press !== undefined && press < 25 ? 'Staged' : <span data-notr>T{soc.nextElection}</span>}</b>
            <span>{'Press freedom'}</span><b data-notr>{Math.round(soc.press)}</b>
            <span>{'War weariness'}</span><b data-notr>{Math.round(soc.weariness)}</b></>}
          {n.stability !== undefined && <><span>{'Stability'}</span><b data-notr>{Math.round(n.stability)}</b></>}
        </div></section>

        <section><h4>{'Diplomacy'}</h4>
          {!mine && <div className="nc-rel"><span>{'With us'}</span><b className={rel <= -20 ? 'bad' : rel >= 20 ? 'good' : ''}>{relationLabel(rel)} <span data-notr>({rel > 0 ? '+' : ''}{Math.round(rel)})</span></b>
            {hasEmbassy(p, id) && <small className="nc-tag">🏛 {'Our embassy'}</small>}{sanctioned(s, id) && <small className="nc-tag bad">{'Under sanctions'}</small>}</div>}
          <div className="nc-rels">{others.map((o) => { const r = relationOf(s, id, o.id); return (
            <span key={o.id} className="nc-relrow">{dot(o.id)}<span className="grow" data-notr>{o.name}</span><small className={r <= -20 ? 'bad' : r >= 20 ? 'good' : 'muted'}>{relationLabel(r)}</small></span>); })}</div>
          {treaties.length > 0 && <div className="nc-treaties">{treaties.map((t) => <small key={t.id} className="nc-tag">{TREATIES[t.kind].name}: {t.parties.filter((x) => x !== id).map((x) => <span key={x}>{dot(x)}<span data-notr>{name(x)}</span> </span>)}</small>)}</div>}
        </section>

        <section><h4>{'Conflicts'}</h4>
          {!battles.length && !contested.length && <small className="muted">{'No fighting and no disputed territory.'}</small>}
          {battles.map((b) => { const foe = b.attacker === id ? b.defender : b.attacker; return (
            <button key={b.id} className="nc-line" onClick={() => { fly(b.tile); onClose(); }}>⚔ <span>{TILES[b.tile].name}</span> · {b.attacker === id ? 'attacking' : 'defending against'} {dot(foe)}<span data-notr>{name(foe)}</span></button>); })}
          {contested.slice(0, 6).map((c) => (
            <button key={c.k} className="nc-line" onClick={() => { fly(c.k); onClose(); }}>⚑ <span>{TILES[c.k].name}</span> · {'shared with'} {c.owners.filter((o) => o !== id).map((o) => <span key={o}>{dot(o)}<span data-notr>{name(o)}</span> </span>)}</button>))}
        </section>

        {!mine && <section><h4>{'Intelligence'}</h4>
          <div className="nc-grid">
            <span>{'Agent network'}</span><b><span className="nc-pips">{[1, 2, 3].map((k) => <i key={k} className={k <= net ? 'on' : ''} />)}</span></b>
            <span>{'Forces in view'}</span><b>{watching ? 'Watched by agents' : 'Only where we can see'}</b>
            <span>{'Known units'}</span><b data-notr>{units.length} <small className="muted">({byDomain('land')} 🪖 · {byDomain('sea')} ⚓ · {byDomain('air')} ✈)</small></b>
            <span>{'Satellite view'}</span><b>{satSeen.length ? <span data-notr>{satSeen.length}/{theirTiles.length} · {seenOnSat} {'units'}</span> : (s.satellites ?? []).some((x) => x.owner === me) ? 'None of their land in view now' : 'No satellites'}</b>
          </div>
          {ops.map((o, i) => <small key={i} className={'nc-op ' + (o.ok ? 'good' : 'bad')}>T<span data-notr>{o.turn}</span> · {OPS[o.op].name} · {o.ok ? 'succeeded' : o.caught ? 'failed, agents caught' : 'failed'}</small>)}
          {theirOps.map((o, i) => <small key={'t' + i} className="nc-op bad">T<span data-notr>{o.turn}</span> · {'Caught their agents'}: {OPS[o.op].name}</small>)}
          {!ops.length && net === 0 && <small className="muted">{'Plant agents under Military → Intel to learn more.'}</small>}
        </section>}
        {mine && <small className="muted" style={{ padding: '0 14px 12px' }}>{'This is your nation. Other nations see only part of this.'}</small>}
        {pw?.fogged && !mine && <small className="muted nc-foot">{'Figures come only from what you can see; hidden forces are not counted.'}</small>}
      </div>
    </div>, document.body);
}
