/** Taxes: what they bring in, a rate for each one, and what the rates cost in votes, growth and prices. */
import type { GameState, Player, TaxId } from '../shared/types';
import { finOf } from '../shared/engine/finance';
import { moneyOutput } from '../shared/engine/economy';
import {
  PLANS, TAX, TAX_IDS, fuelThrift, propertyStrain, taxDragTo, taxMood, taxPrices, taxPull, taxShares, taxUnrest, taxesOf, type TaxPlan,
} from '../shared/engine/taxes';
import { say, type M } from './guide/say';
import { act } from './net';
import { RateSlider } from './RateSlider';
import { Icon, Info } from './ui-icons';

const T = {
  title: ['Taxes', '세금', 'Налоги', '税收'],
  next: ['Next income', '다음 수입', 'Следующий доход', '下次收入'],
  last: ['last time {n}', '지난번 {n}', 'в прошлый раз {n}', '上次 {n}'],
  about: ['Taxes are most of your money. New rates count from the next income.', '나라 살림은 대부분 세금으로 채워요. 바꾼 세율은 다음 수입부터 적용돼요.', 'Налоги дают казне почти все деньги. Новые ставки действуют со следующего дохода.', '税收是国库的主要来源。新税率从下次收入起生效。'],
  when: ['Rates can be changed in the economic phase.', '세율은 경제 단계에서 바꿀 수 있어요.', 'Ставки меняют на экономическом этапе.', '税率可在经济阶段调整。'],
  effects: ['What these rates do', '이 세율의 영향', 'К чему ведут эти ставки', '当前税率的影响'],
  none: ['The usual rates: nobody complains, nobody cheers.', '평범한 세율이라 불만도 환호도 없어요.', 'Обычные ставки: ни жалоб, ни восторга.', '标准税率：无人抱怨，也无人欢呼。'],
  mood: ['Approval', '지지율', 'Рейтинг', '支持率'], drag: ['Output, over a year', '생산 (1년에 걸쳐)', 'Выпуск, за год', '产出（一年内）'],
  prices: ['Inflation, next turn only', '물가 상승률 (다음 턴만)', 'Инфляция, только на ход', '通胀（仅下回合）'], unrest: ['Stability, next turn', '안정도 (다음 턴)', 'Стабильность, след. ход', '稳定度（下回合）'],
  energy: ['Energy use', '에너지 사용', 'Расход энергии', '能源消耗'], loans: ['Household arrears', '가계 대출 연체율', 'Просрочка по кредитам', '家庭贷款逾期率'], pull: ['Appeal to newcomers', '이민자가 보는 매력', 'Привлекательность для приезжих', '对移民的吸引力'],
  less: ['Lower', '내리기', 'Ниже', '降低'], more: ['Raise', '올리기', 'Выше', '提高'],
} satisfies Record<string, M>;
const PLAN: Record<TaxPlan, M> = {
  low: ['Low', '낮게', 'Низкие', '低税'], standard: ['Usual', '보통', 'Обычные', '标准'], high: ['High', '높게', 'Высокие', '高税'], war: ['Wartime', '전시', 'Военные', '战时'],
};
/** A hue for each tax (the bar's parts; every row also carries its name). */
export const TAX_LOOK: Record<TaxId, { color: string; name: M; tip: M }> = {
  income: { color: '#3987e5', name: ['Income tax', '소득세', 'Подоходный налог', '所得税'], tip: ['The biggest earner. Costs votes, slows growth a little and puts newcomers off.', '가장 많이 걷혀요. 지지율을 깎고 성장을 조금 늦추며, 이민자가 덜 와요.', 'Самый доходный. Отнимает голоса, слегка тормозит рост и отпугивает приезжих.', '收入最多，但会损失支持率、略微拖慢增长，并使移民减少。'] },
  company: { color: '#d95926', name: ['Company tax', '법인세', 'Налог на прибыль', '企业税'], tip: ['Few votes lost, but factories stop growing and shares fall. Brings more in a boom.', '표는 덜 잃지만 공장이 덜 늘고 주가가 내려가요. 호황일 때 더 걷혀요.', 'Голосов почти не стоит, но заводы растут медленнее, а акции падают. В подъём даёт больше.', '几乎不失民心，但工厂增长放缓、股价下跌；经济繁荣时收入更多。'] },
  goods: { color: '#199e70', name: ['Sales tax', '소비세', 'Налог с продаж', '消费税'], tip: ['Prices jump once when it rises. Brings more while the country is calm and families borrow to spend.', '올리면 물가가 한 번 뛰어요. 나라가 안정되고 가계대출이 늘면 더 걷혀요.', 'При повышении цены разово подскакивают. Даёт больше, когда в стране спокойно и семьи берут кредиты на покупки.', '上调时物价会跳涨一次；国家稳定、家庭贷款增加时收入更多。'] },
  food: { color: '#c98500', name: ['Food tax', '식료품세', 'Налог на еду', '食品税'], tip: ['Quick money, and the most hated tax: stability falls every turn it stands.', '급할 때 돈이 되지만 가장 미움받아요. 매기는 동안 턴마다 안정도가 떨어져요.', 'Быстрые деньги и самый ненавистный налог: стабильность падает каждый ход.', '来钱快，却最招人恨：征收期间稳定度每回合下降。'] },
  fuel: { color: '#d55181', name: ['Fuel tax', '유류세', 'Налог на топливо', '燃油税'], tip: ['People save energy, so you burn less oil. Prices rise a little.', '에너지를 아껴 써서 석유가 덜 들어요. 물가가 조금 올라요.', 'Люди берегут энергию, нефти уходит меньше. Цены немного растут.', '民众节约能源，石油消耗减少；物价略升。'] },
  property: { color: '#9085e9', name: ['Property tax', '재산세', 'Налог на имущество', '房产税'], tip: ['Steady in good times and bad. Too high, and families fall behind on their loans.', '경기를 타지 않고 꾸준히 걷혀요. 너무 높으면 가계 대출 연체가 늘어요.', 'Стабилен в любые времена. Слишком высокий, и семьи перестают платить по кредитам.', '无论景气与否都很稳定；过高则家庭贷款逾期增多。'] },
};
// (inflation moves 40% of the way toward what pushes it)
const r1 = (x: number) => Math.round(x * 10) / 10;
const sgn = (x: number, d = 1) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(d)}`;

export function TaxPanel({ s, p }: { s: GameState; p: Player }) {
  const f = finOf(p), t = taxesOf(p), open = s.phase.startsWith('econ_');
  const out = moneyOutput(s, p), part = taxShares(p, t);
  const sum = TAX_IDS.reduce((a, id) => a + part[id], 0), next = r1(out * sum);
  const last = f.taxed ? r1(TAX_IDS.reduce((a, id) => a + f.taxed![id], 0)) : null;
  const plan = (Object.keys(PLANS) as TaxPlan[]).find((k) => TAX_IDS.every((id) => PLANS[k][id] === t[id]));
  const fx: [M, number, string, 1 | -1 | 0][] = [
    [T.mood, taxMood(p, t), '', 1], [T.drag, -taxDragTo(t) * 100, '%', 1], [T.prices, taxPrices(p) * 0.4, '%p', -1], [T.unrest, taxUnrest(p), '', 1],
    [T.energy, (fuelThrift(p) - 1) * 100, '%', -1], [T.loans, propertyStrain(p), '%p', -1], [T.pull, (taxPull(p) - 1) * 100, '%', 1],
  ];
  const felt = fx.filter(([, v]) => Math.abs(v) >= 0.05);
  return (
    <div className="section taxes" data-notr>
      <h3><Icon n="collect" size={14} />{say(T.title)}</h3>
      <Info text={say(T.about)} />
      <div className="taxsum"><span>{say(T.next)}</span><b><Icon n="dev" size={17} />{`+${next.toFixed(1)}`}</b>{last !== null && <small className="muted">{say(T.last, { n: last.toFixed(1) })}</small>}</div>
      <div className="taxbar" aria-hidden>{TAX_IDS.filter((id) => part[id] > 0).map((id) => <i key={id} style={{ flexGrow: part[id] / sum, background: TAX_LOOK[id].color }} />)}</div>
      {!open && <small className="muted">{say(T.when)}</small>}
      <div className="taxplans">
        {(Object.keys(PLANS) as TaxPlan[]).map((k) => (
          <button key={k} className={'small' + (plan === k ? ' on' : '')} aria-pressed={plan === k} disabled={!open} onClick={() => act({ t: 'setTaxes', rates: PLANS[k] })}>{say(PLAN[k])}</button>))}
      </div>
      {TAX_IDS.map((id) => (
        <div key={id} className="taxrow" style={{ '--tax': TAX_LOOK[id].color } as React.CSSProperties}>
          <RateSlider value={t[id]} disabled={!open} tip={say(TAX_LOOK[id].tip)} onSet={(r) => act({ t: 'setTaxes', rates: { [id]: r } })}
            spec={{ min: 0, max: TAX[id].max, step: TAX[id].step, name: say(TAX_LOOK[id].name), less: say(T.less), more: say(T.more), show: (v) => `${v}%`,
              note: (v) => `+${(out * taxShares(p, { ...t, [id]: v })[id]).toFixed(1)}` }} />
          <small className="muted">{say(TAX_LOOK[id].tip)}</small>
        </div>))}
      <h4>{say(T.effects)}</h4>
      {felt.length ? <div className="kv">{felt.map(([k, v, u, good]) => (
        <FxRow key={k[0]} k={say(k)} v={`${sgn(v)}${u}`} good={v * good > 0} />))}</div> : <small className="muted">{say(T.none)}</small>}
    </div>
  );
}
const FxRow = ({ k, v, good }: { k: string; v: string; good: boolean }) => <><span>{k}</span><b className={good ? 'good' : 'bad'}>{v}</b></>;
