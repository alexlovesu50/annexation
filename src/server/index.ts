// Authoritative game server: rooms, reconnects, action validation, persistence.
import express from 'express';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import { clientIp, createBudget, createLimiter, createOn, roomCode, seatOf } from './guard';
import { addPlayer, applyAction, createGame, redactFor, removePerson, setColor, tick } from '../shared/engine';
import { closeBook, oddities } from '../shared/engine/annals';
import { glance } from '../shared/engine/glance';
import { mendResearch } from '../shared/tech';
import { grantOldWarheads } from '../shared/engine/warhead';
import { seedAlarms } from '../shared/engine/arsenal';
import { botAction, botFallback } from '../shared/bot';
import { heldOut } from '../shared/engine/society';
import type { Action, GameState } from '../shared/types';
import { TILES } from '../shared/map';
import { OLD_RED, RED } from '../shared/data';
import { skinOf } from '../shared/people';
import { createAccounts } from './accounts';
import { createGoogle } from './google';
import { createStore } from './store';
import { createFilms } from './films';
import { withCard } from './card';
import { camera } from '../shared/engine/film';
import { openView, wegoView } from '../shared/wego/view';
import { plainParser, sendLatest } from './wire';
import { createReports, isOperator, keyTrouble, reportFrom } from './reports';
import { erasePerson, hideBlocked } from '../shared/engine/people';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
// hosting: point ANNEX_DATA_DIR at a persistent disk so games survive restarts and redeploys
const DATA_DIR = process.env.ANNEX_DATA_DIR ?? join(ROOT, '.data');
const DATA_FILE = join(DATA_DIR, 'rooms.json');
// In dev (`--dev`) the Vite client owns PORT and proxies /socket.io to 3001.
const DEV = process.argv.includes('--dev');
const PORT = Number(DEV ? process.env.ANNEX_SERVER_PORT ?? 3001 : process.env.PORT ?? 3001);

interface Room { state: GameState; tokens: Record<string, string>; seen?: number; blocks?: Record<string, string[]>; users?: Record<string, string>; kept?: boolean } // users: playerId -> account; kept: the finished game is in their careers; token -> playerId; seen = last time a person was there; blocks: who has blocked whom
const rooms = new Map<string, Room>();

