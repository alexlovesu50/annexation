/** The turn's report: what is out of the ordinary, why, and where to deal with it. Reads only what this player may see.
 *  The figures of a turn ago come from the server (shared/engine/brief.ts). */
import { TILES } from '../../shared/map';
import { UNITS } from '../../shared/data';
import { PATHS, PATH_FROM } from '../../shared/paths';
import { TECH, has, techCount } from '../../shared/tech';
import type { GameState, Player } from '../../shared/types';
import { sessionOpen } from '../../shared/engine/assembly';
import { pledgeState } from '../../shared/engine/leader';
import { PLEDGE } from '../promises';
import { nominalGdp } from '../../shared/engine/finance';
import { foodNeed, foodReserveTarget } from '../../shared/engine/food';
import { oilPlan } from '../../shared/engine/energy';
import { activeHumans } from '../../shared/engine/helpers';
import { holdOf, victoryProgress } from '../../shared/engine/victory';
import { OPS } from '../../shared/engine/intel';
import { alliesOf, relationOf } from '../../shared/engine/worldrules';
import { placeName, t as tr } from '../i18n';
import { bare, say, type M, type Vars } from './say';

export interface Go { tab: 'command' | 'nation' | 'military' | 'intel' | 'economy' | 'science' | 'assembly' | 'trade' | 'chat'; el?: string; econ?: 'treasury' | 'taxes' | 'bank' | 'markets' | 'energy'; tile?: number }
/** `key`: what a standing item is about. Said again unchanged, it steps back (see `quieten`). */
export interface Item { id: string; key?: string; icon: string; tone: 'bad' | 'warn' | 'good' | 'info'; w: number; text: string; why?: string; tip?: string; go?: Go }

