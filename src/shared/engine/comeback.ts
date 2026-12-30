// The way back for nations that are behind. Money, also borrowed money, can close a gap before the leader's count is full:
// research can be hurried (finance.ts), culture festivals catch up with the world's cultural centre, and a nation that
// lent a rival money can throw its bonds on the market.
import type { GameState, Player } from '../types';
import { bondHoldings, capitalFlow, finOf, heldRatio, nominalGdp } from './finance';
import { activeHumans, check, getPlayer, log, money, news, pay } from './helpers';
import { adjustRelation } from './worldrules';

const inPurchase = (s: GameState) => check(s.phase === 'econ_purchase', 'Only in the purchasing step of the economy phase');

// ---------- culture festivals ----------
export const FESTIVALS_PER_TURN = 3;
const FEST_PART = 0.04, FEST_LEAST = 6, FEST_PRICE = 1.2, FEST_STEP = 0.5;
/** The nation with the most culture (undefined while nobody has any). */
export const cultureLeader = (s: GameState) => activeHumans(s).filter((x) => (x.culture ?? 0) > 0).sort((a, b) => (b.culture ?? 0) - (a.culture ?? 0))[0] as Player | undefined;
const heldNow = (s: GameState, p: Player) => (p.festivals?.turn === s.turn ? p.festivals.n : 0);
/** The next festival: what it brings and costs. It brings part of what the leader has, and each more in a turn is dearer. */
export function festivalOf(s: GameState, p: Player) {
  const top = cultureLeader(s), n = heldNow(s, p), gain = Math.max(FEST_LEAST, Math.round((top?.culture ?? 0) * FEST_PART));
  const block = !top || top.id === p.id ? 'Only for nations behind the first in culture' : n >= FESTIVALS_PER_TURN ? `At most ${FESTIVALS_PER_TURN} festivals a turn` : null;
  return { top, held: n, left: FESTIVALS_PER_TURN - n, gain, cost: { dev: Math.ceil(gain * FEST_PRICE * (1 + FEST_STEP * n)) }, block };
}
export function holdFestival(s: GameState, pid: string) {
  inPurchase(s);
  const p = getPlayer(s, pid), f = festivalOf(s, p);
  check(!f.block, f.block ?? '');
  pay(p, f.cost, 'a culture festival');
  p.festivals = { turn: s.turn, n: f.held + 1 };
  p.culture = (p.culture ?? 0) + f.gain;
  log(s, `🎪 ${p.name} held a culture festival (culture +${f.gain}).`);
}

// ---------- selling off a rival's bonds ----------
export const DUMP_SHUN = 6;        // turns the seller buys no more of them
const DUMP_PRICE = 0.9;
/** What selling all of a nation's bonds would bring, and how hard it hits the issuer (0 to 1). */
export function dumpOf(s: GameState, p: Player, nation: string) {
  const mine = bondHoldings(s, p.id).filter((h) => h.issuer === nation), t = s.players.find((x) => x.id === nation);
  const face = mine.reduce((a, h) => a + h.amount, 0);
  const worth = mine.reduce((a, h) => a + h.amount * heldRatio(s, h.bond, p.id, nation), 0) * DUMP_PRICE;
  return { face: money(face), worth: money(worth), blow: t && face > 0 ? Math.min(1, 0.25 + face / (0.5 * nominalGdp(t))) : 0 };
}
export function dumpBonds(s: GameState, pid: string, nation: string) {
  inPurchase(s);
  const p = getPlayer(s, pid), t = getPlayer(s, nation), d = dumpOf(s, p, nation);
  check(d.face > 0, 'You hold none of its bonds');
  for (const h of bondHoldings(s, pid)) if (h.issuer === nation) { delete h.bond.held![pid]; if (h.bond.heldFx) delete h.bond.heldFx[pid]; }
  p.res.dev = money(p.res.dev + d.worth);
  (finOf(p).shun ??= {})[nation] = s.turn + DUMP_SHUN;
  capitalFlow(s, p, t, -d.worth);
  const f = finOf(t);
  f.currency = Math.round(Math.max(40, f.currency * (1 - 0.04 * d.blow)) * 10) / 10;
  if (s.markets?.[nation]) s.markets[nation] = Math.round(Math.max(5, s.markets[nation] * (1 - 0.06 * d.blow)) * 10) / 10;
  adjustRelation(s, pid, nation, -10, 'dumped');
  log(s, `📉 ${p.name} sold off its bonds of ${t.name}.`);
  news(s, { kind: 'bond_dump', a: pid, b: nation, tone: -2 });
}
/** Would this nation still buy bonds of that one? */
export const shuns = (s: GameState, p: Player, nation: string) => (p.fin?.shun?.[nation] ?? -1) >= s.turn;
