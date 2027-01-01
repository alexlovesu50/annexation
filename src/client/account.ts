// The optional account: sign in with an ID and password and "Your games" is kept on the server,
// so it follows you to any device. Without an account everything stays on this device as before.
import { useEffect, useState } from 'react';
import type { BadgeId, GameRecord, PlayerCard } from '../shared/character';
import { personaOf, type Persona } from '../shared/persona';
import { keepSkin, mySkin, onGamesChanged, savedGames, setSavedGames, socket, type SavedGame } from './net';

interface Me { name: string; games: SavedGame[]; card?: PlayerCard; last?: GameRecord[]; founder?: number; honor?: true; skin?: number; since?: number; badges?: Partial<Record<BadgeId, number>>; persona?: Persona; google?: true; nopw?: true }
type AuthResult = { ok: true; token?: string; me: Me } | { ok: false; error: string };
const KEY = 'annexation-account', PERSONA = 'annexation-persona';

let account: { name: string; token: string } | null = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } })();
let card: PlayerCard | undefined;   // how this person has played so far
let last: GameRecord[] | undefined;  // how their latest games ended
let founder: number | undefined;    // their founding member number
let honor: true | undefined;        // whether they wear the honorary badge
let ways = { google: false, nopw: false };   // whether Google opens the account, and whether only Google does
let since: number | undefined;      // when the account was opened
let badges: Me['badges'];           // every badge they earned, and how often
/** What they say of themself: on this device, and in the account only if they asked for it (`kept`). */
let persona: Persona = (() => { try { return personaOf(JSON.parse(localStorage.getItem(PERSONA) ?? 'null')) ?? {}; } catch { return {}; } })();
let kept = false;
const subs = new Set<() => void>();
const changed = () => subs.forEach((f) => f());

function store(a: typeof account) {
  account = a; if (!a) { card = last = founder = honor = since = badges = undefined; kept = false; }
  try { if (a) localStorage.setItem(KEY, JSON.stringify(a)); else localStorage.removeItem(KEY); } catch { /* private mode */ }
  changed();
}
const call = (ev: string, payload: unknown) => new Promise<AuthResult>((resolve) => {
  const go = () => socket.timeout(8000).emit(ev, payload, (err: unknown, r: AuthResult) => resolve(err ? { ok: false, error: 'The server did not answer. Try again.' } : r));
  if (socket.connected) go(); else socket.once('connect', go);
});
/** The account's choice goes with the person to every device; a choice made here before signing in is given to it. */
function takeSkin(m: Me, token: string) { if (m.skin !== undefined) keepSkin(m.skin); else if (mySkin() !== undefined) socket.emit('auth:skin', { token, skin: mySkin() }, () => {}); }
/** Chooses a skin (undefined: left to the game), here and in the account. */
export function chooseSkin(x: number | undefined) { keepSkin(x); if (account) socket.emit('auth:skin', { token: account.token, skin: x ?? null }, () => {}); changed(); }
function keepPersona(x: Persona) {
  persona = x;
  try { if (Object.keys(x).length) localStorage.setItem(PERSONA, JSON.stringify(x)); else localStorage.removeItem(PERSONA); } catch { /* private mode */ }
}
function sendPersona() { if (account) socket.emit('auth:persona', { token: account.token, persona: kept ? persona : null }, () => {}); }
/** Changes what they say of themself, here and, if they asked for it, in the account. A child's stays on the device. */
export function describeMe(x: Persona) {
  const was = kept; keepPersona(x); if (x.age === 'u14') kept = false;
  if (was) sendPersona();
  changed();
}
/** Keeps it with the account too, or takes it out of there again. */
export function keepInAccount(on: boolean) { kept = on && !!account && persona.age !== 'u14'; sendPersona(); changed(); }
/** What the server knows of the person who signed in. */
function take(m: Me, token: string) {
  card = m.card; last = m.last; founder = m.founder; honor = m.honor; since = m.since; badges = m.badges; ways = { google: !!m.google, nopw: !!m.nopw };
  kept = !!m.persona; if (m.persona) keepPersona(personaOf(m.persona) ?? {});
  takeSkin(m, token);
}
function signedIn(r: AuthResult, token: string) {
  if (!r.ok) return r;
  setSavedGames(r.me.games); take(r.me, token);
  if (!localStorage.getItem('annexation-name')) localStorage.setItem('annexation-name', r.me.name);
  store({ name: r.me.name, token });
  return r;
}

export async function register(name: string, password: string) {
  const r = await call('auth:register', { name, password, games: savedGames() });
  return r.ok ? signedIn(r, r.token!) : r;
}
export async function login(name: string, password: string) {
  const r = await call('auth:login', { name, password, games: savedGames() });
  return r.ok ? signedIn(r, r.token!) : r;
}
export function logout() {
  if (account) socket.emit('auth:logout', { token: account.token });
  setSavedGames([]);            // the games are in the account; a shared device keeps none of them
  try { localStorage.removeItem('annexation-session'); sessionStorage.removeItem('annexation-session'); } catch { /* private mode */ }
  keepPersona({});              // nor what they said of themself
  store(null);
}

/** Deletes the account and everything in it, here and on the server. */
export async function deleteAccount(password: string): Promise<{ ok: boolean; error?: string }> {
  if (!account) return { ok: false, error: 'Signed out' };
  const r = await call('auth:delete', { token: account.token, password }) as { ok: boolean; error?: string };
  if (!r.ok) return r;
  forgetAccount(); return r;
}
/** The account is gone: so is what this device knew of it. */
export function forgetAccount() {
  try { localStorage.removeItem('annexation-name'); keepSkin(undefined); keepPersona({}); } catch { /* private mode */ }
  setSavedGames([]);
  try { localStorage.removeItem('annexation-session'); sessionStorage.removeItem('annexation-session'); } catch { /* private mode */ }
  store(null);
}
// for google.tsx
export { savedGames, socket };
export const linkedWith = () => ({ token: account?.token });
export function takeGoogle(m: Me, token?: string) { if (token) signedIn({ ok: true, me: m }, token); else if (account) { take(m, account.token); changed(); } }
export const myWays = () => ways;

// keep the server's list up to date whenever this device's list changes
onGamesChanged((games) => { if (account) socket.emit('auth:games', { token: account.token, games }, () => {}); });

// on start, the account's list is the truth (it may have changed on another device)
if (account) {
  call('auth:me', { token: account.token }).then((r) => {
    if (r.ok) { setSavedGames(r.me.games); take(r.me, account!.token); changed(); }
    else if (r.error === 'Signed out') store(null);
  });
}

export function useAccount() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((x) => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return account;
}
/** The signed-in person's own play style (call beside useAccount, which redraws when it arrives). */
export const myCard = () => card;
export const myLast = () => last;
export const myFounder = () => founder;
export const myHonor = () => honor;
export const myBadges = () => Object.entries(badges ?? {}).sort((a, b) => b[1] - a[1]) as [BadgeId, number][];
export const mySince = () => since;
export const myPersona = () => persona;
export const isKept = () => kept;
