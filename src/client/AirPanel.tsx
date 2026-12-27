import { Glide } from './motion';
// Air defense UI: rules of engagement, research, radar controls and the air-war log.
import { useState } from 'react';
import { RADAR_ARC, RADAR_RANGE_KM, SAM_PK, SAM_SALVOS, SAM_VS_MISSILE, TECH_COSTS, TECH_LABEL, TECH_MAX, TECH_TRACKS, UNITS, INTERCEPT_RANGE_KM } from '../shared/data';
import { TILES } from '../shared/map';
import type { AirPolicy, GameState, Player, RadarMode } from '../shared/types';
import { act } from './net';
import { Icon } from './ui-icons';
import { Cost, why } from './help';
import { SAM_ASAT_PK, samAsatTargets, searchFactor } from '../shared/engine/airdefense';
import { has } from '../shared/tech';
import { MISSILE_KINDS } from '../shared/engine/missiles';
import { say, type M } from './guide/say';

const POLICY: Record<AirPolicy, [string, string]> = {
  free: ['Weapons free', 'Engage every foreign aircraft your defenses detect.'],
  tight: ['Weapons tight', 'Engage only aircraft entering your territory or attacking your forces.'],
  hold: ['Hold fire', 'Never engage. Your defenses stay hidden.'],
};
const TECH_EFFECT: Record<string, (t: number) => string> = {
  radar: (t) => (t ? `${RADAR_RANGE_KM[t]} km, ${RADAR_ARC[t]}° sector` : 'no radar sites'),
  avionics: (t) => `air-to-air ${t ? `+${t}` : 'baseline'}, intercept range ${550 + 150 * t} km`,
  ecm: (t) => (t ? `enemy detection and missiles −${[0, 8, 15, 22][t]}%` : 'none'),
  stealth: (t) => (t ? `detection −${[0, 35, 55][t]}% (bombers; half for mixed flights)` : 'none'),
};

const SAM_TEXT = {
  now: ['Aircraft {a}% · missiles {m}', '항공기 {a}% · 미사일 {m}', 'Самолёты {a}% · ракеты {m}', '飞机 {a}% · 导弹 {m}'],
  next: ['Next, {n}: {m}', '다음 단계 {n}: {m}', 'Далее {n}: {m}', '下一级{n}：{m}'],
  nuke: ['nuclear warheads too', '핵미사일도 요격', 'и ядерные', '可拦截核弹'],
  icbm: ['ICBM {x}% with Hit-to-Kill', 'ICBM {x}% (직격 요격체 필요)', 'ICBM {x}% с прямым попаданием', 'ICBM {x}%（需直接碰撞拦截弹）'],
} satisfies Record<string, M>;
export const SAM_LABEL: M[] = [['', '', '', ''], ['Patriot PAC-2', '패트리엇 PAC-2', 'Patriot PAC-2', '爱国者 PAC-2'], ['Patriot PAC-3', '패트리엇 PAC-3', 'Patriot PAC-3', '爱国者 PAC-3'], ['THAAD', '사드(THAAD)', 'THAAD', '萨德（THAAD）']];
/** What the batteries of a nation do now against each kind of missile, and what the next step brings. */
function SamLines({ p, tier }: { p: Player; tier: number }) {
  const more = has(p, 'guided_missiles') ? 0.1 : 0, pc = (x: number) => Math.round((x + more) * 100);
  const against = (t: number) => {
    const l = MISSILE_KINDS.filter((k) => SAM_VS_MISSILE[k][t] > 0).map((k) => (k === 'ICBM' && !has(p, 'hit_to_kill') ? say(SAM_TEXT.icbm, { x: pc(SAM_VS_MISSILE[k][t]) }) : `${k} ${pc(SAM_VS_MISSILE[k][t])}%`));
    return [...l, ...(t >= 3 ? [say(SAM_TEXT.nuke)] : [])].join(', ');
  };
  const line = (t: number) => say(SAM_TEXT.now, { a: pc(SAM_PK[t]), m: against(t) });
  return (
    <span className="muted col" style={{ fontSize: 11, gap: 1 }} data-notr>
      {tier > 0 && <span><b>{say(SAM_LABEL[tier])}</b> · {line(tier)}</span>}
      {tier < 3 && <span>{say(SAM_TEXT.next, { n: say(SAM_LABEL[tier + 1]), m: line(tier + 1) })}</span>}
    </span>);
}

