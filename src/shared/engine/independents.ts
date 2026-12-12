// Independent nations (optional rule), Manual 6.4.0 §VIII.
import { TILES, isLand } from '../map';
import { pick } from '../rng';
import type { GameState } from '../types';
import { cityOwners, domainOf, getPlayer, log, nameOf, unitsAt } from './helpers';
import { createOrJoinBattle } from './battle';

/** Independents move last: attack an adjacent hostile tile that has fewer units than a bordering tile of theirs. */
export function independentsAct(s: GameState) {
  for (const ind of s.players.filter((p) => p.isIndependent && p.alive)) {
    const myTiles = new Set<number>();
    for (const u of Object.values(s.units)) if (u.owner === ind.id && isLand(u.tile)) myTiles.add(u.tile);
    const options: { from: number; to: number }[] = [];
    for (const from of myTiles) {
      const mine = unitsAt(s, from, ind.id).filter((u) => domainOf(u.type) === 'land' && !u.battle);
      if (!mine.length) continue;
      for (const to of TILES[from].neighbors) {
        if (!isLand(to)) continue;
        const owners = new Set([...cityOwners(s, to), ...unitsAt(s, to).map((u) => u.owner)]);
        owners.delete(ind.id);
        const hostile = [...owners].filter((o) => ind.allegiance?.[o] === 'hostile');
        if (!hostile.length) continue;
        if (unitsAt(s, to).filter((u) => u.owner !== ind.id).length < mine.length) options.push({ from, to });
      }
    }
    if (!options.length) continue;
    const { from, to } = pick(s, options);
    const movers = unitsAt(s, from, ind.id).filter((u) => domainOf(u.type) === 'land' && !u.battle);
    for (const u of movers) { u.tile = to; u.enteredFrom = from; }
    log(s, `${ind.name} attacks ${TILES[to].name}!`);
    const enemies = [...new Set(unitsAt(s, to).map((u) => u.owner))].filter((o) => o !== ind.id);
    if (enemies.length) createOrJoinBattle(s, ind.id, to, enemies, movers, { mountain: false, paratrooper: false });
  }
}

/** Gifts of 3+ units in a turn win an independent's alliance (highest bidder) if it borders a hostile player. */
export function resolveIndependentGifts(s: GameState) {
  for (const ind of s.players.filter((p) => p.isIndependent && p.alive)) {
    const gifts = Object.entries(ind.indepGifts ?? {}).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]);
    ind.indepGifts = {};
    if (!gifts.length || ind.indepHome === undefined) continue;
    const near = new Set<string>();
    for (const n of TILES[ind.indepHome].neighbors) for (const o of [...cityOwners(s, n), ...unitsAt(s, n).map((u) => u.owner)]) near.add(o);
    const bordersHostile = [...near].some((o) => ind.allegiance?.[o] === 'hostile');
    if (!bordersHostile) continue;
    const [winner] = gifts[0];
    if (gifts[1] && gifts[1][1] === gifts[0][1]) continue; // tie: nobody wins
    ind.allegiance![winner] = 'allied';
    log(s, `${ind.name} allies with ${nameOf(s, winner)}.`);
    void getPlayer;
  }
}
