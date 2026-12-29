// The funny records of a finished game: a title and a line of comment each. {n}, {m}: see oddities() in engine/annals.ts.
import type { Oddity, OddityId } from '../../shared/types';
import { say, type M } from '../guide/say';

export const ODD: Record<OddityId, { e: string; name: M; line: M }> = {
  rust: { e: '🚀', name: ['Missile collector', '자원 낭비 1등', 'Коллекционер ракет', '资源浪费冠军'],
    line: ['Built missiles and never fired {n} of them. {m} in money, now a home for pigeons.', '미사일 {n}기를 만들어 놓고 끝내 쏘지 않았어요. 돈 {m}어치가 비둘기 집이 됐어요.', 'Построил и не запустил ракет: {n}. Потрачено {m}, теперь там живут голуби.', '造好的导弹有{n}枚始终没发射。花掉的{m}资金，如今成了鸽子窝。'] },
  unloved: { e: '🍅', name: ['Least loved leader', '국민 밉상', 'Самый нелюбимый лидер', '最不受欢迎的领袖'],
    line: ['Approval sank to {n}% on turn {m}. Even the family voted for someone else.', '{m}턴에 지지율이 {n}%까지 떨어졌어요. 가족도 다른 후보를 찍었대요.', 'Рейтинг упал до {n}% на ходу {m}. Даже семья голосовала за другого.', '第{m}回合支持率跌到{n}%。连家人都把票投给了别人。'] },
  ornament: { e: '☢️', name: ['Most expensive ornaments', '세상에서 제일 비싼 장식품', 'Самые дорогие украшения', '史上最贵摆设'],
    line: ['Nuclear weapons kept for show: {n}. They only ever gathered dust, luckily.', '핵무기 {n}발을 끝까지 장식으로만 뒀어요. 먼지만 쌓여서 다행이에요.', 'Ядерных боеголовок для красоты: {n}. К счастью, на них лишь оседала пыль.', '{n}枚核武器从头到尾只是摆设。幸好只落了灰。'] },
  rockets: { e: '🎆', name: ['Priciest fireworks', '제일 비싼 불꽃놀이', 'Самый дорогой фейерверк', '最贵的烟花秀'],
    line: ['Failed rocket launches: {n}. The neighbours clapped every time.', '로켓 발사에 {n}번 실패했어요. 이웃 나라들은 매번 박수를 쳤어요.', 'Неудачных пусков ракет: {n}. Соседи каждый раз аплодировали.', '火箭发射失败{n}次。邻国每次都鼓掌叫好。'] },
  treadmill: { e: '🏃', name: ['Conqueror on a treadmill', '제자리걸음 정복자', 'Завоеватель на беговой дорожке', '原地踏步的征服者'],
    line: ['Attacks: {n}. Territories gained: 0. Good exercise, though.', '{n}번 공격하고 땅은 한 곳도 못 얻었어요. 운동은 됐을 거예요.', 'Атак: {n}. Захвачено территорий: 0. Зато хорошая зарядка.', '进攻{n}次，占领领土0处。就当锻炼身体了。'] },
  wallpaper: { e: '💸', name: ['Papered with banknotes', '돈으로 도배한 나라', 'Обои из банкнот', '用钞票糊墙的国家'],
    line: ['Prices ended at {n} times the start. Banknotes are cheaper than wallpaper now.', '물가가 처음의 {n}배가 됐어요. 이제 벽지보다 지폐가 싸요.', 'Цены выросли в {n} раза. Банкноты теперь дешевле обоев.', '物价涨到开局的{n}倍。现在钞票比墙纸还便宜。'] },
  spy: { e: '🕶️', name: ['Most visible spies', '제일 눈에 띄는 스파이', 'Самые заметные шпионы', '最显眼的间谍'],
    line: ['Caught red-handed: {n} times. Perhaps the name badges were a mistake.', '첩보 작전을 {n}번 들켰어요. 이름표를 달고 간 게 문제였나 봐요.', 'Попались с поличным, раз: {n}. Наверное, зря надели бейджики.', '间谍行动败露{n}次。也许不该戴着工牌去。'] },
  dud: { e: '🧨', name: ['Master of duds', '불발탄 장인', 'Мастер осечек', '哑弹大师'],
    line: ['Nuclear tests that fizzled: {n}. The mountain is fine, thanks for asking.', '핵실험에 {n}번 실패했어요. 산은 멀쩡하대요.', 'Неудачных ядерных испытаний: {n}. Гора в порядке, спасибо.', '核试验哑火{n}次。山说它没事。'] },
  motions: { e: '🙋', name: ['Party of one', '나 홀로 안건', 'Партия из одного человека', '孤独的提案人'],
    line: ['Motions the World Assembly turned down: {n}. The applause was their own.', '총회에 낸 안건 {n}건이 부결됐어요. 박수도 혼자 쳤어요.', 'Отклонено предложений в Ассамблее: {n}. Аплодировал только сам автор.', '向大会提出的{n}项议案被否决。掌声也是自己鼓的。'] },
  parade: { e: '🥁', name: ['Parade army', '행진 전문 군대', 'Парадная армия', '阅兵专用军队'],
    line: ['Kept {n} units and never once attacked. The boots are still like new.', '부대 {n}개를 두고 한 번도 먼저 공격하지 않았어요. 군화가 아직 새것이에요.', 'Подразделений: {n}, атак: ни одной. Сапоги как новые.', '养了{n}支部队却从未主动进攻。军靴还是崭新的。'] },
  defeats: { e: '🏳️', name: ['Collector of defeats', '패배 수집가', 'Собиратель поражений', '败仗收藏家'],
    line: ['Battles lost: {n}. There is a prize for taking part.', '전투에서 {n}번 졌어요. 참가상은 챙겨 드릴게요.', 'Проиграно боёв: {n}. Приз за участие гарантирован.', '输掉{n}场战斗。参与奖一定有。'] },
  debt: { e: '💳', name: ['King of credit', '빚의 제왕', 'Король кредитов', '负债之王'],
    line: ['Left {n} in unpaid bonds. That is the next government\'s problem.', '국채를 {n}만큼 남기고 끝났어요. 갚는 건 다음 정부가 할 일이죠.', 'Осталось неоплаченных облигаций на {n}. Это забота следующего правительства.', '留下{n}国债没还。那是下届政府的事。'] },
  lonely: { e: '🎂', name: ['Nobody came to the party', '생일 파티에 아무도 안 온 나라', 'На праздник никто не пришёл', '生日会无人到场'],
    line: ['Average relations with the world: {n}. More cake for one.', '다른 나라들과의 평균 관계가 {n}점이에요. 케이크는 혼자 다 먹었어요.', 'Средние отношения с миром: {n}. Зато весь торт достался одному.', '与各国的平均关系是{n}。蛋糕只好独享了。'] },
  granary: { e: '🐿️', name: ['Royal squirrel', '다람쥐 왕', 'Король белок', '松鼠之王'],
    line: ['Finished with {n} grain in the barn. The mice send their thanks.', '곡물을 {n}만큼 쌓아 둔 채 끝났어요. 창고 쥐들이 고맙대요.', 'Осталось зерна в амбаре: {n}. Мыши передают благодарность.', '结束时粮仓里还有{n}粮食。老鼠们表示感谢。'] },
  mattress: { e: '🛏️', name: ['Money under the mattress', '이불 밑 저금왕', 'Деньги под матрасом', '床垫下的存款王'],
    line: ['Ended the game with {n} unspent. The bed was very uncomfortable.', '돈을 {n}만큼 남긴 채 끝났어요. 이불 밑이 꽤 배겼을 거예요.', 'Осталось непотраченных денег: {n}. Спать было жёстко.', '结束时还有{n}资金没花。床一定很硌。'] },
  chatter: { e: '📢', name: ['Never stops talking', '수다왕', 'Главный болтун', '话痨冠军'],
    line: ['Messages sent: {n}. When was there time to govern?', '메시지를 {n}개나 보냈어요. 나라는 언제 다스렸을까요?', 'Отправлено сообщений: {n}. Когда же было править?', '发了{n}条消息。哪来的时间治国？'] },
};
export const oddLine = (o: Oddity) => say(ODD[o.id].line, { n: String(o.n).replace('-', '−'), m: o.m ?? 0 });