function load() {
  if (!existsSync(DATA_FILE)) return;
  try {
    const raw = JSON.parse(readFileSync(DATA_FILE, 'utf8')) as Record<string, Room>;
    // rooms saved on an older map layout cannot be resumed
    for (const [id, r] of Object.entries(raw)) if (r.state.tiles.length === TILES.length) rooms.set(id, r);
    // the old red-orange looked like the orange slot: repaint it red
    for (const r of rooms.values()) for (const p of Object.values(r.state.players ?? {})) if ((p as { color?: string }).color === OLD_RED) (p as { color: string }).color = RED;
    for (const r of rooms.values()) if (r.state.players) { mendResearch(r.state); grantOldWarheads(r.state); seedAlarms(r.state); }
    // games that ended before there was a celebration and a look back get theirs now
    for (const r of rooms.values()) if (r.state.phase === 'gameover' && !r.state.finale) try { closeBook(r.state, r.seen); } catch (e) { console.error('Could not close the book of', r.state.id, e); }
    for (const r of rooms.values()) if (r.state.finale && !r.state.finale.fun) try { r.state.finale.fun = oddities(r.state, r.state.finale.since); } catch (e) { console.error('No funny records for', r.state.id, e); }
    console.log(`Loaded ${rooms.size} rooms`);
    setTimeout(() => { for (const id of rooms.keys()) scheduleBots(id); }, 1000);
  } catch (e) { console.error('Could not load rooms', e); }
}
load();
const store = createStore(DATA_FILE, rooms);
// a new version going up stops this one: nothing played in the last seconds is lost
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.once(sig, () => { try { store.flushNow(); } catch (e) { console.error('Could not save the rooms', e); } process.exit(0); });
const accounts = createAccounts(join(DATA_DIR, 'accounts.json')), google = createGoogle(process.env.GOOGLE_CLIENT_ID?.trim());
const films = createFilms(join(DATA_DIR, 'films'), rooms);
camera.shoot = films.shoot; camera.drop = films.drop;
const reports = createReports(join(DATA_DIR, 'reports.json'));

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
    'Referrer-Policy': 'no-referrer', 'Strict-Transport-Security': 'max-age=31536000' });
  next();
});
app.get('/healthz', (_req, res) => res.json({ ok: true, rooms: rooms.size, build: process.env.RENDER_GIT_COMMIT?.slice(0, 7) }));   // build: which commit is live
app.get('/api/signin', (_req, res) => void res.set('Cache-Control', 'no-store').json({ google: google.id ?? null }));   // which ways in there are
// the operator's page, with the accounts and the reports (public/admin.html); closed unless ANNEX_ADMIN_KEY is set on the server
const badKeys = createLimiter(10, 10 * 60_000);
app.post('/api/admin', express.json({ limit: '4kb' }), (req, res) => {
  const who = clientIp(req.headers, req.socket.remoteAddress ?? ''), a = (req.body ?? {}) as { key?: unknown; remove?: unknown };
  const trouble = keyTrouble(process.env.ANNEX_ADMIN_KEY);
  if (trouble) return void res.status(503).json({ ok: false, trouble });
  if (badKeys.spent(who)) return void res.status(429).json({ ok: false });
  if (!isOperator(a.key, process.env.ANNEX_ADMIN_KEY)) { badKeys.take(who); return void res.status(403).json({ ok: false }); }
  if (a.remove !== undefined) reports.remove(a.remove);
  res.set('Cache-Control', 'no-store').json({ ok: true, reports: reports.list(), ...accounts.members() });
});
app.get(['/reports', '/reports.html'], (_req, res) => res.redirect(302, '/admin'));   // its old address
const dist = join(ROOT, 'dist');
if (existsSync(dist)) {
  // the game itself, with the card that chat apps show for its address (card.ts)
  const page = () => readFileSync(join(dist, 'index.html'), 'utf8'), site = (process.env.ANNEX_URL ?? process.env.RENDER_EXTERNAL_URL ?? 'https://annexation.onrender.com').replace(/\/+$/, '');
  const game = (req: express.Request, res: express.Response) => void res.set({ 'Cache-Control': 'public, max-age=0', Vary: 'User-Agent, Accept-Language' }).type('html').send(withCard(page(), site, req.headers, req.query.join));
  app.get(['/', '/index.html'], game);
  app.use(express.static(dist, { extensions: ['html'] }));   // /privacy, /delete-account, /admin
  // pages left open since before the music was replaced still ask for it by its old name
  app.get('/assets/*', (_req, res) => void res.status(404).end());   // a missing file is not the page
  app.get('/install', (_req, res) => res.redirect(302, '/?install=1'));   // an address to hand out: opens on the install panel
  app.get('*', game);
}
const http = createServer(app);
// compress state messages: they are large, repetitive JSON
const io = new Server(http, { maxHttpBufferSize: 256 * 1024, perMessageDeflate: { threshold: 2048 }, parser: plainParser });

const token = () => randomBytes(16).toString('hex');

