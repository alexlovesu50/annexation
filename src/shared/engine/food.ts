// Food security: cities eat grain every turn. Crowded territories (many cities packed together) eat
// more per city, so a dense, farmland-poor nation must import grain through trade. A strategic reserve
// of a few turns' food keeps people calm; running out means hunger, unrest and lost output.
import type { GameState, Player } from '../types';
import { log, money, systemChat } from './helpers';
import { nominalGdp, steady } from './finance';

/** Grain a nation's people eat a turn: per territory, n cities eat n·(0.16 + 0.04·n). */
export function foodNeed(s: GameState, pid: string) {
  let need = 0;
  for (const ts of s.tiles) {
    const n = ts.cities[pid] ?? 0;
    if (n > 0) need += n * (0.16 + 0.04 * n);
  }
  return Math.ceil(need);
}
/** Turns of food a nation wants in store to feel secure. */
export const RESERVE_TURNS = 3;
export const foodReserveTarget = (s: GameState, pid: string) => foodNeed(s, pid) * RESERVE_TURNS;

export type FoodStatus = 'secure' | 'low' | 'hunger';
export function foodStatus(s: GameState, p: Player): FoodStatus {
  if (p.hunger) return 'hunger';
  return p.res.grain < foodReserveTarget(s, p.id) ? 'low' : 'secure';
}

/** Feed every nation (start of the economic phase, after income). */
export function feedNations(s: GameState) {
  for (const p of s.players) {
    if (!p.alive || p.isIndependent) continue;
    const need = foodNeed(s, p.id);
    p.hunger = undefined;
    if (!need) continue;
    if (p.res.grain >= need) {
      p.res.grain -= need;
      // a thin reserve makes people anxious
      if (p.res.grain < need * RESERVE_TURNS) steady(p, -1, 'food');
      continue;
    }
    const short = need - p.res.grain;
    p.res.grain = 0;
    p.hunger = short;
    const frac = short / need;
    const gap = Math.ceil(short * 10 - 1e-6) / 10;   // as it is told
    const lost = money(Math.min(p.res.dev, nominalGdp(p)) * 0.3 * frac);
    p.res.dev = money(p.res.dev - lost);
    steady(p, -Math.round(3 + 12 * frac), 'hunger');
    log(s, `🌾 Food shortage in ${p.name}: ${gap} grain short of ${need}. Output fell by ${lost} and unrest grew. Import grain or farm more.`);
    systemChat(s, `🌾 Food shortage: ${gap} grain short of the ${need} your people eat.`, [p.id]);
  }
}
