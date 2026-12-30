/** Nation tab: the leader. Charm, the speech, promises to the public, and state visits. */
import { useState } from 'react';
import type { GameState, Player, PledgeKind } from '../shared/types';
import { activeHumans } from '../shared/engine/helpers';
import { PLEDGES, PLEDGE_TURNS, VISIT_COST, charmOf, leaderDrivers, pledgeBlock, pledgeState, pledgeWorth, speechBlock, visitBlock, visitWorth, wanted } from '../shared/engine/leader';
import { societyOf } from '../shared/engine/society';
import { act } from './net';
import { bare, say, type M } from './guide/say';
import { Podium, THEME } from './Podium';
import { PLEDGE } from './promises';
import { standing } from './delivery';
import { Icon, Info } from './ui-icons';
import { Cost } from './help';

const T = {
  title: ['Leader', '지도자', 'Лидер', '领导人'],
  info: ['Charm (50 is average) moves public opinion every turn and slowly returns to 50. Speeches, state visits, treaties, resolutions you author and promises kept raise it. Lost battles, hunger and broken promises lower it. If the government falls, a new leader starts at 50.', '매력은 50이 보통이고, 매 턴 여론을 올리거나 내려요. 연설, 순방, 조약, 통과된 내 결의안, 지킨 공약이 올려 주고, 패전, 굶주림, 어긴 공약이 깎아요. 가만히 두면 천천히 50으로 돌아가요. 선거에서 지면 새 지도자가 50에서 시작해요.', 'Обаяние (50 — среднее) каждый ход влияет на мнение и медленно возвращается к 50. Его повышают речи, визиты, договоры, ваши принятые резолюции и сдержанные обещания; снижают поражения, голод и нарушенные обещания. Если правительство падёт, новый лидер начнёт с 50.', '魅力以 50 为平均，每回合影响民意，并缓慢回到 50。演讲、国事访问、条约、你提出并通过的决议和兑现的承诺会提高它；败仗、饥荒和违背的承诺会降低它。若政府下台，新领导人从 50 开始。'],
  charm: ['Charm', '매력', 'Обаяние', '魅力'], each: ['opinion {n} a turn', '매 턴 여론 {n}', 'мнение {n} за ход', '每回合民意 {n}'],
  speak: ['Give a speech', '연설하기', 'Выступить с речью', '发表演讲'],
  write: ['Write a statement', '입장문 내기', 'Написать заявление', '发表书面声明'],
  last: ['T{t}: {what}. {how}', '{t}턴 {what} 연설. {how}', 'Х{t}: {what}. {how}', '第 {t} 回合：{what}。{how}'], wrote: ['T{t}: written statement, {what}', '{t}턴 {what} 입장문', 'Х{t}: заявление, {what}', '第 {t} 回合：书面声明，{what}'],
  promises: ['Make a promise', '공약 걸기', 'Дать обещание', '作出承诺'], due: ['{n} turns left', '{n}턴 남음', 'осталось ходов: {n}', '剩 {n} 回合'], asked: ['people want it', '국민이 원해요', 'народ просит', '民众期待'],
  kept: ['Kept: opinion {a}. Broken: {b}.', '지키면 여론 {a}, 못 지키면 {b}', 'Сдержите: мнение {a}. Нарушите: {b}.', '兑现：民意 {a}；违背：{b}。'],
  make: ['Promise it', '약속하기', 'Пообещать', '作出承诺'], keepUp: ['One more turn', '한 턴만 더', 'Ещё один ход', '再坚持一回合'],
  term: ['Two promises at a time, {n} turns each.', '한 번에 두 개까지, 기한은 {n}턴이에요.', 'Не больше двух сразу, срок — {n} хода.', '同时最多两项，每项 {n} 回合。'],
  visits: ['Go on a visit', '순방 가기', 'Нанести визит', '出国访问'], visit: ['{rel}, opinion {a}, charm {c}', '{rel}, 여론 {a}, 매력 {c}', '{rel}, мнение {a}, обаяние {c}', '{rel}，民意 {a}，魅力 {c}'], rel: ['relations {r}', '관계 {r}', 'отношения {r}', '关系 {r}'], go: ['Visit', '방문', 'Визит', '访问'],
} satisfies Record<string, M>;
/** How the hall took it, in a word: the marks themselves stay with the jury. */
const TOOK: [number, M][] = [[0.85, ['The whole hall stood up', '모두 일어나 박수', 'Встал весь зал', '全场起立鼓掌']], [0.55, ['Most of the hall stood up', '많은 이가 일어나 박수', 'Встала большая часть зала', '多数人起立鼓掌']], [0.25, ['Some stood up', '군데군데 기립 박수', 'Кое-кто встал', '部分人起立鼓掌']], [0, ['Polite applause', '의례적인 박수', 'Вежливые аплодисменты', '礼貌的掌声']]];
const plus = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.round(Math.abs(x) * 10) / 10;

