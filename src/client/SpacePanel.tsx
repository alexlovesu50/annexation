// Space (§8): research, launch and aim satellites, fire anti-satellite missiles.
import { ASAT_COST, ASAT_PK, ASAT_RANGE, LAUNCH_PAD_COST, MAX_SATELLITES, SAT_COST, TESTS_TO_MASTER, TEST_LAUNCH_COST } from '../shared/data';
import { TILES, hexDistance } from '../shared/map';
import { ORBITS, ORBIT_NAME, REPEAT_TURNS, nextPass, sabotageCut, planOrbit, launchChance, launchConditions, groundPoint, leoGround, mastered, nearestTile, nextOrbit, orbitClock, padOf, programOf, reliability, satCoverage } from '../shared/engine/space';
import { has } from '../shared/tech';
import type { Orbit } from '../shared/types';
import type { GameState, Player, Satellite } from '../shared/types';
import { Cost, canAfford, why } from './help';
import { act } from './net';
import { NuclearTests } from './NuclearPanel';
import { ResearchLink } from './research';
import { Icon } from './ui-icons';
import type { CSSProperties } from 'react';
import { placeName, t as tr } from './i18n';
import { Who } from './Bill';
import { ORBIT as TXT, say } from './guide/say';

export const SPACE_HELP = {
  tech: 'A space program climbs orbit by orbit: low, then medium, then geostationary. Build a launch pad (needs Rocketry) and fly test rockets to master each orbit. Rockets can fail; every flight, success or not, and related science (solid motors, guidance, computing) raises the success rate along a curve. Storms and cloud at the pad lower it on the day; a pad near the equator helps a little. Real satellite launches can fail too.',
  meo: 'Medium-orbit satellite (~20,000 km): drifts slowly and sees two rings of territories around the point below it. Out of reach of interceptors.',
  geo: 'Geostationary satellite: hangs over one territory and watches it and its neighbours every phase. Lifts the fog there, forecasts next turn\'s weather, and halves the weather\'s effect on your troops\' sight in battles there. Can be re-aimed once per turn. Out of reach of anti-satellite missiles.',
  leo: 'Low-orbit satellite: sweeps the globe, over a different area every phase. Where it passes it lifts the fog, forecasts the weather, halves the weather\'s effect on sight, and in a battle spots enemy units in the open for your side. Can be shot down.',
  asat: `Anti-satellite missile: fired from one of your territories at an enemy low-orbit satellite passing within ${ASAT_RANGE} territories. Hits ${Math.round(ASAT_PK * 100)}% of the time.`,
};

/** The territory under a satellite now (over the sea: the nearest one). */
const groundTile = (s: GameState, sat: Satellite) => sat.kind === 'geo' ? (sat.tile ?? 0) : nearestTile(groundPoint(sat, orbitClock(s))).tile;
const showSat = (t: number) => window.dispatchEvent(new CustomEvent('annex:flyto', { detail: t }));

const passText = (s: GameState, x: Satellite) => {
  const n = nextPass(x, orbitClock(s)); if (!n) return '—';
  if (satCoverage(s, x).includes(x.aim!)) return say(TXT.now);
  return say(n.turns ? TXT.later : TXT.same, { t: n.turns, step: say(TXT.steps[n.slot]) });
};

/** Military tab: the test range. Rockets and nuclear devices are tried out here; what they need is researched in the science tab. */
export function TestRange({ s, p }: { s: GameState; p: Player }) {
  return (
    <div className="section testrange">
      <h3><Icon n="missile" size={14} />Test range</h3>
      <div className="msl-part"><b>🚀 {'Test flights'} <span className="muted" style={{ fontWeight: 400 }} data-tip={SPACE_HELP.tech}>ⓘ</span></b><Program s={s} p={p} /></div>
      <NuclearTests s={s} p={p} />
    </div>
  );
}

