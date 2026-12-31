// The weapons of ships on the battle screen: what a ship has left, the buttons for it, and what they do.
import { ARMS, ASM, CRUISE, MINE, SM, type Magazine } from '../shared/wego/stats';
import type { WUnit } from '../shared/wego/sim';
import { say, type M } from './guide/say';

export type ArmMode = 'salvo' | 'cruise' | 'mine';
const T = {
  salvo: ['Missile salvo', '미사일 집중 발사', 'Залп ракетами', '导弹齐射'], cruise: ['Tomahawk', '토마호크', '«Томагавк»', '战斧导弹'], mine: ['Lay mines', '기뢰 부설', 'Поставить мины', '布设水雷'],
  asm: ['Anti-ship', '대함', 'ПКР', '反舰'], crz: ['Tomahawk', '토마호크', '«Томагавк»', '战斧'], sam: ['Short-range AA', '단거리 대공', 'Ближняя ПВО', '近程防空'], mines: ['Mines', '기뢰', 'Мины', '水雷'],
  salvoTip: ['Fire every anti-ship missile left at one ship, to swamp its air defence. Each hits {a}% of the time instead of {b}%. Without this order ships fire {n} a round by themselves.', '남은 대함 미사일을 한 척에 모두 쏴서 방공망을 뚫어요. 한 발 명중률은 {b}%에서 {a}%로 낮아져요. 이 명령이 없으면 라운드마다 {n}발씩 알아서 쏴요.', 'Все оставшиеся ПКР по одному кораблю, чтобы перегрузить его ПВО. Точность каждой {a}% вместо {b}%. Без этого приказа корабли сами пускают по {n} за раунд.', '将剩余反舰导弹全部射向一艘舰，压垮其防空。单发命中率由 {b}% 降至 {a}%。不下此令时，舰艇每轮自动发射 {n} 枚。'],
  cruiseTip: ['{n} cruise missiles at a place or a unit on land, {a}% to hit, strong against armour. They follow a target you can see.', '땅 위의 지점이나 부대에 순항 미사일 {n}발을 쏴요. 명중률 {a}%, 장갑에도 강해요. 보이는 표적은 따라가요.', '{n} крылатые ракеты по месту или отряду на суше, точность {a}%, пробивают броню. За видимой целью следуют.', '向陆上地点或部队发射 {n} 枚巡航导弹，命中率 {a}%，可击穿装甲，并会跟踪可见目标。'],
  mineTip: ['A field of {n} mines up to {k} km away. Only you see it until a ship strikes one.', '{k}km 안에 기뢰 {n}발을 깔아요. 적함이 밟기 전까지 상대에게는 안 보여요.', 'Поле из {n} мин в пределах {k} км. Враг не видит его, пока не подорвётся.', '在 {k} 公里内布设 {n} 枚水雷。敌舰触雷前，对方看不到。'],
  salvoHint: ['Tap an enemy ship', '공격할 적함을 누르세요', 'Коснитесь корабля противника', '点按敌舰'], cruiseHint: ['Tap a place or an enemy unit', '지점이나 적 부대를 누르세요', 'Коснитесь места или отряда врага', '点按地点或敌军'], mineHint: ['Tap the water within {k} km', '{k}km 안의 바다를 누르세요', 'Коснитесь воды в пределах {k} км', '点按 {k} 公里内的海面'],
  empty: ['Used up', '다 썼어요', 'Израсходовано', '已用尽'], left: ['Left in the magazine', '남은 무장', 'Осталось', '剩余弹药'],
  samTip: ['Used by itself against missiles and aircraft: {p}% a shot against missiles, {k} km.', '미사일과 항공기를 알아서 요격해요. 미사일 요격률은 한 발에 {p}%, 거리 {k}km예요.', 'Работает сама по ракетам и самолётам: {p}% на выстрел по ракетам, {k} км.', '自动拦截导弹和飞机：对导弹单发 {p}%，射程 {k} 公里。'],
} satisfies Record<string, M>;
export const armName = (m: ArmMode) => say(T[m]);
export const armHint = (m: ArmMode) => say(m === 'salvo' ? T.salvoHint : m === 'cruise' ? T.cruiseHint : T.mineHint, { k: MINE.reach / 1000 });
const key: Record<ArmMode, keyof Magazine> = { salvo: 'asm', cruise: 'cruise', mine: 'mine' };
const magOf = (u: WUnit): Magazine => u.mag ?? ARMS[u.type]?.mag ?? {};
export const hasArm = (u: WUnit, m: ArmMode) => (magOf(u)[key[m]] ?? 0) > 0;
const tip = (m: ArmMode) => (m === 'salvo' ? say(T.salvoTip, { a: ASM.rush * 100, b: ASM.hit * 100, n: ASM.volley }) : m === 'cruise' ? say(T.cruiseTip, { n: CRUISE.volley, a: CRUISE.hit * 100 }) : say(T.mineTip, { n: MINE.n, k: MINE.reach / 1000 }));

/** What the chosen ship still has. `tier`: whether its nation has SM-2 (1) or SM-6 (2). */
export function Magazines({ units, tier }: { units: WUnit[]; tier: 0 | 1 | 2 }) {
  const has = units.filter((u) => ARMS[u.type]); if (!has.length) return null;
  const sum = (k: keyof Magazine) => (has.some((u) => ARMS[u.type]!.mag[k] !== undefined) ? has.reduce((a, u) => a + (magOf(u)[k] ?? 0), 0) : null);
  const guard = has.some((u) => ARMS[u.type]!.sam), sm = tier && has.some((u) => ARMS[u.type]!.aegis) ? tier : 0;
  const rows: [string, number | null, string?][] = [[say(T.asm), sum('asm')], [say(T.crz), sum('cruise')], [sm === 2 ? 'SM-6' : sm === 1 ? 'SM-2' : say(T.sam), sm ? sum('sam') : guard ? -1 : null, say(T.samTip, { p: SM[sm].pk * 100, k: SM[sm].range / 1000 })], [say(T.mines), sum('mine')]];
  return <div className="wego-mag" data-notr aria-label={say(T.left)}>{rows.filter((r) => r[1] !== null).map(([n, v, tt]) => <span key={n} className={v === 0 ? 'out' : ''} data-tip={tt}>{n}{v! >= 0 && <b> {v}</b>}</span>)}</div>;
}
/** One button for each weapon that waits for an order; cruise missiles only where there is land. */
export function ArmButtons({ units, land, mode, set }: { units: WUnit[]; land: boolean; mode: string | null; set: (m: ArmMode) => void }) {
  return <>{(['salvo', 'cruise', 'mine'] as ArmMode[]).filter((m) => (m === 'cruise') === land && units.some((u) => ARMS[u.type]?.mag[key[m]])).map((m) => {
    const any = units.some((u) => hasArm(u, m));
    return <button key={m} data-notr className={mode === m ? 'on' : ''} disabled={!any} data-why={any ? undefined : say(T.empty)} data-tip={tip(m)} onClick={() => set(m)}>{armName(m)}</button>;
  })}</>;
}
