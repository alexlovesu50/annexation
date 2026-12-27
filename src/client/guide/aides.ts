/** The four people who can run the leader's office. Who it is changes the face and the name, never the advice. */
import type { M } from './say';

export type AideId = 'elena' | 'amara' | 'minjun' | 'karim';
export const AIDES: Record<AideId, { name: M; was: M; iam: M; woman: boolean }> = {
  elena: { woman: true, name: ['Elena', '엘레나', 'Елена', '埃琳娜'], was: ['Former ambassador. Calm in any storm.', '전직 대사. 어떤 위기에도 침착해요.', 'Бывший посол. Спокойна в любую бурю.', '前大使，临危不乱。'],
    iam: ['I am Elena, your chief of staff.', '저는 비서실장 엘레나예요.', 'Я Елена, глава вашего аппарата.', '我是幕僚长埃琳娜。'] },
  amara: { woman: true, name: ['Amara', '아마라', 'Амара', '阿玛拉'], was: ['Ran a central bank. Counts everything twice.', '중앙은행 총재 출신. 숫자는 꼭 두 번 확인해요.', 'Руководила центробанком. Всё считает дважды.', '曾任央行行长，凡事必核算两遍。'],
    iam: ['I am Amara, your chief of staff.', '저는 비서실장 아마라예요.', 'Я Амара, глава вашего аппарата.', '我是幕僚长阿玛拉。'] },
  minjun: { woman: false, name: ['Minjun', '민준', 'Минджун', '敏俊'], was: ['Intelligence analyst. Reads the map before the news.', '정보분석관 출신. 뉴스보다 지도를 먼저 봐요.', 'Аналитик разведки. Сначала карта, потом новости.', '情报分析师出身，看新闻前先看地图。'],
    iam: ['I am Minjun, your chief of staff.', '저는 비서실장 민준이에요.', 'Я Минджун, глава вашего аппарата.', '我是幕僚长敏俊。'] },
  karim: { woman: false, name: ['Karim', '카림', 'Карим', '卡里姆'], was: ['Retired general. Prefers wars that never start.', '퇴역 장군. 시작되지 않은 전쟁을 제일 좋아해요.', 'Генерал в отставке. Любит войны, которые не начались.', '退役将军，最欣赏没有打响的战争。'],
    iam: ['I am Karim, your chief of staff.', '저는 비서실장 카림이에요.', 'Я Карим, глава вашего аппарата.', '我是幕僚长卡里姆。'] },
};
export const AIDE_IDS = Object.keys(AIDES) as AideId[];
