// Ballistic missiles, conventional and nuclear, in one place: what each can reach and whom it alarms, the arsenal
// with Fire buttons, nuclear tests, building missiles on a city
// territory, and choosing what to strike once a target territory is picked on the map.
import { Icon } from './ui-icons';
import type { GameState, MissileAim, MissileKind, Player, Warhead } from '../shared/types';
import { WARHEAD_COST, WARHEAD_TESTS } from '../shared/data';
import { TILES } from '../shared/map';
import { has, TECH_BY_ID } from '../shared/tech';
import { MISSILES, MISSILE_KINDS, MISSILE_STOCK_MAX, MISSILES_PER_TILE, missileVictims, missilesOf, noWarhead, nuclearCost } from '../shared/engine/missiles';
import { RAID_LABEL, raidTargetsAt, unitsAt, ownCities } from '../shared/engine/helpers';
import { MISSILE_ANGER, nationsInRange } from '../shared/engine/arsenal';
import { healTurns, ruined } from '../shared/engine/scars';
import { empTurns, hotTurns, irradiated, jammed, rebuildTurns } from '../shared/engine/blast';
import { warheadOf } from '../shared/engine/warhead';
import { useState, type ReactNode } from 'react';
import { act } from './net';
import { Cost, canAfford } from './help';
import { Glide, HoldButton } from './motion';
import { ResearchLink } from './research';

const canFireNow = (s: GameState, me: string) => !s.icbm && ((s.phase === 'mil_move' && !s.players.find((p) => p.id === me)?.ready) || s.phase === 'mil_noncombat');
const range = (k: MissileKind) => (MISSILES[k].range >= 99 ? '∞' : String(MISSILES[k].range));
export const aimMissile = (id: string) => window.dispatchEvent(new CustomEvent('annex:missileAim', { detail: id }));
const aimNuke = (id: string) => window.dispatchEvent(new CustomEvent('annex:nukeAim', { detail: id }));

/** Nations a missile kind can reach from your cities, and what developing it does (or did) to relations. */
export function InRange({ s, p, k }: { s: GameState; p: Player; k: MissileKind }) {
  const all = nationsInRange(s, p.id, MISSILES[k].range), done = has(p, MISSILES[k].tech);
  return (
    <small className="msl-reach">
      {all.length ? <><span className="muted">{'In range'}</span>
        {all.map((id) => { const o = s.players.find((x) => x.id === id)!; return <span key={id} className="cn-nation"><i style={{ background: o.color }} /><span data-notr>{o.name}</span></span>; })}
        {!done && <span className="msl-anger" data-tip="When you develop this missile, relations with every nation in its range fall by this much. Nations that come within range later react too.">{`relations −${MISSILE_ANGER[k]}`}</span>}</>
        : <span className="muted">{'No nation in range'}</span>}
    </small>
  );
}
export const missileOfTech = (tech: string) => MISSILE_KINDS.find((k) => MISSILES[k].tech === tech);

/** The missile list: one row for each kind, shortest range first. Tap a row for its costs and what it needs. */
function Kinds({ s, p }: { s: GameState; p: Player }) {
  const nukes = Object.values(s.nukes).filter((n) => n.owner === p.id), plain = missilesOf(s, p.id), tests = warheadOf(p).ok;
  return (
    <div className="msl-list">
      {MISSILE_KINDS.map((k) => {
        const spec = MISSILES[k], ok = has(p, spec.tech), need = WARHEAD_TESTS[k], hot = tests >= need;
        const n = plain.filter((m) => m.kind === k).length, nn = nukes.filter((m) => m.kind === k).length;
        return (
          <details key={k} className={'msl-kind' + (ok || nn ? ' ok' : '')}>
            <summary>
              <span className="msl-top">
                <b data-notr>{k}</b>
                <small className="grow">{'range'} <span data-notr>{range(k)}</span></small>
                {ok ? <span className="msl-n" data-tip="Missiles with a conventional warhead"><span data-notr>🚀 ×{n}</span></span> : <span aria-hidden>🔒</span>}
                {hot || nn ? <span className="msl-n nuke" data-tip="Missiles with a nuclear warhead"><span data-notr>☢ ×{nn}</span></span>
                  : <span className="wdots" data-tip="Successful nuclear tests / tests this warhead needs">{Array.from({ length: need }, (_, i) => <i key={i} className={i < tests ? 'on' : ''} />)}</span>}
              </span>
              <InRange s={s} p={p} k={k} />
            </summary>
            <div className="msl-more">
              <small>{TECH_BY_ID[spec.tech].effect}</small>
              {!ok && <ResearchLink id={spec.tech} missing />}
              <span className="row" style={{ gap: 6, fontSize: 12 }}><span className="muted">{'Conventional'}</span> <Cost c={spec.cost} have={p.res} /></span>
              <span className="row" style={{ gap: 6, fontSize: 12 }}><span className="muted">☢ {'Nuclear'}</span> <Cost c={nuclearCost(k)} have={p.res} /></span>
              {!hot && <small className="muted">{`Needs ${need} successful nuclear tests for an ${k} warhead`}</small>}
            </div>
          </details>
        );
      })}
      <small className="muted">{'A nuclear warhead destroys half of the cities and troops it hits. Radiation stops all production there and next door until it is rebuilt, and the pulse kills radars, air defence and vehicles.'}</small>
    </div>
  );
}

