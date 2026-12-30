// The science tab: every technology, civil and military. The laboratories are on top, then one field at a time, and in it
// a card for each line of technology: what we have now and the next step. Tapping a card shows all its steps.
import { useEffect, useRef, useState } from 'react';
import { TECH, TECH_BY_ID, TECH_FIELDS, canResearch, fieldOf, has, inResearch, researchCost, researchSlots, techCount, type TechField, type TechId, type TechLine } from '../shared/tech';
import { inForce } from '../shared/engine/worldrules';
import { RUSH_TURNS, labChance } from '../shared/engine/finance';
import type { GameState, Player } from '../shared/types';
import { say, type M } from './guide/say';
import { Cost, canAfford, why } from './help';
import { t as tr } from './i18n';
import { InRange, missileOfTech } from './MissilePanel';
import { act } from './net';
import { StepNote } from './Pebbles';
import { goResearch, looking } from './research';
import { Icon } from './ui-icons';

const T = {
  labs: ['Laboratories', '연구실', 'Лаборатории', '实验室'],
  idle: ['Free laboratories: {n}', '빈 연구실 {n}곳', 'Свободно: {n}', '空闲实验室：{n}'],
  about: ['Pay to start a project. Every turn it may succeed, likelier the longer it runs.', '비용을 내고 시작하면 매 턴 성공할 기회가 와요. 오래 할수록 잘 돼요.', 'Оплатите проект, и каждый ход он может завершиться успехом: чем дольше идёт работа, тем вероятнее.', '付费启动后，每回合都有机会成功，研究越久成功率越高。'],
  turn: ['turn {n}', '{n}턴째', 'ход {n}', '第{n}回合'],
  chance: ['Chance it is ready at the start of next turn', '다음 턴에 완성될 확률', 'Вероятность завершения к началу следующего хода', '下回合开始时完成的概率'],
  stop: ['Stop to free the laboratory. The money spent is lost.', '그만두면 연구실이 비지만 쓴 돈은 돌아오지 않아요.', 'Прекратить и освободить лабораторию. Потраченные деньги пропадут.', '停止研究以腾出实验室，已投入的资金不予退还。'],
  start: ['Start research', '연구 시작', 'Начать', '开始研究'],
  rush: ['Speed up', '서두르기', 'Ускорить', '加速'],
  borrow: ['Short of money? Borrow by selling bonds', '돈이 모자라면 국채로 빌리기', 'Не хватает денег? Займите, выпустив облигации', '资金不足？发行国债借款'],
  rushed: ['sped up', '서두르는 중', 'ускорено', '已加速'],
  rushTip: ['Pay the research money once more: the work counts as {n} turns further along. Once a project.', '연구비를 한 번 더 내면 {n}턴 더 연구한 것으로 쳐요. 연구마다 한 번이에요.', 'Заплатите ещё раз: работа продвинется на {n} хода. Один раз на проект.', '再付一次经费，进度相当于多研究 {n} 回合。每个项目限一次。'],
  controls: ['Technology export controls: research succeeds half as often.', '첨단기술 수출 통제 중: 연구 성공 확률이 절반이에요.', 'Действует экспортный контроль: исследования удаются вдвое реже.', '技术出口管制生效：研究成功率减半。'],
  under: ['Under way', '연구 중', 'Идёт работа', '研究中'],
  done: ['Complete', '완료', 'Изучено', '已完成'],
  step: ['Step {n}', '{n}단계', 'Ступень {n}', '第{n}级'],
  needs: ['First', '먼저 필요', 'Сначала', '需先研究'],
  steps: ['All steps', '모든 단계', 'Все ступени', '全部等级'],
} satisfies Record<string, M>;

