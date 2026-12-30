// Culture festivals: the way back for nations behind the world's cultural centre (engine/comeback.ts).
import { festivalOf } from '../shared/engine/comeback';
import type { GameState, Player } from '../shared/types';
import { bare, say, type M } from './guide/say';
import { Cost, canAfford, why } from './help';
import { act } from './net';

const T = {
  name: ['Culture festival', '문화 축제', 'Фестиваль культуры', '文化节'],
  about: ['Culture +{g} at once. The first in culture, {n}, has {a}; we have {b}.', '문화 +{g}, 바로 올라요. 1위 {n} {a}, 우리 {b}.', 'Культура +{g} сразу. У лидера ({n}) {a}, у нас {b}.', '文化立即 +{g}。第一名 {n} 为 {a}，我方 {b}。'],
  left: ['{k} more this turn.', '이번 턴 {k}번 더 열 수 있어요.', 'Ещё {k} в этот ход.', '本回合还可举办 {k} 次。'],
} satisfies Record<string, M>;
export function Festival({ s, p, buying }: { s: GameState; p: Player; buying: boolean }) {
  const f = festivalOf(s, p);
  if (!f.top || f.top.id === p.id) return null;
  const poor = !canAfford(f.cost, p.res);
  return (
    <div className="fest" data-notr>
      <b>{say(T.name)}</b>
      <button className={'small' + (poor ? ' cantpay' : '')} disabled={!buying || !!f.block || poor} data-why={why([!buying, 'Only in the purchasing step of the economy phase'], [!!f.block, f.block ?? ''], [poor, 'Not enough money'])} onClick={() => act({ t: 'holdFestival' })}><Cost c={f.cost} have={p.res} /></button>
      <small className="muted">{say(T.about, { g: f.gain, n: bare(f.top.name), a: Math.round(f.top.culture ?? 0), b: Math.round(p.culture ?? 0) })}{f.left > 0 ? ` ${say(T.left, { k: f.left })}` : ''}</small>
    </div>
  );
}
