// The people behind the nations: taking someone's data out of a game, and hiding what a blocked person writes.
import { DEFAULT_BOT_STYLE } from '../bot/styles';
import type { GameState } from '../types';
import { dropTalkCall } from './diplomacy';

export const FORMER = 'Former player';
export const REMOVED_TEXT = '(message deleted)';

/** Takes a person's name, messages, speeches and signatures out of a game. In a running game an AI takes over the
 *  nation, so the others can play on. Returns false when no other person is left: the game itself can go. */
export function erasePerson(s: GameState, pid: string): boolean {
  const p = s.players.find((x) => x.id === pid);
  const others = s.players.filter((x) => x.id !== pid && !x.isBot && !x.isIndependent);
  if (!others.length) return false;
  if (!p) return true;
  const old = p.name;
  // lines the game wrote about them carry the name too ("Ann joined."); a one-letter name would hit ordinary words
  const scrub = (t: string) => (old.trim().length > 1 ? t.split(old).join(FORMER) : t);
  s.chat = s.chat.map((m) => (m.from === pid ? { ...m, text: REMOVED_TEXT } : { ...m, text: scrub(m.text) }));
  s.log = s.log.map(scrub);
  for (const r of s.assembly?.proposals ?? []) r.speeches = r.speeches.filter((x) => x.by !== pid);
  if (s.news) s.news = s.news.filter((n) => !(n.text && n.a === pid));
  for (const t of s.treaties ?? []) t.signatures = t.signatures.map((x) => (x.by === pid ? { by: pid, turn: x.turn, method: 'typed' as const, text: FORMER } : x));
  if (s.phase === 'lobby') {
    s.players = s.players.filter((x) => x !== p);
    s.players.forEach((x, i) => { x.seat = i; });
  } else {
    p.name = FORMER; delete p.card; delete p.founder; delete p.honor;
    if (s.phase !== 'gameover') { p.isBot = true; p.ousted = undefined; p.botStyle = DEFAULT_BOT_STYLE; dropTalkCall(s, pid); }
  }
  if (s.hostId === pid) s.hostId = others[0].id;
  return true;
}

/** The state as someone sees it who has blocked these people: none of their messages or speeches. */
export function hideBlocked(s: GameState, blocked: string[] | undefined): GameState {
  if (!blocked?.length) return s;
  const out = new Set(blocked);
  return { ...s, blocked, chat: s.chat.filter((m) => !out.has(m.from)),
    ...(s.news ? { news: s.news.filter((n) => !(n.text && out.has(n.a))) } : {}),
    ...(s.assembly ? { assembly: { ...s.assembly, proposals: s.assembly.proposals.map((r) => ({ ...r, speeches: r.speeches.filter((x) => !out.has(x.by)) })) } } : {}) };
}
