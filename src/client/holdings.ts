// What stands on the map: every city, well, base and monument of a territory or of a whole nation, in one list.
import { LANDMARK_NAME, landmarkMap, type LandmarkId } from '../shared/landmarks';
import { AIRBASE_SORTIES, BUNKER_CAPACITY, INFRA_MAX, infraRoom, maxWells, sourceYield } from '../shared/data';
import { cityCap } from '../shared/engine/helpers';
import { MARINE_YIELD } from '../shared/engine/maritime';
import { padOf } from '../shared/engine/space';
import { TILES } from '../shared/map';
import type { GameState } from '../shared/types';
import { plantSites } from './plantSites';
import { hallName, hallsAt } from './culture';
import { say, type M } from './guide/say';
import { t as tr } from './i18n';

export type HoldKind = 'city' | 'infra' | 'oil' | 'iron' | 'grain' | 'rig' | 'fishery' | 'enrichment' | 'thermal' | 'renewable' | 'nuclear'
  | 'airbase' | 'radar' | 'bunker' | 'missile' | 'warhead' | 'pad' | 'museum' | 'landmark';
export interface Holding {
  kind: HoldKind; tile: number; n: number;
  /** null: several nations share the territory, so it belongs to none of them yet. */
  owner: string | null;
  max?: number; capital?: boolean; design?: LandmarkId; models?: string[];
}
/** In the order they are listed; the names of the kinds. */
export const HOLD_KINDS: Record<HoldKind, { icon: string; ui?: string; name: M; about: M }> = {
  city: { icon: '🏙', ui: 'city', name: ['City', '도시', 'Город', '城市'], about: ['Makes money every turn. Units and buildings are placed here.', '매 턴 돈을 벌어요. 유닛과 건물을 배치하는 곳이에요.', 'Приносит деньги каждый ход. Здесь размещают войска и здания.', '每回合产生资金，可在此部署部队和建筑。'] },
  infra: { icon: '🌉', ui: 'infra', name: ['Infrastructure', '기반시설', 'Инфраструктура', '基础设施'], about: ['Roads, water and power: each level makes room for {y} more here.', '도로와 상하수도, 전력망이에요. 단계마다 도시를 {y}개 더 지을 수 있어요.', 'Дороги, вода и электричество: каждый уровень даёт место ещё для городов: {y}.', '道路、供水与电网：每级可多建 {y} 座城市。'] },
  oil: { icon: '🛢', ui: 'oil', name: ['Oil well', '유정', 'Нефтяная скважина', '油井'], about: ['Each gives +{y} oil a turn.', '하나당 매 턴 석유 +{y}.', 'Каждая даёт +{y} нефти за ход.', '每座每回合石油 +{y}。'] },
  iron: { icon: '⛏', ui: 'iron', name: ['Iron mine', '철광산', 'Железный рудник', '铁矿场'], about: ['Each gives +{y} iron a turn.', '하나당 매 턴 철 +{y}.', 'Каждый даёт +{y} железа за ход.', '每座每回合铁 +{y}。'] },
  grain: { icon: '🌾', ui: 'grain', name: ['Farmland', '농지', 'Ферма', '农田'], about: ['Each gives +{y} grain a turn.', '하나당 매 턴 곡물 +{y}.', 'Каждая даёт +{y} зерна за ход.', '每处每回合粮食 +{y}。'] },
  rig: { icon: '🛢', name: ['Offshore oil rig', '해상 유전', 'Морская платформа', '海上油井'], about: ['Gives +{y} oil a turn. A blockade stops it.', '매 턴 석유 +{y}. 봉쇄되면 멈춰요.', 'Даёт +{y} нефти за ход. Блокада её останавливает.', '每回合石油 +{y}，被封锁时停产。'] },
  fishery: { icon: '🐟', name: ['Fishing fleet', '어선단', 'Рыболовный флот', '渔船队'], about: ['Gives +{y} grain a turn. A blockade stops it.', '매 턴 곡물 +{y}. 봉쇄되면 멈춰요.', 'Даёт +{y} зерна за ход. Блокада его останавливает.', '每回合粮食 +{y}，被封锁时停产。'] },
  enrichment: { icon: '⚛', ui: 'uranium', name: ['Enrichment center', '우라늄 농축 시설', 'Обогатительный центр', '浓缩设施'], about: ['Each gives +1 enriched uranium a turn, for reactors and warheads.', '하나당 매 턴 농축 우라늄 +1. 원자로와 핵탄두에 써요.', 'Каждый даёт +1 урана за ход для реакторов и боеголовок.', '每座每回合浓缩铀 +1，用于反应堆和核弹头。'] },
  thermal: { icon: '🏭', ui: 'power', name: ['Thermal plant', '화력발전소', 'Тепловая станция', '火电厂'], about: ['Up to 6 energy a turn, from oil.', '석유를 태워 매 턴 전력 6까지 만들어요.', 'До 6 энергии за ход из нефти.', '燃烧石油，每回合最多 6 点电力。'] },
  renewable: { icon: '🌬', ui: 'power', name: ['Solar and wind farm', '태양광·풍력 단지', 'Солнечно-ветровая станция', '风光电站'], about: ['4 energy a turn without fuel; less under clouds.', '연료 없이 매 턴 전력 4. 흐리면 줄어요.', '4 энергии за ход без топлива; в облачность меньше.', '无需燃料，每回合 4 点电力，阴天减少。'] },
  nuclear: { icon: '☢', ui: 'power', name: ['Nuclear plant', '원자력발전소', 'АЭС', '核电站'], about: ['12 energy a turn, from half a uranium.', '우라늄 0.5로 매 턴 전력 12를 만들어요.', '12 энергии за ход из половины урана.', '消耗 0.5 铀，每回合 12 点电力。'] },
  airbase: { icon: '✈', ui: 'air', name: ['Airbase', '공군기지', 'Авиабаза', '空军基地'], about: ['Fighters here scramble against raiders, up to {y} sorties a turn each.', '이곳의 전투기가 침입기를 요격하러 떠요. 하나당 턴마다 {y}회까지.', 'Истребители взлетают на перехват: до {y} вылетов за ход с каждой.', '此处战斗机可升空拦截，每座每回合最多 {y} 架次。'] },
  radar: { icon: '📡', ui: 'eye', name: ['Radar site', '레이더 기지', 'РЛС', '雷达站'], about: ['Finds aircraft and missiles so they can be shot down. Aim it in the Military tab.', '항공기와 미사일을 찾아내 요격하게 해 줘요. 방향은 군사 탭에서 정해요.', 'Обнаруживает самолёты и ракеты. Направление — во вкладке «Армия».', '发现飞机与导弹以便拦截，方向可在军事页设置。'] },
  bunker: { icon: '🛡', ui: 'shield', name: ['Bunker', '벙커', 'Бункер', '掩体'], about: ['Shelters up to {y} ground units each from a nuclear strike.', '핵 공격을 받을 때 하나당 지상 유닛 {y}개를 지켜 줘요.', 'Каждый укрывает до {y} наземных отрядов от ядерного удара.', '遭核打击时，每座可掩护 {y} 支地面部队。'] },
  missile: { icon: '🚀', ui: 'missile', name: ['Missile', '미사일', 'Ракета', '导弹'], about: ['Conventional warhead: {m}. Launched in the movement step.', '재래식 탄두 {m}. 이동 단계에 쏠 수 있어요.', 'Обычная боеголовка: {m}. Запуск — на этапе движения.', '常规弹头 {m}，在移动阶段发射。'] },
  warhead: { icon: '☢', ui: 'missile', name: ['Nuclear missile', '핵미사일', 'Ядерная ракета', '核导弹'], about: ['Nuclear warhead: {m}. Launched in the movement step.', '핵탄두 {m}. 이동 단계에 쏠 수 있어요.', 'Ядерная боеголовка: {m}. Запуск — на этапе движения.', '核弹头 {m}，在移动阶段发射。'] },
  pad: { icon: '🚀', ui: 'satellite', name: ['Launch pad', '발사대', 'Стартовая площадка', '发射台'], about: ['Rockets and satellites are launched from here.', '로켓과 위성을 여기서 발사해요.', 'Отсюда запускают ракеты и спутники.', '火箭与卫星由此发射。'] },
  museum: { icon: '🏛', ui: 'flag', name: ['Cultural center', '문화 시설', 'Культурный центр', '文化中心'], about: ['{m}. Each gives +2 culture a turn.', '{m}. 하나당 매 턴 문화 +2.', '{m}. Каждый даёт +2 культуры за ход.', '{m}。每座每回合文化 +2。'] },
  landmark: { icon: '🗼', ui: 'flag', name: ['Landmark', '랜드마크', 'Достопримечательность', '地标'], about: ['A great work of architecture: it adds culture every turn.', '위대한 건축물이에요. 매 턴 문화를 더해 줘요.', 'Великое произведение архитектуры: каждый ход даёт культуру.', '伟大的建筑作品，每回合增加文化。'] },
};
const ORDER = Object.keys(HOLD_KINDS) as HoldKind[];

