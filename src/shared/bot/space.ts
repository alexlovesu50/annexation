// AI use of space (design §8) and battle support (§6.2). Bots play by the same rules as people:
// they decide from their own fogged view, so satellites are as valuable to them as to a human.
import { ASAT_COST, ASAT_RANGE, LAUNCH_PAD_COST, MAX_SATELLITES, SAT_COST, TEST_LAUNCH_COST } from '../data';
import { TILES, hexDistance, isLand } from '../map';
import { irradiated } from '../engine/blast';
import type { Action, BotStyle, GameState, Player, Res } from '../types';
import { canPay, upkeepOf } from '../engine/helpers';
import { SUPPORT_MAX, supportCandidates } from '../engine/battle';
import { launchChance, leoGround, mastered, nearestTile, nextOrbit, orbitClock, padOf } from '../engine/space';
import { has, techCount } from '../tech';
import { TECH_WIN } from '../engine/victory';
import { PATHS } from '../paths';
import { isTarget, styleOf } from './personality';

/** How keen each personality is on space, and the first turn it looks up. */
const SPACE: Record<BotStyle, { from: number; leo: number; geo: number }> = {
  merchant: { from: 3, leo: 2, geo: 1 },      // information is its weapon
  neutral: { from: 4, leo: 1, geo: 1 },
  opportunist: { from: 4, leo: 2, geo: 0 },   // wants to see who is weak, cheaply
  expansionist: { from: 6, leo: 1, geo: 1 },  // guns first
  dictator: { from: 5, leo: 1, geo: 1 },
};

/** A nation far ahead in science needs its own satellite up there to win by it. */
const wants = (p: Player) => { const w = SPACE[styleOf(p)]; return techCount(p) >= TECH_WIN - 8 && (!p.path || PATHS[p.path].roads.includes('science')) ? { ...w, geo: Math.max(1, w.geo) } : w; };

/** Spend only with a small reserve left. */
const spare = (s: GameState, p: Player, cost: Partial<Res>) =>
  canPay(p, cost);

/** The rival worth watching: a nation it wants to attack, else the biggest other nation. */
function rivalCapital(s: GameState, p: Player): number | null {
  const others = s.players.filter((o) => o.id !== p.id && o.alive && !o.isIndependent && o.capitalTile !== null);
  const cities = (id: string) => s.tiles.reduce((a, t) => a + (t.cities[id] ?? 0), 0);
  const pick = others.filter((o) => isTarget(s, p, o.id)).sort((a, b) => cities(b.id) - cities(a.id))[0]
    ?? others.sort((a, b) => cities(b.id) - cities(a.id))[0];
  if (!pick) return null;
  const t = pick.capitalTile!;
  return Math.abs(78 - TILES[t].y / 6) <= 70 ? t : null;
}

/** What the bot is saving for in space, if anything (it then holds back iron and oil from units). */
export function spaceGoal(s: GameState, p: Player): Partial<Res> | null {
  const want = wants(p);
  if (s.turn < want.from) return null;
  if (!has(p, 'rocketry')) return null;
  if (padOf(s, p) === null) return LAUNCH_PAD_COST;
  if (!mastered(p, 'leo')) return TEST_LAUNCH_COST.leo;
  const mine = (s.satellites ?? []).filter((x) => x.owner === p.id);
  if (mine.length >= MAX_SATELLITES) return null;
  if (mine.filter((x) => x.kind === 'geo').length < want.geo) return SAT_COST.geo;
  if (mine.filter((x) => x.kind === 'leo').length < want.leo) return SAT_COST.leo;
  return null;
}


