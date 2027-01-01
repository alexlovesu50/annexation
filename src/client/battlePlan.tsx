// Giving orders in a battle, on the ground, at sea or in the air: the draft, the clock and the button that sends them.
import { useEffect, useMemo, useState } from 'react';
import type { Battle, GameState, UnitType } from '../shared/types';
import { active, type Order, type Task, type WSide, type WUnit } from '../shared/wego/sim';
import { SKY_TASKS, TASKS, taskOf, taskOrders } from '../shared/wego/tasks';
import { UNITS } from '../shared/data';
import { UnitIcon } from './icons';
import { say, type M } from './guide/say';
import { t } from './i18n';
import { planSeconds } from '../shared/engine/battle';
import { act } from './net';
import { HELP } from './help';

export type Draft = Record<string, Order>;

/** Orders being drawn up. They reach the server a moment after each change, in case the clock runs out before Ready. */
export function useDraft(b: Battle, canOrder: boolean) {
  const [draft, setDraft] = useState<Draft>({});
  useEffect(() => { setDraft({}); }, [b.wego!.round]); // a round was fought (perhaps on the timer): start planning afresh
  useEffect(() => {
    if (!canOrder || !Object.keys(draft).length) return;
    const i = setTimeout(() => { void act({ t: 'wegoOrders', battleId: b.id, orders: draft, ready: false }); }, 800);
    return () => clearTimeout(i);
  }, [draft, canOrder, b.id]);
  return [draft, setDraft] as const;
}

/** Units are told in one word what to do; the way there is worked out for them (wego/tasks.ts) and shown on the field. */
export function useTasks(b: Battle, side: WSide | null, canOrder: boolean, draft: Draft, setDraft: (f: (d: Draft) => Draft) => void) {
  const w = b.wego!, [said, setSaid] = useState<Record<string, Task>>({});
  useEffect(() => { setSaid({}); }, [w.round]);
  const task = (u: WUnit) => (draft[u.id] ? null : said[u.id] ?? taskOf(w, u));
  const planned = useMemo<Draft>(() => (side && !w.result ? { ...taskOrders(w, side, task), ...w.orders[side], ...(canOrder ? Object.fromEntries(Object.entries(taskOrders(w, side, (u) => (draft[u.id] ? null : said[u.id] ?? null)))) : {}), ...draft } : draft), [w, side, canOrder, said, draft]); // eslint-disable-line react-hooks/exhaustive-deps
  const give = (ids: string[], k: Task) => {
    const now = Object.fromEntries(ids.map((id) => [id, k]));
    setSaid((v) => ({ ...v, ...now })); setDraft((d) => Object.fromEntries(Object.entries(d).filter(([id]) => !now[id])));
    void act({ t: 'wegoOrders', battleId: b.id, orders: {}, tasks: now, ready: false });
  };
  return { task, planned, give, said: Object.fromEntries(Object.entries(said).filter(([id]) => !draft[id])) };
}

