// The operations page of the intelligence tab: what is being prepared, what is worth doing now, every operation with its
// three ways of doing it, and what our own guards look after.
import { useState } from 'react';
import { GUARDS, GUARD_CUT, HINT, OPS, PREP, STYLES, canPrepare, caughtChance, cyberCost, hasStyle, opBlock, opChance, opsPerTurn, prepOf } from '../shared/engine/intel';
import { priceOf } from '../shared/engine/helpers';
import { spyIdeas, type Idea, type Why } from '../shared/spyideas';
import { has } from '../shared/tech';
import type { GameState, GuardPlace, Player, SpyOp, SpyStyle } from '../shared/types';
import { bare, say, type M } from './guide/say';
import { Cost, why } from './help';
import { t as tr } from './i18n';
import { Glide } from './motion';
import { act } from './net';
import { Icon, Info } from './ui-icons';

const T = {
  ideas: ['Worth doing now', '추천 공작', 'Стоит сделать сейчас', '推荐行动'],
  plans: ['Being prepared', '준비 중인 작전', 'Готовятся', '准备中的行动'],
  order: ['Operations', '작전 고르기', 'Операции', '选择行动'],
  used: ['This turn {a}/{b}', '이번 턴 {a}/{b}', 'За ход {a}/{b}', '本回合 {a}/{b}'],
  now: ['Carry out now', '바로 실행', 'Выполнить сразу', '立即执行'],
  prep: ['Prepare', '준비하기', 'Готовить', '开始准备'],
  after: ['{a}% next turn, {b}% in two', '다음 턴 {a}%, 2턴 뒤 {b}%', '{a}% через ход, {b}% через два', '下回合 {a}%，两回合后 {b}%'],
  trace: ['Traced: {a}% if it works, {b}% if it fails', '들킬 확률: 성공하면 {a}%, 실패하면 {b}%', 'Раскроют: {a}% при успехе, {b}% при провале', '暴露概率：成功 {a}%，失败 {b}%'],
  run: ['Carry out', '실행', 'Выполнить', '执行'],
  drop: ['Call off', '그만두기', 'Отменить', '取消'],
  dropTip: ['The money spent on it is lost.', '쓴 돈은 돌아오지 않아요.', 'Потраченные деньги не вернутся.', '已花费的资金不予退还。'],
  ready0: ['Ready from next turn, {a}%', '다음 턴부터 실행할 수 있어요, {a}%', 'Готово со следующего хода, {a}%', '下回合起可执行，{a}%'],
  ready1: ['{a}% now, {b}% next turn', '지금 {a}%, 다음 턴 {b}%', 'Сейчас {a}%, через ход {b}%', '现在 {a}%，下回合 {b}%'],
  ready2: ['{a}%, fully prepared', '{a}%, 준비 완료', '{a}%, полностью готово', '{a}%，准备就绪'],
  opens: ['{o} needs more agents there. {w}', '{o}에 요원이 더 필요해요. {w}', '«{o}»: нужно больше агентов. {w}', '“{o}”需要更多特工。{w}'],
  guard: ['Counter-intelligence', '방첩', 'Контрразведка', '反间谍'],
  guardAbout: ['Guards watch one place: operations there work {n} points less often and are traced more easily. Nobody else knows which.', '한 곳을 골라 지켜요. 그곳을 노린 작전은 성공률이 {n}%p 낮아지고 더 잘 들켜요. 다른 나라는 어디를 지키는지 몰라요.', 'Охрана следит за одним местом: операции там удаются на {n} п. реже и легче раскрываются. Другие не знают, где она.', '守卫看守一处：针对该处的行动成功率降低 {n} 个百分点且更易暴露。他国不知道守在何处。'],
  hintNow: ['Somebody has an eye on our {p}.', '누군가 우리 {p}을(를) 노리고 있어요.', 'Кто-то присматривается: {p}.', '有人盯上了我们的{p}。'],
  hintOld: ['Last turn somebody had an eye on our {p}.', '지난 턴에 누군가 우리 {p}을(를) 노렸어요.', 'В прошлый ход кто-то присматривался: {p}.', '上回合有人盯上了我们的{p}。'],
  cyber: ['Cyber defence {a}/3', '사이버 방어 {a}/3', 'Киберзащита {a}/3', '网络防御 {a}/3'],
  notice: ['We notice {n}% of preparations each turn', '상대의 준비를 턴마다 {n}% 확률로 알아채요', 'Замечаем приготовления с вероятностью {n}% за ход', '每回合有 {n}% 概率察觉对方的准备'],
} satisfies Record<string, M>;
const HOW: Record<SpyStyle, M> = { quiet: ['Quietly', '조용히', 'Тихо', '隐秘'], normal: ['As usual', '보통', 'Обычно', '普通'], bold: ['Boldly', '대담하게', 'Дерзко', '大胆'] };
/** What an operation does, by how it is done: quietly, as usual, boldly. */
const DOES: Record<SpyOp, readonly M[]> = {
  network: [['Agents there +1, up to 3', '요원망 +1, 최대 3', 'Агентов +1, до 3', '情报网 +1，最高 3']],
  watch: [['Their forces in view this turn', '이번 턴 상대 병력이 보여요', 'Их войска видны в этот ход', '本回合可见其部队'], ['Their forces in view until next turn', '다음 턴까지 상대 병력이 보여요', 'Их войска видны до следующего хода', '至下回合可见其部队'], ['Their forces in view for three turns', '3턴 동안 상대 병력이 보여요', 'Их войска видны три хода', '三回合内可见其部队']],
  steal_tech: [['The simplest technology we lack', '우리에게 없는 기술 중 가장 싼 것', 'Самая простая из недостающих технологий', '我方所缺中最简单的科技'], ['One technology we lack', '우리에게 없는 기술 하나', 'Одна из недостающих технологий', '我方所缺的一项科技'], ['The dearest technology we lack', '우리에게 없는 기술 중 가장 비싼 것', 'Самая дорогая из недостающих технологий', '我方所缺中最昂贵的科技']],
  hinder: [['Research 1 turn behind, launches −15%', '연구 1턴 지연, 발사 성공률 −15%p', 'Наука −1 ход, запуски −15%', '研究倒退 1 回合，发射 −15%'], ['Research 2 turns behind, launches −25%', '연구 2턴 지연, 발사 성공률 −25%p', 'Наука −2 хода, запуски −25%', '研究倒退 2 回合，发射 −25%'], ['Research 3 turns behind, launches −35%', '연구 3턴 지연, 발사 성공률 −35%p', 'Наука −3 хода, запуски −35%', '研究倒退 3 回合，发射 −35%']],
  sabotage: [['They lose 2 money', '상대 자금 2 손실', 'Они теряют 2 ден. ед.', '对方损失 2 资金'], ['One oil well or mine wrecked', '유정이나 광산 1곳 파괴', 'Уничтожена скважина или шахта', '摧毁一处油井或矿山'], ['Up to two oil wells or mines wrecked', '유정이나 광산 최대 2곳 파괴', 'Уничтожено до двух скважин или шахт', '摧毁至多两处油井或矿山']],
  meddle: [['Approval −5, double before an election', '지지율 −5, 선거 직전엔 두 배', 'Поддержка −5, перед выборами вдвое', '支持率 −5，选举前加倍'], ['Approval −10, double before an election', '지지율 −10, 선거 직전엔 두 배', 'Поддержка −10, перед выборами вдвое', '支持率 −10，选举前加倍'], ['Approval −15, double before an election', '지지율 −15, 선거 직전엔 두 배', 'Поддержка −15, перед выборами вдвое', '支持率 −15，选举前加倍']],
  cyber_bank: [['Shares −4%, currency −1.5%', '주가 −4%, 통화 가치 −1.5%', 'Акции −4%, валюта −1,5%', '股价 −4%，货币 −1.5%'], ['Shares −8%, currency −3%', '주가 −8%, 통화 가치 −3%', 'Акции −8%, валюта −3%', '股价 −8%，货币 −3%'], ['Shares −12%, currency −4.5%', '주가 −12%, 통화 가치 −4.5%', 'Акции −12%, валюта −4,5%', '股价 −12%，货币 −4.5%']],
  cyber_grid: [['Their next income −7.5%', '상대 다음 수입 −7.5%', 'Следующий доход −7,5%', '其下次收入 −7.5%'], ['Their next income −15%', '상대 다음 수입 −15%', 'Следующий доход −15%', '其下次收入 −15%'], ['Their next income −22.5%', '상대 다음 수입 −22.5%', 'Следующий доход −22,5%', '其下次收入 −22.5%']],
  cyber_air: [['Their radars are blind this turn', '이번 턴 상대 레이더가 꺼져요', 'Их радары слепы в этот ход', '其雷达本回合失效']],
};
const WHY: Record<Why, M> = {
  science: ['It is close to a scientific victory.', '곧 과학 승리를 이뤄요.', 'Она близка к научной победе.', '它即将获得科学胜利。'],
  econ: ['It is close to economic hegemony.', '곧 경제 패권을 쥐어요.', 'Она близка к экономической гегемонии.', '它即将取得经济霸权。'],
  shaky: ['Its victory needs a stable nation.', '승리하려면 안정도가 높아야 하는 나라예요.', 'Для победы ей нужна стабильность.', '它的胜利依赖国内稳定。'],
  war: ['We are at war.', '지금 전쟁 중이에요.', 'Мы воюем.', '我们正在交战。'],
  radar: ['We are at war: blind its radars before an air raid.', '전쟁 중이에요. 공습 전에 레이더를 꺼 두세요.', 'Идёт война: ослепите радары перед налётом.', '正在交战：空袭前先使其雷达失效。'],
  tech: ['It knows {n} technologies we could use.', '우리가 바로 쓸 수 있는 기술을 {n}개 알고 있어요.', 'У неё есть полезные нам технологии: {n}.', '它掌握 {n} 项我们可用的科技。'],
  vote: ['Elections in {n} turns: twice the effect.', '{n}턴 뒤 선거라 효과가 두 배예요.', 'До выборов ходов: {n}. Эффект вдвое больше.', '{n} 回合后选举，效果加倍。'],
  strong: ['The strongest army around: know where it stands.', '군사력이 가장 센 나라예요. 어디에 있는지 알아 두세요.', 'Сильнейшая армия: узнайте, где она стоит.', '军力最强的国家：应掌握其部署。'],
  agents: ['No agents there yet. Every other operation starts with them.', '아직 요원이 없어요. 요원이 있어야 다른 작전을 할 수 있어요.', 'Там ещё нет агентов. С них начинается всё остальное.', '当地尚无特工，其他行动都以此为前提。'],
  more: ['More agents raise the chance of every operation ({n}/3).', '요원이 늘수록 모든 작전의 성공률이 올라요 ({n}/3).', 'Больше агентов — выше шанс любой операции ({n}/3).', '特工越多，各项行动成功率越高（{n}/3）。'],
};
const PLACES: Record<GuardPlace, readonly [name: M, stops: M]> = {
  labs: [['Labs and launch pad', '연구소·발사대', 'Лаборатории и площадка', '实验室与发射台'], ['Theft, hindering', '기술 탈취, 연구 방해', 'Кража, помехи', '窃取、阻碍']],
  industry: [['Industry and power', '산업·전력', 'Промышленность и сеть', '工业与电网'], ['Sabotage, blackouts', '파괴 공작, 정전', 'Диверсии, отключения', '破坏、断电']],
  banks: [['Banks', '은행', 'Банки', '银行'], ['Bank hacks', '은행 해킹', 'Взлом банков', '银行入侵']],
  state: [['Government and army', '정부·군', 'Власть и армия', '政府与军队'], ['Meddling, watching, radar attacks', '정치 개입, 병력 감시, 레이더 공격', 'Вмешательство, слежка, атаки на РЛС', '干政、监视、雷达攻击']],
};
const PC = (x: number) => Math.round(x * 100);
const tint = (t?: Player) => ({ color: `color-mix(in srgb, ${t?.color ?? '#999'} 55%, #fff)` });
const NOT_NOW = 'Only in the purchasing step of the economy phase';

