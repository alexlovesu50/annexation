// After the capital has fallen: first the choice between a temporary capital and a government abroad, then the desk of
// that government. Like the election card it stands where the chief of staff's report does; nothing pops up.
import { useState } from 'react';
import { TILES } from '../../shared/map';
import type { ExileOp, GameState, Player } from '../../shared/types';
import { BACKING_MAX, EXILE_COST, EXILE_MIN, INTERIM, backing, exileBlock, footholds, liberateBlock, occupierOf, refuges, returnCost, unrestNeed } from '../../shared/engine/exile';
import { ownCities, unitsAt } from '../../shared/engine/helpers';
import { relationOf } from '../../shared/engine/worldrules';
import { getLang, placeName, t } from '../i18n';
import { act } from '../net';
import { Icon } from '../ui-icons';
import { Portrait } from './Portrait';
import { S } from './chapters';
import { bare, say, type M } from './say';

export const EX = {
  fell: ['The capital has fallen', '수도가 함락됐어요', 'Столица пала', '首都陷落'],
  how: ['How do we go on?', '어떻게 이어 갈까요?', 'Как быть дальше?', '接下来怎么办？'],
  stay: ['Temporary capital', '임시수도', 'Временная столица', '临时首都'],
  stayWhy: ['The government moves to a city we still hold and fights on at once.', '아직 우리 땅인 도시로 정부를 옮겨 바로 싸움을 이어 가요.', 'Правительство переезжает в город, который ещё наш, и сразу продолжает борьбу.', '政府迁往仍在手中的城市，立即继续战斗。'],
  stayCost: ['Stability −{s} · approval −{a}', '안정도 −{s} · 지지율 −{a}', 'Стабильность −{s} · поддержка −{a}', '稳定度 −{s} · 支持率 −{a}'],
  none: ['No city is left without enemy soldiers.', '적군이 없는 우리 도시가 남아 있지 않아요.', 'Не осталось городов без вражеских солдат.', '已没有不被敌军占据的城市。'],
  go: ['Government in exile', '망명정부', 'Правительство в изгнании', '流亡政府'],
  goWhy: ['We gather support abroad, stir resistance at home and come back stronger. Until then we have no army and no treasury.', '해외에서 지지를 모으고 고국의 저항을 도우며 더 단단하게 돌아와요. 그때까지 군대와 금고는 쓸 수 없어요.', 'Собираем поддержку за рубежом, помогаем сопротивлению и возвращаемся сильнее. До тех пор нет ни армии, ни казны.', '在海外争取支持、助力国内抵抗，再更强大地归来。在此之前没有军队和国库。'],
  goDo: ['Go into exile', '망명정부 세우기', 'Уехать в изгнание', '组建流亡政府'],
  wait: ['You can choose in the Buy step.', '구매 단계가 되면 고를 수 있어요.', 'Выбрать можно на этапе покупок.', '进入购买阶段后即可选择。'],
  host: ['Hosted by {h}', '{h}의 보호를 받는 중', 'Нас принимает {h}', '受{h}庇护'], noHost: ['No host nation', '받아 준 나라 없음', 'Нас никто не принял', '无国家收留'],
  power: ['Support', '지지', 'Поддержка', '支持'], next: ['+{n} next turn', '다음 턴 +{n}', '+{n} на след. ходу', '下回合 +{n}'],
  from: ['Always 2, +1 from a friendly host and +1 if it is an ally, up to +2 from cities we hold.', '기본 2, 우호적인 후원국이면 +1, 동맹이면 +1, 우리 도시가 남아 있으면 최대 +2.', 'Всегда 2, +1 за дружественную страну, +1 если она союзник, до +2 за наши города.', '基础 2，友好的庇护国 +1，若为盟友再 +1，仍持有城市最多 +2。'],
  home: ['Homeland', '고국', 'Родина', '故土'],
  homeWhy: ['Stir resistance until a territory rises. Soldiers there make it harder and can put it down.', '저항이 가득 차면 봉기가 일어나 도시를 되찾아요. 점령군이 있으면 더 오래 걸리고 진압될 수 있어요.', 'Поддерживайте сопротивление, пока земля не восстанет. Солдаты мешают и могут подавить восстание.', '持续支援抵抗，直至当地起义收复城市。有驻军则更难，且可能被镇压。'],
  resist: ['Help the resistance', '저항 돕기', 'Помочь сопротивлению', '支援抵抗'], troops: ['Soldiers', '주둔군 있음', 'Есть войска', '有驻军'], free: ['No soldiers', '주둔군 없음', 'Войск нет', '无驻军'],
  ours: ['Ours', '우리 땅', 'Наша', '我方'], empty: ['Nobody', '주인 없음', 'Ничья', '无主'],
  back: ['Return here', '이곳으로 귀환', 'Вернуться сюда', '归国至此'], backAt: ['Return from turn {t}, to a territory where we hold two cities and no foreign soldiers stand.', '{t}턴부터, 우리 도시가 2개 이상이고 외국군이 없는 곳으로 돌아갈 수 있어요.', 'Вернуться можно с хода {t} туда, где у нас два города и нет чужих солдат.', '第 {t} 回合起，可归国至拥有两座己方城市且无外国军队之地。'],
  backWhy: ['A return brings soldiers, supplies and stability 60. Old debts are gone.', '돌아오면 병력과 물자를 받고 안정도 60에서 다시 시작해요. 옛 빚은 사라져요.', 'С возвращением придут солдаты, припасы и стабильность 60. Старые долги списаны.', '归国时获得士兵、物资，稳定度为 60，旧债一笔勾销。'],
  abroad: ['Abroad', '해외 활동', 'За рубежом', '海外活动'],
  voice: ['Accuse them before the world', '국제 여론에 고발하기', 'Обвинить перед миром', '向世界控诉'], voiceWhy: ['Everyone likes {o} less; its stability falls.', '모든 나라가 {o}을(를) 싫어하게 되고, 그 나라 안정도가 떨어져요.', 'Все хуже относятся к стране {o}, её стабильность падает.', '各国对{o}的好感下降，其稳定度降低。'],
  intel: ['Share what our people see', '고국 정보 넘기기', 'Передать разведданные', '分享国内情报'], intelWhy: ['{h} sees our homeland this turn and likes us more.', '{h}이(가) 이번 턴 고국의 병력을 볼 수 있고, 우리와 더 가까워져요.', '{h} видит нашу родину в этот ход и относится к нам лучше.', '{h}本回合可看到我国故土，并对我们更友好。'],
  move: ['Move to another host', '다른 나라로 옮기기', 'Сменить страну', '更换庇护国'],
  watch: ['Only watch from now on', '이제 지켜보기만 할래요', 'Дальше только наблюдать', '之后只旁观'], again: ['Act again', '다시 활동하기', 'Снова действовать', '重新行动'],
  quiet: ['You are only watching, so nobody waits for you.', '지켜보는 중이라 아무도 기다리지 않아요.', 'Вы только наблюдаете, вас никто не ждёт.', '你正在旁观，无需他人等待。'],
  give: ['Give back to {x}', '{x}에게 돌려주기', 'Вернуть: {x}', '归还{x}'],
  giveWhy: ['This was their homeland. They will be grateful (+35), others respect it, stability +3.', '원래 이 나라의 땅이에요. 크게 고마워하고(+35) 다른 나라의 호감도 오르며 안정도 +3.', 'Это их родина. Они будут благодарны (+35), другие оценят, стабильность +3.', '这里曾是他们的故土。对方深表感激（+35），他国赞赏，稳定度 +3。'],
  bar: ['The government is in exile', '망명정부 활동 중', 'Правительство в изгнании', '流亡政府活动中'],
} satisfies Record<string, M>;

