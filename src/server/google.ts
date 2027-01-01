// Signing in with Google. The browser comes back from Google with a signed note (an ID token) that says which Google account
// it was; here the signature, the sender, the addressee and the age of the note are checked, with Google's own public keys.
// Needs no secret: only the client ID that Google gave this site (GOOGLE_CLIENT_ID). Of the note only who it is about is used.
// https://developers.google.com/identity/openid-connect/reference
import { createHash, createPublicKey, randomBytes, verify, type JsonWebKey } from 'node:crypto';

const KEYS = 'https://www.googleapis.com/oauth2/v3/certs', FROM = ['https://accounts.google.com', 'accounts.google.com'];
const SLACK = 60, TICKET_MS = 15 * 60_000;
type Key = JsonWebKey & { kid?: string; alg?: string };
type Fetch = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;
const json = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>;
/** What is kept of a Google account: enough to know it again, and not its number. */
const mark = (sub: string) => createHash('sha256').update('google ' + sub).digest('hex');

export function createGoogle(clientId: string | undefined, get: Fetch = (u) => fetch(u, { signal: AbortSignal.timeout(6000) })) {
  let keys: Key[] = [], at = 0; const used = new Map<string, number>(), tickets = new Map<string, { who: string; until: number }>();
  async function keyOf(kid: unknown) {
    const old = Date.now() - at; let k = keys.find((x) => x.kid === kid);
    // Google changes its keys every few days: an unknown one is asked for, but not more than once a minute
    if (old > 6 * 3_600_000 || (!k && old > 60_000)) { const r = await get(KEYS); if (r.ok) { keys = ((await r.json()) as { keys?: Key[] }).keys ?? []; at = Date.now(); k = keys.find((x) => x.kid === kid); } }
    return k;
  }
  return {
    /** The client ID, for the page; undefined: this site has none and offers no such way in. */
    id: clientId || undefined,
    /** Whose note this is, or null. `nonce`: what the browser sent along, so that nobody can hand in a note made for somebody else's visit. Each counts once. */
    async check(credential: unknown, nonce: unknown): Promise<string | null> {
      if (!clientId || typeof credential !== 'string' || credential.length > 4096 || typeof nonce !== 'string' || nonce.length < 20) return null;
      const p = credential.split('.'); if (p.length !== 3) return null;
      try {
        const head = json(p[0]), c = json(p[1]), now = Date.now() / 1000; if (head.alg !== 'RS256') return null;
        if (!FROM.includes(c.iss as string) || c.aud !== clientId || c.nonce !== nonce || typeof c.sub !== 'string' || !c.sub) return null;
        if (typeof c.exp !== 'number' || c.exp < now - SLACK || typeof c.iat !== 'number' || c.iat > now + SLACK) return null;
        const k = await keyOf(head.kid); if (!k || k.kty !== 'RSA') return null;
        if (!verify('RSA-SHA256', Buffer.from(p[0] + '.' + p[1]), createPublicKey({ key: k, format: 'jwk' }), Buffer.from(p[2], 'base64url'))) return null;
        for (const [x, until] of used) if (until < now) used.delete(x);
        const one = mark(c.nonce as string); if (used.has(one)) return null; used.set(one, c.exp + SLACK);
        return mark(c.sub);
      } catch (e) { console.error('Google sign-in:', (e as Error).message); return null; }
    },
    /** For somebody new: good for choosing an ID within a quarter of an hour. */
    ticket(who: string) { const now = Date.now(); for (const [k, v] of tickets) if (v.until < now) tickets.delete(k); const t = randomBytes(24).toString('hex'); tickets.set(t, { who, until: now + TICKET_MS }); return t; },
    /** Whose ticket it is; it stays good until `spend`, so that a taken ID can be changed for another. */
    holder(t: unknown) { const x = typeof t === 'string' ? tickets.get(t) : undefined; return x && x.until > Date.now() ? x.who : null; },
    spend(t: unknown) { tickets.delete(t as string); },
  };
}