/** The operation that was picked in the list of ideas: its row opens. */
export interface Picked { nation: string; op: SpyOp }
export function Ideas({ s, p, only, most = 3, pick }: { s: GameState; p: Player; only?: string; most?: number; pick: (x: Picked) => void }) {
  const list = spyIdeas(s, p).filter((x) => !only || x.nation === only);
  // several nations before several ideas about one
  const first = only ? list : list.filter((x, k) => list.findIndex((y) => y.nation === x.nation) === k), shown = [...first, ...list.filter((x) => !first.includes(x))].slice(0, most).sort((a, b) => b.w - a.w);
  if (!shown.length) return null;
  const text = (x: Idea) => { const w = say(WHY[x.why], { n: x.n ?? 0 }); return x.opens ? say(T.opens, { o: tr(OPS[x.opens].name), w }) : w; };
  return (
    <div className="section ideas" data-notr>
      <h3><Icon n="compass" size={14} />{say(T.ideas)}</h3>
      <ul>{shown.map((x) => { const t = s.players.find((q) => q.id === x.nation); return (
        <li key={x.nation + x.op}><button className="small rn-go" onClick={() => pick({ nation: x.nation, op: x.op })}><span className="grow"><b>{tr(OPS[x.op].name)} · <span style={tint(t)}>{bare(t?.name)}</span></b><small>{text(x)}</small></span><i aria-hidden>›</i></button></li>); })}</ul>
    </div>
  );
}

