// Realism v2 §1 UI: aim units and pick their stance.
import { STANCE_LABEL, angleDiff, engaged, autoDeployPlan, threatBearing } from '../shared/engine/deploy';
import type { GameState, Player, Stance, Unit } from '../shared/types';
import { act } from './net';

const DIRS: [string, number | null][] = [['↖', 315], ['↑', 0], ['↗', 45], ['←', 270], ['◎', null], ['→', 90], ['↙', 225], ['↓', 180], ['↘', 135]];
const STANCE_HELP: Record<Stance, string> = {
  mobile: 'No digging in. Free to move.',
  defend: 'Digs in over 2 turns: survives the first hit in battle.',
  entrenched: 'Protected after 1 turn; all-round defense after 3. Leaving costs 1 movement point.',
};

export const digLabel = (u: Unit) => (u.dig ? ` · dug in ${'▮'.repeat(u.dig)}` : '');
export const compass = (deg?: number) => (deg === undefined ? '' : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8]);

/** Facing + stance controls for the selected ground/naval units on one tile. */
export function DeployControls({ s, p, tile, sel }: { s: GameState; p: Player; tile: number; sel: Unit[] }) {
  const units = sel.filter((u) => u.tile === tile && u.owner === p.id && !engaged(s, u) && !u.carriedBy && s.units[u.id] && u.type !== 'fighter' && u.type !== 'bomber');
  if (!units.length || s.phase === 'mil_combat') return null;
  const ids = units.map((u) => u.id);
  const threat = threatBearing(s, tile, p.id);
  const facing = units[0].facing;
  const stance = units.every((u) => (u.stance ?? 'defend') === (units[0].stance ?? 'defend')) ? units[0].stance ?? 'defend' : undefined;
  const exposed = threat !== undefined && units.some((u) => u.facing !== undefined && angleDiff(u.facing, threat) > 60);
  return (
    <div className="deploy">
      <div className="compass">
        {DIRS.map(([g, d]) => (
          <button key={g} className={'small' + (d !== null && facing !== undefined && angleDiff(d, facing) < 23 ? ' on' : '')}
            disabled={d === null && threat === undefined}
            title={d === null ? (threat === undefined ? 'No threat nearby' : `Face the main threat (${compass(threat)})`) : `Face ${compass(d)}`}
            onClick={() => act({ t: 'deploy', unitIds: ids, facing: d ?? threat })}>{g}</button>))}
      </div>
      <div className="col" style={{ gap: 4, flex: 1 }}>
        <span style={{ fontSize: 12 }}>Facing <b>{compass(facing) || '—'}</b>{threat !== undefined && <span className="muted"> · threat from {compass(threat)}</span>}</span>
        {exposed && <span style={{ fontSize: 12, color: 'var(--danger, #f87171)' }}>⚠ Facing away from the threat: an attack would hit their flank or rear.</span>}
        <select value={stance ?? ''} onChange={(e) => act({ t: 'deploy', unitIds: ids, stance: e.target.value as Stance })} style={{ fontSize: 12 }}>
          {!stance && <option value="">Mixed stances</option>}
          {(Object.keys(STANCE_LABEL) as Stance[]).map((k) => <option key={k} value={k}>{STANCE_LABEL[k]}</option>)}
        </select>
        {stance && <span className="muted" style={{ fontSize: 11 }}>{STANCE_HELP[stance]}</span>}
      </div>
    </div>
  );
}

/** One-click: face every ground unit toward its threat and dig in foot units. */
export function AutoDeployButton({ s, p }: { s: GameState; p: Player }) {
  if (s.phase === 'mil_combat') return null;
  const n = autoDeployPlan(s, p.id).length;
  return (
    <div className="row" style={{ fontSize: 13 }}>
      <span className="grow">{n ? `${n} unit${n > 1 ? 's' : ''} could face their threat better` : 'All units face their threats.'}</span>
      <button className="small" disabled={!n} data-why={'Nothing to deploy'} onClick={() => act({ t: 'deploy', auto: true })}>Auto-deploy</button>
    </div>
  );
}