const tint = (c: string) => ({ color: `color-mix(in srgb, ${c} 55%, #fff)` });
const Nation = ({ n }: { n: Player }) => <b style={tint(n.color)}>{bare(n.name)}</b>;
const fly = (tile: number) => window.dispatchEvent(new CustomEvent('annex:flyto', { detail: tile }));
const where = (tile: number) => placeName(TILES[tile].name, getLang());
const go = (op: ExileOp, tile?: number, nation?: string) => act({ t: 'exile', op, tile, nation });

/** A thing to do, with what it takes from our support. */
function Do({ s, p, op, tile, nation, label, main }: { s: GameState; p: Player; op: ExileOp; tile?: number; nation?: string; label: M; main?: boolean }) {
  const no = exileBlock(s, p, op, tile, nation), cost = op === 'home' ? returnCost(p.exile!) : op === 'resist' || op === 'voice' || op === 'intel' ? EXILE_COST[op] : 0;
  return <button className={'small exdo' + (main ? ' primary' : '')} disabled={!!no} data-why={no ? t(no) : undefined} onClick={() => go(op, tile, nation)}><span>{say(label)}</span>{cost > 0 && <em><Icon n="flag" size={12} />{cost}</em>}</button>;
}

const value = (s: GameState, k: number) => Object.values(s.tiles[k].cities).reduce((n, x) => n + x, 0);