export function AirDefensePanel({ s, p }: { s: GameState; p: Player }) {
  const policy = p.airPolicy ?? 'tight';
  const canResearch = s.phase === 'econ_purchase';
  const radars = s.tiles.flatMap((t, i) => (t.radars ?? []).filter((r) => r.owner === p.id).map((r) => ({ r, i })));
  const bases = s.tiles.reduce((a, t) => a + (t.airbases?.[p.id] ?? 0), 0);
  const sams = Object.values(s.units).filter((u) => u.owner === p.id && u.type === 'sam').length;
  const aaa = Object.values(s.units).filter((u) => u.owner === p.id && u.type === 'aaa').length;
  const name = (id: string) => s.players.find((x) => x.id === id)?.name ?? id;
  const events = (s.airEvents ?? []).filter((e) => e.defender === p.id || e.attacker === p.id).slice(-12).reverse();
  return (
    <>
      <div className="section"><h3><Icon n="airdef" size={14} />Air defense</h3>
        <Glide className="seg airpolicy">{(Object.keys(POLICY) as AirPolicy[]).map((k) => (
          <button key={k} className={policy === k ? 'on' : ''} data-tip={POLICY[k][1]} onClick={() => act({ t: 'setAirPolicy', policy: k })}>{POLICY[k][0]}</button>))}
        </Glide>
        <small className="muted airpolicy-note">{POLICY[policy][1]}</small>
        <span className="muted" style={{ fontSize: 12 }}>{`Airbases ${bases} · radars ${radars.length} · SAM ${sams} · AAA ${aaa}`}</span>
      </div>
      <div className="section"><h3><Icon n="science" size={14} />Military research</h3>
        {TECH_TRACKS.map((tr) => {
          const tier = p.tech?.[tr] ?? 0, max = TECH_MAX[tr];
          const done = p.techTurn?.[tr] === s.turn;
          return (
            <div key={tr} className="col" style={{ gap: 2 }}>
              <div className="row" style={{ fontSize: 13 }}>
                <b className="grow">{TECH_LABEL[tr]} <span className="muted">{'●'.repeat(tier)}{'○'.repeat(max - tier)}</span></b>
                {tier < max && <>
                  <Cost c={TECH_COSTS[tier]} have={p.res} />
                  <button className="small" disabled={!canResearch || done} data-why={why([!canResearch, 'Research in the purchasing step'], [done, 'One upgrade per track per turn'])} title={!canResearch ? 'Research in the purchasing sub-phase' : done ? 'One upgrade per track per turn' : ''}
                    onClick={() => act({ t: 'buyTech', track: tr })}>→ {tier + 1}</button>
                </>}
              </div>
              {tr === 'sam' ? <SamLines p={p} tier={tier} /> : <span className="muted" style={{ fontSize: 11 }}>{TECH_EFFECT[tr](tier)}</span>}
            </div>);
        })}
      </div>
      {events.length > 0 && (
        <div className="section"><h3><Icon n="air" size={14} />Air war</h3>
          <div className="blog" style={{ maxHeight: 180 }}>
            {events.map((e) => (
              <div key={e.id}>
                <span className="muted">T{e.turn} </span>
                {e.kind === 'detect' && <>📡 {name(e.defender)} tracked {name(e.attacker)} over {TILES[e.tile].name}</>}
                {e.kind === 'scramble' && <>🛫 {name(e.defender)} scrambled from {TILES[e.from!].name}</>}
                {e.kind === 'sam' && <>🚀 {name(e.defender)} SAM {e.hit ? `hit ${UNITS[e.victim!].name}` : 'missed'} over {TILES[e.tile].name}</>}
                {e.kind === 'dogfight' && <>✈ Dogfight over {TILES[e.tile].name}{e.hit ? ` — ${name(e.attacker)} lost a ${UNITS[e.victim!].name}` : ''}</>}
                {e.kind === 'aaa' && <>💥 AAA {e.hit ? `hit ${UNITS[e.victim!].name}` : 'missed'} over {TILES[e.tile].name}</>}
                {e.kind === 'ground' && <>🎯 Ground fire downed a {UNITS[e.victim!].name} over {TILES[e.tile].name}</>}
              </div>))}
          </div>
        </div>
      )}
    </>
  );
}

/** Airbases and radars on a tile; your radars can be re-aimed or switched off. */
export function TileAirPanel({ s, p, tile }: { s: GameState; p: Player; tile: number }) {
  const ts = s.tiles[tile];
  const bases = Object.entries(ts.airbases ?? {}).filter(([, n]) => n > 0);
  const radars = ts.radars ?? [];
  if (!bases.length && !radars.length) return null;
  const name = (id: string) => s.players.find((x) => x.id === id)?.name ?? id;
  const canAdjust = s.phase !== 'mil_move' && s.phase !== 'mil_combat';
  return (
    <div className="section"><h3><Icon n="airdef" size={14} />Air installations</h3>
      {bases.map(([o, n]) => <span key={o} style={{ fontSize: 13 }}>🛫 {name(o)}: {`airbases ${n}`}{o === p.id ? ` · ${ts.sorties?.[o] ?? 0}/${n * 4} sorties used` : ''}</span>)}
      {(ts.airbases?.[p.id] ?? 0) > 0 && (() => {
        const ready = Object.values(s.units).filter((u) => u.owner === p.id && u.tile === tile && u.type === 'fighter' && !u.carriedBy && !u.battle && !u.fought).length;
        const km = INTERCEPT_RANGE_KM(p.tech?.avionics ?? 0);
        return <>
          <span className={ready ? 'landok' : 'landbad'}>{ready ? `✈ ${ready} fighter${ready > 1 ? 's' : ''} on alert here: scramble against detected enemy aircraft within ${km} km.` : 'No fighters here: this airbase cannot intercept. Move fighters onto this territory (they land here at the end of the turn).'}</span>
          <details style={{ fontSize: 12 }}><summary className="muted">How interception works</summary>
            <ul style={{ margin: '4px 0', paddingLeft: 18 }}>
              <li>Only fighters standing on a territory with your airbase intercept. Bombers never intercept.</li>
              <li>The enemy must be detected first: by a radar facing that way, a SAM on the route, or anti-air guns against low flights.</li>
              <li>Each airbase allows 4 sorties per turn; up to 3 airbases per territory. Range grows with avionics research.</li>
              <li>Your air-defence policy (Weapons free / tight / hold) decides whom they engage.</li>
              <li>Interceptions cost nothing extra: a fighter's upkeep is the same whether it flies or waits.</li>
            </ul></details></>;
      })()}
      {radars.map((r) => r.owner === p.id
        ? <RadarControl key={r.id} tile={tile} id={r.id} facing={r.facing} emitting={r.emitting} mode={r.mode ?? 'track'} canAdjust={canAdjust} tier={p.tech?.radar ?? 1} />
        : <span key={r.id} style={{ fontSize: 13 }}>📡 {name(r.owner)} radar · {r.emitting ? 'emitting' : 'silent'}</span>)}
    </div>
  );
}

