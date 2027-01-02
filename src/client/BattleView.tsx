import { feel } from './haptic';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BattleFxCanvas, type FxHandle } from './BattleFx';
import { UNITS, UNIT_ABBR } from '../shared/data';
import { UnitIcon } from './icons';
import { TILES } from '../shared/map';
import { allLegalMoves, autoPlacement, sideRows } from '../shared/engine/tactical';
import { WEGO_PLAN_S, requiredPlacements } from '../shared/engine/battle';
import type { Battle, GameState, Side, TMove, TPiece } from '../shared/types';
import { act } from './net';
import { placeParts } from './i18n';
import { WegoBattle } from './WegoBattle';
import { SkyBattle } from './SkyBattle';
import { Icon } from './ui-icons';
import { say, type M } from './guide/say';
import { WAR } from './WarBar';
import { Tutorial } from './tutorial';
import { FilmBar, filmTag, type FilmCtl } from './FilmView';
import type { Conditions } from '../shared/wego/conditions';

const KIND_LABEL: Record<TMove['kind'], string> = {
  move: 'Move', capture: 'Capture', blitz: 'Blitz', jump: 'Supported jump', flyby: 'Flyby', ranged: 'Fire & stay', bomb: 'Bomb run',
};

const FIGHT: Record<'land' | 'sea' | 'air', M> = { land: ['Land battle', '지상 전투', 'Наземный бой', '陆战'], sea: ['Sea battle', '해전', 'Морской бой', '海战'], air: ['Air battle', '공중전', 'Воздушный бой', '空战'] };

const AIR = {
  offered: ['{a} offered peace.', '{a} 쪽에서 평화를 제안했어요.', '{a} предлагает мир.', '{a}提出和平。'],
  answer: ['Waiting for {a} to answer…', '{a}의 답을 기다리는 중…', 'Ждём ответа: {a}…', '等待{a}答复…'],
  place: ['Place {n} units on your half. The enemy cannot see them yet.', '내 쪽 절반에 유닛 {n}기를 놓으세요. 상대에게는 아직 안 보여요.', 'Расставьте отряды на своей половине: {n}. Противник их пока не видит.', '在己方半场部署 {n} 支部队，敌方暂时看不到。'],
  reserve: ['{n} will stay in reserve.', '나머지 {n}기는 예비대로 남아요.', 'В резерве останется: {n}.', '其余 {n} 支留作预备队。'],
  confirm: ['Confirm deployment', '배치 확정', 'Подтвердить расстановку', '确认部署'],
  moves: ['{n} moves left', '{n}번 더 움직일 수 있어요', 'осталось ходов: {n}', '还可行动 {n} 次'],
  back: ['{a} is retreating', '{a} 후퇴 중', '{a} отступает', '{a}正在撤退'],
  watch: ['Watching.', '관전 중이에요.', 'Вы наблюдаете за боем.', '观战中。'],
  spare: ['Reserves of {a}', '{a} 예비대', 'Резерв: {a}', '{a}的预备队'],
} satisfies Record<string, M>;
const TAKES: M = ['{a} wins', '{a} 승리', 'Победа: {a}', '{a}获胜'];