export function Plans({ s, p }: { s: GameState; p: Player }) {
  const plans = p.intel?.plans ?? [], buying = s.phase === 'econ_purchase';
  if (!plans.length) return null;
  return (
    <div className="section plans" data-notr>
      <h3><Icon n="upkeep" size={14} />{say(T.plans)} <small className="muted">{plans.length}/{opsPerTurn(p)}</small></h3>
      <ul>{plans.map((x) => {
        const t = s.players.find((q) => q.id === x.target);
        if (!t) return null;
        const n = prepOf(s, x), at = (k: number) => PC(opChance(p, t, x.op, k)), block = n > 0 ? opBlock(s, p, t, x.op) : null;
        return (
          <li key={x.id}>
            <span className="grow"><b>{tr(OPS[x.op].name)} · <span style={tint(t)}>{bare(t.name)}</span></b>
              <small>{hasStyle(x.op) ? `${say(HOW[x.style])} · ` : ''}{n === 0 ? say(T.ready0, { a: at(1) }) : n < PREP.length - 1 ? say(T.ready1, { a: at(n), b: at(n + 1) }) : say(T.ready2, { a: at(n) })}</small>
              {block && <small className="bad">{tr(block)}</small>}</span>
            <button className="small" disabled={!buying} data-why={tr(NOT_NOW)} data-tip={say(T.dropTip)} onClick={() => act({ t: 'dropOp', id: x.id })}>{say(T.drop)}</button>
            {n > 0 && <button className="small primary" disabled={!buying || !!block} data-why={tr(block ?? NOT_NOW)} onClick={() => act({ t: 'runOp', id: x.id })}>{say(T.run)}</button>}
          </li>);
      })}</ul>
    </div>
  );
}

