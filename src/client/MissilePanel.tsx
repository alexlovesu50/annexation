// Ballistic missiles, conventional and nuclear, in one place: what each can reach and whom it alarms, the arsenal
// with Fire buttons, nuclear tests, building missiles on a city
// territory, and choosing what to strike once a target territory is picked on the map.
import type { ArsenalId, GameState, MissileAim, MissileKind, Player } from '../shared/types';
import { NUKE_COST, WARHEAD_TESTS } from '../shared/data';
import { TILES } from '../shared/map';
import { has, TECH_BY_ID } from '../shared/tech';
import { MISSILES, MISSILE_KINDS, MISSILE_STOCK_MAX, MISSILES_PER_TILE, missileVictims, missilesOf } from '../shared/engine/missiles';
import { RAID_LABEL, raidTargetsAt, unitsAt, ownCities } from '../shared/engine/helpers';
import { ARSENAL, developed, nationsInRange, type ArsenalKind } from '../shared/engine/arsenal';
import { ownedEnrichment } from '../shared/engine/economy';
import { warheadOf, warheadReady } from '../shared/engine/warhead';
import type { ReactNode } from 'react';
import { act } from './net';
import { Cost, canAfford } from './help';
import { HoldButton } from './motion';
import { NuclearTests, WarheadHint } from './NuclearPanel';

const canFireNow = (s: GameState, me: string) => !s.icbm && ((s.phase === 'mil_move' && s.moveCursor === me) || s.phase === 'mil_noncombat');
const far = (n: number) => (n >= 99 ? '∞' : String(n));
const range = (k: MissileKind) => far(MISSILES[k].range);
export const aimMissile = (id: string) => window.dispatchEvent(new CustomEvent('annex:missileAim', { detail: id }));
const aimNuke = (id: string) => window.dispatchEvent(new CustomEvent('annex:nukeAim', { detail: id }));

/** Nations a missile kind can reach from your cities, and what developing it does (or did) to relations. */
export function InRange({ s, p, k }: { s: GameState; p: Player; k: ArsenalKind }) {
  const all = nationsInRange(s, p.id, k.range), done = developed(p, k.id);
  return (
    <small className="msl-reach">
      {all.length ? <><span className="muted">{'In range'}</span>
        {all.map((id) => { const o = s.players.find((x) => x.id === id)!; return <span key={id} className="cn-nation"><i style={{ background: o.color }} /><span data-notr>{o.name}</span></span>; })}
        {!done && <span className="msl-anger" data-tip="When you develop this missile, relations with every nation in its range fall by this much. Nations that come within range later react too.">{`relations −${k.anger}`}</span>}</>
        : <span className="muted">{'No nation in range'}</span>}
    </small>
  );
}
export const arsenalOfTech = (tech: string) => ARSENAL.find((k) => !k.nuclear && MISSILES[k.id as MissileKind].tech === tech);

/** The missile list: one row for each kind, shortest range first. Tap a row for its cost and what it needs. */
function Kinds({ s, p }: { s: GameState; p: Player }) {
  const stock = (id: ArsenalId) => (id === 'MRBM' || id === 'NICBM')
    ? Object.values(s.nukes).filter((n) => n.owner === p.id && n.kind === (id === 'MRBM' ? 'MRBM' : 'ICBM')).length
    : missilesOf(s, p.id).filter((m) => m.kind === id).length;
  return (
    <div className="msl-list">
      {ARSENAL.map((k) => {
        const ok = developed(p, k.id), n = stock(k.id), nk = k.id === 'MRBM' ? 'MRBM' : 'ICBM', need = WARHEAD_TESTS[nk];
        const spec = k.nuclear ? null : MISSILES[k.id as MissileKind];
        return (
          <details key={k.id} className={'msl-kind' + (ok ? ' ok' : '')}>
            <summary>
              <span className="msl-top">
                <b>{k.nuclear ? '☢ ' : '🚀 '}<span data-notr>{k.label}</span></b>
                <small className="muted">{k.nuclear ? 'nuclear' : 'conventional'}</small>
                <small className="grow">{'range'} <span data-notr>{far(k.range)}</span></small>
                {ok ? <span className="msl-n" data-tip="Missiles you have"><span data-notr>×{n}</span></span>
                  : k.nuclear && p.hasEnrichTech ? <span className="wdots" data-tip="Successful nuclear tests / tests this warhead needs">{Array.from({ length: need }, (_, i) => <i key={i} className={i < warheadOf(p).ok ? 'on' : ''} />)}</span>
                  : <span aria-hidden>🔒</span>}
              </span>
              <InRange s={s} p={p} k={k} />
            </summary>
            <div className="msl-more">
              <small>{spec ? TECH_BY_ID[spec.tech].effect : 'Destroys half of the cities and troops on the territory it hits.'}</small>
              {!ok && <small className="muted">{spec ? <>{'Research'}: <span>{TECH_BY_ID[spec.tech].name}</span></>
                : `Needs ${need} successful nuclear tests for an ${nk} warhead`}</small>}
              <span className="row" style={{ gap: 6, fontSize: 12 }}><span className="muted">{'Cost of one'}</span> <Cost c={spec ? spec.cost : NUKE_COST} have={p.res} /></span>
            </div>
          </details>
        );
      })}
    </div>
  );
}

