import { Fragment, Suspense, lazy, useEffect, useState } from 'react';
import { SCENARIOS, UNITS, UNIT_ORDER, kitStacks, scenarioOf } from '../shared/data';
import type { BotStyle, GameState, StarterKit, UnitType } from '../shared/types';
import { BOT_STYLES, DEFAULT_BOT_STYLE, styleLabel } from '../shared/bot/styles';
import { HELP, TipLayer, WhyDisabled, why } from './help';
import { act, createRoom, forgetGame, joinRoom, kick, leaveRoom, onError, peekGames, rejoinLink, resumeGame, savedGames, useGame, type GameStatus, type SavedGame } from './net';
import { RejoinLink } from './RejoinLink';
import { UnitSymbols } from './icons';
import { InstallApp } from './InstallApp';
import { Icon } from './ui-icons';
import { useBackTrap } from './back';
import { Tutorial } from './tutorial';
import { BOT_BLURB, ENDING, FINISHED, HOWTO, LOBBY, LOOKBACK, SCENE, say, sceneFacts, FOUNDER, HONOR } from './guide/say';
import { Inauguration, Office, type Flow } from './guide/Inauguration';
import { O } from './guide/office';
import { useKept } from './guide/state';
import { LangToggle } from './i18n';
import { SettingsButton } from './SettingsPanel';
import { armMusic, setScene } from './music';
import { Emblem, Intro } from './Intro';
import { Skeleton, ToastStack, pushToast, trackMagnets, trackOrigin } from './motion';
import { DeleteAccount, PrivacyLink } from './Safety';
import { login, logout, myCard, myFounder, myHonor, register, useAccount } from './account';
import { CharacterCard, Founder, Honor, NameBadges } from './end/badges';

// the game screen (3D globe, battles) loads on demand, so the home screen opens fast on phones
const loadGame = () => import('./Game');
const Handbook = lazy(() => import('./guide/Handbook').then((m) => ({ default: m.Handbook })));
const Game = lazy(() => loadGame().then((m) => ({ default: m.Game })));

export function App() {
  const { state, me } = useGame();
  useEffect(() => onError((e) => pushToast(e, 'error')), []);
  useEffect(() => { const a = trackOrigin(), b = trackMagnets(); return () => { a(); b(); }; }, []);
  // the main theme plays from the home screen on; the game screen then picks the piece for each scene
  const playing = !!state && !!me && state.phase !== 'lobby';
  useEffect(() => { armMusic(); }, []);
  useEffect(() => { if (!playing) setScene('nation'); }, [playing]);
  const [flow, setFlow] = useState<Flow | null>(null);   // taking office, over the home screen or the lobby
  const [intro, setIntro] = useState(true);   // the opening title, once each time the app is opened
  // fetch the game screen once the opening title is over, so joining a game is instant
  useEffect(() => { if (!intro) { const t = setTimeout(() => { loadGame().then((m) => m.prepare()).catch(() => {}); }, 600); return () => clearTimeout(t); } }, [intro]);
  useBackTrap(!!state && !!me, () => pushToast('Nothing to close. To quit, use the Leave button.', 'info', 2500));
  return (
    <>
      <UnitSymbols />
      {!state || !me ? <Home begin={setFlow} /> : state.phase === 'lobby' ? <Lobby s={state} me={me} office={() => setFlow({ to: 'office' })} /> : <Suspense fallback={<div className="gameload"><span className="spin" /> {'Loading the map…'}</div>}><Game s={state} me={me} /></Suspense>}
      {flow && <Inauguration flow={flow} onDone={() => setFlow(null)} />}
      <ToastStack />
      <TipLayer />
      <WhyDisabled />
      {intro && <Intro onDone={() => setIntro(false)} />}
    </>
  );
}

