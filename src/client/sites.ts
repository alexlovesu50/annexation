// While capitals and first cities are being placed, the map itself says what a free territory offers:
// how many cities it holds and what it yields every turn, so nobody has to remember it.
import { tileYield } from '../shared/data';
import { TILES } from '../shared/map';
import type { GameState, SourceKey } from '../shared/types';
import type { M } from './guide/say';

export interface Site { cap: number; out: [SourceKey, number][] }
export const siteTime = (s: GameState) => s.phase === 'setup_resources' || s.phase === 'setup_capitals' || s.phase === 'setup_cities';

/** What a free territory offers, or nothing once somebody lives there. */
export function siteOf(s: GameState, tile: number): Site | null {
  const t = TILES[tile], ts = s.tiles[tile];
  if (t.kind !== 'land' || Object.values(ts.cities).some((n) => n > 0)) return null;
  return { cap: t.cap, out: (['grain', 'iron', 'oil'] as const).map((k): [SourceKey, number] => [k, tileYield(t.deposit, t.richness, ts.sources[k], k)]).filter(([, n]) => n > 0) };
}
export const SITE_KEY: Record<'cap' | 'out' | 'capital' | 'cities' | 'infra', M> = {
  capital: ['Found the capital here', '여기에 수도 세우기', 'Основать здесь столицу', '在此建都'],
  cities: ['Place {n} cities here', '여기에 도시 {n}개 놓기', 'Поставить города: {n}', '在此放置 {n} 座城市'],
  infra: ['Comes with infrastructure {l}', '기반시설 {l}단계가 함께 지어져요', 'Вместе с инфраструктурой {l}', '附带 {l} 级基础设施'],
  cap: ['room for cities', '기본 도시 자리', 'мест для городов', '城市容量'],
  out: ['resources a turn', '턴마다 자원', 'ресурсы за ход', '每回合资源'],
};
