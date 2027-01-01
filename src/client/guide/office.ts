/** Words of the inauguration: how a person becomes the leader of a nation, what there is to win, and what to do first. */
import type { PathId } from '../../shared/paths';
import type { M } from './say';

export const O = {
  skip: ['Skip', '건너뛰기', 'Пропустить', '跳过'], back: ['Back', '이전', 'Назад', '返回'], next: ['Next', '다음', 'Далее', '下一步'], close: ['Close', '닫기', 'Закрыть', '关闭'], done: ['Done', '완료', 'Готово', '完成'],
  worldT: ['The winter the borders fell', '국경이 무너진 겨울', 'Зима, когда пали границы', '国界崩塌的冬天'],
  world: ['Ten years ago one broken promise came back as missiles, and a long winter wiped out every border. No one remembers who fired first. Now the surviving cities are drawing the map again. One nation has no leader yet.', '10년 전 깨진 약속 하나가 미사일이 되어 돌아왔고, 긴 겨울이 모든 국경을 지웠어요. 누가 먼저 쏘았는지는 아무도 기억하지 못해요. 이제 살아남은 도시들이 지도를 다시 그리고 있어요. 그중 한 나라에는 아직 지도자가 없어요.', 'Десять лет назад одно нарушенное слово обернулось ракетами, и долгая зима стёрла все границы. Никто не помнит, кто выстрелил первым. Теперь уцелевшие города рисуют карту заново. У одной из стран ещё нет лидера.', '十年前，一个被违背的承诺化作导弹归来，漫长的冬天抹去了所有国界，没有人记得是谁先开的火。如今，幸存的城市正在重绘地图，其中一个国家还没有领袖。'],
  nameT: ['This morning they chose you', '오늘 아침, 국민이 선택했어요', 'Сегодня утром выбрали вас', '今天早晨，人民选择了您'],
  name: ['What will your nation be called? The other leaders will see this name on the map.', '이 나라를 뭐라고 부를까요? 다른 지도자들도 지도에서 이 이름을 보게 돼요.', 'Как будет называться ваша страна? Это имя увидят на карте другие лидеры.', '您的国家叫什么名字？其他领袖会在地图上看到它。'],
  nameHint: ['Name of your nation', '나라 이름', 'Название страны', '国家名称'],
  aideT: ['Who will run your office?', '누구와 함께 일할까요?', 'Кто возглавит ваш аппарат?', '由谁来主持您的办公厅？'],
  aide: ['Your chief of staff reports every turn on what changed and why. All four know the same things, so choose whoever you like.', '비서실장은 턴마다 무엇이 왜 달라졌는지 보고해요. 능력은 모두 같으니 마음에 드는 사람을 고르세요.', 'Глава аппарата каждый ход докладывает, что изменилось и почему. Знания у всех четверых одинаковы: выбирайте, кто по душе.', '幕僚长每回合汇报发生了什么及其原因。四人能力相同，选您喜欢的就好。'],
  diffT: ['Not just a war game', '전쟁만 하는 게임이 아니에요', 'Это не только война', '不只是战争游戏'],
  diff: ['Four things work differently here than in other strategy games.', '다른 전략 게임과 다른 점 네 가지만 알려 드릴게요.', 'Вот четыре отличия от других стратегий.', '与其他策略游戏相比，这里有四点不同。'],
  aimT: ['How do you want to win?', '어떻게 이기고 싶으세요?', 'Как вы хотите победить?', '您想如何取胜？'],
  aim: ['This only sets the direction of my first advice. You choose for good on turn 5 or later.', '제가 처음에 드릴 조언의 방향만 정해요. 정식 선택은 5턴부터 할 수 있어요.', 'Это лишь задаёт направление моих первых советов. Окончательный выбор возможен с 5-го хода.', '这只决定我最初建议的方向。正式选择从第5回合开始。'],
  unsure: ['I will decide as I play', '해 보면서 정할게요', 'Решу по ходу игры', '边玩边决定'],
  first: ['First step', '첫걸음', 'Первый шаг', '第一步'],
  sceneT: ['What world do you step into?', '어떤 세계에서 시작할까요?', 'В какой мир вы вступаете?', '您将步入怎样的世界？'],
  scene: ['If this is your first game, the first one is a good choice.', '처음이라면 첫 번째를 추천해요.', 'Для первой игры лучше всего подойдёт первый.', '如果是第一次玩，推荐第一个。'],
  guide: ['Guide me through the first turns', '처음 몇 턴 안내받기', 'Провести меня по первым ходам', '指导我最初几个回合'],
  solo: ['Start now against 2 AI nations', 'AI 두 나라와 바로 시작', 'Начать сейчас против 2 стран ИИ', '立即与2个AI国家开局'],
  friends: ['Open a room for friends', '친구와 할 방 만들기', 'Открыть комнату для друзей', '为好友创建房间'],
  joinT: ['The other leaders are waiting', '다른 지도자들이 기다리고 있어요', 'Другие лидеры уже ждут', '其他领袖正在等候'],
  join: ['Everything is ready, {me}. Shall we go in?', '{me}, 준비가 모두 끝났어요. 들어갈까요?', '{me}, всё готово. Входим?', '{me}，一切就绪。我们进去吧？'],
  enter: ['Enter the room', '방에 들어가기', 'Войти в комнату', '进入房间'],
  wait: ['One moment…', '잠시만요…', 'Минутку…', '请稍候…'],
  // home and lobby
  homeText: ['Become the leader of a nation. You can win by force, money, culture or endurance.', '한 나라의 지도자가 되어 보세요. 힘으로, 돈으로, 문화로, 버티는 힘으로도 이길 수 있어요.', 'Станьте лидером страны. Победить можно силой, деньгами, культурой или стойкостью.', '成为一国领袖。武力、金钱、文化或坚韧，都能取胜。'],
  begin: ['Take office', '지도자로 취임하기', 'Вступить в должность', '就任领袖'],
  aimIs: ['Goal: {a}', '목표: {a}', 'Цель: {a}', '目标：{a}'], noAim: ['Goal: not decided yet', '목표: 아직 안 정했어요', 'Цель: пока не выбрана', '目标：尚未决定'],
  change: ['Change', '바꾸기', 'Изменить', '更改'],
  yours: ['your goal so far', '처음에 세운 목표', 'ваша цель', '您最初的目标'],
  layout: ['If the map suits you, press “{b}” above.', '이대로 괜찮으면 위의 ‘{b}’을 누르세요.', 'Если карта подходит, нажмите вверху «{b}».', '如果满意，请按上方的“{b}”。'],
  who: ['Chief of staff', '비서실장', 'Глава аппарата', '幕僚长'],
} satisfies Record<string, M>;