function Home({ begin }: { begin: (f: Flow) => void }) {
  const fresh = !useKept().office;   // has not taken office on this device yet: the start is told, not filled in
  const [name, setName] = useState(() => localStorage.getItem('annexation-name') ?? '');
  const [room, setRoom] = useState(new URLSearchParams(location.search).get('join') ?? '');
  const remember = () => localStorage.setItem('annexation-name', name);
  const account = useAccount();
  const [book, setBook] = useState(false);
  useEffect(() => { if (account && !name) setName(localStorage.getItem('annexation-name') ?? account.name); }, [account]); // eslint-disable-line
  return (
    <div className="center">
      <div className="card col" style={{ gap: 16 }}>
        <div className="home-head">
          <div className="title"><Emblem size={34} className="title-emblem" />ANNEX<span>ATION</span> <span className="muted" style={{ fontSize: 13, letterSpacing: 0 }} data-notr>v{__APP_VERSION__}</span></div>
          <div className="home-tools"><LangToggle /><SettingsButton /></div>
        </div>
        {fresh ? <p style={{ margin: 0 }} data-notr>{say(O.homeText)}</p> : <p className="muted" style={{ margin: 0 }}>Grand strategy on a world map, battles on the real terrain.</p>}
        <AccountBox />
        {fresh ? <div className="col takeoffice" style={{ gap: 10 }}>
          <button className={room ? '' : 'primary'} data-notr onClick={() => begin({ to: 'create' })}>{say(O.begin)}</button>
          <div className="row"><span className="muted">or</span>
            <input placeholder="Room code" value={room} onChange={(e) => setRoom(e.target.value.toUpperCase())} style={{ flex: 1, minWidth: 0 }} />
            <button className={room ? 'primary' : ''} disabled={!room} data-why={'Enter the room code'} onClick={() => begin({ to: 'join', room })}>Join</button></div>
        </div> : <>
        <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} />
        <div className="row">
          <button className="primary" disabled={!name} data-why={'Enter your name first'} onClick={() => { remember(); createRoom(name); }}>Create room</button>
          <span className="muted">or</span>
          <input placeholder="Room code" value={room} onChange={(e) => setRoom(e.target.value.toUpperCase())} style={{ width: 110 }} />
          <button disabled={!name || !room} data-why={why([!name, 'Enter your name first'], [!room, 'Enter the room code'])} onClick={() => { remember(); joinRoom(room, name); }}>Join</button>
        </div>
        </>}
        <SavedGames key={account?.name ?? '-'} />
        <InstallApp />
        <div className="homefoot"><button className="linkish" data-notr onClick={() => setBook(true)}>📖 {say(HOWTO)}</button><PrivacyLink /></div>
        {book && <Suspense fallback={null}><Handbook onClose={() => setBook(false)} /></Suspense>}
      </div>
    </div>
  );
}

/** Sign in (optional): your games then follow you to any device. */
function AccountBox() {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (account) return (
    <div className="account"><div className="row">
      <span className="grow">👤 <b data-notr="">{account.name}</b> <span className="muted">· <span>Your games are saved to your account.</span></span></span>
      <button className="small" onClick={logout}>Sign out</button></div>
      {myHonor() && <div className="founderrow honorrow" data-notr><Honor on size={38} /><span><b>{say(HONOR.name)}</b><small className="muted">{say(HONOR.about)}</small></span></div>}
      {myFounder() && <div className="founderrow" data-notr><Founder n={myFounder()} size={38} /><span><b className="foundername">{say(FOUNDER.no, { n: myFounder()! })}</b><small className="muted">{say(FOUNDER.about)}</small></span></div>}
      {myCard() && <CharacterCard card={myCard()!} mine />}
      <DeleteAccount />
    </div>
  );
  if (!open) return (
    <div className="account row">
      <span className="grow muted">Playing as a guest. Sign in to keep your games on any device.</span>
      <button className="small primary" onClick={() => setOpen(true)}>Sign in</button>
    </div>
  );
  const go = async (fn: typeof login) => {
    setBusy(true); setErr('');
    const r = await fn(id.trim(), pw);
    setBusy(false);
    if (!r.ok) setErr(r.error); else { setPw(''); setOpen(false); pushToast('Signed in', 'info', 2500); }
  };
  return (
    <form className="account col" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); go(login); }}>
      <div className="row" style={{ gap: 8 }}>
        <input placeholder="ID" autoComplete="username" value={id} onChange={(e) => setId(e.target.value)} maxLength={20} style={{ flex: 1 }} autoFocus />
        <input placeholder="Password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} maxLength={200} style={{ flex: 1 }} />
      </div>
      {err && <div className="warnv" style={{ fontSize: 13 }}>{err}</div>}
      <div className="row" style={{ gap: 8 }}>
        <button type="submit" className="primary" disabled={busy || !id || !pw} data-why={why([busy, 'Working…'], [!id, 'Enter your ID and password'], [!pw, 'Enter your ID and password'])}>Sign in</button>
        <button type="button" disabled={busy || !id || !pw} data-why={why([busy, 'Working…'], [!id, 'Enter your ID and password'], [!pw, 'Enter your ID and password'])} data-tip="New ID: 3-20 letters, numbers or _. Password: at least 8 characters." onClick={() => go(register)}>Create account</button>
        <span className="grow" />
        <button type="button" className="small" onClick={() => { setOpen(false); setErr(''); }}>Cancel</button>
      </div>
    </form>
  );
}