// Sending the whole state after every AI action floods phones late in the game (hundreds of units).
// People's own actions go out at once; AI and timer updates are merged into at most ~3 sends a second.
const SEND_GAP = 350;
const lastSent = new Map<string, number>();
const pendingSend = new Map<string, NodeJS.Timeout>();
function sendState(roomId: string) {
  const room = rooms.get(roomId);
  const t = pendingSend.get(roomId);
  if (t) { clearTimeout(t); pendingSend.delete(roomId); }
  if (!room) return;
  lastSent.set(roomId, Date.now());
  store.touch(roomId);
  for (const [, sock] of io.of('/').sockets) {
    if (sock.data.roomId !== roomId) continue;
    room.seen = Date.now();
    sendLatest(sock, () => {
      const r = rooms.get(sock.data.roomId), pid = sock.data.playerId as string;
      if (r) sock.emit('state', hideBlocked(redactFor(r.state, pid), r.blocks?.[pid]));
    });
  }
}
/** Links a seat to the account of the person in it, so others can see how they play and the game counts for them. */
function seat(room: Room, pid: string, accountToken: unknown, skin: unknown) {
  const key = accounts.keyOf(accountToken), p = room.state.players.find((x) => x.id === pid);
  if (!p) return;
  if (skin === null) delete p.skin; else p.skin = skinOf(skin) ?? p.skin;   // an older page sends none: what was chosen stays
  if (key && !room.users?.[pid] && !Object.values(room.users ?? {}).includes(key)) room.users = { ...room.users, [pid]: key };
  showCard(room, p.id);
}
function showCard(room: Room, pid: string) {
  const p = room.state.players.find((x) => x.id === pid), c = accounts.cardOf(room.users?.[pid]);
  const no = accounts.founderOf(room.users?.[pid]), honor = accounts.honorOf(room.users?.[pid]);
  if (p) { if (c) p.card = c; else delete p.card; if (no) p.founder = no; else delete p.founder; if (honor) p.honor = honor; else delete p.honor; }
}
/** Someone new gets the colour they like best, unless another person already has it. */
function dress(s: GameState, pid: string, color: unknown) {
  if (typeof color === 'string') try { setColor(s, pid, color); } catch { /* taken: the free one they were given stays */ }
}
/** A game that has just ended goes into the career of everyone who played it with an account. */
const SHORTEST = 4;
function keepCareers(room: Room) {
  const s = room.state, f = s.finale;
  if (!f || room.kept) return;
  room.kept = true;
  if (f.turn < SHORTEST) return;
  for (const [pid, key] of Object.entries(room.users ?? {})) {
    if (!f.traits[pid]) continue;
    accounts.addGame(key, { roomId: s.id, at: f.at, turns: f.turn, place: f.order.indexOf(pid) + 1, of: f.order.length, won: s.winner === pid, badges: f.badges[pid].map((b) => b.id), ...f.traits[pid] });
    showCard(room, pid);
  }
}
function broadcast(roomId: string, now = false) {
  const room = rooms.get(roomId);
  if (!room) return;
  keepCareers(room);
  const since = Date.now() - (lastSent.get(roomId) ?? 0);
  if (now || since >= SEND_GAP) sendState(roomId);
  else if (!pendingSend.has(roomId)) pendingSend.set(roomId, setTimeout(() => sendState(roomId), SEND_GAP - since));
  store.touch(roomId);
  store.save();
  scheduleBots(roomId);
}

// ---------- AI players: one action per tick so humans can follow along ----------
const botTimers = new Map<string, NodeJS.Timeout>();

function botDelay(s: GameState) {
  // an AI answering a peace offer should not keep a person waiting
  if (s.phase !== 'mil_move' && s.battles.some((b) => b.stage === 'peace' && [b.attacker, b.defender].some((o) => s.players.find((p) => p.id === o)?.isBot && !b.peaceVotes.includes(o)))) return 60;
  if (s.phase === 'mil_combat') return 450;
  if (s.phase === 'mil_move') return 700;
  return 150;
}

function scheduleBots(roomId: string) {
  const room = rooms.get(roomId);
  if (!room || botTimers.has(roomId) || !room.state.players.some((p) => p.isBot || p.ousted)) return;
  botTimers.set(roomId, setTimeout(() => { botTimers.delete(roomId); try { runBots(roomId); } catch (e) { console.error(`AI turn failed in room ${roomId}:`, e); } }, botDelay(room.state)));
}

/** Everybody moves at once: the computer nations leave people a moment to look at the map before they strike. */
const HEAD_START = 15_000, moving = new Map<string, { turn: number; at: number }>();
function holdBack(roomId: string, s: GameState) {
  if (s.phase !== 'mil_move') { moving.delete(roomId); return false; }
  let m = moving.get(roomId);
  if (m?.turn !== s.turn) moving.set(roomId, (m = { turn: s.turn, at: Date.now() }));
  return Date.now() - m.at < HEAD_START && s.players.some((p) => p.alive && !p.isBot && !p.isIndependent && !p.ousted && p.connected && !p.ready);
}