export const NAMES: M[] = [['Aurora', '새벽연방', 'Аврора', '曙光联邦'], ['Northern Union', '은하연합', 'Северный союз', '北方联盟'], ['Blue Republic', '푸른공화국', 'Синяя республика', '蓝色共和国']];

export const DIFFS: { icon: string; name: M; text: M }[] = [
  { icon: '🏔', name: ['Battles on real terrain', '전투는 실제 지형에서', 'Бои на реальной местности', '在真实地形上作战'], text: ['Battles on land, at sea and in the air are fought on the real map of the place. You have 30 seconds a round to give orders, then both sides move at once. After 8 rounds at most it is decided.', '육지, 바다, 하늘의 전투는 그 지역의 실제 지형에서 벌어져요. 라운드마다 30초 안에 명령을 내리면 양쪽이 동시에 움직이고, 길어도 8라운드면 승부가 나요.', 'Бои на суше, на море и в воздухе идут на настоящей местности. На приказы есть 30 секунд в раунде, затем обе стороны действуют одновременно. Всё решается не позже чем за 8 раундов.', '陆战、海战和空战都在当地的真实地形上进行。每轮有30秒下达命令，随后双方同时行动，最多8轮分出胜负。'] },
  { icon: '🏦', name: ['Money is a weapon', '돈도 무기예요', 'Деньги тоже оружие', '金钱也是武器'], text: ['Taxes, interest rates, bonds and tariffs can wear a rival down without a shot. If the world comes to trust your money, it becomes the reserve currency.', '세금, 금리, 국채, 관세로 총 한 발 쏘지 않고 상대를 흔들 수 있어요. 세계가 우리 돈을 믿고 쓰면 기축통화로 떠올라요.', 'Налоги, ставки, облигации и пошлины способны ослабить соперника без единого выстрела. Если мир поверит вашим деньгам, они станут резервной валютой.', '税收、利率、国债和关税，不费一枪一弹也能削弱对手。全世界都信赖您的货币时，它就会成为储备货币。'] },
  { icon: '📜', name: ['You write the treaties', '조약은 직접 써요', 'Договоры пишете вы', '条约由您撰写'], text: ['Draft them, sign them, and put resolutions to a vote in the World Assembly.', '조약을 직접 쓰고 서명해요. 세계 총회에서는 결의안을 내고 표결에 부쳐요.', 'Составляйте и подписывайте их, а резолюции выносите на голосование Всемирной ассамблеи.', '亲自起草并签署条约，还可在世界大会提出决议并付诸表决。'] },
  { icon: '🗳', name: ['Your people decide', '국민이 결정해요', 'Решает народ', '人民说了算'], text: ['Hunger, rising prices and long wars cost you support. Lose an election and you may have to leave office for a few turns. A good speech can win people back.', '굶주림, 치솟는 물가, 긴 전쟁은 지지를 깎아요. 선거에서 지면 몇 턴 동안 자리에서 물러날 수도 있어요. 좋은 연설로 마음을 돌려 보세요.', 'Голод, рост цен и долгие войны лишают вас поддержки. Проиграв выборы, вы можете на несколько ходов уйти с поста. Хорошая речь поможет вернуть доверие.', '饥荒、物价上涨和旷日持久的战争会失去民心。输掉选举，您可能要下台几个回合。一场好演讲能赢回人心。'] },
];

