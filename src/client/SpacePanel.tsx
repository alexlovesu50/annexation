// Space (§8): research, launch and aim satellites, fire anti-satellite missiles.
import { ASAT_COST, ASAT_PK, ASAT_RANGE, MAX_SATELLITES, SAT_COST, SPACE_TECH_COST } from '../shared/data';
import { TILES, hexDistance } from '../shared/map';
import { leoGround, nearestTile, orbitClock, satCoverage } from '../shared/engine/space';
import type { GameState, Player, Satellite } from '../shared/types';
import { Cost, canAfford } from './help';
import { act } from './net';
import { Icon } from './ui-icons';

export const SPACE_HELP = {
  tech: 'Space Launch lets you put satellites in orbit and fire anti-satellite missiles.',
  geo: 'Geostationary satellite: hangs over one territory and watches it and its neighbours every phase. Lifts the fog there, forecasts next turn\'s weather, and halves the weather\'s effect on your troops\' sight in battles there. Can be re-aimed once per turn. Out of reach of anti-satellite missiles.',
  leo: 'Low-orbit satellite: sweeps the globe, over a different area every phase. Where it passes it lifts the fog, forecasts the weather, halves the weather\'s effect on sight, and in a battle spots enemy units in the open for your side. Can be shot down.',
  asat: `Anti-satellite missile: fired from one of your territories at an enemy low-orbit satellite passing within ${ASAT_RANGE} territories. Hits ${Math.round(ASAT_PK * 100)}% of the time.`,
};

const where = (s: GameState, sat: Satellite) => {
  const c = satCoverage(s, sat)[0];
  return c === undefined ? 'over the ocean' : `over ${TILES[c].name}`;
};

/** Command-panel section in the purchase phase: research, launches, your satellites. */
export function SpaceSection({ s, p }: { s: GameState; p: Player }) {
  const mine = (s.satellites ?? []).filter((x) => x.owner === p.id);
  const others = (s.satellites ?? []).filter((x) => x.owner !== p.id);
  const name = (id: string) => s.players.find((x) => x.id === id)?.name ?? id;
  return (
    <div className="section">
      <h3><Icon n="satellite" size={14} />Space <span className="muted" style={{ textTransform: 'none', fontWeight: 400 }} data-tip={SPACE_HELP.tech}>ⓘ</span></h3>
      {!p.hasSpace
        ? <div className="row"><button onClick={() => act({ t: 'researchSpace' })} data-tip={SPACE_HELP.tech}>Research Space Launch</button><Cost c={SPACE_TECH_COST} have={p.res} /></div>
        : <>
            <div className="row" style={{ gap: 6, fontSize: 13 }}>
              <button className={'small' + (canAfford(SAT_COST.leo, p.res) ? '' : ' cantpay')} disabled={mine.length >= MAX_SATELLITES} data-tip={SPACE_HELP.leo}
                onClick={() => act({ t: 'launchSatellite', kind: 'leo', tile: p.capitalTile ?? 0 })}>Launch low-orbit</button>
              <Cost c={SAT_COST.leo} have={p.res} />
            </div>
            <small className="muted">Geostationary satellites are aimed at a territory: select one on the map. {mine.length}/{MAX_SATELLITES} in orbit.</small>
          </>}
      {mine.map((x) => <small key={x.id} className="iconline"><Icon n="satellite" size={13} /> {x.kind === 'geo' ? 'Geostationary' : 'Low-orbit'} · {where(s, x)}{x.kind === 'geo' && x.aimedTurn === s.turn ? ' · aimed this turn' : ''}</small>)}
      {others.length > 0 && <small className="muted">Other satellites: {others.map((x) => `${name(x.owner)} ${x.kind === 'geo' ? 'GEO' : 'LEO'} ${where(s, x)}`).join(' · ')}</small>}
    </div>
  );
}

/** Tile-panel section in the purchase phase: aim a geostationary satellite here, or fire at a passing enemy satellite from here. */
export function SpaceTilePanel({ s, p, tile }: { s: GameState; p: Player; tile: number }) {
  if (!p.hasSpace || s.phase !== 'econ_purchase') return null;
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
      {polar ? <small className="muted">Geostationary satellites cannot see the polar regions.</small> : <>
        <div className="row" style={{ gap: 6, fontSize: 13 }}>
          <button className={'small' + (canAfford(SAT_COST.geo, p.res) ? '' : ' cantpay')} disabled={mine.length >= MAX_SATELLITES} data-tip={SPACE_HELP.geo}
            onClick={() => act({ t: 'launchSatellite', kind: 'geo', tile })}>Launch geostationary over {TILES[tile].name}</button>
          <Cost c={SAT_COST.geo} have={p.res} />
        </div>
        {mine.filter((x) => x.kind === 'geo' && x.tile !== tile).map((x) => (
          <button key={x.id} className="small" disabled={x.aimedTurn === s.turn} data-tip="Turn this satellite to watch the selected territory (once per turn)."
            onClick={() => act({ t: 'aimSatellite', satId: x.id, tile })}>Re-aim satellite from {TILES[x.tile ?? 0].name} to here</button>
        ))}
      </>}
      {myCities && targets.map(({ x, d }) => (
        <div key={x.id} className="row" style={{ gap: 6, fontSize: 13 }}>
          <button className="small danger" disabled={d > ASAT_RANGE} data-tip={SPACE_HELP.asat + (d > ASAT_RANGE ? ` It is ${d} territories away now; it moves every phase.` : '')}
            onClick={() => act({ t: 'launchAsat', satId: x.id, from: tile })}>Fire anti-satellite at {name(x.owner)}'s satellite ({d <= ASAT_RANGE ? 'in range' : `${d} away`})</button>
          <Cost c={ASAT_COST} have={p.res} />
        </div>
      ))}
    </div>
  );
}