/** Purchase-phase space step, or null if nothing is worth doing now. */
export function spaceAction(s: GameState, p: Player): Action | null {
  const want = wants(p);
  if (s.turn < want.from) return null;
  if (!has(p, 'rocketry')) return null;
  const pad = padOf(s, p);
  if (pad === null) {
    // at the capital if it still has our cities, else in our biggest city territory
    const mine = (i: number) => (s.tiles[i]?.cities[p.id] ?? 0);
    const site = p.capitalTile !== null && mine(p.capitalTile) > 0 ? p.capitalTile
      : s.tiles.map((_, i) => i).filter((i) => isLand(i) && mine(i) > 0).sort((x, y) => mine(y) - mine(x))[0];
    return site !== undefined && site !== null && !irradiated(s, site) && spare(s, p, LAUNCH_PAD_COST) ? { t: 'buildLaunchPad', tile: site } : null;
  }
  // test flights: toward low orbit first, then up to geostationary if it wants a watcher there; never in a storm
  const next = nextOrbit(p);
  const wantUp = next === 'leo' || (next !== null && want.geo > 0 && s.turn >= want.from + 4);
  if (next && wantUp && s.weather?.[pad] !== 'storm' && p.space?.testTurn !== s.turn && spare(s, p, TEST_LAUNCH_COST[next])) return { t: 'testLaunch', orbit: next };
  if (!mastered(p, 'leo')) return null;
  const mine = (s.satellites ?? []).filter((x) => x.owner === p.id);
  // shoot down an enemy's low-orbit satellite passing over us
  const clock = orbitClock(s);
  const homes = s.tiles.map((t, i) => ((t.cities[p.id] ?? 0) > 0 ? i : -1)).filter((i) => i >= 0);
  if (!p.ousted && spare(s, p, ASAT_COST)) for (const x of s.satellites ?? []) {
    if (x.owner === p.id || x.kind !== 'leo' || !isTarget(s, p, x.owner)) continue;
    const g = nearestTile(leoGround(x, clock)).tile;
    const from = homes.find((h) => hexDistance(h, g) <= ASAT_RANGE);
    if (from !== undefined) return { t: 'launchAsat', satId: x.id, from };
  }
  // keep the geostationary eye on the rival
  const rival = rivalCapital(s, p);
  const geo = mine.filter((x) => x.kind === 'geo');
  if (rival !== null) for (const x of geo) if (x.tile !== rival && x.aimedTurn !== s.turn) return { t: 'aimSatellite', satId: x.id, tile: rival };
  if (mine.length >= MAX_SATELLITES) return null;
  if (rival !== null && mastered(p, 'geo') && launchChance(s, p, 'geo') >= 0.55 && geo.length < want.geo && spare(s, p, SAT_COST.geo)) return { t: 'launchSatellite', kind: 'geo', tile: rival };
  // a low-orbit satellite that keeps getting shot down is not worth relaunching every turn
  const recent = s.log.slice(-200).some((l) => new RegExp(`^\\[T(${s.turn}|${s.turn - 1}|${s.turn - 2})\\] ${p.name} launched a low-orbit`).test(l));
  if (!recent && launchChance(s, p, 'leo') >= 0.55 && mine.filter((x) => x.kind === 'leo').length < want.leo && spare(s, p, SAT_COST.leo)) return { t: 'launchSatellite', kind: 'leo', tile: rival ?? p.capitalTile ?? 0 };
  return null;
}

const cityCount = (s: GameState, id: string) => s.tiles.reduce((a, t) => a + (t.cities[id] ?? 0), 0);

/** Combat-phase step: lend artillery or aircraft to whoever is fighting a nation this bot wants beaten. */
export function supportAction(s: GameState, p: Player): Action | null {
  for (const b of s.battles) {
    if ((b.support ?? []).some((x) => x.by === p.id)) continue; // one decision per battle
    const cands = supportCandidates(s, b, p.id);
    if (!cands.length) continue;
    const hateA = isTarget(s, p, b.attacker), hateD = isTarget(s, p, b.defender);
    if (!hateA && !hateD) continue; // no stake
    let side: 'A' | 'D';
    if (hateA !== hateD) side = hateA ? 'D' : 'A';
    else {
      // both are rivals: keep the balance of power, help whoever fights the bigger nation (a merchant stays out)
      if (styleOf(p) === 'merchant') continue;
      const ca = cityCount(s, b.attacker), cd = cityCount(s, b.defender);
      if (Math.abs(ca - cd) < Math.max(4, 0.2 * Math.max(ca, cd))) continue;
      side = ca > cd ? 'D' : 'A';
    }
    // keep the guns at home if our own border is under attack
    if (s.battles.some((x) => x.stage !== 'done' && x.defender === p.id)) continue;
    const ids = cands.sort((a, c) => (a.type === 'artillery' ? 0 : 1) - (c.type === 'artillery' ? 0 : 1)).slice(0, Math.min(2, SUPPORT_MAX)).map((u) => u.id);
    return { t: 'wegoSupport', battleId: b.id, unitIds: ids, side };
  }
  return null;
}
