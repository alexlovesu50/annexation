/** Next turn's money at a glance: a chip in the top bar (what comes in, what goes out) that opens the whole budget. */
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { budgetOf, type ArmyPart, type Budget, type Flow, type FlowId } from '../shared/engine/budget';
import type { GameState, Player, TaxId } from '../shared/types';
import { useBack } from './back';
import { say, type M } from './guide/say';
import { TAX_LOOK } from './TaxPanel';
import { Icon, type IconName } from './ui-icons';

const T = {
  title: ['Next turn\'s budget', '다음 턴 예산', 'Бюджет на следующий ход', '下回合预算'],
  in: ['Income', '수입', 'Доходы', '收入'], out: ['Spending', '지출', 'Расходы', '支出'], net: ['Left over', '남는 돈', 'Остаток', '结余'], gap: ['Shortfall', '적자', 'Дефицит', '赤字'],
  chip: ['Next turn: +{a} in, −{b} out. Open the budget', '다음 턴 수입 +{a}, 지출 −{b}. 예산 열기', 'Следующий ход: +{a}, −{b}. Открыть бюджет', '下回合收入 +{a}，支出 −{b}。打开预算'],
  next: ['Next turn', '다음 턴', 'Следующий ход', '下回合'],
  stock: ['Treasury', '국고', 'Казна', '国库'],
  short: ['You will be {n} short. Units you cannot pay have to be disbanded.', '이대로면 {n}이 모자라요. 유지비를 못 내면 유닛을 해산해야 해요.', 'Не хватит {n}. Части, которым нечем платить, придётся распустить.', '将缺 {n}。付不起维持费的部队必须解散。'],
  about: ['An estimate from today\'s rates and forces. What you buy now, battles, pirates and crises change it.', '지금 세율과 병력으로 계산한 예상치예요. 이번 턴에 사는 것, 전투, 해적, 위기에 따라 달라져요.', 'Оценка по нынешним ставкам и войскам. Покупки, бои, пираты и кризисы её изменят.', '按当前税率与兵力估算。本回合的购买、战斗、海盗与危机都会使其变化。'],
  oil: ['Units also burn {n} oil from your store.', '부대가 비축한 석유도 {n} 써요.', 'Части также сожгут {n} нефти из запаса.', '部队还会消耗 {n} 石油储备。'],
  none: ['Nothing', '없음', 'Ничего', '无'], taxes: ['Set taxes', '세율 조정', 'Налоги', '调整税率'], army: ['Armed forces', '병력 보기', 'Войска', '查看军队'], close: ['Close', '닫기', 'Закрыть', '关闭'],
} satisfies Record<string, M>;
const LINE: Record<FlowId, [IconName, M]> = {
  taxes: ['collect', ['Taxes', '세금', 'Налоги', '税收']],
  trade: ['trade', ['Trade', '교역', 'Торговля', '贸易']],
  tariffs: ['globe', ['Tariffs', '관세', 'Пошлины', '关税']],
  lanes: ['sea', ['Merchant shipping', '상선 항로', 'Морские линии', '商船航线']],
  oilsold: ['oil', ['Oil sold', '석유 판매', 'Продажа нефти', '石油出口']],
  tourism: ['art', ['Tourism', '관광', 'Туризм', '旅游']],
  coupons: ['bank', ['Interest on bonds you hold', '보유 채권 이자', 'Проценты по чужим облигациям', '所持债券利息']],
  matured: ['treasury', ['Bonds paid back to you', '만기 채권 상환금', 'Погашение ваших облигаций', '到期债券回款']],
  bankers: ['bank', ['Your bankers\' earnings', '은행가들의 운용 수익', 'Доход банкиров', '银行家收益']],
  tribute: ['capital', ['Tribute', '조공', 'Дань', '贡金']],
  world: ['flag', ['World Assembly', '세계 총회 지원금', 'Выплаты Ассамблеи', '世界大会拨款']],
  army: ['shield', ['Upkeep of the forces', '병력 유지비', 'Содержание войск', '军队维持费']],
  fuel: ['oil', ['Fuel bought for the units', '부대 연료 구입', 'Закупка топлива для войск', '部队燃料采购']],
  interest: ['bank', ['Interest on your debt', '국채 이자', 'Проценты по госдолгу', '国债利息']],
  repay: ['treasury', ['Bonds falling due', '국채 만기 상환', 'Погашение госдолга', '国债到期偿还']],
  oilbought: ['oil', ['Oil bought for the country', '국내용 석유 수입', 'Закупка нефти для страны', '国内石油进口']],
  worldcost: ['flag', ['World Assembly programmes', '세계 총회 분담금', 'Взносы в Ассамблею', '世界大会分摊']],
  tributepaid: ['capital', ['Tribute paid', '바치는 조공', 'Уплата дани', '缴纳贡金']],
  warcost: ['battle', ['Unpaid combat supplies', '밀린 전투 보급비', 'Долг за боевое снабжение', '拖欠的作战补给']],
  damage: ['missile', ['Bomb damage', '폭격 피해', 'Ущерб от бомбёжек', '轰炸损失']],
  hunger: ['grain', ['Output lost to hunger', '식량난 손실', 'Потери из-за голода', '饥荒损失']],
};
const ARMY: Record<ArmyPart, [IconName, M]> = {
  land: ['land', ['Land', '육군', 'Суша', '陆军']], sea: ['sea', ['Sea', '해군', 'Флот', '海军']], air: ['air', ['Air', '공군', 'Авиация', '空军']], missile: ['missile', ['Nuclear missiles', '핵미사일', 'Ядерные ракеты', '核导弹']],
};
const one = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
/** In the bar there is room for three figures. */
const brief = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : n >= 100 ? String(Math.round(n)) : one(n));