function RadarControl({ tile, id, facing, emitting, mode, canAdjust, tier }: { tile: number; id: string; facing: number; emitting: boolean; mode: RadarMode; canAdjust: boolean; tier: number }) {
  const [f, setF] = useState(facing);
  const full = RADAR_ARC[tier] >= 360;
  const search = !full && mode === 'search';
  return (
    <div className="col" style={{ gap: 4, fontSize: 13 }}>
      <div className="row">📡 <span className="grow">{full ? `Radar · ${RADAR_RANGE_KM[tier]} km · 360°` : search ? `Radar · ${RADAR_RANGE_KM[tier]} km · 360° sweep` : `Radar · ${RADAR_RANGE_KM[tier]} km · ${RADAR_ARC[tier]}° facing ${f}°`}</span>
        <button className="small" disabled={!canAdjust} data-why="Adjust radars outside the military movement and combat steps" onClick={() => act({ t: 'setRadar', tile, radarId: id, emitting: !emitting })}>{emitting ? 'Emitting · turn off' : 'Silent · turn on'}</button>
      </div>
      {!full && <div className="row radarmode" style={{ gap: 4 }}>
        <button className={'small' + (!search ? ' on' : '')} disabled={!canAdjust || !search} onClick={() => act({ t: 'setRadar', tile, radarId: id, mode: 'track' })}
          title="Hold the beam on one bearing: full detection there, nothing elsewhere. For interception.">🎯 Track</button>
        <button className={'small' + (search ? ' on' : '')} disabled={!canAdjust || search} onClick={() => act({ t: 'setRadar', tile, radarId: id, mode: 'search' })}
          title={`Turn the beam all the way round: every direction, at ${Math.round(searchFactor(tier) * 100)}% detection.`}>🔄 Search</button>
      </div>}
      {search && <span className="muted" style={{ fontSize: 11 }}>{`The dish turns: every direction is covered, at ${Math.round(searchFactor(tier) * 100)}% of the tracking detection.`}</span>}
      {!full && !search && <input type="range" min={0} max={359} step={5} value={f} disabled={!canAdjust}
        onChange={(e) => setF(Number(e.target.value))} onPointerUp={() => act({ t: 'setRadar', tile, radarId: id, facing: f })} onKeyUp={() => act({ t: 'setRadar', tile, radarId: id, facing: f })} />}
      {!canAdjust && <span className="muted" style={{ fontSize: 11 }}>Radars are adjusted outside combat movement.</span>}
    </div>
  );
}

/** SAM batteries here that can reach an enemy low-orbit satellite passing overhead right now (Hit-to-Kill). */
export function SamAsat({ s, p, tile }: { s: GameState; p: Player; tile: number }) {
  const sams = Object.values(s.units).filter((u) => u.tile === tile && u.owner === p.id && u.type === 'sam' && !u.battle && (u.salvos ?? SAM_SALVOS) > 0);
  if (!sams.length || !has(p, 'hit_to_kill')) return null;
  const sam = sams[0];
  const targets = samAsatTargets(s, p.id, sam);
  const name = (id: string) => s.players.find((x) => x.id === id)?.name ?? id;
  return (
    <div className="section">
      <h3><Icon n="satellite" size={14} />{'Satellite intercept'}</h3>
      {targets.length === 0 ? <div className="muted" style={{ fontSize: 12 }}>🛰 — </div>
        : targets.map((x) => <button key={x.id} className="small danger" data-tip={`Hit-to-kill interceptor, ${Math.round(SAM_ASAT_PK * 100)}% · uses a salvo`}
          onClick={() => act({ t: 'samAsat', samId: sam.id, satId: x.id })}>🚀 {name(x.owner)} 🛰</button>)}
    </div>
  );
}
