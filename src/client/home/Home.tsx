// The home screen: the Earth at daybreak, the rooms you have a seat in, and beside them the way into a new one.
// Profile, look back and how to play are quieter doors; each opens a panel.
import { Suspense, lazy, useEffect, useState } from 'react';
import type { GameRecord } from '../../shared/character';
import { login, logout, myCard, myFounder, myHonor, myLast, register, useAccount } from '../account';
import { useBack, useBackTrap } from '../back';
import { CharacterCard, Medal, OwnBadges } from '../end/badges';
import type { Flow } from '../guide/Inauguration';
import { O } from '../guide/office';
import { ENDING, FINISHED, LOOKBACK, bare, say } from '../guide/say';
import { useKept } from '../guide/state';
import { why } from '../help';
import { LangToggle, getLang } from '../i18n';
import { InstallApp } from '../InstallApp';
import { Emblem } from '../Intro';
import { Skeleton, pushToast } from '../motion';
import { createRoom, forgetGame, joinRoom, peekGames, resumeGame, savedGames, type GameStatus, type SavedGame } from '../net';
import { DeleteAccount, PrivacyLink } from '../Safety';
import { SettingsButton } from '../SettingsPanel';
import { Icon, type IconName } from '../ui-icons';
import { Earth } from './Earth';
import { SkinPicker } from './SkinPicker';
import { H, PANELS, type PanelId } from './text';

const Handbook = lazy(() => import('../guide/Handbook').then((m) => ({ default: m.Handbook })));
const DOORS: [PanelId, IconName][] = [['me', 'people'], ['past', 'trophy'], ['learn', 'book']];

export function Home({ begin }: { begin: (f: Flow) => void }) {
  const fresh = !useKept().office;   // has not taken office on this device yet: the start is told, not filled in
  const games = useSavedGames(), { going } = games;
  const invited = new URLSearchParams(location.search).get('join') ?? '';
  const [open, setOpen] = useState<PanelId | null>(invited ? 'join' : null);
  const close = () => setOpen(null);
  useBack(!!open && open !== 'learn', close);
  useBackTrap(!!open, () => {});
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open]);
  return (
    <div className="home">
      <Earth />
      <header className="home-top"><Emblem size={34} /><h1 data-notr>ANNEXATION</h1></header>
      <div className="home-tools"><LangToggle /><SettingsButton /></div>
      <main className={'home-main' + (going.length ? '' : ' none')} data-notr>
        <p className="home-say">{say(O.homeText)}</p>
        {going.length > 0 && (
          <section className="rooms" aria-label={say(H.rooms)}>
            <h2>{say(H.rooms)}<span>{going.length}</span></h2>
            <Rooms list={going} games={games} />
          </section>
        )}
        <div className="home-go">
          <button className="primary" onClick={() => (fresh ? begin({ to: 'create' }) : setOpen('found'))}>{say(fresh ? H.office : PANELS.found)}</button>
          <button onClick={() => setOpen('join')}>{say(PANELS.join)}</button>
        </div>
      </main>
      <nav className="home-doors" aria-label={say(H.menu)} data-notr>
        {DOORS.map(([id, icon]) => <button key={id} onClick={() => setOpen(id)}><Icon n={icon} size={17} /><span>{say(PANELS[id])}</span></button>)}
      </nav>
      <footer className="home-foot"><InstallApp /><PrivacyLink /><small data-notr>v{__APP_VERSION__}</small></footer>
      {open === 'learn' ? <Suspense fallback={null}><Handbook onClose={close} /></Suspense> : open && (
        <div className="modal-back" onClick={close}>
          <div className="modal homepanel" role="dialog" aria-label={say(PANELS[open])} onClick={(e) => e.stopPropagation()}>
            <div className="row"><h3 className="grow" data-notr>{say(PANELS[open])}</h3><button className="small" onClick={close} aria-label="Close">✕</button></div>
            {(open === 'found' || open === 'join') && <Enter kind={open} fresh={fresh} invited={invited} begin={begin} />}
            {open === 'me' && <><AccountBox /><SkinPicker /></>}
            {open === 'past' && <Past games={games} />}
          </div>
        </div>
      )}
    </div>
  );
}