const NAME: Record<Task, M> = { attack: ['Attack', '진격', 'Наступать', '进攻'], flank: ['Flank', '측면 우회', 'В обход', '迂回'], defend: ['Hold the line', '방어', 'Держать оборону', '坚守'], scout: ['Scout', '수색', 'Разведка', '侦察'], back: ['Fall back', '물러서기', 'Отойти', '后撤'], leave: ['Retreat', '퇴각', 'Отступить', '撤退'] };
const TIP: Record<Task, M> = {
  attack: ['Go for the nearest weak group and take it. Artillery shells the thickest group in sight.', '가장 가깝고 약한 적부터 쳐요. 포병은 보이는 적 중 가장 몰린 곳을 포격해요.', 'Бьют ближайшую слабую группу. Артиллерия обстреливает самое плотное скопление.', '进攻最近的薄弱敌群。炮兵轰击视野内最密集的敌军。'],
  flank: ['Go round the enemy and strike from the side, where armour is thin.', '적을 돌아 옆에서 쳐요. 장갑은 옆이 약해요.', 'Обходят врага и бьют сбоку, где броня тоньше.', '绕到敌军侧面进攻，侧面装甲较薄。'],
  defend: ['Take cover, dig in and fire at whoever comes.', '엄폐하고 참호를 파며, 다가오는 적을 쏴요.', 'Занимают укрытия, окапываются и встречают огнём.', '利用掩护、挖掘工事，向来敌开火。'],
  scout: ['Creep forward until the enemy is in sight, then watch him.', '들키지 않게 다가가 적을 찾아내고 지켜봐요.', 'Скрытно идут вперёд, пока не увидят врага, и следят за ним.', '隐蔽前进，发现敌军后持续监视。'],
  back: ['Pull back 1.6 km at speed, into cover if there is any.', '1.6km 뒤로 빠르게 빠져 엄폐해요.', 'Быстро отходят на 1,6 км, по возможности в укрытие.', '快速后撤1.6公里，尽量进入掩护。'],
  leave: ['Leave the field at your own edge. When every unit does, the battle ends and the enemy wins.', '우리 쪽 끝으로 전장을 떠나요. 전 부대가 떠나면 전투가 끝나고 적이 이겨요.', 'Покидают поле через свой край. Если уходят все, бой окончен и победил враг.', '从己方边缘离开战场。全部撤出时战斗结束，敌军获胜。'],
};
const SKY_NAME: Partial<Record<Task, M>> = { attack: ['Engage', '교전', 'В бой', '交战'], defend: ['Patrol', '초계', 'Патруль', '巡逻'], back: ['Evade', '회피', 'Уклониться', '规避'], leave: ['Break off', '이탈', 'Выйти из боя', '脱离'] };
const SKY_TIP: Partial<Record<Task, M>> = {
  attack: ['Bombers go for the target. Fighters each take an enemy, or stay by their bombers.', '폭격기는 목표로 가고, 전투기는 적기를 하나씩 맡거나 폭격기 곁을 지켜요.', 'Бомбардировщики идут на цель, истребители берут по врагу или прикрывают своих.', '轰炸机飞向目标，战斗机各盯一架敌机或掩护轰炸机。'],
  defend: ['Circle here and fire at whoever comes into reach.', '이 자리를 돌며 사거리에 든 적을 쏴요.', 'Кружат здесь и стреляют по тем, кто подойдёт.', '在此盘旋，攻击进入射程的敌机。'],
  back: ['Turn hard to shake off whoever is behind. Harder to hit.', '급히 꺾어 뒤에 붙은 적을 떼어내요. 맞을 확률이 줄어요.', 'Резко маневрируют, сбрасывая преследователей. Попасть труднее.', '急转摆脱身后敌机，更难被击中。'],
  leave: ['Fly home and save the aircraft.', '기체를 살려 돌아가요.', 'Уходят домой, сохраняя самолёты.', '返航，保全飞机。'],
};
export const taskName = (k: Task, sky?: boolean) => say((sky ? SKY_NAME[k] : undefined) ?? NAME[k]);
const BAR = {
  all: ['All', '전체', 'Все', '全部'], who: ['Orders for', '명령할 부대', 'Кому приказ', '下令对象'], every: ['everyone', '전 부대', 'всем', '全体部队'], some: ['{n} chosen', '{n}개 부대', 'выбрано: {n}', '已选{n}'],
  how: ['Your staff works out the way each unit takes. It holds until you change it.', '길과 표적은 참모가 정해요. 바꿀 때까지 이어져요.', 'Путь и цели выберет штаб. Приказ действует, пока вы его не смените.', '路线与目标由参谋决定，更改前一直有效。'],
  hand: ['Order by hand', '직접 지시', 'Приказ вручную', '手动下令'], first: ['Choose units first.', '부대를 먼저 고르세요.', 'Сначала выберите отряды.', '请先选择部队。'],
} satisfies Record<string, M>;

