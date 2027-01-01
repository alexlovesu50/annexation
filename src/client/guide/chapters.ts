/** The opening story and the first six turns, told as chapters with a few things to do. A thing done stays done. */
import type { GameState, Player } from '../../shared/types';
import { sessionOpen } from '../../shared/engine/assembly';
import { TECH_WIN } from '../../shared/engine/victory';
import { foodReserveTarget } from '../../shared/engine/food';
import { PATH_FROM } from '../../shared/paths';
import type { Go } from './brief';
import type { M } from './say';

// ---------- the opening ----------
export const STORY: { title: M; text: M }[] = [
  { title: ['The winter the borders fell', '국경이 무너진 겨울', 'Зима, когда пали границы', '国界崩塌的冬天'],
    text: ['Ten years ago one broken promise came back as missiles. A long winter wiped out borders and nations, and no one remembers who fired first. Much of what we knew is lost, but the surviving cities are turning their lights back on.',
      '10년 전, 깨진 약속 하나가 미사일이 되어 돌아왔어요. 긴 겨울이 국경과 나라를 지웠고, 누가 먼저 쏘았는지는 아무도 기억하지 못해요. 기술도 많이 잃었지만, 살아남은 도시들이 다시 불을 켜고 있어요.',
      'Десять лет назад одно нарушенное слово обернулось ракетами. Долгая зима стёрла границы и страны, и никто не помнит, кто выстрелил первым. Многие знания утрачены, но уцелевшие города снова зажигают огни.',
      '十年前，一个被违背的承诺化作导弹归来。漫长的冬天抹去了国界与国家，没有人记得是谁先开的火。许多技术已经失传，但幸存的城市正重新亮起灯火。'] },
  { title: ['A map nobody owns', '주인 없는 지도', 'Ничья карта', '无主的地图'],
    text: ['Now {n} nations are drawing the map again. Some will do it with armies, some with money, some with songs and rockets. Nobody knows yet whose age this will be.',
      '이제 {n}개 나라가 지도를 다시 그리려고 해요. 누구는 군대로, 누구는 돈으로, 누구는 노래와 로켓으로요. 누구의 시대가 될지는 아직 아무도 몰라요.',
      'Теперь карту заново рисуют страны: их {n}. Одни армиями, другие деньгами, третьи песнями и ракетами. Чья это будет эпоха, пока не знает никто.',
      '如今，{n} 个国家正在重绘地图。有的凭军队，有的靠金钱，有的用歌声与火箭。这将是谁的时代，尚无人知晓。'] },
  { title: ['This morning they chose you', '오늘 아침, 국민이 선택했어요', 'Сегодня утром выбрали вас', '今天早晨，人民选择了您'],
    text: ['The people of {me} have given you the country. {iam} Each turn I will tell you what changed and why. The decisions are yours.',
      '{me}의 국민이 이 나라를 맡겼어요. {iam} 턴마다 무엇이 왜 달라졌는지 알려 드릴게요. 결정은 직접 내리시면 돼요.',
      'Народ страны {me} доверил вам власть. {iam} Каждый ход буду докладывать, что изменилось и почему. Решать вам.',
      '{me} 的人民把国家托付给了您。{iam}每回合我都会向您汇报发生了什么变化以及原因，决定由您来做。'] },
  { title: ['More than one way to win', '이기는 길은 하나가 아니에요', 'Победить можно по-разному', '胜利之路不止一条'],
    text: ['Conquest is one way. A currency the world trusts, a culture it imitates, a satellite no one else can launch are others. You need not choose today: on turn 5 the country will ask what it should become.',
      '정복만이 길은 아니에요. 세계가 믿는 돈, 세계가 따라 하는 문화, 아무도 못 쏘는 위성으로도 이길 수 있어요. 오늘 정하지 않아도 돼요. 5턴이 되면 어떤 나라가 될지 고르게 될 거예요.',
      'Завоевание лишь один путь. Есть и другие: валюта, которой верит мир, культура, которой подражают, спутник, который не запустит никто другой. Сегодня выбирать не нужно: на 5-м ходу страна спросит, кем ей стать.',
      '征服只是其中一条路。让世界信赖的货币、令世界效仿的文化、无人能及的卫星，同样能赢得胜利。今天不必决定：第 5 回合，国家会问您它该成为什么样子。'] },
  { title: ['Falling behind is not the end', '뒤처져도 끝이 아니에요', 'Отстать ещё не значит проиграть', '落后不等于结束'],
    text: ['When others pull ahead, look to the shadows. Plant agents in the leading nation, then steal its technology, set its research and launches back, or shake its government. The boldest plans can be traced, so prepare them for a turn or two. Many ages have turned on one quiet night.',
      '다른 나라가 앞서가면 그늘을 보세요. 선두 나라에 요원을 심고, 기술을 훔치거나 연구와 발사를 늦추고, 정부를 흔들 수 있어요. 들킬 수도 있으니 한두 턴 준비하고 움직이세요. 조용한 하룻밤이 시대를 뒤집기도 해요.',
      'Если другие ушли вперёд, смотрите в тень. Внедрите агентов в страну-лидера, а потом крадите её технологии, задерживайте науку и запуски или расшатывайте власть. Вас могут раскрыть, поэтому готовьтесь ход-другой. Порой одна тихая ночь меняла целую эпоху.',
      '当别国遥遥领先时，请看向暗处。先在领先的国家安插特工，再窃取技术、拖慢其研究与发射，或动摇其政府。行动可能暴露，所以请先准备一两个回合。一个寂静的夜晚，也能扭转整个时代。'] },
];
export const S = {
  next: ['Next', '다음', 'Далее', '下一步'], skip: ['Skip', '건너뛰기', 'Пропустить', '跳过'],
  teach: ['Guide me through the first turns', '처음 몇 턴을 안내해 주세요', 'Проведите меня по первым ходам', '请指导我最初几个回合'],
  alone: ['I know the way', '혼자 할 수 있어요', 'Справлюсь без подсказок', '我自己来'],
  close: ['Close', '닫기', 'Закрыть', '关闭'],
  chapter: ['Chapter {n}', '{n}장', 'Глава {n}', '第 {n} 章'],
  why: ['How it helps', '왜 도움이 될까요', 'Чем поможет', '有何帮助'],
  done: ['Chapter done. The next one opens on turn {n}.', '이 장을 마쳤어요. 다음 장은 {n}턴에 열려요.', 'Глава пройдена. Следующая откроется на ходу {n}.', '本章完成，下一章将在第 {n} 回合开启。'],
  end: ['That was the last chapter. From here on I only report. The handbook is always here.', '안내는 여기까지예요. 이제부터는 보고만 드릴게요. 안내서는 언제든 열 수 있어요.', 'Это была последняя глава. Дальше только доклады. Справочник всегда под рукой.', '这是最后一章。今后我只做汇报，手册随时可以打开。'],
  stop: ['End the guide', '안내 그만 받기', 'Закончить обучение', '结束引导'],
  skipCh: ['Skip chapter', '이 장 건너뛰기', 'Пропустить главу', '跳过本章'],
  more: ['{n} more', '{n}건 더 보기', 'Ещё {n}', '还有 {n} 条'], less: ['Show less', '접기', 'Свернуть', '收起'],
  report: ['Turn {n} report', '{n}턴 보고', 'Доклад, ход {n}', '第 {n} 回合汇报'],
  open: ['Open', '보러 가기', 'Открыть', '前往'], book: ['Handbook', '안내서', 'Справочник', '手册'],
} satisfies Record<string, M>;

