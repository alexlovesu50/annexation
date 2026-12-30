import { createPortal } from 'react-dom';
import { controlSummary, type Domain } from '../shared/engine/control';
// Hard-power dashboard: compares nations on economy, population, science and defence.
// Fair intelligence: the map (cities, resource sources), technology and satellites in orbit are public;
// other nations' forces count only where you can see them (fog of war), marked "≥ seen".
import { useEffect, useState } from 'react';
import { territoriesOf } from './CityValue';
import { TECH_MAX, TECH_TRACKS, UNITS, tileYield } from '../shared/data';
import { TILES } from '../shared/map';
import type { GameState, UnitType } from '../shared/types';
import { contested } from '../shared/engine/helpers';
import { allied } from '../shared/engine/worldrules';
import { VALUE } from '../shared/bot/personality';
import { Icon, type IconName } from './ui-icons';
import { Bars, CityMap, Donut, ShareBar, Lines, Radar, powerHistory } from './charts';

const LAND: UnitType[] = ['infantry', 'mech', 'tank', 'artillery', 'general'];
const AIRDEF: UnitType[] = ['sam', 'aaa'];
const PEOPLE_PER_CITY_M = 1.2; // people per city, in millions (a city stands for a metro area)

export interface NationPower {
  id: string; name: string; color: string; me: boolean; capital: string;
  cities: number; pop: number; old: number | null; foreign: number | null; growth: number | null; // pop in millions; shares 0-1; growth % a year
  income: { dev: number; grain: number; iron: number; oil: number; uranium: number };
  tech: number; techMax: number; space: boolean; enrich: boolean; science: number;
  land: number; sea: number; air: number; airdef: number; missiles: number; satellites: number;
  military: number; // weighted strength of known forces
  fogged: boolean;  // forces counted only where seen
  index: number;    // 0-100 composite
  parts: [number, number, number, number]; // economy, military, population, science, each 0-100 of the strongest
}

