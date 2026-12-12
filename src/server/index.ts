// Authoritative game server: rooms, reconnects, action validation, persistence.
import express from 'express';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import { addPlayer, applyAction, createGame, redactFor, tick } from '../shared/engine';
import type { Action, GameState } from '../shared/types';
import { TILES } from '../shared/map';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA_DIR = join(ROOT, '.data');
const DATA_FILE = join(DATA_DIR, 'rooms.json');
// In dev (`--dev`) the Vite client owns PORT and proxies /socket.io to 3001.
const DEV = process.argv.includes('--dev');
const PORT = Number(DEV ? process.env.ANNEX_SERVER_PORT ?? 3001 : process.env.PORT ?? 3001);

interface Room { state: GameState; tokens: Record<string, string> } // token -> playerId
const rooms = new Map<string, Room>();

function load() {
  if (!existsSync(DATA_FILE)) return;
  try {
    const raw = JSON.parse(readFileSync(DATA_FILE, 'utf8')) as Record<string, Room>;
    // rooms saved on an older map layout cannot be resumed
    for (const [id, r] of Object.entries(raw)) if (r.state.tiles.length === TILES.length) rooms.set(id, r);
    console.log(`Loaded ${rooms.size} rooms`);
  } catch (e) { console.error('Could not load rooms', e); }
}
let saveTimer: NodeJS.Timeout | null = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(DATA_FILE, JSON.stringify(Object.fromEntries(rooms)));
  }, 1000);
}
load();

const app = express();
const dist = join(ROOT, 'dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(join(dist, 'index.html')));
}
const http = createServer(app);
const io = new Server(http, { cors: { origin: true } });

const code = () => randomBytes(3).toString('hex').toUpperCase();
const token = () => randomBytes(16).toString('hex');

function broadcast(roomId: string) {
  const room = rooms.get(roomId);
  if (!room) return;
  for (const [, sock] of io.of('/').sockets) {
    if (sock.data.roomId !== roomId) continue;
    sock.emit('state', redactFor(room.state, sock.data.playerId));
  }
  save();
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

type Ack = (r: { ok: boolean; error?: string; roomId?: string; token?: string; playerId?: string }) => void;

io.on('connection', (sock) => {
  sock.on('create', ({ name }: { name: string }, ack: Ack) => {
    const roomId = code();
    const pid = 'p1';
    const t = token();
    rooms.set(roomId, { state: createGame(roomId, pid, String(name || 'Host')), tokens: { [t]: pid } });
    bind(sock, roomId, pid);
    ack({ ok: true, roomId, token: t, playerId: pid });
    broadcast(roomId);
  });

  sock.on('join', ({ roomId, name }: { roomId: string; name: string }, ack: Ack) => {
    const room = rooms.get(String(roomId).toUpperCase());
    if (!room) return ack({ ok: false, error: 'Room not found' });
    if (room.state.phase !== 'lobby') return ack({ ok: false, error: 'Game already started — use your rejoin link' });
    const pid = `p${room.state.players.length + 1}`;
    try { addPlayer(room.state, pid, String(name || 'Player')); } catch (e) { return ack({ ok: false, error: (e as Error).message }); }
    room.state.version++;
    const t = token();
    room.tokens[t] = pid;
    bind(sock, room.state.id, pid);
    ack({ ok: true, roomId: room.state.id, token: t, playerId: pid });
    broadcast(room.state.id);
  });

  sock.on('resume', ({ roomId, token: t }: { roomId: string; token: string }, ack: Ack) => {
    const room = rooms.get(String(roomId).toUpperCase());
    const pid = room?.tokens[t];
    if (!room || !pid) return ack({ ok: false, error: 'Session expired' });
    bind(sock, room.state.id, pid);
    ack({ ok: true, roomId: room.state.id, token: t, playerId: pid });
    broadcast(room.state.id);
  });

  sock.on('action', (action: Action, ack: Ack) => {
    const { roomId, playerId } = sock.data as { roomId?: string; playerId?: string };
    const room = roomId ? rooms.get(roomId) : undefined;
    if (!room || !playerId) return ack?.({ ok: false, error: 'Not in a room' });
    const r = applyAction(room.state, playerId, action);
    if (!r.ok) return ack?.({ ok: false, error: r.error });
    room.state = r.state;
    ack?.({ ok: true });
    broadcast(room.state.id);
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
    const next = tick(room.state, now);
    if (next) { room.state = next; broadcast(id); }
  }
}, 1000);

http.listen(PORT, () => console.log(`Annexation server on http://localhost:${PORT}`));
