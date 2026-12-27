/** The small advertisement at the foot of a front page: dry jokes from the world of the game. Some answer the news of
 *  the quarter (`when`: kinds of story in that issue), the others take turns. Every line is written in the four languages. */
import type { M } from './guide/say';

export interface Ad { when?: string[]; h: M; t: M; s?: M }   // headline, text, small print

export const ADS: Ad[] = [
  { h: ['ATLAS GLOBES', '아틀라스 지구본', 'ГЛОБУСЫ «АТЛАС»', '阿特拉斯地球仪'], t: ['Borders updated every quarter.', '국경선은 분기마다 고쳐 드립니다.', 'Границы обновляем каждый квартал.', '国界每季度更新。'] },
  { h: ['MAPMAKER WANTED', '지도 제작자 구함', 'ТРЕБУЕТСЯ КАРТОГРАФ', '招聘地图绘制员'], t: ['Bring your own pencil.', '연필 지참 필수.', 'Карандаш приносите свой.', '请自备铅笔。'], s: ['The last one used ink.', '전임자는 볼펜을 썼습니다.', 'Прежний рисовал чернилами.', '上一位用的是钢笔。'] },
  { h: ['CONFERENCE CHAIRS', '회담용 의자', 'КРЕСЛА ДЛЯ ПЕРЕГОВОРОВ', '会谈专用椅'], t: ['So uncomfortable that peace comes 40% sooner.', '너무 불편해서 평화가 40% 빨리 옵니다.', 'Такие неудобные, что мир наступает на 40% быстрее.', '坐着太难受，和平提前四成到来。'], s: ['Cushions sold to permanent members only.', '방석은 상임이사국에만 판매합니다.', 'Подушки только для постоянных членов.', '坐垫仅售予常任理事国。'] },
  { h: ['LOST PROPERTY', '분실물 안내', 'БЮРО НАХОДОК', '失物招领'], t: ['One glove, two umbrellas, one submarine.', '장갑 한 짝, 우산 두 개, 잠수함 한 척.', 'Одна перчатка, два зонта, одна подводная лодка.', '手套一只，雨伞两把，潜艇一艘。'], s: ['Proof of ownership required for the umbrellas.', '우산은 본인 확인 후 돌려드립니다.', 'Зонты выдаём по документам.', '领取雨伞须出示证件。'] },
  { h: ['CAT MISSING', '고양이를 찾습니다', 'ПРОПАЛА КОШКА', '寻猫启事'], t: ['Answers to “Neutral”. Comes to neither side.', '이름은 “중립”. 불러도 어느 편으로도 오지 않습니다.', 'Кличка «Нейтралитет». Не идёт ни к одной из сторон.', '名叫“中立”，谁叫都不过去。'] },
  { h: ['ALLY SOUGHT', '동맹을 찾습니다', 'ИЩУ СОЮЗНИКА', '诚征盟友'], t: ['Long term only. Must like long borders.', '오래 가실 분만. 국경이 긴 분 환영.', 'Только надолго. Длинная граница приветствуется.', '只求长久，国界绵长者优先。'], s: ['Former allies need not write.', '전 동맹은 연락을 삼가 주세요.', 'Бывших союзников просим не писать.', '前盟友勿扰。'] },
  { h: ['LANGUAGE SCHOOL', '외국어 속성반', 'ЯЗЫКОВЫЕ КУРСЫ', '外语速成班'], t: ['Say “we are deeply concerned” in twelve languages.', '“깊은 우려를 표합니다”를 12개 언어로.', '«Мы глубоко обеспокоены» на двенадцати языках.', '用十二种语言说“深表关切”。'], s: ['“Sorry” is taught in the advanced class.', '“미안합니다”는 고급반에서 배웁니다.', '«Простите» проходим в старшей группе.', '“对不起”在高级班教授。'] },
  { h: ['FLATS WITH A BORDER VIEW', '국경 전망 아파트', 'КВАРТИРЫ С ВИДОМ НА ГРАНИЦУ', '国境景观公寓'], t: ['See two countries from your sofa.', '거실에서 두 나라가 보입니다.', 'Две страны прямо с дивана.', '坐在沙发上就能看到两个国家。'], s: ['Which one you live in may change.', '사시는 나라는 바뀔 수 있습니다.', 'Страна проживания может измениться.', '所属国家可能变更。'] },
  { h: ['THE NEW WIRELESS', '최신형 라디오', 'НОВЫЙ РАДИОПРИЁМНИК', '新型收音机'], t: ['Hear the news before you read it.', '신문보다 먼저 소식을 들으세요.', 'Услышьте новости раньше, чем прочтёте.', '先听新闻，再看报纸。'], s: ['Batteries not included. Nor is the truth.', '건전지 별매. 진실도 별매.', 'Батарейки отдельно. Правда тоже.', '电池另售，真相亦另售。'] },
  { h: ['TRANSOCEANIC LINES', '대양 여객선', 'ТРАНСОКЕАНСКИЕ ЛИНИИ', '远洋客轮'], t: ['We call at every port. Blockaded ones we wave at.', '모든 항구에 들릅니다. 봉쇄된 항구에는 손을 흔들어 드립니다.', 'Заходим во все порты. Блокированным машем рукой.', '停靠所有港口。遇封锁，则挥手致意。'] },
  { h: ['BUNKER CUCKOO CLOCK', '벙커용 뻐꾸기시계', 'ЧАСЫ С КУКУШКОЙ ДЛЯ БУНКЕРА', '地堡专用布谷鸟钟'], t: ['The cuckoo whispers.', '뻐꾸기가 속삭입니다.', 'Кукушка говорит шёпотом.', '布谷鸟只会小声说话。'] },
  { h: ['STATUES CLEANED', '동상 청소', 'ЧИСТКА ПАМЯТНИКОВ', '雕像清洗'], t: ['We remove pigeons, rust and previous leaders.', '비둘기 자국, 녹, 지난 지도자까지 말끔히.', 'Удаляем голубей, ржавчину и прежних вождей.', '清除鸽粪、铁锈和前任领导人。'] },
  { h: ['UMBRELLAS', '튼튼한 우산', 'ПРОЧНЫЕ ЗОНТЫ', '结实雨伞'], t: ['For rain. For the nuclear kind, ask your allies.', '비만 막아 드립니다. 핵우산은 동맹에 문의하세요.', 'От дождя. За ядерным зонтом — к союзникам.', '只挡雨。核保护伞请咨询盟友。'] },
  { h: ['CHESS LESSONS', '체스 교실', 'УРОКИ ШАХМАТ', '国际象棋课'], t: ['No taking moves back. Generals included.', '무르기 없습니다. 장군님도 예외 없습니다.', 'Ходы не возвращаем. Генералам тоже.', '落子无悔，将军也不例外。'] },
  { h: ['SUBSCRIBE TODAY', '정기 구독 안내', 'ПОДПИШИТЕСЬ СЕГОДНЯ', '欢迎订阅本报'], t: ['Yesterday’s scoop, on your doorstep tomorrow.', '어제의 특종을 내일 아침 문 앞에.', 'Вчерашняя сенсация завтра у вашей двери.', '昨天的独家，明早送到家门口。'], s: ['Corrections are free of charge.', '정정 보도는 무료입니다.', 'Опровержения бесплатно.', '更正启事免费赠送。'] },
  { h: ['ROCKET ENGINEERS WANTED', '로켓 기술자 모집', 'НУЖНЫ РАКЕТЧИКИ', '招聘火箭工程师'], t: ['Must be able to count backwards.', '숫자를 거꾸로 셀 수 있는 분.', 'Умение считать в обратном порядке обязательно.', '要求：会倒着数数。'], s: ['From ten is enough.', '열부터면 충분합니다.', 'Достаточно от десяти.', '从十开始即可。'] },
  { h: ['CAPITAL REMOVALS', '수도 이전 전문 이사', 'ПЕРЕЕЗД СТОЛИЦ', '迁都搬家公司'], t: ['Marble columns wrapped at no extra charge.', '대리석 기둥도 추가 요금 없이 포장해 드립니다.', 'Мраморные колонны упакуем бесплатно.', '大理石柱免费打包。'] },
  // ---------- answers to the news ----------
  { when: ['battle', 'mobilise'], h: ['ARMY BOOTS REPAIRED', '군화 수선', 'РЕМОНТ САПОГ', '军靴修理'], t: ['Guaranteed for a thousand miles forward.', '전진 천 리까지 보증합니다.', 'Гарантия — тысяча вёрст вперёд.', '前进千里，质量保证。'], s: ['Warranty void in retreat.', '후퇴 시 보증이 끝납니다.', 'При отступлении гарантия не действует.', '后退则保修失效。'] },
  { when: ['battle', 'mobilise'], h: ['MOTHER’S WOOL SOCKS', '어머니표 털양말', 'НОСКИ ОТ МАМЫ', '妈妈牌羊毛袜'], t: ['Fits every foot on both sides of the front.', '전선 양쪽 어느 발에도 맞습니다.', 'Подходят ногам по обе стороны фронта.', '前线两边的脚都合适。'] },
  { when: ['treaty'], h: ['TREATY FOUNTAIN PENS', '조약 서명용 만년필', 'РУЧКИ ДЛЯ ДОГОВОРОВ', '签约专用钢笔'], t: ['The ink is permanent. The treaty is up to you.', '잉크는 지워지지 않습니다. 조약은 장담 못 합니다.', 'Чернила вечные. За договор не ручаемся.', '墨水永不褪色，条约概不担保。'] },
  { when: ['tariff', 'trade'], h: ['TARIFFS EXPLAINED', '관세 상담소', 'ОБЪЯСНИМ ПОШЛИНЫ', '关税咨询'], t: ['Someone pays. We find out who.', '누군가는 냅니다. 누구인지 찾아 드립니다.', 'Кто-то платит. Мы выясним кто.', '总有人买单，我们帮您查是谁。'], s: ['Usually you.', '대개는 본인이십니다.', 'Обычно вы.', '通常是您。'] },
  { when: ['inflation'], h: ['WHEELBARROWS', '손수레 팝니다', 'ТАЧКИ', '手推车'], t: ['The modern wallet.', '요즘 시대의 지갑입니다.', 'Современный кошелёк.', '新时代的钱包。'], s: ['Price valid until lunch.', '가격은 점심때까지만 유효합니다.', 'Цена действует до обеда.', '价格仅在午饭前有效。'] },
  { when: ['bonds'], h: ['GOVERNMENT BONDS', '국채 청약 안내', 'ГОСОБЛИГАЦИИ', '国债认购'], t: ['Lend to your country. It knows where you live.', '나라에 빌려주세요. 어디 사시는지는 나라가 압니다.', 'Одолжите стране. Она знает, где вы живёте.', '借钱给国家，国家知道您住哪儿。'] },
  { when: ['default'], h: ['SAFE FOR SALE', '금고 팝니다', 'ПРОДАЁТСЯ СЕЙФ', '出售保险柜'], t: ['As new. Nothing has been in it for some time.', '새것 같습니다. 한동안 든 것이 없었습니다.', 'Как новый: внутри давно ничего не было.', '几乎全新，里面空了好一阵。'], s: ['Enquiries: the Treasury.', '문의: 재무부', 'Обращаться в казначейство.', '联系人：财政部'] },
  { when: ['gdp', 'frenzy', 'default'], h: ['ASK THE OCTOPUS', '문어 박사의 주가 전망', 'СПРОСИТЕ ОСЬМИНОГА', '章鱼博士看股市'], t: ['Right half the time. Ahead of most experts.', '적중률 절반. 웬만한 전문가보다 높습니다.', 'Угадывает в половине случаев. Чаще экспертов.', '准确率一半，胜过多数专家。'] },
  { when: ['oil_price'], h: ['BICYCLES', '자전거', 'ВЕЛОСИПЕДЫ', '自行车'], t: ['Endless miles to the gallon.', '리터당 무한 킬로미터.', 'Расход топлива: один завтрак.', '百公里油耗：零。'], s: ['Runs on breakfast.', '연료는 아침밥입니다.', 'Обед — для дальних поездок.', '燃料：早饭。'] },
  { when: ['blackout'], h: ['CANDLES', '양초', 'СВЕЧИ', '蜡烛'], t: ['The only power station that has never failed.', '한 번도 멈춘 적 없는 유일한 발전소.', 'Единственная электростанция без аварий.', '唯一从未停机的发电站。'], s: ['Written by candlelight.', '이 광고는 촛불 아래에서 썼습니다.', 'Написано при свече.', '本广告写于烛光之下。'] },
  { when: ['election'], h: ['ELECTION FLOWERS', '선거 화환', 'ЦВЕТЫ К ВЫБОРАМ', '选举花篮'], t: ['Same flowers for winners and losers. We change the ribbon.', '당선과 낙선, 꽃은 같고 리본만 다릅니다.', 'Победителям и проигравшим одни цветы. Меняем ленту.', '当选落选花都一样，只换缎带。'] },
  { when: ['protest', 'referendum'], h: ['PLACARDS MADE', '피켓 제작', 'ПЛАКАТЫ НА ЗАКАЗ', '标语牌定制'], t: ['Spelling checked free. Opinions left as they are.', '맞춤법 검사는 무료. 의견은 고치지 않습니다.', 'Орфографию проверим бесплатно. Мнения не правим.', '免费检查错别字，观点概不修改。'] },
  { when: ['censorship'], h: ['BLACK INK', '검은 잉크', 'ЧЁРНАЯ ТУШЬ', '黑墨水'], t: ['Used daily by ████ and the Ministry of ██████.', '████와 ███부가 매일 쓰는 바로 그 제품.', 'Ежедневный выбор ████ и министерства ██████.', '████和██部每日使用。'] },
  { when: ['launch'], h: ['CURTAINS', '커튼 특가', 'ШТОРЫ', '窗帘特价'], t: ['Now also for the roof.', '이제 지붕용도 있습니다.', 'Теперь и для крыши.', '现已推出屋顶款。'], s: ['Think of the satellites.', '위성이 지나갑니다.', 'Помните о спутниках.', '卫星正从头顶经过。'] },
  { when: ['launch_fail'], h: ['ROCKET PARTS', '로켓 부품 팝니다', 'ЗАПЧАСТИ РАКЕТЫ', '出售火箭零件'], t: ['Hardly used. Flown once, briefly.', '거의 새것. 딱 한 번, 잠깐 날았습니다.', 'Почти новые. Летали один раз, недолго.', '几乎全新，只飞过一次，很短。'], s: ['Collect them yourself, over a wide area.', '넓은 지역에서 직접 주워 가세요.', 'Самовывоз с большой территории.', '请自行到大片区域内捡取。'] },
  { when: ['cyber'], h: ['PASSWORD KEEPERS', '비밀번호 보관소', 'ХРАНИТЕЛИ ПАРОЛЕЙ', '密码保管所'], t: ['Forget yours. We already know it.', '잊으셔도 됩니다. 저희가 이미 압니다.', 'Забудьте свой. Мы его уже знаем.', '忘了也没关系，我们早就知道。'] },
  { when: ['tech_theft', 'sabotage'], h: ['TRENCH COATS', '트렌치코트', 'ПЛАЩИ', '风衣'], t: ['No one will notice you. Everyone on the bench has one.', '눈에 띄지 않습니다. 공원 벤치의 모두가 입었으니까요.', 'Вас не заметят: на скамейке в таких все.', '绝不显眼，公园长椅上人人都穿。'] },
  { when: ['council', 'censure'], h: ['CARAFES FOR SPEAKERS', '연설용 물병', 'ГРАФИНЫ ДЛЯ ОРАТОРОВ', '演讲专用水壶'], t: ['Holds four hours of speech.', '네 시간 연설 분량이 들어갑니다.', 'Хватает на четыре часа речи.', '容量：四小时演讲。'], s: ['Veto sold separately.', '거부권은 별매입니다.', 'Право вето отдельно.', '否决权另售。'] },
  { when: ['court_filed', 'court_ruling', 'court_defied', 'court_complied'], h: ['LAWYERS FOR NATIONS', '국가 전문 변호사', 'АДВОКАТЫ ДЛЯ ГОСУДАРСТВ', '国家专属律师'], t: ['If you win, you pay. If you lose, you say you never agreed to it.', '이기면 수임료를, 지면 불복 성명서를 드립니다.', 'Выиграете — платите. Проиграете — составим протест.', '赢了付费，输了代写抗议声明。'] },
  { when: ['path'], h: ['POCKET COMPASS', '휴대용 나침반', 'КАРМАННЫЙ КОМПАС', '便携指南针'], t: ['Shows north. The rest of the way is yours.', '북쪽은 알려 드립니다. 나머지 길은 직접 정하세요.', 'Показывает север. Остальной путь за вами.', '只指北，其余的路您自己选。'] },
  { when: ['nuke_test', 'missile_dev'], h: ['WINDOW GLAZIERS', '유리창 교체', 'СТЕКОЛЬЩИКИ', '玻璃更换'], t: ['Now taking bookings downwind.', '바람 부는 쪽 동네 예약받습니다.', 'Принимаем заявки с подветренной стороны.', '下风向地区接受预约。'] },
];
/** After a nuclear strike or a famine nobody sells anything. */
export const NO_AD: Ad = { h: ['THIS SPACE IS EMPTY', '이 자리는 비워 둡니다', 'ЭТО МЕСТО ПУСТУЕТ', '此处留白'], t: ['Today we have nothing to sell.', '오늘은 팔 것이 없습니다.', 'Сегодня нам нечего продавать.', '今天，我们没有什么可卖。'] };

const TURNS = ADS.filter((a) => !a.when);
/** The advertisement of one issue: always the same for the same paper and issue. */
export function adFor(paper: number, issue: number, kinds: Set<string>): Ad {
  if (kinds.has('nuke_strike') || kinds.has('fallen') || kinds.has('hunger')) return NO_AD;
  const topical = ADS.filter((a) => a.when?.some((k) => kinds.has(k)));
  if (topical.length && (paper + issue) % 3) return topical[(paper + issue) % topical.length];
  return TURNS[(paper + issue * 7) % TURNS.length];   // 17 of them: none comes back before all have been seen
}