/** Population change over the last year (4 turns), in % — or over what history there is. */
function growthOf(h?: { turn: number; pop: number }[]) {
  if (!h || h.length < 2) return null;
  const a = h[Math.max(0, h.length - 5)], b = h[h.length - 1];
  const turns = b.turn - a.turn;
  return turns > 0 && a.pop > 0 ? Math.round(((b.pop / a.pop) ** (4 / turns) - 1) * 1000) / 10 : null;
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
      cities, pop: Math.round((p.soc?.pop ?? cities * PEOPLE_PER_CITY_M) * 10) / 10, income: inc,
      old: p.soc ? p.soc.old : null, foreign: p.soc ? p.soc.foreign : null, growth: growthOf(p.soc?.hist),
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
    { icon: 'dev', label: 'Money / turn', tip: '2 per city on territory that is not contested, at the usual tax rates. Pays for everything.', get: (n) => n.income.dev },
    { icon: 'grain', label: 'Grain / turn', tip: 'From grain sources in city territory.', get: (n) => n.income.grain },
    { icon: 'iron', label: 'Iron / turn', tip: 'From iron sources in city territory.', get: (n) => n.income.iron },
    { icon: 'oil', label: 'Oil / turn', tip: 'From oil sources in city territory. Fuels aircraft, armour and moves.', get: (n) => n.income.oil },
    { icon: 'uranium', label: 'Uranium / turn', tip: 'From enrichment facilities.', get: (n) => n.income.uranium },
  ] },
  { title: 'Population', icon: 'people', rows: [
    { icon: 'city', label: 'Cities', tip: 'Every city on the map. Cities are public knowledge.', get: (n) => n.cities },
    { icon: 'people', label: 'Population (M)', tip: 'People living in the nation, in millions.', get: (n) => n.pop },
    { icon: 'people', label: 'Growth / year', tip: 'Births, deaths and migration over the last year.', get: (n) => n.growth ?? 0, fmt: (n) => (n.growth === null ? '—' : `${n.growth > 0 ? '+' : ''}${n.growth}%`) },
    { icon: 'people', label: 'Aged 65+', tip: 'Older people work less and cost more in pensions and care.', get: (n) => Math.round((n.old ?? 0) * 100), fmt: (n) => (n.old === null ? '—' : `${Math.round(n.old * 100)}%`) },
    { icon: 'people', label: 'Born abroad', tip: 'Share of the people who immigrated.', get: (n) => Math.round((n.foreign ?? 0) * 100), fmt: (n) => (n.foreign === null ? '—' : `${Math.round(n.foreign * 100)}%`) },
  ] },
  { title: 'Science & technology', icon: 'science', rows: [
    { icon: 'airdef', label: 'Air and air-defense tech', tip: 'Radar, SAM, avionics, jamming and stealth levels combined.', get: (n) => n.tech, fmt: (n) => `${n.tech}/${n.techMax}` },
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
          <h2><Icon n="rank" size={20} /> Power</h2>
          <span className="muted" data-tip={fogTip}><Icon n="eye" /> Foreign forces: only what you can see</span>
          <div className="grow" />
          <button className="small" onClick={onClose}>Close ✕</button>
        </div>
        <PowerCharts s={s} ns={ns} onClose={onClose} />
        <details className="power-details"><summary><Icon n="log" /> Details</summary>
        <div className="power-scroll"><table className="power-table">
          <thead><tr><th />{ns.map((n) => <th key={n.id} style={{ color: `color-mix(in srgb, ${n.color} 55%, #fff)` }}>{n.name}</th>)}</tr></thead>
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
        <h4><Icon n="rank" /> Power share</h4>
        <Donut data={ns.map((n) => sl(n, n.index))} center={me && <><b>#{ns.indexOf(me) + 1}</b><small>{me.index}</small></>} />
        <Bars data={ns.map((n) => sl(n, n.index))} max={100} />
      </div>
      <div className="viz-card">
        <h4><Icon n="shield" /> Profile</h4>
        <Radar axes={['💰', '⚔️', '👥', '🔬']} series={ns.map((n) => ({ id: n.id, label: n.name, color: n.color, vals: n.parts, me: n.me }))} />
        <div className="viz-legend">{ns.map((n) => <span key={n.id} className={n.me ? 'me' : ''}><i style={{ background: n.color }} />{n.name}</span>)}</div>
      </div>
      <div className="viz-card wide">
        <h4><Icon n="chart" /> Power over time</h4>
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
      <div className="viz-card">
        <h4><Icon n="people" /> {'Population'}</h4>
        <Bars data={[...ns].sort((x, y) => y.pop - x.pop).map((n) => sl(n, n.pop))} unit="M" />
        <div className="popstats">
          {ns.map((n) => <span key={n.id} className={n.me ? 'me' : ''}><i style={{ background: n.color }} /><b data-notr>{n.name}</b>
            <span className="ps-chips">
              <small className="ps-chip" data-tip="How much the population grew over the last year (births, deaths, migration).">{'Growth'} <b data-notr className={n.growth !== null && n.growth < 0 ? 'neg' : ''}>{n.growth === null ? '—' : `${n.growth > 0 ? '+' : ''}${n.growth}%`}</b></small>
              <small className="ps-chip" data-tip="Share of people aged 65 or older: they work less and cost more in pensions and care.">{'Elderly'} <b data-notr>{n.old === null ? '—' : Math.round(n.old * 100) + '%'}</b></small>
              <small className="ps-chip" data-tip="Share of people who immigrated from abroad.">{'Immigrants'} <b data-notr>{n.foreign === null ? '—' : Math.round(n.foreign * 100) + '%'}</b></small>
            </span></span>)}
          <small className="muted">{'Growth = population change over the last year · Elderly = aged 65+ · Immigrants = born abroad. — means not known (no intelligence).'}</small>
        </div>
        <PopHow s={s} me={ns.find((n) => n.me)?.id} />
      </div>
      <ControlCard s={s} ns={ns} domain="air" onClose={onClose} />
      <ControlCard s={s} ns={ns} domain="sea" onClose={onClose} />
      <div className="viz-card wide">
        <h4><Icon n="city" /> Cities</h4>
        <CityMap s={s} />
        <Donut size={96} data={ns.map((n) => sl(n, n.cities))} center={<b>{ns.reduce((a, n) => a + n.cities, 0)}</b>} unit=" 🏙" />
      </div>
      {me && <CityRanking s={s} me={me.id} onClose={onClose} />}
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
  ];
  const held = sum.scope - free;   // the bar splits only the space someone holds or fights over
  const pctOf = (x: number) => (sum.scope ? Math.round((100 * x) / sum.scope) : 0);
  return (
    <div className="viz-card">
      <h4><Icon n={domain} /> {domain === 'air' ? 'Air control' : 'Sea control'} <Icon n="eye" size={12} style={{ opacity: 0.6 }} /></h4>
      {held > 0 ? <ShareBar parts={parts} total={held} /> : <small className="muted">{'Nobody controls any of it yet.'}</small>}
      <small className="muted ctl-note" data-tip="The bar above splits only the space someone controls or contests. The rest has no forces strong enough to hold it.">{'Held or contested'}: <b data-notr>{pctOf(held)}%</b> · {'Nobody'}: <span data-notr>{pctOf(free)}%</span></small>
      <Bars data={[...ns].sort((x, y) => (sum.total[y.id] ?? 0) - (sum.total[x.id] ?? 0)).map((n) => sl(n, Math.round(sum.total[n.id] ?? 0)))} />
      {sum.hot.length > 0 && <div className="hotspots">
        <span className="muted">🔥 {'Contested'}:</span>
        {sum.hot.map((t) => <button key={t} className="small" data-tip={Object.entries(sum.map[t].power).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).map(([o]) => s.players.find((x) => x.id === o)?.name ?? o).join(' vs ')} onClick={() => { window.dispatchEvent(new CustomEvent('annex:mapmode', { detail: domain })); window.dispatchEvent(new CustomEvent('annex:select', { detail: t })); onClose(); }}><span>{TILES[t].name}</span> <span className="cr-own">{Object.entries(sum.map[t].power).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([o]) => <i key={o} style={{ background: s.players.find((x) => x.id === o)?.color ?? '#888' }} />)}</span></button>)}
      </div>}
      <button className="small" onClick={() => { window.dispatchEvent(new CustomEvent('annex:mapmode', { detail: domain })); onClose(); }}>🗺 {'Show on the map'}</button>
    </div>
  );
}