type Step = 'setup_capitals' | 'setup_cities' | 'setup_units';
export const AIM: Record<PathId, { icon: string; name: M; how: M; first: M; tips: Record<Step, M> }> = {
  power: { icon: '⚔', name: ['By force', '힘으로', 'Силой', '以武力'],
    how: ['Win battles, have the strongest army, and bring weaker nations under your sway.', '전투에서 이기고 가장 강한 군대를 갖춰 약한 나라들을 세력권에 넣어요.', 'Побеждайте в боях, держите сильнейшую армию и подчините слабые страны.', '赢得战斗，拥有最强军队，将弱国纳入势力范围。'],
    first: ['Secure iron and oil: tanks and ships need both.', '철과 석유부터 확보하세요. 전차와 군함에 둘 다 필요해요.', 'Обеспечьте железо и нефть: они нужны танкам и кораблям.', '先确保铁和石油：坦克与军舰两者都需要。'],
    tips: { setup_capitals: ['Put the capital near iron and oil. Tanks and ships need both.', '철과 석유 가까이에 수도를 잡으세요. 전차와 군함에 둘 다 필요해요.', 'Ставьте столицу рядом с железом и нефтью: они нужны танкам и кораблям.', '把首都设在铁和石油附近，坦克和军舰都需要它们。'],
      setup_cities: ['Take the iron and oil first, before a neighbour does.', '이웃이 가져가기 전에 철과 석유 자리부터 차지하세요.', 'Займите железо и нефть раньше соседей.', '抢在邻国之前占下铁和石油。'],
      setup_units: ['Gather tanks and artillery on the border, but leave infantry in the capital. Losing it means exile.', '국경에 전차와 포병을 모으되 수도에도 보병을 남기세요. 수도를 잃으면 정부가 떠나야 해요.', 'Соберите танки и артиллерию у границы, но оставьте пехоту в столице. Потеряв её, правительство окажется в изгнании.', '将坦克和火炮集中在边境，但首都要留步兵。失去首都，政府就得流亡。'] } },
  trade: { icon: '⚖', name: ['By money', '돈으로', 'Деньгами', '以金钱'],
    how: ['Make your money the one the whole world trusts, and trade with everyone in peace.', '온 세계가 믿는 돈을 만들고, 평화롭게 모두와 교역해요.', 'Сделайте свою валюту той, которой верит мир, и мирно торгуйте со всеми.', '让您的货币赢得全世界信赖，并与各国和平贸易。'],
    first: ['Keep debts and prices low, and stay friends with everyone.', '빚과 물가를 낮게 유지하고 모두와 친하게 지내세요.', 'Держите долги и цены низкими и дружите со всеми.', '保持低债务和低物价，并与各国友好。'],
    tips: { setup_capitals: ['Look for land with several resources close by. What you do not need, you can sell.', '여러 자원이 가까이 있는 땅을 찾으세요. 남는 자원은 팔 수 있어요.', 'Ищите землю, где рядом несколько ресурсов. Лишнее можно продать.', '寻找附近有多种资源的土地，用不完的可以出售。'],
      setup_cities: ['A city on a resource produces it. Spread over different ones, so there is always something to sell.', '자원 위의 도시는 그 자원을 생산해요. 종류를 나눠 차지하면 늘 팔 것이 있어요.', 'Город на ресурсе добывает его. Берите разные, чтобы всегда было что продать.', '资源上的城市会产出该资源。分散占据不同种类，总有东西可卖。'],
      setup_units: ['Place defenders evenly and guard the capital first. You will not need to attack.', '수도를 먼저 지키고 나머지는 고르게 나누세요. 먼저 공격할 일은 없어요.', 'Сначала прикройте столицу, остальных расставьте поровну. Нападать вам не придётся.', '先守住首都，其余平均部署。您不需要主动进攻。'] } },
  culture: { icon: '🎭', name: ['By culture and science', '문화와 과학으로', 'Культурой и наукой', '以文化与科学'],
    how: ['Create a culture the world imitates, or master the highest orbit through research.', '세계가 따라 하는 문화를 만들거나, 연구를 거듭해 가장 높은 궤도를 정복해요.', 'Создайте культуру, которой подражает мир, или освойте в исследованиях самую высокую орбиту.', '创造令世界效仿的文化，或通过研究掌握最高的轨道。'],
    first: ['Never leave a laboratory empty, and commission a great work whenever you can.', '연구실을 비워 두지 말고, 여유가 생길 때마다 예술 작품을 의뢰하세요.', 'Не оставляйте лаборатории пустыми и при возможности заказывайте шедевры.', '不要让实验室闲置，有余力就委托杰作。'],
    tips: { setup_capitals: ['Choose a quiet corner, away from the others. Research and art need time.', '다른 나라와 떨어진 조용한 곳을 고르세요. 연구와 예술에는 시간이 필요해요.', 'Выберите тихий угол подальше от других. Науке и искусству нужно время.', '选一个远离他国的安静角落，研究与艺术都需要时间。'],
      setup_cities: ['Keep the cities close together, so that a small army can guard them.', '도시를 가까이 모으세요. 적은 군대로도 지킬 수 있어요.', 'Держите города рядом, чтобы их могла защитить небольшая армия.', '让城市彼此靠近，小规模军队也能守住。'],
      setup_units: ['Guard the capital first, then the city closest to a neighbour.', '수도를 먼저 지키고, 그다음 이웃과 가장 가까운 도시를 지키세요.', 'Сначала прикройте столицу, затем город, ближайший к соседу.', '先守首都，再守离邻国最近的城市。'] } },
  self: { icon: '🌾', name: ['By endurance', '버티는 힘으로', 'Стойкостью', '以坚韧'],
    how: ['Feed and power your country alone, so that no blockade can shake it.', '식량과 에너지를 스스로 마련해 어떤 봉쇄에도 흔들리지 않는 나라를 만들어요.', 'Обеспечьте страну едой и энергией сами, чтобы её не сломила никакая блокада.', '粮食与能源自给自足，任何封锁都无法撼动。'],
    first: ['Build farmland and power plants early.', '농지와 발전소를 일찍 지으세요.', 'Рано стройте поля и электростанции.', '尽早建设农田和发电厂。'],
    tips: { setup_capitals: ['Grain, iron and oil should all be within reach.', '곡물, 철, 석유가 모두 가까운 곳이 좋아요.', 'Рядом должны быть и зерно, и железо, и нефть.', '粮食、铁和石油最好都近在咫尺。'],
      setup_cities: ['Take one place of each resource, grain first.', '자원마다 한 곳씩 차지하세요. 곡물이 먼저예요.', 'Возьмите по одному месту каждого ресурса, начиная с зерна.', '每种资源各占一处，粮食优先。'],
      setup_units: ['Guard the capital and the resources. You need nothing from beyond the border.', '수도와 자원지를 지키세요. 국경 밖에서 얻을 것은 없어요.', 'Охраняйте столицу и ресурсы. За границей вам ничего не нужно.', '守住首都和资源地，您无需国界之外的任何东西。'] } },
};
/** The same moments for a leader who has not set a goal. */
export const ANY: Record<Step | 'setup_resources', M> = {
  setup_resources: ['Look where grain, iron and oil lie. The best land goes first.', '곡물, 철, 석유가 어디에 있는지 살펴보세요. 좋은 땅은 먼저 사라져요.', 'Посмотрите, где зерно, железо и нефть. Лучшие земли разбирают первыми.', '看看粮食、铁和石油在哪里，好地总是先被占走。'],
  setup_capitals: ['Close to resources, but not right beside a neighbour.', '자원과는 가깝게, 이웃과는 너무 붙지 않게 고르세요.', 'Ближе к ресурсам, но не вплотную к соседу.', '靠近资源，但不要紧贴邻国。'],
  setup_cities: ['A city makes money every turn, and one on a resource produces that too.', '도시는 턴마다 돈을 벌고, 자원 위에 있으면 그 자원도 생산해요.', 'Город каждый ход приносит деньги, а на ресурсе добывает и его.', '城市每回合带来资金，建在资源上还能产出该资源。'],
  setup_units: ['Guard the capital first. Losing it means exile.', '수도부터 지키세요. 수도를 잃으면 정부가 떠나야 해요.', 'Сначала прикройте столицу. Потеряв её, правительство окажется в изгнании.', '先守住首都，失去首都，政府就得流亡。'],
};
