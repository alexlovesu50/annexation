// Wars on the map: a bubble for the battles being fought, open to everyone, and the films of those that are over.
import { useEffect, useRef, useState } from 'react';
import type { Battle, FilmCard, GameState } from '../shared/types';
import { MAX_ROUNDS } from '../shared/wego/sim';
import { TILES } from '../shared/map';
import { Icon } from './ui-icons';
import { placeParts } from './i18n';
import { say, type M } from './guide/say';
import { useBack } from './back';

export const WAR = {
  yours: ['Your orders', '내 명령 차례', 'Ваш приказ', '等你下令'], round: ['Round {a}/{b}', '{a}/{b}라운드', 'Раунд {a}/{b}', '第 {a}/{b} 轮'],
  peace: ['Peace talks', '평화 협상 중', 'Переговоры', '和谈中'], setup: ['Deploying', '배치 중', 'Расстановка', '部署中'], fight: ['Fighting', '교전 중', 'Идёт бой', '交战中'],
  watch: ['See the battle here', '여기서 벌어지는 전투 보기', 'Смотреть бой здесь', '查看这里的战斗'],
  many: ['{n} battles', '전투 {n}곳', 'Боёв: {n}', '{n} 场战斗'], now: ['Being fought now', '진행 중인 전투', 'Идут сейчас', '正在进行'], past: ['Watch again', '다시 보기', 'Смотреть снова', '重看战斗'],
  won: ['{a} won', '{a} 승리', 'Победа: {a}', '{a}获胜'], turn: ['turn {n}', '{n}턴', 'ход {n}', '第 {n} 回合'], unfinished: ['not decided', '승부 안 남', 'без исхода', '未分胜负'],
  record: ['Battles so far', '전투 기록', 'Прошедшие бои', '战斗记录'], recordWhy: ['The last twelve battles of every nation, round by round.', '모든 나라의 최근 전투 12개를 라운드별로 다시 볼 수 있어요.', 'Последние двенадцать боёв всех стран, раунд за раундом.', '可逐轮重看各国最近的十二场战斗。'],
} satisfies Record<string, M>;

export const openFilm = (id: string) => window.dispatchEvent(new CustomEvent('annex:film', { detail: id }));
const who = (s: GameState, id: string) => s.players.find((p) => p.id === id);
const actor = (b: Battle, o: string) => b.controller?.[o] ?? o;
const place = (t: number) => { const p = placeParts(TILES[t].name); return p.sub ?? p.main; };

/** Whether this battle is waiting for `me`. */
function mineToDo(s: GameState, b: Battle, me: string) {
  if (who(s, me)?.ousted) return false;
  const sides = [b.attacker, b.defender].filter((o) => actor(b, o) === me);
  if (!sides.length) return false;
  if (b.stage === 'peace') return !b.peaceVotes.includes(me);
  if (b.stage === 'setup') return sides.some((o) => !b.setupDone.includes(o));
  if (b.wego) return sides.some((o) => !b.wegoReady?.includes(o) && !b.wegoAuto?.includes(o));
  return sides.includes(b.turn === 'A' ? b.attacker : b.defender);
}
const state = (s: GameState, b: Battle, me: string) => (mineToDo(s, b, me) ? say(WAR.yours) : b.wego && b.stage === 'fight' ? say(WAR.round, { a: Math.min(b.wego.round, MAX_ROUNDS), b: MAX_ROUNDS }) : say(b.stage === 'peace' ? WAR.peace : b.stage === 'setup' ? WAR.setup : WAR.fight));

const Sides = ({ s, a, d }: { s: GameState; a: string; d: string }) => (
  <span className="war-sides"><i style={{ background: who(s, a)?.color }} /><b>{who(s, a)?.name}</b><em>vs</em><i style={{ background: who(s, d)?.color }} /><b>{who(s, d)?.name}</b></span>);