/** The earth, and how far out the satellite goes round it. */
const OrbitSign = ({ kind }: { kind: Orbit }) => { const r = { leo: 7.6, meo: 10.6, geo: 13.6 }[kind], x = 16 + r * 0.74, y = 16 - r * 0.67; return (
  <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden><circle cx="16" cy="16" r="4.6" fill="#5fa8e6" /><path d="M13.4 13.8c1.5-1.3 3-.6 2.8.7-.2 1.2-1.7 1-1.6 2.4M17.6 17.4c1-.5 1.9-.2 1.9.6" fill="none" stroke="#cfeedb" strokeWidth="1.3" strokeLinecap="round" />
    <circle cx="16" cy="16" r={r} fill="none" stroke="var(--k)" strokeWidth="1.3" opacity=".75" /><g transform={`translate(${x} ${y}) rotate(45)`}><rect x="-4.6" y="-1.3" width="9.2" height="2.6" rx=".5" fill="var(--k)" /><rect x="-1.6" y="-1.9" width="3.2" height="3.8" rx=".7" fill="#fff" /></g></svg>); };

/** Military tab: the satellites up there, a card each, under the nation they belong to. They are launched from the territory they are to watch. */
export function Satellites({ s, p }: { s: GameState; p: Player }) {
  const all = s.satellites ?? [], can = mastered(p, 'leo') && padOf(s, p) !== null;
  if (!all.length && !can) return null;
  const order = { leo: 0, meo: 1, geo: 2 }, of = (id: string) => all.filter((x) => x.owner === id).sort((a, b) => order[a.kind] - order[b.kind]);
  const owners = [p, ...s.players.filter((x) => x.id !== p.id && of(x.id).length).sort((a, b) => of(b.id).length - of(a.id).length)];
  const place = (t: number) => placeName(TILES[t].name);
  return (
    <div className="section sats">
      <h3><Icon n="satellite" size={14} />Satellites</h3>
      {owners.map((o) => { const list = of(o.id), me = o.id === p.id; return (
        <section key={o.id} data-notr style={{ '--k': `color-mix(in srgb, ${o.color} 62%, #fff)` } as CSSProperties}>
          <h4><span className="swatch" style={{ background: o.color }} /><Who n={o} /><small>{list.length}{me && ` / ${MAX_SATELLITES}`}</small></h4>
          {!list.length && <p className="muted">{say(TXT.none)}</p>}
          {list.length > 0 && <div className="satcards">{list.map((x) => { const over = satCoverage(s, x)[0]; return (
            <article key={x.id} className="satcard">
              <i className="nsign" aria-hidden><OrbitSign kind={x.kind} /></i>
              <b>{say(TXT.kind[x.kind])}</b>
              <button className="ngo" data-tip={tr('Show where this satellite is now on the map')} onClick={() => showSat(groundTile(s, x))}>{say(TXT.find)}<span aria-hidden>›</span></button>
              <ul>
                <li><Icon n={over === undefined ? 'sea' : 'pin'} size={13} />{over === undefined ? say(TXT.sea) : place(over)}</li>
                {x.kind !== 'geo' && <li data-tip={tr('Orbit tilt: the satellite passes between this latitude north and south.')}><Icon n="compass" size={13} />{say(TXT.tilt, { n: x.inc ?? 60 })}</li>}
                {x.aim !== undefined && <li className="wide"><Icon n="eye" size={13} /><span>{say(TXT.watches, { place: place(x.aim) })} · {say(TXT.pass, { when: passText(s, x) })}</span></li>}
                {x.kind === 'geo' && x.aimedTurn === s.turn && <li><Icon n="regroup" size={13} />{say(TXT.aimed)}</li>}
                {!me && x.kind === 'leo' && <li><Icon n="missile" size={13} />{say(TXT.low)}</li>}
              </ul>
            </article>); })}</div>}
          {me && can && list.length < MAX_SATELLITES && <p className="muted">{say(TXT.pick)}</p>}
        </section>); })}
    </div>
  );
}

