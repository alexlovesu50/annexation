/** Treaties between nations: a draft is proposed with the author's signature, the other parties sign (by hand or
 *  electronically) or decline, and it comes into force when every party has signed. Treaties bind until they expire
 *  or a party renounces them (which costs goodwill everywhere). */
import type { GameState, SignatureInput, Treaty, TreatyKind } from '../types';
import { news } from './helpers';
import { activeHumans, check, getPlayer, log, newId, systemChat, unfriendlyOwners } from './helpers';
import { steady } from './finance';
import { charm } from './leader';
import { TREATIES, adjustRelation, alliesOf, bound } from './worldrules';

const DRAFT_TURNS = 2;       // an unsigned draft lapses after this many turns
const MAX_PARTIES = 4;
const nameOf = (s: GameState, id: string) => s.players.find((x) => x.id === id)?.name ?? id;
const list = (s: GameState, ids: string[]) => ids.map((id) => nameOf(s, id)).join(', ');
const inGame = (s: GameState) => check(!['lobby', 'gameover'].includes(s.phase) && !s.phase.startsWith('setup'), 'Treaties are signed once the game is under way');

function validSignature(sig: SignatureInput) {
  check(sig && (sig.method === 'drawn' || sig.method === 'typed'), 'Sign by hand or type your name');
  if (sig.method === 'typed') {
    const t = (sig.text ?? '').trim();
    check(t.length >= 1 && t.length <= 40, 'Type your name to sign (up to 40 characters)');
    return { method: 'typed' as const, text: t };
  }
  const strokes = sig.strokes ?? [];
  check(Array.isArray(strokes) && strokes.length >= 1 && strokes.length <= 40, 'Draw your signature');
  let pts = 0;
  for (const st of strokes) {
    check(Array.isArray(st) && st.length % 2 === 0 && st.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000), 'Bad signature');
    pts += st.length / 2;
  }
  check(pts >= 3, 'Your signature is too short — draw it');
  check(pts <= 1200, 'Your signature is too long');
  return { method: 'drawn' as const, strokes: strokes.map((st) => [...st]) };
}

export function proposeTreaty(s: GameState, pid: string, kind: TreatyKind, withIds: string[], sig: SignatureInput) {
  inGame(s);
  check(TREATIES[kind], 'Unknown treaty');
  const me = getPlayer(s, pid);
  check(me.alive, 'Your nation has fallen');
  const others = [...new Set(withIds)].filter((x) => x !== pid);
  check(others.length >= 1, 'Choose who signs with you');
  check(others.length + 1 <= (kind === 'alliance' || kind === 'cooperation' ? MAX_PARTIES : 2), kind === 'alliance' || kind === 'cooperation' ? `At most ${MAX_PARTIES} nations` : 'This treaty is between two nations');
  for (const o of others) { const op = getPlayer(s, o); check(op.alive && !op.isIndependent, 'That nation is gone'); }
  const parties = [pid, ...others];
  const same = (t: Treaty) => t.kind === kind && t.status !== 'ended' && t.parties.length === parties.length && parties.every((x) => t.parties.includes(x));
  check(!(s.treaties ?? []).some(same), 'That treaty already exists or is waiting for signatures');
  check((s.treaties ?? []).filter((t) => t.status === 'draft' && t.by === pid).length < 3, 'You already have 3 drafts waiting for signatures');
  const signature = validSignature(sig);
  const t: Treaty = { id: newId(s, 'tr'), kind, parties, by: pid, turn: s.turn, signatures: [{ ...signature, by: pid, turn: s.turn }], status: 'draft' };
  (s.treaties ??= []).push(t);
  systemChat(s, `📜 ${me.name} proposes a ${TREATIES[kind].name} with ${list(s, parties)}. Read and sign it in the Foreign Affairs tab.`, others);
}

