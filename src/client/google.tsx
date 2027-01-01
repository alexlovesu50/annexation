// Signing in with Google, without any script of theirs in the game: the page goes over to Google and comes back with a
// signed note in its address (src/server/google.ts checks it). Shown only where the server has a client ID.
import { useEffect, useState } from 'react';
import { linkedWith, savedGames, socket, takeGoogle, useAccount, forgetAccount } from './account';
import { say, type M } from './guide/say';
import { t } from './i18n';
import { pushToast } from './motion';

const KEY = 'annexation-google', SOON = 15 * 60_000;
type Aim = 'in' | 'link' | 'delete';
type Answer = { ok: true; token?: string; ticket?: string; me: never } | { ok: false; error: string };
const G = {
  go: ['Continue with Google', 'Google로 계속하기', 'Продолжить с Google', '使用 Google 继续'],
  link: ['Connect Google', 'Google 연결', 'Подключить Google', '关联 Google'], off: ['Disconnect Google', 'Google 연결 끊기', 'Отключить Google', '取消关联 Google'],
  linked: ['Connected. You can now sign in with Google.', '연결했어요. 이제 Google로 로그인할 수 있어요.', 'Готово. Теперь можно входить через Google.', '已关联，现在可以用 Google 登录。'],
  unlinked: ['Disconnected. Sign in with your ID and password.', '연결을 끊었어요. 아이디와 비밀번호로 로그인하세요.', 'Отключено. Входите с ID и паролем.', '已取消关联，请用账号和密码登录。'],
  gone: ['Your account has been deleted.', '계정을 삭제했어요.', 'Ваш аккаунт удалён.', '你的账号已删除。'],
  inside: ['Google sign-in does not work inside this app. Open the game in Chrome or Safari.', '이 앱 안에서는 Google 로그인이 안 돼요. 크롬이나 사파리에서 열어 주세요.', 'Внутри этого приложения вход через Google не работает. Откройте игру в Chrome или Safari.', '此应用内无法使用 Google 登录，请在 Chrome 或 Safari 中打开游戏。'],
  hello: ['Signed in', '로그인했어요', 'Вы вошли', '已登录'], or: ['or', '또는', 'или', '或'],
} satisfies Record<string, M>;
/** Google refuses browsers that are built into other apps. */
const INSIDE = /KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|\bLine\/|; wv\)/i.test(navigator.userAgent);

/** What came back: being looked at, or somebody new who has to choose an ID, or what went wrong. */
export type Back = { k: 'none' } | { k: 'busy' } | { k: 'new'; ticket: string } | { k: 'done' } | { k: 'error'; text: string };
let back: Back = { k: 'none' }; const subs = new Set<() => void>();
const set = (b: Back) => { back = b; subs.forEach((f) => f()); };
export const settle = () => set({ k: 'none' });
export function useBackFromGoogle() { const [, f] = useState(0); useEffect(() => { const g = () => f((n) => n + 1); subs.add(g); g(); return () => { subs.delete(g); }; }, []); return back; }
const ask = (ev: string, x: unknown) => new Promise<Answer>((done) => { const go = () => socket.timeout(12000).emit(ev, x, (e: unknown, r: Answer) => done(e ? { ok: false, error: 'The server did not answer. Try again.' } : r)); if (socket.connected) go(); else socket.once('connect', go); });

let id: string | null | undefined, asked: Promise<void> | null = null;
function useId() {
  const [x, f] = useState(id);
  useEffect(() => { let on = true; (asked ??= fetch('/api/signin').then((r) => r.json()).then((r) => { id = typeof r.google === 'string' ? r.google : null; }).catch(() => { asked = null; })).then(() => { if (on) f(id); }); return () => { on = false; }; }, []);
  return x;
}
const random = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
function leave(aim: Aim) {
  const state = random(), nonce = random(); try { localStorage.setItem(KEY, JSON.stringify({ state, nonce, aim, at: Date.now() })); } catch { return; }
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: id!, redirect_uri: location.origin + '/', response_type: 'id_token', scope: 'openid email', nonce, state, prompt: 'select_account' }));
}

/** On start: the note is taken out of the address at once, and counts only if this browser asked for it a moment ago. */
if (typeof location !== 'undefined') (() => {
  const h = new URLSearchParams(location.hash.slice(1)), state = h.get('state'); if (!state || !(h.has('id_token') || h.has('error'))) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  let was: { state: string; nonce: string; aim: Aim; at: number } | null = null; try { was = JSON.parse(localStorage.getItem(KEY) ?? 'null'); localStorage.removeItem(KEY); } catch { /* private mode */ }
  if (!was || was.state !== state || Date.now() - was.at > SOON || h.has('error')) return;   // gave up at Google's, or not ours
  void comeBack(was.aim, { credential: h.get('id_token'), nonce: was.nonce });
})();
async function comeBack(aim: Aim, note: object) {
  set({ k: 'busy' });
  const r = await ask(aim === 'in' ? 'auth:google' : 'auth:google-' + aim, { ...note, ...(aim === 'in' ? { games: savedGames() } : linkedWith()) });
  if (!r.ok) { set({ k: 'error', text: r.error }); pushToast(t(r.error), 'error', 5000); return; }
  if (aim === 'delete') { forgetAccount(); pushToast(say(G.gone), 'info', 4000); } else if (aim === 'link') { takeGoogle(r.me); pushToast(say(G.linked), 'info', 4000); }
  else if (r.ticket) { set({ k: 'new', ticket: r.ticket }); return; } else { takeGoogle(r.me, r.token); pushToast(say(G.hello), 'info', 2500); }
  set({ k: aim === 'in' ? 'done' : 'none' });
}
/** The ID somebody new has chosen. Returns what is wrong with it. */
export async function chooseId(ticket: string, name: string): Promise<string | null> {
  const r = await ask('auth:google-new', { ticket, name, games: savedGames() }); if (!r.ok) return r.error; takeGoogle(r.me, r.token); return null;
}

const Mark = () => <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>;
/** The way in with Google, with "or" under it. Nothing where the site has none. */
export function GoogleIn() {
  const has = useId(), b = useBackFromGoogle(); if (!has) return null;
  return <div className="ggl" data-notr>{INSIDE ? <small className="muted">{say(G.inside)}</small> : <button type="button" className="gbtn" disabled={b.k === 'busy'} onClick={() => leave('in')}><Mark />{say(G.go)}</button>}<span className="ggl-or">{say(G.or)}</span></div>;
}
/** In the profile of somebody signed in: connects Google to the account, or lets go of it again. */
export function GoogleLink({ on, only }: { on: boolean; only: boolean }) {
  const has = useId(), a = useAccount(); if (!has || !a || (on && only) || (!on && INSIDE)) return null;
  const off = async () => { const r = await ask('auth:google-unlink', linkedWith()); if (r.ok) { takeGoogle(r.me); pushToast(say(G.unlinked), 'info', 4000); } else pushToast(t(r.error), 'error', 4000); };
  return <button type="button" className="gbtn" data-notr onClick={() => (on ? void off() : leave('link'))}><Mark />{say(on ? G.off : G.link)}</button>;
}
/** Deleting an account that only Google opens: Google asks who is there first. */
export const deleteWithGoogle = () => { if (id) leave('delete'); else void fetch('/api/signin').then((r) => r.json()).then((r) => { id = r.google; if (id) leave('delete'); }).catch(() => {}); };
