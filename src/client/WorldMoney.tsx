/** The world's money: whose is used and kept around the world, and what gives ours its pull (see engine/reserve). */
import type { GameState, Player } from '../shared/types';
import { PULLS, RESERVE_LOST, moneyPull, reserveAt, tradeNeed, tradesEnough, type Pull } from '../shared/engine/reserve';
import { Icon } from './ui-icons';
import { bare, say, type M } from './guide/say';

const T: Record<string, M> = {
  none: ['No money rules the world yet. The first to reach {n}%, with at least {t}% of world trade, becomes the reserve currency.', '아직 기축통화가 없어요. 세계 무역의 {t}% 이상을 맡으면서 세계 돈의 {n}%를 먼저 차지하면 기축통화가 돼요.', 'Мировой валюты пока нет. Ею станет первая, что достигнет {n}% при доле в мировой торговле не менее {t}%.', '目前还没有储备货币。最先达到 {n}%、且占世界贸易至少 {t}% 的货币将成为储备货币。'],
  mine: ['Ours is the reserve currency. We borrow a point cheaper, but our strong money makes exports dearer. Below {n}% it is lost.', '우리 돈이 기축통화예요. 국채 금리가 1%p 낮은 대신, 돈 가치가 높아 수출이 비싸져요. {n}% 아래로 떨어지면 잃어요.', 'Наша валюта — резервная. Занимаем на пункт дешевле, но сильные деньги удорожают экспорт. Ниже {n}% статус теряется.', '我国货币是储备货币。借款利率低 1 个百分点，但货币坚挺使出口变贵。低于 {n}% 即失去地位。'],
  theirs: ['The money of {a} is the reserve currency. It falls below {n}%, or when another with at least {t}% of world trade reaches {m}%.', '{a}의 돈이 기축통화예요. {n}% 아래로 떨어지거나, 세계 무역의 {t}% 이상을 맡은 다른 나라가 {m}%에 닿으면 바뀌어요.', 'Резервная валюта — деньги страны {a}. Статус уйдёт ниже {n}% или когда другая, с долей в торговле от {t}%, наберёт {m}%.', '{a} 的货币是储备货币。跌破 {n}%，或占世界贸易至少 {t}% 的他国达到 {m}% 时易主。'],
  why: ['What gives our money its pull', '우리 돈의 힘', 'Чем сильны наши деньги', '我国货币的吸引力'], world: ['our part of the world', '세계에서 우리 비중', 'наша доля в мире', '我国占世界的比重'],
  gold: ['Gold', '금', 'Золото', '黄金'], trade: ['Trade', '무역', 'Торговля', '贸易'], bonds: ['Bonds held abroad', '외국이 가진 우리 국채', 'Облигации за рубежом', '他国持有的国债'], size: ['Economy', '경제 크기', 'Экономика', '经济规模'],
  need: ['needs {t}%', '{t}% 필요', 'нужно {t}%', '需 {t}%'],
  more: ['To trade more: safe sea lanes (+30% with that nation), direct deals, good relations, low tariffs both ways.', '무역을 늘리려면 해상 항로를 열고 해적에게서 지키세요(그 나라와 +30%). 직접 거래, 좋은 관계, 서로 낮은 관세도 도움이 돼요.', 'Больше торговли дают безопасные морские пути (+30% с этой страной), прямые сделки, добрые отношения и низкие пошлины с обеих сторон.', '扩大贸易：开辟并保护海上航线（与该国 +30%）、直接交易、保持友好、互降关税。'],
  trust: ['Trust', '신뢰', 'Доверие', '信任'], high: ['High', '높음', 'Высокое', '高'], fair: ['Fair', '보통', 'Среднее', '一般'], low: ['Low', '낮음', 'Низкое', '低'],
  goal: ['As things stand, our share is heading for about {x}%.', '지금대로면 약 {x}% 쪽으로 움직여요.', 'При нынешнем положении наша доля идёт к {x}%.', '照目前情况，我国份额正趋向约 {x}%。'],
  young: ['While the world has no common money, gold and trade count most.', '아직 기축통화가 없을 때는 금과 무역이 가장 중요해요.', 'Пока общей валюты нет, важнее всего золото и торговля.', '尚无储备货币时，黄金与贸易最为重要。'],
  settled: ['Now trade counts most, then safe bonds.', '이제는 무역이 가장 중요하고, 안전한 국채가 그다음이에요.', 'Теперь важнее всего торговля, затем надёжные облигации.', '如今贸易最为重要，其次是安全的国债。'],
  calm: ['unrest', '불안한 국내', 'беспорядки', '国内不安'], prices: ['unsteady prices', '흔들리는 물가', 'скачки цен', '物价不稳'], debt: ['heavy debt', '무거운 빚', 'большой долг', '债务沉重'], war: ['war', '전쟁', 'война', '战争'], default: ['default', '국가 부도', 'дефолт', '违约'], sanctions: ['sanctions', '제재', 'санкции', '制裁'],
};

