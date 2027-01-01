// Wars on the map: a bubble for the battles being fought, open to everyone (those just over stand on the map: BattlePins).
import { useEffect, useRef, useState } from 'react';
import type { Battle, GameState } from '../shared/types';
import { MAX_ROUNDS } from '../shared/wego/sim';
import { TILES } from '../shared/map';
import { Icon } from './ui-icons';
import { placeParts } from './i18n';
import { say, type M } from './guide/say';
import { useBack } from './back';

export const WAR = {
  yours: ['Your orders', '내 명령 차례', 'Ваш приказ', '等你下令'], round: ['Round {a}/{b}', '{a}/{b}라운드', 'Раунд {a}/{b}', '第 {a}/{b} 轮'],
  soon: ['After the moves', '이동이 끝나면 시작', 'После ходов', '移动结束后开始'],
  peace: ['Peace talks', '평화 협상 중', 'Переговоры', '和谈中'], setup: ['Deploying', '배치 중', 'Расстановка', '部署中'], fight: ['Fighting', '교전 중', 'Идёт бой', '交战中'],
  watch: ['See the battle here', '여기서 벌어지는 전투 보기', 'Смотреть бой здесь', '查看这里的战斗'],
  many: ['{n} battles', '전투 {n}곳', 'Боёв: {n}', '{n} 场战斗'], now: ['Being fought now', '진행 중인 전투', 'Идут сейчас', '正在进行'], past: ['Watch again', '다시 보기', 'Смотреть снова', '重看战斗'],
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
  if (b.stage === 'peace') return s.phase !== 'mil_move' && !b.peaceVotes.includes(me);
  if (b.stage === 'setup') return sides.some((o) => !b.setupDone.includes(o));
  if (b.wego) return sides.some((o) => !b.wegoReady?.includes(o) && !b.wegoAuto?.includes(o));
  return sides.includes(b.turn === 'A' ? b.attacker : b.defender);
}
const state = (s: GameState, b: Battle, me: string) => (mineToDo(s, b, me) ? say(WAR.yours) : b.wego && b.stage === 'fight' ? say(WAR.round, { a: Math.min(b.wego.round, MAX_ROUNDS), b: MAX_ROUNDS }) : say(b.stage === 'peace' ? (s.phase === 'mil_move' ? WAR.soon : WAR.peace) : b.stage === 'setup' ? WAR.setup : WAR.fight));

const Sides = ({ s, a, d }: { s: GameState; a: string; d: string }) => (
  <span className="war-sides"><i style={{ background: who(s, a)?.color }} /><b>{who(s, a)?.name}</b><em>vs</em><i style={{ background: who(s, d)?.color }} /><b>{who(s, d)?.name}</b></span>);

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
  if (!live.length) return null;
  const b = live[0];
  return (
    <div className="warbar" ref={box} data-notr>
      <div className="war-pills">
        <button className={'war-pill' + (mine(b) === 0 ? ' mine' : '')} aria-expanded={live.length > 1 ? list : undefined} onClick={() => (live.length > 1 ? setList(!list) : onOpen(b.id))}>
          <Icon n="battle" size={15} />
          <span className="war-dots" aria-hidden><i style={{ background: who(s, b.attacker)?.color }} /><i style={{ background: who(s, b.defender)?.color }} /></span>
          <b>{live.length > 1 ? say(WAR.many, { n: live.length }) : place(b.tile)}</b><small>{state(s, b, me)}</small><span className="arrow" aria-hidden>{live.length > 1 ? '▾' : '›'}</span>
        </button>
      </div>
      {list && <div className="war-list">
        <h4>{say(WAR.now)}</h4>
        {live.map((x) => (
          <button key={x.id} className={'war-row' + (mine(x) === 0 ? ' mine' : '')} onClick={() => { setList(false); onOpen(x.id); }}>
            <span className="war-ic" aria-hidden><Icon n={x.domain} size={15} /></span>
            <span className="war-txt"><Sides s={s} a={x.attacker} d={x.defender} /><small>{place(x.tile)} · {state(s, x, me)}</small></span>
          </button>))}
      </div>}
    </div>
  );
}
