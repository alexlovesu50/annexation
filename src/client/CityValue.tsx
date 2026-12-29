import { controlMap, type Domain } from '../shared/engine/control';
// "Is this city worth defending?": a territory's people, money and resources for the nation that
// holds its cities, its share of that nation's income, and how it ranks among the nation's territories.
import { TILES } from '../shared/map';
import { outputShare } from '../shared/engine/blast';
import { tileYield } from '../shared/data';
import { devMultiplier, grainMultiplier, ironMultiplier } from '../shared/engine/finance';
import { taxTake } from '../shared/engine/taxes';
import { worldDevFactor } from '../shared/engine/assembly';
import { money, priceOf } from '../shared/engine/helpers';
import type { GameState, Player } from '../shared/types';
import { Icon } from './ui-icons';
import { t as tr } from './i18n';

export interface Out { dev: number; grain: number; iron: number; oil: number; uranium: number; score: number }

/** What one territory yields its owner per turn (0 when rival cities share it: nobody collects). */
function outputOf(s: GameState, p: Player, tile: number, devK: number): Out {
  const ts = s.tiles[tile], t = TILES[tile], n = ts.cities[p.id] ?? 0;
  const shared = Object.entries(ts.cities).some(([o, c]) => o !== p.id && c > 0);
  if (!n || shared) return { dev: 0, grain: 0, iron: 0, oil: 0, uranium: 0, score: 0 };
  const k = outputShare(s, tile), dev = n * 2 * devK * k;
  const grain = tileYield(t.deposit, t.richness, ts.sources.grain, 'grain') * grainMultiplier(p) * k;
  const iron = tileYield(t.deposit, t.richness, ts.sources.iron, 'iron') * ironMultiplier(p) * k;
  const oil = tileYield(t.deposit, t.richness, ts.sources.oil, 'oil') * k;
  const uranium = ts.enrichment * k;
  // the same yardstick as the economy's real output: resources count half a unit of money, uranium two
  return { dev, grain, iron, oil, uranium, score: dev + (grain + iron + oil) / 2 + uranium * 2 };
}

export interface TerritoryRow { tile: number; cities: number; pop: number; out: Out; share: number; capital: boolean; tier: 'Capital' | 'Vital' | 'Important' | 'Minor' }

/** Every territory where `p` has cities, with its output, people and share of the nation's output. */
export function territoriesOf(s: GameState, p: Player): TerritoryRow[] {
  const devK = devMultiplier(p) * worldDevFactor(s, p) * priceOf(p) * taxTake(p);
  const tiles: number[] = [];
  for (let k = 0; k < s.tiles.length; k++) if ((s.tiles[k].cities[p.id] ?? 0) > 0) tiles.push(k);
  const all = tiles.reduce((a, k) => a + (s.tiles[k].cities[p.id] ?? 0), 0) || 1;
  const rows = tiles.map((tile) => ({ tile, cities: s.tiles[tile].cities[p.id] ?? 0, out: outputOf(s, p, tile, devK) }));
  const total = rows.reduce((a, r) => a + r.out.score, 0) || 1;
  return rows.map((r) => {
    const share = r.out.score / total, capital = p.capitalTile === r.tile;
    const tier = capital ? 'Capital' as const : share >= 0.12 ? 'Vital' as const : share >= 0.06 ? 'Important' as const : 'Minor' as const;
    return { ...r, pop: (p.soc?.pop ?? all * 1.2) * (r.cities / all), share, capital, tier };
  });
}

