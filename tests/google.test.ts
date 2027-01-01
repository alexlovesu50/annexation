// Signing in with Google: only a note that Google signed, for this site, for this visit and still fresh opens an account.
import { describe, expect, it } from 'vitest';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAccounts } from '../src/server/accounts';
import { createGoogle } from '../src/server/google';

const ID = 'site.apps.googleusercontent.com', real = generateKeyPairSync('rsa', { modulusLength: 2048 }), other = generateKeyPairSync('rsa', { modulusLength: 2048 });
const keys = async () => ({ ok: true, json: async () => ({ keys: [{ ...real.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' }] }) });
const b = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url'), fresh = () => randomBytes(16).toString('hex');
function note(nonce: string, over: Record<string, unknown> = {}, head: Record<string, unknown> = {}, key = real.privateKey) {
  const now = Math.floor(Date.now() / 1000), t = b({ alg: 'RS256', kid: 'k1', ...head }) + '.' + b({ iss: 'https://accounts.google.com', aud: ID, sub: '1234567890', iat: now, exp: now + 3600, nonce, email: 'someone@example.com', ...over });
  return t + '.' + sign('RSA-SHA256', Buffer.from(t), key).toString('base64url');
}
const accounts = () => { const f = join(mkdtempSync(join(tmpdir(), 'annex-ggl-')), 'accounts.json'); return { f, a: createAccounts(f) }; };

describe('a note from Google', () => {
  it('counts once, and is always of the same person', async () => {
    const g = createGoogle(ID, keys), n = fresh(), x = note(n), who = await g.check(x, n); expect(who).toMatch(/^[0-9a-f]{64}$/); expect(await g.check(x, n)).toBeNull();
    const m = fresh(); expect(await g.check(note(m), m)).toBe(who); const o = fresh(); expect(await g.check(note(o, { sub: '99' }), o)).not.toBe(who);
  });
  it('is refused when anything about it is wrong', async () => {
    const g = createGoogle(ID, keys), now = Math.floor(Date.now() / 1000);
    for (const over of [{ aud: 'another' }, { iss: 'https://evil.example' }, { exp: now - 600 }, { iat: now + 900 }, { sub: '' }, { nonce: fresh() }]) { const n = fresh(); expect(await g.check(note(n, over), n)).toBeNull(); }
    for (const head of [{ alg: 'none' }, { alg: 'HS256' }, { kid: 'k9' }]) { const n = fresh(); expect(await g.check(note(n, {}, head), n)).toBeNull(); }
    const n = fresh(); expect(await g.check(note(n, {}, {}, other.privateKey), n)).toBeNull(); const good = note(n), [h, , s] = good.split('.'); expect(await g.check([h, b({ sub: '1' }), s].join('.'), n)).toBeNull();
    for (const bad of [null, '', 'a.b.c', {}, 'x'.repeat(5000)]) expect(await g.check(bad, n)).toBeNull(); expect(await g.check(good, undefined)).toBeNull();
    expect(await createGoogle(undefined, keys).check(good, n)).toBeNull(); expect(createGoogle('').id).toBeUndefined();
    expect(await g.check(good, n)).not.toBeNull();   // the failures used nothing up
  });
  it('gives somebody new a ticket for choosing an ID', () => { const g = createGoogle(ID, keys), t = g.ticket('who'); expect(g.holder(t)).toBe('who'); expect(g.holder('nope')).toBeNull(); g.spend(t); expect(g.holder(t)).toBeNull(); });
});

describe('an account with Google', () => {
  it('opens without a password, and never with an empty one', () => {
    const { f, a } = accounts(); expect(a.google('w1', [])).toBeNull(); const r = a.registerGoogle('w1', 'Newcomer', []); expect(r.ok && r.me.google && r.me.nopw).toBe(true);
    for (const pw of ['', 'undefined', 'password1']) expect(a.login('Newcomer', pw, [], 'ip').ok).toBe(false);
    expect(a.registerGoogle('w2', 'newcomer', []).ok).toBe(false); expect(a.registerGoogle('w1', 'Another', []).ok).toBe(false); expect(a.registerGoogle('w3', 'x', []).ok).toBe(false);
    const again = createAccounts(f).google('w1', [{ roomId: 'AAA', token: 't', playerId: 'p1', at: 1 }]); expect(again?.ok && again.me.games.length).toBe(1); expect(readFileSync(f, 'utf8')).not.toContain('example.com');
  });
  it('can be added to an account with a password and taken off again, but not the last way in', () => {
    const { a } = accounts(), r = a.register('Old_hand', 'correct horse', []), t = r.ok ? r.token : ''; expect(a.linkGoogle('nope', 'w1').ok).toBe(false); expect(a.linkGoogle(t, 'w1').ok).toBe(true);
    const g = a.google('w1', []); expect(g?.ok && g.me.name).toBe('Old_hand'); expect(g?.ok && g.me.nopw).toBeFalsy(); const n = a.registerGoogle('w2', 'Second', []); expect(a.linkGoogle(n.ok ? n.token : '', 'w1').ok).toBe(false);
    expect(a.unlinkGoogle(t).ok).toBe(true); expect(a.google('w1', [])).toBeNull(); expect(a.unlinkGoogle(n.ok ? n.token : '').ok).toBe(false);
  });
  it('is deleted only by the Google account that opens it', () => {
    const { a } = accounts(), n = a.registerGoogle('w1', 'Leaver', []), t = n.ok ? n.token : ''; expect(a.remove(t, '', 'ip').ok).toBe(false); expect(a.remove(t, undefined, 'ip', 'w2').ok).toBe(false); expect(a.remove(t, undefined, 'ip', 'w1').ok).toBe(true); expect(a.google('w1', [])).toBeNull();
    const p = a.register('Plain_one', 'correct horse', []); expect(a.remove(p.ok ? p.token : '', undefined, 'ip', 'w1').ok).toBe(false);
  });
});