const OP_ORDER: SpyOp[] = ['network', 'watch', 'steal_tech', 'hinder', 'sabotage', 'meddle', 'cyber_bank', 'cyber_grid', 'cyber_air'];
/** The operations that can be ordered against one nation: a row opens into its three ways and the two moments. */
export function OpsPanel({ s, p, t, open, setOpen, picker }: { s: GameState; p: Player; t: Player; open: SpyOp | null; setOpen: (op: SpyOp | null) => void; picker: React.ReactNode }) {
  const [style, setStyle] = useState<SpyStyle>('normal');
  const i = p.intel, used = i?.opsTurn === s.turn ? i.opsCount ?? 0 : 0, buying = s.phase === 'econ_purchase';
  return (
    <div className="section intel" data-notr>
      <h3><Icon n="eye" size={14} />{say(T.order)} <small className="muted">{say(T.used, { a: used, b: opsPerTurn(p) })}</small></h3>
      <Info text="Plant agents in a nation first (a network of up to 3): the more there are, the likelier every operation is to work. Preparing an operation for a turn or two adds 15 or 25 points, but the other side may notice and set its guards. The chance shown does not know what they guard. Whoever is caught loses goodwill and an agent." />
      {picker}
      <div className="oplist">{OP_ORDER.map((op) => {
        const spec = OPS[op], now = opBlock(s, p, t, op), later = canPrepare(op) ? opBlock(s, p, t, op, 'prepare') : null, how = hasStyle(op) ? style : 'normal', poor = p.res.dev < spec.dev * priceOf(p);
        const shut = !!now && (!canPrepare(op) || !!later), up = open === op, at = (k: number) => PC(opChance(p, t, op, k)), cost = { dev: spec.dev };
        return (
          <div key={op} className={'oprow' + (up ? ' up' : '') + (shut ? ' shut' : '')} data-op={op}>
            <button className="ophead" aria-expanded={up} onClick={() => setOpen(up ? null : op)}>
              <span className="grow"><b>{tr(spec.name)}</b>{(!up || shut) && <small>{shut ? tr(later ?? now!) : say(DOES[op][hasStyle(op) ? 1 : 0])}</small>}</span>
              <b className="opch">{at(0)}%</b><i aria-hidden>{up ? '▴' : '▾'}</i>
            </button>
            {up && <div className="opbody">
              {hasStyle(op) && <Glide className="seg">{STYLES.map((x) => <button key={x} className={how === x ? 'on' : ''} aria-pressed={how === x} onClick={() => setStyle(x)}>{say(HOW[x])}</button>)}</Glide>}
              <p>{say(DOES[op][hasStyle(op) ? STYLES.indexOf(how) : 0])}</p>
              <p className="muted">{say(T.trace, { a: PC(caughtChance(t, op, true, how)), b: PC(caughtChance(t, op, false, how)) })}</p>
              <div className="opbtns">
                <button disabled={!buying || !!now || poor} data-why={why([!buying, NOT_NOW], [!!now, now ?? ''], [poor, 'Not enough money'])} onClick={() => act({ t: 'spyOp', nation: t.id, op, style: how })}>
                  <span>{say(T.now)}</span><b>{at(0)}%</b><Cost c={cost} have={p.res} /></button>
                {canPrepare(op) && <button disabled={!buying || !!later || poor} data-why={why([!buying, NOT_NOW], [!!later, later ?? ''], [poor, 'Not enough money'])} onClick={() => act({ t: 'prepareOp', nation: t.id, op, style: how })}>
                  <span>{say(T.prep)}</span><small>{say(T.after, { a: at(1), b: at(2) })}</small><Cost c={cost} have={p.res} /></button>}
              </div>
            </div>}
          </div>);
      })}</div>
    </div>
  );
}

