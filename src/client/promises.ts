/** The promises a leader can make, in words. */
import type { PledgeKind } from '../shared/types';
import type { M } from './guide/say';

export const PLEDGE: Record<PledgeKind, { icon: string; name: M; goal: M }> = {
  food: { icon: '🌾', name: ['Nobody goes hungry', '굶는 사람 없게', 'Никто не голодает', '无人挨饿'], goal: ['Enough grain for 2 turns running', '2턴 연속 곡물이 모자라지 않기', 'Хватает зерна 2 хода подряд', '连续 2 回合粮食充足'] },
  prices: { icon: '🏷', name: ['Prices under control', '물가 잡기', 'Обуздать цены', '稳定物价'], goal: ['Inflation of 3% or less for 2 turns running (now {n}%)', '2턴 연속 물가 상승률 3% 이하 (지금 {n}%)', 'Инфляция не выше 3% 2 хода подряд (сейчас {n}%)', '连续 2 回合通胀不超过 3%（现在 {n}%）'] },
  growth: { icon: '📈', name: ['A bigger economy', '경제 키우기', 'Рост экономики', '壮大经济'], goal: ['Output of {g} (now {n})', '생산 {g} 이상 (지금 {n})', 'Выпуск {g} (сейчас {n})', '产出达到 {g}（现在 {n}）'] },
  power: { icon: '💡', name: ['No more power cuts', '정전 없애기', 'Без отключений света', '告别停电'], goal: ['Power meets demand for 2 turns running (now {n} of {g})', '2턴 연속 전력이 수요 이상 (지금 {n}/{g})', 'Энергии хватает 2 хода подряд (сейчас {n} из {g})', '连续 2 回合供电满足需求（现在 {n}/{g}）'] },
  homes: { icon: '🏙', name: ['New cities', '새 도시 짓기', 'Новые города', '新建城市'], goal: ['{g} cities (now {n})', '도시 {g}곳 (지금 {n}곳)', 'Городов: {g} (сейчас {n})', '{g} 座城市（现在 {n} 座）'] },
  peace: { icon: '🕊', name: ['No attack on anyone', '먼저 공격하지 않기', 'Ни на кого не нападать', '不主动进攻'], goal: ['Attack no nation until it is due', '기한까지 먼저 공격하지 않기', 'Не нападать до срока', '到期前不进攻任何国家'] },
};
