// Conventional ballistic missiles: research status, the arsenal with Fire buttons, building them on a city
// territory, and choosing what to strike once a target territory is picked on the map.
import type { GameState, MissileAim, MissileKind, Player } from '../shared/types';
import { TILES } from '../shared/map';
import { has, TECH_BY_ID } from '../shared/tech';
import { MISSILES, MISSILE_KINDS, MISSILE_STOCK_MAX, MISSILES_PER_TILE, missileVictims, missilesOf } from '../shared/engine/missiles';
import { RAID_LABEL, raidTargetsAt, unitsAt, ownCities } from '../shared/engine/helpers';
import { act } from './net';
import { Cost } from './help';

const canFireNow = (s: GameState, me: string) => !s.icbm && ((s.phase === 'mil_move' && s.moveCursor === me) || s.phase === 'mil_noncombat');
const range = (k: MissileKind) => (MISSILES[k].range >= 99 ? '∞' : String(MISSILES[k].range));
export const aimMissile = (id: string) => window.dispatchEvent(new CustomEvent('annex:missileAim', { detail: id }));

/** Military tab: what you can build, and your missiles with a Fire button each. */
export function MissileArsenal({ s, p }: { s: GameState; p: Player }) {
  const mine = missilesOf(s, p.id);
  const fire = canFireNow(s, p.id);
  return (
    <div className="section"><h3>🚀 {'Ballistic missiles'}</h3>
      <div className="msl-kinds">
        {MISSILE_KINDS.map((k) => {
          const ok = has(p, MISSILES[k].tech);
          return <span key={k} className={'msl-kind' + (ok ? ' ok' : '')} data-tip={ok ? MISSILES[k].name : `${'Research'}: ${TECH_BY_ID[MISSILES[k].tech].name}`}>
            <b data-notr>{k}</b><small>{'range'} <span data-notr>{range(k)}</span></small><small>{ok ? '✓' : '🔒'}</small></span>;
        })}
      </div>
      {!mine.length && <small className="muted">{MISSILE_KINDS.some((k) => has(p, MISSILES[k].tech))
        ? 'Build missiles on one of your city territories in the purchasing step (tap the territory → Build).'
        : 'Research Short-Range Ballistic Missiles under Nation → Science (Weapons) to start.'}</small>}
      {mine.map((m) => (
        <div key={m.id} className="row msl-row">
          <span className="grow"><b data-notr>{m.kind}</b> <span className="muted">· <span>{TILES[m.tile].name}</span></span></span>
          <button className="small danger" disabled={!fire} data-why={'Fire during your military turn (movement or regroup)'} data-tip={fire ? 'Pick a target territory on the map' : 'Fire during your military turn (movement or regroup)'} onClick={() => aimMissile(m.id)}>{'Fire'}</button>
        </div>))}
      {mine.length > 0 && <small className="muted" data-notr>{mine.length} / {MISSILE_STOCK_MAX}</small>}
    </div>
  );
}

/** Territory panel: build a missile here (your city territory, purchasing step). */
export function MissileBuy({ s, p, tile }: { s: GameState; p: Player; tile: number }) {
  if (s.phase !== 'econ_purchase' || TILES[tile].kind !== 'land' || ownCities(s, tile, p.id) === 0) return null;
  const kinds = MISSILE_KINDS.filter((k) => has(p, MISSILES[k].tech));
  if (!kinds.length) return null;
  const here = missilesOf(s, p.id).filter((m) => m.tile === tile).length;
  const full = here >= MISSILES_PER_TILE || missilesOf(s, p.id).length >= MISSILE_STOCK_MAX;
  return (
    <div className="section"><h3>🚀 {'Missiles'} <span className="muted" style={{ textTransform: 'none' }} data-notr>· {here}/{MISSILES_PER_TILE}</span></h3>
      <div className="buildgrid">
        {kinds.map((k) => <div key={k} style={{ display: 'contents' }}>
          <span className="row" style={{ gap: 6 }}><b data-notr>{k}</b> <small className="muted">{'range'} <span data-notr>{range(k)}</span></small> <Cost c={MISSILES[k].cost} have={p.res} /></span>
          <button className="small" disabled={full} data-why={'No more missile room here (4 per territory, 12 in all)'} onClick={() => act({ t: 'buyMissile', tile, kind: k })}>{'Buy'}</button>
        </div>)}
      </div>
    </div>
  );
}

/** Missiles based on this territory (yours: a Fire button). */
export function MissilesHere({ s, p, tile }: { s: GameState; p: Player; tile: number }) {
  const here = Object.values(s.missiles ?? {}).filter((m) => m.tile === tile);
  if (!here.length) return null;
  const fire = canFireNow(s, p.id);
  const name = (o: string) => s.players.find((x) => x.id === o)?.name ?? o;
  return (
    <div className="section"><h3>🚀 {'Missiles here'}</h3>
      {here.map((m) => <div key={m.id} className="row msl-row">
        <span className="grow"><b data-notr>{m.kind}</b> <span className="muted">· <span data-notr>{name(m.owner)}</span></span></span>
        {m.owner === p.id && <button className="small danger" disabled={!fire} data-why={'Fire during your military turn (movement or regroup)'} onClick={() => aimMissile(m.id)}>{'Fire'}</button>}
      </div>)}
    </div>
  );
}

/** After a target territory is picked: whom and what to hit. */
export function StrikeCard({ s, p, missileId, target, onClose }: { s: GameState; p: Player; missileId: string; target: number; onClose: () => void }) {
  const m = s.missiles?.[missileId];
  if (!m) return null;
  const victims = missileVictims(s, p.id, target);
  const name = (o: string) => s.players.find((x) => x.id === o)?.name ?? o;
  const units = victims.reduce((a, o) => a + unitsAt(s, target, o).filter((u) => u.type !== 'submarine').length, 0);
  const facilities = raidTargetsAt(s, target, p.id);
  const fire = (aim: MissileAim) => act({ t: 'fireMissile', missileId, target, aim, victim: victims[0] }).then((ok) => ok && onClose());
  return (
    <div className="strikecard">
      <div className="row"><b className="grow">🚀 <span data-notr>{m.kind}</span> → <span>{TILES[target].name}</span></b><button className="small" onClick={onClose}>{'Cancel'}</button></div>
      <small className="muted">{'Target'}: <span data-notr>{victims.map(name).join(', ') || '—'}</span> · {'it cannot be called back; SAMs and Aegis ships may shoot it down.'}</small>
      <div className="strike-opts">
        <button className="danger" disabled={!units} data-why={'No enemy troops on this territory'} onClick={() => fire('units')}>{'Troops'} <small data-notr>({Math.min(units, MISSILES[m.kind].kills)}/{units})</small></button>
        {facilities.map((f) => <button key={f} onClick={() => fire(f)}>{RAID_LABEL[f]}</button>)}
      </div>
    </div>
  );
}