/** Making a room, or going into a friend's. */
function Enter({ kind, fresh, invited, begin }: { kind: 'found' | 'join'; fresh: boolean; invited: string; begin: (f: Flow) => void }) {
  const account = useAccount();
  const [name, setName] = useState(() => localStorage.getItem('annexation-name') ?? account?.name ?? '');
  const [room, setRoom] = useState(invited.toUpperCase());
  const ask = !fresh;   // someone new gives their name while taking office
  const missing = why([ask && !name, 'Enter your name first'], [kind === 'join' && !room, 'Enter the room code']);
  const go = () => {
    if (missing) return;
    if (fresh) return begin(kind === 'join' ? { to: 'join', room } : { to: 'create' });
    localStorage.setItem('annexation-name', name);
    if (kind === 'join') joinRoom(room, name); else createRoom(name);
  };
  return (
    <form className="col" style={{ gap: 10 }} onSubmit={(e) => { e.preventDefault(); go(); }}>
      <p data-notr>{say(kind === 'join' ? H.joinText : H.foundText)}</p>
      {kind === 'join' && <input className="code" placeholder="Room code" value={room} onChange={(e) => setRoom(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" />}
      {ask && <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} />}
      <button type="submit" className="primary" disabled={!!missing} data-why={missing}>{kind === 'join' ? 'Join' : 'Create room'}</button>
    </form>
  );
}

/** Sign in (optional): your games then follow you to any device. */
function AccountBox() {
  const account = useAccount();
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (account) return (
    <div className="col" style={{ gap: 10 }}><div className="row">
      <span className="grow"><b data-notr="">{account.name}</b> <span className="muted">· <span>Your games are saved to your account.</span></span></span>
      <button className="small" onClick={logout}>Sign out</button></div>
      <OwnBadges p={{ founder: myFounder(), honor: myHonor() }} />
      {myCard() && <CharacterCard card={myCard()!} mine />}
      <DeleteAccount />
    </div>
  );
  const go = async (fn: typeof login) => {
    setBusy(true); setErr('');
    const r = await fn(id.trim(), pw);
    setBusy(false);
    if (!r.ok) setErr(r.error); else { setPw(''); pushToast('Signed in', 'info', 2500); }
  };
  return (
    <form className="col" style={{ gap: 10 }} onSubmit={(e) => { e.preventDefault(); go(login); }}>
      <p className="muted" style={{ margin: 0 }}>Playing as a guest. Sign in to keep your games on any device.</p>
      <div className="row" style={{ gap: 8 }}>
        <input placeholder="ID" autoComplete="username" value={id} onChange={(e) => setId(e.target.value)} maxLength={20} style={{ flex: 1 }} />
        <input placeholder="Password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} maxLength={200} style={{ flex: 1 }} />
      </div>
      {err && <div className="warnv" style={{ fontSize: 13 }}>{err}</div>}
      <div className="row" style={{ gap: 8 }}>
        <button type="submit" className="primary" disabled={busy || !id || !pw} data-why={why([busy, 'Working…'], [!id, 'Enter your ID and password'], [!pw, 'Enter your ID and password'])}>Sign in</button>
        <button type="button" disabled={busy || !id || !pw} data-why={why([busy, 'Working…'], [!id, 'Enter your ID and password'], [!pw, 'Enter your ID and password'])} data-tip="New ID: 3-20 letters, numbers or _. Password: at least 8 characters." onClick={() => go(register)}>Create account</button>
      </div>
    </form>
  );
}

interface Games { going: SavedGame[]; over: SavedGame[]; status: Record<string, GameStatus>; forget: (g: SavedGame) => void }
/** The games this device or account has a seat in, and how far along each is. */
function useSavedGames(): Games {
  const [, redraw] = useState(0);
  const [status, setStatus] = useState<Record<string, GameStatus>>({});
  const list = savedGames(), key = list.map((g) => g.roomId + g.token).join();
  const [beat, tick] = useState(0);   // asked again now and then: friends come in, turns pass
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) tick((n) => n + 1); }, 20000); return () => clearInterval(t); }, []);
  useEffect(() => {
    let live = true;
    peekGames(list).then((st) => {
      if (!live) return;
      // games the server no longer has are gone for good
      st.filter((x) => !x.exists).forEach((x) => { const g = list.find((y) => y.roomId === x.roomId); if (g) forgetGame(g.roomId, g.token); });
      setStatus(Object.fromEntries(st.map((x) => [x.roomId, x])));
    });
    return () => { live = false; };
  }, [key, beat]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = (g: SavedGame) => status[g.roomId]?.phase === 'gameover';
  return { going: list.filter((g) => !done(g)), over: list.filter(done), status, forget: (g) => { forgetGame(g.roomId, g.token); redraw((n) => n + 1); } };
}

