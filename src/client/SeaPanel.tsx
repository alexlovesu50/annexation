// The seas in the side panel: what a sea territory holds and who claims it (tile view), and the
// nation's merchant sea lanes with their pirate risk (trade tab).
import { Cost, why } from './help';
import { useState } from 'react';
import { TILES } from '../shared/map';
import type { GameState, MarineKind, Player } from '../shared/types';
import {
  LANE_COST, MARINE_COST, MARINE_LABEL, MARINE_YIELD, MAX_LANES, blockadedBy, eezClaimants, escorted, laneIncome, lanePath, laneRisk, marineOf, piracyAt,
} from '../shared/engine/maritime';
import { inForce, relationOf } from '../shared/engine/worldrules';
import { act } from './net';
import { Icon, Info } from './ui-icons';

const pct = (x: number) => `${Math.round(x * 100)}%`;
const bar = (n: number, max: number, ch: string) => ch.repeat(n) + '·'.repeat(Math.max(0, max - n));

/** A sea territory: fish, oil, EEZ claims, pirates and the facilities working it. */
export function SeaTile({ s, p, tile }: { s: GameState; p: Player; tile: number }) {
  const m = marineOf(tile), ts = s.tiles[tile];
  const claim = eezClaimants(s, tile);
  const name = (id: string) => s.players.find((x) => x.id === id)?.name ?? id;
  const color = (id: string) => s.players.find((x) => x.id === id)?.color ?? '#888';
  const pir = piracyAt(s, tile);
  const sites = ts.marine ?? [];
  const used = (k: MarineKind) => sites.filter((x) => x.kind === k).length;
  const buying = s.phase === 'econ_purchase';
  const mayBuild = claim.includes(p.id) || (!claim.length && Object.values(s.units).some((u) => u.tile === tile && u.owner === p.id && ['destroyer', 'cruiser', 'battleship', 'carrier'].includes(u.type)));
  const blocked = blockadedBy(s, tile, p.id);
  if (!m.fish && !m.oil && !claim.length && pir <= 0) return null;
  return (
    <div className="section seatile">
      <h3><Icon n="sea" size={14} />{'Sea'}</h3>
      <Info text="Fishing fleets (+2 grain) and oil rigs (+3 oil) work a sea every turn. Coastal cities give their nation an exclusive economic zone (EEZ); where zones overlap the waters are disputed, and working them sours relations unless the Law of the Sea is in force. A stronger foreign navy on the spot blockades facilities. On the high seas you need a warship present to build." />
      <div className="seastats">
        <span data-tip={`Fish stocks: ${used('fishery')}/${m.fish} worked`}>🐟 <b>{bar(used('fishery'), m.fish, '●')}</b></span>
        <span data-tip={`Offshore oil: ${used('rig')}/${m.oil} worked`}>🛢 <b>{bar(used('rig'), m.oil, '●')}</b></span>
        {pir > 0 && <span className={'pirate' + (pir > 0.4 ? ' hot' : '')} data-tip={`Pirate activity ${pct(pir)}. Warships on patrol drive pirates out.`}>☠ <b>{pct(pir)}</b></span>}
      </div>
      <div className="row" style={{ gap: 6, fontSize: 12.5 }}>
        <span className="muted">EEZ</span>
        {claim.length === 0 ? <span>🌐 {'High seas'}</span> : claim.map((o) => <span key={o} className="row" style={{ gap: 3 }}><span className="swatch" style={{ background: color(o) }} />{name(o)}</span>)}
        {claim.length > 1 && <span className="dispute" data-tip={inForce(s, 'law_of_the_sea') ? 'Shared under the Law of the Sea Convention.' : 'Overlapping claims: working these waters angers the other claimants.'}>⚠ {'Disputed'}</span>}
      </div>
      {sites.length > 0 && <div className="row" style={{ gap: 8, fontSize: 12.5 }}>
        {sites.map((x, i) => <span key={i} className="row" style={{ gap: 3 }}><span className="swatch" style={{ background: color(x.owner) }} />{x.kind === 'fishery' ? '🎣' : '🛢'}</span>)}
      </div>}
      {blocked && <div className="warn" style={{ fontSize: 12 }}>⚓ {name(blocked)}'s navy controls these waters.</div>}
      {buying && mayBuild && (
        <div className="row" style={{ gap: 6 }}>
          {(['fishery', 'rig'] as MarineKind[]).map((k) => {
            const cap = k === 'fishery' ? m.fish : m.oil;
            if (!cap) return null;
            const c = MARINE_COST[k];
            return <button key={k} className="small" disabled={used(k) >= cap || !!blocked} data-why={why([used(k) >= cap, 'No more room here'], [blocked, `Blockaded by ${s.players.find((x) => x.id === blocked)?.name ?? ''}`])} onClick={() => act({ t: 'buildMarine', tile, kind: k })}
              data-tip={`${MARINE_LABEL[k]}: +${MARINE_YIELD[k]} ${k === 'fishery' ? 'grain' : 'oil'} a turn · ${c.dev} dev, ${c.iron} iron${c.oil ? `, ${c.oil} oil` : ''}`}>
              {k === 'fishery' ? '🎣' : '🛢'} +{MARINE_YIELD[k]}<Icon n={k === 'fishery' ? 'grain' : 'oil'} size={13} /> <Cost c={c} have={p.res} /></button>;
          })}
        </div>
      )}
    </div>
  );
}

/** Merchant sea lanes: open new ones, see their income and pirate risk, escort them. */
export function SeaLanes({ s, p }: { s: GameState; p: Player }) {
  const [to, setTo] = useState('');
  const lanes = p.lanes ?? [];
  const buying = s.phase === 'econ_purchase';
  const others = s.players.filter((x) => x.id !== p.id && x.alive && !x.isIndependent && !lanes.some((l) => l.to === x.id));
  const name = (id: string) => s.players.find((x) => x.id === id)?.name ?? id;
  const color = (id: string) => s.players.find((x) => x.id === id)?.color ?? '#888';
  const tf = inForce(s, 'maritime_task_force');
  return (
    <div className="section">
      <h3><Icon n="sea" size={14} />{'Sea lanes'} <span className="muted" style={{ textTransform: 'none' }}>{lanes.length}/{MAX_LANES}</span></h3>
      <Info text={`A merchant fleet earns money each turn for you and half as much for your partner. Pirates may seize a ship on unescorted stretches: you pay a ransom and the lane shuts for a turn. Your warships, your allies' — or with a Combined Maritime Task Force in force, any navy's — escort the stretch they sit on.`} />
      {tf && <div className="ok" style={{ fontSize: 12 }}>🛡 {'Combined Maritime Task Force in force'}</div>}
      {lanes.map((l) => {
        const risk = laneRisk(s, p.id, l);
        const hot = l.path.filter((t) => piracyAt(s, t) > 0.15);
        const shut = (l.suspendedUntil ?? -1) >= s.turn;
        return (
          <div key={l.id} className="lane">
            <div className="row" style={{ gap: 6 }}>
              <span className="swatch" style={{ background: color(l.to) }} /><b className="grow">{name(l.to)}</b>
              <span data-tip="Money a turn (your partner gets half)"><Icon n="dev" size={13} />+{Math.round(laneIncome(s, l) * 10) / 10}</span>
              <span className={'risk' + (risk > 0.25 ? ' hot' : risk > 0.1 ? ' warm' : '')} data-tip="Chance pirates seize a ship this turn">☠ {pct(risk)}</span>
              <button className="small" aria-label="Close lane" data-tip="Close this lane" onClick={() => act({ t: 'closeLane', laneId: l.id })}>✕</button>
            </div>
            <div className="lanepath" aria-label="Route">
              {l.path.map((t) => {
                const pr = piracyAt(s, t), esc = escorted(s, p.id, t);
                return <i key={t} className={(pr > 0.4 ? 'hot' : pr > 0.15 ? 'warm' : '') + (esc ? ' esc' : '')} onClick={() => window.dispatchEvent(new CustomEvent('annex:select', { detail: t }))}
                  data-tip={`${TILES[t].name}${pr > 0 ? ` · pirates ${pct(pr)}` : ''}${esc ? ' · escorted 🛡' : ''}`} />;
              })}
            </div>
            {shut && <div className="warn" style={{ fontSize: 12 }}>☠ {'Shut this turn after a pirate attack'}</div>}
            {!shut && hot.length > 0 && !hot.every((t) => escorted(s, p.id, t)) && <div className="muted" style={{ fontSize: 12 }}>🛡 {'Escort: '}{hot.filter((t) => !escorted(s, p.id, t)).map((t) => TILES[t].name).join(', ')}</div>}
          </div>
        );
      })}
      {buying && lanes.length < MAX_LANES && others.length > 0 && (
        <div className="row" style={{ gap: 6 }}>
          <select value={to} onChange={(e) => setTo(e.target.value)} className="grow">
            <option value="">— nation —</option>
            {others.map((x) => {
              const ok = relationOf(s, p.id, x.id) > -20 && !!lanePath(s, p.id, x.id);
              return <option key={x.id} value={x.id} disabled={!ok}>{x.name}{ok ? '' : ' ✕'}</option>;
            })}
          </select>
          <button className="small primary" disabled={!to} data-why={'Choose a destination first'} data-tip={`Merchant fleet: ${LANE_COST.dev} dev, ${LANE_COST.iron} iron`} onClick={() => { act({ t: 'establishLane', to }); setTo(''); }}>🚢 {'Open'} <Cost c={LANE_COST} have={p.res} /></button>
        </div>
      )}
    </div>
  );
}
