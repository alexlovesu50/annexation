// Trading, tile permissions, negotiation time and chat. Manual 6.4.0 §I, §II A, §II C.
import { TILES } from '../map';
import type { GameState, TradeBundle } from '../types';
import { activeHumans, check, getPlayer, log, money, nameOf, newId, systemChat } from './helpers';
import { capitalFlow, fx } from './finance';
import { noteDeal } from './trade';
import { adjustRelation, inForce, sanctioned } from './worldrules';

function validateBundle(s: GameState, owner: string, b: TradeBundle) {
  const p = getPlayer(s, owner);
  for (const [k, v] of Object.entries(b.res ?? {})) {
    check(['dev', 'grain', 'iron', 'oil', 'uranium'].includes(k), 'That cannot be traded');
    check(Number.isFinite(v) && v! >= 0 && (k === 'dev' ? Math.abs(v! * 10 - Math.round(v! * 10)) < 1e-6 : Number.isInteger(v)), 'Bad amount');
    check(p.res[k as 'grain'] >= v!, `${p.name} lacks ${v} ${k === 'dev' ? 'money' : k}`);
  }
  for (const id of b.units ?? []) {
    const u = s.units[id];
    check(u && u.owner === owner && !u.battle, `${p.name} cannot trade that unit`);
  }
  for (const c of b.cities ?? []) {
    check(TILES[c.tile] && c.count > 0 && (s.tiles[c.tile].cities[owner] ?? 0) >= c.count, `${p.name} lacks those cities`);
    check(c.tile !== p.capitalTile || (s.tiles[c.tile].cities[owner] ?? 0) > c.count, 'You cannot trade away your last capital city');
  }
}

function transfer(s: GameState, from: string, to: string, b: TradeBundle) {
  const pf = getPlayer(s, from), pt = getPlayer(s, to);
  for (const [k, v] of Object.entries(b.res ?? {})) {
    if (!v) continue;
    // money changes hands at the exchange rate, and paying abroad presses a little on the payer's currency
    if (k === 'dev') { const got = money(v * fx(pf, pt)); pf.res.dev = money(pf.res.dev - v); pt.res.dev = money(pt.res.dev + got); capitalFlow(s, pf, pt, v); continue; }
    pf.res[k as 'grain'] -= v; pt.res[k as 'grain'] += v;
  }
  for (const id of b.units ?? []) {
    s.units[id].owner = to;
    for (const c of Object.values(s.units)) if (c.carriedBy === id) c.owner = to;
  }
  for (const c of b.cities ?? []) {
    s.tiles[c.tile].cities[from] -= c.count;
    s.tiles[c.tile].cities[to] = (s.tiles[c.tile].cities[to] ?? 0) + c.count;
  }
}

const tradeOpen = (s: GameState) => s.phase.startsWith('econ_');

export function proposeTrade(s: GameState, pid: string, to: string, give: TradeBundle, take: TradeBundle) {
  check(tradeOpen(s), 'Trading happens during the economic phase');
  check(to !== pid, 'Trade with someone else');
  const tp = getPlayer(s, to);
  check(!tp.isIndependent && tp.alive, 'Cannot trade with that nation');
  check(!sanctioned(s, pid) && !sanctioned(s, to), 'Sanctions forbid this trade');
  validateBundle(s, pid, give);
  const t = { id: newId(s, 't'), from: pid, to, give, take };
  s.trades.push(t);
  systemChat(s, `${nameOf(s, pid)} sent you a trade offer.`, [to]);
}

export function respondTrade(s: GameState, pid: string, tradeId: string, accept: boolean) {
  const t = s.trades.find((x) => x.id === tradeId);
  check(t && t.to === pid, 'No such offer');
  s.trades = s.trades.filter((x) => x.id !== tradeId);
  if (!accept) { systemChat(s, `${nameOf(s, pid)} declined your trade.`, [t.from]); return; }
  check(tradeOpen(s), 'Trading is closed');
  // the proposer spent what it offered since: the offer lapses (it is not the accepter's fault)
  try { validateBundle(s, t.from, t.give); } catch { systemChat(s, `${nameOf(s, t.from)} can no longer deliver what it offered; the trade lapsed.`, [t.from, t.to]); return; }
  validateBundle(s, t.to, t.take);
  noteDeal(s, t.from, t.to, t.give, t.take);
  transfer(s, t.from, t.to, t.give);
  transfer(s, t.to, t.from, t.take);
  adjustRelation(s, t.from, t.to, inForce(s, 'free_trade') ? 8 : 4, 'trade');
  log(s, `${nameOf(s, t.from)} and ${nameOf(s, t.to)} completed a trade.`);
  systemChat(s, `Trade accepted by ${nameOf(s, pid)}.`, [t.from, t.to]);
}

