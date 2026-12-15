import { createPortal } from 'react-dom';
import { controlSummary, type Domain } from '../shared/engine/control';
// Hard-power dashboard: compares nations on economy, population, science and defence.
// Fair intelligence: the map (cities, resource sources), technology and satellites in orbit are public;
// other nations' forces count only where you can see them (fog of war), marked "≥ seen".
import { useEffect } from 'react';
import { TECH_MAX, TECH_TRACKS, UNITS, tileYield } from '../shared/data';
import { TILES } from '../shared/map';
import type { GameState, UnitType } from '../shared/types';
import { contested } from '../shared/engine/helpers';
import { VALUE } from '../shared/bot/personality';
import { Icon, type IconName } from './ui-icons';
import { Bars, CityMap, Donut, ShareBar, Lines, Radar, powerHistory } from './charts';

const LAND: UnitType[] = ['infantry', 'mech', 'tank', 'artillery', 'general'];
const AIRDEF: UnitType[] = ['sam', 'aaa'];
const PEOPLE_PER_CITY_M = 1.2; // people per city, in millions (a city stands for a metro area)

export interface NationPower {
  id: string; name: string; color: string; me: boolean; capital: string;
  cities: number; pop: number;
  income: { dev: number; grain: number; iron: number; oil: number; uranium: number };
  tech: number; techMax: number; space: boolean; enrich: boolean; science: number;
  land: number; sea: number; air: number; airdef: number; missiles: number; satellites: number;
  military: number; // weighted strength of known forces
  fogged: boolean;  // forces counted only where seen
  index: number;    // 0-100 composite
  parts: [number, number, number, number]; // economy, military, population, science, each 0-100 of the strongest
}

export function nationPower(s: GameState, me: string): NationPower[] {
  const out: NationPower[] = [];
  const techMax = TECH_TRACKS.reduce((a, k) => a + TECH_MAX[k], 0);
  for (const p of s.players) {
    if (p.isIndependent || !p.alive) continue;
    const inc = { dev: 0, grain: 0, iron: 0, oil: 0, uranium: 0 };
    let cities = 0;
    for (let t = 0; t < s.tiles.length; t++) {
      const ts = s.tiles[t], n = ts.cities[p.id] ?? 0;
      if (!n) continue;
      cities += n;
      if (contested(s, t)) continue;
      const T = TILES[t];
      inc.dev += n * 2;
      inc.grain += tileYield(T.deposit, T.richness, ts.sources.grain, 'grain');
      inc.iron += tileYield(T.deposit, T.richness, ts.sources.iron, 'iron');
      inc.oil += tileYield(T.deposit, T.richness, ts.sources.oil, 'oil');
      inc.uranium += ts.enrichment;
    }
    const units = Object.values(s.units).filter((u) => u.owner === p.id);
    const count = (f: (t: UnitType) => boolean) => units.filter((u) => f(u.type)).length;
    const tech = TECH_TRACKS.reduce((a, k) => a + (p.tech?.[k] ?? 0), 0);
    const missiles = Object.values(s.nukes).filter((n) => n.owner === p.id).length;
    const satellites = (s.satellites ?? []).filter((x) => x.owner === p.id).length;
    out.push({
      id: p.id, name: p.name, color: p.color, me: p.id === me,
      capital: p.capitalTile !== null ? TILES[p.capitalTile].name : '—',
      cities, pop: Math.round(cities * PEOPLE_PER_CITY_M), income: inc,
      tech, techMax, space: !!(p.hasSpace || p.space?.unlocked.length), enrich: p.hasEnrichTech,
      science: tech + (p.space?.unlocked.length ?? (p.hasSpace ? 2 : 0)) + (p.hasEnrichTech ? 2 : 0),
      land: count((t) => LAND.includes(t)), sea: count((t) => UNITS[t].domain === 'sea'), air: count((t) => UNITS[t].domain === 'air'),
      airdef: count((t) => AIRDEF.includes(t)), missiles, satellites,
      military: units.reduce((a, u) => a + VALUE[u.type], 0) + missiles * 6 + satellites * 3,
      fogged: p.id !== me, index: 0, parts: [0, 0, 0, 0],
    });
  }
  const max = (f: (n: NationPower) => number) => Math.max(1, ...out.map(f));
  const mE = max((n) => n.income.dev + n.income.grain + n.income.iron + n.income.oil), mP = max((n) => n.pop), mS = max((n) => n.science), mM = max((n) => n.military);
  for (const n of out) {
    n.parts = [100 * (n.income.dev + n.income.grain + n.income.iron + n.income.oil) / mE, 100 * n.military / mM, 100 * n.pop / mP, 100 * n.science / mS];
    n.index = Math.round(0.35 * n.parts[0] + 0.35 * n.parts[1] + 0.15 * n.parts[2] + 0.15 * n.parts[3]);
  }
  return out.sort((a, b) => b.index - a.index);
}

