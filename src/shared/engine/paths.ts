/** Choosing a national path, and what the paths do each turn (see shared/paths.ts). */
import { NEUTRAL_TURNS, PATHS, PATH_FROM, PATH_IDS, TRIBUTE, onPath, type PathId } from '../paths';
import type { GameState, Player } from '../types';
import { fx, nominalGdp } from './finance';
import { activeHumans, check, getPlayer, log, money, nameOf, news, systemChat, unfriendlyOwners } from './helpers';
import { brokePeace } from './leader';
import { milPower } from './victory';
import { deed } from './annals';
import { accordOf, adjustRelation, alliesOf } from './worldrules';

export function choosePath(s: GameState, pid: string, path: PathId) {
  check(s.phase.startsWith('econ_'), 'A national path is chosen in the economic phase');
  check(PATH_IDS.includes(path), 'Unknown path');
  check(s.turn >= PATH_FROM, `A nation can choose its path from turn ${PATH_FROM}`);
  const p = getPlayer(s, pid);
  check(!p.path, 'Your nation has already chosen its path');
  p.path = path; p.pathTurn = s.turn;
  log(s, `🧭 ${p.name} chose its national path: ${PATHS[path].name}.`);
  news(s, { kind: 'path', a: pid, tag: path, tone: 1 });
}

/** Nations under a military power's shadow: less than half its forces, and no ally able to stand up to it. */
export function sphereOf(s: GameState, p: Player): Player[] {
  if (!onPath(p, 'power')) return [];
  const mine = milPower(s, p.id);
  return activeHumans(s).filter((q) => q.id !== p.id && milPower(s, q.id) < mine / 2
    && !alliesOf(s, q.id).some((a) => a !== p.id && milPower(s, a) >= mine / 2));
}

/** Start of each turn: tribute flows to military powers. A nation in two spheres pays the stronger one. */
export function pathTurn(s: GameState) {
  const paid = new Set<string>();
  for (const p of s.players) p.tributePaid = undefined;
  for (const p of activeHumans(s).filter((x) => onPath(x, 'power')).sort((a, b) => milPower(s, b.id) - milPower(s, a.id))) {
    let got = 0;
    for (const q of sphereOf(s, p)) {
      if (paid.has(q.id)) continue;
      paid.add(q.id);
      const due = money(Math.min(q.res.dev, nominalGdp(q) * TRIBUTE));
      if (due <= 0) continue;
      q.res.dev = money(q.res.dev - due); q.tributePaid = due;
      got += due * fx(q, p);
      adjustRelation(s, q.id, p.id, -1, 'tribute');
    }
    p.tribute = money(got);
    p.res.dev = money(p.res.dev + got);
  }
  if (s.turn === PATH_FROM) systemChat(s, '🧭 Your nation can now choose its path: open the Nation tab.', activeHumans(s).filter((p) => !p.isBot && !p.path).map((p) => p.id));
}

/** A currency accord rests on trust: its host may not attack a member, nor a member the host. */
function breakAccord(s: GameState, attacker: string, victim: string) {
  const r = accordOf(s);
  if (r?.target === attacker && r.members?.includes(victim)) {
    s.assembly!.active = s.assembly!.active.filter((x) => x !== r);
    if (s.reserve?.share[attacker]) s.reserve.share[attacker] *= 0.8;   // and the world trusts its money less
    const t = `🏛 ${nameOf(s, attacker)} attacked ${nameOf(s, victim)}, a member of its currency accord: the accord is over.`;
    log(s, t); systemChat(s, t);
  } else if (r?.target === victim && r.members?.includes(attacker)) {
    r.members = r.members.filter((x) => x !== attacker);
    log(s, `🏛 ${nameOf(s, attacker)} attacked ${nameOf(s, victim)} and is out of its currency accord.`);
  }
}

/** Remember who attacked whom: a trading neutral may only strike back. */
export function rememberAttack(s: GameState, attacker: string, victim: string) {
  const v = s.players.find((p) => p.id === victim);
  if (attacker !== victim) deed(s, attacker, 'attacks');
  if (v && !v.isIndependent && attacker !== victim) {
    const a = s.players.find((p) => p.id === attacker);
    // striking right after tearing up a treaty with them is remembered as treachery
    if ((v.attackedBy?.[attacker] ?? -99) < s.turn - 3 && s.treaties?.some((t) => t.ended?.how === 'renounced' && t.ended.by === attacker && s.turn - t.ended.turn <= 3 && t.parties.includes(victim))) deed(s, attacker, 'betrayed');
    if (a) brokePeace(s, a, victim);
    breakAccord(s, attacker, victim);
    (v.attackedBy ??= {})[attacker] = s.turn;
  }
}
export const mayStrike = (s: GameState, p: Player, other: string) => !onPath(p, 'trade') || (p.attackedBy?.[other] ?? -99) >= s.turn - NEUTRAL_TURNS;
export function checkNeutral(s: GameState, pid: string, dest: number) {
  const p = getPlayer(s, pid);
  const who = unfriendlyOwners(s, dest, pid).find((o) => !s.players.find((x) => x.id === o)?.isIndependent && !mayStrike(s, p, o));
  check(!who, `A trading neutral may not attack ${who ? nameOf(s, who) : ''}: they have not attacked you`);
}
