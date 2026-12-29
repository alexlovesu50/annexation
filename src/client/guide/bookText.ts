/** The handbook: what can be done in each step of a turn, what matters as the game goes on, and what wins it. */
import { CULTURE_LEAD, CULTURE_WIN, DIPLO, ECON_TURNS, ENDURE_TURNS, HOLD_TURNS, MIL_BATTLES, MIL_WINRATE, RESOLUTIONS_WIN, SPHERE_WINS, TECH_WIN } from '../../shared/engine/victory';
import { PATH_FROM, PATH_WALK } from '../../shared/paths';
import type { Phase } from '../../shared/types';
import type { Go } from './brief';
import type { M } from './say';

export interface Act { text: M; go?: Go }
export interface Page { icon: string; title: M; intro: M; acts: Act[]; why: M }

export const B = {
  title: ['Handbook', '안내서', 'Справочник', '手册'],
  turn: ['One turn', '한 턴의 흐름', 'Один ход', '一个回合'],
  time: ['Turn by turn', '턴별 할 일', 'По ходам', '逐回合指南'],
  win: ['How to win', '이기는 법', 'Как победить', '如何获胜'],
  help: ['When things go wrong', '곤란할 때', 'Если всё плохо', '遇到麻烦时'],
  now: ['now', '지금', 'сейчас', '当前'],
  can: ['What you can do', '할 수 있는 일', 'Что можно сделать', '可以做什么'],
  helps: ['How it helps you win', '승리에 어떻게 도움이 될까요', 'Как это помогает победить', '对胜利有何帮助'],
  replay: ['Watch the opening again', '첫 이야기 다시 보기', 'Посмотреть вступление', '重看开场故事'],
  again: ['Start the first-turns guide again', '처음 안내 다시 받기', 'Начать обучение заново', '重新开始新手引导'],
  hold: ['A victory other than conquest must be kept for {n} turns after it is reached. Everyone is warned.', '정복이 아닌 승리는 조건을 채운 뒤 {n}턴 동안 지켜야 해요. 그때 모든 나라에 경고가 가요.', 'Любую победу, кроме завоевания, нужно удержать {n} ходов. Все получат предупреждение.', '除征服外，达成胜利条件后须保持 {n} 回合，届时各国都会收到警告。'],
  closed: ['closed by your path', '고른 노선 때문에 닫힘', 'закрыта вашим путём', '因所选道路关闭'],
  ownPath: ['only on the path: {p}', '{p} 노선 전용', 'только на пути: {p}', '仅限道路：{p}'],
} satisfies Record<string, M>;