/** Military tab: every ballistic missile, yours to arm and fire. */
export function MissileArsenal({ s, p }: { s: GameState; p: Player }) {
  const mine = missilesOf(s, p.id), nukes = Object.values(s.nukes).filter((n) => n.owner === p.id && !n.launched);
  return (
    <div className="section"><h3><Icon n="missile" size={14} />{'Ballistic missiles'}</h3>
      <Kinds s={s} p={p} />
      <div className="msl-part"><b>{'Your missiles'}{mine.length > 0 && <small className="muted" data-notr> {mine.length}/{MISSILE_STOCK_MAX}</small>}</b>
        {!mine.length && !nukes.length && (MISSILE_KINDS.some((k) => has(p, MISSILES[k].tech))
          ? <small className="muted">{'Build missiles on one of your city territories in the purchasing step (tap the territory → Build).'}</small>
          : <ResearchLink id="srbm" missing />)}
        {alike(mine, (m) => `${m.kind} ${m.tile}`).map(([m, n]) => <Row key={`${m.kind} ${m.tile}`} s={s} p={p} id={m.id} n={n} kind={m.kind} tile={m.tile} />)}
        {alike(nukes, (m) => `${m.kind} ${m.tile} ${!!m.onSub}`).map(([m, n]) => <Row key={`${m.kind} ${m.tile} ${!!m.onSub}`} s={s} p={p} id={m.id} n={n} kind={m.kind} tile={m.tile} nuclear sub={!!m.onSub} />)}
      </div>
    </div>
  );
}

/** The first of each kind with how many there are. */
function alike<T>(list: T[], key: (x: T) => string): [T, number][] {
  const m = new Map<string, [T, number]>();
  for (const x of list) { const e = m.get(key(x)); if (e) e[1]++; else m.set(key(x), [x, 1]); }
  return [...m.values()];
}

/** One missile (or several alike; the buttons take one at a time): change its warhead in the purchasing step, fire it in the military turn (a nuclear ICBM is launched first and steered afterwards). */
function Row({ s, p, id, n = 1, kind, tile, nuclear, sub }: { s: GameState; p: Player; id: string; n?: number; kind: MissileKind; tile: number; nuclear?: boolean; sub?: boolean }) {
  const dead = !sub && jammed(s, tile), fire = canFireNow(s, p.id) && !dead;
  const wait = dead ? 'The pulse has knocked out the launchers here' : 'Fire during your military turn (movement or regroup)';
  const no = nuclear ? (sub ? 'Bring the missile ashore first' : null) : noWarhead(s, p, kind);
  return (
    <div className="row msl-row">
      <span className="grow">{nuclear ? '☢' : '🚀'} <b data-notr>{kind}{n > 1 && ` ×${n}`}</b> <span className="muted">· <span>{TILES[tile].name}</span></span></span>
      {s.phase === 'econ_purchase'
        ? <button className={'small' + (!nuclear && !no && !canAfford(WARHEAD_COST, p.res) ? ' cantpay' : '')} disabled={!!no} data-why={no ?? undefined}
          data-tip={nuclear ? 'Take the nuclear warhead off. Its uranium comes back.' : 'Fit a nuclear warhead: 8 money and 6 uranium.'}
          onClick={() => act({ t: 'armMissile', id, warhead: nuclear ? 'conventional' : 'nuclear' })}>{nuclear ? 'Make conventional' : <>{'☢ Fit nuclear warhead'} <Cost c={WARHEAD_COST} have={p.res} /></>}</button>
        : nuclear && kind === 'ICBM' ? <HoldButton ms={1400} disabled={!fire} tip={fire ? 'Launch this ICBM. Other nations may respond.' : wait} onConfirm={() => act({ t: 'launchICBMs', nukeIds: [id] })}>Launch</HoldButton>
        : <button className="small danger" disabled={!fire} data-why={wait} data-tip={fire ? 'Pick a target territory on the map' : wait} onClick={() => (nuclear ? aimNuke(id) : aimMissile(id))}>{'Fire'}</button>}
    </div>
  );
}

