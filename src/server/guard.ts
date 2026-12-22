// Everything a stranger can send passes through here first: who they are, how often they may ask,
// and handlers that survive any payload (one bad message must never stop the server).
import { randomInt } from 'node:crypto';
import type { Socket } from 'socket.io';

type Headers = Record<string, string | string[] | undefined>;
const one = (h: string | string[] | undefined) => (Array.isArray(h) ? h[0] : h)?.trim();

/** The caller's address. Cloudflare (in front of Render) sets cf-connecting-ip itself, so a caller cannot fake it;
 *  the start of x-forwarded-for can be anything the caller likes, so only its last hop is used. */
export function clientIp(headers: Headers, address: string): string {
  const ip = one(headers['cf-connecting-ip']) || one(headers['x-forwarded-for'])?.split(',').pop()?.trim() || address;
  // one IPv6 customer owns a whole /64: count it as one caller
  return ip.includes(':') && !ip.includes('.') ? ip.split(':').slice(0, 4).join(':') : ip.slice(0, 64);
}

/** Allows `max` uses per key in each window. */
export function createLimiter(max: number, windowMs: number) {
  const used = new Map<string, { n: number; until: number }>();
  return {
    take(key: string, now = Date.now()) {
      if (used.size > 5000) for (const [k, v] of used) if (v.until <= now) used.delete(k);
      const u = used.get(key);
      if (!u || u.until <= now) { used.set(key, { n: 1, until: now + windowMs }); return true; }
      return ++u.n <= max;
    },
    /** Used up for now? (asks without using) */
    spent(key: string, now = Date.now()) { const u = used.get(key); return !!u && u.until > now && u.n >= max; },
  };
}

/** A budget that refills steadily: bursts are fine, floods are not. */
export function createBudget(perSecond: number, burst: number) {
  let left = burst, at = Date.now();
  return (cost = 1, now = Date.now()) => {
    left = Math.min(burst, left + ((now - at) / 1000) * perSecond);
    at = now;
    if (left < cost) return false;
    left -= cost;
    return true;
  };
}

/** A room code: 8 letters and digits without look-alikes (0/O, 1/I/L), about 850 billion possibilities. */
const CODE = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const roomCode = () => Array.from({ length: 8 }, () => CODE[randomInt(CODE.length)]).join('');

/** A room's seat for a token; words every object answers to ("constructor") are not tokens. */
export const seatOf = (tokens: Record<string, string> | undefined, t: unknown): string | undefined =>
  (tokens && typeof t === 'string' && Object.hasOwn(tokens, t) ? tokens[t] : undefined);

export type Reply = (r: unknown) => void;
/** Listens on a socket so that a missing payload, a missing callback or an error inside cannot take the server down. */
export function createOn(sock: Socket, spend: (cost: number) => boolean) {
  return (event: string, cost: number, fn: (a: Record<string, unknown>, ack: Reply) => void) => {
    sock.on(event, (...args: unknown[]) => {
      const last = args[args.length - 1];
      const ack: Reply = typeof last === 'function' ? (last as Reply) : () => {};
      if (!spend(cost)) return ack({ ok: false, error: 'Too many requests. Wait a moment.' });
      const a = args[0] && typeof args[0] === 'object' ? (args[0] as Record<string, unknown>) : {};
      try { fn(a, ack); } catch (e) {
        console.error(`${event} failed:`, e);
        ack({ ok: false, error: 'Bad request' });
      }
    });
  };
}