/** What belongs to a field, in one line under its name. */
const ABOUT: Record<TechField, M> = {
  basics: ['What every other field builds on.', '다른 모든 분야의 밑바탕이에요.', 'Основа для всех остальных областей.', '其他所有领域的基础。'],
  energy: ['Power for homes and industry, and the atom.', '전기를 만들고 보내는 기술과 원자력이에요.', 'Электричество для домов и заводов и атомная энергия.', '发电、输电与核能。'],
  economy: ['Factories, farms and money.', '공장, 농업, 금융이에요.', 'Заводы, поля и финансы.', '工业、农业与金融。'],
  society: ['Media, arts, health and diplomacy.', '언론, 예술, 의료, 외교예요.', 'СМИ, искусство, медицина и дипломатия.', '媒体、艺术、医疗与外交。'],
  aerospace: ['What flies: rockets, fighters and bombers.', '하늘과 우주로 나는 것: 로켓, 전투기, 폭격기예요.', 'Всё, что летает: ракеты, истребители, бомбардировщики.', '飞上天空与太空：火箭、战斗机、轰炸机。'],
  defense: ['What guards the nation and strikes back: radar, missiles, armor and warships.', '나라를 지키고 반격하는 것: 레이더, 미사일, 전차, 군함이에요.', 'Чем страна защищается и отвечает: РЛС, ракеты, броня, корабли.', '守护与反击：雷达、导弹、装甲与军舰。'],
};
export function SciencePanel({ s, p }: { s: GameState; p: Player }) {
  const [, redraw] = useState(0);
  useEffect(() => { const h = () => redraw((n) => n + 1); window.addEventListener('annex:research', h); return () => window.removeEventListener('annex:research', h); }, []);
  const field = looking.field ?? (p.projects?.[0] ? fieldOf(p.projects[0].tech) : 'basics');
  const pick = (id: typeof field) => { looking.field = id; looking.tech = null; redraw((n) => n + 1); };
  const buying = s.phase === 'econ_purchase', here = TECH_FIELDS.find((f) => f.id === field)!;
  return (
    <>
      {!buying && <StepNote phase="econ_purchase">Research happens in the purchasing step. You can look around now.</StepNote>}
      <Labs s={s} p={p} buying={buying} />
      <div className="section sci">
        <h3><Icon n="science" size={14} />Technologies <small className="muted" data-notr>{techCount(p)}/{TECH.length}</small></h3>
        <div className="sci-fields" role="tablist" data-notr>
          {TECH_FIELDS.map((f) => {
            const all = f.lines.flatMap((l) => l.steps), n = all.filter((id) => has(p, id)).length;
            return (
              <button key={f.id} role="tab" aria-selected={f.id === field} className={f.id === field ? 'on' : ''} onClick={() => pick(f.id)}>
                <span>{tr(f.name)}</span><i aria-hidden><b style={{ width: `${(100 * n) / all.length}%` }} /></i><small>{n}/{all.length}</small>
              </button>);
          })}
        </div>
        <small className="muted sci-about" data-notr>{say(ABOUT[field])}</small>
        <div className="sci-lines" key={field}>{here.lines.map((l) => <Line key={l.id} s={s} p={p} line={l} buying={buying} />)}</div>
      </div>
    </>
  );
}

