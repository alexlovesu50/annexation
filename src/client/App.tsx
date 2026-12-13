import { useEffect, useState } from 'react';
import { STARTER_KITS, UNITS, UNIT_ORDER, kitStacks } from '../shared/data';
import type { BotStyle, GameState, StarterKit, UnitType } from '../shared/types';
import { BOT_STYLES, DEFAULT_BOT_STYLE, styleLabel } from '../shared/bot/styles';
import { HELP, TipLayer } from './help';
import { act, createRoom, joinRoom, leaveRoom, onError, rejoinLink, useGame } from './net';
import { Game } from './Game';
import { UnitSymbols } from './icons';
import { InstallApp } from './InstallApp';

export function App() {
  const { state, me } = useGame();
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => onError((e) => { setErr(e); setTimeout(() => setErr(null), 4000); }), []);
  return (
    <>
      <UnitSymbols />
      {!state || !me ? <Home /> : state.phase === 'lobby' ? <Lobby s={state} me={me} /> : <Game s={state} me={me} />}
      {err && <div className="toast">{err}</div>}
      <TipLayer />
    </>
  );
}

function Home() {
  const [name, setName] = useState(() => localStorage.getItem('annexation-name') ?? '');
  const [room, setRoom] = useState(new URLSearchParams(location.search).get('join') ?? '');
  const remember = () => localStorage.setItem('annexation-name', name);
  return (
    <div className="center">
      <div className="card col" style={{ gap: 16 }}>
        <div className="title">ANNEX<span>ATION</span> <span className="muted" style={{ fontSize: 14, letterSpacing: 0 }}>6.4.0 online</span></div>
        <p className="muted" style={{ margin: 0 }}>Grand strategy on a world map, battles on the real terrain.</p>
        <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} maxLength={20} />
        <div className="row">
          <button className="primary" disabled={!name} onClick={() => { remember(); createRoom(name); }}>Create room</button>
          <span className="muted">or</span>
          <input placeholder="Room code" value={room} onChange={(e) => setRoom(e.target.value.toUpperCase())} style={{ width: 110 }} />
          <button disabled={!name || !room} onClick={() => { remember(); joinRoom(room, name); }}>Join</button>
        </div>
        <InstallApp />
      </div>
    </div>
  );
}