// ---------- causes ----------
/** Why public order moved (the causes named in the engine). */
export const WHY: Record<string, M> = {
  calm: ['settling to its usual level', '평소 수준으로 되돌아감', 'возврат к обычному уровню', '回归常态'],
  prices: ['prices', '물가', 'цены', '物价'],
  rate: ['extreme interest rate', '지나친 금리', 'слишком резкая ставка', '利率过于极端'],
  war: ['war weariness', '전쟁 피로', 'усталость от войны', '厌战情绪'],
  lost: ['cities lost', '도시 상실', 'потеря городов', '失去城市'],
  gained: ['new cities', '새 도시', 'новые города', '新增城市'],
  debt: ['a bond not repaid', '갚지 못한 국채', 'непогашенная облигация', '国债未能偿还'],
  default: ['default', '국가 부도', 'дефолт', '国家违约'],
  loans: ['households behind on loans', '가계 대출 연체', 'просрочка по кредитам', '家庭贷款逾期'],
  supplies: ['unpaid war supplies', '밀린 전쟁 물자비', 'неоплаченное снабжение', '未付的战争物资'],
  capital: ['no fixed capital', '수도가 없음', 'нет столицы', '没有固定首都'],
  support: ['market support', '시장 지원', 'поддержка рынка', '市场扶持'],
  hunger: ['hunger', '굶주림', 'голод', '饥荒'],
  food: ['thin grain reserve', '부족한 곡물 비축', 'малый запас зерна', '粮食储备不足'],
  power: ['power cuts', '정전', 'отключения света', '停电'],
  games: ['world event at home', '국제 행사 개최', 'мировое событие у нас', '举办国际盛会'],
  health: ['vaccination', '백신 접종', 'вакцинация', '疫苗接种'],
  censure: ['condemned by the Assembly', '총회의 규탄', 'осуждение Ассамблеи', '大会谴责'],
  truce: ['Olympic truce broken', '올림픽 휴전 위반', 'нарушение олимпийского перемирия', '违反奥运休战'],
  climate: ['climate damage', '기후 피해', 'ущерб от климата', '气候灾害'],
  epidemic: ['epidemic', '전염병', 'эпидемия', '疫情'],
  denounced: ['denounced abroad', '외국의 비난', 'осуждение извне', '遭他国谴责'],
  court: ['court ruling defied', '판결 불복', 'неисполнение решения суда', '拒不执行判决'],
  crisis: ['crisis', '위기 사건', 'кризис', '危机事件'],
  rally: ['rallying against spies', '간첩 적발로 결집', 'сплочение против шпионов', '因反间谍而团结'],
  referendum: ['referendum', '주민투표', 'референдум', '公投'],
  party: ['governing party', '집권당 성향', 'правящая партия', '执政党'],
  migration: ['tension over migration', '이민 갈등', 'напряжение из-за миграции', '移民矛盾'],
  press: ['press crackdown', '언론 탄압', 'давление на прессу', '打压媒体'],
  frenzy: ['media frenzy', '언론 선동', 'истерия в прессе', '媒体煽动'],
  approval: ['the government\'s approval', '정부 지지율', 'рейтинг правительства', '政府支持率'],
  election: ['election result', '선거 결과', 'итоги выборов', '选举结果'],
  speech: ['your speech', '연설', 'ваша речь', '演讲'],
  statement: ['your written statement', '입장문', 'ваше заявление', '书面声明'],
  pledge: ['promises to the public', '공약 이행 여부', 'обещания народу', '对民众的承诺'],
  taxes: ['taxes', '세금 부담', 'налоги', '税负'],
  treaty: ['treaty renounced', '조약 파기', 'разрыв договора', '废除条约'],
};
/** What to do about it. */
export const FIX: Record<string, { tip: M; go?: Go }> = {
  taxes: { tip: ['Drop the food tax, and raise rates a little at a time.', '식료품세를 없애고, 세율은 조금씩 올리세요.', 'Отмените налог на еду и поднимайте ставки понемногу.', '取消食品税，税率逐步上调。'], go: { tab: 'economy', econ: 'taxes' } },
  prices: { tip: ['Borrow less and spread big purchases over several turns.', '돈을 덜 빌리고, 큰 구매는 여러 턴에 나눠서 하세요.', 'Меньше занимайте и делите крупные покупки на несколько ходов.', '减少借款，把大额采购分到几个回合。'], go: { tab: 'economy', econ: 'treasury' } },
  rate: { tip: ['Bring the policy rate back toward the middle.', '기준금리를 중간 수준으로 되돌리세요.', 'Верните ставку к среднему уровню.', '把政策利率调回中间水平。'], go: { tab: 'economy', econ: 'bank' } },
  war: { tip: ['A few turns of peace bring it down.', '몇 턴만 싸우지 않아도 내려가요.', 'Несколько мирных ходов её снизят.', '和平几个回合就会下降。'], go: { tab: 'assembly', el: '.section.treaties' } },
  lost: { tip: ['Station troops in border cities.', '국경 도시에 병력을 두세요.', 'Держите войска в приграничных городах.', '在边境城市驻军。'], go: { tab: 'military' } },
  debt: { tip: ['Keep enough money for the bonds that come due.', '만기가 오는 국채만큼 돈을 남겨 두세요.', 'Оставляйте деньги на погашение облигаций.', '为到期国债预留资金。'], go: { tab: 'economy', econ: 'treasury' } },
  loans: { tip: ['Lower interest rates help families pay.', '금리를 낮추면 가계가 갚기 쉬워져요.', 'Низкая ставка поможет семьям платить.', '降低利率有助于家庭还款。'], go: { tab: 'economy', econ: 'bank' } },
  hunger: { tip: ['Buy grain or build farmland.', '곡물을 사들이거나 농지를 늘리세요.', 'Купите зерно или расширьте поля.', '购买粮食或开垦农田。'], go: { tab: 'trade', el: '.section.newoffer' } },
  food: { tip: ['Buy grain or build farmland.', '곡물을 사들이거나 농지를 늘리세요.', 'Купите зерно или расширьте поля.', '购买粮食或开垦农田。'], go: { tab: 'trade', el: '.section.newoffer' } },
  power: { tip: ['Build a power plant, or buy oil for the ones you have.', '발전소를 짓거나, 발전소에 쓸 석유를 확보하세요.', 'Постройте электростанцию или купите для них нефть.', '建造发电厂，或为现有电厂购买石油。'], go: { tab: 'economy', econ: 'energy' } },
  press: { tip: ['Leave the press alone and the shock fades.', '언론을 그대로 두면 충격이 가라앉아요.', 'Оставьте прессу в покое, и это пройдёт.', '不再干预媒体，影响会逐渐消退。'], go: { tab: 'nation', el: '.section.soc' } },
  approval: { tip: ['Lower prices, peace and growth win people back. So does a good speech.', '물가 안정, 평화, 성장이 민심을 되돌려요. 연설도 도움이 돼요.', 'Низкие цены, мир и рост вернут доверие.', '稳定物价、和平与增长能挽回民心。'], go: { tab: 'nation', el: '.section.soc' } },
};
/** What pushed prices. */
export const PUSH: Record<string, M> = {
  rate: ['low interest rate', '낮은 금리', 'низкая ставка', '低利率'],
  borrowing: ['government borrowing', '정부 차입', 'госзаймы', '政府借款'],
  money: ['new money', '돈을 새로 찍음', 'эмиссия денег', '增发货币'],
  war: ['war spending', '전쟁 비용', 'военные расходы', '战争开支'],
  currency: ['weak currency', '약해진 통화', 'слабая валюта', '货币贬值'],
  boom: ['fast growth', '빠른 성장', 'быстрый рост', '经济过热'],
  credit: ['household borrowing', '가계 대출 증가', 'кредиты населения', '家庭借贷'],
  rush: ['buying more than you produce', '생산보다 많은 구매', 'закупки сверх выпуска', '采购超出产出'],
  energy: ['energy prices', '에너지 가격', 'цены на энергию', '能源价格'],
  tariffs: ['tariffs', '관세', 'пошлины', '关税'],
  taxes: ['new taxes on sales', '오른 소비 관련 세금', 'новые налоги на покупки', '消费类税上调'],
};
/** Why a relation changed. Ours or theirs: the wording fits both. */
export const REL: Record<string, M> = {
  vote: ['Assembly votes', '총회 표결', 'голосования в Ассамблее', '大会投票'],
  attack: ['the fighting between you', '서로 간의 교전', 'бои между вами', '双方交战'],
  nuclear: ['nuclear weapons', '핵무기', 'ядерное оружие', '核武器'],
  missile: ['missiles in range', '사거리에 든 미사일', 'ракеты в радиусе досягаемости', '射程内的导弹'],
  truce: ['a broken Olympic truce', '올림픽 휴전 위반', 'нарушенное олимпийское перемирие', '违反奥运休战'],
  embassy: ['an embassy', '대사관 개설', 'посольство', '开设大使馆'],
  aid: ['aid', '원조', 'помощь', '援助'],
  denounced: ['a public denunciation', '공개 규탄', 'публичное осуждение', '公开谴责'],
  court: ['the International Court', '국제 재판', 'Международный суд', '国际法院'],
  crisis: ['a crisis response', '위기 대응', 'реакция на кризис', '危机应对'],
  trade: ['trade', '거래', 'торговля', '贸易'],
  spy: ['a spy caught', '간첩 적발', 'пойманный шпион', '间谍被捕'],
  sea: ['disputed waters', '바다 영유권 다툼', 'спорные воды', '海域争端'],
  tariff: ['tariffs', '관세', 'пошлины', '关税'],
  treaty: ['a treaty', '조약', 'договор', '条约'],
  ally: ['an attack on an ally', '동맹국 공격', 'нападение на союзника', '盟友遭袭'],
  tribute: ['tribute', '조공', 'дань', '贡金'],
  visit: ['a state visit', '국빈 방문', 'государственный визит', '国事访问'],
  speech: ['a speech', '연설', 'речь', '演讲'],
  statement: ['a written statement', '입장문', 'письменное заявление', '书面声明'],
  rigged: ['a staged election', '조작된 선거', 'поддельные выборы', '操纵选举'],
  referendum: ['a referendum', '주민투표', 'референдум', '公投'],
};

