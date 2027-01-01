import { feel } from './haptic';
import { io } from 'socket.io-client';
import { farewell } from './music';
import { useEffect, useState } from 'react';
import type { Action, FilmFrame, GameState } from '../shared/types';
import { PLAYER_COLORS } from '../shared/data';
import { skinOf } from '../shared/people';
import type { Glance } from '../shared/engine/glance';
import { share } from './share';
import { shortFromError } from './help';

export const socket = io({ autoConnect: true });

interface Session { roomId: string; token: string; playerId: string }
const KEY = 'annexation-session';

// The seat belongs to the tab: a reload, or a phone that dropped the page behind another app, comes back to the game.
// Opening the app anew starts at the home screen with its theme; the game waits there under "Your games".
export function loadSession(): Session | null {
  try {
    const tab = sessionStorage.getItem(KEY);
    return tab ? JSON.parse(tab) : null;
  } catch { return null; }
}
// every game this device has a seat in, so Leave never loses a game
const GAMES = 'annexation-games';
export interface SavedGame extends Session { at: number; name?: string }
export function savedGames(): SavedGame[] {
  try { return JSON.parse(localStorage.getItem(GAMES) ?? '[]'); } catch { return []; }
}
const gameSubs = new Set<(g: SavedGame[]) => void>();
/** Called whenever this device's list of games changes (the account keeps a copy on the server). */
export function onGamesChanged(f: (g: SavedGame[]) => void) { gameSubs.add(f); }
function writeGames(list: SavedGame[], notify = true) {
  try { localStorage.setItem(GAMES, JSON.stringify(list.slice(0, 20))); } catch { /* ignore */ }
  if (notify) gameSubs.forEach((f) => f(savedGames()));
}
/** Replace the list (from the account), without echoing it back. */
export function setSavedGames(list: SavedGame[]) { writeGames(list, false); }
function rememberGame(s: Session, name?: string) {
  const old = savedGames().find((g) => g.roomId === s.roomId && g.token === s.token);
  const rest = savedGames().filter((g) => !(g.roomId === s.roomId && g.token === s.token));
  writeGames([{ ...s, at: Date.now(), name: name ?? old?.name }, ...rest]);
}
export function forgetGame(roomId: string, token: string) {
  writeGames(savedGames().filter((g) => !(g.roomId === roomId && g.token === token)));
}
export interface GameStatus extends Partial<Glance> { roomId: string; exists: boolean }
/** Asks the server which saved games still exist, and how far along they are. */
export function peekGames(list: SavedGame[]): Promise<GameStatus[]> {
  return new Promise((resolve) => {
    if (!list.length) return resolve([]);
    const go = () => socket.emit('peek', list.map(({ roomId, token }) => ({ roomId, token })), resolve);
    if (socket.connected) go(); else socket.once('connect', go);
  });
}
/** Re-enters a saved game in this tab. */
export function resumeGame(g: SavedGame) {
  socket.emit('resume', { roomId: g.roomId, token: g.token, account: signIn(), skin: mySkin() ?? null }, (r: { ok: boolean; error?: string; playerId?: string; roomId?: string; token?: string }) => {
    if (!r.ok) { forgetGame(g.roomId, g.token); reportError(r.error ?? 'That game no longer exists'); return; }
    me = r.playerId!; saveSession({ roomId: r.roomId!, token: r.token!, playerId: r.playerId! }); emit();
  });
}

function saveSession(s: Session | null) {
  if (s) rememberGame(s);
  try {
    if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY);
    localStorage.removeItem(KEY);   // where it was kept before
  } catch { /* ignore */ }
}

let current: GameState | null = null;
let me: string | null = null;
const listeners = new Set<() => void>();
const errorListeners = new Set<(e: string) => void>();
const emit = () => listeners.forEach((l) => l());