/** Games this device has a seat in: continue any of them. */
function SavedGames() {
  const [list, setList] = useState<SavedGame[]>(savedGames);
  const [status, setStatus] = useState<Record<string, GameStatus>>({});
  useEffect(() => {
    let live = true;
    peekGames(list).then((st) => {
      if (!live) return;
      // games the server no longer has are gone for good
      st.filter((x) => !x.exists).forEach((x) => { const g = list.find((y) => y.roomId === x.roomId); if (g) forgetGame(g.roomId, g.token); });
      setStatus(Object.fromEntries(st.map((x) => [x.roomId, x])));
      setList(savedGames());
    });
    return () => { live = false; };
  }, []); // eslint-disable-line
  if (!list.length) return null;
  const label = (st?: GameStatus) => !st ? 'Checking…' : st.phase === 'lobby' ? 'In the lobby'
    : st.phase === 'gameover' ? `Finished${st.winner ? ` · ${st.winner} won` : ''}` : `Turn ${st.turn}${st.alive === false ? ' · your nation fell' : ''}`;
  // games still going on come first; the finished ones lie quietly below, under a heading of their own
  const over = (g: SavedGame) => status[g.roomId]?.phase === 'gameover';
  const going = list.filter((g) => !over(g));
  const sorted = [...going, ...list.filter(over)];
  return (
    <div className="col" style={{ gap: 8 }}>
      {going.length > 0 && <h3 className="savedhead">Your games</h3>}
      {sorted.map((g, i) => {
        const st = status[g.roomId], done = over(g);
        return (
          <Fragment key={g.roomId + g.token}>
          {done && i === going.length && <h3 className="savedhead" data-notr>{say(FINISHED)}</h3>}
          <div className={'savedgame' + (done ? ' done' : '')}>
            <div className="col" style={{ gap: 2, minWidth: 0, flex: 1 }}>
              <b>{g.roomId}{st?.name || g.name ? <span className="muted" style={{ fontWeight: 400 }}>{` · as ${st?.name ?? g.name}`}</span> : null}</b>
              <small className="muted"><Skeleton ready={!!st} width="60%">{label(st)}{st?.players ? ` · ${st.players.join(', ')}` : ''}</Skeleton></small>
            </div>
            {done ? <button data-notr onClick={() => resumeGame(g)}>{say(st?.recap ? LOOKBACK : ENDING)}</button> : <button className="primary" onClick={() => resumeGame(g)}>Continue</button>}
            <button className="small" aria-label="Remove from this list" data-tip="Remove from this device's list (the game itself is not deleted)."
              onClick={() => { forgetGame(g.roomId, g.token); setList(savedGames()); }}>✕</button>
          </div>
          </Fragment>
        );
      })}
    </div>
  );
}