interface Row { icon: IconName; label: string; tip: string; get: (n: NationPower) => number; fog?: boolean; fmt?: (n: NationPower) => string }
const GROUPS: { title: string; icon: IconName; rows: Row[] }[] = [
  { title: 'Economy', icon: 'dev', rows: [
    { icon: 'dev', label: 'Development / turn', tip: '2 per city on territory that is not contested. Pays for everything.', get: (n) => n.income.dev },
    { icon: 'grain', label: 'Grain / turn', tip: 'From grain sources in city territory.', get: (n) => n.income.grain },
    { icon: 'iron', label: 'Iron / turn', tip: 'From iron sources in city territory.', get: (n) => n.income.iron },
    { icon: 'oil', label: 'Oil / turn', tip: 'From oil sources in city territory. Fuels aircraft, armour and moves.', get: (n) => n.income.oil },
    { icon: 'uranium', label: 'Uranium / turn', tip: 'From enrichment facilities.', get: (n) => n.income.uranium },
  ] },
  { title: 'Population', icon: 'people', rows: [
    { icon: 'city', label: 'Cities', tip: 'Every city on the map. Cities are public knowledge.', get: (n) => n.cities },
    { icon: 'people', label: 'Population (M)', tip: `About ${PEOPLE_PER_CITY_M} million people per city.`, get: (n) => n.pop },
  ] },
  { title: 'Science & technology', icon: 'science', rows: [
    { icon: 'airdef', label: 'Air-war tech', tip: 'Radar, SAM, avionics, jamming and stealth levels combined.', get: (n) => n.tech, fmt: (n) => `${n.tech}/${n.techMax}` },
    { icon: 'satellite', label: 'Space launch', tip: 'Can launch satellites and anti-satellite missiles.', get: (n) => (n.space ? 1 : 0), fmt: (n) => (n.space ? '✓' : '—') },
    { icon: 'uranium', label: 'Enrichment', tip: 'Can build enrichment facilities (the road to nuclear weapons).', get: (n) => (n.enrich ? 1 : 0), fmt: (n) => (n.enrich ? '✓' : '—') },
  ] },
  { title: 'Defence', icon: 'shield', rows: [
    { icon: 'land', label: 'Land forces', tip: 'Infantry, mechanized, tanks, artillery, generals.', get: (n) => n.land, fog: true },
    { icon: 'sea', label: 'Navy', tip: 'All warships, submarines and transports.', get: (n) => n.sea, fog: true },
    { icon: 'air', label: 'Air force', tip: 'Fighters and bombers.', get: (n) => n.air, fog: true },
    { icon: 'airdef', label: 'Air defence', tip: 'SAM batteries and anti-air guns.', get: (n) => n.airdef, fog: true },
    { icon: 'missile', label: 'Missiles', tip: 'Nuclear missiles (MRBM / ICBM) in silos you can see.', get: (n) => n.missiles, fog: true },
    { icon: 'satellite', label: 'Satellites', tip: 'Satellites in orbit. Everyone can track what is in orbit.', get: (n) => n.satellites },
  ] },
];

