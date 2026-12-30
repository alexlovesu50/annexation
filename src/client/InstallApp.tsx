// Getting the game onto the phone. One line on the home screen (and on an opened invitation), in sight at once,
// with the way that works where the page is open:
//  - Chrome and the like: the browser's own install window, on one tap (browsers never allow it without a tap)
//  - inside KakaoTalk, Instagram and other apps: those cannot install, so the page is opened in the real browser
//  - iPhone, and browsers without that window: the taps to make, in the install panel. /install leads straight there.
import { useEffect, useState } from 'react';
import { say, type M } from './guide/say';

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: InstallEvent | null = null;
let state: 'unknown' | 'absent' | 'installed' = 'unknown';
const listeners = new Set<() => void>(), tell = () => listeners.forEach((f) => f());
export const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

type Where = 'ios' | 'android' | 'desktop';
export const whereIs = (ua: string, touchMac = false): Where => (/iPad|iPhone|iPod/.test(ua) || touchMac ? 'ios' : /Android/.test(ua) ? 'android' : 'desktop');
/** The app whose built-in browser shows the page, if any: nothing can be installed from there. */
export const insideApp = (ua: string) => (/KAKAOTALK/i.test(ua) ? 'kakao' : /\bLine\//.test(ua) ? 'line' : /FBAN|FBAV|Instagram|NAVER\(inapp|DaumApps|Snapchat|MicroMessenger|BytedanceWebview|musical_ly|; wv\)/i.test(ua) ? 'other' : null);
/** The address that leaves the app for the phone's browser; null where only the person can do it. */
export function outside(ua: string, url: string): string | null {
  const app = insideApp(ua);
  if (app === 'kakao') return `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
  if (app === 'line') return `${url}${url.includes('?') ? '&' : '?'}openExternalBrowser=1`;
  if (app && /Android/.test(ua)) return `intent://${url.replace(/^https?:\/\//, '')}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
  return null;
}
const here = () => whereIs(navigator.userAgent, navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallEvent; state = 'absent'; tell(); });
  window.addEventListener('appinstalled', () => { deferred = null; state = 'installed'; tell(); });
  // already on this phone, but opened in the browser: nothing to offer
  const ask = (navigator as { getInstalledRelatedApps?: () => Promise<unknown[]> }).getInstalledRelatedApps;
  (ask ? ask.call(navigator).catch(() => []) : Promise.resolve([])).then((x) => { if (state === 'unknown') state = x.length ? 'installed' : 'absent'; tell(); });
}
function useInstall() {
  const [, bump] = useState(0);
  useEffect(() => { const f = () => bump((n) => n + 1); listeners.add(f); f(); return () => { listeners.delete(f); }; }, []);
  return { ready: !!deferred, state };
}
/** The browser's own install window. */
async function prompt() {
  const d = deferred; if (!d) return;
  await d.prompt(); await d.userChoice.catch(() => {});
  if (deferred === d) deferred = null;   // it can be shown only once
  tell();
}
const leave = () => { const u = new URL(location.href); u.searchParams.set('install', '1'); return outside(navigator.userAgent, u.href); };

const T = {
  title: ['Install the app', '앱으로 설치하기', 'Приложение Annexation', '安装应用'],
  why: ['Full screen, straight from your home screen', '홈 화면에서 바로, 전체 화면으로', 'Во весь экран, со значка', '从主屏幕直接全屏打开'],
  whyInside: ['Opens in your browser first', '브라우저로 먼저 열어 드려요', 'Сначала откроется браузер', '先在浏览器中打开'],
  go: ['Install', '설치', 'Установить', '安装'],
  later: ['Not now', '나중에', 'Не сейчас', '以后再说'],
  about: ['The same game and the same account, opened from an icon on your home screen. No app store needed.', '게임도 계정도 그대로예요. 스토어를 거치지 않고 홈 화면 아이콘으로 바로 열어요.', 'Та же игра и тот же аккаунт, но со значка на главном экране. Магазин приложений не нужен.', '同样的游戏、同样的账号，从主屏幕图标直接打开，无需应用商店。'],
  done: ['Installed. Open it from the Annexation icon.', '설치했어요. Annexation 아이콘으로 열어 보세요.', 'Готово. Открывайте игру со значка Annexation.', '已安装。请从 Annexation 图标打开。'],
  open: ['Open in browser', '브라우저로 열기', 'Открыть в браузере', '在浏览器中打开'],
  inside: ['This app cannot install it. Open the page in your browser and install it there.', '지금 보고 있는 앱 안에서는 설치할 수 없어요. 브라우저로 열어서 설치하세요.', 'Из этого приложения установить нельзя. Откройте страницу в браузере и установите там.', '当前应用内无法安装，请在浏览器中打开后安装。'],
} satisfies Record<string, M>;
const STEPS: Record<Where | 'inside', M[]> = {
  ios: [
    ['Tap the Share button (a square with an arrow up). On newer iPhones it is inside the ⋯ menu.', '공유 버튼(위쪽 화살표가 있는 네모)을 누르세요. 최신 iPhone은 ⋯ 메뉴 안에 있어요.', 'Нажмите «Поделиться» (квадрат со стрелкой вверх). На новых iPhone эта кнопка в меню ⋯.', '点按“共享”按钮（带向上箭头的方框）。较新的 iPhone 在 ⋯ 菜单里。'],
    ['Choose “Add to Home Screen”.', '‘홈 화면에 추가’를 고르세요.', 'Выберите «На экран „Домой“».', '选择“添加到主屏幕”。'],
    ['Tap “Add”.', '‘추가’를 누르면 끝이에요.', 'Нажмите «Добавить».', '点按“添加”。'],
  ],
  android: [
    ['Open the browser menu (⋮ or ≡).', '브라우저 메뉴(⋮ 또는 ≡)를 여세요.', 'Откройте меню браузера (⋮ или ≡).', '打开浏览器菜单（⋮ 或 ≡）。'],
    ['Choose “Install app” or “Add to Home screen”.', '‘앱 설치’나 ‘홈 화면에 추가’를 고르세요.', 'Выберите «Установить приложение» или «Добавить на главный экран».', '选择“安装应用”或“添加到主屏幕”。'],
    ['Tap “Install”.', '‘설치’를 누르면 끝이에요.', 'Нажмите «Установить».', '点按“安装”。'],
  ],
  desktop: [
    ['Open this page in Chrome or Edge.', 'Chrome이나 Edge로 이 페이지를 여세요.', 'Откройте эту страницу в Chrome или Edge.', '用 Chrome 或 Edge 打开此页面。'],
    ['Click the install icon at the right end of the address bar.', '주소창 오른쪽 끝의 설치 아이콘을 누르세요.', 'Нажмите значок установки справа в адресной строке.', '点击地址栏右侧的安装图标。'],
  ],
  inside: [
    ['Open the menu of this app (⋯ or ⋮).', '이 앱의 메뉴(⋯ 또는 ⋮)를 여세요.', 'Откройте меню этого приложения (⋯ или ⋮).', '打开此应用的菜单（⋯ 或 ⋮）。'],
    ['Choose “Open in browser”.', '‘브라우저로 열기’를 고르세요.', 'Выберите «Открыть в браузере».', '选择“在浏览器中打开”。'],
  ],
};
const Picture = ({ size }: { size: number }) => <img src="/icons/icon-192.png?v=4" alt="" width={size} height={size} />;