// ---------- lines ----------
export const T = {
  won: ['Last turn\'s battles: {w} won, {l} lost.', '지난 턴 전투: {w}승 {l}패', 'Бои прошлого хода: побед {w}, поражений {l}.', '上回合战斗：{w} 胜 {l} 负。'],
  wonAt: ['Won: {p}', '승리: {p}', 'Победы: {p}', '胜：{p}'],
  lostAt: ['Lost: {p}', '패배: {p}', 'Поражения: {p}', '负：{p}'],
  citiesLost: ['You lost {n} cities ({a} → {b}).', '도시 {n}곳을 잃었어요 ({a} → {b}).', 'Потеряно городов: {n} ({a} → {b}).', '失去 {n} 座城市（{a} → {b}）。'],
  citiesTip: ['Enemy infantry takes two cities a turn where nobody defends.', '지키는 병력이 없는 곳에서는 적 보병 하나가 턴마다 도시 2곳을 합병해요.', 'Где нет защиты, вражеская пехота берёт два города за ход.', '在无人防守之处，敌方步兵每回合吞并两座城市。'],
  threat: ['{a} has {n} units next to {p}; you have {m} there.', '{a}의 병력 {n}개가 {p} 바로 옆에 있어요. 우리 병력은 {m}개예요.', '{a}: отрядов рядом с {p}: {n}; у вас там {m}.', '{a} 有 {n} 支部队紧邻 {p}；我方在当地有 {m} 支。'],
  threatTip: ['Reinforce it, or offer a non-aggression pact.', '병력을 보강하거나 불가침 조약을 제안해 보세요.', 'Усильте оборону или предложите пакт о ненападении.', '加强防守，或提议互不侵犯条约。'],
  weary: ['The people are tired of war ({n}/100).', '국민이 전쟁에 지쳤어요 ({n}/100).', 'Народ устал от войны ({n}/100).', '国民厌战（{n}/100）。'],
  inflUp: ['Prices are climbing: {b}% a year (was {a}%).', '물가가 가파르게 올라요: 연 {b}% (지난 턴 {a}%).', 'Цены растут: {b}% в год (было {a}%).', '物价上涨：年 {b}%（上回合 {a}%）。'],
  inflDown: ['Prices are calming: {b}% a year (was {a}%).', '물가가 가라앉고 있어요: 연 {b}% (지난 턴 {a}%).', 'Рост цен замедляется: {b}% в год (было {a}%).', '物价趋稳：年 {b}%（上回合 {a}%）。'],
  deflation: ['Prices are falling ({b}% a year). That worries people too.', '물가가 떨어지고 있어요 (연 {b}%). 이것도 불안 요인이에요.', 'Цены падают ({b}% в год). Это тоже тревожит людей.', '物价下跌（年 {b}%），这同样令人不安。'],
  rateTip: ['Raise the policy rate, and borrow less.', '기준금리를 올리고 덜 빌리세요.', 'Поднимите ставку и меньше занимайте.', '提高政策利率，减少借款。'],
  noBankTip: ['Borrow and buy less for now. A central bank would let you set the interest rate.', '당분간 덜 빌리고 덜 사세요. 중앙은행을 연구하면 금리를 정할 수 있어요.', 'Пока меньше занимайте и покупайте. Центробанк позволит задавать ставку.', '暂时少借少买。研究中央银行后即可设定利率。'],
  deflTip: ['Lower the policy rate.', '기준금리를 내리세요.', 'Снизьте ставку.', '降低政策利率。'],
  stabDown: ['Stability fell from {a} to {b}.', '안정도가 {a}에서 {b}(으)로 떨어졌어요.', 'Стабильность упала с {a} до {b}.', '稳定度从 {a} 降至 {b}。'],
  stabUp: ['Stability rose from {a} to {b}.', '안정도가 {a}에서 {b}(으)로 올랐어요.', 'Стабильность выросла с {a} до {b}.', '稳定度从 {a} 升至 {b}。'],
  stabLow: ['Stability is {b}. Below 50 your income shrinks.', '안정도가 {b}예요. 50보다 낮으면 수입이 줄어요.', 'Стабильность {b}. Ниже 50 доход падает.', '稳定度为 {b}，低于 50 时收入会减少。'],
  because: ['Why: {x}', '이유: {x}', 'Причины: {x}', '原因：{x}'],
  hungry: ['The people went hungry: {n} grain short.', '국민이 굶었어요. 곡물이 {n} 모자랐어요.', 'Народ голодал: не хватило зерна ({n}).', '国民挨饿：缺粮 {n}。'],
  grainLow: ['Grain for {n} turns is left. Three turns is safe.', '곡물이 {n}턴 치 남았어요. 3턴 치가 안전해요.', 'Запаса зерна хватит на ходов: {n}. Безопасный запас: 3 хода.', '粮食仅够 {n} 回合，三回合才算安全。'],
  plants: ['Your power plants cannot meet demand. Factories will stop.', '발전소가 모자라요. 이대로면 공장이 멈춰요.', 'Электростанций не хватает. Заводы остановятся.', '发电厂不够用，工厂将会停工。'],
  dark: ['Power fell short by {n}%. Factories stood still.', '전기가 {n}% 모자라 공장이 멈췄어요.', 'Не хватило {n}% энергии. Заводы стояли.', '电力短缺 {n}%，工厂停工。'],
  bondDue: ['Bonds of {n} come due by next turn; you have {m}.', '다음 턴까지 갚을 국채가 {n}인데 금고에는 {m}뿐이에요.', 'К следующему ходу погасить {n}, а в казне {m}.', '下回合前需偿还国债 {n}，国库仅有 {m}。'],
  idle: ['The treasury holds more than two turns of output. Prices eat idle money.', '금고에 두 턴 치 생산보다 많은 돈이 쌓였어요. 묵힌 돈은 물가에 깎여요.', 'В казне больше двух ходов выпуска. Инфляция съедает праздные деньги.', '国库存款超过两回合产出，闲置资金会被通胀侵蚀。'],
  idleTip: ['Invest it, or put it in gold.', '투자하거나 금으로 바꿔 두세요.', 'Вложите их или купите золото.', '用于投资或兑换黄金。'],
  relDown: ['Relations with {a} fell to {b} ({d}).', '{a}: 관계가 {b}(으)로 나빠졌어요 ({d}).', 'Отношения с {a} упали до {b} ({d}).', '与 {a} 的关系降至 {b}（{d}）。'],
  relUp: ['Relations with {a} rose to {b} (+{d}).', '{a}: 관계가 {b}(으)로 좋아졌어요 (+{d}).', 'Отношения с {a} выросли до {b} (+{d}).', '与 {a} 的关系升至 {b}（+{d}）。'],
  relTip: ['An embassy, aid or a trade can mend it.', '대사관, 원조, 거래로 되돌릴 수 있어요.', 'Помогут посольство, помощь или сделка.', '大使馆、援助或贸易可以修复关系。'],
  offers: ['Trade offers waiting: {n}', '답을 기다리는 거래 제안 {n}건', 'Предложений обмена: {n}', '待回复的交易提议：{n}'],
  sign: ['Treaties waiting for your signature: {n}', '서명을 기다리는 조약 {n}건', 'Договоров на подпись: {n}', '待您签署的条约：{n}'],
  expiring: ['Your treaty with {a} runs out in {n} turns.', '{a}: 우리와 맺은 조약이 {n}턴 뒤 끝나요.', 'До конца договора с {a} осталось ходов: {n}.', '与 {a} 的条约将在 {n} 回合后到期。'],
  votes: ['Resolutions to vote on: {n}', '표결할 결의안 {n}건', 'Резолюций к голосованию: {n}', '待表决的决议：{n}'],
  court: ['{a} has taken you to court.', '{a} 쪽에서 우리를 국제사법재판소에 제소했어요.', '{a} подаёт на вас в суд.', '{a} 已将我国告上国际法院。'],
  comply: ['You lost in court: comply by turn {n}, or the world will turn on you.', '재판에서 졌어요. {n}턴까지 이행하지 않으면 온 세계와 사이가 나빠져요.', 'Суд проигран: исполните решение до хода {n}, иначе мир отвернётся.', '败诉：须在第 {n} 回合前履行，否则将遭各国谴责。'],
  referendum: ['{a} asks for a referendum in {p}.', '{a} 쪽에서 {p} 주민투표를 요구해요.', '{a} требует референдума: {p}.', '{a} 要求在 {p} 举行公投。'],
  rival: ['{a} is {n}% of the way to: {v}.', '{a}: {v}까지 {n}% 왔어요.', '{a}: {v}, пройдено {n}%.', '{a} 距离{v}已完成 {n}%。'],
  rivalHold: ['{a} has reached: {v}. {n} turns left to stop it.', '{a}: {v} 조건을 채웠어요. 막을 시간은 {n}턴이에요.', '{a} достигает цели: {v}. Осталось ходов: {n}.', '{a} 已达成{v}条件，仅剩 {n} 回合可以阻止。'],
  spied: ['Somebody has an eye on us.', '누군가 우리를 노리고 있어요.', 'Кто-то к нам присматривается.', '有人盯上了我们。'],
  spiedTip: ['Put guards on that place.', '노리는 곳에 방첩 요원을 세우세요.', 'Поставьте туда охрану.', '在该处部署守卫。'],
  opReady: ['A prepared operation is ready: {n}.', '준비한 작전을 실행할 수 있어요: {n}', 'Операция подготовлена: {n}.', '准备的行动已就绪：{n}。'],
  rivalTip: ['Roads to victory lists how to stop it.', '"승리로 가는 길"에 막을 방법이 나와 있어요.', 'В разделе «Пути к победе» показано, как помешать.', '“胜利之路”中列有阻止办法。'],
  rivalPath: ['{a} chose its national path: {v}.', '{a}: 국가 노선으로 {v}을(를) 골랐어요.', '{a} выбирает путь страны: {v}.', '{a} 选择了国家道路：{v}。'],
  nuked: ['{a} used a nuclear weapon against us.', '{a}의 핵 공격을 받았어요.', '{a} применяет против нас ядерное оружие.', '{a} 对我国使用了核武器。'],
  path: ['You can now choose what kind of country to become.', '이제 어떤 나라가 될지 고를 수 있어요.', 'Теперь можно выбрать путь страны.', '现在可以选择国家道路了。'],
  pathTip: ['It opens its own victories and closes the others, for good.', '노선마다 열리는 승리가 다르고, 한 번 고르면 바꿀 수 없어요.', 'Он открывает свои победы и навсегда закрывает прочие.', '道路会开启专属胜利并永久关闭其他胜利。'],
  election: ['Election next turn, and only {n}% support the government.', '다음 턴이 선거인데 지지율이 {n}%뿐이에요.', 'Выборы через ход, а рейтинг всего {n}%.', '下回合举行选举，支持率仅 {n}%。'],
  pledgeKept: ['You kept your promise: {x}.', '공약을 지켰어요: {x}.', 'Обещание сдержано: {x}.', '承诺已兑现：{x}。'],
  pledgeBroken: ['A promise was broken: {x}.', '공약을 못 지켰어요: {x}.', 'Обещание нарушено: {x}.', '承诺落空：{x}。'],
  pledgeDue: ['Your promise is due next turn: {x}.', '다음 턴이 공약 기한이에요: {x}.', 'Срок обещания — следующий ход: {x}.', '承诺下回合到期：{x}。'],
  electionOut: ['Election in {t} turns, and only {n}% support you. Lose it and you are out of office for {k} turns.', '선거가 {t}턴 뒤인데 지지율이 {n}%뿐이에요. 지면 {k}턴 동안 정권을 잃어요.', 'До выборов ходов: {t}, а рейтинг всего {n}%. При поражении вы лишитесь власти, ходов: {k}.', '距选举还有 {t} 回合，支持率仅 {n}%。落选将下台 {k} 回合。'],
  comeback: ['You are back in office. The newspaper tells what happened meanwhile.', '다시 정권을 잡았어요. 그동안의 일은 신문에서 볼 수 있어요.', 'Вы снова у власти. Что было без вас, расскажет газета.', '你重新执政了。期间发生的事可以看报纸。'],
  electionNow: ['The government changed hands: approval had fallen too low.', '선거에서 져 정부가 바뀌었어요.', 'Власть сменилась: выборы проиграны.', '选举失利，政府更迭。'],
  labs: ['The laboratories are idle.', '연구실이 비어 있어요.', 'Лаборатории простаивают.', '实验室处于闲置状态。'],
  labsTip: ['Every technology changes a rule in your favour.', '기술 하나하나가 규칙을 우리에게 유리하게 바꿔요.', 'Каждая технология меняет правила в вашу пользу.', '每项技术都会让规则对您有利。'],
  quiet: ['A quiet turn. Nothing needs you urgently.', '조용한 턴이에요. 급한 일은 없어요.', 'Спокойный ход. Срочных дел нет.', '本回合平静无事，没有紧急事务。'],
  road: ['Closest victory: {v}, {n}%', '가장 가까운 승리: {v} {n}%', 'Ближайшая победа: {v}, {n}%', '最接近的胜利：{v}，{n}%'],
} satisfies Record<string, M>;