export function ExileCard({ s, p }: { s: GameState; p: Player }) {
  const [all, setAll] = useState(false);
  const e = p.exile!, host = s.players.find((x) => x.id === e.host), foe = s.players.find((x) => x.id === e.by && x.alive);
  if (e.fresh) return <Choice s={s} p={p} />;
  const b = backing(s, p), more = b.base + b.host + b.land, spots = new Set(footholds(s, p));
  const rows = [...new Set([...spots, ...e.home])].map((k) => ({ k, o: occupierOf(s, k, p.id), mine: ownCities(s, k, p.id) })).sort((a, z) => Number(spots.has(z.k)) - Number(spots.has(a.k)) || (e.unrest[z.k] ?? 0) - (e.unrest[a.k] ?? 0) || Number(!!z.o) - Number(!!a.o) || unrestNeed(s, a.k, p.id) - unrestNeed(s, z.k, p.id) || value(s, z.k) - value(s, a.k));
  const few = Math.max(5, spots.size + Object.keys(e.unrest).length), shown = all ? rows : rows.slice(0, few);
  const hosts = s.players.filter((x) => x.id !== e.host && !exileBlock(s, p, 'host', undefined, x.id));
  return (
    <div className="elenacard exile" data-notr>
      <div className="ec-head"><Portrait size={38} /><span className="ec-line"><small><Icon n="flag" size={12} /> {say(EX.go)}</small><b>{host ? say(EX.host, { h: bare(host.name) }) : say(EX.noHost)}</b></span></div>
      <div className="expower" data-tip={say(EX.from)}><span><Icon n="flag" size={13} /> {say(EX.power)} <b>{e.power}</b><small>/{BACKING_MAX}</small></span><i aria-hidden><u style={{ width: `${(e.power / BACKING_MAX) * 100}%` }} /></i><small className="muted">{say(EX.next, { n: Math.min(more, BACKING_MAX - e.power) })}</small></div>
      {e.quiet ? <p className="muted">{say(EX.quiet)}</p> : <>
        <h4>{say(EX.home)}</h4>
        <p className="muted">{say(EX.homeWhy)}</p>
        <ul className="exhome">{shown.map(({ k, o, mine }) => {
          const need = unrestNeed(s, k, p.id), army = unitsAt(s, k).some((u) => u.owner !== p.id);
          return <li key={k}><button className="explace" onClick={() => fly(k)}>{where(k)}</button>
            <small>{o ? <Nation n={o} /> : say(mine ? EX.ours : EX.empty)}{(o || mine > 0) && ' · '}{o ? say(army ? EX.troops : EX.free) : mine > 0 && <><Icon n="city" size={12} /> {mine}</>}</small>
            {o && e.home.includes(k) && <span className="expips" aria-label={`${e.unrest[k] ?? 0}/${need}`}>{Array.from({ length: need }, (_, i) => <i key={i} className={i < (e.unrest[k] ?? 0) ? 'on' : ''} />)}</span>}
            {spots.has(k) ? <Do s={s} p={p} op="home" tile={k} label={EX.back} main /> : o && e.home.includes(k) ? <Do s={s} p={p} op="resist" tile={k} label={EX.resist} /> : null}</li>;
        })}</ul>
        {rows.length > few && <button className="small exwatch" onClick={() => setAll(!all)}>{all ? say(S.less) : say(S.more, { n: rows.length - few })}</button>}
        <p className="muted">{spots.size && s.turn >= e.since + EXILE_MIN ? say(EX.backWhy) : say(EX.backAt, { t: e.since + EXILE_MIN })}</p>
        <h4>{say(EX.abroad)}</h4>
        {foe && <div className="exrow"><Do s={s} p={p} op="voice" label={EX.voice} /><small className="muted">{say(EX.voiceWhy, { o: bare(foe.name) })}</small></div>}
        {host && <div className="exrow"><Do s={s} p={p} op="intel" label={EX.intel} /><small className="muted">{say(EX.intelWhy, { h: bare(host.name) })}</small></div>}
        {hosts.length > 0 && <select value="" aria-label={say(EX.move)} onChange={(x) => go('host', undefined, x.target.value)}><option value="" disabled>{say(EX.move)}</option>{hosts.map((x) => <option key={x.id} value={x.id}>{bare(x.name)} ({relationOf(s, p.id, x.id) > 0 ? '+' : ''}{Math.round(relationOf(s, p.id, x.id))})</option>)}</select>}
      </>}
      <button className="small exwatch" onClick={() => go('watch')}>{say(e.quiet ? EX.again : EX.watch)}</button>
    </div>);
}