/** Everything standing on the map that this player's state shows, by territory order and then by kind. */
export function allHoldings(s: GameState): Holding[] {
  const out: Holding[] = [], plants = plantSites(s), marks = landmarkMap(s);
  const pads = new Map(s.players.flatMap((p) => { const t = padOf(s, p); return t === null ? [] : [[t, p.id] as const]; }));
  const arms = new Map<number, { kind: 'missile' | 'warhead'; owner: string; model: string }[]>();
  const arm = (kind: 'missile' | 'warhead', owner: string, tile: number, model: string) => { const l = arms.get(tile); if (l) l.push({ kind, owner, model }); else arms.set(tile, [{ kind, owner, model }]); };
  for (const m of Object.values(s.missiles ?? {})) arm('missile', m.owner, m.tile, m.kind);
  for (const n of Object.values(s.nukes ?? {})) if (!n.launched) arm('warhead', n.owner, n.tile, n.kind);
  s.tiles.forEach((ts, tile) => {
    const add = (kind: HoldKind, owner: string | null, n: number, more: Partial<Holding> = {}) => { if (n > 0) out.push({ kind, tile, owner, n, ...more }); };
    const owners = Object.entries(ts.cities).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]), sole = owners.length === 1 ? owners[0][0] : null;
    const t = TILES[tile];
    for (const [o, n] of owners) add('city', o, n, { max: owners.length === 1 ? Math.max(cityCap(s, tile), n) : undefined, capital: s.players.some((p) => p.id === o && p.capitalTile === tile) });
    add('infra', sole, ts.infra ?? 0, { max: INFRA_MAX });
    for (const k of ['oil', 'iron', 'grain'] as const) add(k, sole, ts.sources[k], { max: maxWells(t.deposit, t.richness, k) || undefined });
    for (const m of ts.marine ?? []) add(m.kind, m.owner, 1);
    add('enrichment', sole, ts.enrichment);
    for (const p of plants[tile] ?? []) add(p.kind, p.owner, 1);
    for (const [o, n] of Object.entries(ts.airbases ?? {})) add('airbase', o, n);
    const dishes = new Map<string, number>(); for (const r of ts.radars ?? []) dishes.set(r.owner, (dishes.get(r.owner) ?? 0) + 1);
    for (const [o, n] of dishes) add('radar', o, n);
    for (const [o, n] of Object.entries(ts.bunkers)) add('bunker', o, n);
    for (const kind of ['missile', 'warhead'] as const) for (const o of new Set((arms.get(tile) ?? []).filter((a) => a.kind === kind).map((a) => a.owner))) { const l = arms.get(tile)!.filter((a) => a.kind === kind && a.owner === o); add(kind, o, l.length, { models: l.map((a) => a.model) }); }
    if (pads.has(tile)) add('pad', pads.get(tile)!, 1);
    for (const [o, n] of Object.entries(ts.cultural ?? {})) if (ts.cities[o] > 0) add('museum', o, n, { models: hallsAt(tile, n).map(hallName) });
    for (const l of marks[tile] ?? []) add('landmark', l.owner, 1, { design: l.design });
  });
  return out.sort((a, b) => a.tile - b.tile || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}
