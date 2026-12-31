/** Letters from the people. A nation is run by numbers, and numbers thank nobody: every other turn somebody writes about what a
 *  decision of the player's did for them. A letter is only written about something that is really so, each one once a game. */
import { TILES } from '../../shared/map';
import { foodReserveTarget } from '../../shared/engine/food';
import type { GameState, Player } from '../../shared/types';
import type { M } from '../guide/say';

export interface Letter { id: string; text: M; from: M; /** where it comes from, if not from any city */ where?: (s: GameState, p: Player) => number | undefined; who?: (s: GameState, p: Player) => string | undefined; when: (s: GameState, p: Player) => boolean }
const cities = (s: GameState, p: Player) => s.tiles.reduce((n, t) => n + (t.cities[p.id] ?? 0), 0);
const hall = (s: GameState, p: Player) => { const t = s.tiles.findIndex((x) => (x.cultural?.[p.id] ?? 0) > 0 && (x.cities[p.id] ?? 0) > 0); return t < 0 ? undefined : t; };
const friend = (p: Player) => p.embassies?.[0];
const pact = (s: GameState, p: Player) => (s.treaties ?? []).find((t) => t.status === 'in_force' && t.parties.includes(p.id))?.parties.find((x) => x !== p.id);
const quiet = (s: GameState, p: Player) => !p.lastWarCost?.units && Object.values(p.attackedBy ?? {}).every((t) => s.turn - t > 2);

