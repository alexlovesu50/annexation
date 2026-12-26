/** Texts of the chief of staff: every line is written in the four languages side by side, so nothing here goes through
 *  the on-screen translator (its panels carry data-notr). */
import { getLang, particles, type Lang } from '../i18n';

export type M = readonly [en: string, ko: string, ru: string, zh: string];
export type Vars = Record<string, string | number>;
const AT: Record<Lang, 0 | 1 | 2 | 3> = { en: 0, ko: 1, ru: 2, zh: 3 };
export function say(m: M, v?: Vars) {
  const lang = getLang(), x = v ? m[AT[lang]].replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? '')) : m[AT[lang]];
  return lang === 'ko' ? particles(x) : x;
}
/** Computer nations are called "AI Atlas": the chief of staff leaves the "AI" out. */
export const bare = (name?: string) => (name ?? '').replace(/^AI\s+/, '');

export const ELENA: M = ['Elena', '엘레나', 'Елена', '埃琳娜'];
export const ROLE: M = ['Chief of staff', '비서실장', 'Глава аппарата', '幕僚长'];
export const HOWTO: M = ['How to play', '게임 방법', 'Как играть', '游戏玩法'];
export const CAPITAL: M = ['Capital', '수도', 'Столица', '首都'];
export const FORECAST: { now: M; next: M; sky: Record<'haze' | 'overcast' | 'rain' | 'storm' | 'fog' | 'snow', M> } = {
  now: ['Weather this turn: {sky}', '이번 턴 날씨: {sky}', 'Погода в этот ход: {sky}', '本回合天气：{sky}'],
  next: ['Weather next turn: {sky}', '다음 턴 날씨: {sky}', 'Погода в следующий ход: {sky}', '下回合天气：{sky}'],
  sky: { haze: ['haze', '연무', 'мгла', '霾'], overcast: ['overcast', '흐림', 'пасмурно', '阴'], rain: ['rain', '비', 'дождь', '雨'], storm: ['thunderstorm', '폭풍우', 'гроза', '雷暴'], fog: ['fog', '안개', 'туман', '雾'], snow: ['snow', '눈', 'снег', '雪'] },
};
export const ORBIT = {
  launch: { leo: ['Launch low-orbit past here', '이곳을 지나는 저궤도 위성 발사', 'Низкая орбита над этим местом', '发射经过此地的低轨卫星'], meo: ['Launch medium-orbit past here', '이곳을 지나는 중궤도 위성 발사', 'Средняя орбита над этим местом', '发射经过此地的中轨卫星'] } as Record<'leo' | 'meo', M>,
  geo: ['Launch geostationary over {place}', '{place} 위에 정지궤도 위성 발사', 'Геостационарный спутник: {place}', '在{place}上空发射地球静止卫星'] as M,
  turn: ['Turn the satellite watching {place} to here', '{place} 보던 위성을 이곳으로 돌리기', 'Повернуть сюда спутник: {place}', '将监视{place}的卫星转向此处'] as M,
  plan: ['Tilt {inc}° · sees it {n}× every {t} turns', '궤도 기울기 {inc}° · {t}턴마다 {n}번 지나가요', 'Наклон {inc}° · видит {n}× каждые {t} хода', '倾角 {inc}° · 每 {t} 回合经过 {n} 次'] as M,
  help: ['The tilt of the orbit sets how far north and south the satellite flies, and it cannot be less than the latitude of your launch pad. The track repeats, so it comes back over the same places at the same times. It cannot be changed after launch.', '궤도 기울기에 따라 남북으로 어디까지 가는지가 정해지고, 발사장의 위도보다 작게는 못 해요. 같은 길을 되풀이해 돌기 때문에 같은 곳을 같은 때에 다시 지나요. 발사한 뒤에는 바꿀 수 없어요.', 'Наклон орбиты определяет, как далеко на север и юг летает спутник; он не может быть меньше широты космодрома. Трасса повторяется: спутник возвращается к тем же местам в то же время. После запуска её не изменить.', '轨道倾角决定卫星南北飞行的范围，且不能小于发射场的纬度。轨迹会重复，因此会在相同时刻再次经过同一地点。发射后无法更改。'] as M,
  pick: ['Low- and medium-orbit satellites need a place to watch: select a territory on the map and launch from its panel.', '저궤도·중궤도 위성은 집중해서 볼 곳을 정해 발사해요. 지도에서 영토를 고르면 발사 버튼이 나와요.', 'Для низкой и средней орбиты выберите, что наблюдать: нажмите территорию на карте и запустите спутник из её панели.', '低轨和中轨卫星需要选定观察地点：在地图上选择地区，然后在其面板中发射。'] as M,
  watch: ['Watches {place}: next pass {when}', '{place} 감시: 다음 통과 {when}', 'Следит: {place}. Следующий пролёт: {when}', '监视{place}：下次经过 {when}'] as M,
  now: ['now', '지금', 'сейчас', '现在'] as M,
  same: ['this turn ({step})', '이번 턴 {step} 단계', 'в этот ход ({step})', '本回合（{step}）'] as M,
  later: ['in {t} turn(s) ({step})', '{t}턴 뒤 {step} 단계', 'через {t} ход. ({step})', '{t} 回合后（{step}）'] as M,
  steps: [['income', '수입', 'доход', '收入'], ['upkeep', '유지비', 'содержание', '维持'], ['purchase', '구매', 'закупки', '采购'], ['movement', '이동', 'движение', '移动'], ['combat', '전투', 'бой', '战斗'], ['further movement', '추가 이동', 'доп. движение', '追加移动'], ['regrouping', '재정비', 'перегруппировка', '整备']] as M[],
};
export const SETTING: M = ['Turn reports by Elena', '엘레나의 턴 보고', 'Доклады Елены', '埃琳娜的回合汇报'];
export const SETTING_TEXT: M = ['A short card on top of the Command tab: what changed this turn, why, and where to act.', '명령 탭 맨 위의 짧은 카드로 이번 턴에 달라진 점과 이유, 할 일을 알려줘요.', 'Короткая карточка вверху вкладки «Команда»: что изменилось, почему и что делать.', '“指挥”标签顶部的简短卡片：本回合的变化、原因与应对。'];