export function PowerPanel({ s, me, onClose }: { s: GameState; me: string; onClose: () => void }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const ns = nationPower(s, me);
  const fogTip = 'Only forces you can see: your territory and units, battles, and your satellites. The real number may be higher.';
  // portal: the top bar is frosted glass (backdrop-filter), which would trap a fixed overlay inside it
  return createPortal(
    <div className="modal-back power-back" onClick={onClose}>
      <div className="modal power" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Hard power">
        <div className="power-head">
          <h2><Icon n="power" size={20} /> Hard power</h2>
          <span className="muted" data-tip={fogTip}><Icon n="eye" /> Foreign forces: only what you can see</span>
          <div className="grow" />
          <button className="small" onClick={onClose}>Close ✕</button>
        </div>
        <PowerCharts s={s} ns={ns} onClose={onClose} />
        <details className="power-details"><summary><Icon n="log" /> Details</summary>
        <div className="power-scroll"><table className="power-table">
          <thead><tr><th />{ns.map((n) => <th key={n.id} style={{ color: n.color }}>{n.name}</th>)}</tr></thead>
          {GROUPS.map((g) => (
            <tbody key={g.title}>
              <tr className="grp"><td colSpan={ns.length + 1}><Icon n={g.icon} /> {g.title}</td></tr>
              {g.rows.map((r) => {
                const top = Math.max(1, ...ns.map(r.get));
                return (
                  <tr key={r.label}>
                    <td className="lbl" data-tip={r.tip}><Icon n={r.icon} /> {r.label}</td>
                    {ns.map((n) => {
                      const v = r.get(n), fog = r.fog && n.fogged;
                      return (
                        <td key={n.id} data-tip={fog ? fogTip : undefined}>
                          <div className="cell"><span className="v">{fog ? (v > 0 ? `≥${v}` : '?') : r.fmt ? r.fmt(n) : v}{fog && <Icon n="eye" size={11} style={{ opacity: 0.6, marginLeft: 3 }} />}</span>
                            <span className="bar"><i style={{ width: `${(100 * v) / top}%`, background: n.color, opacity: fog ? 0.55 : 1 }} /></span></div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table></div></details>
      </div>
    </div>, document.body,
  );
}

const sl = (n: NationPower, v: number) => ({ id: n.id, label: n.name, value: v, color: n.color, me: n.me });

function PowerCharts({ s, ns, onClose }: { s: GameState; ns: NationPower[]; onClose: () => void }) {
  const me = ns.find((n) => n.me);
  const hist = powerHistory(s.id);
  const gdp = (n: NationPower) => n.income.dev + n.income.grain + n.income.iron + n.income.oil;
  return (
    <div className="power-viz">
      <div className="viz-card">
        <h4><Icon n="power" /> Power share</h4>
        <Donut data={ns.map((n) => sl(n, n.index))} center={me && <><b>#{ns.indexOf(me) + 1}</b><small>{me.index}</small></>} />
        <Bars data={ns.map((n) => sl(n, n.index))} max={100} />
      </div>
      <div className="viz-card">
        <h4><Icon n="shield" /> Profile</h4>
        <Radar axes={['💰', '⚔️', '👥', '🔬']} series={ns.map((n) => ({ id: n.id, label: n.name, color: n.color, vals: n.parts, me: n.me }))} />
        <div className="viz-legend">{ns.map((n) => <span key={n.id} className={n.me ? 'me' : ''}><i style={{ background: n.color }} />{n.name}</span>)}</div>
      </div>
      <div className="viz-card wide">
        <h4><Icon n="dev" /> Power over time</h4>
        <Lines firstTurn={hist.first} series={ns.map((n) => ({ id: n.id, label: n.name, color: n.color, me: n.me, pts: hist.byNation(n.id) }))} />
      </div>
      <div className="viz-card">
        <h4><Icon n="dev" /> Output / turn</h4>
        <Bars data={[...ns].sort((x, y) => gdp(y) - gdp(x)).map((n) => sl(n, gdp(n)))} />
      </div>
      <div className="viz-card">
        <h4><Icon n="battle" /> Forces <Icon n="eye" size={12} style={{ opacity: 0.6 }} /></h4>
        <Bars data={[...ns].sort((x, y) => y.military - x.military).map((n) => sl(n, n.military))} />
      </div>
      <ControlCard s={s} ns={ns} domain="air" onClose={onClose} />
      <ControlCard s={s} ns={ns} domain="sea" onClose={onClose} />
      <div className="viz-card wide">
        <h4><Icon n="city" /> Cities</h4>
        <CityMap s={s} />
        <Donut size={96} data={ns.map((n) => sl(n, n.cities))} center={<b>{ns.reduce((a, n) => a + n.cities, 0)}</b>} unit=" 🏙" />
      </div>
    </div>
  );
}

/** Air or sea control: share of the map each side holds, power in the domain, and the hottest contested spots. */
function ControlCard({ s, ns, domain, onClose }: { s: GameState; ns: NationPower[]; domain: Domain; onClose: () => void }) {
  const sum = controlSummary(s, domain);
  const free = sum.scope - sum.contested - Object.values(sum.held).reduce((a, x) => a + x, 0);
  const others = s.players.filter((p) => !ns.some((n) => n.id === p.id));
  const parts = [
    ...ns.map((n) => ({ id: n.id, label: n.name, value: sum.held[n.id] ?? 0, color: n.color, me: n.me })),
    ...others.map((p) => ({ id: p.id, label: p.name, value: sum.held[p.id] ?? 0, color: p.color })),
    { id: 'contested', label: 'Contested', value: sum.contested, color: '#ef4444', hatch: true },
    { id: 'free', label: 'Nobody', value: free, color: 'rgba(148,163,184,.25)' },
  ];
  return (
    <div className="viz-card">
      <h4>{domain === 'air' ? '✈' : '⚓'} {domain === 'air' ? 'Air control' : 'Sea control'} <Icon n="eye" size={12} style={{ opacity: 0.6 }} /></h4>
      <ShareBar parts={parts} total={sum.scope} />
      <Bars data={[...ns].sort((x, y) => (sum.total[y.id] ?? 0) - (sum.total[x.id] ?? 0)).map((n) => sl(n, Math.round(sum.total[n.id] ?? 0)))} />
      {sum.hot.length > 0 && <div className="hotspots">
        <span className="muted">🔥 {'Contested'}:</span>
        {sum.hot.map((t) => <button key={t} className="small" onClick={() => { window.dispatchEvent(new CustomEvent('annex:mapmode', { detail: domain })); window.dispatchEvent(new CustomEvent('annex:select', { detail: t })); onClose(); }}>{TILES[t].name}</button>)}
      </div>}
      <button className="small" onClick={() => { window.dispatchEvent(new CustomEvent('annex:mapmode', { detail: domain })); onClose(); }}>🗺 {'Show on the map'}</button>
    </div>
  );
}
