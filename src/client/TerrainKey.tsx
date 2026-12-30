// What the colours of the planning map mean for the troops: how fast they go there, how well they are hidden, how much
// harder they are to hit. All of it comes from the figures the battle itself is reckoned with.
import { useState } from 'react';
import { COVER_NAME, COVER_VALUE, type Battlefield } from '../shared/battlefield';
import { UNITS } from '../shared/data';
import { WSTAT } from '../shared/wego/stats';
import { cellIdx, cellSpeed, heightAt, HIDES_BEHIND, HIGH_GROUND, ROUND_S } from '../shared/wego/sim';
import type { UnitType } from '../shared/types';
import { t } from './i18n';
import { say, type M } from './guide/say';
import { contourStep, LAND } from './terrainMap';
import { Icon } from './ui-icons';

export const TERRAIN: M = ['Terrain map', '지형 지도', 'Карта местности', '地形图'];
export const TERRAIN_TIP: M = ['Colours the ground by its kind and shows how it affects movement, cover and sight.', '땅을 종류별로 색칠하고, 이동과 방어, 시야에 어떤 영향을 주는지 보여 줘요.', 'Раскрашивает местность по типам и показывает, как она влияет на движение, защиту и обзор.', '按类型给地面着色，并显示其对移动、防护和视野的影响。'];
export const KIND: Record<string, M> = {
  road: ['Road', '도로', 'Дорога', '道路'], open: ['Open ground', '개활지', 'Открытая местность', '开阔地'], farm: ['Farmland', '농지', 'Поля', '农田'],
  forest: ['Forest', '숲', 'Лес', '森林'], urban: ['Town', '도시', 'Город', '城镇'], rock: ['Mountain', '산악', 'Горы', '山地'],
  wetland: ['Marsh', '습지', 'Болото', '沼泽'], desert: ['Desert', '사막', 'Пустыня', '沙漠'], snow: ['Snow', '눈밭', 'Снег', '雪地'], water: ['Water', '물', 'Вода', '水域'],
};
const W = {
  speed: ['Speed', '이동', 'Ход', '移动'], hide: ['Spotted from', '발각 거리', 'Виден с', '被发现距离'], hit: ['Hit chance', '피격률', 'Попад.', '被命中率'],
  no: ['no way', '못 감', 'нет', '不可通行'], same: ['normal', '그대로', '—', '不变'],
  kmh: ['{v} km/h', '{v} km/h', '{v} км/ч', '{v} km/h'],
  speedTip: ['Speed of this unit at full pace. Climbing slows it down further.', '이 부대가 최고 속도로 갈 때예요. 오르막에서는 더 느려져요.', 'Скорость этого отряда на полном ходу. На подъёме он идёт медленнее.', '该部队全速时的速度。上坡会更慢。'],
  hideTip: ['How much closer the enemy must come to spot a unit standing here.', '여기 있는 부대를 적이 알아보는 거리가 이만큼 짧아져요.', 'Насколько ближе должен подойти враг, чтобы заметить отряд здесь.', '敌人发现此处部队所需距离缩短的比例。'],
  hitTip: ['How much less often a unit standing here is hit once it has been seen. Digging in adds to it.', '들킨 뒤에도 여기 있는 부대는 이만큼 덜 맞아요. 참호를 파면 더 줄어요.', 'Насколько реже попадают в отряд, стоящий здесь, даже когда его видно. Окопы усиливают эффект.', '即使被发现，此处部队被命中的概率降低的比例。挖掘工事可进一步降低。'],
  block: ['{a} block the view of what lies behind.', '{a} 너머는 보이지 않아요.', '{a}: обзор за ними закрыт.', '{a}会挡住后方的视野。'],
  high: ['Brown lines: one every {n} m of height. Firing from over {h} m higher, {c}% more shots hit and cover helps the target 30% less.', '갈색 선은 높이 {n}m마다 하나예요. {h}m 넘게 높은 곳에서 쏘면 {c}% 더 잘 맞고, 상대의 엄폐 효과가 30% 줄어요.', 'Коричневые линии: через каждые {n} м высоты. С позиции выше цели более чем на {h} м попаданий на {c}% больше, а укрытие цели слабее на 30%.', '棕色线：每 {n} 米高度一条。从高出 {h} 米以上处射击，命中提高 {c}%，目标掩护效果降低 30%。'],
  here: ['{k}, {h} m up', '{k} · 높이 {h}m', '{k}, высота {h} м', '{k} · 高 {h} 米'],
  above: ['{d} m above your unit', '내 부대보다 {d}m 높음', 'на {d} м выше отряда', '比所选部队高 {d} 米'], below: ['{d} m below your unit', '내 부대보다 {d}m 낮음', 'на {d} м ниже отряда', '比所选部队低 {d} 米'],
  eta: ['Arrives in about {m} min ({r} rounds)', '도착까지 약 {m}분 ({r}라운드)', 'Прибытие примерно через {m} мин (раундов: {r})', '约 {m} 分钟到达（{r} 轮）'],
  none: ['No way there', '갈 수 있는 길이 없어요', 'Туда не пройти', '无法到达'],
  fold: ['Show or hide the table', '표 접기/펴기', 'Свернуть или развернуть таблицу', '收起或展开表格'],
} satisfies Record<string, M>;

