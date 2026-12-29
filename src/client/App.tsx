import { Fragment, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { SCENARIOS, UNITS, UNIT_ORDER, kitStacks, scenarioOf } from '../shared/data';
import type { BotStyle, GameState, StarterKit, UnitType } from '../shared/types';
import { BOT_STYLES, DEFAULT_BOT_STYLE, styleLabel } from '../shared/bot/styles';
import { HELP, TipLayer, WhyDisabled, why } from './help';
import { act, createRoom, forgetGame, joinRoom, kick, leaveRoom, onError, peekGames, rejoinLink, resumeGame, savedGames, useGame, watchClosing, type GameStatus, type SavedGame } from './net';
import { RejoinLink } from './RejoinLink';
import { UnitSymbols } from './icons';
import { InstallApp } from './InstallApp';
import { Icon } from './ui-icons';
import { backJustPressed, useBackTrap } from './back';
import { Tutorial } from './tutorial';
import { BOT_BLURB, ENDING, FINISHED, HOWTO, LOBBY, LOOKBACK, SCENE, say, sceneFacts } from './guide/say';
import { Inauguration, Office, type Flow } from './guide/Inauguration';
import { O } from './guide/office';
import { useKept } from './guide/state';
import { L, LangToggle, t } from './i18n';
import { Stone } from './stone/Stone';
import { SettingsButton } from './SettingsPanel';
import { armMusic, setScene } from './music';
import { Emblem, Intro } from './Intro';
import { Skeleton, ToastStack, pushToast, trackMagnets, trackOrigin } from './motion';
import { DeleteAccount, PrivacyLink } from './Safety';
import { Home } from './home/Home';
import { LobbyColor } from './home/ColorPicker';
import { Earth } from './home/Earth';
import { CharacterCard, NameBadges } from './end/badges';

// the game screen (3D globe, battles) loads on demand, so the home screen opens fast on phones
const loadGame = () => import('./Game');
const Game = lazy(() => loadGame().then((m) => ({ default: m.Game })));

export function App() {
  const { state, me } = useGame();
  useEffect(() => onError((e) => pushToast(e, 'error')), []);
  useEffect(() => { const a = trackOrigin(), b = trackMagnets(); return () => { a(); b(); }; }, []);
  // the main title plays on the home screen and in the waiting room; the game screen then picks the piece for each scene
  const playing = !!state && !!me && state.phase !== 'lobby';
  useEffect(() => { armMusic(); }, []);
  useEffect(() => { if (!playing) setScene('home'); }, [playing]);
  const [flow, setFlow] = useState<Flow | null>(null);   // taking office, over the home screen or the lobby
  const [intro, setIntro] = useState(true);   // the opening title, once each time the app is opened
  // fetch the game screen once the opening title is over, so joining a game is instant
  useEffect(() => { if (!intro) { const t = setTimeout(() => { loadGame().then((m) => m.prepare()).catch(() => {}); }, 600); return () => clearTimeout(t); } }, [intro]);
  // Back with nothing left to close: once more leaves the game, to the home screen or out of the app
  const asked = useRef(0);
  useBackTrap(!!state && !!me, () => {
    if (Date.now() - asked.current < 3000) { asked.current = 0; leaveRoom(); return; }
    asked.current = Date.now(); pushToast('Press Back once more to leave. The game is saved.', 'info', 2800);
  });
  useEffect(() => (state && me ? watchClosing(backJustPressed) : undefined), [!!state && !!me]); // eslint-disable-line react-hooks/exhaustive-deps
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
    <div className="center onearth">
      <Earth strip />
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
                  <span className={'pname' + (p.founder ? ' foundername' : '')}>{p.name}</span><NameBadges p={p} size={20} full />
                  {p.isBot && <span className="chip" style={{ fontSize: 11 }}>AI</span>}
                  {p.id === s.hostId && <span className="muted">(host)</span>}{p.id === me && <span className="muted">(you)</span>}
                  {!p.connected && !p.isBot && <span className="muted">· offline</span>}
                  {host && p.isBot && <button className="small" style={{ marginLeft: 'auto' }} onClick={() => act({ t: 'removeBot', id: p.id })}>Remove</button>}
                  {host && !p.isBot && p.id !== me && <KickButton id={p.id} />}
                </div>
                {p.id === me && <LobbyColor s={s} me={me} />}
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
          <label className="votelost" data-notr><span>{say(LOBBY.vote)}</span>
            <select disabled={!host} value={s.settings.outTurns ?? 0} onChange={(e) => act({ t: 'updateSettings', settings: { outTurns: Number(e.target.value) } })}>
              {[0, 2, 3, 4].map((n) => <option key={n} value={n}>{n ? say(LOBBY.voteOut, { n }) : say(LOBBY.voteStay)}</option>)}
            </select></label>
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
                <Stone disabled={s.players.length < 2} data-why={t('Needs at least two players')} onClick={() => act({ t: 'startGame' })}>{L('Start game', '게임 시작')}</Stone>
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