/** Tile-panel section in the purchase phase: aim a geostationary satellite here, or fire at a passing enemy satellite from here. */
export function SpaceTilePanel({ s, p, tile }: { s: GameState; p: Player; tile: number }) {
  if (!mastered(p, 'leo') || s.phase !== 'econ_purchase') return null;
  const pad = padOf(s, p), canGeo = mastered(p, 'geo') && pad !== null;
  const mine = (s.satellites ?? []).filter((x) => x.owner === p.id);
  const lat = 78 - TILES[tile].y / 6;
  const polar = Math.abs(lat) > 70;
  const myCities = (s.tiles[tile].cities[p.id] ?? 0) > 0;
  const clock = orbitClock(s);
  const targets = (s.satellites ?? []).filter((x) => x.owner !== p.id && x.kind === 'leo').map((x) => ({ x, d: hexDistance(tile, nearestTile(leoGround(x, clock)).tile) }));
  const name = (id: string) => s.players.find((q) => q.id === id)?.name ?? id;
  return (
    <div className="section">
      <h3><Icon n="satellite" size={14} />Space</h3>
      {pad !== null && (['leo', 'meo'] as const).filter((o) => mastered(p, o)).map((o) => {
        const plan = planOrbit(o, tile, orbitClock(s), pad);
        return (
          <div key={o} className="col" style={{ gap: 2 }}>
            <div className="row" style={{ gap: 6, fontSize: 13 }}>
              <button className={'small' + (canAfford(SAT_COST[o], p.res) ? '' : ' cantpay')} disabled={mine.length >= MAX_SATELLITES} data-why={'Satellite limit reached'} data-tip={SPACE_HELP[o]}
                onClick={() => act({ t: 'launchSatellite', kind: o, tile })}>🛰 <span data-notr>{say(TXT.launch[o])}</span> <Odds s={s} p={p} o={o} /></button>
              <Cost c={SAT_COST[o]} have={p.res} />
            </div>
            <small className="muted" data-notr>{say(TXT.plan, { inc: plan.inc, n: plan.passes, t: REPEAT_TURNS[o] })} <span data-tip={say(TXT.help)}>ⓘ</span></small>
          </div>
        );
      })}
      {!canGeo ? null : polar ? <small className="muted">Geostationary satellites cannot see the polar regions.</small> : <>
        <div className="row" style={{ gap: 6, fontSize: 13 }}>
          <button className={'small' + (canAfford(SAT_COST.geo, p.res) ? '' : ' cantpay')} disabled={mine.length >= MAX_SATELLITES} data-why={'Satellite limit reached'} data-tip={SPACE_HELP.geo}
            onClick={() => act({ t: 'launchSatellite', kind: 'geo', tile })}><span data-notr>{say(TXT.geo, { place: placeName(TILES[tile].name) })}</span> <Odds s={s} p={p} o="geo" /></button>
          <Cost c={SAT_COST.geo} have={p.res} />
        </div>
        {mine.filter((x) => x.kind === 'geo' && x.tile !== tile).map((x) => (
          <button key={x.id} className="small" disabled={x.aimedTurn === s.turn} data-why={'Already turned this turn'} data-tip="Turn this satellite to watch the selected territory (once per turn)."
            onClick={() => act({ t: 'aimSatellite', satId: x.id, tile })}><span data-notr>{say(TXT.turn, { place: placeName(TILES[x.tile ?? 0].name) })}</span></button>
        ))}
      </>}
      {myCities && targets.map(({ x, d }) => (
        <div key={x.id} className="row" style={{ gap: 6, fontSize: 13 }}>
          <button className="small danger" disabled={d > ASAT_RANGE} data-why={'Out of range right now'} data-tip={SPACE_HELP.asat + (d > ASAT_RANGE ? ` It is ${d} territories away now; it moves every phase.` : '')}
            onClick={() => act({ t: 'launchAsat', satId: x.id, from: tile })}><span data-notr>{say(d <= ASAT_RANGE ? TXT.shoot : TXT.far, { name: name(x.owner), d })}</span></button>
          <Cost c={ASAT_COST} have={p.res} />
        </div>
      ))}
    </div>
  );
}