export function BattleView({ s, me, b, onClose, film, cond }: { s: GameState; me: string; b: Battle; onClose: () => void; film?: FilmCtl; cond?: Conditions }) {
  const [showing, setShowing] = useState(false);   // the last round is being played: how it ends is not told before
  const actor = (o: string) => b.controller?.[o] ?? o;
  const mySide: Side | null = actor(b.attacker) === me ? 'A' : actor(b.defender) === me ? 'D' : null;
  const myOwner = mySide === 'A' ? b.attacker : mySide === 'D' ? b.defender : null;
  const color = (o: string) => s.players.find((p) => p.id === o)?.color ?? '#888';
  const name = (o: string) => s.players.find((p) => p.id === o)?.name ?? o;
  const flip = mySide !== 'D'; // my side at the bottom

  const count = (side: Side) => {
    // while a round plays, as many as began it: how it ends is not told before
    const w = b.wego; if (showing && w?.before) return w.units.filter((u) => u.side === side && (w.before![u.id]?.[1] === 'ok' || w.before![u.id]?.[1] === 'pinned')).length;
    const o = side === 'A' ? b.attacker : b.defender;
    // before the fighting the committed force is not drawn up yet: count who stands there
    if (b.stage === 'peace' && !b.force[o]?.length) return Object.values(s.units).filter((u) => u.owner === o && u.battle === b.id).length;
    if (b.wego && film) return b.wego.units.filter((u) => u.side === side).length + b.wego.air.filter((a) => a.side === side).length;   // all who took part
    if (b.wego && side !== mySide) return b.force[o]?.length ?? 0; // fog of war: only the committed force is known, not what is left of it
    if (b.wego) return b.wego.units.filter((u) => u.side === side && (u.state === 'ok' || u.state === 'pinned')).length + b.wego.air.filter((a) => a.side === side && a.alive).length;
    return b.stage === 'peace' || b.stage === 'setup' ? b.force[o]?.length ?? 0 : b.pieces.filter((p) => p.side === side).length + (b.reserves[o]?.length ?? 0);
  };
  const logRef = useRef<HTMLDivElement>(null);
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [b.log.length]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  return (
    <div className={`bscreen dom-${b.domain}`}>
      <div className="bscenery" />
      <Cinematic b={b} me={me} name={name} color={color} hold={showing} />
      <header className="bhead">
        <div className="col" style={{ gap: 4 }}>
          <button className="small" onClick={onClose}>← Back to map</button>
        </div>
        <div className="bsides">
          <div className="bside-card" style={{ ['--c' as string]: color(b.attacker) }}>
            <b>{name(b.attacker)}</b><small>ATTACKER · {count('A')} units</small>
          </div>
          <div className="bvs">VS</div>
          <div className="bside-card right" style={{ ['--c' as string]: color(b.defender) }}>
            <b>{name(b.defender)}</b><small>DEFENDER · {count('D')} units</small>
          </div>
        </div>
        <div className="bplace">
          <b>⚔ {TILES[b.tile].name}</b>
          <small><Icon n={b.domain} size={12} /> <span data-notr>{say(FIGHT[b.domain])}</span>{b.mountain ? ' · mountains' : ''}{b.paratrooper ? ' · paratroopers' : ''}</small>
          {film ? <span className="filmtag" data-notr>⟲ {filmTag()}</span> : b.stage !== 'done' && !(b.wego && b.stage === 'fight') && b.due ? <Due at={b.due} /> : null}
          {b.exposure && b.exposure !== 'front' && <span className={`exposure ${b.exposure}`}>{b.exposure === 'rear' ? 'REAR ATTACK' : 'FLANK ATTACK'}</span>}
          {b.controller && Object.entries(b.controller).map(([o, h]) => <small key={o}>({name(o)} played by {name(h)})</small>)}
        </div>
      </header>
      <RefusedBanner b={b} me={me} name={name} />
      {mySide && <Tutorial id={b.stage === 'peace' ? 'battle_peace' : b.wego?.sky ? 'battle_air' : b.wego ? 'battle_wego' : 'battle_tactical'} />}
      {b.wego ? <div className="bbody"><main className="bcenter wide">{b.wego.sky ? <SkyBattle s={s} b={b} me={me} film={film} filmed={cond} onPlaying={setShowing} /> : <WegoBattle s={s} b={b} me={me} film={film} filmed={cond} onPlaying={setShowing} />}</main></div> : <div className="bbody">
        <main className="bcenter">{<>
          {(b.stage === 'peace' || (b.stage === 'setup' && (!myOwner || b.setupDone.includes(myOwner)))) && (
            <div className="lineup">
              {[b.defender, b.attacker].map((o) => (
                <div key={o} className="lineup-row">
                  {(b.force[o] ?? []).map((id) => s.units[id] && <Piece key={id} type={s.units[id].type} color={color(o)} />)}
                </div>
              ))}
            </div>
          )}
          {b.stage === 'peace' && <Peace b={b} me={me} name={name} later={s.phase === 'mil_move'} />}
          {b.stage === 'setup' && <Setup s={s} b={b} me={me} myOwner={myOwner} mySide={mySide} flip={flip} color={color} />}
          {(b.stage === 'fight' || b.stage === 'done') && <Fight s={s} b={b} mySide={mySide} flip={flip} color={color} name={name} film={!!film} />}
          {film && <FilmBar f={film} />}
        </>}</main>
        <aside className="bpanel col">
          {!film && <h3><Icon n="log" size={14} />Battle log</h3>}
          <div className="blog" ref={logRef}>{b.log.map((l, i) => <div key={i}>{l}</div>)}</div>
          {b.stage !== 'setup' && Object.entries(b.reserves).map(([o, ids]) => ids.length > 0 && (
            <div key={o} className="col" style={{ gap: 4 }}><span className="muted" style={{ fontSize: 12 }} data-notr>{say(AIR.spare, { a: name(o) })}</span>
              <div className="reserve">{ids.map((id) => <span key={id} className="chip">{UNITS[s.units[id]?.type ?? 'infantry'].name}</span>)}</div></div>
          ))}
          <RulesHint />
        </aside>
      </div>}
    </div>
  );
}