function Lobby({ s, me }: { s: GameState; me: string }) {
  const host = s.hostId === me;
  const kit = s.settings.kit;
  const setKit = (k: StarterKit) => act({ t: 'updateSettings', settings: { kit: k } });
  const stacks = kitStacks(kit);
  const invite = `${location.origin}${location.pathname}?join=${s.id}`;
  return (
    <div className="center">
      <div className="card col" style={{ gap: 14, width: 'min(720px, 100%)' }}>
        <div className="row"><h2 className="grow">Room <span className="mono" style={{ color: 'var(--accent)' }}>{s.id}</span></h2>
          <button className="small" onClick={() => navigator.clipboard?.writeText(invite)}>Copy invite link</button>
          <button className="small" onClick={leaveRoom}>Leave</button></div>
        <div className="section">
          <h3>Players ({s.players.length}/8)</h3>
          <ul className="players" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {s.players.map((p) => (
              <li key={p.id}><span className="swatch" style={{ background: p.color }} />{p.name}
                {p.isBot && <span className="chip" style={{ marginLeft: 6, fontSize: 11 }}>AI</span>}
                {p.id === s.hostId && <span className="muted">(host)</span>}{p.id === me && <span className="muted">(you)</span>}
                {!p.connected && <span className="muted">· offline</span>}
                {p.isBot && (host
                  ? <select value={p.botStyle ?? DEFAULT_BOT_STYLE} style={{ marginLeft: 8, fontSize: 12 }}
                      title={BOT_STYLES.find((x) => x.id === (p.botStyle ?? DEFAULT_BOT_STYLE))?.blurb}
                      onChange={(e) => act({ t: 'setBotStyle', id: p.id, style: e.target.value as BotStyle })}>
                      {BOT_STYLES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                    </select>
                  : <span className="muted" style={{ marginLeft: 6 }}>· {styleLabel(p.botStyle)}</span>)}
                {host && p.isBot && <button className="small" style={{ marginLeft: 8 }} onClick={() => act({ t: 'removeBot', id: p.id })}>Remove</button>}
                {p.isBot && <div className="muted" style={{ fontSize: 11, margin: '2px 0 4px 20px' }}>{BOT_STYLES.find((x) => x.id === (p.botStyle ?? DEFAULT_BOT_STYLE))?.blurb}</div>}</li>
            ))}
          </ul>
          {host && s.players.length < 8 && (
            <button className="small" style={{ alignSelf: 'flex-start', marginTop: 8 }} onClick={() => act({ t: 'addBot' })}>+ Add AI player</button>
          )}
        </div>
        <div className="section">
          <h3>Starter kit <span className="muted" style={{ textTransform: 'none', fontWeight: 400 }} data-tip={HELP.startUnits}>ⓘ</span></h3>
          <div className="row">
            {STARTER_KITS.map((k) => (
              <button key={k.name} disabled={!host} className={k.name === kit.name ? 'primary' : ''} onClick={() => setKit(structuredClone(k))}>{k.name}</button>
            ))}
          </div>
          <div className="row muted" style={{ fontSize: 13 }}>
            <span data-tip={HELP.tier}>Cities:</span> tier 3 <KitNum host={host} v={kit.tier3} on={(v) => setKit({ ...kit, name: 'Custom', tier3: v })} />
            tier 2 <KitNum host={host} v={kit.tier2} on={(v) => setKit({ ...kit, name: 'Custom', tier2: v })} />
            tier 1 <KitNum host={host} v={kit.tier1} on={(v) => setKit({ ...kit, name: 'Custom', tier1: v })} />
            → {stacks.length} tiles ({stacks.join(', ')})
          </div>
          <div className="row muted" style={{ fontSize: 13 }}>
            <span data-tip={HELP.startRes}>Start:</span> dev <KitNum host={host} v={kit.res.dev} on={(v) => setKit({ ...kit, name: 'Custom', res: { ...kit.res, dev: v } })} />
            grain <KitNum host={host} v={kit.res.grain} on={(v) => setKit({ ...kit, name: 'Custom', res: { ...kit.res, grain: v } })} />
            iron <KitNum host={host} v={kit.res.iron} on={(v) => setKit({ ...kit, name: 'Custom', res: { ...kit.res, iron: v } })} />
            oil <KitNum host={host} v={kit.res.oil} on={(v) => setKit({ ...kit, name: 'Custom', res: { ...kit.res, oil: v } })} />
          </div>
          <div className="row" style={{ fontSize: 13, gap: 4 }}>
            {UNIT_ORDER.map((u: UnitType) => (
              <span key={u} className="chip">{UNITS[u].name} <KitNum host={host} v={kit.units[u] ?? 0}
                on={(v) => setKit({ ...kit, name: 'Custom', units: { ...kit.units, [u]: v } })} /></span>
            ))}
          </div>
        </div>
        <div className="section">
          <h3>Map & rules</h3>
          <div className="row" style={{ fontSize: 13 }}>
            <span data-tip={HELP.sources}>Sources per resource</span> <KitNum host={host} v={s.settings.resourcesPerType} on={(v) => act({ t: 'updateSettings', settings: { resourcesPerType: v } })} />
            <span data-tip={HELP.independents}>Independent nations</span> <KitNum host={host} v={s.settings.independents} on={(v) => act({ t: 'updateSettings', settings: { independents: v } })} />
            <span data-tip={HELP.negotiationSec}>Negotiation (sec)</span> <KitNum host={host} v={s.settings.negotiationSeconds} on={(v) => act({ t: 'updateSettings', settings: { negotiationSeconds: v } })} />
          </div>
        </div>
        {host
          ? <>
              <button className="primary" disabled={s.players.length < 2} onClick={() => act({ t: 'startGame' })}>Start game</button>
              {s.players.length < 2 && <p className="muted" style={{ fontSize: 12, margin: 0 }}>Need at least 2 players. Share the room code so friends can join, or add an AI player to play solo.</p>}
            </>
          : <p className="muted">Waiting for the host to start…</p>}
        <p className="muted" style={{ fontSize: 12, margin: 0 }}>Lost connection? This device rejoins automatically. Rejoin link for another device: <span className="mono" style={{ wordBreak: 'break-all' }}>{rejoinLink()}</span></p>
      </div>
    </div>
  );
}

function KitNum({ v, on, host }: { v: number; on: (v: number) => void; host: boolean }) {
  const [val, setVal] = useState(String(v));
  useEffect(() => setVal(String(v)), [v]);
  return <input type="number" min={0} disabled={!host} value={val} onChange={(e) => setVal(e.target.value)}
    onBlur={() => { const n = Math.max(0, parseInt(val, 10) || 0); if (n !== v) on(n); }} style={{ width: 56, padding: '2px 4px' }} />;
}
