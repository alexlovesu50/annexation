/** The notices of the game (system messages), sorted by how much they matter. Few are worth stopping play for: those pop
 *  up. The rest wait as a red count on the tab they belong to, and all of them can be read again in Notices. */
import type { ChatMsg } from '../shared/types';
import type { IconName } from './ui-icons';

export type Place = 'command' | 'nation' | 'military' | 'intel' | 'economy' | 'science' | 'assembly' | 'trade';
/** What a notice is about: it gives its card a sign, a word and a colour (NoticeCenter.tsx). */
export type Kind = 'war' | 'nuclear' | 'trade' | 'economy' | 'science' | 'assembly' | 'diplomacy' | 'victory' | 'nation';
/** A rival's step towards weapons that reach far: these get a window of their own (Bulletin.tsx). */
export type ThreatKind = 'missile' | 'reach' | 'tech' | 'center' | 'test' | 'dud' | 'warhead';
const THREATS: [RegExp, ThreatKind][] = [
  [/^🚀 (.+) developed the (\w+)\. /, 'missile'], [/^🚀 Now within range of (.+)'s (\w+): /, 'reach'], [/^☢ (.+) acquired Enrichment Technology\.$/, 'tech'],
  [/^☢ (.+) built a uranium enrichment center in /, 'center'], [/^☢ (.+) carried out a nuclear test in .+\. It worked\.$/, 'test'], [/^☢ (.+) carried out a nuclear test in .+\. It fizzled\.$/, 'dud'],
  [/^☢ (.+) now has a nuclear warhead that fits: (.+)\.$/, 'warhead'],
];
export function threatOf(t: string, me: string): Notice['threat'] {
  for (const [re, k] of THREATS) { const m = re.exec(t); if (m) return m[1] === me ? undefined : { k, who: m[1], ...(m[2] ? { kind: m[2] } : {}) }; }
  return undefined;
}
export interface Notice {
  kind: Kind; icon: IconName;
  id: number; text: string; at: number; turn?: number; tile?: number;
  /** said to this player alone, or about their nation */
  mine: boolean;
  /** pops up: shortages, an attack on us, a rival about to win, nuclear weapons */
  urgent: boolean;
  /** comes up in a window instead: whose step it is, and the missile it is about */
  threat?: { k: ThreatKind; who: string; kind?: string };
  /** where it is dealt with */
  tab?: Place; el?: string; econ?: 'treasury' | 'bank' | 'energy';
}

const SHORT = /^(🔌|🌾|💸|Upkeep due)|to cover what was missing/;
const NUKE = /^☢/;
// these follow a blast or a test that has already been announced, or are not weapons yet
const NUKE_AFTER = /^☢ (Detonation in|Radiation covers)|now has a nuclear warhead that fits|acquired Enrichment Technology|built a uranium enrichment center/;

function placeOf(t: string): Pick<Notice, 'el' | 'econ'> & { tab: Place } | null {
  if (t.startsWith('⚖')) return { tab: 'assembly', el: '.section.court' };
  if (t.startsWith('🗳')) return { tab: 'assembly', el: '.section.referendum' };
  if (t.startsWith('📜')) return { tab: 'assembly', el: '.section.treaties' };
  if (t.startsWith('🏛')) return { tab: 'assembly', el: '.section.assembly' };
  if (t.startsWith('🌾')) return { tab: 'trade', el: '.section.newoffer' };
  if (/trade offer|declined your trade|Trade accepted|the trade lapsed/.test(t)) return { tab: 'trade', el: '.section.offers' };
  if (t.startsWith('🔬')) return { tab: 'science', el: '.section.sci-labs' };
  if (/^Upkeep due/.test(t)) return { tab: 'command', el: '.section.upkeepdue' };
  if (t.startsWith('🔌')) return { tab: 'economy', econ: 'energy' };
  if (t.startsWith('🏦')) return { tab: 'economy', econ: 'bank', el: '.section.bank' };
  if (/^💸|^A bond of/.test(t)) return { tab: 'economy', econ: 'treasury', el: '.section.debtdesk' };
  if (/^Combat supplies|^🛡 Your ally|friendly access/.test(t)) return { tab: 'military' };
  if (/^🕵 .+ uncovered our/.test(t)) return { tab: 'intel' };
  if (t.startsWith('🕵')) return { tab: 'intel', el: '.section.guard' };
  if (/^(⚠|🛑)/.test(t)) return { tab: 'nation', el: '.section.roads' };
  if (t.startsWith('🧭')) return { tab: 'nation', el: '.section.path' };
  if (/^📣/.test(t)) return { tab: 'assembly', el: '.section.relations' };
  if (/^✊ Sabotage/.test(t)) return { tab: 'command' };
  if (/calls for negotiation/.test(t)) return { tab: 'command' };
  return null;
}
const KINDS: [RegExp, Kind, IconName][] = [
  [/acquired Enrichment Technology/, 'science', 'uranium'], [/^☢/, 'nuclear', 'uranium'],
  [/^🔬/, 'science', 'science'], [/^🚀 .+ has mastered /, 'science', 'satellite'], [/^🛰/, 'war', 'satellite'],
  [/^🚀/, 'war', 'missile'], [/^🛡 An /, 'war', 'airdef'], [/^🛡/, 'war', 'shield'], [/^☠ Pirates/, 'trade', 'sea'], [/^☠/, 'war', 'capital'], [/^✊/, 'war', 'horn'],
  [/^Combat supplies/, 'war', 'upkeep'], [/^⚔/, 'war', 'battle'], [/friendly access/, 'diplomacy', 'move'], [/capital is now floating|capital was sacked/, 'war', 'capital'],
  [/trade offer|declined your trade|Trade accepted|the trade lapsed/, 'trade', 'trade'],
  [/^🌾/, 'economy', 'grain'], [/^🔌/, 'economy', 'power'], [/^Upkeep due/, 'economy', 'upkeep'], [/^(💸|🏦)|^A bond of/, 'economy', 'bank'],
  [/^⚖/, 'assembly', 'court'], [/^🗳/, 'assembly', 'vote'], [/^🏛/, 'assembly', 'globe'],
  [/^📜/, 'diplomacy', 'log'], [/^(📣|📡)/, 'diplomacy', 'mic'], [/^🏳/, 'diplomacy', 'flag'], [/^(🤝|🕊)|[Nn]egotiation/, 'diplomacy', 'chat'],
  [/^🕵/, 'war', 'eye'], [/^(🏆|⚠|🛑)/, 'victory', 'trophy'], [/^🧭/, 'nation', 'compass'],
];
const kindOf = (t: string): { kind: Kind; icon: IconName } => { const k = KINDS.find(([re]) => re.test(t)); return k ? { kind: k[1], icon: k[2] } : { kind: 'nation', icon: 'nation' }; };
/** Written to one nation, but already counted on the tab as something to answer. */
export const ASKS = /sent you a trade offer|^📜 .* proposes|asks you to allow a referendum/;

export function readNotice(m: ChatMsg, me: { id: string; name: string }): Notice {
  const t = m.text, named = !!me.name && t.includes(me.name), own = !!me.name && new RegExp('^\\S+ ' + me.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\W|$)').test(t);
  const urgent = t.startsWith('⚔') || SHORT.test(t)
    || (t.startsWith('⚠') && !own)                                      // a rival about to win
    || (t.startsWith('🚀') && t.endsWith(`(${me.name}).`))              // a missile at us
    || (NUKE.test(t) && !NUKE_AFTER.test(t) && !own);
  const p = placeOf(t), threat = threatOf(t, me.name);
  return { id: m.id, text: t, at: m.at, turn: m.turn, tile: m.tile, ...kindOf(t), mine: !!m.to || named, urgent, ...(threat ? { threat } : {}), ...(p ?? {}) };
}
export const noticesOf = (chat: ChatMsg[], me: { id: string; name: string }) =>
  chat.filter((m) => m.from === 'system' && (!m.to || m.to.includes(me.id))).map((m) => readNotice(m, me));

/** The latest of each kind from each nation: three centers built in one turn are one line. */
export function newest(list: Notice[]): Notice[] {
  const at = new Map<string, Notice>();
  for (const n of list) { const t = n.threat!, key = [t.who, t.k, t.k === 'missile' || t.k === 'reach' ? t.kind : ''].join('|'); at.delete(key); at.set(key, n); }
  return [...at.values()].slice(-5);
}

/** What has been read, kept on this device for each game. `from`: notices up to this one wait nowhere any more;
 *  `done`: later ones that have been looked at. (`tabs` was the last notice seen on each tab, before 2027.) */
export interface Read { chat: number; note: number; /** threats up to this one have come up */ pop?: number; from?: number; done?: number[]; tabs?: Partial<Record<Place, number>> }
const KEY = 'annex.read';
const all = (): Record<string, Read> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Read>; } catch { return {}; } };
export const loadRead = (game: string): Read | null => all()[game] ?? null;
export function saveRead(game: string, r: Read) {
  const { [game]: _, ...rest } = all();
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...Object.entries(rest).slice(-11), [game, r]]))); } catch { /* private mode */ }
}
/** The notices that wait on the tabs: only those meant for this nation, until each has been looked at or two turns have
 *  passed. The world's news is counted in Notices alone, questions by what is still open (Waiting.tsx). */
export function waitingNotices(list: Notice[], r: Read, turn: number): Notice[] {
  const done = new Set(r.done);
  return list.filter((x) => x.mine && x.tab && x.tab !== 'command' && !ASKS.test(x.text) && x.id > Math.max(r.from ?? r.note, r.tabs?.[x.tab] ?? 0) && !done.has(x.id) && (x.turn ?? turn) >= turn - 1);
}
/** These have been looked at. */
export const lookedAt = (r: Read, ids: number[]): Read => ({ ...r, from: r.from ?? r.note, done: [...new Set([...(r.done ?? []), ...ids])].slice(-200) });
