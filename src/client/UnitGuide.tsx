/** Every unit's strengths in numbers: health, armour, reach, and what it can do to each other unit. The figures come
 *  from the battle's own formulas (shared/wego/matchup.ts). Opens on the unit that was tapped, or on the comparison. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { UnitType } from '../shared/types';
import { MOVE_CAP, UNITS, UNIT_ORDER } from '../shared/data';
import { AIR_STRIKE, LOAD, WSTAT, payload } from '../shared/wego/stats';
import { damage, grade } from '../shared/wego/matchup';
import { useBack } from './back';
import { say, type M } from './guide/say';
import { Glide } from './motion';
import { UnitIcon } from './icons';
import { Cost } from './help';
import { t as tr } from './i18n';
import { DOMAINS, DomainTag } from './DomainTag';

export const openUnitGuide = (type?: UnitType) => window.dispatchEvent(new CustomEvent('annex:unitguide', { detail: type ?? null }));

export const T = {
  title: ['Unit guide', '유닛 능력치', 'Справочник войск', '部队资料'],
  one: ['One unit', '유닛별', 'Один отряд', '单个部队'],
  all: ['Compare all', '전체 비교', 'Сравнить все', '全部对比'],
  hp: ['Health', '체력', 'Здоровье', '生命'],
  attack: ['Attack', '공격력', 'Атака', '攻击'],
  armour: ['Armour', '방어력', 'Броня', '装甲'],
  sides: ['front / side / rear', '앞 / 옆 / 뒤', 'перед / борт / тыл', '前 / 侧 / 后'],
  range: ['Range', '사거리', 'Дальность', '射程'],
  speed: ['Battle speed', '전투 속도', 'Скорость в бою', '战场速度'],
  sight: ['Sight', '시야', 'Обзор', '视野'],
  move: ['Map move', '지도 이동', 'Ход по карте', '地图移动'],
  hexes: ['{n} (up to {m} with oil)', '{n}칸 (석유 쓰면 {m}칸)', '{n} (с нефтью до {m})', '{n} 格（用油最多 {m} 格）'],
  aa: ['Anti-air', '대공', 'ПВО', '防空'],
  aaText: ['{p}% within {r} km', '{r} km 안에서 {p}%', '{p}% в радиусе {r} км', '{r} 公里内 {p}%'],
  shell: ['Bombardment', '포격', 'Обстрел', '炮击'],
  upkeep: ['Upkeep', '유지비', 'Содержание', '维持费'],
  perTurn: ['{n} a turn', '턴당 {n}', '{n} за ход', '每回合 {n}'],
  cost: ['Price', '가격', 'Цена', '价格'],
  vs: ['Against each unit', '상대별 상성', 'Против каждого отряда', '对各部队的克制'],
  mine: ['We deal', '주는 피해', 'Наносим', '造成伤害'],
  theirs: ['We take', '받는 피해', 'Получаем', '受到伤害'],
  land: ['Average health lost in one round against a unit in ordinary cover. Every unit has 100. Losing a battle round, being caught in the open or being hit from the side changes this.', '평범한 엄폐를 한 상대와 한 라운드 싸울 때 평균으로 줄어드는 체력이에요. 체력은 모두 100이에요. 탁 트인 곳에 있거나 옆을 맞으면 더 크게 다쳐요.', 'Среднее здоровье, теряемое за раунд отрядом в обычном укрытии. У всех по 100. На открытом месте и при ударе в борт потери больше.', '对有普通掩护的部队，每轮平均造成的生命损失。所有部队生命均为 100。在开阔地或侧面受击时损失更大。'],
  sea: ['Average health lost in one round at sea. Every ship has 100.', '바다에서 한 라운드 동안 평균으로 줄어드는 체력이에요. 배의 체력은 모두 100이에요.', 'Среднее здоровье, теряемое в море за раунд. У всех кораблей по 100.', '海战每轮平均造成的生命损失。所有舰船生命均为 100。'],
  air: ['Aircraft are lost with a single hit. A number with % is the chance to be shot down in one attack.', '항공기는 한 번 맞으면 격추돼요. %는 한 번 공격할 때 격추될 확률이에요.', 'Самолёт гибнет от одного попадания. Процент: шанс быть сбитым за одну атаку.', '飞机中弹即坠毁。百分比为每次攻击中被击落的概率。'],
  flank: ['side {n}', '옆 {n}', 'борт {n}', '侧 {n}'],
  strong: ['Strong', '강함', 'Сильно', '强'], fair: ['Fair', '보통', 'Средне', '中'], weak: ['Weak', '약함', 'Слабо', '弱'], none: ['None', '불가', 'Нет', '无'],
  one_hit: ['1 hit', '한 방', '1 попад.', '一击'],
  load: ['Bombs by distance', '거리별 폭탄 양', 'Бомбы и дальность', '距离与载弹量'],
  loadF: ['Weapons by distance', '거리별 무장', 'Вооружение и дальность', '距离与载弹量'],
  loadText: ['The farther it flies, the more fuel it carries instead of weapons.', '멀리 날수록 연료를 더 싣느라 무장이 줄어요.', 'Чем дальше полёт, тем больше топлива вместо оружия.', '飞得越远，燃油越多，载弹越少。'],
  hex: ['{n}', '{n}칸', '{n}', '{n} 格'],
  tab: ['Tap a unit for its match-ups.', '유닛을 누르면 상성을 볼 수 있어요.', 'Нажмите на отряд, чтобы увидеть его противников.', '点按部队查看克制关系。'],
  close: ['Close', '닫기', 'Закрыть', '关闭'], more: ['Details', '자세히 보기', 'Подробнее', '查看详情'], open: ['{a}: unit guide', '{a} 능력치 보기', '{a}: характеристики', '查看{a}能力'],
  loadNow: ['Weapons {p}%', '무장 {p}%', 'Вооружение {p}%', '载弹 {p}%'],
  loadWhy: ['Long flight: more fuel, fewer weapons.', '멀리 날아서 연료를 더 싣고 무장은 줄었어요.', 'Дальний полёт: больше топлива, меньше оружия.', '航程较远：多带燃油，少带弹药。'],
} satisfies Record<string, M>;

const ROLE: Record<UnitType, M> = {
  infantry: ['Cheap and hard to dislodge from towns and woods. The only unit that annexes cities. Hurts tanks only from the side.', '싸고 도시와 숲에서 잘 버텨요. 도시를 합병할 수 있는 유일한 유닛이에요. 전차는 옆에서만 뚫어요.', 'Дешёвая и стойкая в городах и лесах. Только она присоединяет города. Танк берёт лишь в борт.', '便宜，擅守城镇与森林，唯一能吞并城市的部队。只能从侧面击穿坦克。'],
  mech: ['Fast troops with light armour. Good against infantry and guns, helpless before a tank’s front.', '빠르고 가벼운 장갑이 있어요. 보병과 포병에 좋지만 전차 정면은 못 뚫어요.', 'Быстрая, с лёгкой бронёй. Хороша против пехоты и орудий, бессильна против лба танка.', '机动快、轻装甲。克制步兵与火炮，但打不穿坦克正面。'],
  general: ['Does not shoot. Troops nearby recover their nerve twice as fast and rarely flee.', '직접 쏘지 않아요. 가까운 부대가 두 배 빨리 침착해지고 잘 도망치지 않아요.', 'Не стреляет. Войска рядом вдвое быстрее приходят в себя и реже бегут.', '不参与射击。附近部队恢复士气快一倍，且不易溃逃。'],
  tank: ['The best attacker on land: thick front armour and a gun that beats every ground unit.', '지상 유닛 가운데 공격력이 가장 세요. 앞장갑이 두껍고 모든 지상 유닛을 뚫어요.', 'Лучший в наступлении на суше: толстый лоб и пушка против любой наземной цели.', '陆上最强进攻部队：正面装甲厚，火炮可击穿一切地面部队。'],
  artillery: ['Shells from 15 km away. Low damage to one target, but it hits everyone nearby and pins them down.', '15 km 밖에서 쏴요. 한 대상에 주는 피해는 작지만 주변을 모두 때리고 꼼짝 못 하게 해요.', 'Бьёт с 15 км. Урон по одной цели мал, зато накрывает всех рядом и прижимает к земле.', '射程 15 公里。单体伤害低，但能覆盖周围并压制敌军。'],
  sam: ['The best defence against aircraft, up to 8 km. Research turns Patriot PAC-2 into PAC-3, which stops missiles, then THAAD, which stops nuclear ones too. Cannot fight on the ground, so guard it.', '8 km까지 닿는 최고의 대공 무기예요. 연구하면 패트리엇 PAC-2가 미사일을 잘 막는 PAC-3로, 다시 핵미사일까지 막는 사드로 바뀌어요. 지상전은 못 하니 지켜 주세요.', 'Лучшая защита от авиации, до 8 км. Исследования превращают Patriot PAC-2 в PAC-3 против ракет, а затем в THAAD, который сбивает и ядерные. На земле беспомощна, её нужно прикрывать.', '最强防空武器，射程 8 公里。研究后由爱国者 PAC-2 升级为擅长反导的 PAC-3，再升级为连核导弹也能拦截的萨德。无法地面作战，需要保护。'],
  aaa: ['Cheap cover against aircraft that also cuts down infantry.', '값싼 대공 수단이고 보병에게도 강해요.', 'Дешёвое прикрытие от авиации, косит и пехоту.', '廉价防空，也能有效杀伤步兵。'],
  destroyer: ['The submarine hunter: depth charges close in, rockets farther off. Carries torpedoes, 4 anti-ship missiles, 2 Tomahawks and a minefield.', '잠수함 사냥꾼이에요. 가까우면 폭뢰, 멀면 대잠 로켓을 쏴요. 어뢰와 대함 미사일 4발, 토마호크 2발, 기뢰도 실어요.', 'Охотник за подлодками: вблизи глубинные бомбы, дальше ракетоторпеды. Несёт торпеды, 4 ПКР, 2 «Томагавка» и мины.', '反潜利器：近处用深水炸弹，远处用反潜火箭。还携带鱼雷、4 枚反舰导弹、2 枚战斧和水雷。'],
  cruiser: ['Shield of the fleet: the best air defence, better still with SM-2 and SM-6. Carries 6 anti-ship missiles and 4 Tomahawks, and hunts submarines.', '함대의 방패예요. 대공이 가장 좋고 SM-2·SM-6를 연구하면 더 세져요. 대함 미사일 6발과 토마호크 4발을 싣고 잠수함도 잡아요.', 'Щит флота: лучшая ПВО, с SM-2 и SM-6 ещё сильнее. Несёт 6 ПКР и 4 «Томагавка», топит и подлодки.', '舰队之盾：防空最强，研究 SM-2、SM-6 后更强。携带 6 枚反舰导弹和 4 枚战斧，也能反潜。'],
  battleship: ['The heaviest guns and armour at sea, with 6 anti-ship missiles and 4 Tomahawks. Shells the shore. Cannot touch submarines.', '바다에서 화력과 장갑이 가장 세요. 대함 미사일 6발과 토마호크 4발도 싣고 해안을 포격해요. 잠수함은 공격 못 해요.', 'Самые мощные орудия и броня, 6 ПКР и 4 «Томагавка», обстреливает берег. Против подлодок бессилен.', '海上火力与装甲最强，携带 6 枚反舰导弹和 4 枚战斧，可炮击海岸，但无法攻击潜艇。'],
  carrier: ['Carries 4 aircraft and does not fight itself. Its planes strike three times a round at sea. As flagship it commands like a general, both the fleet around it and your troops ashore in the next territory.', '항공기 4대를 싣고 직접 싸우지는 않아요. 함재기는 바다에서 라운드마다 세 번 공격해요. 함대의 기함이라, 장군이 없어도 함께 싸우는 배와 옆 해안 영토의 내 부대를 지휘해요.', 'Несёт 4 самолёта, сам не воюет. В море её авиация бьёт трижды за раунд. Как флагман командует не хуже генерала: и кораблями рядом, и вашими войсками на соседнем берегу.', '搭载 4 架飞机，自身不作战。舰载机海战每轮出击三次。作为旗舰，它能像将军一样指挥身边的舰队，以及相邻海岸上的己方部队。'],
  submarine: ['Hard to see, and its torpedoes beat every big ship. Carries 2 missiles for ships, 2 Tomahawks and 2 minefields. Only destroyers, cruisers and fighters can hit it.', '잘 안 보이고 어뢰로 큰 배를 모두 잡아요. 대함 미사일 2발, 토마호크 2발, 기뢰 2회분도 실어요. 구축함·순양함·전투기만 공격할 수 있어요.', 'Малозаметна, её торпеды опасны для любых кораблей. Несёт 2 ПКР, 2 «Томагавка» и 2 минных поля. Её достают только эсминцы, крейсеры и истребители.', '隐蔽，鱼雷能击沉各种大舰。还携带 2 枚反舰导弹、2 枚战斧和 2 组水雷。只有驱逐舰、巡洋舰和战斗机能攻击它。'],
  transport: ['Carries 4 land units and cannot fight. Send an escort.', '지상 유닛 4개를 실어요. 싸우지 못하니 호위를 붙이세요.', 'Перевозит 4 наземных отряда, не воюет. Нужен конвой.', '可载 4 支陆军，不能作战，需要护航。'],
  fighter: ['Rules the air, escorts bombers and sinks ships with missiles. Over a battle it goes for enemy aircraft first: 30% a round to down a bomber, 20% a fighter.', '하늘을 지배하고 폭격기를 호위하며 미사일로 배를 잡아요. 전장 위에서는 적기부터 요격해요. 라운드마다 폭격기 30%, 전투기 20% 확률로 격추해요.', 'Господствует в небе, прикрывает бомбардировщики, топит корабли ракетами. Над полем боя сперва идёт на самолёты врага: за раунд 30% сбить бомбардировщик, 20% истребитель.', '夺取制空权，护航轰炸机，并用导弹击沉舰船。在战场上空先拦截敌机：每轮击落轰炸机 30%，战斗机 20%。'],
  bomber: ['Hits everything within 150 m of the target and can wreck wells, radars and bases. At sea it makes one run a round with three loads of bombs. Needs escorts.', '목표 주변 150 m를 모두 때리고 유정·레이더·기지도 부숴요. 바다에서는 라운드마다 한 번 들어가 세 번 분량을 쏟아부어요. 호위가 필요해요.', 'Накрывает всё в 150 м от цели, разрушает скважины, радары и базы. На море за раунд один заход с тройным запасом бомб. Нужен эскорт.', '打击目标周围 150 米内一切，可摧毁油井、雷达与基地。在海上每轮进入一次，投下三倍炸弹。需要护航。'],
};
const km = (m: number) => `${+(m / 1000).toFixed(1)} km`;
const GROUPS = (['land', 'sea', 'air'] as const).map((d) => UNIT_ORDER.filter((u) => UNITS[u].domain === d));

function reach(u: UnitType) { const w = WSTAT[u]; return w?.weapon ? km(w.weapon.range) : w?.indirect ? km(w.indirect.range) : w?.aa ? km(w.aa.range) : '—'; }
function punch(u: UnitType) { const a = AIR_STRIKE[u], w = WSTAT[u]; return a ? `${a.pen}×${a.shots}` : w?.weapon ? `${w.weapon.pen}` : w?.indirect ? `${w.indirect.pen}` : '—'; }

/** The chosen unit's strengths in one line; a tap opens the rest. `own`: with its picture and name, where the list does not say whose it is. */
export function UnitLine({ u, own, color }: { u: UnitType; own?: boolean; color?: string }) {
  const w = WSTAT[u], a = punch(u), r = UNITS[u].domain === 'air' ? '—' : reach(u);
  const facts: [M, string][] = [[T.attack, a], [T.armour, w?.armour.some((n) => n > 0) ? w.armour.join('/') : '—'], [T.range, r], [T.move, String(UNITS[u].move)]];
  return <button type="button" className="ug-line" aria-label={say(T.open, { a: tr(UNITS[u].name) })} data-notr onClick={(e) => { e.stopPropagation(); openUnitGuide(u); }}>
    {own && <b><UnitIcon type={u} size={18} color={color} />{tr(UNITS[u].name)}</b>}
    {facts.filter(([, v]) => v !== '—').map(([k, v], i) => <span key={i}>{say(k)} <b>{v}</b></span>)}<u>{say(T.more)}</u></button>;
}
/** A unit's picture, a way to its strengths. */
export function UnitPic({ u, n, size, color, tip }: { u: UnitType; n?: number; size: number; color: string; tip?: string }) {
  return <button type="button" className="ug-pic" aria-label={say(T.open, { a: tr(UNITS[u].name) })} data-tip={tip} onClick={(e) => { e.stopPropagation(); openUnitGuide(u); }}><UnitIcon type={u} size={size} color={color} />{n}</button>;
}

