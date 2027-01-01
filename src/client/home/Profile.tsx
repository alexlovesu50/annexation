// The profile: how you have played so far, laid out in full, and on a tab of its own what you like to say of yourself.
import { useState } from 'react';
import { characterOf, type GameRecord } from '../../shared/character';
import { AGES, ETHNICITIES, GENDERS, NATIONS, type Persona } from '../../shared/persona';
import { describeMe, isKept, keepInAccount, login, logout, myBadges, myCard, myFounder, myHonor, myLast, myPersona, mySince, myWays, register, useAccount } from '../account';
import { BADGE, CHARACTER, Medal, NameBadges, OwnBadges, TraitBars } from '../end/badges';
import { say, type M } from '../guide/say';
import { why } from '../help';
import { getLang } from '../i18n';
import { pushToast, useGlide } from '../motion';
import { DeleteAccount } from '../Safety';
import { Carved, Slab } from '../stone/Stone';
import { ColorPicker } from './ColorPicker';
import { GoogleIn, GoogleLink } from '../google';
import { SkinPicker } from './SkinPicker';
import { AGE, ETHNICITY, GENDER, H } from './text';

export function Profile() {
  const account = useAccount();
  const [tab, setTab] = useState<'record' | 'me'>('record');
  const glide = useGlide<HTMLDivElement>();
  return (
    <>
      <div className="subtabs proftabs" role="tablist" ref={glide} data-notr>
        {(['record', 'me'] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={(e) => { setTab(t); e.currentTarget.closest('.homepanel')?.scrollTo(0, 0); }}>{say(t === 'record' ? H.tabRecord : H.tabMe)}</button>)}
      </div>
      {tab === 'me' ? <About /> : account ? <Record name={account.name} /> : <><p data-notr>{say(H.guest)}</p><SignIn /></>}
    </>
  );
}

const num = (x: number) => x.toLocaleString(getLang(), { maximumFractionDigits: 1 });
function Record({ name }: { name: string }) {
  const card = myCard(), last = myLast() ?? [], badges = myBadges(), since = mySince(), c = card && CHARACTER[characterOf(card)];
  const mean = last.reduce((a, r) => a + r.place, 0) / (last.length || 1);
  const stats: [M, string][] = card ? [
    [H.sPlayed, num(card.games)], [H.sWon, num(card.wins)], [H.sRate, `${Math.round((100 * card.wins) / card.games)}%`],
    [H.sPlace, num(mean)], [H.sTurns, num(last.reduce((a, r) => a + r.turns, 0))], [H.sBest, say(H.turns, { n: Math.max(0, ...last.map((r) => r.turns)) })]] : [];
  return (
    <div className="prof" data-notr>
      <Carved className={`plate st-${getLang()}`} words={since ? say(H.since, { d: new Date(since).toLocaleDateString(getLang(), { year: 'numeric', month: 'long', day: 'numeric' }) }) : ''} own={name} cut={{ tone: 'white', fine: true, large: true }}>
        {(myHonor() || myFounder()) && <span className="st-keep plate-badges"><NameBadges p={{ founder: myFounder(), honor: myHonor() }} size={40} /></span>}
        <span className="plate-name"><b className={name.length > 14 ? 'long' : ''}>{name}</b>{since && <small>{say(H.since, { d: new Date(since).toLocaleDateString(getLang(), { year: 'numeric', month: 'long', day: 'numeric' }) })}</small>}</span>
      </Carved>
      <OwnBadges p={{ founder: myFounder(), honor: myHonor() }} />
      {!card ? <p>{say(H.none)}</p> : <>
        <dl className="prof-stats">{stats.map(([k, v]) => <div key={k[0]}><dt>{say(k)}</dt><dd>{v}</dd></div>)}</dl>
        {card.games > last.length && <small className="muted">{say(H.recent, { n: last.length })}</small>}
        <section><h4>{say(H.style)}</h4><b className="prof-style">{say(c!.name)}</b><p>{say(c!.about)}</p><TraitBars t={card} /></section>
        {badges.length > 0 && <section><h4>{say(H.badges)}</h4><ul className="cc-list">{badges.map(([id, n]) => <li key={id}><Medal id={id} size={26} /><span>{say(BADGE[id].name)}</span>{n > 1 && <small className="muted">×{n}</small>}</li>)}</ul></section>}
        {last.length > 0 && <section><h4>{say(H.latest)}</h4><ul className="record">{last.map((r) => <Rec key={r.roomId + r.at} r={r} />)}</ul></section>}
      </>}
      <div className="prof-acct row"><Slab onClick={logout}>{say(H.signOut)}</Slab><GoogleLink on={myWays().google} only={myWays().nopw} /><DeleteAccount /></div>
    </div>
  );
}