/** Military tab: every ballistic missile, yours to fire, and the nuclear tests. */
export function MissileArsenal({ s, p }: { s: GameState; p: Player }) {
  const mine = missilesOf(s, p.id), nukes = Object.values(s.nukes).filter((n) => n.owner === p.id && !n.launched);
  const any = ARSENAL.some((k) => developed(p, k.id));
  return (
    <div className="section"><h3>🚀 {'Ballistic missiles'}</h3>
      <Kinds s={s} p={p} />
      <div className="msl-part"><b>{'Your missiles'}{mine.length > 0 && <small className="muted" data-notr> {mine.length}/{MISSILE_STOCK_MAX}</small>}</b>
        {!mine.length && !nukes.length && <small className="muted">{any
          ? 'Build missiles on one of your city territories in the purchasing step (tap the territory → Build).'
          : 'Research Short-Range Ballistic Missiles under Nation → Science (Weapons) to start.'}</small>}
        {mine.map((m) => <Row key={m.id} s={s} p={p} id={m.id} kind={m.kind} where={TILES[m.tile].name} />)}
        {nukes.map((n) => <Row key={n.id} s={s} p={p} id={n.id} kind={n.kind} where={TILES[n.tile].name} nuclear />)}
      </div>
      <NuclearTests s={s} p={p} />
    </div>
  );
}

/** One missile with its Fire button (a nuclear ICBM is launched first and steered afterwards). */
function Row({ s, p, id, kind, where, nuclear }: { s: GameState; p: Player; id: string; kind: string; where: string; nuclear?: boolean }) {
  const fire = canFireNow(s, p.id), wait = 'Fire during your military turn (movement or regroup)';
  return (
    <div className="row msl-row">
      <span className="grow">{nuclear ? '☢ ' : ''}<b data-notr>{kind}</b> <span className="muted">· <span>{where}</span></span></span>
      {nuclear && kind === 'ICBM' ? <HoldButton ms={1400} disabled={!fire} tip={fire ? 'Launch this ICBM. Other nations may respond.' : wait} onConfirm={() => act({ t: 'launchICBMs', nukeIds: [id] })}>Launch</HoldButton>
        : <button className="small danger" disabled={!fire} data-why={wait} data-tip={fire ? 'Pick a target territory on the map' : wait} onClick={() => (nuclear ? aimNuke(id) : aimMissile(id))}>{'Fire'}</button>}
    </div>
  );
}

/** Territory panel: build a missile here, conventional or nuclear (your city territory, or your submarine by your coast). */
export function MissileBuy({ s, p, tile }: { s: GameState; p: Player; tile: number }) {
  if (s.phase !== 'econ_purchase') return null;
  const sea = TILES[tile].kind === 'sea', cities = s.tiles[tile].cities;
  if (sea ? !unitsAt(s, tile, p.id).some((u) => u.type === 'submarine') || !TILES[tile].neighbors.some((n) => ownCities(s, n, p.id) > 0) : ownCities(s, tile, p.id) === 0) return null;
  const kinds = sea ? [] : MISSILE_KINDS.filter((k) => has(p, MISSILES[k].tech));
  const enriched = p.hasEnrichTech && ownedEnrichment(s, p.id) >= 2 && !Object.keys(cities).some((o) => o !== p.id && cities[o] > 0);
  const nukes = enriched ? (['MRBM', 'ICBM'] as const).filter((k) => warheadReady(p, k)) : [];
  if (!kinds.length && !enriched) return null;
  const here = missilesOf(s, p.id).filter((m) => m.tile === tile).length;
  const full = here >= MISSILES_PER_TILE || missilesOf(s, p.id).length >= MISSILE_STOCK_MAX;
  return (
    <div className="section"><h3>🚀 {'Missiles'} {!sea && <span className="muted" style={{ textTransform: 'none' }} data-notr>· {here}/{MISSILES_PER_TILE}</span>}</h3>
      <div className="buildgrid">
        {kinds.map((k) => <div key={k} style={{ display: 'contents' }}>
          <span className="row" style={{ gap: 6 }}><b data-notr>{k}</b> <small className="muted">{'range'} <span data-notr>{range(k)}</span></small> <Cost c={MISSILES[k].cost} have={p.res} /></span>
          <button className="small" disabled={full} data-why={'No more missile room here (4 per territory, 12 in all)'} onClick={() => act({ t: 'buyMissile', tile, kind: k })}>{'Buy'}</button>
        </div>)}
        {nukes.map((k) => <div key={'n' + k} style={{ display: 'contents' }}>
          <span className="row" style={{ gap: 6 }}><b>☢ <span data-notr>{k}</span></b> <small className="muted">{'range'} <span data-notr>{far(ARSENAL.find((x) => x.id === (k === 'MRBM' ? 'MRBM' : 'NICBM'))!.range)}</span>{sea && <> · {'on a submarine'}</>}</small> <Cost c={NUKE_COST} have={p.res} /></span>
          <button className={'small' + (canAfford(NUKE_COST, p.res) ? '' : ' cantpay')} onClick={() => act({ t: 'buy', item: 'nuke', tile, nukeKind: k })}>{'Buy'}</button>
        </div>)}
      </div>
      <WarheadHint s={s} p={p} />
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
    <div className="section"><h3>🚀 {'Missiles here'}</h3>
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