/** What our guards look after, the signs they saw, and how sharp they are. */
export function Counter({ s, p }: { s: GameState; p: Player }) {
  const i = p.intel, lvl = i?.cyber ?? 0, buying = s.phase === 'econ_purchase', cost = cyberCost(lvl);
  const hints = (i?.hints ?? []).filter((h) => h.turn >= s.turn - 1), poor = p.res.dev < cost.dev * priceOf(p) || p.res.iron < cost.iron;
  return (
    <div className="section guard" data-notr>
      <h3><Icon n="shield" size={14} />{say(T.guard)}</h3>
      {hints.map((h) => <p key={h.turn + h.place} className="eyed">{say(h.turn === s.turn ? T.hintNow : T.hintOld, { p: say(PLACES[h.place][0]) })}</p>)}
      <div className="guards" role="radiogroup" aria-label={say(T.guard)}>{GUARDS.map((g) => (
        <button key={g} role="radio" aria-checked={i?.guard?.place === g} className={i?.guard?.place === g ? 'on' : ''} disabled={!buying} data-why={tr(NOT_NOW)} onClick={() => act({ t: 'guard', place: g })}><b>{say(PLACES[g][0])}{i?.guard?.place === g ? ' ✓' : ''}</b><small>{say(PLACES[g][1])}</small></button>))}</div>
      <small className="muted">{say(T.guardAbout, { n: PC(GUARD_CUT) })}</small>
      <div className="cyberrow"><span className="grow"><b>{say(T.cyber, { a: lvl })}</b><small className="muted">{say(T.notice, { n: PC(HINT(lvl)) })}</small></span>
        {lvl < 3 && <button className="small" disabled={!buying || !has(p, 'computing') || poor} data-why={why([!buying, NOT_NOW], [!has(p, 'computing'), 'Needs the Computing research'], [poor, 'Not enough money'])} onClick={() => act({ t: 'cyberDefense' })}>+1 <Cost c={cost} have={p.res} /></button>}</div>
    </div>
  );
}