export function CityValue({ s, me, tile }: { s: GameState; me: string; tile: number }) {
  const ts = s.tiles[tile];
  const holders = Object.entries(ts.cities).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (!holders.length) return null;
  const p = s.players.find((x) => x.id === holders[0][0]);
  if (!p) return null;
  const devK = devMultiplier(p) * worldDevFactor(s, p) * priceOf(p) * taxTake(p);
  const mine: number[] = [];
  for (let k = 0; k < s.tiles.length; k++) if ((s.tiles[k].cities[p.id] ?? 0) > 0) mine.push(k);
  const outs = new Map(mine.map((k) => [k, outputOf(s, p, k, devK)]));
  const here = outs.get(tile)!;
  const total = [...outs.values()].reduce((a, o) => a + o.score, 0) || 1;
  const capital = p.capitalTile === tile;
  const rankList = [...mine].sort((a, b) => (outs.get(b)!.score + (p.capitalTile === b ? 1e6 : 0)) - (outs.get(a)!.score + (p.capitalTile === a ? 1e6 : 0)));
  const rank = rankList.indexOf(tile) + 1;
  const share = here.score / total;
  const cities = holders[0][1], allCities = mine.reduce((a, k) => a + (s.tiles[k].cities[p.id] ?? 0), 0) || 1;
  const pop = p.soc ? p.soc.pop * (cities / allCities) : null;
  const tier = capital ? 'Capital' : share >= 0.12 ? 'Vital' : share >= 0.06 ? 'Important' : 'Minor';
  const tierCls = capital || tier === 'Vital' ? 'vital' : tier === 'Important' ? 'important' : 'minor';
  const yours = p.id === me;
  return (
    <div className={'cityvalue ' + tierCls}>
      <div className="cv-head">
        <b className="cv-tier" data-tip={capital ? 'If the capital falls, the enemy can sack it and seize half your stockpiles. Units also act only within reach of the capital.' : undefined}>{capital ? '★ ' : ''}{tier}</b>
        <span className="muted">{yours ? <>{'Rank among your territories'} <b data-notr>{rank} / {mine.length}</b></> : <><span data-notr>{p.name}</span> · {'rank'} <b data-notr>{rank} / {mine.length}</b></>}</span>
      </div>
      {holders.length > 1 ? <small className="muted">{'Contested: rival cities share this territory, so nobody collects from it.'}</small> : <>
        <Yields out={here} pop={pop} />
        <span className="cv-bar" data-notr><i style={{ width: `${Math.min(100, share * 100)}%` }} /><span>{tr('Share of national output')}</span><b>{Math.round(share * 100)}%</b></span></>}
    </div>
  );
}
/** People, money and resources of a territory in one line. */
function Yields({ out, pop }: { out: Out; pop: number | null }) {
  const n = (v: number) => (v >= 1 ? Math.floor(v) : Math.round(v * 10) / 10);
  return (
    <div className="cv-line">
      {pop !== null && <span data-tip="Population"><Icon n="people" size={14} /><b data-notr>{pop >= 1 ? pop.toFixed(1) : pop.toFixed(2)}M</b></span>}
      <span data-tip="Money"><Icon n="dev" size={14} /><b data-notr>+{money(out.dev)}</b></span>
      {(['grain', 'iron', 'oil', 'uranium'] as const).map((k) => out[k] > 0 && <span key={k}><Icon n={k} size={14} /><b data-notr>+{n(out[k])}</b></span>)}
    </div>);
}
/** The same line for a territory of any nation, without its rank. */
export function TileYields({ s, tile }: { s: GameState; tile: number }) {
  const [o, cities] = Object.entries(s.tiles[tile].cities).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])[0] ?? [], p = s.players.find((x) => x.id === o);
  if (!p) return null;
  const all = s.tiles.reduce((a, t) => a + (t.cities[p.id] ?? 0), 0) || 1;
  return <Yields out={outputOf(s, p, tile, devMultiplier(p) * worldDevFactor(s, p) * priceOf(p) * taxTake(p))} pop={p.soc ? p.soc.pop * (cities! / all) : null} />;
}

/** Who holds the air and (on water) the sea over a territory, and who is fighting over it when it is contested. */
export function ControlNote({ s, tile }: { s: GameState; tile: number }) {
  const domains: Domain[] = TILES[tile].kind === 'sea' ? ['sea', 'air'] : ['air'];
  const nation = (o: string) => s.players.find((x) => x.id === o);
  const rows = domains.map((d) => ({ d, c: controlMap(s, d)[tile] })).filter(({ d, c }) => c.contested || (d === 'sea' && c.owner));
  if (!rows.length) return null;
  const dot = (o: string) => <span key={o} className="cn-nation"><i style={{ background: nation(o)?.color ?? '#888' }} /><span>{nation(o)?.name ?? o}</span></span>;
  return (
    <div className="controlnote">
      {rows.map(({ d, c }) => {
        const rivals = Object.entries(c.power).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).map(([o]) => o);
        return (
          <div key={d} className={'cn-row' + (c.contested ? ' hot' : '')}>
            <b>{d === 'sea' ? '⚓' : '✈'} {d === 'sea' ? 'Sea' : 'Air'}</b>
            {c.contested
              ? <><small className="cn-tag">{'Contested'}</small>{rivals.slice(0, 4).map((o, i) => <span key={o} className="cn-vs">{i > 0 && <small className="muted" data-notr>vs</small>}{dot(o)}</span>)}</>
              : <><small className="muted">{'held by'}</small>{dot(c.owner!)}</>}
          </div>
        );
      })}
    </div>
  );
}