// ---------- the first turns ----------
export interface Goal { id: string; text: M; go?: Go | ((p: Player) => Go); done?: (s: GameState, p: Player) => boolean; open?: (s: GameState, p: Player) => boolean }
export interface Chapter { from: number; title: M; story: M; why: M; goals: Goal[] }
const guards = (s: GameState, p: Player) => p.capitalTile === null || Object.values(s.units).some((u) => u.owner === p.id && u.tile === p.capitalTile);
export const CHAPTERS: Chapter[] = [
  { from: 1, title: ['The first budget', '첫 예산', 'Первый бюджет', '第一份预算'],
    story: ['The treasury is small, and the neighbours are counting our soldiers.', '금고는 작고, 이웃 나라들은 우리 병사 수를 세고 있어요.', 'Казна невелика, а соседи считают наших солдат.', '国库不丰，邻国正在清点我们的士兵。'],
    why: ['Cities bring money every turn, wells and mines bring resources. A nation that loses its capital has to fight on from a temporary one, or from abroad.', '도시는 턴마다 돈을, 유정과 광산은 자원을 가져와요. 수도를 잃으면 임시수도나 망명정부로 이어 가야 해요.', 'Города каждый ход дают деньги, скважины и рудники дают ресурсы. Потеряв столицу, страна борется дальше из временной или из изгнания.', '城市每回合带来资金，油井和矿山带来资源。失去首都后只能靠临时首都或流亡政府继续。'],
    goals: [
      { id: 'buy', text: ['Buy something in one of your cities', '우리 도시에서 무엇이든 하나 사기', 'Купите что-нибудь в своём городе', '在任一座城市购买一样东西'], go: { tab: 'command', el: '.section.recruit' }, done: (_, p) => (p.fin?.spent ?? 0) > 0 || (p.boughtUnits ?? 0) > 0 },
      { id: 'guard', text: ['Keep troops in the capital', '수도에 병력 두기', 'Держите войска в столице', '在首都驻军'], go: (p) => ({ tab: 'command', tile: p.capitalTile ?? undefined }), done: guards }] },
  { from: 2, title: ['Lights in the laboratory', '꺼지지 않는 연구실', 'Свет в лаборатории', '实验室的灯光'],
    story: ['The scientists stayed. They only ask what they should work on. And the World Assembly has sent its first invitation.', '과학자들은 떠나지 않았어요. 무엇을 연구할지만 정해 달래요. 그리고 세계 총회에서 첫 초대장이 왔어요.', 'Учёные остались и ждут задания. А Всемирная ассамблея прислала первое приглашение.', '科学家们留了下来，只等您指明方向。世界大会也送来了第一封邀请函。'],
    why: [`Every technology changes a rule in your favour, and ${TECH_WIN} of them open the scientific victory. Votes make friends, and friends make the diplomatic one.`, `기술은 하나하나 규칙을 유리하게 바꾸고, ${TECH_WIN}개를 모으면 과학 승리의 길이 열려요. 표결은 친구를 만들고, 친구는 외교 승리의 밑거름이에요.`, `Каждая технология меняет правила в вашу пользу, а ${TECH_WIN} открывают научную победу. Голоса дают друзей, а друзья дипломатическую.`, `每项科技都让规则对您有利，集齐 ${TECH_WIN} 项便开启科学胜利。投票赢得朋友，朋友成就外交胜利。`],
    goals: [
      { id: 'research', text: ['Start a research project', '연구 하나 시작하기', 'Начните исследование', '启动一项研究'], go: { tab: 'science' }, done: (_, p) => !!p.projects?.length || !!p.research?.length },
      { id: 'vote', text: ['Vote in the World Assembly', '세계 총회에서 투표하기', 'Проголосуйте в Ассамблее', '在世界大会投票'], go: { tab: 'assembly' }, open: (s) => s.turn === 2 && sessionOpen(s) && !!s.assembly?.proposals.length, done: (s, p) => !!s.assembly?.proposals.some((x) => x.votes[p.id]) }] },
  { from: 3, title: ['The neighbours', '이웃 나라들', 'Соседи', '邻国'],
    story: ['Two ambassadors are in the waiting room. One smiles. The other keeps looking at the map on the wall.', '대기실에 대사 두 명이 와 있어요. 한 명은 웃고 있고, 다른 한 명은 벽의 지도만 바라봐요.', 'В приёмной два посла. Один улыбается. Другой не сводит глаз с карты на стене.', '两位大使正在等候室。一位面带微笑，另一位一直盯着墙上的地图。'],
    why: ['Friends attack less, trade more and lend their armies. One quiet border is worth a whole division.', '친한 나라는 덜 공격하고, 더 많이 거래하고, 군대도 빌려줘요. 조용한 국경 하나가 사단 하나만큼 값져요.', 'Друзья реже нападают, больше торгуют и помогают войсками. Одна тихая граница стоит целой дивизии.', '友邦更少进攻、更多贸易，还会出兵相助。一段安宁的边境抵得上一个师。'],
    goals: [
      { id: 'embassy', text: ['Open an embassy', '대사관 열기', 'Откройте посольство', '开设一座大使馆'], go: { tab: 'assembly', el: '.section.relations' }, done: (_, p) => !!p.embassies?.length },
      { id: 'treaty', text: ['Draft a treaty with a neighbour', '이웃 나라에 조약 제안하기', 'Предложите договор соседу', '向邻国提议一项条约'], go: { tab: 'assembly', el: '.section.treaties' }, done: (s, p) => (s.treaties ?? []).some((t) => t.parties.includes(p.id) && t.signatures.some((x) => x.by === p.id)) }] },
  { from: 4, title: ['Bread and light', '빵과 불빛', 'Хлеб и свет', '面包与灯火'],
    story: ['People forgive a lost battle sooner than an empty table or a dark street.', '국민은 진 전투보다 빈 식탁과 어두운 거리를 더 용서하지 못해요.', 'Проигранный бой простят скорее, чем пустой стол и тёмную улицу.', '比起一场败仗，人们更难原谅空荡的餐桌和漆黑的街道。'],
    why: ['Hunger, power cuts and rising prices pull stability down. Below 50 your income shrinks, and every victory slows.', '굶주림, 정전, 물가 상승은 안정도를 끌어내려요. 50보다 낮으면 수입이 줄고 모든 승리가 늦어져요.', 'Голод, отключения и рост цен снижают стабильность. Ниже 50 падает доход, и любая победа отдаляется.', '饥荒、停电与物价上涨会拉低稳定度。低于 50 时收入减少，一切胜利都会推迟。'],
    goals: [
      { id: 'grain', text: ['Fill the grain reserve (three turns of food)', '곡물 비축 채우기 (3턴 치 식량)', 'Наполните запас зерна (на три хода)', '备足粮食储备（三回合口粮）'], go: { tab: 'trade', el: '.section.newoffer' }, done: (s, p) => p.res.grain >= foodReserveTarget(s, p.id) },
      { id: 'light', text: ['No power cuts', '정전 없애기', 'Без отключений света', '杜绝停电'], go: { tab: 'economy', econ: 'energy' }, done: (_, p) => (p.energy?.last?.short ?? 1) <= 0 }] },
  { from: PATH_FROM, title: ['The crossroads', '갈림길', 'Перекрёсток', '十字路口'],
    story: ['The square outside is full tonight. They are not shouting. They want to know who we are going to be.', '오늘 밤 광장이 가득 찼어요. 외치는 사람은 없어요. 우리가 어떤 나라가 될지 듣고 싶어 해요.', 'Площадь сегодня полна. Никто не кричит. Люди хотят знать, кем мы станем.', '今晚广场上人山人海。没有人呐喊，他们只想知道我们将成为怎样的国家。'],
    why: ['A path gives strengths, a weakness and victories of its own, and closes the others. Choose what already suits your land.', '노선은 강점과 약점, 전용 승리를 주는 대신 다른 승리를 닫아요. 지금 우리 땅에 어울리는 쪽을 고르세요.', 'Путь даёт сильные стороны, слабость и свои победы, но закрывает другие. Выбирайте то, что подходит вашей земле.', '道路带来优势、弱点与专属胜利，同时关闭其他胜利。请选择适合本国的方向。'],
    goals: [{ id: 'path', text: ['Choose a national path', '국가 노선 고르기', 'Выберите путь страны', '选择国家道路'], go: { tab: 'nation', el: '.section.path' }, done: (_, p) => !!p.path }] },
  { from: PATH_FROM + 1, title: ['The road ahead', '앞으로의 길', 'Дорога вперёд', '前路'],
    story: ['The map on your wall has fresh ink on it. Some of it is ours.', '벽에 걸린 지도에 새 잉크가 번졌어요. 그중에는 우리가 그은 선도 있어요.', 'На карте в кабинете свежие чернила. Часть линий наша.', '您墙上的地图添了新墨，其中有几笔出自我们之手。'],
    why: ['Look at the percentages every few turns. Push the highest one, and watch for rivals above 60%. The first election comes between turns 9 and 12, so mind your approval early.', '몇 턴마다 퍼센트를 확인하세요. 가장 높은 길을 밀고, 60%를 넘은 나라를 견제하세요. 첫 선거는 9~12턴에 있으니 지지율도 미리 챙기세요.', 'Раз в несколько ходов смотрите на проценты. Продвигайте самый высокий и следите за соперниками выше 60%. Первые выборы пройдут между 9-м и 12-м ходом, так что заранее берегите поддержку.', '每隔几回合查看百分比，全力推进最高的一项，并警惕超过 60% 的对手。首次选举在第 9 至 12 回合之间，请提早维护支持率。'],
    goals: [{ id: 'roads', text: ['Look at your roads to victory', '승리로 가는 길 살펴보기', 'Изучите пути к победе', '查看胜利之路'], go: { tab: 'nation', el: '.section.roads' } }] },
];