function Labs({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const slots = researchSlots(p), at = p.projects ?? [];
  return (
    <div className="section sci-labs" data-notr>
      <h3><Icon n="science" size={14} />{say(T.labs)} <small className="muted">{at.length}/{slots}</small></h3>
      <div className="lab-row">
        {at.map((x) => {
          const n = s.turn - x.started + 1, ch = Math.round(labChance(s, p, x, n) * 100), cost = { dev: researchCost(s, p, x.tech).dev }, poor = !canAfford(cost, p.res);
          return (
            <div key={x.tech} className="lab busy">
              <button className="lab-in" onClick={() => goResearch(x.tech)}><b>{tr(TECH_BY_ID[x.tech].name)}</b><small className="muted">{say(T.turn, { n })}</small></button>
              {x.rush ? <small className="lab-rushed">{say(T.rushed)}</small>
                : <button className={'small lab-rush' + (poor ? ' cantpay' : '')} disabled={!buying || poor} data-why={!buying ? tr('Only in the purchasing step of the economy phase') : tr('Not enough money')} data-tip={say(T.rushTip, { n: RUSH_TURNS })} onClick={() => act({ t: 'rushResearch', tech: x.tech })}><span>{say(T.rush)}</span><Cost c={cost} have={p.res} /></button>}
              <span className="lab-ch" data-tip={say(T.chance)}><i style={{ width: `${ch}%` }} /><b>{ch}%</b></span>
              <button className="small lab-x" disabled={!buying} aria-label={say(T.stop)} data-why={tr('Only in the purchasing step of the economy phase')} data-tip={say(T.stop)} onClick={() => act({ t: 'cancelResearch', tech: x.tech })}>✕</button>
            </div>);
        })}
        {slots > at.length && <div className="lab">{say(T.idle, { n: slots - at.length })}</div>}
      </div>
      {at.some((x) => !x.rush && !canAfford({ dev: researchCost(s, p, x.tech).dev }, p.res)) && <button className="small linkish" onClick={() => window.dispatchEvent(new CustomEvent('annex:gofor', { detail: { tab: 'economy', econ: 'treasury', el: '.section.bonddesk' } }))}>{say(T.borrow)} ›</button>}
      {inForce(s, 'tech_controls', p.id) && <small className="bad">{say(T.controls)}</small>}
      <small className="muted">{say(T.about)}</small>
    </div>
  );
}

function Line({ s, p, line, buying }: { s: GameState; p: Player; line: TechLine; buying: boolean }) {
  const came = looking.tech !== null && line.steps.includes(looking.tech);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const got = line.steps.filter((id) => has(p, id)), now = got.at(-1), next = line.steps.find((id) => !has(p, id));
  const many = line.steps.length > 1;
  // whoever was sent here sees at once which step is meant: it scrolls to the middle and glows gold for a moment
  const [lit, setLit] = useState<TechId | null>(null), at = came ? looking.at : 0;
  useEffect(() => {
    const id = looking.tech;
    if (!at || !id || Date.now() - at > 2500) return;
    if (id !== next) setOpen(many);
    setLit(null);
    const a = setTimeout(() => { setLit(id); (box.current?.querySelector(`[data-tech="${id}"]`) ?? box.current)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60), b = setTimeout(() => setLit(null), 3800);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={box} className={'sci-line' + (next ? '' : ' full') + (came ? ' came' : '')}>
      <button className="sl-head" onClick={() => many && setOpen(!open)} aria-expanded={many ? open : undefined} disabled={!many}>
        <span className="sl-ic" aria-hidden>{line.icon}</span><b>{tr(line.name)}</b>
        <span className="sl-dots" aria-label={`${got.length}/${line.steps.length}`}>{line.steps.map((id) => <i key={id} className={has(p, id) ? 'on' : inResearch(p, id) ? 'busy' : ''} />)}</span>
        {many && <span className={'sl-more' + (open ? ' up' : '')} aria-hidden>⌄</span>}
      </button>
      {open ? <ol className="sl-steps">{line.steps.map((id, i) => <Step key={id} s={s} p={p} id={id} n={i + 1} many buying={buying} next={id === next} lit={id === lit} />)}</ol> : <>
        {now && <p className="sl-now"><span className="ok">✓</span> <b>{tr(TECH_BY_ID[now].name)}</b> <span>{tr(TECH_BY_ID[now].effect)}</span></p>}
        {next && <Step s={s} p={p} id={next} n={line.steps.indexOf(next) + 1} many={many} buying={buying} next lit={next === lit} />}
      </>}
    </div>
  );
}

function Step({ s, p, id, n, many, buying, next, lit }: { s: GameState; p: Player; id: TechId; n: number; many: boolean; buying: boolean; next: boolean; lit: boolean }) {
  const t = TECH_BY_ID[id], got = has(p, id), busy = inResearch(p, id), ok = canResearch(p, id), cost = researchCost(s, p, id);
  const full = (p.projects?.length ?? 0) >= researchSlots(p), banned = id === 'enrichment' && inForce(s, 'nuclear_test_ban');
  const lacks = t.requires.filter((r) => !has(p, r)), missile = missileOfTech(id);
  const Box = many && !next ? 'li' : 'div';
  return (
    <Box data-tech={id} className={'sl-step' + (got ? ' got' : busy ? ' busy' : ok ? ' open' : ' locked') + (lit ? ' lit' : '')}>
      <div className="sl-t">{many && <small>{say(T.step, { n })}</small>}<b>{tr(t.name)}</b></div>
      <p>{tr(t.effect)}</p>
      {!got && missile && <div className="sl-reach"><InRange s={s} p={p} k={missile} /></div>}
      {got ? <span className="ok sl-do">✓</span> : busy ? <span className="muted sl-do">🔬 {say(T.under)}</span> : <>
        <span className="sl-cost"><Cost c={cost} have={p.res} /></span>
        {ok ? <button className={'small sl-do' + (buying && !full && !banned && canAfford(cost, p.res) ? ' primary' : '')} disabled={!buying || full || banned}
          data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [banned, 'The Non-Proliferation Treaty forbids enrichment'], [full, 'Every laboratory is busy'])}
          onClick={() => act({ t: 'research', tech: id })}>{say(T.start)}</button>
          : next && <span className="sl-need"><small>{say(T.needs)}</small>{lacks.map((r) => <button key={r} className="small" onClick={() => goResearch(r)}>{tr(TECH_BY_ID[r].name)}</button>)}</span>}
      </>}
    </Box>
  );
}