/** The most needed first: those for hard times, then those about something done, then the ones about any ordinary day. */
export const LETTERS: Letter[] = [
  { id: 'lamp', when: (_, p) => !!p.exile, from: ['a lighthouse keeper, still at home', '고향에 남은 등대지기', 'смотритель маяка, оставшийся дома', '留在故乡的灯塔看守人'],
    text: ['We still put a small light in the window every evening, so that you can find the way when you come back.', '저희는 아직 저녁마다 창가에 작은 불을 켜 둬요. 돌아오실 때 길을 찾으시라고요.', 'Мы по-прежнему каждый вечер ставим на окно огонёк, чтобы вы нашли дорогу назад.', '我们每晚仍在窗边点一盏小灯，好让您回来时找得到路。'] },
  { id: 'home', when: (_, p) => (p.returns ?? 0) > 0 && !p.exile, from: ['a bus driver, {p}', '{p}의 버스 기사', 'водитель автобуса, {p}', '{p} 的公交司机'],
    text: ['The number 7 runs again. People clapped when I closed the doors. I did not know a bus could do that.', '7번 버스가 다시 다녀요. 문을 닫는데 승객들이 박수를 치더라고요. 버스가 그런 일을 할 줄은 몰랐어요.', 'Седьмой снова ходит. Когда я закрыл двери, люди захлопали. Не знал, что автобус так может.', '7 路车又开通了。关门时乘客们鼓起了掌。没想到一辆公交车也能这样。'] },
  { id: 'door', when: (s, p) => (p.peak ?? 0) >= cities(s, p) * 1.25, from: ['a baker, {p}', '{p}의 빵집 주인', 'пекарь, {p}', '{p} 的面包师'],
    text: ['A neighbour mended our door this week, so I took them bread. We lost a lot, but not that.', '이번 주에 이웃이 저희 집 문을 고쳐 줬어요. 저는 빵을 가져다드렸고요. 많이 잃었지만 그런 건 남아 있어요.', 'На этой неделе сосед починил нам дверь, а я отнёс ему хлеба. Мы многое потеряли, но не это.', '这周邻居帮我们修好了门，我给他送去了面包。我们失去了很多，但这份情还在。'] },
  { id: 'museum', when: (s, p) => hall(s, p) !== undefined, where: hall, from: ['a father of one, {p}', '{p}에 사는 아이 아빠', 'отец, {p}', '{p} 的一位父亲'],
    text: ['I took my daughter to the new cultural centre. She has been drawing ever since we came home.', '딸아이와 새 문화관에 다녀왔어요. 집에 와서도 한참 그림을 그리더라고요.', 'Сводил дочку в новый культурный центр. Пришли домой, а она всё рисует.', '我带女儿去了新的文化中心。回家以后，她一直画个不停。'] },
  { id: 'pen', when: (s, p) => !!friend(p), who: (_, p) => friend(p), from: ['a pupil, {p}', '{p}의 중학생', 'школьница, {p}', '{p} 的中学生'],
    text: ['Since the embassy opened I have a pen friend in {a}. We both hate mathematics. It is nice to know.', '대사관이 생기고 나서 {a}에 펜팔 친구가 생겼어요. 둘 다 수학을 싫어해요. 왠지 반가웠어요.', 'С открытием посольства у меня появился друг по переписке, страна: {a}. Мы оба не любим математику. Приятно знать.', '大使馆开设后，我在 {a} 有了笔友。我们都讨厌数学，知道这一点真开心。'] },
  { id: 'supper', when: (s, p) => s.turn > 3 && quiet(s, p), from: ['a mother, {p}', '{p}에 사는 어머니', 'чья-то мама, {p}', '{p} 的一位母亲'],
    text: ['My son had supper at home every night this month. That is all I wanted to tell you.', '이번 달에는 아들이 매일 집에서 저녁을 먹었어요. 그 말씀을 드리고 싶었어요.', 'В этом месяце сын каждый вечер ужинал дома. Вот и всё, что я хотела сказать.', '这个月儿子每晚都在家吃饭。我想告诉您的就是这些。'] },
  { id: 'work', when: (_, p) => !!p.works?.length, from: ['a night porter, {p}', '{p}의 야간 경비원', 'ночной сторож, {p}', '{p} 的夜班门卫'],
    text: ['I do not understand art. But I stopped in front of ours for ten minutes, and was late, and did not mind.', '저는 예술을 잘 몰라요. 그런데 우리 작품 앞에서 10분을 서 있다가 지각했어요. 그래도 괜찮았어요.', 'Я не разбираюсь в искусстве. Но простоял перед нашим шедевром десять минут, опоздал и не жалею.', '我不懂艺术。可我在咱们的作品前站了十分钟，上班迟到了，却一点也不后悔。'] },
  { id: 'lamps', when: (_, p) => !!p.energy?.last && p.energy.last.short <= 0, from: ['a grandson, {p}', '{p}에 사는 손자', 'внук, {p}', '{p} 的一个孙子'],
    text: ['The street lamps stay on all night now, so Grandmother has started her evening walks again.', '이제 가로등이 밤새 켜져 있어서 할머니가 저녁 산책을 다시 시작하셨어요.', 'Фонари теперь горят всю ночь, и бабушка снова гуляет по вечерам.', '现在路灯整夜亮着，奶奶又开始晚饭后散步了。'] },
  { id: 'bread', when: (s, p) => p.res.grain >= foodReserveTarget(s, p.id), from: ['a shopkeeper, {p}', '{p}의 가게 주인', 'лавочник, {p}', '{p} 的店主'],
    text: ['The bread queue is short this season. Nothing to report, and that is the best thing to report.', '요즘은 빵 사는 줄이 짧아요. 별일이 없다는 게 제일 좋은 소식이더라고요.', 'Очередь за хлебом нынче короткая. Новостей нет, и это лучшая новость.', '这阵子买面包的队伍很短。没什么新鲜事，就是最好的消息。'] },
  { id: 'lab', when: (_, p) => (p.research?.length ?? 0) >= 4, from: ['a young engineer, {p}', '{p}의 새내기 연구원', 'молодой инженер, {p}', '{p} 的年轻工程师'],
    text: ['It was my first day at the laboratory. I broke a beaker, and they showed me where everybody writes down the ones they broke.', '연구소 첫 출근 날 비커를 깼어요. 그랬더니 다들 자기가 깬 걸 적어 두는 공책을 보여 주더라고요.', 'В первый день в лаборатории я разбил колбу. Мне показали тетрадь, куда каждый записывает свои.', '第一天去实验室上班就打碎了烧杯。大家给我看了一本册子，里面记着每个人打碎过的东西。'] },
  { id: 'pact', when: (s, p) => !!pact(s, p), who: pact, from: ['a ferry captain, {p}', '{p}의 여객선 선장', 'капитан парома, {p}', '{p} 的渡轮船长'],
    text: ['Travellers from {a} wave at us now. I wave back with my hat. It has become a habit.', '이제 {a} 여행객들이 저희에게 손을 흔들어요. 저는 모자를 흔들고요. 어느새 버릇이 됐어요.', 'Путешественники (страна: {a}) теперь машут нам. Я машу в ответ фуражкой. Уже привычка.', '现在 {a} 的旅客会向我们挥手，我就挥挥帽子。不知不觉成了习惯。'] },
  { id: 'bicycle', when: (s) => s.turn > 5, from: ['a parent, {p}', '{p}에 사는 부모', 'чей-то папа, {p}', '{p} 的一位家长'],
    text: ['The papers only count who is ahead. In our house, somebody rode a bicycle for the first time today.', '신문은 누가 앞서는지만 세더라고요. 저희 집에서는 오늘 아이가 처음으로 자전거를 탔어요.', 'Газеты считают лишь, кто впереди. А у нас дома сегодня впервые поехали на велосипеде.', '报纸只数谁领先。而在我们家，今天有人第一次学会了骑自行车。'] },
  { id: 'map', when: () => true, from: ['a third-year pupil, {p}', '{p}의 초등학교 3학년', 'третьеклассник, {p}', '{p} 的三年级学生'],
    text: ['We drew our country at school. I drew our street the biggest. The teacher said that is allowed.', '학교에서 우리나라 지도를 그렸어요. 저는 우리 동네를 제일 크게 그렸어요. 선생님이 그래도 된대요.', 'В школе мы рисовали нашу страну. Свою улицу я нарисовал самой большой. Учительница сказала, так можно.', '我们在学校画了国家的地图。我把自己家那条街画得最大。老师说可以的。'] },
  { id: 'shop', when: (s) => s.turn > 7, from: ['a barber, {p}', '{p}의 이발사', 'парикмахер, {p}', '{p} 的理发师'],
    text: ['Thirty years in this shop. Some were hard. What I remember are the people who sat in the chair.', '이 가게를 한 지 서른 해예요. 힘든 해도 있었는데, 지나고 보니 의자에 앉았던 사람들이 기억나요.', 'Тридцать лет в этой мастерской. Бывало тяжело. А помню я людей, что сидели в кресле.', '这家店开了三十年，也有难熬的年头。如今记得的，都是坐过那把椅子的人。'] },
];

export interface Posted { game: string; turn: number; id: string; tile: number; had: string[] }
/** The letter of this turn: a new one every other turn, and the same one for the whole turn. */
export function post(was: Posted | undefined, s: GameState, p: Player): Posted | null {
  if (was?.game === s.id && was.turn === s.turn) return was;
  if (s.turn < 2 || s.turn % 2) return null;
  const had = was?.game === s.id ? was.had : [], own = s.tiles.flatMap((t, i) => ((t.cities[p.id] ?? 0) > 0 && TILES[i].kind === 'land' ? [i] : []));
  const l = LETTERS.find((x) => !had.includes(x.id) && x.when(s, p) && (x.id === 'lamp' || own.length > 0));
  return l ? { game: s.id, turn: s.turn, id: l.id, tile: l.where?.(s, p) ?? own[(s.turn * 7) % own.length] ?? -1, had: [...had, l.id] } : null;
}