/** Territory panel: build a missile here and choose its warhead (your city territory, or your submarine by your coast). */
export function MissileBuy({ s, p, tile }: { s: GameState; p: Player; tile: number }) {
  const [pick, setPick] = useState<Warhead>('conventional');
  if (s.phase !== 'econ_purchase') return null;
  const sea = TILES[tile].kind === 'sea';
  if (sea ? !unitsAt(s, tile, p.id).some((u) => u.type === 'submarine') || !TILES[tile].neighbors.some((n) => ownCities(s, n, p.id) > 0) : ownCities(s, tile, p.id) === 0) return null;
  const kinds = MISSILE_KINDS.filter((k) => has(p, MISSILES[k].tech));
  if (!kinds.length || (sea && !kinds.some((k) => !noWarhead(s, p, k)))) return null;
  const nuclear = sea || pick === 'nuclear';
  const here = missilesOf(s, p.id).filter((m) => m.tile === tile).length;
  const full = here >= MISSILES_PER_TILE || missilesOf(s, p.id).length >= MISSILE_STOCK_MAX;
  const hot = !sea && irradiated(s, tile);
  return (
    <div className="section"><h3><Icon n="missile" size={14} />{'Missiles'} {!nuclear && <span className="muted" style={{ textTransform: 'none' }} data-notr>· {here}/{MISSILES_PER_TILE}</span>}</h3>
      {sea ? <small className="muted">☢ {'Nuclear warhead'} · {'on a submarine'}</small> : <Glide className="seg">
        <button className={!nuclear ? 'on' : ''} onClick={() => setPick('conventional')}>{'Conventional'}</button>
        <button className={nuclear ? 'on' : ''} onClick={() => setPick('nuclear')}>☢ {'Nuclear'}</button>
      </Glide>}
      <div className="buildgrid">
        {kinds.map((k) => {
          const cost = nuclear ? nuclearCost(k) : MISSILES[k].cost;
          const no = hot ? 'Radiation: nothing can be built here yet' : nuclear ? noWarhead(s, p, k) : full ? 'No more missile room here (4 per territory, 12 in all)' : null;
          return <div key={k} style={{ display: 'contents' }}>
            <span className="row" style={{ gap: 6 }}><b data-notr>{k}</b> <small className="muted">{'range'} <span data-notr>{range(k)}</span></small> <Cost c={cost} have={p.res} /></span>
            <button className={'small' + (canAfford(cost, p.res) ? '' : ' cantpay')} disabled={!!no} data-why={no ?? undefined} onClick={() => act({ t: 'buyMissile', tile, kind: k, warhead: nuclear ? 'nuclear' : 'conventional' })}>{'Buy'}</button>
          </div>;
        })}
      </div>
      {nuclear && <small className="muted">{'Upkeep of a nuclear missile: 4 money a turn.'}</small>}
      {nuclear && kinds.every((k) => noWarhead(s, p, k)) && <small className="muted">{noWarhead(s, p, kinds[0])}</small>}
    </div>
  );
}

/** What a nuclear explosion left on a territory, and for how long. */
export function BlastNote({ s, tile }: { s: GameState; tile: number }) {
  const hot = hotTurns(s, tile), all = rebuildTurns(s, tile), emp = empTurns(s, tile);
  const town = Math.round((1 - ruined(s, tile)) * 100), left = healTurns(s, tile);
  if (!hot && !all && !emp && !left) return null;
  return (
    <div className="blastnote">
      {hot > 0 && <span><b>☢ {'Radiation'}</b> {`no production or building for ${hot} turns`}</span>}
      {all > hot && <span><b>🏗 {'Rebuilding'}</b> {hot ? `then half output for ${all - hot} turns` : `half output for ${all} turns`}</span>}
      {left > 0 && <span><b><Icon n="city" size={13} /> {'The town'}</b> {`${town}% stands, whole again in ${left} turns`}</span>}
      {emp > 0 && <span><b>⚡ {'EMP'}</b> {`radars, air defence, airbases, missiles and vehicles are dead for ${emp} turns`}</span>}
    </div>
  );
}

/** Missiles based on this territory (yours: a Fire button). `children`: the rows of the nuclear ones. */
export function MissilesHere({ s, p, tile, children }: { s: GameState; p: Player; tile: number; children?: ReactNode }) {
  const here = Object.values(s.missiles ?? {}).filter((m) => m.tile === tile);
  if (!here.length && !children) return null;
  const fire = canFireNow(s, p.id);
  const name = (o: string) => s.players.find((x) => x.id === o)?.name ?? o;
  return (
    <div className="section"><h3><Icon n="missile" size={14} />{'Missiles here'}</h3>
      {here.map((m) => <div key={m.id} className="row msl-row">
        <span className="grow"><b data-notr>{m.kind}</b> <span className="muted">· <span data-notr>{name(m.owner)}</span></span></span>
        {m.owner === p.id && <button className="small danger" disabled={!fire} data-why={'Fire during your military turn (movement or regroup)'} onClick={() => aimMissile(m.id)}>{'Fire'}</button>}
      </div>)}
      {children}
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