// ---------- one turn ----------
export const TURN: (Page & { phases: Phase[] })[] = [
  { phases: ['econ_reconstitute'], icon: '🧺', title: ['Collect', '수입', 'Сбор', '收入'],
    intro: ['Cities pay taxes; fields, mines and wells give resources. Your infantry in enemy cities annexes two of them.', '도시에서 세금이, 농지·광산·유정에서 자원이 들어와요. 적 도시에 있는 우리 보병은 도시 2곳을 합병해요.', 'Города платят налоги, поля, рудники и скважины дают ресурсы. Ваша пехота во вражеских городах присоединяет два из них.', '城市缴纳税款，农田、矿山与油井提供资源。驻扎在敌方城市的步兵会吞并两座城市。'],
    acts: [{ text: ['Read the chief of staff\'s report', '비서실장의 보고 읽기', 'Прочтите доклад главы аппарата', '阅读幕僚长的汇报'], go: { tab: 'command' } }, { text: ['Raze an enemy city instead of annexing it', '합병 대신 적 도시 파괴하기', 'Разрушить вражеский город вместо присоединения', '摧毁敌方城市而非吞并'] }],
    why: ['More cities mean more money every turn, and that feeds every road to victory.', '도시가 늘면 턴마다 돈이 더 들어오고, 그 돈이 모든 승리의 밑천이에요.', 'Больше городов, больше денег каждый ход: это питает любую победу.', '城市越多，每回合资金越多，这是一切胜利的根基。'] },
  { phases: ['econ_upkeep'], icon: '🧾', title: ['Upkeep', '유지비', 'Содержание', '维持费'],
    intro: ['The army is paid automatically if you can afford it.', '돈이 있으면 군대 유지비가 자동으로 나가요.', 'Армия оплачивается сама, если хватает денег.', '资金充足时自动支付军费。'],
    acts: [{ text: ['Disband units you cannot pay for', '감당 못 할 유닛 해산하기', 'Распустить войска, которые не по карману', '解散无力维持的部队'], go: { tab: 'command' } }],
    why: ['An army you cannot feed costs you the money that wins games. Keep what you need to hold your borders.', '먹여 살리지 못하는 군대는 이길 돈을 갉아먹어요. 국경을 지킬 만큼만 두세요.', 'Лишняя армия съедает деньги, которые приносят победу. Держите столько, сколько нужно границам.', '养不起的军队会吞掉取胜的资金，只保留守边所需即可。'] },
  { phases: ['econ_purchase'], icon: '🛒', title: ['Buy', '구매', 'Покупки', '采购'],
    intro: ['The longest step: almost everything outside the battlefield happens here.', '가장 긴 단계예요. 전장 밖의 일은 거의 다 여기서 해요.', 'Самый долгий этап: почти всё вне поля боя происходит здесь.', '最长的阶段：战场之外的事几乎都在这里完成。'],
    acts: [
      { text: ['Buy units, cities, wells, mines and farmland on your city tiles', '도시가 있는 영토에서 유닛·도시·유정·광산·농지 사기', 'Покупать войска, города, скважины, рудники и поля', '在有城市的地区购买部队、城市、油井、矿山与农田'], go: { tab: 'command', el: '.section.recruit' } },
      { text: ['Raise a territory\'s infrastructure to make room for more cities', '영토의 기반시설을 올려 도시 자리 늘리기', 'Развивать инфраструктуру, чтобы на земле помещалось больше городов', '提升地区基础设施，容纳更多城市'], go: { tab: 'command', el: '.section.recruit' } },
      { text: ['Research technologies', '기술 연구하기', 'Исследовать технологии', '研究科技'], go: { tab: 'science' } },
      { text: ['Set the taxes: more money now, or more votes and growth', '세금 정하기: 지금 돈을 더 걷을지, 지지율과 성장을 챙길지', 'Задать налоги: больше денег сейчас или больше голосов и роста', '设定税收：眼下多收钱，还是换取民心与增长'], go: { tab: 'economy', econ: 'taxes' } },
      { text: ['Borrow with bonds, save in gold, buy shares', '국채로 빌리고, 금으로 모으고, 주식 사기', 'Занимать облигациями, копить в золоте, покупать акции', '发行国债、储备黄金、购买股票'], go: { tab: 'economy', econ: 'treasury' } },
      { text: ['Trade with other nations', '다른 나라와 거래하기', 'Торговать с другими странами', '与他国贸易'], go: { tab: 'trade' } },
      { text: ['Table a resolution and vote, open embassies, sign treaties', '결의안 내고 투표하기, 대사관 열기, 조약 맺기', 'Вносить резолюции и голосовать, открывать посольства, подписывать договоры', '提出决议并投票、开设使馆、签署条约'], go: { tab: 'assembly' } },
      { text: ['Commission great works and landmarks', '예술 작품과 랜드마크 의뢰하기', 'Заказывать шедевры и достопримечательности', '委托创作杰作与地标'], go: { tab: 'nation' } }],
    why: ['This is where culture, science, money and friends are made. Buy a little of what your chosen victory needs every turn, and stay under 1.25 times your output or prices rise.', '문화, 과학, 돈, 친구가 모두 여기서 만들어져요. 목표로 삼은 승리에 필요한 것을 턴마다 조금씩 사고, 생산량의 1.25배를 넘기지 않아야 물가가 안 올라요.', 'Здесь рождаются культура, наука, деньги и друзья. Каждый ход берите понемногу то, что нужно вашей победе, и не тратьте больше 1,25 выпуска, иначе цены вырастут.', '文化、科学、资金与友谊都在此形成。每回合购入所选胜利所需之物，并将支出控制在产出的 1.25 倍以内，否则物价会上涨。'] },
  { phases: ['mil_move'], icon: '🧭', title: ['Move', '이동', 'Движение', '移动'],
    intro: ['Nations move in turns, round the table, until everyone is finished.', '나라들이 돌아가며 움직이고, 모두 끝낼 때까지 반복해요.', 'Страны ходят по очереди, пока все не закончат.', '各国轮流行动，直到全部结束。'],
    acts: [
      { text: ['Select units, then tap a green tile to move or a red one to attack', '유닛을 고르고 초록 칸으로 이동, 빨간 칸으로 공격하기', 'Выберите войска: зелёная клетка для хода, красная для атаки', '选择部队，点绿色格移动，点红色格进攻'], go: { tab: 'command' } },
      { text: ['Send bombers at one facility, or fire missiles', '폭격기로 시설 하나만 노리거나 미사일 쏘기', 'Бомбить отдельный объект или запустить ракеты', '轰炸单一设施或发射导弹'], go: { tab: 'military' } }],
    why: ['Taking a capital removes a rival and half its treasury. But each war tires your people and sours relations.', '수도를 점령하면 경쟁자가 사라지고 금고 절반을 얻어요. 대신 전쟁은 국민을 지치게 하고 관계를 해쳐요.', 'Взятая столица убирает соперника и даёт половину его казны. Но война утомляет народ и портит отношения.', '攻占首都可淘汰对手并夺取其半数国库，但战争会使国民疲惫、关系恶化。'] },
  { phases: ['mil_combat', 'mil_aftermove'], icon: '⚔', title: ['Battle', '전투', 'Бой', '战斗'],
    intro: ['Every attacked territory is fought out on its real terrain.', '공격받은 영토마다 실제 지형에서 전투가 벌어져요.', 'За каждую атакованную территорию идёт бой на реальной местности.', '每个遭到进攻的地区都会在真实地形上展开战斗。'],
    acts: [{ text: ['Give orders, or leave them to the AI', '직접 명령하거나 AI에게 맡기기', 'Командовать самому или доверить ИИ', '亲自下令或交给 AI'], go: { tab: 'command' } }, { text: ['Agree on peace before the fight', '싸우기 전에 평화 합의하기', 'Договориться о мире до боя', '开战前达成和平'] }],
    why: ['Battles won count toward Military supremacy and the Sphere of influence. Lost ones cost stability.', '이긴 전투는 군사 패권과 세력권 승리에 쌓여요. 진 전투는 안정도를 깎아요.', 'Победы в боях идут в зачёт военного превосходства и сферы влияния. Поражения снижают стабильность.', '胜仗计入军事霸权与势力范围，败仗会降低稳定度。'] },
  { phases: ['mil_noncombat'], icon: '⛺', title: ['Regroup', '재정비', 'Перегруппировка', '整编'],
    intro: ['Units that did not fight may still move.', '싸우지 않은 유닛은 아직 움직일 수 있어요.', 'Войска, не бывшие в бою, ещё могут двигаться.', '未参战的部队仍可移动。'],
    acts: [{ text: ['Land aircraft on friendly land or a carrier', '항공기를 아군 땅이나 항공모함에 착륙시키기', 'Посадить авиацию на свою землю или авианосец', '让飞机降落在友方陆地或航母上'], go: { tab: 'command' } }, { text: ['Bring garrisons back to cities on the border', '국경 도시로 수비 병력 돌려놓기', 'Вернуть гарнизоны в приграничные города', '将守军调回边境城市'], go: { tab: 'command' } }],
    why: ['A guarded border keeps your cities, and your cities keep you in the race.', '국경을 지켜야 도시가 남고, 도시가 남아야 승리도 남아요.', 'Защищённая граница бережёт города, а города держат вас в гонке.', '守住边境才能守住城市，守住城市才有胜算。'] },
];