export function cancelTrade(s: GameState, pid: string, tradeId: string) {
  const t = s.trades.find((x) => x.id === tradeId);
  check(t && t.from === pid, 'No such offer');
  s.trades = s.trades.filter((x) => x.id !== tradeId);
}

export function grantPermission(s: GameState, pid: string, to: string, tile: number, grant: boolean) {
  check(to !== pid && TILES[tile], 'Bad permission');
  s.permissions[pid] ??= {};
  const list = (s.permissions[pid][to] ??= []);
  const i = list.indexOf(tile);
  if (grant && i < 0) list.push(tile);
  if (!grant && i >= 0) list.splice(i, 1);
  systemChat(s, `${nameOf(s, pid)} ${grant ? 'granted' : 'revoked'} friendly access to ${TILES[tile].name}.`, [to, pid]);
}

/** Another person is playing who could agree to talks; an AI answers offers and messages at any time instead. */
export const canCallTalks = (s: GameState, pid: string) => activeHumans(s).some((p) => p.id !== pid && !p.isBot);
/** A call for talks nobody has agreed to is dropped: at the end of the turn, or when its caller is gone. */
export function dropTalkCall(s: GameState, by?: string) {
  if (s.negotiation && !s.negotiation.endsAt && (!by || s.negotiation.requestedBy === by)) s.negotiation = null;
}

export function requestNegotiation(s: GameState, pid: string, now: number) {
  const n = s.negotiation;
  if (n && n.endsAt && n.endsAt > now) return;
  check(canCallTalks(s, pid), 'Only AI nations are left to talk to: send them a trade or a message any time');
  if (!n || n.endsAt) {
    check(s.negotiationsThisTurn < 2, 'No more than two negotiation rounds per turn');
    s.negotiation = { requestedBy: pid, seconded: null, endsAt: null, endVotes: [] };
    systemChat(s, `${nameOf(s, pid)} calls for negotiation time. Another player must agree.`);
    return;
  }
  check(n.requestedBy !== pid, 'Another player must second the request');
  n.seconded = pid;
  n.endsAt = now + s.settings.negotiationSeconds * 1000;
  s.negotiationsThisTurn++;
  systemChat(s, `🕊 Negotiation time! ${Math.round(s.settings.negotiationSeconds / 60)} minutes. Phase changes are paused.`);
}

export function endNegotiation(s: GameState, pid: string) {
  const n = s.negotiation;
  if (n && !n.endsAt && n.requestedBy === pid) {   // its caller takes the call back
    s.negotiation = null;
    systemChat(s, `${nameOf(s, pid)} withdrew the call for negotiation.`);
    return;
  }
  check(n && n.endsAt, 'No negotiation in progress');
  if (!n.endVotes.includes(pid)) n.endVotes.push(pid);
  if (activeHumans(s).every((p) => n.endVotes.includes(p.id))) {
    s.negotiation = null;
    systemChat(s, 'Negotiation ended by agreement.');
  }
}

export function negotiationActive(s: GameState, now: number) {
  return !!(s.negotiation?.endsAt && s.negotiation.endsAt > now);
}

export function chat(s: GameState, pid: string, text: string, to: string[] | null) {
  const clean = text.trim().slice(0, 500);
  check(clean.length > 0, 'Empty message');
  if (to) to = to.filter((x) => s.players.some((p) => p.id === x && !p.isIndependent));
  const id = (s.chat.at(-1)?.id ?? 0) + 1;
  s.chat.push({ id, from: pid, to: to && to.length ? [...new Set([...to, pid])] : null, text: clean, at: Date.now() });
  if (s.chat.length > 300) s.chat.splice(0, s.chat.length - 300);
}
