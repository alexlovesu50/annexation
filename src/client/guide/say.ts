/** Texts of the chief of staff: every line is written in the four languages side by side, so nothing here goes through
 *  the on-screen translator (its panels carry data-notr). */
import { UNIT_ORDER, kitStacks } from '../../shared/data';
import type { BotStyle, GameSettings } from '../../shared/types';
import { getLang, particles, type Lang } from '../i18n';

export type M = readonly [en: string, ko: string, ru: string, zh: string];
export type Vars = Record<string, string | number>;
const AT: Record<Lang, 0 | 1 | 2 | 3> = { en: 0, ko: 1, ru: 2, zh: 3 };
export function say(m: M, v?: Vars) {
  const lang = getLang(), x = v ? m[AT[lang]].replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? '')) : m[AT[lang]];
  return lang === 'ko' ? particles(x) : lang === 'en' ? x.replace(/(^|[^\d.,])1 turns\b/g, (_, a) => `${a}1 turn`) : x;
}
/** Computer nations are called "AI Atlas": the chief of staff leaves the "AI" out. */
export const bare = (name?: string) => (name ?? '').replace(/^AI\s+/, '');

export const ROLE: M = ['Chief of staff', '비서실장', 'Глава аппарата', '幕僚长'];
export const BOT_BLURB: Record<BotStyle, M> = {
  neutral: ['Avoids friction, trades generously and accepts peace. Only strikes back at nations that attack it.', '다툼을 피하고 후하게 거래하며 평화 제안을 받아들여요. 공격받을 때만 반격해요.', 'Избегает трений, щедро торгует и принимает мир. Отвечает только тем, кто напал.', '避免摩擦，交易慷慨，接受和平。只反击进攻自己的国家。'],
  merchant: ['Economy first. Offers and accepts trades for profit, defends well, rarely starts a war.', '경제가 먼저예요. 이익이 되는 거래를 주고받고 수비가 단단하며, 전쟁은 거의 시작하지 않아요.', 'Экономика прежде всего. Торгует ради прибыли, хорошо обороняется, редко начинает войну.', '经济优先。为利润而交易，防守稳固，很少挑起战争。'],
  opportunist: ['Preys on weak nations and on those already at war. Balanced army and economy.', '약한 나라나 이미 전쟁 중인 나라를 노려요. 군대와 경제의 균형을 맞춰요.', 'Нападает на слабых и на тех, кто уже воюет. Армия и экономика в равновесии.', '专挑弱国和已陷入战争的国家下手。军力与经济均衡。'],
  expansionist: ['Large army. Attacks anyone it can beat and launches invasions across the sea.', '군대가 커요. 이길 수 있는 상대라면 누구든 공격하고 바다 건너로도 침공해요.', 'Большая армия. Нападает на всех, кого может победить, и высаживается за морем.', '军队庞大。进攻一切能打赢的对手，并跨海入侵。'],
  dictator: ['Erratic leader: names a new enemy every few turns, swings between threats and sudden deals, lashes out at everyone when the regime is shaken.', '종잡을 수 없는 지도자예요. 몇 턴마다 새로운 적을 지목하고, 협박과 갑작스러운 거래를 오가며, 정권이 흔들리면 모두에게 덤벼요.', 'Непредсказуемый лидер: каждые несколько ходов называет нового врага, мечется между угрозами и внезапными сделками, а когда режим шатается, бросается на всех.', '反复无常的领袖：每隔几回合就点名新敌人，时而威胁时而突然交易，政权动摇时会攻击所有人。'],
};
export const LOOKBACK: M = ['Look back', '돌아보기', 'Как это было', '回顾'];
export const LOBBY = {
  title: ['How the world begins', '시나리오', 'Сценарий', '开局剧本'], first: ['Good first game', '첫 게임 추천', 'Для первой игры', '新手推荐'],
  details: ['Detailed settings', '세부 설정', 'Подробные настройки', '详细设置'], own: ['Your own settings', '직접 정한 설정', 'Свои настройки', '自定义设置'],
  ownWhy: ['Numbers changed under Detailed settings. Pick a scenario to go back.', '세부 설정에서 값을 바꿨어요. 시나리오를 고르면 원래대로 돌아가요.', 'Числа изменены в подробных настройках. Выберите сценарий, чтобы вернуть их.', '已在详细设置中修改数值。选择剧本即可还原。'],
  land: ['How many territories each nation places at the start, by how many cities stand on them.', '시작할 때 나라마다 배치할 영토 수예요. 영토에 도시가 몇 개 들어가는지로 나눠 정해요.', 'Сколько земель каждая страна расставит в начале и сколько городов будет на каждой.', '开局时每个国家布置的领土数量，按每块领土上的城市数划分。'],
  landSum: ['Each nation: {l} territories, {c} cities', '나라마다 영토 {l}곳, 도시 {c}개', 'У каждой страны земель: {l}, городов: {c}', '每国领土{l}块，城市{c}座'],
  facts: ['{l} territories · {c} cities · {u} units', '영토 {l}곳 · 도시 {c}개 · 유닛 {u}개', 'Земель: {l} · городов: {c} · войск: {u}', '领土{l} · 城市{c} · 部队{u}'], plus: [' · {n} independents', ' · 독립국 {n}개', ' · независимых: {n}', ' · 独立国家{n}'],
  size: [['6 cities each', '도시 6개 영토', 'По 6 городов', '6城领土'], ['4 cities each', '도시 4개 영토', 'По 4 города', '4城领土'], ['2 cities each', '도시 2개 영토', 'По 2 города', '2城领土']],
  vote: ['Losing an election', '선거에서 지면', 'При поражении на выборах', '选举失利时'], voteStay: ['Only the ruling party changes', '여당만 바뀌고 계속 이끌기', 'Меняется только правящая партия', '只更换执政党'],
  voteOut: ['Out of office for {n} turns', '{n}턴 동안 실각 (AI가 운영)', 'Потеря власти, ходов: {n} (правит ИИ)', '下台 {n} 回合（AI 治国）'],
} satisfies Record<string, M | M[]>;
export const SCENE: Record<'standard' | 'young' | 'eve' | 'builders' | 'crowded', { icon: string; name: M; about: M }> = {
  standard: { icon: '🌍', name: ['Balance of power', '힘의 균형', 'Баланс сил', '势均力敌'], about: ['Everyone starts with a settled country and a small army.', '모두 자리 잡은 나라와 적당한 군대로 시작해요.', 'У каждого сложившаяся страна и небольшая армия.', '各国疆域已定，军力适中。'] },
  young: { icon: '🌱', name: ['Young nations', '신생 국가', 'Молодые страны', '新生国家'], about: ['Little land and few troops. Setup is over quickly.', '작은 땅과 적은 병력. 처음 배치가 금방 끝나요.', 'Мало земли и войск. Расстановка быстро закончится.', '地少兵少，布置很快完成。'] },
  eve: { icon: '⚔️', name: ['Eve of war', '전쟁 전야', 'Канун войны', '战争前夜'], about: ['Great armies already stand at the borders.', '모두 대군을 거느리고 시작해요. 언제 전쟁이 터질지 몰라요.', 'Большие армии уже стоят у границ.', '各国大军已陈兵边境。'] },
  builders: { icon: '🏗️', name: ['Age of peace', '평화의 시대', 'Мирная эпоха', '和平年代'], about: ['Many cities, full stores and not one soldier.', '도시와 자원은 넉넉한데 군대는 하나도 없어요.', 'Много городов и запасов, но ни одного солдата.', '城市众多，资源充足，却没有一兵一卒。'] },
  crowded: { icon: '🧩', name: ['Crowded world', '붐비는 세계', 'Тесный мир', '拥挤的世界'], about: ['Independent nations lie in between: win them over or take them.', '독립국이 사이사이에 있어요. 내 편으로 만들거나 차지하세요.', 'Между вами независимые страны: склоните их на свою сторону или захватите.', '各国之间有独立国家：拉拢或夺取。'] },
};
/** What each nation starts with in a scenario, in one line. */
export function sceneFacts({ kit, independents }: GameSettings) {
  const stacks = kitStacks(kit);
  return say(LOBBY.facts, { l: stacks.length, c: stacks.reduce((n, x) => n + x, 0), u: UNIT_ORDER.reduce((n, u) => n + (kit.units[u] ?? 0), 0) }) + (independents ? say(LOBBY.plus, { n: independents }) : '');
}
export const FINISHED: M = ['Finished games', '끝난 게임', 'Законченные игры', '已结束的游戏'];
export const HOME: M = ['Home', '홈으로', 'На главную', '返回主页'];
export const ENDING: M = ['See the results', '결과 보기', 'Итоги игры', '查看结果'];
export const HOWTO: M = ['How to play', '게임 방법', 'Как играть', '游戏玩法'];
/** Among the first to sign up: a badge, and a touch of gold in every game. */
export const FOUNDER = {
  name: ['Founding member', '창립 멤버', 'Участник-основатель', '创始成员'], no: ['Founding member No. {n}', '창립 멤버 {n}번', 'Участник-основатель № {n}', '创始成员 第{n}号'],
  about: ['One of the first to join. In games your name and capital carry a touch of gold.', '가장 먼저 함께한 분이에요. 게임에서 이름과 수도가 금빛으로 빛나요.', 'Один из первых. В играх ваше имя и столица отмечены золотом.', '最早加入的玩家之一，游戏中你的名字和首都会泛着金光。'],
} satisfies Record<string, M>;
/** Given by hand to single people. */
export const HONOR = {
  name: ['Honorary 1st user', '명예 1호 유저', 'Почётный игрок № 1', '荣誉一号玩家'],
  about: ['A special badge from the maker of the game. Everyone you play with can see it.', '게임을 만든 사람이 직접 드린 특별 뱃지예요. 함께 게임하는 모두에게 보여요.', 'Особый значок от создателя игры. Его видят все, с кем вы играете.', '由游戏制作者亲自授予的特别徽章，一起玩的人都能看到。'],
} satisfies Record<string, M>;
export const CAPITAL: M = ['Capital', '수도', 'Столица', '首都'];
export const FORECAST: { now: M; next: M; sky: Record<'haze' | 'overcast' | 'rain' | 'storm' | 'fog' | 'snow', M> } = {
  now: ['Weather this turn: {sky}', '이번 턴 날씨: {sky}', 'Погода в этот ход: {sky}', '本回合天气：{sky}'],
  next: ['Weather next turn: {sky}', '다음 턴 날씨: {sky}', 'Погода в следующий ход: {sky}', '下回合天气：{sky}'],
  sky: { haze: ['haze', '연무', 'мгла', '霾'], overcast: ['overcast', '흐림', 'пасмурно', '阴'], rain: ['rain', '비', 'дождь', '雨'], storm: ['thunderstorm', '폭풍우', 'гроза', '雷暴'], fog: ['fog', '안개', 'туман', '雾'], snow: ['snow', '눈', 'снег', '雪'] },
};
export const ORBIT = {
  kind: { leo: ['Low orbit', '저궤도', 'Низкая орбита', '低轨'], meo: ['Medium orbit', '중궤도', 'Средняя орбита', '中轨'], geo: ['Geostationary', '정지궤도', 'Геостационарная', '静止轨道'] } as Record<'leo' | 'meo' | 'geo', M>,
  none: ['None in orbit yet', '아직 없어요', 'Пока ни одного', '尚无卫星'] as M, sea: ['Open sea', '먼바다', 'Открытое море', '远海'] as M, tilt: ['Tilt {n}°', '기울기 {n}°', 'Наклон {n}°', '倾角 {n}°'] as M,
  aimed: ['Turned this turn', '이번 턴에 방향을 바꿨어요', 'Повёрнут в этот ход', '本回合已转向'] as M, low: ['Can be shot down', '요격할 수 있어요', 'Можно сбить', '可被击落'] as M, find: ['Map', '지도', 'Карта', '地图'] as M,
  watches: ['Watching {place}', '{place} 감시', 'Следит: {place}', '监视{place}'] as M, pass: ['Next pass: {when}', '다음 통과: {when}', 'Следующий пролёт: {when}', '下次经过：{when}'] as M,
  launch: { leo: ['Launch low-orbit past here', '이곳을 지나는 저궤도 위성 발사', 'Низкая орбита над этим местом', '发射经过此地的低轨卫星'], meo: ['Launch medium-orbit past here', '이곳을 지나는 중궤도 위성 발사', 'Средняя орбита над этим местом', '发射经过此地的中轨卫星'] } as Record<'leo' | 'meo', M>,
  shoot: ['Shoot down a satellite of {name} (in range)', '{name} 위성 요격 (사거리 안)', 'Сбить спутник: {name} (в радиусе)', '击落{name}的卫星（射程内）'] as M,
  far: ['Shoot down a satellite of {name} ({d} territories away)', '{name} 위성 요격 (영토 {d}칸 거리)', 'Сбить спутник: {name} (до него {d})', '击落{name}的卫星（相距{d}格）'] as M,
  geo: ['Launch geostationary over {place}', '{place} 위에 정지궤도 위성 발사', 'Геостационарный спутник: {place}', '在{place}上空发射静止轨道卫星'] as M,
  turn: ['Turn the satellite watching {place} to here', '{place} 보던 위성을 이곳으로 돌리기', 'Повернуть сюда спутник: {place}', '将监视{place}的卫星转向此处'] as M,
  plan: ['Tilt {inc}° · sees it {n}× every {t} turns', '궤도 기울기 {inc}° · {t}턴마다 {n}번 지나가요', 'Наклон {inc}° · видит {n}× каждые {t} хода', '倾角 {inc}° · 每 {t} 回合经过 {n} 次'] as M,
  help: ['The tilt of the orbit sets how far north and south the satellite flies, and it cannot be less than the latitude of your launch pad. The track repeats, so it comes back over the same places at the same times. It cannot be changed after launch.', '궤도 기울기에 따라 남북으로 어디까지 가는지가 정해지고, 발사대의 위도보다 작게는 못 해요. 같은 길을 되풀이해 돌기 때문에 같은 곳을 같은 때에 다시 지나요. 발사한 뒤에는 바꿀 수 없어요.', 'Наклон орбиты определяет, как далеко на север и юг летает спутник; он не может быть меньше широты стартовой площадки. Трасса повторяется: спутник возвращается к тем же местам в то же время. После запуска её не изменить.', '轨道倾角决定卫星南北飞行的范围，且不能小于发射台的纬度。轨迹会重复，因此会在相同时刻再次经过同一地点。发射后无法更改。'] as M,
  pick: ['Low- and medium-orbit satellites need a place to watch: select a territory on the map and launch from its panel.', '저궤도·중궤도 위성은 집중해서 볼 곳을 정해 발사해요. 지도에서 영토를 고르면 발사 버튼이 나와요.', 'Для низкой и средней орбиты выберите, что наблюдать: нажмите территорию на карте и запустите спутник из её панели.', '低轨和中轨卫星需要选定观察地点：在地图上选择地区，然后在其面板中发射。'] as M,
  now: ['now', '지금', 'сейчас', '现在'] as M,
  same: ['this turn ({step})', '이번 턴 {step} 단계', 'в этот ход ({step})', '本回合（{step}）'] as M,
  later: ['in {t} turn(s) ({step})', '{t}턴 뒤 {step} 단계', 'через {t} ход. ({step})', '{t} 回合后（{step}）'] as M,
  steps: [['income', '수입', 'доход', '收入'], ['upkeep', '유지비', 'содержание', '维持'], ['purchase', '구매', 'закупки', '采购'], ['movement', '이동', 'движение', '移动'], ['combat', '전투', 'бой', '战斗'], ['further movement', '추가 이동', 'доп. движение', '追加移动'], ['regrouping', '재정비', 'перегруппировка', '整编']] as M[],
};
export const SETTING_LAND: M = ['Sounds of the land', '지도 가까이의 소리', 'Звуки местности', '大地的声音'];
export const SETTING_LAND_TEXT: M = ['Zoom in on the map and the music steps back: people in a city, birds over open land, waves at sea.', '지도를 확대하면 음악이 잦아들고 그곳의 소리가 들려요. 도시는 사람들, 빈 땅은 새와 바람, 바다는 파도예요.', 'Приблизьте карту, и музыка отступит: в городе слышны люди, над землёй птицы, в море волны.', '放大地图时音乐会退后，传来当地的声音：城市的人群、旷野的鸟鸣、海上的波浪。'];
export const SETTING_TOUCH: M = ['Haptic feedback', '햅틱 반응', 'Тактильный отклик', '触感反馈'];
export const SETTING_TOUCH_TEXT: M = ['A short tap in your hand when a missile hits you, in your battles and when you leave a game.', '미사일에 맞을 때, 내 전투 중에, 게임에서 나갈 때 손끝에 짧게 톡 느껴져요.', 'Короткий толчок в руке, когда в вас попала ракета, во время ваших боёв и при выходе из игры.', '被导弹击中、自己的战斗中以及退出游戏时，手上会感到短促的轻震。'];
export const SETTING_TOUCH_NONE: M = ['The browser on this device does not support it.', '이 기기의 브라우저는 햅틱을 지원하지 않아요.', 'Браузер на этом устройстве его не поддерживает.', '此设备的浏览器不支持。'];
export const SETTING: M = ['Turn reports by the chief of staff', '비서실장의 턴 보고', 'Доклады главы аппарата', '幕僚长的回合汇报'];
export const SETTING_TEXT: M = ['A short card on top of the Command tab: what changed this turn, why, and where to act.', '명령 탭 맨 위의 짧은 카드로 이번 턴에 달라진 점과 이유, 할 일을 알려줘요.', 'Короткая карточка вверху вкладки «Штаб»: что изменилось, почему и что делать.', '“指挥”标签顶部的简短卡片：本回合的变化、原因与应对。'];