/** Who, then what: groups to pick from, and one button for each task. With nobody picked the word goes to everyone. */
export function TaskBar({ units, sel, setSel, plan, sky, children }: { units: WUnit[]; sel: string[]; setSel: (f: (v: string[]) => string[]) => void; plan: ReturnType<typeof useTasks>; sky?: boolean; children?: React.ReactNode }) {
  const up = units.filter(active), picked = up.filter((u) => sel.includes(u.id)), to = picked.length ? picked : up;
  const kinds = [...new Set(up.map((u) => u.type))] as UnitType[], now = new Set(to.map(plan.task));
  if (!up.length) return null;
  const toggle = (ids: string[]) => setSel((v) => (ids.every((id) => v.includes(id)) ? v.filter((id) => !ids.includes(id)) : [...new Set([...v, ...ids])]));
  return (
    <div className="wego-tasks">
      <b className="wego-who" data-notr>{say(BAR.who)} <span>{picked.length ? say(BAR.some, { n: picked.length }) : say(BAR.every)}</span></b>
      {up.length > 1 && <div className="wego-kinds" role="group" data-notr>
        <button className={picked.length === up.length ? 'on' : ''} aria-pressed={picked.length === up.length} onClick={() => setSel(() => (picked.length === up.length ? [] : up.map((u) => u.id)))}>{say(BAR.all)}</button>
        {kinds.length > 1 && kinds.map((k) => { const ids = up.filter((u) => u.type === k).map((u) => u.id), on = ids.every((id) => sel.includes(id));
          return <button key={k} className={on ? 'on' : ''} aria-pressed={on} aria-label={t(UNITS[k].name)} data-tip={t(UNITS[k].name)} onClick={() => toggle(ids)}><UnitIcon type={k} size={20} /> {ids.length}</button>; })}
      </div>}
      <div className={'wego-btns tasks' + (sky ? ' four' : '')} data-notr>
        {(sky ? SKY_TASKS : TASKS).map((k) => <button key={k} className={(now.size === 1 && now.has(k) ? 'on' : '') + (k === 'leave' ? ' danger' : '')} aria-pressed={now.size === 1 && now.has(k)} data-tip={say((sky ? SKY_TIP[k] : undefined) ?? TIP[k])} onClick={() => plan.give(to.map((u) => u.id), k)}>{taskName(k, sky)}</button>)}
      </div>
      <small className="muted" data-notr>{say(BAR.how)}</small>
      <details className="wego-hand"><summary data-notr>{say(BAR.hand)}</summary>{picked.length ? <div data-notr={sky ? '' : undefined}>{children}</div> : <small className="muted" data-notr>{say(BAR.first)}</small>}</details>
    </div>
  );
}

/** Seconds left to plan, and to the next round of a battle the AI fights. */
export function useClock(s: GameState, b: Battle, over: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if ((!b.wegoDue && !b.wegoAutoAt) || over) return; const i = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(i); }, [b.wegoDue, b.wegoAutoAt, over]);
  // the clock covers the planning; the time to watch the last round comes on top and is not counted down
  return { left: b.wegoDue ? Math.max(0, Math.min(planSeconds(s, b), Math.ceil((b.wegoDue - now) / 1000))) : null, auto: b.wegoAutoAt ? Math.max(0, Math.ceil((b.wegoAutoAt - now) / 1000)) : null };
}

export function ReadyBox({ b, owner, playing, waitingFor, clock, send, children }: { b: Battle; owner: string; playing: boolean; waitingFor: string[]; clock: ReturnType<typeof useClock>; send: () => void; children?: React.ReactNode }) {
  const auto = !!b.wegoAuto?.includes(owner), ready = !!b.wegoReady?.includes(owner), { left } = clock;
  return (
    <div className="wego-ready">
      {ready ? <span className="muted">Orders sent. Waiting for {waitingFor.join(', ')}…</span>
        : <button className={'primary ready magnet' + (playing ? '' : ' pulse' + (waitingFor.length === 1 || (left !== null && left <= 10) ? ' urgent' : ''))} data-tip={HELP.clock} disabled={playing} onClick={send}>{playing ? 'Watching the last round…' : <>Ready — play round {b.wego!.round} ▶</>}</button>}
      {!ready && !auto && children}
      <label className="auto-battle" data-tip="The AI gives your orders every round. Switch off to take command again from the next round.">
        <input type="checkbox" className="switch" checked={auto} onChange={(e) => { void act({ t: 'wegoAuto', battleId: b.id, on: e.target.checked }); }} /> Auto battle</label>
      {auto && clock.auto !== null && <small className="muted">Next round in {clock.auto}s</small>}
    </div>
  );
}