export const holdingsAt = (s: GameState, tile: number) => allHoldings(s).filter((h) => h.tile === tile);

/** The same for the card of a territory, with the cities and wells it has room for: they are listed even before the first one stands ("Oil well 0/2"). */
export function holdingsAndRoom(s: GameState, tile: number): Holding[] {
  const t = TILES[tile], here = holdingsAt(s, tile);
  const room = (['city', 'oil', 'iron', 'grain'] as const).map((kind): Holding => ({ kind, tile, owner: null, n: 0, max: kind === 'city' ? cityCap(s, tile) : maxWells(t.deposit, t.richness, kind) }));
  return [...here, ...room.filter((r) => r.max && !here.some((h) => h.kind === r.kind))].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

export const holdName = (h: Pick<Holding, 'kind' | 'design' | 'models'>) => (h.design ? tr(LANDMARK_NAME[h.design]) : h.kind === 'museum' && h.models?.length === 1 ? h.models[0] : say(HOLD_KINDS[h.kind].name));
/** "Oil well 2/3", "City 5/6", "Iron Tower". */
export const holdCount = (h: Holding) => (h.max ? `${h.n}/${h.max}` : h.n > 1 ? `×${h.n}` : '');
const tally = (l: string[]) => [...new Set(l)].map((m) => { const n = l.filter((x) => x === m).length; return n > 1 ? `${m} ×${n}` : m; }).join(', ');
export function holdAbout(h: Holding) {
  const t = TILES[h.tile], y = h.kind === 'infra' ? infraRoom(t.desolate) : h.kind === 'oil' || h.kind === 'iron' || h.kind === 'grain' ? sourceYield(t.deposit, t.richness, h.kind) : h.kind === 'rig' || h.kind === 'fishery' ? MARINE_YIELD[h.kind] : h.kind === 'airbase' ? AIRBASE_SORTIES : h.kind === 'bunker' ? BUNKER_CAPACITY : 0;
  return say(HOLD_KINDS[h.kind].about, { y, m: tally(h.models ?? []) });
}
/** Which building was tapped on the globe. */
export interface Hit { kind: HoldKind; owner?: string; design?: LandmarkId }
export const matches = (h: Holding, x: Hit) => h.kind === x.kind && (!x.owner || h.owner === null || h.owner === x.owner) && (!x.design || h.design === x.design);
