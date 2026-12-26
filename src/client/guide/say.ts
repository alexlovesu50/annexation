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
export const FORECAST: Record<'cloudy' | 'storm', M> = { cloudy: ['Next turn: cloudy', '다음 턴 날씨: 흐림', 'Следующий ход: облачно', '下回合天气：多云'], storm: ['Next turn: storm', '다음 턴 날씨: 폭풍', 'Следующий ход: шторм', '下回合天气：暴风雨'] };
export const SETTING: M = ['Turn reports by Elena', '엘레나의 턴 보고', 'Доклады Елены', '埃琳娜的回合汇报'];
export const SETTING_TEXT: M = ['A short card on top of the Command tab: what changed this turn, why, and where to act.', '명령 탭 맨 위의 짧은 카드로 이번 턴에 달라진 점과 이유, 할 일을 알려줘요.', 'Короткая карточка вверху вкладки «Команда»: что изменилось, почему и что делать.', '“指挥”标签顶部的简短卡片：本回合的变化、原因与应对。'];
