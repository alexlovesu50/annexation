import { useMemo, useState } from 'react';
import { UNITS, UNIT_ABBR } from '../shared/data';
import { UnitIcon } from './icons';
import { TILES } from '../shared/map';
import { allLegalMoves, autoPlacement, sideRows } from '../shared/engine/tactical';
import { requiredPlacements } from '../shared/engine/battle';
import type { Battle, GameState, Side, TMove } from '../shared/types';
import { act } from './net';

const KIND_LABEL: Record<TMove['kind'], string> = {
  move: 'Move', capture: 'Capture', blitz: 'Blitz', jump: 'Supported jump', flyby: 'Flyby', ranged: 'Fire & stay', bomb: 'Bomb run',
};

export function BattleView({ s, me, b, onClose }: { s: GameState; me: string; b: Battle; onClose: () => void }) {
  const actor = (o: string) => b.controller?.[o] ?? o;
  const mySide: Side | null = actor(b.attacker) === me ? 'A' : actor(b.defender) === me ? 'D' : null;
  const myOwner = mySide === 'A' ? b.attacker : mySide === 'D' ? b.defender : null;
  const color = (o: string) => s.players.find((p) => p.id === o)?.color ?? '#888';
  const name = (o: string) => s.players.find((p) => p.id === o)?.name ?? o;
  const flip = mySide !== 'D'; // my side at the bottom

  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="battle">
        <div className="col">
          <div className="row">
            <h2 className="grow">⚔ Battle of {TILES[b.tile].name}</h2>
            <span className="muted">{b.domain} battle{b.mountain ? ' · mountains' : ''}{b.paratrooper ? ' · paratroopers' : ''}</span>
          </div>
          <div className="row" style={{ fontSize: 14 }}>
            <span className="swatch" style={{ background: color(b.attacker) }} /> {name(b.attacker)} <span className="muted">attacker</span>
            <span className="muted">vs</span>
            <span className="swatch" style={{ background: color(b.defender) }} /> {name(b.defender)} <span className="muted">defender</span>
            {b.controller && Object.entries(b.controller).map(([o, h]) => <span key={o} className="muted">({name(o)} played by {name(h)})</span>)}
          </div>
          {b.stage === 'peace' && <Peace b={b} me={me} name={name} />}
          {b.stage === 'setup' && <Setup s={s} b={b} me={me} myOwner={myOwner} mySide={mySide} flip={flip} color={color} />}
          {(b.stage === 'fight' || b.stage === 'done') && <Fight s={s} b={b} mySide={mySide} flip={flip} color={color} name={name} />}
        </div>
        <div className="col">
          <div className="row"><h3 className="grow">Battle log</h3><button className="small" onClick={onClose}>Close</button></div>
          <div className="blog">{b.log.map((l, i) => <div key={i}>{l}</div>)}</div>
          {b.stage !== 'setup' && Object.entries(b.reserves).map(([o, ids]) => ids.length > 0 && (
            <div key={o} className="col" style={{ gap: 4 }}><span className="muted" style={{ fontSize: 12 }}>{name(o)} reserves</span>
              <div className="reserve">{ids.map((id) => <span key={id} className="chip">{UNITS[s.units[id]?.type ?? 'infantry'].name}</span>)}</div></div>
          ))}
          <RulesHint />
        </div>
      </div>
    </div>
  );
}

function Peace({ b, me, name }: { b: Battle; me: string; name: (o: string) => string }) {
  const involved = me === b.attacker || me === b.defender;
  return (
    <div className="section">
      <h3>Fight or coexist?</h3>
      <p style={{ margin: 0, fontSize: 14 }}>If both commanders agree, the armies share the tile peacefully.</p>
      {b.peaceVotes.length > 0 && <p className="muted" style={{ margin: 0 }}>{b.peaceVotes.map(name).join(', ')} offered peace.</p>}
      {involved && (
        <div className="row">
          <button className="danger" onClick={() => act({ t: 'battlePeace', battleId: b.id, agree: false })}>Fight!</button>
          <button disabled={b.peaceVotes.includes(me)} onClick={() => act({ t: 'battlePeace', battleId: b.id, agree: true })}>Offer peace</button>
        </div>
      )}
    </div>
  );
}