export function LeaderPanel({ s, p }: { s: GameState; p: Player }) {
  const [podium, setPodium] = useState<'speak' | 'write' | null>(null), [open, setOpen] = useState<'promises' | 'visits' | null>(null);
  const l = societyOf(p).leader, c = charmOf(p), d = leaderDrivers(p), no = speechBlock(s, p, 'home'), last = l?.speeches?.at(-1), active = l?.pledges ?? [];
  const others = activeHumans(s).filter((o) => o.id !== p.id && o.alive);
  const line = (k: PledgeKind, goal?: number) => { const x = pledgeState(s, p, k, goal); return say(PLEDGE[k].goal, { n: x.now, g: x.goal }); };
  const free = PLEDGES.filter((k) => !active.some((x) => x.kind === k)).map((k) => ({ k, no: pledgeBlock(s, p, k), want: wanted(s, p, k) })).filter((x) => x.no !== 'Nobody is asking for this now').sort((a, b) => +b.want - +a.want);
  const fold = (id: 'promises' | 'visits') => setOpen(open === id ? null : id);
  return (
    <div className="section leader" data-notr>
      <h3><Icon n="mic" size={14} />{say(T.title)}</h3><Info text={say(T.info)} />
      <div className="ld-top">
        <div className="ld-charm"><small>{say(T.charm)}</small><b>{Math.round(c)}</b></div>
        <div className="grow"><div className="meter ld-meter"><b style={{ width: `${Math.max(2, c)}%` }} /></div><small className={d.charm < -0.4 ? 'warnv' : ''}>{say(T.each, { n: plus(d.charm) })}</small></div>
      </div>
      <div className="ld-say">
        <button className="primary" disabled={!!no} data-why={no ?? undefined} onClick={() => setPodium('speak')}>🎙 {say(T.speak)}</button>
        <button disabled={!!no} data-why={no ?? undefined} onClick={() => setPodium('write')}>✍️ {say(T.write)}</button>
      </div>
      {last && <small className="ld-last">{last.written ? say(T.wrote, { t: last.turn, what: say(THEME[last.theme].name) }) : say(T.last, { t: last.turn, what: say(THEME[last.theme].name), how: say(TOOK.find(([x]) => standing(last.score / 100) >= x)![1]) })} · {say(['Opinion {a}', '여론 {a}', 'Мнение {a}', '民意 {a}'], { a: plus(last.approval) })}</small>}
      {active.map((x) => (
        <div key={x.kind} className="ld-row on"><span className="ld-ic">{PLEDGE[x.kind].icon}</span><span className="grow"><b>{say(PLEDGE[x.kind].name)}</b><small>{line(x.kind, x.goal)}</small></span>
          <small className="ld-due">{x.held === 1 && x.kind !== 'growth' && x.kind !== 'homes' && x.kind !== 'peace' ? say(T.keepUp) : say(T.due, { n: Math.max(0, x.due - s.turn) })}</small></div>))}
      <div className="ld-folds">
        <button className={open === 'promises' ? 'on' : ''} aria-expanded={open === 'promises'} onClick={() => fold('promises')}>📣 {say(T.promises)} {open === 'promises' ? '▴' : '▾'}</button>
        <button className={open === 'visits' ? 'on' : ''} aria-expanded={open === 'visits'} onClick={() => fold('visits')}>✈️ {say(T.visits)} {open === 'visits' ? '▴' : '▾'}</button>
      </div>
      {open === 'promises' && <>
        {free.map(({ k, no: block, want }) => { const w = pledgeWorth(want); return (
          <div key={k} className="ld-row"><span className="ld-ic">{PLEDGE[k].icon}</span><span className="grow"><b>{say(PLEDGE[k].name)}{want && <em>{say(T.asked)}</em>}</b><small>{line(k)}</small><small>{say(T.kept, { a: plus(w.kept), b: plus(w.broken) })}</small></span>
            <button className="small" disabled={!!block} data-why={block ?? undefined} onClick={() => act({ t: 'pledge', kind: k })}>{say(T.make)}</button></div>); })}
        <small className="ld-last">{say(T.term, { n: PLEDGE_TURNS })}</small></>}
      {open === 'visits' && others.map((o) => { const w = visitWorth(s, p, o.id), block = visitBlock(s, p, o.id); return (
        <div key={o.id} className="ld-row"><i className="swatch" style={{ background: o.color }} /><span className="grow"><b>{bare(o.name)}</b><small>{say(T.visit, { rel: say(T.rel, { r: plus(w.relations) }), a: plus(w.approval), c: plus(w.charm) })}</small></span>
          <Cost c={VISIT_COST} have={p.res} /><button className="small" disabled={!!block} data-why={block ?? undefined} onClick={() => act({ t: 'stateVisit', nation: o.id })}>{say(T.go)}</button></div>); })}
      {podium && <Podium s={s} p={p} writing={podium === 'write'} onClose={() => setPodium(null)} />}
    </div>
  );
}