let named = '';
socket.on('state', (s: GameState) => {
  // keep unchanged parts of the previous state, so the screen only redoes what actually changed
  current = current && current.id === s.id ? share(current, s) : s;
  const sess = loadSession(), mine = s.players.find((p) => p.id === me)?.name;
  if (sess && mine && named !== sess.roomId + mine) { named = sess.roomId + mine; rememberGame(sess, mine); }
  emit();
});
// The server only knows which seat a connection holds after 'resume'. After any reconnect (sleep, network
// change, server restart) actions wait until that is done, or a queued tap would reach the server first.
let seated = false;
let seatWaiters: (() => void)[] = [];
const seatReady = () => { seated = true; seatWaiters.splice(0).forEach((f) => f()); };
function waitSeat(ms = 8000) {
  return seated && socket.connected ? Promise.resolve() : new Promise<void>((res) => { seatWaiters.push(res); setTimeout(res, ms); });
}
function resumeSeat(): Promise<boolean> {
  const sess = loadSession();
  const fromUrl = new URLSearchParams(location.search);
  const room = fromUrl.get('room');
  const tok = fromUrl.get('token');
  const resume = room && tok ? { roomId: room, token: tok } : sess;
  if (!resume) { seatReady(); return Promise.resolve(false); }
  return new Promise((done) => socket.emit('resume', { ...resume, account: signIn(), skin: mySkin() ?? null }, (r: { ok: boolean; playerId?: string; roomId?: string; token?: string }) => {
    if (r.ok) { me = r.playerId!; saveSession({ roomId: r.roomId!, token: r.token!, playerId: r.playerId! }); emit(); }
    else {
      forgetGame(resume.roomId, resume.token); saveSession(null);
      if (current?.phase === 'lobby') goHome();   // removed from the lobby while offline
    }
    seatReady(); done(r.ok);
  }));
}
/** Back to the home screen without a seat. */
function goHome() {
  current = null; me = null;
  if (location.search) history.replaceState(null, '', location.pathname);
  emit();
}
socket.on('kicked', () => {
  const s = loadSession();
  if (s) forgetGame(s.roomId, s.token);
  saveSession(null); goHome();
  reportError('The host removed you from this game.');
});
// this seat's account was deleted, perhaps from another device
socket.on('erased', () => {
  const s = loadSession();
  if (s) forgetGame(s.roomId, s.token);
  saveSession(null); goHome();
});
socket.on('disconnect', () => { seated = false; });
socket.on('connect', () => { void resumeSeat(); });

export function useGame() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((x) => x + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return { state: current, me };
}

/** This device's sign-in, so a game played here counts for the account (account.ts keeps it). */
function signIn(): string | undefined {
  try { return JSON.parse(localStorage.getItem('annexation-account') ?? 'null')?.token; } catch { return undefined; }
}

export function onError(fn: (e: string) => void) {
  errorListeners.add(fn);
  return () => { errorListeners.delete(fn); };
}
export function reportError(e: string) { errorListeners.forEach((f) => f(e)); shortFromError(e); }

export async function act(a: Action): Promise<boolean> {
  await waitSeat();
  const send = () => new Promise<{ ok: boolean; error?: string }>((resolve) => socket.emit('action', a, resolve));
  let r = await send();
  if (!r.ok && r.error === 'Not in a room' && loadSession()) {   // the seat was lost (server restart): take it again, then retry once
    if (await resumeSeat()) r = await send();
  }
  if (!r.ok && r.error) reportError(r.error);
  return r.ok;
}

/** The host sends a person out of the lobby. */
export function kick(id: string) {
  socket.emit('kick', { id }, (r: { ok: boolean; error?: string }) => { if (!r.ok) reportError(r.error ?? 'Failed'); });
}

const ask = (ev: string, a: unknown) => new Promise<boolean>((done) => {
  socket.timeout(8000).emit(ev, a, (err: unknown, r: { ok: boolean; error?: string }) => {
    if (err || !r.ok) reportError(err ? 'The server did not answer. Try again.' : r.error ?? 'Failed');
    done(!err && r.ok);
  });
});
/** Tell the operator about another person in this game. */
export const reportPerson = (a: { about: string; reason: string; note: string; messageId?: number }) => ask('report', a);
/** Stop (or start again) seeing what someone writes in this game. */
export const blockPerson = (id: string, on: boolean) => ask('block', { id, on });

/** The rounds of a battle that was filmed (null: there is no such film any more). */
export async function getFilm(id: string): Promise<FilmFrame[] | null> {
  await waitSeat();
  return new Promise((done) => socket.timeout(15000).emit('film', { id }, (err: unknown, r: { ok: boolean; error?: string; frames?: FilmFrame[] }) => {
    if (err || !r.ok) reportError(err ? 'The server did not answer. Try again.' : r.error ?? 'Failed');
    done(!err && r.ok ? r.frames! : null);
  }));
}

