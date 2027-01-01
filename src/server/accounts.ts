// Player accounts: an ID and password, or an ID and a Google account (google.ts), so a person's games follow them to any device.
// Passwords are stored only as scrypt hashes; sessions only as SHA-256 hashes of their tokens.
// Accounts live in one JSON file next to the rooms (the persistent disk when hosted).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { addGame, cardOf, FOUNDERS, newCareer, type BadgeId, type Career, type GameRecord, type PlayerCard } from '../shared/character';
import { forAccount, type Persona } from '../shared/persona';
import { skinOf } from '../shared/people';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export interface AccountGame { roomId: string; token: string; playerId: string; at: number; name?: string }
interface Account { name: string; salt: string; hash: string; created: number; games: AccountGame[]; career?: Career; founder?: number; skin?: number; persona?: Persona; /** the Google account that opens it, as google.ts marks it; then the hash may be empty: no password */ google?: string }
/** `founders`: how many founding member numbers were given out. A number is never given twice, even when an account goes. */
interface Store { users: Record<string, Account>; founders?: number; sessions: Record<string, { user: string; at: number }> }
/** What only the person themself is sent. `badges`: every badge they earned; `persona`: what they asked to keep here about themself. */
export interface Me { name: string; games: AccountGame[]; card?: PlayerCard; last?: GameRecord[]; founder?: number; honor?: true; skin?: number; since?: number; badges?: Partial<Record<BadgeId, number>>; persona?: Persona; google?: true; /** it has no password */ nopw?: true }
/** What the operator sees of an account: nothing that would open it. */
export interface Member { name: string; created: number; played: number; open: number; founder?: number; honor?: true; maker?: true }
export type AuthResult = { ok: true; token?: string; me: Me } | { ok: false; error: string };

const NAME = /^[A-Za-z0-9_가-힣]{3,20}$/;
/** IDs the maker of the game gave the badge of the honorary first user to, in lower case. Only the badge is ever sent out, never the ID. */
const HONORED = new Set(['easygoin']);
/** The maker of the game: not counted among the founding members, in lower case. */
const MAKER = 'donghun';
const SESSION_DAYS = 90;
const MAX_FAILS = 8, LOCK_MS = 10 * 60_000;
/** Wrong passwords for one ID from everywhere together. High, so a prankster cannot easily lock someone else out. */
const MAX_FAILS_ID = 60;

const hashPw = (pw: string, salt: string) => scryptSync(pw, salt, 64).toString('hex');
const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

function cleanGames(list: unknown): AccountGame[] {
  if (!Array.isArray(list)) return [];
  const out: AccountGame[] = [];
  for (const g of list.slice(0, 40)) {
    if (!g || typeof g !== 'object') continue;
    const { roomId, token, playerId, at, name } = g as Record<string, unknown>;
    if (typeof roomId !== 'string' || typeof token !== 'string' || typeof playerId !== 'string') continue;
    if (roomId.length > 12 || token.length > 64 || playerId.length > 12) continue;
    out.push({ roomId, token, playerId, at: typeof at === 'number' ? at : Date.now(), ...(typeof name === 'string' ? { name: name.slice(0, 20) } : {}) });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, 20);
}