export function signTreaty(s: GameState, pid: string, treatyId: string, sig: SignatureInput) {
  inGame(s);
  const t = (s.treaties ?? []).find((x) => x.id === treatyId);
  check(t && t.status === 'draft', 'No such draft');
  check(t!.parties.includes(pid), 'You are not a party to this treaty');
  check(!t!.signatures.some((x) => x.by === pid), 'You have already signed');
  t!.signatures.push({ ...validSignature(sig), by: pid, turn: s.turn });
  if (t!.parties.every((p) => t!.signatures.some((x) => x.by === p))) {
    t!.status = 'in_force';
    t!.from = s.turn;
    t!.until = s.turn + TREATIES[t!.kind].turns;
    for (const a of t!.parties) for (const b of t!.parties) if (a < b) adjustRelation(s, a, b, t!.kind === 'peace' ? 10 : 6, 'treaty');
    for (const x of t!.parties) charm(getPlayer(s, x), 2);
    news(s, { kind: 'treaty', a: t!.parties[0], b: t!.parties[1], tone: 1, tag: t!.kind });
    log(s, `📜 ${list(s, t!.parties)} signed a ${TREATIES[t!.kind].name} (until turn ${t!.until}).`);
    systemChat(s, `📜 Signed: ${TREATIES[t!.kind].name} between ${list(s, t!.parties)}, in force until turn ${t!.until}.`);
  }
}

export function declineTreaty(s: GameState, pid: string, treatyId: string) {
  const t = (s.treaties ?? []).find((x) => x.id === treatyId);
  check(t && t.status === 'draft' && t.parties.includes(pid), 'No such draft');
  t!.status = 'ended';
  t!.ended = { how: 'declined', by: pid, turn: s.turn };
  if (t!.by !== pid) adjustRelation(s, pid, t!.by, -2, 'treaty');
  systemChat(s, `📜 ${nameOf(s, pid)} declined the ${TREATIES[t!.kind].name}.`, t!.parties.filter((x) => x !== pid));
}

/** Leaving a treaty in force: the partners resent it and every nation trusts the renouncer a little less. */
export function renounceTreaty(s: GameState, pid: string, treatyId: string) {
  inGame(s);
  const t = (s.treaties ?? []).find((x) => x.id === treatyId);
  check(t && t.status === 'in_force' && t.parties.includes(pid), 'No such treaty in force');
  t!.status = 'ended';
  t!.ended = { how: 'renounced', by: pid, turn: s.turn };
  for (const o of t!.parties) if (o !== pid) adjustRelation(s, pid, o, -25, 'treaty');
  for (const n of activeHumans(s)) if (!t!.parties.includes(n.id)) adjustRelation(s, pid, n.id, -5, 'treaty');
  const me = getPlayer(s, pid);
  steady(me, -2, 'treaty');
  log(s, `📜 ${me.name} renounced the ${TREATIES[t!.kind].name} with ${list(s, t!.parties.filter((x) => x !== pid))}.`);
  systemChat(s, `📜 ${me.name} renounced the ${TREATIES[t!.kind].name}.`);
}

/** Combat moves may not strike a nation you are bound not to attack. */
export function checkNotBound(s: GameState, pid: string, dest: number) {
  const partner = unfriendlyOwners(s, dest, pid).find((o) => bound(s, pid, o));
  check(!partner, `You have a treaty with ${partner ? nameOf(s, partner) : ''} — renounce it in the Foreign Affairs tab before attacking`);
}

/** Start of each turn: treaties expire, drafts lapse, allies are told when a partner is attacked. */
export function treatyTurn(s: GameState) {
  for (const t of s.treaties ?? []) {
    if (t.status === 'in_force' && (t.until ?? 0) < s.turn) {
      t.status = 'ended'; t.ended = { how: 'expired', turn: s.turn };
      systemChat(s, `📜 The ${TREATIES[t.kind].name} between ${list(s, t.parties)} has expired. Sign a new one to renew it.`, t.parties);
    } else if (t.status === 'in_force' && t.parties.filter((p) => s.players.find((x) => x.id === p)?.alive).length < 2) {
      t.status = 'ended'; t.ended = { how: 'lapsed', turn: s.turn };
    } else if (t.status === 'draft' && s.turn - t.turn >= DRAFT_TURNS) {
      t.status = 'ended'; t.ended = { how: 'lapsed', turn: s.turn };
    }
  }
  // keep the record short: drop treaties that ended long ago
  if (s.treaties) s.treaties = s.treaties.filter((t) => t.status !== 'ended' || s.turn - (t.ended?.turn ?? 0) <= 12);
  const told = new Set<string>();
  for (const b of s.battles) {
    for (const ally of alliesOf(s, b.defender)) {
      if (ally === b.attacker || told.has(ally + b.attacker)) continue;
      told.add(ally + b.attacker);
      adjustRelation(s, ally, b.attacker, -10, 'ally');
      systemChat(s, `🛡 Your ally ${nameOf(s, b.defender)} was attacked by ${nameOf(s, b.attacker)}.`, [ally]);
    }
  }
}