/** Time left to settle what the battle is waiting for. */
function Due({ at }: { at: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(i); }, []);
  const left = Math.max(0, Math.min(WEGO_PLAN_S, Math.ceil((at - now) / 1000)));
  return <span className={'wego-clock due' + (left <= 10 ? ' warn' : '')} data-notr>⏱ 0:{String(left).padStart(2, '0')}</span>;
}

/** Says plainly that the other side turned down peace (shown for a few seconds once the fight starts). */
function RefusedBanner({ b, me, name }: { b: Battle; me: string; name: (o: string) => string }) {
  const [hidden, setHidden] = useState(false);
  const show = !!b.peaceRefused && b.peaceRefused !== me && b.stage !== 'peace' && b.stage !== 'done' && (me === b.attacker || me === b.defender);
  useEffect(() => { if (!show) return; setHidden(false); const t = setTimeout(() => setHidden(true), 6000); return () => clearTimeout(t); }, [show, b.id]);
  if (!show || hidden) return null;
  return <div className="refused" onClick={() => setHidden(true)}>✋ {`${name(b.peaceRefused!)} refused peace. The battle begins!`}</div>;
}

function Peace({ b, me, name, later }: { b: Battle; me: string; name: (o: string) => string; later: boolean }) {
  const involved = !later && (me === b.attacker || me === b.defender);
  return (
    <div className="section">
      <h3><Icon n="battle" size={14} />Fight or coexist?</h3>
      <p style={{ margin: 0, fontSize: 14 }}>If both commanders agree, the armies share the tile peacefully.</p>
      {later && <p className="waiting" style={{ margin: 0 }} data-notr>⏳ {say(WAR.soon)}</p>}
      {b.peaceVotes.length > 0 && <p className="muted" style={{ margin: 0 }} data-notr>{say(AIR.offered, { a: b.peaceVotes.map(name).join(', ') })}</p>}
      {involved && b.peaceVotes.includes(me) && <p className="waiting" style={{ margin: 0 }} data-notr>⏳ {say(AIR.answer, { a: name(me === b.attacker ? b.defender : b.attacker) })}</p>}
      {involved && (
        <div className="row">
          <button className="danger" onClick={() => act({ t: 'battlePeace', battleId: b.id, agree: false })}>Fight!</button>
          <button disabled={b.peaceVotes.includes(me)} data-why={'You already offered peace'} onClick={() => act({ t: 'battlePeace', battleId: b.id, agree: true })}>Offer peace</button>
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
      <p style={{ margin: 0, fontSize: 14 }} data-notr>{say(AIR.place, { n: need })} {force.length > need && say(AIR.reserve, { n: force.length - need })}</p>
      <div className="reserve">
        {unplaced.map((id) => <span key={id} className={'chip' + (pick === id ? ' on' : '')} onClick={() => setPick(id)}><UnitIcon type={s.units[id].type} size={16} color={color(myOwner)} /> {UNITS[s.units[id].type].name}</span>)}
      </div>
      <Board flip={flip} domain={b.domain} render={(r, c) => {
        const id = at(r, c);
        const u = id ? s.units[id] : null;
        return { cls: rows.includes(r) ? 'mine' : '', content: u ? <Piece type={u.type} color={color(myOwner)} /> : null, onClick: () => clickSq(r, c) };
      }} />
      <div className="row">
        <button onClick={auto}>Auto-deploy</button>
        <button onClick={() => setPlace({})}>Clear</button>
        <button className="primary ready" disabled={Object.keys(place).length !== need} data-why={'Place all the units first'}
          onClick={() => act({ t: 'battleSetup', battleId: b.id, placement: place })}><span data-notr>{say(AIR.confirm)} ({Object.keys(place).length}/{need})</span></button>
      </div>
    </div>
  );
}

function Fight({ s, b, mySide, flip, color, name, film }: {
  film?: boolean; s: GameState; b: Battle; mySide: Side | null; flip: boolean; color: (o: string) => string; name: (o: string) => string;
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
        {b.stage === 'done' ? <b>{b.result ? <><span data-notr>{say(TAKES, { a: name(b.result.winner) })}</span> · <span>{b.result.reason}</span></> : 'Battle over'}</b> : (
          <>
            <span>Turn: <b style={{ color: color(turnOwner) }}>{name(turnOwner)}</b></span>
            {b.movesLeft > 1 && <span className="muted" data-notr>· {say(AIR.moves, { n: b.movesLeft })}</span>}
            {b.bonusReason && <span className="muted">· <span>{b.bonusReason}</span></span>}
            {b.retreating && <span className="muted" data-notr>· {say(AIR.back, { a: name(b.retreating === 'A' ? b.attacker : b.defender) })}</span>}
            {b.generalFollowUp && <span className="muted">· general: move a second unit nearby</span>}
          </>
        )}
      </div>
      <Board felt={mySide} flip={flip} domain={b.domain} pieces={b.pieces} color={color} selected={sel} render={(r, c) => {
        const opts = selMoves.filter((m) => m.to[0] === r && m.to[1] === c);
        const kill = opts.some((m) => m.kills.length > 0);
        return {
          cls: opts.length ? (kill ? 'kill' : 'target') : '',
          content: null,
          onClick: () => clickSq(r, c),
        };
      }} />
      {choice && (
        <div className="row">{choice.map((m, i) => <button key={i} onClick={() => send(m)}>{KIND_LABEL[m.kind]}{m.kills.length > 1 && <span data-notr> ×{m.kills.length}</span>}</button>)}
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
      {!myTurn && b.stage === 'fight' && !film && <p className="muted" style={{ margin: 0 }}>{mySide ? 'Waiting for the opponent…' : <span data-notr>{say(AIR.watch)}</span>}</p>}
      {void s}
    </div>
  );
}

function Board({ flip, domain, render, pieces, color, selected, felt }: {
  flip: boolean; domain: Battle['domain'];
  render: (r: number, c: number) => { cls: string; content: React.ReactNode; onClick: () => void };
  pieces?: TPiece[]; color?: (o: string) => string; selected?: string | null; felt?: Side | null;
}) {
  const rows = flip ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const stage = useRef<HTMLDivElement>(null);
  const fx = useRef<FxHandle>(null);
  const [shake, setShake] = useState(0);
  const prev = useRef<TPiece[] | undefined>(pieces);
  // square centre in stage pixels (the board is tilted, so ask the DOM)
  const at = (r: number, c: number) => {
    const el = stage.current?.querySelector<HTMLElement>(`[data-sq="${r}-${c}"]`);
    const sr = stage.current!.getBoundingClientRect();
    const q = el!.getBoundingClientRect();
    return { x: q.left + q.width / 2 - sr.left, y: q.top + q.height / 2 - sr.top };
  };
  useEffect(() => {
    const before = prev.current;
    prev.current = pieces;
    if (!pieces || !before || before === pieces || !stage.current) return;
    const now = new Map(pieces.map((p) => [p.id, p]));
    const killed = before.filter((p) => !now.has(p.id));
    const moved = pieces.filter((p) => { const o = before.find((q) => q.id === p.id); return o && (o.r !== p.r || o.c !== p.c); });
    for (const m of moved) {
      const o = before.find((q) => q.id === m.id)!;
      const a = at(o.r, o.c);
      fx.current?.dust(a.x, a.y);
    }
    if (!killed.length) return;
    const timers: number[] = [];
    timers.push(window.setTimeout(() => {
      for (const k of killed) {
        const hit = at(k.r, k.c);
        const capturer = moved.find((m) => m.r === k.r && m.c === k.c);
        if (!capturer) {
          // ranged / flyby / bomb: trace from the nearest enemy piece
          const sh = pieces.filter((p) => p.side !== k.side)
            .sort((p, q) => Math.hypot(p.r - k.r, p.c - k.c) - Math.hypot(q.r - k.r, q.c - k.c))[0];
          if (sh) { const f = at(sh.r, sh.c); fx.current?.tracer(f.x, f.y, hit.x, hit.y); }
        }
        const big = k.type === 'battleship' || k.type === 'carrier' || k.type === 'tank' || k.type === 'bomber';
        timers.push(window.setTimeout(() => { fx.current?.explode(hit.x, hit.y, big ? 1.3 : 1); if (felt) feel(k.side === felt ? 'thud' : 'tap'); }, capturer ? 0 : 160));
      }
      setShake((n) => n + 1);
    }, moved.length ? 380 : 60));
    return () => timers.forEach(clearTimeout);
  }, [pieces]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={stage} className={`stage dom-${domain}`}>
      <div key={shake} className={`tilt ${shake ? 'shake' : ''}`}>
        <div className="board">
          {rows.map((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((c) => {
            const x = render(r, c);
            return <div key={`${r}-${c}`} data-sq={`${r}-${c}`} className={`sq ${(r + c) % 2 ? 'dark' : 'light'} ${x.cls}`} onClick={x.onClick}
              style={r === 3 ? { borderTop: flip ? '2px solid rgba(255,80,60,.55)' : undefined, borderBottom: flip ? undefined : '2px solid rgba(255,80,60,.55)' } : undefined}>{x.content}</div>;
          }))}
        </div>
        {pieces && color && (
          <div className="plane">
            {pieces.map((p) => (
              <div key={p.id} className={`token ${p.id === selected ? 'sel' : ''} ${p.shield ? 'dug' : ''}`} title={p.shield ? 'Dug in: survives the first hit' : undefined} style={{ left: `${p.c * 12.5}%`, top: `${rows.indexOf(p.r) * 12.5}%` }}>
                <Piece type={p.type} color={color(p.owner)} />
              </div>
            ))}
          </div>
        )}
      </div>
      <BattleFxCanvas ref={fx} />
    </div>
  );
}

/** Letterbox intro when the battle opens, a flash when fighting starts, and a banner when it ends. */
function Cinematic({ b, me, name, color, hold }: { b: Battle; hold?: boolean; me: string; name: (o: string) => string; color: (o: string) => string }) {
  const [intro, setIntro] = useState(true);
  useEffect(() => { const t = setTimeout(() => setIntro(false), 2300); return () => clearTimeout(t); }, []);
  const [engage, setEngage] = useState(false);
  const lastStage = useRef(b.stage);
  useEffect(() => {
    const was = lastStage.current;
    lastStage.current = b.stage;
    if (was !== b.stage && b.stage === 'fight') {
      setEngage(true);
    }
  }, [b.stage]);
  // one thing at a time: the call to fight waits until the place has been named
  useEffect(() => { if (!engage || intro) return; const t = setTimeout(() => setEngage(false), 1400); return () => clearTimeout(t); }, [engage, intro]);
  const involved = me === b.attacker || me === b.defender;
  const won = b.result?.winner === me;
  const at = placeParts(TILES[b.tile].name);
  return (
    <>
      {intro && (
        <div className="cine">
          <div className="bar top" /><div className="bar bot" />
          <div className="cine-title">
            <small data-notr>{say(FIGHT[b.domain])}</small>
            <b data-notr>{at.sub ?? at.main}</b>
            {at.sub && <em data-notr>{at.main}</em>}
            <div className="cine-vs" data-notr>
              <span style={{ ['--c' as string]: color(b.attacker) }}>{name(b.attacker)}</span><i>VS</i><span style={{ ['--c' as string]: color(b.defender) }}>{name(b.defender)}</span>
            </div>
          </div>
        </div>
      )}
      {engage && !intro && <div className="cine-flash">ENGAGE!</div>}
      {b.stage === 'done' && b.result && !hold && !intro && !engage && !b.wego && (   // a battle on the field says it itself (Outcome)
        <div className={`cine-result ${involved ? (won ? 'win' : 'lose') : ''}`}>{involved ? (won ? 'VICTORY' : 'DEFEAT') : <span data-notr>{say(TAKES, { a: name(b.result.winner) })}</span>}</div>
      )}
    </>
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
        <li><b>Armor</b>: <span>To take it, another of your units must threaten the same square.</span></li>
        <li>Retreat: opponent gets three moves first. Four passes in a row: attacker withdraws.</li>
      </ul>
    </details>
  );
}