let botTurn = 0;
function runBots(roomId: string) {
  const room = rooms.get(roomId);
  if (!room || holdBack(roomId, room.state)) return;
  // rotate who moves first, so a bot watching a battle gets a say between the fighters' moves (like a person would)
  const ps = room.state.players, start = (botTurn = (botTurn + 1) % Math.max(1, ps.length));
  const owesPeace = (id: string) => room.state.phase !== 'mil_move' && room.state.battles.some((b) => b.stage === 'peace' && (b.attacker === id || b.defender === id) && !b.peaceVotes.includes(id));
  const order = [...ps.slice(start), ...ps.slice(0, start)].sort((a, b) => Number(owesPeace(b.id)) - Number(owesPeace(a.id)));
  for (const p of order) {
    if (!p.isBot && !p.ousted) continue;
    let a: Action | null = null;
    try { a = botAction(room.state, p.id); } catch (e) { console.error(`AI ${p.id} crashed`, e); }
    if (!a) continue;
    let r = applyAction(room.state, p.id, a);
    if (!r.ok) {
      console.warn(`AI ${p.id} ${a.t} rejected: ${r.error}`);
      const fb = botFallback(room.state, p.id);
      if (fb) r = applyAction(room.state, p.id, fb);
    }
    if (r.ok) { room.state = r.state; broadcast(roomId); return; }
  }
}

function setConnected(roomId: string, pid: string, connected: boolean) {
  const room = rooms.get(roomId);
  const p = room?.state.players.find((x) => x.id === pid);
  if (p) p.connected = connected;
}

function bind(sock: Socket, roomId: string, pid: string) {
  sock.data.roomId = roomId;
  sock.data.playerId = pid;
  sock.join(roomId);
  setConnected(roomId, pid, true);
}

// how much one address may ask for; a household or classroom behind one address still fits comfortably
const roomsPer = createLimiter(20, 10 * 60_000), accountsPer = createLimiter(10, 60 * 60_000), badCodes = createLimiter(20, 10 * 60_000), googlePer = createLimiter(20, 10 * 60_000);
const MAX_ROOMS = 400, MAX_SOCKETS_PER_IP = 60;
const socketsBy = new Map<string, number>();
/** Addresses the host has removed, per room. Kept in memory only, never saved. */
const keptOut = new Map<string, Set<string>>();
const reportsPer = createLimiter(10, 60 * 60_000);

function dropRoom(id: string) {
  rooms.delete(id); keptOut.delete(id); store.touch(id); films.dropRoom(id);
  clearTimeout(botTimers.get(id)); botTimers.delete(id);
  clearTimeout(pendingSend.get(id)); pendingSend.delete(id); lastSent.delete(id);
}

/** Takes the person holding seat `t` out of a game: their name, words and seat. */
function eraseSeat(roomId: string, t: string) {
  const room = rooms.get(roomId), pid = seatOf(room?.tokens, t);
  if (!room || !pid) return;
  for (const x of io.of('/').sockets.values()) if (x.data.roomId === roomId && x.data.playerId === pid) { x.data.roomId = x.data.playerId = undefined; x.emit('erased'); }
  for (const [k, id] of Object.entries(room.tokens)) if (id === pid) delete room.tokens[k];
  if (room.blocks) delete room.blocks[pid];
  if (room.users) delete room.users[pid];
  if (!erasePerson(room.state, pid)) { dropRoom(roomId); store.save(); return; }
  room.state.version++;
  broadcast(roomId, true);
}
const roomOf = (id: unknown) => (typeof id === 'string' ? rooms.get(id.toUpperCase()) : undefined);
const nameOr = (n: unknown, other: string) => (typeof n === 'string' && n.trim() ? n.trim() : other);

