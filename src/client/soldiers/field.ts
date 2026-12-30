// What the battle (shared/wego) tells a squad: from a unit and the moment of the replay to the orders of fsm.ts.
import { Cover, type Battlefield } from '../../shared/battlefield';
import { cellIdx, type WBattle, type WUnit } from '../../shared/wego/sim';
import { frameOf, paceOf } from '../../shared/wego/view';
import type { Drive } from './fsm';

/** How high what they lie behind is, in heights of a man: the bank of each level of digging, or what the ground offers. */
const BANK = [0, 0.27, 0.42, 0.52], NATURAL: Record<number, number> = { [Cover.Urban]: 0.5, [Cover.Rock]: 0.42, [Cover.Forest]: 0.3 };
/** Men on their feet for each strength of a unit. */
export const menOf = (str: number) => [0, 2, 3, 4][Math.max(0, Math.min(3, Math.ceil(str)))];

export function driveOf(w: WBattle, f: Battlefield, u: WUnit, t: number, playing: boolean, at: { x: number; z: number; facing: number }): Drive {
  const { str, state } = frameOf(w, u, t, playing), pace = playing ? paceOf(w, u, t) : null;
  const move = !pace ? 'hold' : pace === 'charge' ? 'charge' : pace === 'fast' || state === 'routed' ? 'run' : pace === 'careful' ? 'creep' : 'march';
  return {
    x: at.x, z: at.z, heading: ((at.facing - 90) * Math.PI) / 180, move, pinned: state === 'pinned', men: state === 'dead' ? 0 : menOf(str), dug: u.dug > 0,
    cover: move !== 'hold' ? 0 : u.dug > 0 ? BANK[Math.min(3, u.dug)] : NATURAL[f.cover[cellIdx(f, u.x, u.y)]] ?? 0,
  };
}