const num = (n: number) => (n < 0 ? '−' : '') + Math.abs(n);
const sgn = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(Math.round(n * 10) / 10);
/** The strongest causes on one side, as "prices −3, war weariness −2". */
function causes(x: Record<string, number>, names: Record<string, M>, sign: 1 | -1, most = 3, least = 0.4) {
  const top = Object.entries(x).filter(([k, v]) => names[k] && v * sign >= least).sort((a, b) => (b[1] - a[1]) * sign).slice(0, most);
  return { top: top.map(([k]) => k), text: top.length ? say(T.because, { x: top.map(([k, v]) => `${say(names[k])} ${sgn(v)}`).join(', ') }) : undefined };
}

/** Everything worth a word this turn, the most pressing first. */
export function briefing(s: GameState, p: Player): Item[] {
  const out: Item[] = [], b = p.brief, was = b?.was, now = b?.now;
  const add = (id: string, icon: string, tone: Item['tone'], w: number, m: M, v?: Vars, more: { why?: string; tip?: M; go?: Go; key?: string } = {}) =>
    out.push({ id, key: more.key, icon, tone, w, text: say(m, v), why: more.why, tip: more.tip && say(more.tip), go: more.go });
  const nm = (id?: string) => bare(s.players.find((x) => x.id === id)?.name) || '?';
  const place = (t: number) => placeName(TILES[t].name);
  const others = activeHumans(s).filter((x) => x.id !== p.id);

  // ---- war
  const fights = (s.news ?? []).filter((n) => n.turn === s.turn - 1 && n.kind === 'battle' && (n.a === p.id || n.b === p.id));
  if (fights.length) {
    const spots = (l: typeof fights) => [...new Set(l.filter((n) => n.tile !== undefined).map((n) => place(n.tile!)))].slice(0, 3).join(', ');
    const won = fights.filter((n) => n.a === p.id), lost = fights.filter((n) => n.b === p.id);
    const why = [won.length && spots(won) && say(T.wonAt, { p: spots(won) }), lost.length && spots(lost) && say(T.lostAt, { p: spots(lost) })].filter(Boolean).join(' · ');
    add('war', '⚔', lost.length > won.length ? 'bad' : 'good', lost.length > won.length ? 86 : 60, T.won, { w: won.length, l: lost.length }, { why: why || undefined, go: { tab: 'command', tile: (lost[0] ?? won[0]).tile } });
  }
  const hit = (s.news ?? []).find((n) => n.kind === 'nuke_strike' && n.b === p.id && n.turn >= s.turn - 1);
  if (hit) add('nuked', '☢', 'bad', 100, T.nuked, { a: nm(hit.a) }, { go: { tab: 'command', tile: hit.tile } });
  if (was && now && now.cities < was.cities) add('cities', '🏙', 'bad', 95, T.citiesLost, { n: was.cities - now.cities, a: was.cities, b: now.cities }, { tip: T.citiesTip, go: { tab: 'military' } });
  const threat = threatOf(s, p);
  if (threat) add('threat', '🎯', 'warn', 74, T.threat, { a: nm(threat.by), n: threat.n, p: place(threat.tile), m: threat.mine }, { tip: T.threatTip, go: { tab: 'command', tile: threat.tile }, key: `${threat.by}.${threat.tile}.${Math.round(threat.n / 4)}` });
  if ((now?.weariness ?? 0) >= 30 && (now!.weariness >= was!.weariness)) add('weary', '🕯', 'warn', 54, T.weary, { n: now!.weariness }, { tip: FIX.war.tip, go: FIX.war.go, key: String(Math.floor(now!.weariness / 10)) });

  // ---- prices and public order
  if (was && now) {
    const di = now.inflation - was.inflation, bank = has(p, 'central_bank');
    const push = causes(b!.push, PUSH, 1, 2, 0.3).text;
    if (now.inflation >= 5 || (now.inflation >= 3.5 && di >= 1)) {
      if (di >= -0.4) add('prices', '📈', now.inflation >= 6 ? 'bad' : 'warn', now.inflation >= 6 ? 80 : 62, T.inflUp, { a: was.inflation, b: now.inflation }, { why: push, tip: bank ? T.rateTip : T.noBankTip, go: { tab: 'economy', econ: bank ? 'bank' : 'treasury' } });
      else add('prices', '📉', 'good', 34, T.inflDown, { a: was.inflation, b: now.inflation }, { go: { tab: 'economy', econ: 'bank' } });
    } else if (now.inflation < 0) add('prices', '📉', 'warn', 46, T.deflation, { b: now.inflation }, { tip: bank ? T.deflTip : undefined, go: { tab: 'economy', econ: 'bank' } });
    const ds = now.stability - was.stability;
    if (ds <= -3 || (now.stability < 50 && ds < 0)) {
      const c = causes(b!.why, WHY, -1), fix = c.top.filter((k) => b!.why[k] <= b!.why[c.top[0]] / 2).map((k) => FIX[k]).find(Boolean);   // no advice about a trifle
      add('stability', '🔥', now.stability < 50 ? 'bad' : 'warn', now.stability < 50 ? 84 : 70, T.stabDown, { a: was.stability, b: now.stability }, { why: c.text, tip: fix?.tip, go: fix?.go ?? { tab: 'nation' } });
    } else if (now.stability < 50) add('stability', '🔥', 'warn', 58, T.stabLow, { b: now.stability }, { why: causes(b!.why, WHY, -1).text, go: { tab: 'nation' } });
    else if (ds >= 4) add('stability', '🌿', 'good', 30, T.stabUp, { a: was.stability, b: now.stability }, { why: causes(b!.why, WHY, 1).text, go: { tab: 'nation' } });
  }

  // ---- bread, light and money
  if (p.hunger) add('hunger', '🌾', 'bad', 92, T.hungry, { n: p.hunger }, { tip: FIX.hunger.tip, go: FIX.hunger.go });
  else if (s.turn > 1 && p.res.grain < foodReserveTarget(s, p.id)) add('grain', '🌾', 'warn', p.res.grain < foodNeed(s, p.id) ? 76 : 44, T.grainLow, { n: Math.floor((p.res.grain / Math.max(1, foodNeed(s, p.id))) * 10) / 10 }, { tip: FIX.food.tip, go: FIX.food.go, key: p.res.grain < foodNeed(s, p.id) ? 'bare' : 'low' });
  const short = p.energy?.last?.short ?? 0;
  if (short >= 0.02) add('power', '⚡', short >= 0.15 ? 'bad' : 'warn', 78, T.dark, { n: Math.round(short * 100) }, { tip: FIX.power.tip, go: FIX.power.go });
  else { const plan = oilPlan(s, p); if (plan.unserved >= 0.02 * plan.demand && plan.unserved > 0) add('power', '⚡', 'warn', 75, T.plants, undefined, { tip: FIX.power.tip, go: FIX.power.go, key: 'plants' }); }
  const due = (p.fin?.bonds ?? []).filter((x) => x.due <= s.turn + 1).reduce((a, x) => a + x.amount, 0);
  if (due > p.res.dev) add('bonds', '💸', 'bad', 82, T.bondDue, { n: Math.round(due * 10) / 10, m: Math.round(p.res.dev * 10) / 10 }, { tip: FIX.debt.tip, go: FIX.debt.go });
  else if (s.turn > 3 && p.fin && p.fin.gdp > 0 && p.res.dev > 2 * nominalGdp(p) && p.path !== 'trade') add('idle', '💰', 'info', 32, T.idle, undefined, { tip: T.idleTip, go: { tab: 'economy', econ: 'treasury' }, key: 'idle' });

  // ---- spies
  if (p.intel?.hints?.some((h) => h.turn === s.turn)) add('spied', '🕵', 'warn', 72, T.spied, undefined, { tip: T.spiedTip, go: { tab: 'intel', el: '.section.guard' }, key: String(s.turn) });
  const ripe = p.intel?.plans?.find((x) => s.turn - x.since >= 1);
  if (ripe) add('opready', '🕵', 'info', 57, T.opReady, { n: tr(OPS[ripe.op].name) }, { go: { tab: 'intel', el: '.section.plans' }, key: ripe.id + (s.turn - ripe.since) });

  // ---- the world
  for (const o of others) for (const v of victoryProgress(s, o)) {
    if (v.holding) add('rival.' + o.id + v.id, '🏆', 'bad', 97, T.rivalHold, { a: nm(o.id), v: tr(v.label), n: Math.max(1, holdOf(v.id) - v.holding) }, { tip: T.rivalTip, go: { tab: 'nation', el: '.section.roads' } });
    else if (v.value >= 0.8 && !v.blocked) add('rival.' + o.id + v.id, '🏆', 'warn', 66, T.rival, { a: nm(o.id), v: tr(v.label), n: Math.round(v.value * 100) }, { tip: T.rivalTip, go: { tab: 'nation', el: '.section.roads' }, key: String(Math.floor(v.value * 20)) });
  }
  if (was && now) {
    const moved = others.map((o) => ({ o, d: (now.rel[o.id] ?? 0) - (was.rel[o.id] ?? 0) })).sort((x, y) => x.d - y.d);
    const why = (id: string, sign: 1 | -1) => causes(b!.relWhy[id] ?? {}, REL, sign, 2, 1).text;
    const worst = moved[0], best = moved.at(-1);
    if (worst && worst.d <= -8) add('rel', '💔', 'warn', worst.d <= -20 ? 68 : 52, T.relDown, { a: nm(worst.o.id), b: num(now.rel[worst.o.id]), d: sgn(worst.d) }, { why: why(worst.o.id, -1), tip: now.rel[worst.o.id] > -50 ? T.relTip : undefined, go: { tab: 'assembly' } });
    if (best && best.d >= 8 && now.rel[best.o.id] >= 0) add('relup', '🤝', 'good', 28, T.relUp, { a: nm(best.o.id), b: now.rel[best.o.id], d: best.d }, { why: why(best.o.id, 1), go: { tab: 'assembly' } });
  }
  const asked = (s.referendums ?? []).find((r) => r.owner === p.id && r.status === 'asked');
  if (asked) add('referendum', '🗳', 'warn', 72, T.referendum, { a: nm(asked.by), p: place(asked.tile) }, { go: { tab: 'assembly', el: '.section.referendum' } });
  const sued = (s.court ?? []).find((c) => c.vs === p.id && c.status === 'filed' && c.accepted === undefined), must = (s.court ?? []).find((c) => c.vs === p.id && c.status === 'pending');
  if (must) add('comply', '⚖', 'bad', 81, T.comply, { n: must.due ?? s.turn }, { go: { tab: 'assembly', el: '.section.court' } });
  else if (sued) add('court', '⚖', 'warn', 71, T.court, { a: nm(sued.by) }, { go: { tab: 'assembly', el: '.section.court' } });
  const drafts = (s.treaties ?? []).filter((t) => t.status === 'draft' && t.parties.includes(p.id) && !t.signatures.some((x) => x.by === p.id)).length;
  if (drafts) add('sign', '📜', 'info', 64, T.sign, { n: drafts }, { go: { tab: 'assembly', el: '.section.treaties' } });
  const ending = (s.treaties ?? []).find((t) => t.status === 'in_force' && t.parties.includes(p.id) && t.until !== undefined && t.until - s.turn <= 1);
  if (ending) add('expiring', '📜', 'warn', 50, T.expiring, { a: ending.parties.filter((x) => x !== p.id).map(nm).join(', '), n: Math.max(1, ending.until! - s.turn + 1) }, { go: { tab: 'assembly', el: '.section.treaties' } });
  const offers = s.trades.filter((t) => t.to === p.id).length;
  if (offers) add('offers', '📦', 'info', 56, T.offers, { n: offers }, { go: { tab: 'trade', el: '.section.offers' } });
  const votes = sessionOpen(s) ? (s.assembly?.proposals ?? []).filter((x) => !x.votes[p.id]).length : 0;
  if (votes) add('votes', '🗳', 'info', 48, T.votes, { n: votes }, { go: { tab: 'assembly' } });
  for (const n of (s.news ?? []).filter((x) => x.kind === 'path' && x.a !== p.id && x.turn >= s.turn - 1 && x.tag)) add('path.' + n.a, '🧭', 'info', 36, T.rivalPath, { a: nm(n.a), v: tr(PATHS[n.tag as keyof typeof PATHS].name) }, { go: { tab: 'nation', el: '.section.path' } });

  // ---- at home, when there is time
  if (s.turn >= PATH_FROM && !p.path) add('path', '🧭', 'info', s.turn === PATH_FROM ? 65 : 38, T.path, undefined, { tip: T.pathTip, go: { tab: 'nation', el: '.section.path' }, key: 'path' });
  if ((s.news ?? []).some((n) => n.kind === 'comeback' && n.a === p.id && n.turn === s.turn)) add('comeback', '🗳', 'good', 67, T.comeback, undefined, { go: { tab: 'chat' } });
  const el = p.soc?.elections?.at(-1);
  if (el && el.turn === s.turn && !el.won) add('election', '🗳', 'warn', 53, T.electionNow, undefined, { go: { tab: 'nation', el: '.section.soc' } });
  else if (s.settings.outTurns && p.soc && p.soc.nextElection - s.turn <= 2 && p.soc.nextElection > s.turn && p.soc.approval < 53) add('election', '🗳', 'warn', 66, T.electionOut, { t: p.soc.nextElection - s.turn, n: Math.round(p.soc.approval), k: s.settings.outTurns }, { tip: FIX.approval.tip, go: { tab: 'nation', el: '.section.soc' } });
  else if (!s.settings.outTurns && p.soc && p.soc.nextElection === s.turn + 1 && p.soc.approval < 50) add('election', '🗳', 'warn', 55, T.election, { n: Math.round(p.soc.approval) }, { tip: FIX.approval.tip, go: { tab: 'nation', el: '.section.soc' } });
  const lead = p.soc?.leader, home: Go = { tab: 'nation', el: '.section.leader' };
  for (const r of (lead?.record ?? []).filter((r) => r.turn === s.turn)) add('pledge.' + r.kind, '📣', r.kept ? 'good' : 'warn', r.kept ? 30 : 54, r.kept ? T.pledgeKept : T.pledgeBroken, { x: say(PLEDGE[r.kind].name) }, { go: home });
  const dueNext = lead?.pledges?.find((x) => x.due === s.turn + 1 && !pledgeState(s, p, x.kind, x.goal).ok);
  if (dueNext) add('pledgeDue', '📣', 'warn', 47, T.pledgeDue, { x: say(PLEDGE[dueNext.kind].name) }, { go: home });
  if (s.turn >= 2 && !p.projects?.length && techCount(p) < TECH.length) add('labs', '🔬', 'info', 42, T.labs, undefined, { tip: T.labsTip, go: { tab: 'science' }, key: 'labs' });
  return out.sort((x, y) => y.w - x.w);
}