function Setup({ s, b, me, myOwner, mySide, flip, color }: {
  s: GameState; b: Battle; me: string; myOwner: string | null; mySide: Side | null; flip: boolean; color: (o: string) => string;
}) {
  const force = myOwner ? b.force[myOwner] ?? [] : [];
  const need = myOwner ? requiredPlacements(b, myOwner) : 0;
  const done = myOwner ? b.setupDone.includes(myOwner) : true;
  const [place, setPlace] = useState<Record<string, [number, number]>>({});
  const [pick, setPick] = useState<string | null>(null);
  void me;
  if (!myOwner || !mySide) return <p className="muted">Commanders are deploying their forces in secret…</p>;
  if (done) return <p className="muted">Deployment locked in. Waiting for the opponent…</p>;
  const rows = sideRows(mySide);
  const at = (r: number, c: number) => Object.entries(place).find(([, [rr, cc]]) => rr === r && cc === c)?.[0];
  const unplaced = force.filter((id) => !place[id]);
  const clickSq = (r: number, c: number) => {
    if (!rows.includes(r)) return;
    const occ = at(r, c);
    if (occ) { const n = { ...place }; delete n[occ]; setPlace(n); setPick(occ); return; }
    const id = pick ?? unplaced[0];
    if (!id || Object.keys(place).length >= need) return;
    setPlace({ ...place, [id]: [r, c] });
    setPick(null);
  };
  const auto = () => setPlace(autoPlacement(force.map((id) => ({ id, type: s.units[id].type })), mySide));
  return (
    <div className="col">
      <p style={{ margin: 0, fontSize: 14 }}>Place {need} units on your half (hidden from the enemy). {force.length > need && `${force.length - need} will stay in reserve.`}</p>
      <div className="reserve">
        {unplaced.map((id) => <span key={id} className={'chip' + (pick === id ? ' on' : '')} onClick={() => setPick(id)}><UnitIcon type={s.units[id].type} size={16} color={color(myOwner)} /> {UNITS[s.units[id].type].name}</span>)}
      </div>
      <Board flip={flip} render={(r, c) => {
        const id = at(r, c);
        const u = id ? s.units[id] : null;
        return { cls: rows.includes(r) ? 'mine' : '', content: u ? <Piece type={u.type} color={color(myOwner)} /> : null, onClick: () => clickSq(r, c) };
      }} />
      <div className="row">
        <button onClick={auto}>Auto-deploy</button>
        <button onClick={() => setPlace({})}>Clear</button>
        <button className="primary" disabled={Object.keys(place).length !== need}
          onClick={() => act({ t: 'battleSetup', battleId: b.id, placement: place })}>Confirm deployment ({Object.keys(place).length}/{need})</button>
      </div>
    </div>
  );
}