function Choice({ s, p }: { s: GameState; p: Player }) {
  const spots = refuges(s, p).slice(0, 4), open = s.phase === 'econ_purchase';
  return (
    <div className="elenacard exile" data-notr>
      <div className="ec-head"><Portrait size={38} /><span className="ec-line"><small><Icon n="capital" size={12} /> {say(EX.fell)}</small><b>{say(EX.how)}</b></span></div>
      {!open && <p className="muted">{say(EX.wait)}</p>}
      <h4>{say(EX.stay)}</h4>
      <p>{say(EX.stayWhy)}</p>
      {spots.length ? <><small className="muted">{say(EX.stayCost, { s: INTERIM.stability, a: INTERIM.approval })}</small>
        <div className="exspots">{spots.map((k) => <button key={k} className="small" disabled={!open} data-why={say(EX.wait)} onClick={() => { go('interim', k); fly(k); }}><Icon n="capital" size={13} /> {where(k)} <em><Icon n="city" size={12} />{ownCities(s, k, p.id)}</em></button>)}</div></>
        : <small className="muted">{say(EX.none)}</small>}
      <h4>{say(EX.go)}</h4>
      <p>{say(EX.goWhy)}</p>
      <button className="small exwatch" disabled={!open} data-why={say(EX.wait)} onClick={() => go('abroad')}>{say(EX.goDo)}</button>
    </div>);
}

/** In the panel of a territory that was the homeland of an exiled government: the way to give it back. */
export function GiveBack({ s, p, tile }: { s: GameState; p: Player; tile: number }) {
  const xs = s.players.filter((x) => x.exile && !x.alive && x.id !== p.id && x.exile.home.includes(tile) && ownCities(s, tile, p.id) > 0);
  if (!p.alive || p.ousted || !xs.length) return null;
  return <div className="section exgive" data-notr>{xs.map((x) => { const no = liberateBlock(s, p, tile, x.id); return (
    <div key={x.id} className="exrow"><button className="small" disabled={!!no} data-why={no ? t(no) : undefined} onClick={() => act({ t: 'liberate', tile, to: x.id })}>{say(EX.give, { x: bare(x.name) })}</button><small className="muted">{say(EX.giveWhy)}</small></div>); })}</div>;
}