// ---------- the last page ----------
export const EPILOGUE: Record<'power' | 'trade' | 'culture' | 'self' | 'won' | 'lost' | 'fallen', M> = {
  power: ['The maps are printed with our ink now. I hope we rule more kindly than we won.', '이제 지도는 우리 잉크로 인쇄돼요. 이긴 방식보다 더 따뜻하게 다스리기를 바라요.', 'Теперь карты печатают нашими чернилами. Пусть править мы будем мягче, чем побеждали.', '如今地图用我们的墨水印制。愿我们的统治比取胜时更仁慈。'],
  trade: ['Every contract in the world ends with our signature. Not one city burned for it.', '세계의 모든 계약서 끝에 우리 서명이 있어요. 그걸 위해 불탄 도시는 하나도 없었고요.', 'Под каждым договором мира стоит наша подпись. Ни один город ради этого не сгорел.', '世上每份契约都以我们的签名作结，而没有一座城市为此燃烧。'],
  culture: ['Children across the ocean are humming our songs. That border no army can move.', '바다 건너 아이들이 우리 노래를 흥얼거려요. 그 국경은 어떤 군대도 옮길 수 없어요.', 'Дети за океаном напевают наши песни. Эту границу не сдвинет ни одна армия.', '大洋彼岸的孩子哼着我们的歌。那条边界，任何军队都无法移动。'],
  self: ['They closed every door, and our lights stayed on. That is the whole story.', '모두가 문을 닫았지만 우리의 불은 꺼지지 않았어요. 그게 이 이야기의 전부예요.', 'Перед нами закрыли все двери, а свет у нас не погас. Вот и вся история.', '他们关上了所有的门，而我们的灯火从未熄灭。这就是全部的故事。'],
  won: ['Ten winters after the borders fell, the new age has our name. Thank you for the decisions.', '국경이 무너지고 여러 겨울이 지나, 새 시대에 우리 이름이 붙었어요. 어려운 결정을 내려 주셔서 고마워요.', 'Границы пали, прошли зимы, и новая эпоха носит наше имя. Спасибо за ваши решения.', '国界崩塌后历经数个寒冬，新时代以我们命名。感谢您做出的每个决定。'],
  lost: ['This age belongs to {a}. But the country is still here, and so am I. Shall we try again?', '이번 시대는 {a}의 것이 됐어요. 그래도 나라는 남아 있고, 저도 있어요. 다시 해 볼까요?', 'Эта эпоха принадлежит {a}. Но страна жива, и я здесь. Попробуем снова?', '这个时代属于 {a}。但国家还在，我也还在。要再试一次吗？'],
  fallen: ['The capital has fallen. I took the map off the wall before we left. We will need it again.', '수도가 함락됐어요. 떠나기 전에 벽의 지도를 떼어 왔어요. 다시 필요할 테니까요.', 'Столица пала. Карту со стены мы унесли с собой. Она нам ещё понадобится.', '首都陷落了。离开前，我取下了墙上的地图。我们还会用到它。'],
};