/** The largest unfriendly force standing next to one of our cities, if it outnumbers the defenders there. */
export function threatOf(s: GameState, p: Player) {
  const at = new Map<number, Map<string, number>>();
  for (const u of Object.values(s.units)) {
    if (UNITS[u.type].domain !== 'land' || u.carriedBy) continue;
    const m = at.get(u.tile) ?? new Map<string, number>(); at.set(u.tile, m);
    m.set(u.owner, (m.get(u.owner) ?? 0) + 1);
  }
  const allies = alliesOf(s, p.id);
  const foe = (id: string) => id !== p.id && !allies.includes(id) && !s.players.find((x) => x.id === id)?.isIndependent
    && (relationOf(s, p.id, id) <= -10 || (p.attackedBy?.[id] ?? -9) >= s.turn - 3);
  let best: { tile: number; by: string; n: number; mine: number } | null = null;
  s.tiles.forEach((ts, tile) => {
    if (!ts.cities[p.id]) return;
    const mine = at.get(tile)?.get(p.id) ?? 0, sum = new Map<string, number>();
    for (const t of TILES[tile].neighbors) for (const [id, n] of at.get(t) ?? []) if (foe(id)) sum.set(id, (sum.get(id) ?? 0) + n);
    for (const [by, n] of sum) if (n >= 3 && n > mine && (!best || n - mine > best.n - best.mine)) best = { tile, by, n, mine };
  });
  return best as { tile: number; by: string; n: number; mine: number } | null;
}

