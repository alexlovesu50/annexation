// Reports about other players. Kept in one JSON file next to the rooms, read by whoever runs the server with a key,
// and forgotten after 90 days.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { GameState } from '../shared/types';

export const REASONS = ['abuse', 'hate', 'sexual', 'spam', 'name', 'other'] as const;
export interface Report { id: string; at: number; room: string; by: string; about: string; reason: string; note: string; message?: string; recent: string[] }
const KEEP_MS = 90 * 86_400_000, MAX = 1000;

/** What a report holds: the server's own copy of the messages and written statements, so nobody can make up what someone else said. */
export function reportFrom(s: GameState, by: string, a: Record<string, unknown>): Omit<Report, 'id' | 'at'> | null {
  const them = s.players.find((p) => p.id === a.about), me = s.players.find((p) => p.id === by);
  if (!me || !them || them === me || them.isBot || them.isIndependent) return null;
  if (!(REASONS as readonly unknown[]).includes(a.reason)) return null;
  const theirs = s.chat.filter((m) => m.from === them.id && (!m.to || m.to.includes(by)));
  const message = theirs.find((m) => m.id === a.messageId)?.text;
  return { room: s.id, by: me.name, about: them.name, reason: a.reason as string, note: typeof a.note === 'string' ? a.note.trim().slice(0, 300) : '',
    ...(message ? { message } : {}), recent: [...theirs.slice(-10).map((m) => m.text), ...(s.news ?? []).flatMap((n) => (n.a === them.id && n.text ? [`[statement] ${n.text}`] : [])).slice(-4)] };
}

export function createReports(file: string) {
  let list: Report[] = [];
  if (existsSync(file)) { try { list = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { console.error('Could not load reports', e); } }
  const save = () => {
    if (!existsSync(dirname(file))) mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file + '.tmp', JSON.stringify(list), { mode: 0o600 });
    renameSync(file + '.tmp', file);
  };
  return {
    add(r: Omit<Report, 'id' | 'at'>, now = Date.now()) { list = [...list, { id: randomBytes(6).toString('hex'), at: now, ...r }].slice(-MAX); save(); },
    list: () => [...list].reverse(),
    remove(id: unknown) { const n = list.length; list = list.filter((r) => r.id !== id); if (list.length !== n) save(); },
    prune(now = Date.now()) { const n = list.length; list = list.filter((r) => now - r.at < KEEP_MS); if (list.length !== n) save(); },
  };
}

/** Why the operator's page cannot open for anyone yet, if so. Spaces around a key are a slip of the paste, not part of it. */
export const keyTrouble = (key: string | undefined) => (!key?.trim() ? 'unset' : key.trim().length < 16 ? 'short' : undefined);
/** Is this the operator's key? With no key (or a short one) set on the server, nobody gets in. */
export function isOperator(given: unknown, key: string | undefined): boolean {
  if (!key || keyTrouble(key) || typeof given !== 'string' || given.length > 200) return false;
  const h = (x: string) => createHash('sha256').update(x).digest();
  return timingSafeEqual(h(given.trim()), h(key.trim()));
}
