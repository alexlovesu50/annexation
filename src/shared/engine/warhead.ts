// Nuclear tests: a first device is a building-sized machine. Only repeated tests make a warhead a missile can carry.
import { NUKE_TEST_ANGER, NUKE_TEST_COST, WARHEAD_TESTS } from '../data';
import { TILES, isLand } from '../map';
import { has } from '../tech';
import type { GameState, MissileKind, Player } from '../types';
import { check, getPlayer, log, news, pay, soleCityOwner, systemChat } from './helpers';
import { rand } from '../rng';
import { adjustRelation, inForce } from './worldrules';

export const warheadOf = (p: Player) => p.warhead ?? { tests: 0, ok: 0 };
export const warheadReady = (p: Player, kind: MissileKind) => warheadOf(p).ok >= WARHEAD_TESTS[kind];

/** Chance the next test works: every test teaches something, a success more than a fizzle, and physics helps. */
export function testChance(p: Player) {
  const w = warheadOf(p);
  return Math.min(0.95, 0.65 + w.ok * 0.07 + (w.tests - w.ok) * 0.03 + (has(p, 'computing') ? 0.04 : 0) + (has(p, 'nuclear_power') ? 0.04 : 0));
}

/** Where the shaft is dug: a territory that is all the nation's own, away from the capital, with the fewest people. */
export function testSite(s: GameState, p: Player): number | null {
  let best: number | null = null, low = Infinity;
  for (let t = 0; t < s.tiles.length; t++) {
    if (!isLand(t) || soleCityOwner(s, t) !== p.id) continue;
    const v = (s.tiles[t].cities[p.id] ?? 0) + (t === p.capitalTile ? 100 : 0) - (TILES[t].desolate ? 0.5 : 0);
    if (v < low) { low = v; best = t; }
  }
  return best;
}

export function testNuke(s: GameState, pid: string) {
  check(s.phase === 'econ_purchase', 'Nuclear tests happen in the purchase phase');
  const p = getPlayer(s, pid);
  check(p.hasEnrichTech, 'Requires Enrichment Technology');
  check(!inForce(s, 'nuclear_test_ban'), 'The Non-Proliferation Treaty forbids nuclear tests');
  check(!warheadReady(p, 'ICBM'), 'Your warheads need no more tests');
  check(warheadOf(p).turn !== s.turn, 'One nuclear test a turn');
  const site = testSite(s, p);
  if (site === null) return check(false, 'A test needs a territory where only you have cities');
  pay(p, NUKE_TEST_COST, 'a nuclear test');
  const worked = rand(s) < testChance(p);
  const w = (p.warhead = { ...warheadOf(p), turn: s.turn, site });
  w.tests++;
  if (worked) w.ok++;
  // an underground blast shows on every seismograph on earth
  for (const o of s.players) if (!o.isIndependent && o.alive && o.id !== pid) adjustRelation(s, o.id, pid, -NUKE_TEST_ANGER, 'nuclear');
  const said = worked ? `☢ ${p.name} carried out a nuclear test in ${TILES[site].name}. It worked.` : `☢ ${p.name} carried out a nuclear test in ${TILES[site].name}. It fizzled.`;
  log(s, said); systemChat(s, said, null, site);
  news(s, { kind: 'nuke_test', a: pid, tone: -1, tile: site, n: w.ok, tag: worked ? 'ok' : 'fail' });
  const fits = worked ? (Object.keys(WARHEAD_TESTS) as MissileKind[]).filter((k) => w.ok === WARHEAD_TESTS[k]) : [];
  if (fits.length) {
    const done = `☢ ${p.name} now has a nuclear warhead that fits: ${fits.join(', ')}.`;
    log(s, done); systemChat(s, done);
  }
}

/** Games begun before tests existed: nations that already hold nuclear weapons have proven their warheads. */
export function grantOldWarheads(s: GameState) {
  for (const p of s.players) p.warhead ??= Object.values(s.nukes ?? {}).some((n) => n.owner === p.id) ? { tests: WARHEAD_TESTS.ICBM, ok: WARHEAD_TESTS.ICBM } : { tests: 0, ok: 0 };
}