export function createAccounts(file: string) {
  let store: Store = { users: {}, sessions: {} };
  if (existsSync(file)) {
    try { store = { users: {}, sessions: {}, ...JSON.parse(readFileSync(file, 'utf8')) }; } catch (e) { console.error('Could not load accounts', e); }
  }
  // plain objects also answer to words like "constructor": these must hold only what was put in
  store.users = Object.assign(Object.create(null), store.users);
  store.sessions = Object.assign(Object.create(null), store.sessions);
  const save = () => {
    if (!existsSync(dirname(file))) mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file + '.tmp', JSON.stringify(store), { mode: 0o600 });
    renameSync(file + '.tmp', file);
  };
  const welcome = (a: Account) => { if (a.name.toLowerCase() !== MAKER && (store.founders ??= 0) < FOUNDERS) a.founder = ++store.founders; };
  // accounts older than the badge get their numbers in the order they were opened
  if (store.founders === undefined && Object.keys(store.users).length) { Object.values(store.users).sort((a, b) => a.created - b.created).forEach(welcome); save(); }
  // the maker once held a number: it is taken back and everyone after moves up one place
  const held = store.users[MAKER]?.founder;
  if (held) {
    delete store.users[MAKER].founder; store.founders!--;
    for (const a of Object.values(store.users)) if (a.founder && a.founder > held) a.founder--;
    save();
  }
  const fails = new Map<string, { n: number; until: number; at: number }>();
  const locked = (who: string) => (fails.get(who)?.until ?? 0) > Date.now();
  const failed = (who: string, max: number) => {
    const now = Date.now();
    if (fails.size > 5000) for (const [k, v] of fails) if (now - v.at > LOCK_MS && v.until < now) fails.delete(k);
    let f = fails.get(who);
    if (!f || now - f.at > LOCK_MS) f = { n: 0, until: 0, at: now };
    f.n++;
    if (f.n >= max) { f.until = now + LOCK_MS; f.n = 0; }
    fails.set(who, f);
  };
  const honored = (key: string) => (HONORED.has(key) && store.users[key] ? true : undefined);
  const me = (a: Account): Me => ({ name: a.name, games: a.games, card: cardOf(a.career), last: a.career?.last, founder: a.founder, honor: honored(a.name.toLowerCase()), skin: a.skin, since: a.created, badges: a.career?.badges, persona: a.persona, google: a.google ? true : undefined, nopw: a.hash ? undefined : true });
  const byGoogle = (who: string) => Object.keys(store.users).find((k) => store.users[k].google === who);
  /** Games this device already had join the account. */
  const join = (a: Account, games: unknown) => { const seen = new Set(a.games.map((g) => g.roomId + g.token)); a.games = cleanGames([...a.games, ...cleanGames(games).filter((g) => !seen.has(g.roomId + g.token))]); };
  const open = (key: string) => {
    const t = randomBytes(32).toString('hex'), old = Date.now() - SESSION_DAYS * 86_400_000;
    for (const [k, v] of Object.entries(store.sessions)) if (v.at < old) delete store.sessions[k];
    store.sessions[hashToken(t)] = { user: key, at: Date.now() };
    return t;
  };
  const userOf = (t: unknown) => {
    if (typeof t !== 'string' || t.length !== 64) return null;
    const s = store.sessions[hashToken(t)];
    if (!s) return null;
    if (Date.now() - s.at > SESSION_DAYS * 86_400_000) { delete store.sessions[hashToken(t)]; return null; }
    return store.users[s.user] ? s.user : null;
  };

  return {
    register(name: unknown, password: unknown, games: unknown): AuthResult {
      if (typeof name !== 'string' || !NAME.test(name)) return { ok: false, error: 'An ID is 3-20 letters, numbers or _' };
      if (typeof password !== 'string' || password.length < 8 || password.length > 200) return { ok: false, error: 'A password needs at least 8 characters' };
      const key = name.toLowerCase();
      if (store.users[key]) return { ok: false, error: 'That ID is taken' };
      const salt = randomBytes(16).toString('hex');
      store.users[key] = { name, salt, hash: hashPw(password, salt), created: Date.now(), games: cleanGames(games) };
      welcome(store.users[key]);
      const token = open(key);
      save();
      return { ok: true, token, me: me(store.users[key]) };
    },
    login(name: unknown, password: unknown, games: unknown, who: string): AuthResult {
      if (typeof name !== 'string' || typeof password !== 'string') return { ok: false, error: 'Wrong ID or password' };
      if (!NAME.test(name) || password.length > 200) return { ok: false, error: 'Wrong ID or password' };
      const key = name.toLowerCase(), ip = 'ip ' + who, id = 'id ' + key;
      if (locked(ip) || locked(id)) return { ok: false, error: 'Too many tries. Wait 10 minutes.' };
      const a = store.users[key];
      // an unknown ID takes as long as a wrong password, so the answer does not tell which IDs exist
      const h = hashPw(password, a?.salt ?? 'none');
      const ok = !!a?.hash && timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(a.hash, 'hex'));
      if (!ok) { failed(ip, MAX_FAILS); failed(id, MAX_FAILS_ID); return { ok: false, error: 'Wrong ID or password' }; }
      fails.delete(ip); fails.delete(id);
      join(a, games);
      const token = open(key);
      save();
      return { ok: true, token, me: me(a) };
    },
    /** In with a Google account; null: no account here belongs to it yet. */
    google(who: string, games: unknown): AuthResult | null {
      const key = byGoogle(who); if (!key) return null;
      const a = store.users[key]; join(a, games); const token = open(key); save();
      return { ok: true, token, me: me(a) };
    },
    registerGoogle(who: string, name: unknown, games: unknown): AuthResult {
      if (typeof name !== 'string' || !NAME.test(name)) return { ok: false, error: 'An ID is 3-20 letters, numbers or _' };
      const key = name.toLowerCase(); if (store.users[key]) return { ok: false, error: 'That ID is taken' };
      if (byGoogle(who)) return { ok: false, error: 'That Google account already has an ID' };
      store.users[key] = { name, salt: '', hash: '', created: Date.now(), games: cleanGames(games), google: who }; welcome(store.users[key]);
      const token = open(key); save();
      return { ok: true, token, me: me(store.users[key]) };
    },
    /** Lets a Google account open this one too. */
    linkGoogle(token: unknown, who: string): AuthResult {
      const key = userOf(token); if (!key) return { ok: false, error: 'Signed out' };
      const other = byGoogle(who); if (other && other !== key) return { ok: false, error: 'That Google account already has an ID' };
      store.users[key].google = who; save();
      return { ok: true, me: me(store.users[key]) };
    },
    /** Only while there is a password left to get in with. */
    unlinkGoogle(token: unknown): AuthResult {
      const key = userOf(token); if (!key) return { ok: false, error: 'Signed out' };
      if (!store.users[key].hash) return { ok: false, error: 'This account has no password' };
      delete store.users[key].google; save();
      return { ok: true, me: me(store.users[key]) };
    },
    me(token: unknown): AuthResult {
      const key = userOf(token);
      return key ? { ok: true, me: me(store.users[key]) } : { ok: false, error: 'Signed out' };
    },
    setGames(token: unknown, games: unknown): AuthResult {
      const key = userOf(token);
      if (!key) return { ok: false, error: 'Signed out' };
      store.users[key].games = cleanGames(games);
      save();
      return { ok: true, me: me(store.users[key]) };
    },
    /** The skin they chose for their leader; nothing: left to the game. */
    setSkin(token: unknown, skin: unknown): AuthResult {
      const key = userOf(token);
      if (!key) return { ok: false, error: 'Signed out' };
      const x = skinOf(skin);
      if (x === undefined) delete store.users[key].skin; else store.users[key].skin = x;
      save();
      return { ok: true, me: me(store.users[key]) };
    },
    /** What they say of themself, kept only when they asked for it; nothing, or a child's: whatever was kept goes. */
    setPersona(token: unknown, persona: unknown): AuthResult {
      const key = userOf(token);
      if (!key) return { ok: false, error: 'Signed out' };
      const x = forAccount(persona);
      if (x === undefined) delete store.users[key].persona; else store.users[key].persona = x;
      save();
      return { ok: true, me: me(store.users[key]) };
    },
    /** Deletes the account and everything in it. Asks for the password again, or for the Google account (`google`); returns its games so their seats can go too. */
    remove(token: unknown, password: unknown, who: string, google?: string): { ok: true; games: AccountGame[] } | { ok: false; error: string } {
      const key = userOf(token);
      if (!key) return { ok: false, error: 'Signed out' };
      const ip = 'ip ' + who, id = 'id ' + key, a = store.users[key];
      if (locked(ip) || locked(id)) return { ok: false, error: 'Too many tries. Wait 10 minutes.' };
      if (google !== undefined) { if (!a.google || google !== a.google) return { ok: false, error: 'That is another Google account' }; }
      else if (!a.hash || typeof password !== 'string' || password.length > 200 || !timingSafeEqual(Buffer.from(hashPw(password, a.salt), 'hex'), Buffer.from(a.hash, 'hex'))) {
        failed(ip, MAX_FAILS); failed(id, MAX_FAILS_ID);
        return { ok: false, error: 'Wrong password' };
      }
      delete store.users[key];
      for (const [k, v] of Object.entries(store.sessions)) if (v.user === key) delete store.sessions[k];
      save();
      return { ok: true, games: a.games };
    },
    /** Which account a sign-in belongs to: for the server only, never sent to anyone. */
    keyOf: (token: unknown) => userOf(token),
    /** What others may see of how this person plays. */
    cardOf: (key: string | undefined) => (key ? cardOf(store.users[key]?.career) : undefined),
    /** Their founding member number, if they were among the first. */
    founderOf: (key: string | undefined) => (key ? store.users[key]?.founder : undefined),
    /** Whether they wear the honorary badge. */
    honorOf: (key: string | undefined) => (key ? honored(key) : undefined),
    /** Everyone with an account, first come first, and the honorary IDs nobody has opened yet. For the operator only. */
    members(): { members: Member[]; awaited: string[] } {
      const members = Object.entries(store.users).sort(([, a], [, b]) => a.created - b.created).map(([key, a]): Member => ({ name: a.name, created: a.created,
        played: a.career?.games ?? 0, open: a.games.length, founder: a.founder, honor: honored(key), maker: key === MAKER || undefined }));
      return { members, awaited: [...HONORED].filter((x) => !store.users[x]) };
    },
    /** Adds a finished game to the person's career. */
    addGame(key: string, g: GameRecord) {
      const a = store.users[key];
      if (a && addGame((a.career ??= newCareer()), g)) save();
    },
    logout(token: unknown) {
      if (typeof token !== 'string' || !store.sessions[hashToken(token)]) return;
      delete store.sessions[hashToken(token)];
      save();
    },
  };
}