const minus = (x: number) => (x ? `−${Math.round(x * 100)}%` : say(W.same));
/** `at`: the spot looked at, in battle metres. `from`: where the chosen unit stands. `eta`: seconds of its way (null: no way). */
export function TerrainKey({ field, type, at, from, eta }: { field: Battlefield; type: UnitType; at: [number, number] | null; from: [number, number] | null; eta?: number | null }) {
  const [open, setOpen] = useState(() => localStorage.getItem('annex.terrainkey') !== 'off');
  const st = WSTAT[type]!, count = new Map<number, number>();
  for (const c of field.cover) count.set(c, (count.get(c) ?? 0) + 1);
  const here = at && field.cover[cellIdx(field, ...at)], kinds = [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)!), one = (k: number) => field.cover.indexOf(k as never);
  const h = at && Math.round(heightAt(field, ...at)), d = h !== null && from ? h - Math.round(heightAt(field, ...from)) : 0, block = kinds.filter((k) => HIDES_BEHIND[k]);
  return (
    <div className="terrkey" data-notr>
      <button className="terrkey-top" data-tip={say(W.fold)} aria-expanded={open} onClick={() => { setOpen(!open); try { localStorage.setItem('annex.terrainkey', open ? 'off' : 'on'); } catch { /* private mode */ } }}>
        <Icon n="compass" size={14} /><b>{say(TERRAIN)}</b><span className="muted">{t(UNITS[type].name)}</span><i>{open ? '▾' : '▴'}</i>
      </button>
      {open && <>
        <table>
          <thead><tr><th /><th data-tip={say(W.speedTip)}>{say(W.speed)}</th><th data-tip={say(W.hideTip)}>{say(W.hide)}</th><th data-tip={say(W.hitTip)}>{say(W.hit)}</th></tr></thead>
          <tbody>{kinds.map((k) => {
            const v = Math.round(cellSpeed(st, field, one(k)) * 3.6), c = COVER_VALUE[COVER_NAME[k]];
            return <tr key={k} className={(k === here ? 'here' : '') + (v ? '' : ' shut')}><td><i style={{ background: LAND[k] }} />{say(KIND[COVER_NAME[k]])}</td><td>{v ? say(W.kmh, { v }) : say(W.no)}</td><td>{minus(c)}</td><td>{minus(c * 0.7)}</td></tr>;
          })}</tbody>
        </table>
        <small>{block.length > 0 && say(W.block, { a: block.map((k) => say(KIND[COVER_NAME[k]])).join(', ') }) + ' '}{say(W.high, { n: contourStep(field), h: HIGH_GROUND, c: 15 })}</small>
      </>}
      {(here !== null || eta !== undefined) && <div className="terrkey-at">
        {here !== null && <span><i style={{ background: LAND[here] }} />{say(W.here, { k: say(KIND[COVER_NAME[here]]), h: h! })}{Math.abs(d) >= 5 && ` · ${say(d > 0 ? W.above : W.below, { d: Math.abs(d) })}`}</span>}
        {eta !== undefined && <b>{eta === null ? say(W.none) : say(W.eta, { m: Math.max(1, Math.round(eta / 60)), r: Math.max(1, Math.ceil(eta / ROUND_S)) })}</b>}
      </div>}
    </div>
  );
}