/** One film in a list: who fought whom, where and when, and who won. */
export function FilmRow({ s, f, onOpen }: { s: GameState; f: FilmCard; onOpen?: () => void }) {
  return (
    <button className="war-row" data-notr onClick={() => { onOpen?.(); openFilm(f.id); }}>
      <span className="war-ic past" aria-hidden>⟲</span>
      <span className="war-txt"><Sides s={s} a={f.attacker} d={f.defender} />
        <small>{place(f.tile)} · {say(WAR.turn, { n: f.turn })} · {f.winner ? say(WAR.won, { a: who(s, f.winner)?.name ?? '' }) : say(WAR.unfinished)}</small></span>
    </button>);
}

export function WarBar({ s, me, onOpen }: { s: GameState; me: string; onOpen: (battle: string) => void }) {
  const [list, setList] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useBack(list, () => setList(false));
  useEffect(() => {
    if (!list) return;
    const off = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setList(false); };
    window.addEventListener('pointerdown', off, true);
    return () => window.removeEventListener('pointerdown', off, true);
  }, [list]);
  const mine = (b: Battle) => (mineToDo(s, b, me) ? 0 : [b.attacker, b.defender].some((o) => actor(b, o) === me) ? 1 : 2);
  const live = s.battles.filter((b) => b.stage !== 'done').sort((a, b) => mine(a) - mine(b));
  // a film stays at hand for the turn it was made and the next one; older ones are under Military
  const past = (s.films ?? []).filter((f) => f.turn >= s.turn - 1 && !live.some((b) => b.id === f.battle)).reverse();
  if (!live.length && !past.length) return null;
  const b = live[0];
  return (
    <div className="warbar" ref={box} data-notr>
      <div className="war-pills">
        {b && <button className={'war-pill' + (mine(b) === 0 ? ' mine' : '')} aria-expanded={live.length > 1 ? list : undefined} onClick={() => (live.length > 1 ? setList(!list) : onOpen(b.id))}>
          <Icon n="battle" size={15} />
          <span className="war-dots" aria-hidden><i style={{ background: who(s, b.attacker)?.color }} /><i style={{ background: who(s, b.defender)?.color }} /></span>
          <b>{live.length > 1 ? say(WAR.many, { n: live.length }) : place(b.tile)}</b><small>{state(s, b, me)}</small><span className="arrow" aria-hidden>{live.length > 1 ? '▾' : '›'}</span>
        </button>}
        {past.length > 0 && <button className="war-pill past" aria-expanded={list} aria-label={say(WAR.past)} onClick={() => setList(!list)}><span aria-hidden>⟲</span>{!b && <b>{say(WAR.past)}</b>}<small>{past.length}</small></button>}
      </div>
      {list && <div className="war-list">
        {live.length > 0 && <h4>{say(WAR.now)}</h4>}
        {live.map((x) => (
          <button key={x.id} className={'war-row' + (mine(x) === 0 ? ' mine' : '')} onClick={() => { setList(false); onOpen(x.id); }}>
            <span className="war-ic" aria-hidden><Icon n={x.domain} size={15} /></span>
            <span className="war-txt"><Sides s={s} a={x.attacker} d={x.defender} /><small>{place(x.tile)} · {state(s, x, me)}</small></span>
          </button>))}
        {past.length > 0 && <h4>{say(WAR.past)}</h4>}
        {past.map((f) => <FilmRow key={f.id} s={s} f={f} onOpen={() => setList(false)} />)}
      </div>}
    </div>
  );
}

/** Every battle that can still be watched, under Military. */
export function WarRecord({ s }: { s: GameState }) {
  const all = (s.films ?? []).filter((f) => f.winner).reverse();
  if (!all.length) return null;
  return (
    <div className="section warrecord"><h3 data-notr><Icon n="battle" size={14} />{say(WAR.record)}</h3>
      <small className="muted" data-notr>{say(WAR.recordWhy)}</small>
      {all.map((f) => <FilmRow key={f.id} s={s} f={f} />)}
    </div>);
}