io.on('connection', (sock) => {
  const who = clientIp(sock.handshake.headers, sock.handshake.address);
  const open = (socketsBy.get(who) ?? 0) + 1;
  socketsBy.set(who, open);
  sock.on('disconnect', () => { const n = (socketsBy.get(who) ?? 1) - 1; if (n > 0) socketsBy.set(who, n); else socketsBy.delete(who); });
  if (open > MAX_SOCKETS_PER_IP) { sock.disconnect(true); return; }
  sock.data.ip = who;
  const on = createOn(sock, createBudget(30, 120));

  // accounts: optional sign-in that keeps a person's games on the server
  on('auth:register', 20, (a, ack) => ack(accountsPer.take(who) ? accounts.register(a.name, a.password, a.games) : { ok: false, error: 'Too many tries. Wait 10 minutes.' }));
  on('auth:login', 20, (a, ack) => ack(accounts.login(a.name, a.password, a.games, who)));
  on('auth:me', 1, (a, ack) => ack(accounts.me(a.token)));
  on('auth:games', 2, (a, ack) => ack(accounts.setGames(a.token, a.games)));
  on('auth:skin', 2, (a, ack) => ack(accounts.setSkin(a.token, a.skin)));
  on('auth:persona', 2, (a, ack) => ack(accounts.setPersona(a.token, a.persona)));
  on('auth:logout', 2, (a) => accounts.logout(a.token));
  /** With a note from Google (google.ts): goes on once it has been checked. */
  const withGoogle = (a: Record<string, unknown>, ack: (r: unknown) => void, go: (g: string) => void) => {
    if (!googlePer.take(who)) return ack({ ok: false, error: 'Too many tries. Wait 10 minutes.' });
    google.check(a.credential, a.nonce).then((g) => (g ? go(g) : ack({ ok: false, error: 'Google sign-in did not work. Try again.' }))).catch((e) => { console.error('auth:google failed:', e); ack({ ok: false, error: 'Bad request' }); });
  };
  on('auth:google', 20, (a, ack) => withGoogle(a, ack, (g) => ack(accounts.google(g, a.games) ?? { ok: true, ticket: google.ticket(g) })));
  on('auth:google-new', 20, (a, ack) => {
    const g = google.holder(a.ticket); if (!g) return ack({ ok: false, error: 'That took too long. Sign in with Google again.' });
    if (!accountsPer.take(who)) return ack({ ok: false, error: 'Too many tries. Wait 10 minutes.' });
    const r = accounts.registerGoogle(g, a.name, a.games); if (r.ok) google.spend(a.ticket); ack(r);
  });
  on('auth:google-link', 20, (a, ack) => withGoogle(a, ack, (g) => ack(accounts.linkGoogle(a.token, g))));
  on('auth:google-unlink', 5, (a, ack) => ack(accounts.unlinkGoogle(a.token)));
  on('auth:google-delete', 20, (a, ack) => withGoogle(a, ack, (g) => erase(a, ack, g)));
  on('auth:delete', 20, (a, ack) => erase(a, ack));
  const erase = (a: Record<string, unknown>, ack: (r: unknown) => void, g?: string) => {
    const key = accounts.keyOf(a.token), r = accounts.remove(a.token, a.password, who, g);
    // games older than the account's list may still show how they play
    if (r.ok) for (const room of rooms.values()) for (const [pid, k] of Object.entries(room.users ?? {})) if (k === key) { delete room.users![pid]; showCard(room, pid); room.state.version++; broadcast(room.state.id, true); }
    if (r.ok) for (const g of r.games) { try { eraseSeat(g.roomId, g.token); } catch (e) { console.error(`Could not clear a seat in room ${g.roomId}:`, e); } }
    ack(r.ok ? { ok: true } : r);
  };

  on('create', 10, (a, ack) => {
    if (rooms.size >= MAX_ROOMS || !roomsPer.take(who)) return ack({ ok: false, error: 'Too many new games right now. Try again later.' });
    let roomId = roomCode();
    while (rooms.has(roomId)) roomId = roomCode();
    const pid = 'p1';
    const t = token();
    rooms.set(roomId, { state: createGame(roomId, pid, nameOr(a.name, 'Host')), tokens: { [t]: pid } });
    dress(rooms.get(roomId)!.state, pid, a.color);
    seat(rooms.get(roomId)!, pid, a.account, a.skin);
    bind(sock, roomId, pid);
    ack({ ok: true, roomId, token: t, playerId: pid });
    broadcast(roomId, true);
  });

  on('join', 5, (a, ack) => {
    // checked before looking, so even a lucky guess is refused once someone has tried too many codes
    if (badCodes.spent(who)) return ack({ ok: false, error: 'Too many tries. Wait 10 minutes.' });
    const room = roomOf(a.roomId);
    if (!room) { badCodes.take(who); return ack({ ok: false, error: 'Room not found' }); }
    if (keptOut.get(room.state.id)?.has(who)) return ack({ ok: false, error: 'The host removed you from this game.' });
    if (room.state.phase !== 'lobby') return ack({ ok: false, error: 'Game already started — use your rejoin link' });
    let n = room.state.players.length + 1;
    while (room.state.players.some((p) => p.id === `p${n}`)) n++;
    const pid = `p${n}`;
    try { addPlayer(room.state, pid, nameOr(a.name, 'Player')); } catch (e) { return ack({ ok: false, error: (e as Error).message }); }
    dress(room.state, pid, a.color);
    room.state.version++;
    const t = token();
    room.tokens[t] = pid;
    seat(room, pid, a.account, a.skin);
    bind(sock, room.state.id, pid);
    ack({ ok: true, roomId: room.state.id, token: t, playerId: pid });
    broadcast(room.state.id, true);
  });

  // the host sends someone out of the lobby: their seat token stops working, and they cannot walk straight back in
  on('kick', 2, (a, ack) => {
    const { roomId, playerId } = sock.data as { roomId?: string; playerId?: string };
    const room = roomId ? rooms.get(roomId) : undefined;
    if (!room || !playerId) return ack({ ok: false, error: 'Not in a room' });
    try { removePerson(room.state, playerId, a.id); } catch (e) { return ack({ ok: false, error: (e as Error).message }); }
    room.state.version++;
    if (room.users) delete room.users[a.id as string];
    for (const [t, id] of Object.entries(room.tokens)) if (id === a.id) delete room.tokens[t];
    for (const x of io.of('/').sockets.values()) {
      if (x.data.roomId !== roomId || x.data.playerId !== a.id) continue;
      x.data.roomId = x.data.playerId = undefined;
      // someone on the host's own network is most likely at the same table: only taken off the list, not kept out
      if (x.data.ip !== who) keptOut.set(roomId!, (keptOut.get(roomId!) ?? new Set()).add(x.data.ip as string));
      x.emit('kicked');
    }
    ack({ ok: true });
    broadcast(roomId!, true);
  });

  // another person in the game: report them to the operator, or stop seeing what they write
  on('report', 5, (a, ack) => {
    const { roomId, playerId } = sock.data as { roomId?: string; playerId?: string };
    const room = roomId ? rooms.get(roomId) : undefined;
    if (!room || !playerId) return ack({ ok: false, error: 'Not in a room' });
    const r = reportFrom(room.state, playerId, a);
    if (!r) return ack({ ok: false, error: 'Bad request' });
    if (!reportsPer.take(who)) return ack({ ok: false, error: 'You have sent many reports. Try again in an hour.' });
    reports.add(r);
    console.log(`Report (${r.reason}) in room ${room.state.id}`);
    ack({ ok: true });
  });
  on('block', 2, (a, ack) => {
    const { roomId, playerId } = sock.data as { roomId?: string; playerId?: string };
    const room = roomId ? rooms.get(roomId) : undefined;
    if (!room || !playerId) return ack({ ok: false, error: 'Not in a room' });
    const them = room.state.players.find((p) => p.id === a.id);
    if (!them || them.id === playerId || them.isBot || them.isIndependent) return ack({ ok: false, error: 'Bad request' });
    const rest = (room.blocks?.[playerId] ?? []).filter((x) => x !== them.id);
    room.blocks = { ...room.blocks, [playerId]: a.on === false ? rest : [...rest, them.id] };
    ack({ ok: true });
    broadcast(roomId!, true);
  });

  on('resume', 3, (a, ack) => {
    const room = roomOf(a.roomId);
    const pid = seatOf(room?.tokens, a.token);
    if (!room || !pid) return ack({ ok: false, error: 'Session expired' });
    seat(room, pid, a.account, a.skin);
    bind(sock, room.state.id, pid);
    ack({ ok: true, roomId: room.state.id, token: a.token, playerId: pid });
    broadcast(room.state.id, true);
  });

  // the Home screen asks which of this device's saved games still exist (only with a valid seat token)
  on('peek', 2, (list, ack) => {
    if (!Array.isArray(list)) return ack([]);
    ack(list.slice(0, 20).map((g: { roomId?: unknown; token?: unknown } | null) => {
      const roomId = g?.roomId, room = roomOf(roomId);
      const pid = seatOf(room?.tokens, g?.token);
      if (!room || !pid) return { roomId, exists: false };
      return { roomId, exists: true, ...glance(room.state, pid) };
    }));
  });

  // a battle to watch again. Once it is over the whole field is shown; while it lasts, only what this player may see of it
  on('film', 8, (a, ack) => {
    const { roomId, playerId } = sock.data as { roomId?: string; playerId?: string };
    const room = roomId ? rooms.get(roomId) : undefined;
    if (!room || !playerId) return ack({ ok: false, error: 'Not in a room' });
    const f = room.state.films?.find((x) => x.id === a.id), b = f && room.state.battles.find((x) => x.id === f.battle);
    const lent = b?.support?.find((x) => x.by === playerId)?.side;
    const side = f?.attacker === playerId || lent === 'A' ? 'A' : f?.defender === playerId || lent === 'D' ? 'D' : null;
    const frames = f ? films.read(room.state.id, f.id).map((x) => (x.w ? { ...x, w: f.winner ? openView(x.w) : wegoView(x.w, side) } : x)) : [];
    ack(frames.length ? { ok: true, frames } : { ok: false, error: 'This battle was not recorded.' });
  });

  on('action', 1, (action, ack) => {
    const { roomId, playerId } = sock.data as { roomId?: string; playerId?: string };
    const room = roomId ? rooms.get(roomId) : undefined;
    if (!room || !playerId) return ack({ ok: false, error: 'Not in a room' });
    const out = heldOut(room.state, playerId, action as { t?: unknown });
    if (out) return ack({ ok: false, error: out });
    const r = applyAction(room.state, playerId, action as unknown as Action);
    if (!r.ok) return ack({ ok: false, error: r.error });
    room.state = r.state;
    ack({ ok: true });
    broadcast(room.state.id, true);
  });

  sock.on('disconnect', () => {
    const { roomId, playerId } = sock.data as { roomId?: string; playerId?: string };
    if (!roomId || !playerId) return;
    const still = [...io.of('/').sockets.values()].some((x) => x.id !== sock.id && x.data.roomId === roomId && x.data.playerId === playerId);
    if (!still) { setConnected(roomId, playerId, false); broadcast(roomId); }
  });
});

setInterval(() => {
  const now = Date.now();
  for (const [id, room] of rooms) {
    try {
      const next = tick(room.state, now);
      if (next) { room.state = next; broadcast(id); }
      else if (moving.has(id)) scheduleBots(id);
    } catch (e) { console.error(`tick failed in room ${id}:`, e); } // one broken room must not stop the server
  }
}, 1000);

// forget rooms nobody has opened for a week, so a hosted server stays small
const DAY = 86_400_000;
function prune() {
  const now = Date.now();
  for (const [id, r] of rooms) {
    if (!r.seen) { r.seen = now; store.touch(id); } // rooms saved before this field existed get a fresh week
    if (now - r.seen > 7 * DAY && ![...io.of('/').sockets.values()].some((s) => s.data.roomId === id)) {
      dropRoom(id);
      console.log(`Pruned room ${id}`);
    }
  }
  store.save();
  reports.prune();
}
setInterval(prune, 3_600_000);

http.listen(PORT, () => console.log(`Annexation server on http://localhost:${PORT}`));
