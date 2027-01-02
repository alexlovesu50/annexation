import { say, type M } from './guide/say';

const TAKES: M = ['{a} wins', '{a} 승리', 'Победа: {a}', '{a}获胜'];

/** How a battle ended, all in one place: won or lost for who fought it, then who took it and why. */
export function Outcome({ won, by, reason }: { /** null: only watching */ won: boolean | null; by: string; reason?: string }) {
  const takes = say(TAKES, { a: by });
  return (
    <div className={'wego-over' + (won === null ? '' : won ? ' win' : ' lose')} role="status">
      {won === null ? <b data-notr>{takes}</b> : <><strong>{won ? 'VICTORY' : 'DEFEAT'}</strong><b data-notr>{takes}</b></>}
      {reason && <span>{reason}</span>}
    </div>
  );
}