function Lobby({ s, me, office }: { s: GameState; me: string; office: () => void }) {
  const host = s.hostId === me;
  const kit = s.settings.kit;
  const setKit = (k: StarterKit) => act({ t: 'updateSettings', settings: { kit: k } });
  const stacks = kitStacks(kit);
  // the host counts territories by how many cities each gets; the kit keeps the rule book's city tiers
  const lands = [6, 4, 2].map((n) => stacks.filter((x) => x === n).length);
  const setLands = ([a, b, c]: number[]) => setKit({ ...kit, name: 'Custom', tier3: 2 * a, tier2: 2 * (a + b), tier1: 2 * (a + b + c) });
  const invite = `${location.origin}${location.pathname}?join=${s.id}`;
  return (
    <div className="center">
      <div className="card col" style={{ gap: 14, width: 'min(720px, 100%)' }}>
        <div className="row"><h2 className="grow">Room <span className="mono" style={{ color: 'var(--accent)' }}>{s.id}</span></h2>
          <button className="small" onClick={() => navigator.clipboard?.writeText(invite)}>Copy invite link</button>
          <button className="small" onClick={leaveRoom}>Leave</button>
          <SettingsButton /></div>
        <div className="section">
          <h3><span>Players</span> ({s.players.length}/8)</h3>
          <ul className="players" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {s.players.map((p) => (
              <li key={p.id} className="prow">
                <div className="prow-main">
                  <span className="swatch" style={{ background: p.color }} />
                  <span className={'pname' + (p.founder ? ' foundername' : '')}>{p.name}</span><NameBadges p={p} size={20} />
                  {p.isBot && <span className="chip" style={{ fontSize: 11 }}>AI</span>}
                  {p.id === s.hostId && <span className="muted">(host)</span>}{p.id === me && <span className="muted">(you)</span>}
                  {!p.connected && !p.isBot && <span className="muted">· offline</span>}
                  {host && p.isBot && <button className="small" style={{ marginLeft: 'auto' }} onClick={() => act({ t: 'removeBot', id: p.id })}>Remove</button>}
                  {host && !p.isBot && p.id !== me && <KickButton id={p.id} />}
                </div>
                {!p.isBot && p.card && <CharacterCard card={p.card} />}
                {p.isBot && (host
                  ? <select className="pstyle" value={p.botStyle ?? DEFAULT_BOT_STYLE}
                      onChange={(e) => act({ t: 'setBotStyle', id: p.id, style: e.target.value as BotStyle })}>
                      {BOT_STYLES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                    </select>
                  : <span className="muted" style={{ fontSize: 12 }}>{styleLabel(p.botStyle)}</span>)}
                {p.isBot && <div className="muted pblurb" data-notr>{say(BOT_BLURB[p.botStyle ?? DEFAULT_BOT_STYLE])}</div>}
              </li>
            ))}
          </ul>
          {host && s.players.length < 8 && (
            <button className="small" style={{ alignSelf: 'flex-start', marginTop: 8 }} onClick={() => act({ t: 'addBot' })}>+ Add AI player</button>
          )}
        </div>
        <Office open={office} />
        <Scenarios s={s} host={host} />
        <details className="more lobbymore">
        <summary data-notr>{say(LOBBY.details)}</summary>
        <div className="section">
          <h3>Starter kit <span className="muted" style={{ textTransform: 'none', fontWeight: 400 }} data-tip={HELP.startUnits}>ⓘ</span></h3>
          <div className="fieldlabel" data-notr>{say(LOBBY.land)}<br /><b className="landsum">{say(LOBBY.landSum, { l: stacks.length, c: stacks.reduce((n, x) => n + x, 0) })}</b></div>
          <div className="fields">
            {([6, 4, 2] as const).map((n, i) => (
              <Field key={n} label={<span data-notr>{say(LOBBY.size[i])}</span>}><KitNum host={host} v={lands[i]} on={(v) => setLands(lands.map((x, k) => (k === i ? v : x)))} /></Field>))}
          </div>
          <div className="fieldlabel" data-tip={HELP.startRes}>Starting resources</div>
          <div className="fields four">
            {(['dev', 'grain', 'iron', 'oil'] as const).map((k) => (
              <Field key={k} label={<><Icon n={k} size={13} />{k}</>}><KitNum host={host} v={kit.res[k]} on={(v) => setKit({ ...kit, name: 'Custom', res: { ...kit.res, [k]: v } })} /></Field>))}
          </div>
          <details className="kitunits">
            <summary><span>Starting units</span> ({UNIT_ORDER.reduce((n, u) => n + (kit.units[u] ?? 0), 0)})</summary>
            <div className="fields">
              {UNIT_ORDER.map((u: UnitType) => (
                <Field key={u} label={UNITS[u].name}><KitNum host={host} v={kit.units[u] ?? 0} on={(v) => setKit({ ...kit, name: 'Custom', units: { ...kit.units, [u]: v } })} /></Field>))}
            </div>
          </details>
        </div>
        <div className="section">
          <h3>Map & rules</h3>
          <div className="fields">
            <Field label={<span data-tip={HELP.sources}>Sources / resource</span>}><KitNum host={host} v={s.settings.resourcesPerType} on={(v) => act({ t: 'updateSettings', settings: { resourcesPerType: v } })} /></Field>
            <Field label={<span data-tip={HELP.independents}>Independents</span>}><KitNum host={host} v={s.settings.independents} on={(v) => act({ t: 'updateSettings', settings: { independents: v } })} /></Field>
            <Field label={<span data-tip={HELP.negotiationSec}>Negotiation (s)</span>}><KitNum host={host} v={s.settings.negotiationSeconds} on={(v) => act({ t: 'updateSettings', settings: { negotiationSeconds: v } })} /></Field>
          </div>
        </div>
        </details>
        <details className="rejoin">
          <summary>{'Play on another device'}</summary>
          <div className="col" style={{ gap: 6 }}><RejoinLink link={rejoinLink()} /></div>
        </details>
        <Tutorial id="lobby" />
        <div className="startbar">
          {host
            ? <>
                <button className="primary" disabled={s.players.length < 2} data-why={'Needs at least two players'} onClick={() => act({ t: 'startGame' })}>Start game</button>
                {s.players.length < 2 && <p className="muted startnote">{'Invite a friend or add an AI player to start.'}</p>}
              </>
            : <p className="muted startnote">Waiting for the host to start…</p>}
        </div>
      </div>
    </div>
  );
}

/** How the world begins, in one tap. Every number behind it can still be changed under the detailed settings. */
function Scenarios({ s, host }: { s: GameState; host: boolean }) {
  const now = scenarioOf(s.settings);
  return (
    <div className="section" data-notr>
      <h3>{say(LOBBY.title)}</h3>
      <div className="scenes" role="radiogroup" aria-label={say(LOBBY.title)}>
        {SCENARIOS.map(({ id, settings }, i) => (
          <button key={id} role="radio" aria-checked={now === id} className={'scene' + (now === id ? ' on' : '')} disabled={!host} onClick={() => act({ t: 'updateSettings', settings: structuredClone(settings) })}>
            <span className="sc-i" aria-hidden>{SCENE[id].icon}</span>
            <span className="sc-t"><b>{say(SCENE[id].name)}{i === 0 && <em>{say(LOBBY.first)}</em>}</b><span>{say(SCENE[id].about)}</span><small>{sceneFacts(settings)}</small></span>
          </button>))}
        {!now && <div className="scene on own"><span className="sc-i" aria-hidden>🎛️</span><span className="sc-t"><b>{say(LOBBY.own)}</b><span>{say(LOBBY.ownWhy)}</span><small>{sceneFacts(s.settings)}</small></span></div>}
      </div>
    </div>
  );
}

/** Removes a person from the lobby; the first tap only asks, so a slip of the finger does nothing. */
function KickButton({ id }: { id: string }) {
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t); }, [sure]);
  return <button className={'small' + (sure ? ' danger' : '')} style={{ marginLeft: 'auto' }} onClick={() => (sure ? kick(id) : setSure(true))}>{sure ? 'Tap again to remove' : 'Send out'}</button>;
}

function Field({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function KitNum({ v, on, host }: { v: number; on: (v: number) => void; host: boolean }) {
  const [val, setVal] = useState(String(v));
  useEffect(() => setVal(String(v)), [v]);
  return <input type="number" min={0} disabled={!host} value={val} onChange={(e) => setVal(e.target.value)}
    inputMode="numeric" onFocus={(e) => e.target.select()} onBlur={() => { const n = Math.max(0, parseInt(val, 10) || 0); if (n !== v) on(n); }} />;
}
