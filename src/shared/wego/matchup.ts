// What each unit can do to each other one, worked out from the very formulas the battle uses (sim.ts), so the guide
// can never disagree with a fight. Health is shown as in battle: 100 for a fresh unit, 33 lost with each strength step.
import { UNITS } from '../data';
import type { UnitType } from '../types';
import { AIR_STRIKE, WSTAT, type WStat } from './stats';
import { DC_PEN, ROUND_S, STEP_S, aim, depthCharge, pierce, strikeShots } from './sim';

/** Typical protection of a unit on land (woods, houses, a little digging); there is none at sea. */
export const TYPICAL_COVER = 0.5;
const STEP_HP = 100 / 3;
const domain = (t: UnitType) => UNITS[t].domain;

/** The distance a weapon is judged at: half its range, within reach of its heavy (anti-tank, torpedo) weapon. */
const fightRange = (st: WStat, dc: boolean) => { const w = st.weapon!; return dc ? 1400 : Math.min(w.range / 2, w.atRange ?? Infinity); };

/** Health \`a\` takes off \`b\` in one round (15 minutes), on average: from the front, and from the side or behind.
 *  Against aircraft it is the chance, in percent, to shoot one down each time it attacks. Null: the two never meet that way. */
export function damage(a: UnitType, b: UnitType): { front: number; flank: number } | null {
  const both = (x: number) => ({ front: x, flank: x });
  const sa = WSTAT[a], sb = WSTAT[b], cap = (x: number) => Math.min(100, Math.round(x));
  if (domain(b) === 'air') {
    if (domain(a) === 'air') return both(a === 'fighter' ? 57 : 0);   // two exchanges between evenly matched flights (airdefense.ts dogfight)
    return both(sa?.aa ? cap(sa.aa.pk * 100) : 0);
  }
  if (!sb) return null;
  const sea = !!sb.naval;
  if (domain(a) === 'air') {
    const x = AIR_STRIKE[a]!;
    if (sb.sub && a === 'bomber') return both(0);
    const cov = sea ? 1 : 1 - TYPICAL_COVER * 0.5;
    const sorties = sea ? 3 : 1;
    return both(cap(sorties * strikeShots(a, sea) * x.acc * sb.size * cov * pierce(sb.armour[2], sea ? x.shipPen : x.pen, x.soft) * STEP_HP));
  }
  if (!sa) return null;
  if (sea !== !!sa.naval && !(a === 'battleship' && !sea)) return null;       // ships and troops do not meet, but battleships shell the shore
  if (sa.indirect && (!sa.weapon || !sea)) {
    const near = 0.75;   // shells land within a quarter of the blast radius of the target
    return both(cap((0.25 + 0.5 * near) * (0.5 + 0.5 * sb.size) * (1 - TYPICAL_COVER * 0.6) * pierce(sb.armour[2], 60, 0.85) * STEP_HP));
  }
  const w = sa.weapon;
  if (!w || (sb.sub && !sa.asw)) return both(0);
  const dc = !!sb.sub, r = fightRange(sa, dc);
  const volleys = ROUND_S / (Math.ceil(w.rof / STEP_S) * STEP_S);
  const hit = aim(w, r, sb.size) * (sea ? 1 : 1 - TYPICAL_COVER * 0.7) * (dc ? depthCharge(r) : 1);
  const hp = (armour: number) => cap(volleys * Math.min(1, hit) * pierce(armour, dc ? DC_PEN : w.pen, w.soft) * STEP_HP);
  return { front: hp(sb.armour[0]), flank: hp(sb.armour[1]) };
}

/** What a number means at a glance. */
export type Grade = 'strong' | 'fair' | 'weak' | 'none';
export const grade = (x: number): Grade => (x >= 50 ? 'strong' : x >= 20 ? 'fair' : x > 0 ? 'weak' : 'none');