export function WorldMoney({ s, p }: { s: GameState; p: Player }) {
  const r = s.reserve;
  if (!r || r.share[p.id] === undefined) return null;
  const rows = moneyPull(s), me = rows.find((x) => x.p.id === p.id);
  if (!me) return null;
  const at = reserveAt(rows.length), t = Math.round(tradeNeed(rows.length) * 100), short = r.holder !== p.id && !tradesEnough(me.part.trade, rows.length), holder = rows.find((x) => x.p.id === r.holder)?.p, share = (id: string) => r.share[id] ?? 0;
  const list = [...rows].sort((a, b) => share(b.p.id) - share(a.p.id)), top = Math.max(at + 10, ...list.map((x) => share(x.p.id)));
  const hurt = Object.entries(me.trust.cuts).filter(([, v]) => v >= 0.08).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => say(T[k]));
  const level = me.trust.value >= 1 ? 'high' : me.trust.value >= 0.7 ? 'fair' : 'low';
  return (
    <div className="section wmoney">
      <h3><Icon n="globe" size={14} />{'The world\'s money'}</h3>
      <div data-notr>
        <p>{!holder ? say(T.none, { n: at, t }) : holder.id === p.id ? say(T.mine, { n: RESERVE_LOST }) : say(T.theirs, { a: bare(holder.name), n: RESERVE_LOST, m: at, t })}</p>
        <div className="wm-bars">{list.map(({ p: q }) => {
          const d = share(q.id) - (r.was?.[q.id] ?? share(q.id));
          return <div key={q.id} className={q.id === p.id ? 'me' : ''}>
            <span className="nm"><i style={{ background: q.color }} /><span>{bare(q.name)}</span>{q.id === r.holder && <b aria-hidden>★</b>}</span>
            <span className="track"><b style={{ width: `${(100 * share(q.id)) / top}%`, background: q.color }} /><u style={{ left: `${(100 * at) / top}%` }} /></span>
            <span className="v">{Math.round(share(q.id))}%<em className={d > 0.2 ? 'good' : d < -0.2 ? 'bad' : ''}>{d > 0.2 ? '▲' : d < -0.2 ? '▼' : ''}</em></span>
          </div>; })}</div>
        <h4 className="sub">{say(T.why)} <small>· {say(T.world)}</small></h4>
        <div className="wm-pull">
          {PULLS.map((k: Pull) => <span key={k}><small>{say(T[k])}</small><b>{Math.round(me.part[k] * 100)}%</b>{k === 'trade' && short && <em>{say(T.need, { t })}</em>}</span>)}
          <span className={`trust ${level}`}><small>{say(T.trust)}</small><b>{say(T[level])}</b>{hurt.length > 0 && <em>{hurt.join(', ')}</em>}</span>
        </div>
        {short && <p>{say(T.more)}</p>}
        <p className="muted">{say(T.goal, { x: Math.round(me.goal) })} {say(r.since ? T.settled : T.young)}</p>
      </div>
    </div>
  );
}
