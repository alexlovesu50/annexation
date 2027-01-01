// The first thing somebody new sees: an account, then a face. Without one a game lives on this device only and no record
// is kept. Who is signed in never sees it again; a guest is asked once on each device.
import { useEffect, useState, type ReactNode } from 'react';
import { login, register, useAccount } from '../account';
import { GoogleIn, chooseId, settle, useBackFromGoogle } from '../google';
import { say, type M } from '../guide/say';
import { t } from '../i18n';
import { Glide } from '../motion';
import { savedGames } from '../net';
import { Stone } from '../stone/Stone';
import { ColorPicker } from './ColorPicker';
import { SkinPicker } from './SkinPicker';

const GUEST = 'annexation-welcome';
export const isGuest = () => { try { return localStorage.getItem(GUEST) === 'guest'; } catch { return true; } };
const W = {
  fresh: ['Sign up', '가입하기', 'Регистрация', '注册'], back: ['Sign in', '로그인', 'Вход', '登录'],
  why: ['With an account you go on with your games on any device, and your record and badges build up.', '계정이 있으면 어느 기기에서든 이어서 할 수 있고, 전적과 뱃지가 쌓여요.', 'С аккаунтом можно продолжать игры на любом устройстве, а статистика и значки сохраняются.', '有了账号，就能在任何设备上继续游戏，并积累战绩和徽章。'],
  moved: ['Your {n} games on this device go with you.', '이 기기에 있는 게임 {n}개도 계정으로 옮겨져요.', 'Игры на этом устройстве ({n}) перейдут в аккаунт.', '本设备上的{n}局游戏也会转入账号。'],
  hello: ['Good to see you again. Your games are waiting.', '다시 만나 반가워요. 하던 게임이 기다리고 있어요.', 'С возвращением. Ваши игры ждут.', '欢迎回来，你的游戏在等你。'],
  id: ['ID', '아이디', 'Логин', '账号'], idHow: ['3 to 20 letters, numbers or _', '한글, 영문, 숫자, _ 3~20자', 'От 3 до 20 латинских букв, цифр или _', '3至20个字母、数字或_'],
  pw: ['Password', '비밀번호', 'Пароль', '密码'], pwHow: ['At least 8 characters', '8자 이상', 'Не меньше 8 символов', '至少8个字符'],
  next: ['Next', '다음', 'Далее', '下一步'], guest: ['Play as a guest', '게스트로 하기', 'Играть как гость', '以游客身份游玩'],
  guestWhy: ['Games stay on this device only.', '게임이 이 기기에만 남아요.', 'Игры останутся только на этом устройстве.', '游戏仅保存在本设备上。'],
  pick: ['Choose an ID', '아이디 정하기', 'Выберите ID', '选择账号'], pickWhy: ['From now on you sign in with Google. Nobody in the game sees your Google account.', '앞으로는 Google로 로그인하면 돼요. Google 계정은 게임 안의 누구에게도 보이지 않아요.', 'Теперь вы входите через Google. Ваш аккаунт Google в игре никто не видит.', '以后用 Google 登录即可。游戏中没有人能看到你的 Google 账户。'],
  cancel: ['Back', '뒤로', 'Назад', '返回'],
  me: ['Your profile', '내 프로필', 'Ваш профиль', '我的资料'], name: ['Name in the game', '게임에서 쓸 이름', 'Имя в игре', '游戏中的名字'],
  later: ['You can change all of it later in your profile.', '프로필에서 언제든 바꿀 수 있어요.', 'Всё это можно изменить позже в профиле.', '以后可在个人资料中随时更改。'], start: ['Done', '완료', 'Готово', '完成'],
} satisfies Record<string, M>;