const pctOf = (x: number) => `${Math.round(x * 100)}%`;
/** Today's chance, with the weather's cut shown so a storm doesn't look like a bug. */
function Odds({ s, p, o, bold }: { s: GameState; p: Player; o: Orbit; bold?: boolean }) {
  const pad = padOf(s, p), wx = pad === null ? null : launchConditions(s, pad).weather;
  const cut = wx === 'storm' ? 40 : wx === 'cloudy' ? 10 : 0;
  return <span className={bold ? '' : 'muted'}>{bold ? <b>{pctOf(launchChance(s, p, o))}</b> : pctOf(launchChance(s, p, o))}{cut ? <span className="warnv" data-tip="Weather at the launch pad lowers today's chance"> {wx === 'storm' ? '⛈' : '☁'} −{cut}%</span> : null}{sabotageCut(s, p) ? <span className="warnv" data-tip="Foreign agents damaged your rockets: launches are less likely to work until next turn"> 🕵 −{Math.round(sabotageCut(s, p) * 100)}%</span> : null}</span>;
}
const WX: Record<string, string> = { clear: '☀ Clear', cloudy: '☁ Cloudy', storm: '⛈ Storm' };

/** The program: pad, the orbit ladder with success rates, and the next test flight. */
function Program({ s, p }: { s: GameState; p: Player }) {
  const pad = padOf(s, p), pr = programOf(p), next = nextOrbit(p);
  const buying = s.phase === 'econ_purchase';
  if (pad === null && !has(p, 'rocketry')) return <ResearchLink id="rocketry" missing />;
  if (pad === null) {
    const home = p.capitalTile;
    return (
      <div className="row" style={{ gap: 6, fontSize: 13 }}>
        <button className="small" disabled={!buying || home === null} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [home === null, 'Needs a capital'])} data-tip={SPACE_HELP.tech} onClick={() => act({ t: 'buildLaunchPad', tile: home! })}>🚀 {'Build launch pad'}</button>
        <Cost c={LAUNCH_PAD_COST} have={p.res} />
      </div>
    );
  }
  const wx = launchConditions(s, pad);
  return (
    <div className="spaceprog">
      <small className="muted">🚀 {TILES[pad].name} · <span data-tip="Weather at the pad today">{WX[wx.weather]}</span>{wx.equator ? <> · <span data-tip="Near the equator: a small boost">⊕</span></> : null}</small>
      {ORBITS.map((o) => {
        const r = pr.orbits[o], done = mastered(p, o), rel = reliability(p, o), today = launchChance(s, p, o);
        const locked = !done && o !== next;
        return (
          <div key={o} className={'orow' + (done ? ' done' : locked ? ' locked' : '')}>
            <span className="oname">{done ? '✓' : locked ? '🔒' : '◌'} {ORBIT_NAME[o]}</span>
            <span className="relbar" data-tip={`Rocket reliability ${pctOf(rel)} · today ${pctOf(today)}`}><i style={{ width: pctOf(rel) }} /><em style={{ left: pctOf(today) }} /></span>
            <Odds s={s} p={p} o={o} bold />
            <span className="muted tally" data-tip="Successful / all flights (tests and launches)">{r ? `${r.testOk + r.launchOk}/${r.tests + r.launches}` : '0/0'}</span>
          </div>
        );
      })}
      {next && (
        <div className="row" style={{ gap: 6, fontSize: 13 }}>
          <button className={'small' + (canAfford(TEST_LAUNCH_COST[next], p.res) ? '' : ' cantpay')} disabled={!buying || pr.testTurn === s.turn} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [pr.testTurn === s.turn, 'Already tested this turn'])}
            data-tip={`Test flight to ${ORBIT_NAME[next]}: ${TESTS_TO_MASTER[next] - (pr.orbits[next]?.testOk ?? 0)} more success(es) to master it. One a turn.`}
            onClick={() => act({ t: 'testLaunch', orbit: next })}>🧪 {'Test flight'} <Odds s={s} p={p} o={next} /></button>
          <Cost c={TEST_LAUNCH_COST[next]} have={p.res} />
        </div>
      )}
    </div>
  );
}
