/** The world's money: whose is used and kept around the world, and what gives ours its pull (see engine/reserve). */
import type { GameState, Player } from '../shared/types';
import { PULLS, RESERVE_LOST, moneyPull, reserveAt, type Pull } from '../shared/engine/reserve';
import { Icon } from './ui-icons';
import { bare, say, type M } from './guide/say';

const T: Record<string, M> = {
  none: ['No money rules the world yet. The first to reach {n}% becomes the reserve currency.', '아직 기축통화가 없어요. 세계 돈의 {n}%를 먼저 차지하면 기축통화가 돼요.', 'Мировой валюты пока нет. Ею станет первая, что достигнет {n}%.', '目前还没有储备货币。最先达到 {n}% 的货币将成为储备货币。'],
  mine: ['Ours is the reserve currency. We borrow a point cheaper, but our strong money makes exports dearer. Below {n}% it is lost.', '우리 돈이 기축통화예요. 국채 금리가 1%p 낮은 대신, 돈 가치가 높아 수출이 비싸져요. {n}% 아래로 떨어지면 잃어요.', 'Наша валюта — резервная. Занимаем на пункт дешевле, но сильные деньги удорожают экспорт. Ниже {n}% статус теряется.', '我国货币是储备货币。借款利率低 1 个百分点，但货币坚挺使出口变贵。低于 {n}% 即失去地位。'],
  theirs: ['The money of {a} is the reserve currency. It falls below {n}%, or when another reaches {m}%.', '{a}의 돈이 기축통화예요. {n}% 아래로 떨어지거나 다른 나라가 {m}%에 닿으면 바뀌어요.', 'Резервная валюта — деньги страны {a}. Статус уйдёт ниже {n}% или когда другая наберёт {m}%.', '{a} 的货币是储备货币。跌破 {n}%，或他国达到 {m}% 时易主。'],
  why: ['What gives our money its pull', '우리 돈의 힘', 'Чем сильны наши деньги', '我国货币的吸引力'], world: ['our part of the world', '세계에서 우리 비중', 'наша доля в мире', '我国占世界的比重'],
  gold: ['Gold', '금', 'Золото', '黄金'], trade: ['Trade', '무역', 'Торговля', '贸易'], bonds: ['Bonds held abroad', '외국이 가진 우리 국채', 'Облигации за рубежом', '他国持有的国债'], size: ['Economy', '경제 크기', 'Экономика', '经济规模'],
  trust: ['Trust', '신뢰', 'Доверие', '信任'], high: ['High', '높음', 'Высокое', '高'], fair: ['Fair', '보통', 'Среднее', '一般'], low: ['Low', '낮음', 'Низкое', '低'],
  goal: ['As things stand, our share is heading for about {x}%.', '지금대로면 약 {x}% 쪽으로 움직여요.', 'При нынешнем положении наша доля идёт к {x}%.', '照目前情况，我国份额正趋向约 {x}%。'],
  young: ['While the world has no common money, gold counts most.', '아직 기축통화가 없을 때는 금이 가장 중요해요.', 'Пока общей валюты нет, важнее всего золото.', '尚无储备货币时，黄金最为重要。'],
  settled: ['Now trade and safe bonds count more than gold.', '이제는 금보다 무역과 안전한 국채가 더 중요해요.', 'Теперь торговля и надёжные облигации важнее золота.', '如今贸易与安全国债比黄金更重要。'],
  calm: ['unrest', '불안한 국내', 'беспорядки', '国内不安'], prices: ['unsteady prices', '흔들리는 물가', 'скачки цен', '物价不稳'], debt: ['heavy debt', '무거운 빚', 'большой долг', '债务沉重'], war: ['war', '전쟁', 'война', '战争'], default: ['default', '국가 부도', 'дефолт', '违约'], sanctions: ['sanctions', '제재', 'санкции', '制裁'],
};

export function WorldMoney({ s, p }: { s: GameState; p: Player }) {
  const r = s.reserve;
  if (!r || r.share[p.id] === undefined) return null;
  const rows = moneyPull(s), me = rows.find((x) => x.p.id === p.id);
  if (!me) return null;
  const at = reserveAt(rows.length), holder = rows.find((x) => x.p.id === r.holder)?.p, share = (id: string) => r.share[id] ?? 0;
  const list = [...rows].sort((a, b) => share(b.p.id) - share(a.p.id)), top = Math.max(at + 10, ...list.map((x) => share(x.p.id)));
  const hurt = Object.entries(me.trust.cuts).filter(([, v]) => v >= 0.08).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => say(T[k]));
  const level = me.trust.value >= 1 ? 'high' : me.trust.value >= 0.7 ? 'fair' : 'low';
  return (
    <div className="section wmoney">
      <h3><Icon n="globe" size={14} />{'The world\'s money'}</h3>
      <div data-notr>
        <p>{!holder ? say(T.none, { n: at }) : holder.id === p.id ? say(T.mine, { n: RESERVE_LOST }) : say(T.theirs, { a: bare(holder.name), n: RESERVE_LOST, m: at })}</p>
        <div className="wm-bars">{list.map(({ p: q }) => {
          const d = share(q.id) - (r.was?.[q.id] ?? share(q.id));
          return <div key={q.id} className={q.id === p.id ? 'me' : ''}>
            <span className="nm"><i style={{ background: q.color }} /><span>{bare(q.name)}</span>{q.id === r.holder && <b aria-hidden>★</b>}</span>
            <span className="track"><b style={{ width: `${(100 * share(q.id)) / top}%`, background: q.color }} /><u style={{ left: `${(100 * at) / top}%` }} /></span>
            <span className="v">{Math.round(share(q.id))}%<em className={d > 0.2 ? 'good' : d < -0.2 ? 'bad' : ''}>{d > 0.2 ? '▲' : d < -0.2 ? '▼' : ''}</em></span>
          </div>; })}</div>
        <h4 className="sub">{say(T.why)} <small>· {say(T.world)}</small></h4>
        <div className="wm-pull">
          {PULLS.map((k: Pull) => <span key={k}><small>{say(T[k])}</small><b>{Math.round(me.part[k] * 100)}%</b></span>)}
          <span className={`trust ${level}`}><small>{say(T.trust)}</small><b>{say(T[level])}</b>{hurt.length > 0 && <em>{hurt.join(', ')}</em>}</span>
        </div>
        <p className="muted">{say(T.goal, { x: Math.round(me.goal) })} {say(r.since ? T.settled : T.young)}</p>
      </div>
    </div>
  );
}