// ---------- as the game goes on ----------
export const TIMES: (Page & { from: number; to: number })[] = [
  { from: 0, to: 0, icon: '🗺', title: ['Before turn 1: founding', '시작 전: 건국', 'До 1-го хода: основание', '开局前：建国'],
    intro: ['Capital, cities, army: where you put them decides your first ten turns.', '수도, 도시, 군대를 어디에 두느냐가 처음 열 턴을 좌우해요.', 'Столица, города, армия: их место решает первые десять ходов.', '首都、城市、军队的位置决定您的前十回合。'],
    acts: [{ text: ['Put the capital inland, near grain and oil', '수도는 내륙에, 곡물과 석유 가까이', 'Столица в глубине, рядом с зерном и нефтью', '首都设在内陆，靠近粮食与石油'] }, { text: ['Spread cities over different resources', '도시는 여러 자원 지대에 나눠 두기', 'Города на разных ресурсах', '城市分布于不同资源地'] }],
    why: ['Resources near home mean less trade and a shorter border to defend.', '자원이 가까우면 사 올 것도, 지킬 국경도 줄어요.', 'Ресурсы под боком: меньше закупок и короче граница.', '资源近在咫尺，既少依赖贸易，防线也更短。'] },
  { from: 1, to: 2, icon: '🌱', title: ['Turns 1–2: getting going', '1~2턴: 기초 다지기', 'Ходы 1–2: разгон', '第 1–2 回合：起步'],
    intro: ['Grow first. Nobody is strong enough to end the game yet.', '먼저 키우세요. 아직 게임을 끝낼 만큼 강한 나라는 없어요.', 'Сначала рост. Закончить игру пока не под силу никому.', '先求发展，目前还没有谁能终结游戏。'],
    acts: [{ text: ['Buy wells, mines and cities before many units', '유닛보다 유정·광산·도시 먼저 사기', 'Скважины, рудники и города важнее войск', '优先购买油井、矿山与城市，而非大量部队'], go: { tab: 'command' } }, { text: ['Start your first research', '첫 연구 시작하기', 'Начать первое исследование', '启动首个研究'], go: { tab: 'science' } }, { text: ['Vote at the first Assembly (turn 2)', '첫 총회에서 투표하기 (2턴)', 'Голосовать на первой Ассамблее (ход 2)', '在首届大会投票（第 2 回合）'], go: { tab: 'assembly' } }],
    why: ['What you build now pays every single turn until the end.', '지금 지은 것은 게임이 끝날 때까지 턴마다 돌아와요.', 'Построенное сейчас окупается каждый ход до конца.', '现在的建设会在此后每个回合带来回报。'] },
  { from: 3, to: 4, icon: '🤝', title: ['Turns 3–4: neighbours', '3~4턴: 이웃 다지기', 'Ходы 3–4: соседи', '第 3–4 回合：睦邻'],
    intro: ['Armies reach the borders about now.', '이쯤이면 군대들이 국경에 닿기 시작해요.', 'Примерно сейчас армии выходят к границам.', '各国军队此时开始抵达边境。'],
    acts: [{ text: ['Sign a non-aggression pact with one neighbour', '이웃 하나와 불가침 조약 맺기', 'Подписать пакт о ненападении с соседом', '与一个邻国签订互不侵犯条约'], go: { tab: 'assembly', el: '.section.treaties' } }, { text: ['Garrison the other border', '나머지 국경에 병력 두기', 'Укрепить другую границу', '在另一侧边境驻军'], go: { tab: 'military' } }, { text: ['Fill the grain reserve and cover your power demand', '곡물 비축과 전력 채우기', 'Наполнить запас зерна и покрыть спрос на энергию', '备足粮食并满足用电需求'], go: { tab: 'economy', econ: 'energy' } }],
    why: ['One friend and one guarded border let you spend on winning instead of surviving.', '친구 하나와 든든한 국경 하나면, 버티는 대신 이기는 데 돈을 쓸 수 있어요.', 'Один друг и одна крепкая граница позволят тратить на победу, а не на выживание.', '一位盟友加一条稳固边境，便可把资金用于取胜而非求生。'] },
  { from: 5, to: 9, icon: '🧭', title: ['Turns 5–9: the path', '5~9턴: 노선 정하기', 'Ходы 5–9: путь', '第 5–9 回合：抉择'],
    intro: [`From turn ${PATH_FROM} you may choose a national path. Its own victories open ${PATH_WALK} turns later, so choosing early pays.`, `${PATH_FROM}턴부터 국가 노선을 고를 수 있어요. 전용 승리는 ${PATH_WALK}턴 뒤에 열리니 일찍 고를수록 좋아요.`, `С хода ${PATH_FROM} можно выбрать путь страны. Его победы откроются через ${PATH_WALK} ходов: чем раньше, тем лучше.`, `从第 ${PATH_FROM} 回合起可选择国家道路。其专属胜利在 ${PATH_WALK} 回合后开启，越早选择越有利。`],
    acts: [{ text: ['Choose a national path', '국가 노선 고르기', 'Выбрать путь страны', '选择国家道路'], go: { tab: 'nation', el: '.section.path' } }, { text: ['Research what your path needs', '노선에 맞는 기술 연구하기', 'Исследовать нужное вашему пути', '研究所选道路需要的科技'], go: { tab: 'science' } }, { text: ['Commission a great work each turn if you can', '여유가 되면 턴마다 예술 작품 의뢰하기', 'По возможности заказывать шедевр каждый ход', '如有余力，每回合委托一件杰作'], go: { tab: 'nation' } }],
    why: ['A nation that does everything a little reaches nothing first.', '모든 걸 조금씩 하는 나라는 무엇도 먼저 이루지 못해요.', 'Кто делает всего понемногу, ни в чём не будет первым.', '样样都做一点的国家，哪样都无法率先达成。'] },
  { from: 10, to: 17, icon: '⚙', title: ['Turns 10–17: pulling ahead', '10~17턴: 앞서 나가기', 'Ходы 10–17: рывок', '第 10–17 回合：拉开差距'],
    intro: ['Everyone\'s road is visible now, yours included.', '이제 모두의 길이 드러나요. 우리 길도요.', 'Теперь видны пути всех, и ваш тоже.', '各国的道路已经明朗，您的也不例外。'],
    acts: [{ text: ['Check every nation\'s percentages', '모든 나라의 퍼센트 확인하기', 'Проверить проценты всех стран', '查看各国的进度百分比'], go: { tab: 'nation', el: '.section.roads' } }, { text: ['Slow the leader: votes, tariffs, spies', '선두 견제하기: 표결, 관세, 첩보', 'Тормозить лидера: голоса, пошлины, шпионы', '牵制领先者：投票、关税、间谍'], go: { tab: 'assembly' } }, { text: ['Win the election: keep prices and weariness low', '선거 이기기: 물가와 전쟁 피로 낮추기', 'Выиграть выборы: держать цены и усталость низкими', '赢得选举：压低物价与厌战情绪'], go: { tab: 'nation', el: '.section.soc' } }],
    why: ['Stopping a rival at 80% is worth as much as your own next 20%.', '80%까지 온 경쟁자를 막는 일은 우리가 20%를 더 가는 것만큼 값져요.', 'Остановить соперника на 80% так же ценно, как пройти свои 20%.', '在 80% 处拦住对手，与自己再推进 20% 同样重要。'] },
  { from: 18, to: 999, icon: '🏁', title: ['Turn 18 on: the finish', '18턴 이후: 마무리', 'С 18-го хода: финиш', '第 18 回合起：收官'],
    intro: [`Reaching a victory is not enough: it must be kept for ${HOLD_TURNS} turns while everyone tries to break it.`, `조건을 채우는 것만으로는 부족해요. 모두가 막으려는 ${HOLD_TURNS}턴 동안 지켜야 해요.`, `Достичь победы мало: её нужно удержать ${HOLD_TURNS} ходов, пока все пытаются помешать.`, `达成条件还不够，须在众人阻挠下保持 ${HOLD_TURNS} 回合。`],
    acts: [{ text: ['Before the last step, guard the capital and sign pacts', '마지막 걸음 전에 수도를 지키고 조약 맺기', 'Перед последним шагом укрепить столицу и заключить пакты', '最后一步前守好首都并签订条约'], go: { tab: 'assembly', el: '.section.treaties' } }, { text: ['Break a rival\'s hold: one lost condition resets it', '상대의 유지 깨기: 조건 하나만 무너져도 처음부터예요', 'Сорвать удержание соперника: одно потерянное условие обнуляет счёт', '打断对手的保持期：任一条件失去即归零'], go: { tab: 'nation', el: '.section.roads' } }],
    why: ['The last five turns are defended, not raced.', '마지막 다섯 턴은 달리는 시간이 아니라 지키는 시간이에요.', 'Последние пять ходов не бегут, а обороняют.', '最后五个回合拼的是防守，而非速度。'] },
];