/** The skin you chose for your leader, kept on this device; undefined: left to the game. */
const SKIN = 'annexation-skin';
export const mySkin = () => { try { return skinOf(JSON.parse(localStorage.getItem(SKIN) ?? 'null')); } catch { return undefined; } };
export function keepSkin(x: number | undefined) { try { if (x === undefined) localStorage.removeItem(SKIN); else localStorage.setItem(SKIN, String(x)); } catch { /* private mode */ } }

/** Whether your leader is a woman or a man, kept on this device; undefined: every game has its own. Seen in the speech hall. */
const LEADER = 'annexation-leader';
export type Sex = 'woman' | 'man';
export const myLeader = (): Sex | undefined => { try { const x = localStorage.getItem(LEADER); return x === 'woman' || x === 'man' ? x : undefined; } catch { return undefined; } };
export function keepLeader(x: Sex | undefined) { try { if (x) localStorage.setItem(LEADER, x); else localStorage.removeItem(LEADER); } catch { /* private mode */ } }
/** The leader of this nation in this game. */
export const leadsAsWoman = (game: string, id: string) => { const x = myLeader(); if (x) return x === 'woman'; let h = 7; for (const c of game + id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return ((h >>> 5) ^ h) % 2 === 0; };

/** The nation colour you like best, kept on this device; blue until you choose. */
const COLOR = 'annexation-color';
export const myColor = () => { try { const c = localStorage.getItem(COLOR) ?? ''; return PLAYER_COLORS.includes(c) ? c : PLAYER_COLORS[0]; } catch { return PLAYER_COLORS[0]; } };
export function keepColor(c: string) { try { localStorage.setItem(COLOR, c); } catch { /* private mode */ } }

export function createRoom(name: string) {
  return new Promise<string | null>((resolve) => {
    socket.emit('create', { name, account: signIn(), skin: mySkin() ?? null, color: myColor() }, (r: { ok: boolean; error?: string; roomId?: string; token?: string; playerId?: string }) => {
      if (!r.ok) { reportError(r.error ?? 'Failed'); return resolve(null); }
      me = r.playerId!;
      saveSession({ roomId: r.roomId!, token: r.token!, playerId: r.playerId! });
      emit();
      resolve(r.roomId!);
    });
  });
}

export function joinRoom(roomId: string, name: string) {
  return new Promise<boolean>((resolve) => {
    socket.emit('join', { roomId, name, account: signIn(), skin: mySkin() ?? null, color: myColor() }, (r: { ok: boolean; error?: string; roomId?: string; token?: string; playerId?: string }) => {
      if (!r.ok) { reportError(r.error ?? 'Failed'); return resolve(false); }
      me = r.playerId!;
      saveSession({ roomId: r.roomId!, token: r.token!, playerId: r.playerId! });
      emit();
      resolve(true);
    });
  });
}

// dev-only hook for automated testing in the browser
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__annex = { act, get state() { return current; }, get me() { return me; } };
}

/** Leaves the game on this device only: the game stays saved and can be continued from the home screen. */
export function leaveRoom() {
  feel('click');
  const s = loadSession();
  if (s) rememberGame(s);
  try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); } catch { /* ignore */ }
  // the screen darkens while the music recedes
  document.documentElement.classList.add('leaving');
  void farewell().then(() => { socket.disconnect(); current = null; me = null; location.href = location.pathname; });
}
/** The app was closed with Back: phones may keep the page, but opening it again starts at the home screen. Returns the way to stop watching. */
export function watchClosing(closing: () => boolean) {
  let closed = false;
  const f = () => {
    if (!document.hidden) { if (closed) location.replace(location.pathname); return; }
    if (closing()) { closed = true; saveSession(null); }
  };
  document.addEventListener('visibilitychange', f);
  return () => document.removeEventListener('visibilitychange', f);
}
export function rejoinLink() {
  const s = loadSession();
  return s ? `${location.origin}${location.pathname}?room=${s.roomId}&token=${s.token}` : '';
}