/** The victory this nation is closest to. */
export function nearestRoad(s: GameState, p: Player) {
  const v = [...victoryProgress(s, p)].sort((a, b) => b.value - a.value)[0];
  return v && v.value > 0 ? { ...v, text: say(T.road, { v: tr(v.label), n: Math.round(v.value * 100) }) } : null;
}

export interface Said { game: string; turn: number; now: Record<string, [key: string, times: number]>; was: Record<string, [key: string, times: number]> }
/** A standing matter told last turn and unchanged since steps behind the news; small ones fall silent after two turns and are
 *  brought up again every sixth. */
export function quieten(items: Item[], said: Said | undefined, game: string, turn: number): { items: Item[]; said: Said } {
  const was = said?.game !== game ? {} : said.turn === turn ? said.was : said.turn === turn - 1 ? said.now : {};
  const now: Said['now'] = {};
  const left = items.flatMap((x) => {
    if (!x.key) return [x];
    const times = was[x.id]?.[0] === x.key ? was[x.id][1] + 1 : 0;
    now[x.id] = [x.key, times];
    if (!times) return [x];
    return x.w < 50 && times % 6 >= 2 ? [] : [{ ...x, w: x.w / 2 }];
  });
  return { items: left.sort((x, y) => y.w - x.w), said: { game, turn, now, was } };
}