function Fight({ s, b, mySide, flip, color, name }: {
  s: GameState; b: Battle; mySide: Side | null; flip: boolean; color: (o: string) => string; name: (o: string) => string;
}) {
  const [sel, setSel] = useState<string | null>(null);
  const [choice, setChoice] = useState<TMove[] | null>(null);
  const myTurn = b.stage === 'fight' && mySide === b.turn;
  const moves = useMemo(() => (myTurn ? allLegalMoves(b, b.turn) : []), [b, myTurn]);
  const selMoves = moves.filter((m) => m.pieceId === sel);
  const pieceAt = (r: number, c: number) => b.pieces.find((p) => p.r === r && p.c === c);
  const send = (m: TMove) => { act({ t: 'battleMove', battleId: b.id, move: m }); setSel(null); setChoice(null); };
  const clickSq = (r: number, c: number) => {
    if (!myTurn) return;
    const opts = selMoves.filter((m) => m.to[0] === r && m.to[1] === c);
    if (opts.length === 1) return send(opts[0]);
    if (opts.length > 1) return setChoice(opts);
    const p = pieceAt(r, c);
    if (p && p.side === mySide) { setSel(p.id); setChoice(null); }
  };
  const turnOwner = b.turn === 'A' ? b.attacker : b.defender;
  return (
    <div className="col">
      <div className="row" style={{ fontSize: 14 }}>
        {b.stage === 'done' ? <b>{b.result ? `${name(b.result.winner)} won — ${b.result.reason}` : 'Battle over'}</b> : (
          <>
            <span>Turn: <b style={{ color: color(turnOwner) }}>{name(turnOwner)}</b></span>
            {b.movesLeft > 1 && <span className="muted">· {b.movesLeft} moves left</span>}
            {b.bonusReason && <span className="muted">· {b.bonusReason}</span>}
            {b.retreating && <span className="muted">· {name(b.retreating === 'A' ? b.attacker : b.defender)} is retreating</span>}
            {b.generalFollowUp && <span className="muted">· general: move a second unit nearby</span>}
          </>
        )}
      </div>
      <Board flip={flip} render={(r, c) => {
        const p = pieceAt(r, c);
        const opts = selMoves.filter((m) => m.to[0] === r && m.to[1] === c);
        const kill = opts.some((m) => m.kills.length > 0);
        const isSel = p && p.id === sel;
        return {
          cls: `${opts.length ? (kill ? 'kill' : 'target') : ''} ${isSel ? 'selected' : ''}`,
          content: p ? <Piece type={p.type} color={color(p.owner)} /> : null,
          onClick: () => clickSq(r, c),
        };
      }} />
      {choice && (
        <div className="row">{choice.map((m, i) => <button key={i} onClick={() => send(m)}>{KIND_LABEL[m.kind]}{m.kills.length > 1 ? ` (${m.kills.length} kills)` : ''}</button>)}
          <button onClick={() => setChoice(null)}>Cancel</button></div>
      )}
      {myTurn && (
        <div className="row">
          <button onClick={() => act({ t: 'battlePass', battleId: b.id })}>Pass</button>
          {b.generalFollowUp && <button onClick={() => act({ t: 'battleSkipFollowUp', battleId: b.id })}>Skip second move</button>}
          {!b.retreating && <button className="danger" onClick={() => act({ t: 'battleRetreat', battleId: b.id })}>Retreat</button>}
          {moves.length === 0 && <span className="muted">No legal moves — pass.</span>}
        </div>
      )}
      {!myTurn && b.stage === 'fight' && <p className="muted" style={{ margin: 0 }}>{mySide ? 'Waiting for the opponent…' : 'Spectating.'}</p>}
      {void s}
    </div>
  );
}

function Board({ flip, render }: { flip: boolean; render: (r: number, c: number) => { cls: string; content: React.ReactNode; onClick: () => void } }) {
  const rows = flip ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <div className="board">
      {rows.map((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((c) => {
        const x = render(r, c);
        return <div key={`${r}-${c}`} className={`sq ${(r + c) % 2 ? 'dark' : 'light'} ${x.cls}`} onClick={x.onClick}
          style={r === 3 ? { borderTop: flip ? '2px solid #3b2f1e' : undefined, borderBottom: flip ? undefined : '2px solid #3b2f1e' } : undefined}>{x.content}</div>;
      }))}
    </div>
  );
}

function Piece({ type, color }: { type: keyof typeof UNITS; color: string }) {
  return <div className="piece" style={{ background: color, position: 'relative' }} title={`${UNITS[type].name}: ${UNITS[type].tactical}`}>
    <UnitIcon type={type} size={30} /><small>{UNIT_ABBR[type]}</small></div>;
}

function RulesHint() {
  return (
    <details style={{ fontSize: 12 }}>
      <summary className="muted">Unit rules</summary>
      <ul style={{ paddingLeft: 16, margin: '6px 0' }}>
        {(Object.keys(UNITS) as (keyof typeof UNITS)[]).filter((u) => u !== 'transport').map((u) => <li key={u}><b>{UNITS[u].name}</b>: {UNITS[u].tactical}</li>)}
        <li><b>Armor</b>: needs a supporting attacker (another of your pieces also threatening the square).</li>
        <li>Retreat: opponent gets three moves first. Four passes in a row: attacker withdraws.</li>
      </ul>
    </details>
  );
}