export function UnitGuide({ start, color, onClose }: { start: UnitType | null; color: string; onClose: () => void }) {
  const [all, setAll] = useState(start === null);
  const [u, setU] = useState<UnitType>(start ?? 'infantry');
  const body = useRef<HTMLDivElement>(null);
  useBack(true, onClose);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [u, all]);
  const show = (x: UnitType) => { setU(x); setAll(false); };
  return createPortal(
    <div className="modal-back" onClick={onClose}>
      <div className="modal unitguide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={say(T.title)} data-notr>
        <div className="ug-head"><h3 className="grow">{say(T.title)}</h3><button className="small" onClick={onClose} aria-label={say(T.close)}>✕</button></div>
        <Glide className="seg ug-seg">
          <button className={all ? '' : 'on'} onClick={() => setAll(false)}>{say(T.one)}</button>
          <button className={all ? 'on' : ''} onClick={() => setAll(true)}>{say(T.all)}</button>
        </Glide>
        <div className="ug-body" ref={body}>{all ? <Compare color={color} show={show} /> : <One u={u} color={color} show={show} />}</div>
      </div>
    </div>, document.body);
}

function One({ u, color, show }: { u: UnitType; color: string; show: (u: UnitType) => void }) {
  const spec = UNITS[u], w = WSTAT[u], air = spec.domain === 'air', load = LOAD[u];
  const foes = [...GROUPS.flat()].map((x) => ({ x, us: damage(u, x), them: damage(x, u) })).filter((r) => r.us || r.them)
    .filter((r) => (r.us?.flank ?? 0) > 0 || (r.them?.flank ?? 0) > 0);
  return (
    <>
      <div className="ug-pick">{GROUPS.map((g, i) => <div key={i} className={DOMAINS[i]}><DomainTag d={DOMAINS[i]} />{g.map((x) => (
        <button key={x} className={x === u ? 'on' : ''} aria-label={tr(UNITS[x].name)} aria-pressed={x === u} onClick={() => show(x)}><UnitIcon type={x} size={24} color={color} /></button>))}</div>)}</div>
      <div className="ug-name"><UnitIcon type={u} size={34} color={color} /><div><b>{tr(spec.name)}</b><p>{say(ROLE[u])}</p></div></div>
      <div className="ug-stats">
        <Stat k={T.hp} v={air ? say(T.one_hit) : '100'} />
        <Stat k={T.attack} v={punch(u)} />
        {w && <Stat k={T.armour} v={w.armour.join(' / ')} note={w.armour[0] ? T.sides : undefined} />}
        {!air && <Stat k={T.range} v={reach(u)} />}
        {w?.weapon && w.indirect && <Stat k={T.shell} v={km(w.indirect.range)} />}
        {w?.aa && <Stat k={T.aa} v={say(T.aaText, { p: Math.round(w.aa.pk * 100), r: w.aa.range / 1000 })} />}
        {w && <Stat k={T.speed} v={`${w.speed[1]} km/h`} />}
        {w && <Stat k={T.sight} v={km(w.spot)} />}
        <Stat k={T.move} v={say(T.hexes, { n: spec.move, m: MOVE_CAP[u] })} />
        <Stat k={T.upkeep} v={say(T.perTurn, { n: spec.upkeep })} />
      </div>
      <div className="ug-cost"><span>{say(T.cost)}</span><Cost c={spec.cost} /></div>
      {load && <div className="ug-load"><h4>{say(u === 'bomber' ? T.load : T.loadF)}</h4>
        <div>{[load.full, ...[1, 2, 3].map((k) => Math.round(load.full + ((load.far - load.full) * k) / 3))].map((n) => { const v = Math.round(payload(u, n) * 100); return (
          <span key={n}><i style={{ height: `${v * 0.4}px` }} /><b>{v}%</b><small>{n === load.full ? '~' : ''}{say(T.hex, { n })}</small></span>); })}</div>
        <small className="muted">{say(T.loadText)}</small></div>}
      <h4>{say(T.vs)}</h4>
      <div className="ug-vs">
        <span /><small>{say(T.mine)}</small><small>{say(T.theirs)}</small>
        {foes.map(({ x, us, them }) => <button key={x} onClick={() => show(x)}>
          <span className="ug-foe"><UnitIcon type={x} size={20} color="#9aa4b5" />{tr(UNITS[x].name)}</span>
          <Hit d={us} pct={UNITS[x].domain === 'air'} /><Hit d={them} pct={air} taken /></button>)}
      </div>
      <small className="muted">{say(spec.domain === 'sea' ? T.sea : T.land)}</small>
      <small className="muted">{say(T.air)}</small>
    </>
  );
}
const Stat = ({ k, v, note }: { k: M; v: string; note?: M }) => <div><small>{say(k)}</small><b>{v}</b>{note && <small>{say(note)}</small>}</div>;
/** One number of a match-up, coloured by whether it is good for us. */
function Hit({ d, pct, taken }: { d: { front: number; flank: number } | null; pct: boolean; taken?: boolean }) {
  const best = d?.front ?? 0, g = grade(best);
  if (!d) return <span className="ug-hit none">—</span>;
  return <span className={`ug-hit ${best || !d.flank ? g : 'fair'}${taken ? ' taken' : ''}`}><b>{best}{pct && best ? '%' : ''}</b><small>{best || !d.flank ? say(T[g]) : say(T.flank, { n: d.flank })}</small></span>;
}

function Compare({ color, show }: { color: string; show: (u: UnitType) => void }) {
  return (
    <>
      <small className="muted">{say(T.tab)}</small>
      <div className="ug-all"><table>
        <thead><tr><th /><th>{say(T.hp)}</th><th>{say(T.attack)}</th><th>{say(T.armour)}</th><th>{say(T.range)}</th><th>{say(T.move)}</th><th>{say(T.upkeep)}</th><th>{say(T.cost)}</th></tr></thead>
        <tbody>{UNIT_ORDER.map((x) => { const a = UNITS[x].domain === 'air'; return (
          <tr key={x} onClick={() => show(x)}><th><button><UnitIcon type={x} size={20} color={color} />{tr(UNITS[x].name)}</button></th>
            <td>{a ? say(T.one_hit) : 100}</td><td>{punch(x)}</td><td>{WSTAT[x]?.armour[0] ?? '—'}</td><td>{a ? '—' : reach(x)}</td><td>{UNITS[x].move}~{MOVE_CAP[x]}</td><td>{UNITS[x].upkeep}</td><td><Cost c={UNITS[x].cost} /></td></tr>); })}</tbody>
      </table></div>
      <small className="muted">{say(T.air)}</small>
    </>
  );
}