/** Kept up to date once per state: the bar and the Nation tab show the same figures. */
let last: { s: GameState; id: string; b: Budget } | null = null;
export const budgetFor = (s: GameState, id: string) => { if (last?.s !== s || last.id !== id) last = { s, id, b: budgetOf(s, id) }; return last.b; };
export const openBudget = () => window.dispatchEvent(new CustomEvent('annex:budget'));

const Pair = ({ b }: { b: Budget }) => <span className="inout"><b className="in">+{brief(b.in)}</b><b className="out">−{brief(b.out)}</b></span>;

/** The last chip of the resource bar. */
export function BudgetChip({ s, p }: { s: GameState; p: Player }) {
  const b = useMemo(() => budgetFor(s, p.id), [s, p.id]);
  const [open, setOpen] = useState(false);
  useEffect(() => { const h = () => setOpen(true); window.addEventListener('annex:budget', h); return () => window.removeEventListener('annex:budget', h); }, []);
  return (<>
    <button className={'reschip budgetchip' + (p.res.dev + b.net < 0 ? ' low' : '')} data-notr aria-label={say(T.chip, { a: brief(b.in), b: brief(b.out) })} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Icon n="budget" size={17} /><Pair b={b} /></button>
    {open && <BudgetPanel b={b} p={p} onClose={() => setOpen(false)} />}
  </>);
}
/** The same two figures as a line in the Nation tab. */
export function BudgetLine({ s, p }: { s: GameState; p: Player }) {
  return <button className="budgetline" data-notr onClick={openBudget}><Icon n="budget" size={15} /><span>{say(T.next)}</span><Icon n="dev" size={14} /><Pair b={budgetFor(s, p.id)} /><i aria-hidden>›</i></button>;
}

function Lines({ title, sum, flows, sign, max }: { title: string; sum: number; flows: Flow[]; sign: '+' | '−'; max: number }) {
  return (
    <section className={sign === '+' ? 'bin' : 'bout'}>
      <h3><span>{title}</span><b><Icon n="dev" size={16} />{sign}{one(sum)}</b></h3>
      {!flows.length && <small className="muted">{say(T.none)}</small>}
      <ul>{flows.map((x) => (
        <li key={x.id}>
          <div className="bl"><Icon n={LINE[x.id][0]} size={17} /><span>{say(LINE[x.id][1])}</span><b>{sign}{one(x.v)}</b></div>
          <i className="bb" aria-hidden><i style={{ width: `${Math.max(1.5, 100 * x.v / max)}%` }} /></i>
          {x.parts && x.parts.length > 0 && <div className="bparts">{x.parts.map((y) => {
            const tax = x.id === 'taxes' ? TAX_LOOK[y.id as TaxId] : null, arm = tax ? null : ARMY[y.id as ArmyPart];
            return <span key={y.id}>{tax ? <i className="dot" style={{ background: tax.color }} /> : <Icon n={arm![0]} size={13} />}<em>{say(tax ? tax.name : arm![1])}{y.n ? ` ${y.n}` : ''}</em><b>{one(y.v)}</b></span>;
          })}</div>}
        </li>))}</ul>
    </section>);
}

function BudgetPanel({ b, p, onClose }: { b: Budget; p: Player; onClose: () => void }) {
  useBack(true, onClose);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const after = p.res.dev + b.net, max = Math.max(1, ...b.income.map((x) => x.v), ...b.spend.map((x) => x.v));
  const go = (detail: object) => { onClose(); window.dispatchEvent(new CustomEvent('annex:gofor', { detail })); };
  // portal: the top bar is frosted glass, which would trap a fixed overlay inside it
  return createPortal(
    <div className="modal-back" onClick={onClose} data-notr>
      <div className="modal budget" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={say(T.title)}>
        <header><h2><Icon n="budget" size={20} />{say(T.title)}</h2><button className="small" aria-label={say(T.close)} onClick={onClose}>✕</button></header>
        <div className="bsum">
          <div><small>{say(T.in)}</small><b className="in">+{one(b.in)}</b></div>
          <div><small>{say(T.out)}</small><b className="out">−{one(b.out)}</b></div>
          <div><small>{say(b.net < 0 ? T.gap : T.net)}</small><b className={b.net < 0 ? 'out' : ''}>{b.net < 0 ? '−' : '+'}{one(Math.abs(b.net))}</b></div>
        </div>
        <p className={'bstock' + (after < 0 ? ' warnv' : '')}><span>{say(T.stock)}</span><Icon n="dev" size={15} /><b>{one(p.res.dev)}</b><i aria-hidden>→</i><b>{one(Math.max(0, after))}</b></p>
        {after < 0 && <p className="warnbox">{say(T.short, { n: one(-after) })}</p>}
        <div className="bcols">
          <Lines title={say(T.in)} sum={b.in} flows={b.income} sign="+" max={max} />
          <Lines title={say(T.out)} sum={b.out} flows={b.spend} sign="−" max={max} />
        </div>
        {b.oil > 0 && <p className="bnote"><Icon n="oil" size={14} />{say(T.oil, { n: one(b.oil) })}</p>}
        <p className="bnote muted">{say(T.about)}</p>
        <footer><button onClick={() => go({ tab: 'economy', el: '.section.taxes', econ: 'taxes' })}><Icon n="collect" size={15} />{say(T.taxes)}</button>
          <button onClick={() => go({ tab: 'military' })}><Icon n="shield" size={15} />{say(T.army)}</button></footer>
      </div>
    </div>, document.body);
}