export function Welcome({ done, above }: { done: () => void; above?: ReactNode }) {
  const [step, setStep] = useState<'account' | 'me'>('account'), [kind, setKind] = useState<'fresh' | 'back'>('fresh');
  const [id, setId] = useState(''), [pw, setPw] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [name, setName] = useState(() => localStorage.getItem('annexation-name') ?? '');
  const account = useAccount(), games = savedGames().length;
  // back from Google: known already, or new and in need of an ID
  const google = useBackFromGoogle();
  useEffect(() => { if (google.k === 'done') { settle(); done(); } }, [google.k]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = async (ticket: string) => {
    if (busy || !id.trim()) return; setBusy(true); setErr('');
    const bad = await chooseId(ticket, id.trim()); setBusy(false);
    if (bad) { setErr(bad); return; } setName((n) => n || id.trim()); setStep('me'); settle();
  };
  const enter = async () => {
    if (busy || !id.trim() || !pw) return;
    setBusy(true); setErr('');
    const r = await (kind === 'fresh' ? register : login)(id.trim(), pw);
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    setPw('');
    if (kind === 'back') done(); else { setName((n) => n || id.trim()); setStep('me'); }
  };
  const finish = () => {
    if (!name.trim()) return;
    try { localStorage.setItem('annexation-name', name.trim()); if (!account) localStorage.setItem(GUEST, 'guest'); } catch { /* private mode */ }
    done();
  };
  if (step === 'me') return (
    <main className="home-main hello" data-notr>
      <form className="col" onSubmit={(e) => { e.preventDefault(); finish(); }}>
        <h2>{say(W.me)}</h2>
        <label><span>{say(W.name)}</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoComplete="nickname" /></label>
        <ColorPicker />
        <SkinPicker />
        <small className="muted">{say(W.later)}</small>
        <Stone type="submit" disabled={!name.trim()} data-why={t('Enter your name first')}>{say(W.start)}</Stone>
      </form>
    </main>
  );
  if (google.k === 'new') return (
    <main className="home-main hello" data-notr>
      <form className="col" onSubmit={(e) => { e.preventDefault(); void choose(google.ticket); }}>
        <h2>{say(W.pick)}</h2><p>{say(W.pickWhy)}</p>
        <label><span>{say(W.id)}<small>{say(W.idHow)}</small></span><input autoCapitalize="none" spellCheck={false} autoFocus value={id} onChange={(e) => setId(e.target.value)} maxLength={20} /></label>
        {err && <div className="warnv" role="alert">{t(err)}</div>}
        <Stone type="submit" disabled={busy || !id.trim()} data-why={t(busy ? 'Working…' : 'Enter your ID and password')}>{say(W.next)}</Stone>
      </form>
      <button type="button" className="hello-guest" onClick={() => { setErr(''); settle(); }}><b>{say(W.cancel)}</b></button>
    </main>
  );
  return (
    <main className="home-main hello" data-notr>
      {above}
      <form className="col" onSubmit={(e) => { e.preventDefault(); void enter(); }}>
        <Glide className="seg">{(['fresh', 'back'] as const).map((k) => <button key={k} type="button" className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => { setKind(k); setErr(''); }}>{say(W[k])}</button>)}</Glide>
        <p>{say(kind === 'fresh' ? W.why : W.hello)}{kind === 'fresh' && games > 0 && <> {say(W.moved, { n: games })}</>}</p>
        <GoogleIn />
        <label><span>{say(W.id)}{kind === 'fresh' && <small>{say(W.idHow)}</small>}</span><input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} value={id} onChange={(e) => setId(e.target.value)} maxLength={20} /></label>
        <label><span>{say(W.pw)}{kind === 'fresh' && <small>{say(W.pwHow)}</small>}</span><input name="password" type="password" autoComplete={kind === 'fresh' ? 'new-password' : 'current-password'} value={pw} onChange={(e) => setPw(e.target.value)} maxLength={200} /></label>
        {err && <div className="warnv" role="alert">{t(err)}</div>}
        <Stone type="submit" disabled={busy || !id.trim() || !pw} data-why={t(busy ? 'Working…' : 'Enter your ID and password')}>{say(kind === 'fresh' ? W.next : W.back)}</Stone>
      </form>
      <button type="button" className="hello-guest" onClick={() => { setErr(''); setStep('me'); }}><b>{say(W.guest)}</b><small>{say(W.guestWhy)}</small></button>
    </main>
  );
}