/** How population grows, with your own numbers where they matter. */
function PopHow({ s, me }: { s: GameState; me?: string }) {
  const p = s.players.find((x) => x.id === me);
  const q = p?.soc;
  const perCity = q ? q.pop / (s.tiles.reduce((a, t) => a + (t.cities[p!.id] ?? 0), 0) + 3) : null;
  return (
    <details className="pophow">
      <summary>{'How population grows'}</summary>
      <ul>
        <li><b>{'More cities'}</b> <span className="muted">{'Each new city (bought or captured) brings people; a lost city takes them away.'}</span>{perCity !== null && <> <small className="popgain" data-notr>+{perCity.toFixed(2)}M</small></>}</li>
        <li><b>{'Births'}</b> <span className="muted">{'Higher with stability and food, lower as the people age. A left government adds a little.'}</span>{q && <> <small className="muted" data-notr>{q.births}‰</small></>}</li>
        <li><b>{'Immigration'}</b> <span className="muted">{'Open borders (Society tab) draw people from nations where life is worse; war and hunger send refugees.'}</span>{q && q.migrants !== undefined && <> <small className="muted" data-notr>{q.migrants >= 0 ? '+' : ''}{q.migrants}M</small></>}</li>
        <li><b>{'Health'}</b> <span className="muted">{'Epidemics raise deaths; vaccines research limits them.'}</span></li>
      </ul>
    </details>
  );
}

type SortKey = 'output' | 'pop' | 'forces' | 'threat';
/** Your territories ranked by output, people, troops gathered there, or visible enemy strength nearby. */
function ScopeSwitch({ world, setWorld }: { world: boolean; setWorld: (w: boolean) => void }) {
  return <div className="cr-scope">
    <button className={'small' + (!world ? ' on' : '')} onClick={() => setWorld(false)}>{'Mine'}</button>
    <button className={'small' + (world ? ' on' : '')} onClick={() => setWorld(true)}>{'World'}</button>
  </div>;
}

