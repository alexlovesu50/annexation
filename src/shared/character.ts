// Badges, and the character that grows out of the games a person has played. Shared by the end of a game (engine/annals),
// the accounts on the server and the cards people see of each other.
export const BADGES = ['champion', 'diplomat', 'hawk', 'dove', 'marshal', 'shield', 'conqueror', 'tycoon', 'trader', 'muse', 'builder', 'sage', 'star', 'spy', 'button', 'orator', 'keeper', 'turncoat', 'giver', 'phoenix', 'steady'] as const;
export type BadgeId = (typeof BADGES)[number];
/** A badge earned in one game, with the figures that earned it. */
export interface Badge { id: BadgeId; n?: number; m?: number }

/** How a person plays, each 0-100: warlike, true to their word, outgoing. */
export interface Traits { war: number; trust: number; social: number }
export const TRAITS = ['war', 'trust', 'social'] as const;

/** What other people may see of someone who plays with an account: no name of the account, only how they play. */
export interface PlayerCard extends Traits { games: number; wins: number; badges: [BadgeId, number][] }
/** One finished game, as an account keeps it. */
export interface GameRecord extends Traits { roomId: string; at: number; turns: number; place: number; of: number; won: boolean; badges: BadgeId[] }

export const CHARACTERS = ['conqueror', 'hegemon', 'general', 'schemer', 'dealmaker', 'statesman', 'peacemaker', 'recluse'] as const;
export type CharacterId = (typeof CHARACTERS)[number];
/** The kind of leader these traits make. */
export function characterOf(t: Traits): CharacterId {
  if (t.war >= 55) return t.trust < 45 ? 'conqueror' : t.social >= 50 ? 'hegemon' : 'general';
  if (t.trust < 45) return 'schemer';
  if (t.war < 25) return t.social >= 50 ? 'peacemaker' : 'recluse';
  return t.social >= 50 ? 'dealmaker' : 'statesman';
}

/** The first so many people to open an account are founding members, for good: numbered, with a badge and a touch of gold in play. */
export const FOUNDERS = 100;

const LAST = 20;
export interface Career { games: number; wins: number; war: number; trust: number; social: number; badges: Partial<Record<BadgeId, number>>; last: GameRecord[] }
export const newCareer = (): Career => ({ games: 0, wins: 0, war: 0, trust: 0, social: 0, badges: {}, last: [] });
/** Adds a finished game to a career. The same game counts once. */
export function addGame(c: Career, g: GameRecord): boolean {
  if (c.last.some((x) => x.roomId === g.roomId && x.at === g.at)) return false;
  c.games++; if (g.won) c.wins++;
  for (const k of TRAITS) c[k] += g[k];
  for (const b of g.badges) c.badges[b] = (c.badges[b] ?? 0) + 1;
  c.last = [g, ...c.last].slice(0, LAST);
  return true;
}
/** The card others see: badges earned most often first, traits as averages. */
export function cardOf(c: Career | undefined): PlayerCard | undefined {
  if (!c?.games) return undefined;
  const avg = (x: number) => Math.round(x / c.games);
  return { games: c.games, wins: c.wins, war: avg(c.war), trust: avg(c.trust), social: avg(c.social),
    badges: (Object.entries(c.badges) as [BadgeId, number][]).sort((a, b) => b[1] - a[1] || BADGES.indexOf(a[0]) - BADGES.indexOf(b[0])).slice(0, 8) };
}