// ---------- victories ----------
export interface Win { id: string; icon: string; need: M; how: Act[]; path?: 'power' | 'trade' | 'self' }
const pc = Math.round(MIL_WINRATE * 100);
export const WINS: Win[] = [
  { id: 'conquest', icon: '🚩', need: ['Be the last nation with a capital, or hold every strategic resource tile.', '수도를 가진 마지막 나라가 되거나, 전략 자원 영토를 모두 차지하세요.', 'Останьтесь последней страной со столицей или займите все клетки стратегических ресурсов.', '成为最后拥有首都的国家，或占据所有战略资源地区。'],
    how: [{ text: ['Infantry annexes, so bring it behind the tanks', '합병은 보병이 해요. 전차 뒤에 꼭 데려가세요', 'Присоединяет пехота: ведите её за танками', '吞并要靠步兵，让其紧随坦克'], go: { tab: 'military' } }] },
  { id: 'military', icon: '⚔', need: [`Fight ${MIL_BATTLES} battles, win ${pc}% of them, and have the strongest military.`, `전투를 ${MIL_BATTLES}번 치르고 ${pc}% 이상 이기며, 군사력 1위가 되세요.`, `Проведите ${MIL_BATTLES} боёв, выиграйте ${pc}% и имейте сильнейшую армию.`, `进行 ${MIL_BATTLES} 场战斗，胜率达 ${pc}%，且军力第一。`],
    how: [{ text: ['Attack only where you clearly outnumber the defender', '확실히 유리한 곳만 공격하기', 'Атакуйте лишь при явном перевесе', '只在明显占优处进攻'], go: { tab: 'command' } }, { text: ['Research weapons and build steadily', '무기를 연구하고 꾸준히 늘리기', 'Изучайте оружие и стройте постоянно', '研究武器并持续建军'], go: { tab: 'science' } }] },
  { id: 'econ', icon: '🏦', need: [`Hold four marks for ${ECON_TURNS} turns: a bond yield within 1 point of the lowest, highest stock index, your bonds held by two thirds of the other nations, and the reserve currency. Your military must be in the top two.`, `네 가지를 ${ECON_TURNS}턴 유지하세요: 세계 최저와 1%p 이내인 국채 금리, 가장 높은 주가지수, 다른 나라의 3분의 2가 가진 우리 국채, 기축통화 지위. 군사력은 2위 안에 들어야 해요.`, `Удержите ${ECON_TURNS} ходов четыре признака: доходность облигаций в пределах 1 пункта от низшей, высший индекс, ваши облигации у двух третей других стран и статус резервной валюты. Армия — в первой двойке.`, `连续 ${ECON_TURNS} 回合保持四项：国债收益率与最低相差 1 个百分点以内、股指最高、三分之二的他国持有您的国债、储备货币地位。军力须在前两名。`],
    how: [{ text: ['Keep debt and prices low, and pay on time', '빚과 물가를 낮추고 제때 갚기', 'Держите долг и цены низкими, платите вовремя', '压低债务与物价并按时偿还'], go: { tab: 'economy', econ: 'treasury' } }, { text: ['The reserve currency grows by itself: trade all along, gold at first, then bonds abroad and trust', '기축통화는 저절로 떠올라요. 무역은 늘 중요하고, 처음엔 금, 그다음엔 국채와 신뢰를 쌓으세요', 'Резервная валюта растёт сама: торговля нужна всегда, сперва ещё золото, затем облигации и доверие', '储备货币自然形成：贸易始终重要，先积累黄金，再靠国债与信任'], go: { tab: 'economy', econ: 'bank' } }, { text: ['A currency accord in the Assembly speeds it up', '총회에서 통화 협정을 맺으면 더 빨라져요', 'Валютное соглашение в Ассамблее ускорит это', '在大会缔结货币协定可加快进程'], go: { tab: 'assembly' } }] },
  { id: 'culture', icon: '🎭', need: [`Reach ${CULTURE_WIN} culture and ${CULTURE_LEAD} times any other nation.`, `문화 ${CULTURE_WIN}에 도달하고, 다른 어떤 나라보다 ${CULTURE_LEAD}배 앞서세요.`, `Наберите ${CULTURE_WIN} культуры и в ${CULTURE_LEAD} раза больше любой другой страны.`, `文化达到 ${CULTURE_WIN}，且为任何他国的 ${CULTURE_LEAD} 倍。`],
    how: [{ text: ['Commission great works and build cultural centres', '예술 작품 의뢰하고 문화 시설 짓기', 'Заказывайте шедевры и стройте культурные центры', '委托杰作并兴建文化中心'], go: { tab: 'nation' } }, { text: ['Research Fine Arts, Broadcasting and the Internet', '순수 예술, 방송, 인터넷 연구하기', 'Изучите искусства, вещание и интернет', '研究美术、广播与互联网'], go: { tab: 'science' } }] },
  { id: 'diplo', icon: '🕊', need: [`Pass ${RESOLUTIONS_WIN} of your resolutions, hold a permanent council seat, ${DIPLO.landmarks} landmarks, press freedom ${DIPLO.press}, stability ${DIPLO.stability}, and no enemies.`, `내 결의안 ${RESOLUTIONS_WIN}개 통과, 상임이사국 지위, 랜드마크 ${DIPLO.landmarks}개, 언론 자유 ${DIPLO.press}, 안정도 ${DIPLO.stability}, 그리고 적대국이 없어야 해요.`, `Проведите ${RESOLUTIONS_WIN} своих резолюций, займите постоянное место в Совете, постройте ${DIPLO.landmarks} достопримечательностей, свобода прессы ${DIPLO.press}, стабильность ${DIPLO.stability} и ни одного врага.`, `通过 ${RESOLUTIONS_WIN} 项自己的决议、拥有常任理事国席位、${DIPLO.landmarks} 座地标、新闻自由 ${DIPLO.press}、稳定度 ${DIPLO.stability}，且没有敌国。`],
    how: [{ text: ['Table a resolution at every session', '회기마다 결의안 내기', 'Вносите резолюцию на каждой сессии', '每届会议都提出决议'], go: { tab: 'assembly' } }, { text: ['Embassies and aid buy influence and goodwill', '대사관과 원조로 영향력과 호감 쌓기', 'Посольства и помощь дают влияние и доверие', '使馆与援助换来影响力和好感'], go: { tab: 'assembly' } }] },
  { id: 'science', icon: '🚀', need: [`Research ${TECH_WIN} technologies and master geostationary orbit.`, `기술 ${TECH_WIN}개를 연구하고 정지궤도 기술까지 익히세요.`, `Изучите ${TECH_WIN} технологий и освойте геостационарную орбиту.`, `研究 ${TECH_WIN} 项科技并掌握地球静止轨道。`],
    how: [{ text: ['Never leave a laboratory empty', '연구실을 비워 두지 않기', 'Не оставляйте лаборатории пустыми', '不让实验室闲置'], go: { tab: 'science' } }, { text: ['Build a launch pad and test early: failures teach', '발사대를 짓고 일찍 시험하기. 실패도 배움이에요', 'Постройте стартовую площадку и испытывайте рано: неудачи учат', '尽早建发射台并试射，失败亦是经验'], go: { tab: 'military' } }] },
  { id: 'sphere', path: 'power', icon: '🦅', need: [`Hold half of the other nations in your sphere, have the strongest military and ${SPHERE_WINS} battles won.`, `다른 나라의 절반을 세력권에 두고, 군사력 1위와 전투 ${SPHERE_WINS}승을 채우세요.`, `Держите половину стран в своей сфере, имейте сильнейшую армию и ${SPHERE_WINS} побед.`, `将半数他国纳入势力范围，军力第一，并赢得 ${SPHERE_WINS} 场战斗。`],
    how: [{ text: ['Nations with under half your forces and no strong ally fall into it', '군사력이 우리의 절반도 안 되고 강한 동맹이 없는 나라가 세력권에 들어와요', 'В неё попадают страны слабее вас вдвое без сильного союзника', '军力不足您一半且无强盟的国家会落入其中'], go: { tab: 'military' } }] },
  { id: 'hub', path: 'trade', icon: '⚖', need: ['Hold a year of output in wealth, trade the most, be friends with two thirds of the world, and stay at peace.', '1년 치 생산만큼 재산을 모으고, 교역량 1위에, 세계의 3분의 2와 친하며, 평화를 지키세요.', 'Накопите годовой выпуск, торгуйте больше всех, дружите с двумя третями мира и живите в мире.', '积累相当于一年产出的财富，贸易量第一，与三分之二的国家友好，并保持和平。'],
    how: [{ text: ['Save, lend and keep tariffs low', '모으고, 빌려주고, 관세는 낮게', 'Копите, давайте в долг, держите пошлины низкими', '储蓄、放贷并维持低关税'], go: { tab: 'economy', econ: 'bank' } }] },
  { id: 'endure', path: 'self', icon: '🌾', need: [`For ${ENDURE_TURNS} turns: full grain reserve, no oil bought or power cuts, no bonds abroad, stability 80, and output near the world average.`, `${ENDURE_TURNS}턴 동안: 곡물 비축 완비, 석유 수입과 정전 없음, 해외 보유 국채 없음, 안정도 80, 세계 평균에 가까운 생산.`, `${ENDURE_TURNS} ходов подряд: полный запас зерна, без закупок нефти и отключений, без облигаций за рубежом, стабильность 80 и выпуск около среднего.`, `连续 ${ENDURE_TURNS} 回合：粮储充足、不购油不停电、国债不外流、稳定度 80、产出接近世界均值。`],
    how: [{ text: ['Build farmland and power plants early', '농지와 발전소를 일찍 짓기', 'Рано стройте поля и электростанции', '尽早建设农田与发电厂'], go: { tab: 'economy', econ: 'energy' } }] },
];