/** Every nation's city territories in one table (shared territories show once per holder). */
function WorldCityRanking({ s, me, onClose, setWorld }: { s: GameState; me: string; onClose: () => void; setWorld: (w: boolean) => void }) {
  const [by, setBy] = useState<'output' | 'pop' | 'forces'>('output');
  const [all, setAll] = useState(false);
  const units = Object.values(s.units);
  const rows = s.players.filter((x) => x.alive && !x.isIndependent).flatMap((pl) => territoriesOf(s, pl).map((r) => ({
    ...r, owner: pl, forces: units.filter((u) => u.tile === r.tile && u.owner === pl.id).length,
  })));
  const val = (r: typeof rows[number]) => by === 'output' ? r.out.score : by === 'pop' ? r.pop : r.forces;
  rows.sort((a, b) => val(b) - val(a) || b.out.score - a.out.score);
  const myBest = rows.findIndex((r) => r.owner.id === me);
  const shown = all ? rows : rows.slice(0, 12);
  const maxOut = Math.max(1, ...rows.map((r) => r.out.score));
  const head = (k: typeof by, label: string, tip: string) => <th className={'sortable' + (by === k ? ' on' : '')} data-tip={tip} onClick={() => setBy(k)}>{label}{by === k ? ' ▾' : ''}</th>;
  const go = (t: number) => { window.dispatchEvent(new CustomEvent('annex:select', { detail: t })); onClose(); };
  return (
    <div className="viz-card wide cityrank">
      <div className="row cr-top"><h4 className="grow"><Icon n="city" /> {'World cities ranked'}</h4><ScopeSwitch world setWorld={setWorld} /></div>
      <small className="muted cr-legend">{'Every nation\'s city territories. Troops count only the units you can see.'}{myBest >= 0 && <> · {'Your best'}: <b data-notr>#{myBest + 1}</b></>}</small>
      <div className="power-scroll"><table className="cr-table">
        <thead><tr><th>#</th><th>{'Territory'}</th><th>{'Nation'}</th>
          {head('output', 'Output', 'Money plus resources each turn (resources count half)')}
          {head('pop', 'Population', 'People living there, in millions')}
          {head('forces', 'Troops', 'Units of that nation you can see on this territory')}
        </tr></thead>
        <tbody>{shown.map((r, i) => (
          <tr key={r.owner.id + ':' + r.tile} className={r.owner.id === me ? 'cr-mine' : ''} onClick={() => go(r.tile)} data-tip="Show on the map">
            <td data-notr>{i + 1}</td>
            <td><span className="cr-name">{r.capital ? '★ ' : ''}<span>{TILES[r.tile].name}</span></span></td>
            <td><span className="cr-own"><i style={{ background: r.owner.color }} /></span><span data-notr>{r.owner.name}</span></td>
            <td data-notr><span className="cr-bar"><i style={{ width: `${(100 * r.out.score) / maxOut}%`, background: r.owner.color }} /></span>{Math.round(r.out.score * 10) / 10}</td>
            <td data-notr>{r.pop >= 1 ? r.pop.toFixed(1) : r.pop.toFixed(2)}M</td>
            <td className={r.forces ? '' : 'muted'} data-notr>{r.forces || '—'}</td>
          </tr>))}
        </tbody>
      </table></div>
      {rows.length > 12 && <button className="small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : 'Show all'}</button>}
    </div>
  );
}

function CityRanking({ s, me, onClose }: { s: GameState; me: string; onClose: () => void }) {
  const [by, setBy] = useState<SortKey>('output');
  const [all, setAll] = useState(false);
  const [world, setWorld] = useState(false);
  const p = s.players.find((x) => x.id === me);
  if (!p) return null;
  if (world) return <WorldCityRanking s={s} me={me} onClose={onClose} setWorld={setWorld} />;
  // what you can see: foreign units are only in your state where your intelligence reaches them
  const color = (o: string) => s.players.find((x) => x.id === o)?.color ?? '#888';
  const pname = (o: string) => s.players.find((x) => x.id === o)?.name ?? o;
  const units = Object.values(s.units);
  const rows = territoriesOf(s, p).map((r) => {
    const mine = units.filter((u) => u.tile === r.tile && u.owner === me);
    const forces = { n: mine.length, w: mine.reduce((a, u) => a + VALUE[u.type], 0) };
    // non-allied foreign units on this territory or next to it, by nation
    const zone = new Set([r.tile, ...TILES[r.tile].neighbors]);
    const by = new Map<string, { n: number; w: number }>();
    for (const u of units) if (zone.has(u.tile) && u.owner !== me && !allied(s, u.owner, me)) {
      const e = by.get(u.owner) ?? { n: 0, w: 0 }; e.n++; e.w += VALUE[u.type]; by.set(u.owner, e);
    }
    const nations = [...by.entries()].sort((a, b) => b[1].w - a[1].w);
    const w = nations.reduce((a, [, e]) => a + e.w, 0);
    const level = !w ? 0 : w <= forces.w * 0.5 ? 1 : w <= forces.w ? 2 : 3;
    const owners = Object.entries(s.tiles[r.tile].cities).filter(([, n]) => (n ?? 0) > 0).map(([o]) => o).sort((a, b) => (a === me ? -1 : b === me ? 1 : 0));
    return { ...r, forces, near: { w, nations, level }, owners };
  });
  const val = (r: typeof rows[number]) => by === 'output' ? r.out.score : by === 'pop' ? r.pop : by === 'forces' ? r.forces.w : r.near.level * 1000 + r.near.w - r.forces.w;
  rows.sort((a, b) => val(b) - val(a) || b.out.score - a.out.score);
  const shown = all ? rows : rows.slice(0, 8);
  const maxOut = Math.max(1, ...rows.map((r) => r.out.score));
  const head = (k: SortKey, label: string, tip: string) => <th className={'sortable' + (by === k ? ' on' : '')} data-tip={tip} onClick={() => setBy(k)}>{label}{by === k ? ' ▾' : ''}</th>;
  const go = (t: number) => { window.dispatchEvent(new CustomEvent('annex:select', { detail: t })); onClose(); };
  return (
    <div className="viz-card wide cityrank">
      <div className="row cr-top"><h4 className="grow"><Icon n="city" /> {'Your cities ranked'}</h4><ScopeSwitch world={false} setWorld={setWorld} /></div>
      <small className="muted cr-legend"><span className="cr-own"><i style={{ background: color(me) }} /></span>{'Coloured dots show whose cities are in the territory. Threat: foreign forces nearby (by nation, unit count), against your troops there.'}</small>
      <div className="power-scroll"><table className="cr-table">
        <thead><tr><th>#</th><th>{'Territory'}</th>
          {head('output', 'Output', 'Money plus resources each turn (resources count half)')}
          {head('pop', 'Population', 'People living there, in millions')}
          {head('forces', 'Troops', 'How many of your units are on this territory')}
          {head('threat', 'Threat', 'Non-allied foreign forces you can see on or next to this territory, compared with your troops there')}
        </tr></thead>
        <tbody>{shown.map((r, i) => (
          <tr key={r.tile} onClick={() => go(r.tile)} data-tip="Show on the map">
            <td data-notr>{i + 1}</td>
            <td><span className="cr-own" data-tip={r.owners.map(pname).join(' · ')}>{r.owners.map((o) => <i key={o} style={{ background: color(o) }} />)}</span><span className="cr-name">{r.capital ? '★ ' : ''}<span>{TILES[r.tile].name}</span></span> <small className={'cr-tier ' + r.tier.toLowerCase()}>{r.tier}</small></td>
            <td data-notr><span className="cr-bar"><i style={{ width: `${(100 * r.out.score) / maxOut}%` }} /></span>{Math.round(r.out.score * 10) / 10} <small className="muted">{Math.round(r.share * 100)}%</small></td>
            <td data-notr>{r.pop >= 1 ? r.pop.toFixed(1) : r.pop.toFixed(2)}M</td>
            <td className={r.forces.n === 0 ? 'muted' : ''}>{r.forces.n ? <><span data-notr>{r.forces.n}</span> {'units'}</> : <span data-notr>—</span>}</td>
            <td>{r.near.level === 0 ? <span className="muted" data-notr>—</span> : <span className="cr-threat">
              <small className={'cr-lv lv' + r.near.level}>{['', 'Low', 'Watch', 'Danger'][r.near.level]}</small>
              {r.near.nations.map(([o, e]) => <span key={o} className="cr-foe" data-tip={pname(o) + ' · ' + e.n}><i style={{ background: color(o) }} /><span data-notr>{e.n}</span></span>)}
            </span>}</td>
          </tr>))}
        </tbody>
      </table></div>
      {rows.length > 8 && <button className="small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : 'Show all'}</button>}
    </div>
  );
}