const HUSH = 'annex.noinstall', MONTH = 30 * 86400e3;
/** Is there anything to offer here? On a computer only when the browser can really do it. */
function useOffer() {
  const { ready, state } = useInstall();
  return !standalone() && (ready || state === 'installed' ? ready : state === 'absent' && here() !== 'desktop');
}
/** The line on the home screen. Put away, it stays away for a month; the small link at the foot remains. */
export function InstallRow({ more, keep }: { more: () => void; keep?: boolean }) {
  const offer = useOffer(), { state } = useInstall();
  const [began] = useState(state), [hushed, hush] = useState(() => Date.now() - Number(localStorage.getItem(HUSH) ?? 0) < MONTH);
  const done = state === 'installed' && began !== 'installed' && !standalone();
  if (hushed || !(offer || done)) return null;
  const inside = !!insideApp(navigator.userAgent), way = inside ? leave() : null;
  return (
    <div className="getapp" data-notr>
      <Picture size={40} />
      <span className="getapp-say"><b>{say(T.title)}</b><small>{say(done ? T.done : inside ? T.whyInside : T.why)}</small></span>
      {!done && <button type="button" className="getapp-go" onClick={() => { if (way) location.href = way; else if (deferred) void prompt(); else more(); }}>{say(T.go)}</button>}
      {!keep && <button type="button" className="getapp-x" aria-label={say(T.later)} onClick={() => { localStorage.setItem(HUSH, String(Date.now())); hush(true); tell(); }}>✕</button>}
    </div>
  );
}
/** The small link at the foot of the home screen, once the line has been put away. */
export function InstallLink({ more }: { more: () => void }) {
  const offer = useOffer(), hushed = Date.now() - Number(localStorage.getItem(HUSH) ?? 0) < MONTH;
  return offer && hushed ? <button className="linkish" data-notr onClick={more}>{say(T.title)}</button> : null;
}
/** The install panel: one button where the browser can do it, the taps to make where it cannot. */
export function InstallPanel() {
  const { ready, state } = useInstall();
  const [waited, setWaited] = useState(false);   // the browser may need a moment before it offers its window
  useEffect(() => { const t = setTimeout(() => setWaited(true), 2500); return () => clearTimeout(t); }, []);
  const inside = !!insideApp(navigator.userAgent), way = inside ? leave() : null, on = here();
  const done = standalone() || (state === 'installed' && !ready), steps = STEPS[inside ? 'inside' : on];
  return (
    <div className="getapp-panel" data-notr>
      <div className="getapp-top"><Picture size={64} /><p>{say(done ? T.done : inside ? T.inside : T.about)}</p></div>
      {done ? null : way ? <button className="primary" onClick={() => { location.href = way; }}>{say(T.open)}</button>
        : ready ? <button className="primary" onClick={() => void prompt()}>{say(T.go)}</button>
          : waited || inside || on === 'ios' ? <ol className="installsteps">{steps.map((x, i) => <li key={i}>{say(x)}</li>)}</ol>
            : <button className="primary" disabled><span className="spin" /></button>}
    </div>
  );
}

// An invitation opened in the browser, then the app installed: the app starts without the link, so the room code waits for it.
const INVITE = 'annex.invite';
export function invitation() {
  const code = new URLSearchParams(location.search).get('join') ?? '';
  try {
    if (code && !standalone()) localStorage.setItem(INVITE, JSON.stringify({ code, at: Date.now() }));
    if (code || !standalone()) return code;
    const kept = JSON.parse(localStorage.getItem(INVITE) ?? 'null') as { code: string; at: number } | null;
    localStorage.removeItem(INVITE);
    return kept && Date.now() - kept.at < 86400e3 ? kept.code : '';
  } catch { return code; }
}