/** One finished game: how it ended and the badges it brought. */
export const Rec = ({ r }: { r: GameRecord }) => (
  <li className={r.won ? 'won' : ''}>
    <span className="grow"><b>{r.won ? say(H.won) : say(H.place, { n: r.place, m: r.of })}</b><small className="muted">{new Date(r.at).toLocaleDateString(getLang())} · {say(H.turns, { n: r.turns })}</small></span>
    <span className="row" style={{ gap: 4 }}>{r.badges.slice(0, 4).map((b) => <Medal key={b} id={b} size={24} />)}</span>
  </li>
);

/** Age, gender, ethnicity, nationality and the leader's skin: every one may be left open. */
function About() {
  const account = useAccount(), me = myPersona(), child = me.age === 'u14', lang = getLang();
  const names = new Intl.DisplayNames([lang], { type: 'region' });
  const nations = NATIONS.map((c) => [c, names.of(c) ?? c] as const).sort((a, b) => a[1].localeCompare(b[1], lang));
  const set = (k: keyof Persona, v: string) => { const x: Record<string, string | undefined> = { ...me }; if (v) x[k] = v; else delete x[k]; describeMe(x as Persona); };
  const pick = (k: keyof Persona, label: M, list: readonly (readonly [string, string])[]) => (
    <label><span>{say(label)}</span><select value={me[k] ?? ''} onChange={(e) => set(k, e.target.value)}><option value="">{say(H.unsaid)}</option>{list.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
  );
  return (
    <div className="prof about" data-notr>
      <p>{say(H.onlyYou)}</p>
      <div className="about-grid">
        {pick('age', H.age, AGES.map((x) => [x, say(AGE[x])]))}
        {pick('gender', H.gender, GENDERS.map((x) => [x, say(GENDER[x])]))}
        {pick('ethnicity', H.ethnicity, ETHNICITIES.map((x) => [x, say(ETHNICITY[x])]))}
        {pick('nation', H.nation, nations)}
      </div>
      {account && !child ? <label className="setrow"><span className="grow">{say(H.keep)}<small className="muted">{say(H.keepText)}</small></span><input type="checkbox" className="switch" checked={isKept()} onChange={(e) => keepInAccount(e.target.checked)} /></label>
        : <small className="muted">{say(child ? H.child : H.here)}</small>}
      <ColorPicker />
      <SkinPicker />
    </div>
  );
}

/** Sign in (optional): your games then follow you to any device. */
function SignIn() {
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async (fn: typeof login) => {
    setBusy(true); setErr('');
    const r = await fn(id.trim(), pw);
    setBusy(false);
    if (!r.ok) setErr(r.error); else { setPw(''); pushToast('Signed in', 'info', 2500); }
  };
  const missing = why([busy, 'Working…'], [!id || !pw, 'Enter your ID and password']);
  return (
    <form className="col" style={{ gap: 10 }} onSubmit={(e) => { e.preventDefault(); go(login); }}>
      <p className="muted" style={{ margin: 0 }}>Playing as a guest. Sign in to keep your games on any device.</p>
      <GoogleIn />
      <div className="row" style={{ gap: 8 }}>
        <input placeholder="ID" autoComplete="username" value={id} onChange={(e) => setId(e.target.value)} maxLength={20} style={{ flex: 1 }} />
        <input placeholder="Password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} maxLength={200} style={{ flex: 1 }} />
      </div>
      {err && <div className="warnv" style={{ fontSize: 13 }}>{err}</div>}
      <div className="row" style={{ gap: 8 }}>
        <button type="submit" className="primary" disabled={!!missing} data-why={missing}>Sign in</button>
        <button type="button" disabled={!!missing} data-why={missing} data-tip="New ID: 3-20 letters, numbers or _. Password: at least 8 characters." onClick={() => go(register)}>Create account</button>
      </div>
    </form>
  );
}