// ---------- troubles ----------
export const TROUBLES: { icon: string; title: M; text: M; go: Go }[] = [
  { icon: '📈', title: ['Prices are running away', '물가가 치솟아요', 'Цены вышли из-под контроля', '物价失控'], text: ['Causes: borrowing, printing money, buying beyond your output, war, a weak currency. Spread purchases, borrow less, and with a central bank raise the policy rate.', '원인은 차입, 돈 찍기, 생산을 넘는 구매, 전쟁, 약한 통화예요. 구매를 나누고 덜 빌리세요. 중앙은행이 있으면 기준금리를 올리세요.', 'Причины: займы, эмиссия, покупки сверх выпуска, война, слабая валюта. Делите покупки, меньше занимайте, а с центробанком поднимите ставку.', '原因包括借款、印钞、超产采购、战争与货币疲软。分批采购、减少借款，有中央银行时提高利率。'], go: { tab: 'economy', econ: 'bank' } },
  { icon: '🔥', title: ['Stability is falling', '안정도가 떨어져요', 'Стабильность падает', '稳定度下降'], text: ['Your chief of staff\'s report names the cause. The usual ones: prices above 3%, hunger, power cuts, war weariness, lost cities. Culture lifts it for good.', '비서실장의 보고에 이유가 나와요. 흔한 원인은 3%를 넘는 물가, 굶주림, 정전, 전쟁 피로, 도시 상실이에요. 문화가 쌓이면 꾸준히 올라요.', 'Причину назовёт доклад главы аппарата. Обычно это цены выше 3%, голод, отключения, усталость от войны, потеря городов. Культура поднимает её надолго.', '幕僚长的汇报会指出原因。常见的有：物价超 3%、饥荒、停电、厌战、失城。文化可使其长期提升。'], go: { tab: 'nation' } },
  { icon: '⚔', title: ['The war is going badly', '전쟁이 불리해요', 'Война идёт плохо', '战事不利'], text: ['Pull back to cities, dig in, and offer peace: a treaty is cheaper than a capital. Allies come to help if you have signed with them.', '도시로 물러나 참호를 파고 평화를 제안하세요. 수도를 잃는 것보다 조약이 싸요. 동맹을 맺어 두면 도와주러 와요.', 'Отойдите к городам, окопайтесь и предложите мир: договор дешевле столицы. Союзники помогут, если союз подписан.', '退守城市、构筑工事并提议和平：条约比首都便宜。签有同盟的盟友会前来支援。'], go: { tab: 'assembly', el: '.section.treaties' } },
  { icon: '💸', title: ['The money is gone', '돈이 바닥났어요', 'Деньги кончились', '资金耗尽'], text: ['Raise taxes, disband idle units, sell oil or iron, or issue bonds. Do not miss an interest payment: default costs 20 stability and five turns without credit.', '세금을 올리고, 쉬는 유닛을 해산하고, 석유나 철을 팔거나 국채를 발행하세요. 이자를 못 내면 부도로 안정도 20을 잃고 5턴 동안 빌릴 수 없어요.', 'Поднимите налоги, распустите лишние войска, продайте нефть или железо, выпустите облигации. Не пропускайте проценты: дефолт стоит 20 стабильности и пяти ходов без кредита.', '提高税率、解散闲置部队、出售石油或铁，或发行国债。切勿拖欠利息：违约将损失 20 点稳定度，且五回合无法借款。'], go: { tab: 'economy', econ: 'treasury' } },
  { icon: '🌾', title: ['The people are hungry', '식량이 모자라요', 'Не хватает еды', '粮食短缺'], text: ['Cities eat grain every turn, crowded ones more. Buy grain in a trade, build farmland, and keep three turns in store.', '도시는 턴마다 곡물을 먹고, 몰려 있을수록 더 먹어요. 거래로 사들이거나 농지를 짓고, 3턴 치를 비축하세요.', 'Города едят зерно каждый ход, тесные больше. Купите зерно, расширьте поля и держите запас на три хода.', '城市每回合消耗粮食，越密集消耗越多。通过贸易购粮、开垦农田，并储备三回合口粮。'], go: { tab: 'trade' } },
  { icon: '💔', title: ['Nobody likes us', '모두가 우리를 싫어해요', 'Нас никто не любит', '众叛亲离'], text: ['Attacks, missiles in range, nuclear tests and spies caught sour relations. Embassies, aid, trades and voting together warm them.', '공격, 사거리에 든 미사일, 핵실험, 들킨 첩보가 관계를 해쳐요. 대사관, 원조, 거래, 같은 쪽 투표가 되돌려요.', 'Нападения, ракеты в радиусе, ядерные испытания и пойманные шпионы портят отношения. Посольства, помощь, сделки и общие голоса их греют.', '进攻、射程内的导弹、核试验与间谍败露会恶化关系；使馆、援助、贸易与共同投票可使其回暖。'], go: { tab: 'assembly' } },
];
