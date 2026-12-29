/** Diplomacy: asking the other people at the table for a timed pause to talk and trade. */
import type { GameState, Player } from '../shared/types';
import { canCallTalks } from '../shared/engine/diplomacy';
import { act } from './net';
import { say, type M } from './guide/say';
import { Icon, Info } from './ui-icons';
import { useLow } from './low';

const T: Record<string, M> = {
  title: ['Negotiation', '협상', 'Переговоры', '谈判'],
  about: ['Pause the game for {n} min to talk and trade. It starts when another player agrees; twice a turn at most.', '게임을 {n}분 멈추고 대화와 거래를 해요. 다른 참가자가 동의하면 시작되고, 한 턴에 두 번까지예요.', 'Пауза на {n} мин для разговоров и сделок. Начнётся, когда согласится другой игрок; не больше двух раз за ход.', '暂停游戏 {n} 分钟进行对话和交易。另一名玩家同意后开始，每回合最多两次。'],
  wait: ['Waiting for another player to agree. The call lapses at the end of the turn.', '다른 참가자의 동의를 기다려요. 턴이 끝나면 요청이 사라져요.', 'Ждём согласия другого игрока. В конце хода просьба снимется.', '等待另一名玩家同意，回合结束时请求自动失效。'],
  asked: ['{x} would like to negotiate.', '{x}의 협상 요청이에요.', '{x} предлагает переговоры.', '{x} 请求谈判。'],
  on: ['Talks are under way. The time left is on top.', '협상 중이에요. 남은 시간은 화면 위에 있어요.', 'Переговоры идут. Оставшееся время — вверху экрана.', '谈判进行中，剩余时间显示在屏幕上方。'],
  spent: ['Both negotiations of this turn are used.', '이번 턴의 협상 두 번을 모두 썼어요.', 'Оба раза за этот ход уже использованы.', '本回合的两次谈判已用完。'],
  call: ['Call negotiation', '협상 요청', 'Предложить переговоры', '发起谈判'],
  agree: ['Agree', '동의', 'Согласиться', '同意'],
  cancel: ['Take the call back', '요청 취소', 'Отозвать просьбу', '撤回请求'],
};

export function Talks({ s, p }: { s: GameState; p: Player }) {
  const low = useLow();
  if (!p.alive || s.phase === 'gameover' || s.turn < 1 || (!s.negotiation && !canCallTalks(s, p.id))) return null;
  const n = s.negotiation, own = n?.requestedBy === p.id, spent = s.negotiationsThisTurn >= 2;
  const text = n?.endsAt ? say(T.on) : own ? say(T.wait) : n ? say(T.asked, { x: s.players.find((x) => x.id === n.requestedBy)?.name ?? '' })
    : spent ? say(T.spent) : say(T.about, { n: Math.round(s.settings.negotiationSeconds / 6) / 10 });
  if (low && !n && !spent) return (
    <div className="section talks brief" data-notr>
      <h3><Icon n="chat" size={14} />{say(T.title)}</h3><Info text={text} />
      <button className="small ug-open" onClick={() => act({ t: 'requestNegotiation' })}>{say(T.call)}</button>
    </div>);
  return (
    <div className="section talks" data-notr>
      <h3><Icon n="chat" size={14} />{say(T.title)}</h3>
      <p className="muted">{text}</p>
      {n?.endsAt ? null : own ? <button onClick={() => act({ t: 'endNegotiation' })}>{say(T.cancel)}</button>
        : (n || !spent) && <button className={n ? 'primary' : ''} onClick={() => act({ t: 'requestNegotiation' })}>{say(n ? T.agree : T.call)}</button>}
    </div>
  );
}
