/** What a chip of a territory (city, well, infrastructure) can sell at once, so that nothing has to be looked for in the shop. */
import { INFRA_COSTS, INFRA_MAX, cityCost, infraRoom, maxWells, wellCost } from '../shared/data';
import { buildWell, buy } from '../shared/engine/economy';
import { cityCap, contested, totalCities } from '../shared/engine/helpers';
import { TILES } from '../shared/map';
import type { Action, GameState, Player } from '../shared/types';
import { canAfford } from './help';
import type { HoldKind } from './holdings';
import type { M } from './guide/say';

export const QB = {
  city: ['Build a city', '도시 짓기', 'Построить город', '建造城市'], found: ['Found a city here', '여기에 도시 세우기', 'Основать здесь город', '在此建立城市'],
  oil: ['Build oil well', '유정 건설', 'Построить скважину', '建造油井'], iron: ['Build iron mine', '철광산 건설', 'Построить рудник', '建造铁矿场'], grain: ['Build farmland', '농지 건설', 'Построить ферму', '开垦农田'],
  infra: ['Infrastructure {l} (cities +{n})', '기반시설 {l}단계 (도시 +{n})', 'Инфраструктура {l} (города +{n})', '基础设施 {l} 级（城市 +{n}）'],
  left: ['{n} more this turn', '이번 턴 {n}번 더', 'ещё {n} за этот ход', '本回合还可 {n} 次'],
  phase: ['You can build in the purchasing step.', '구매 단계에서 지을 수 있어요.', 'Строить можно на этапе покупок.', '可在购买阶段建造。'],
  slots: ['Everything this territory can place this turn is placed.', '이번 턴에 이 영토에서 지을 수 있는 만큼 다 지었어요.', 'В этом ходу здесь больше ничего не построить.', '该地区本回合的建造次数已用完。'],
  full: ['Fully developed.', '더 지을 수 없어요. 최대예요.', 'Развито полностью.', '已完全开发。'],
  room: ['Cities are full. Infrastructure makes room for more.', '도시가 가득 찼어요. 기반시설을 올리면 더 지을 수 있어요.', 'Места для городов нет. Инфраструктура его добавит.', '城市已满，提升基础设施即可继续建造。'],
  hold: ['You need a city here first.', '먼저 이곳에 우리 도시가 있어야 해요.', 'Сначала нужен свой город здесь.', '需先在此拥有城市。'],
  share: ['Several nations share this territory, so nothing can be built.', '여러 나라가 함께 있는 영토라 지을 수 없어요.', 'Территорию делят несколько стран, строить нельзя.', '多国共处此地，无法建造。'],
  reach: ['To found a city, hold a city next door or move land units here.', '도시를 세우려면 옆 영토에 우리 도시가 있거나 지상 유닛이 이곳에 있어야 해요.', 'Чтобы основать город, нужен свой город по соседству или наземные войска здесь.', '要建城，需在相邻地区拥有城市，或派地面部队进驻此地。'],
} satisfies Record<string, M>;

export interface Offer { act: Action; cost: Partial<Record<string, number>>; label: M; vars?: Record<string, number>; note?: M; left: number }
const SELLS: HoldKind[] = ['city', 'infra', 'oil', 'iron', 'grain'];
const PRICE_ERROR = /^Not enough|^Needs [\d.]+ /;

/** What tapping the chip offers: something to buy, the reason why not, or nothing where there is nothing to say. Prices are left to the buyer. */
export function offerFor(s: GameState, p: Player, tile: number, kind: HoldKind): Offer | { why: M | string } | null {
  if (!SELLS.includes(kind) || !p.alive || p.ousted || TILES[tile]?.kind !== 'land' || s.turn < 1) return null;
  const t = TILES[tile], ts = s.tiles[tile], mine = ts.cities[p.id] ?? 0, total = totalCities(s, tile), level = ts.infra ?? 0;
  if (!mine && total > 0) return null;   // somebody else's land
  if (contested(s, tile)) return { why: QB.share };
  const infra = (note?: M): Offer => ({ act: { t: 'buy', item: 'infra', tile }, cost: INFRA_COSTS[level], label: QB.infra, vars: { l: level + 1, n: infraRoom(t.desolate) }, note, left: mine - ts.placedThisTurn });
  let o: Offer;
  if (kind === 'city' && !mine) {
    const slots = (n: number) => (s.tiles[n].cities[p.id] ?? 0) - s.tiles[n].placedThisTurn, near = t.neighbors.filter((n) => (s.tiles[n].cities[p.id] ?? 0) > 0 && !contested(s, n));
    const via = near.sort((a, b) => slots(b) - slots(a))[0];
    const troops = Object.values(s.units).some((u) => u.tile === tile && u.owner === p.id && !u.carriedBy);
    if (via === undefined && !troops) return { why: QB.reach };
    const own = via === undefined || slots(via) <= 0 && troops;   // troops on the land can found it themselves
    o = { act: { t: 'buy', item: 'city', tile, ...(own ? {} : { via }) }, cost: cityCost(0), label: QB.found, left: own ? 1 - ts.placedThisTurn : slots(via!) };
  } else if (!mine) return { why: QB.hold };
  else if (kind === 'city') {
    if (total < cityCap(s, tile)) o = { act: { t: 'buy', item: 'city', tile }, cost: cityCost(total), label: QB.city, left: mine - ts.placedThisTurn };
    else if (level < INFRA_MAX) o = infra(QB.room);
    else return { why: QB.full };
  } else if (kind === 'infra') {
    if (level >= INFRA_MAX) return { why: QB.full };
    o = infra();
  } else {
    const k = kind as 'oil' | 'iron' | 'grain', built = ts.sources[k];
    if (built >= maxWells(t.deposit, t.richness, k)) return { why: QB.full };
    o = { act: { t: 'buildWell', tile, source: k }, cost: wellCost(built + 1), label: QB[k], left: mine - ts.placedThisTurn };
  }
  if (s.phase !== 'econ_purchase') return { why: QB.phase };
  return o.left > 0 ? o : { why: QB.slots };
}
/** Something that can be bought right now with what is in the treasury (marks the chip). */
export function buyable(s: GameState, p: Player, tile: number, kind: HoldKind) {
  const o = offerFor(s, p, tile, kind);
  return !!o && 'act' in o && !(kind === 'city' && 'item' in o.act && o.act.item === 'infra') && canAfford(o.cost, p.res);
}
/** The rules that are rarer than the ones above (enemy troops, radiation, a floating capital), asked of the engine itself. */
export function refused(s: GameState, p: Player, o: Offer): string | null {
  const c = structuredClone(s);
  try { if (o.act.t === 'buildWell') buildWell(c, p.id, o.act.tile, o.act.source); else if (o.act.t === 'buy') buy(c, p.id, o.act); return null; } catch (e) { const m = (e as Error).message; return PRICE_ERROR.test(m) ? null : m; }
}