const STAGE = { lobby: H.lobby, setup: H.setup, econ: H.econ, mil: H.mil, gameover: H.over };
const ago = (at: number) => {
  const m = Math.max(0, (Date.now() - at) / 60000), f = new Intl.RelativeTimeFormat(getLang(), { numeric: 'auto', style: 'short' });
  return m < 1 ? say(H.now) : m < 60 ? f.format(-Math.floor(m), 'minute') : m < 1440 ? f.format(-Math.floor(m / 60), 'hour') : f.format(-Math.floor(m / 1440), 'day');
};
/** The rooms, one under the other: how far along each is, who is in it and how the land is shared out. */
function Rooms({ list, games }: { list: SavedGame[]; games: Games }) {
  return <ul className="roomlist" data-notr>{list.map((g) => <Room key={g.roomId + g.token} g={g} st={games.status[g.roomId]} forget={() => games.forget(g)} />)}</ul>;
}
function Room({ g, st, forget }: { g: SavedGame; st?: GameStatus; forget: () => void }) {
  const [sure, setSure] = useState(false);   // the first tap on the cross only asks
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t); }, [sure]);
  const phase = st?.phase, over = phase === 'gameover', nations = st?.nations ?? [], held = nations.filter((n) => n.lands > 0);
  const stage = phase && say(STAGE[phase.split('_')[0] as keyof typeof STAGE]);
  const where = over ? (st?.winner ? say(H.winner, { a: st.winner }) : stage) : st?.turn && phase !== 'lobby' ? `${say(H.turn, { n: st.turn })} · ${stage}` : stage;
  return (
    <li className={'room' + (over ? ' over' : '')}>
      <button className="room-in" onClick={() => resumeGame(g)}>
        <span className="room-1"><b>{g.roomId}</b>{st?.due && <em>{say(H.due)}</em>}{st && !st.alive && !over && phase !== 'lobby' && <em className="fell">{say(H.fell)}</em>}<small>{ago(g.at)}</small></span>
        <span className="room-2"><Skeleton ready={!!st} width="55%">{where}</Skeleton><i>{say(over ? (st?.recap ? LOOKBACK : ENDING) : H.go)} ›</i></span>
        <span className="room-3">{nations.map((n, i) => <span key={i} className={(n.you ? 'you' : '') + (n.fallen ? ' fallen' : '')}><i style={{ background: n.color }} />{bare(n.name)}</span>)}</span>
        {held.length > 0 && <span className="room-4" aria-hidden>{held.map((n, i) => <i key={i} style={{ background: n.color, flexGrow: n.lands }} />)}</span>}
      </button>
      <button className={'room-x' + (sure ? ' sure' : '')} aria-label={say(H.drop)} data-tip={say(H.dropWhy)} onClick={() => (sure ? forget() : setSure(true))}>{sure ? say(H.drop) : '✕'}</button>
    </li>
  );
}

/** Finished games that can still be opened, then the account's record of the older ones. */
function Past({ games }: { games: Games }) {
  const older = (myLast() ?? []).filter((r) => !games.over.some((g) => g.roomId === r.roomId));
  if (!games.over.length && !older.length) return <p data-notr>{say(H.pastText)}</p>;
  return (
    <>
      {games.over.length > 0 && <><h4 data-notr>{say(FINISHED)}</h4><Rooms list={games.over} games={games} /></>}
      {older.length > 0 && <><h4 data-notr>{say(H.record)}</h4><ul className="record" data-notr>{older.map((r) => <Rec key={r.roomId + r.at} r={r} />)}</ul></>}
    </>
  );
}
const Rec = ({ r }: { r: GameRecord }) => (
  <li className={r.won ? 'won' : ''}>
    <span className="grow"><b>{r.won ? say(H.won) : say(H.place, { n: r.place, m: r.of })}</b><small className="muted">{new Date(r.at).toLocaleDateString(getLang())} · {say(H.turns, { n: r.turns })}</small></span>
    <span className="row" style={{ gap: 4 }}>{r.badges.slice(0, 4).map((b) => <Medal key={b} id={b} size={24} />)}</span>
  </li>
);
