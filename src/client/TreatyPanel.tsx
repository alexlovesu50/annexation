/** Treaties: drafting, reading and signing (by hand on a pad, or with a typed electronic signature),
 *  renouncing, and the web of relations between nations. */
import { useEffect, useRef, useState } from 'react';
import type { GameState, Player, SignatureInput, Treaty, TreatyKind } from '../shared/types';
import { TREATIES, TREATY_ORDER, alliesOf, relationOf } from '../shared/engine/worldrules';
import { act } from './net';
import { Blink } from './Waiting';
import { Icon } from './ui-icons';
import { Info } from './ui-icons';
import { why } from './help';
import { say, type M } from './guide/say';
import { Chevron, useKeptOpen, useLow } from './low';

const nameOf = (s: GameState, id: string) => s.players.find((x) => x.id === id)?.name ?? id;
const colorOf = (s: GameState, id: string) => s.players.find((x) => x.id === id)?.color ?? '#888';
const SCRIPT = "'Segoe Script','Brush Script MT','Snell Roundhand','Apple Chancery',cursive";

// ---------- signatures ----------
/** Smooth path through the points of a stroke (0-1000 coordinates). */
function strokePath(st: number[]) {
  if (st.length < 4) return `M${st[0]},${st[1]} l1,1`;
  let d = `M${st[0]},${st[1]}`;
  for (let i = 2; i < st.length - 2; i += 2) {
    const mx = (st[i] + st[i + 2]) / 2, my = (st[i + 1] + st[i + 3]) / 2;
    d += ` Q${st[i]},${st[i + 1]} ${mx},${my}`;
  }
  return d + ` L${st[st.length - 2]},${st[st.length - 1]}`;
}

export function SignatureView({ sig, color = '#1e3a8a' }: { sig: SignatureInput; color?: string }) {
  if (sig.method === 'typed') {
    return <span className="sig typed" style={{ fontFamily: SCRIPT, color }}>{sig.text}<i className="esig" data-tip="Electronic signature">e-signed</i></span>;
  }
  return (
    <svg className="sig drawn" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-label="Handwritten signature">
      {(sig.strokes ?? []).map((st, i) => <path key={i} d={strokePath(st)} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}

/** A pad to sign on: draw with finger or mouse, or type your name for an electronic signature. */
export function SignaturePad({ name, onChange }: { name: string; onChange: (s: SignatureInput | null) => void }) {
  const [method, setMethod] = useState<'drawn' | 'typed'>('drawn');
  const [text, setText] = useState(name);
  const [strokes, setStrokes] = useState<number[][]>([]);
  const cur = useRef<number[] | null>(null);
  const box = useRef<SVGSVGElement>(null);
  const [, redraw] = useState(0);
  useEffect(() => {
    if (method === 'typed') onChange(text.trim() ? { method: 'typed', text: text.trim() } : null);
    else onChange(strokes.reduce((a, s) => a + s.length / 2, 0) >= 3 ? { method: 'drawn', strokes } : null);
  }, [method, text, strokes]); // eslint-disable-line react-hooks/exhaustive-deps
  const pt = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return [Math.round(Math.max(0, Math.min(1000, ((e.clientX - r.left) / r.width) * 1000))), Math.round(Math.max(0, Math.min(1000, ((e.clientY - r.top) / r.height) * 1000)))];
  };
  const down = (e: React.PointerEvent) => { e.preventDefault(); (e.target as Element).setPointerCapture?.(e.pointerId); cur.current = pt(e); redraw((x) => x + 1); };
  const move = (e: React.PointerEvent) => {
    if (!cur.current) return;
    const [x, y] = pt(e), n = cur.current.length;
    if (Math.abs(x - cur.current[n - 2]) + Math.abs(y - cur.current[n - 1]) < 6) return;
    if (n < 600) cur.current.push(x, y);
    redraw((v) => v + 1);
  };
  const up = () => { if (cur.current) { const st = cur.current; cur.current = null; setStrokes((s) => (s.length < 40 ? [...s, st] : s)); } };
  return (
    <div className="sigpad">
      <div className="row" style={{ gap: 4 }}>
        <button className={'small' + (method === 'drawn' ? ' on' : '')} onClick={() => setMethod('drawn')}>✍ Handwritten</button>
        <button className={'small' + (method === 'typed' ? ' on' : '')} onClick={() => setMethod('typed')}>⌨ Electronic</button>
        <span className="grow" />
        {method === 'drawn' && <button className="small" onClick={() => setStrokes([])}>Erase</button>}
      </div>
      {method === 'drawn' ? (
        <div className="padwrap">
        <svg ref={box} className="padbox" viewBox="0 0 1000 1000" preserveAspectRatio="none"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
          <line x1={40} y1={820} x2={960} y2={820} stroke="rgba(30,41,59,.35)" strokeWidth={1} vectorEffect="non-scaling-stroke" strokeDasharray="4 4" />
          {[...strokes, ...(cur.current ? [cur.current] : [])].map((st, i) => <path key={i} d={strokePath(st)} fill="none" stroke="#1e3a8a" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
        </svg>
        {!strokes.length && !cur.current && <span className="padhint">Sign here</span>}
        </div>
      ) : (
        <div className="padbox typedbox">
          <input value={text} maxLength={40} onChange={(e) => setText(e.target.value)} aria-label="Your name" />
          <div style={{ fontFamily: SCRIPT }} className="typedpreview">{text}</div>
        </div>
      )}
    </div>
  );
}

// ---------- the document ----------
function TreatyDoc({ s, p, t }: { s: GameState; p: Player; t: Treaty }) {
  const spec = TREATIES[t.kind];
  const [signing, setSigning] = useState(false);
  const [sig, setSig] = useState<SignatureInput | null>(null);
  const [confirm, setConfirm] = useState(false);
  const mine = t.parties.includes(p.id);
  const needsMe = t.status === 'draft' && mine && !t.signatures.some((x) => x.by === p.id);
  const folds = useLow() && !needsMe, [open, flip] = useKeptOpen('treaty-' + t.id), shut = folds && !open;
  return (
    <div className={'treaty ' + t.status + (shut ? ' shut' : '')}>
      <div className="treaty-head" {...(folds ? { role: 'button', tabIndex: 0, 'aria-expanded': open, onClick: flip, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } } } : {})}>
        <span className="seal">📜</span>
        <div className="grow">
          <div className="treaty-title">{spec.name}</div>
          <div className="treaty-sub">{t.parties.map((id, i) => <span key={id}>{i ? ' · ' : ''}<span className="swatch" style={{ background: colorOf(s, id) }} /> {nameOf(s, id)}</span>)}</div>
        </div>
        <span className={'tstatus ' + t.status}>{t.status === 'draft' ? 'Awaiting signatures' : t.status === 'in_force' ? `In force until turn ${t.until}` : t.ended?.how === 'renounced' ? `Renounced by ${nameOf(s, t.ended.by ?? '')}` : t.ended?.how === 'declined' ? `Declined by ${nameOf(s, t.ended.by ?? '')}` : 'Ended'}</span>
        {folds && <Chevron open={open} />}
      </div>
      {!shut && <>
      <div className="treaty-body">
        <span>{`Article 1.`}</span> <span>{spec.text}</span>
        <div className="muted" style={{ fontSize: 11.5 }}>{`Drafted by ${nameOf(s, t.by)} on turn ${t.turn}.`}</div>
      </div>
      <div className="siglines">
        {t.parties.map((id) => {
          const sg = t.signatures.find((x) => x.by === id);
          return (
            <div key={id} className="sigline">
              <div className="sigslot">{sg ? <SignatureView sig={sg} /> : <span className="muted" style={{ fontSize: 11.5 }}>…</span>}</div>
              <div className="signame"><span className="swatch" style={{ background: colorOf(s, id) }} /> {nameOf(s, id)}{sg ? <span className="muted">{` · turn ${sg.turn}`}</span> : null}</div>
            </div>);
        })}
      </div>
      {needsMe && (signing ? (
        <div>
          <SignaturePad name={p.name} onChange={setSig} />
          <div className="row" style={{ gap: 4, marginTop: 4 }}>
            <button className="small primary" disabled={!sig} data-why={'Sign first'} onClick={() => { if (sig) act({ t: 'signTreaty', treatyId: t.id, signature: sig }); setSigning(false); }}>Sign the treaty</button>
            <button className="small" onClick={() => setSigning(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="row" style={{ gap: 4 }}>
          <button className="small primary pulse" onClick={() => setSigning(true)}>✍ Sign</button><Blink />
          <button className="small" onClick={() => act({ t: 'declineTreaty', treatyId: t.id })}>Decline</button>
        </div>
      ))}
      {t.status === 'in_force' && mine && (confirm ? (
        <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
          <span className="muted" style={{ fontSize: 12 }}>Renouncing angers your partners (relations -25) and every other nation a little.</span>
          <button className="small danger" onClick={() => { act({ t: 'renounceTreaty', treatyId: t.id }); setConfirm(false); }}>Renounce</button>
          <button className="small" onClick={() => setConfirm(false)}>Keep it</button>
        </div>
      ) : <button className="small" onClick={() => setConfirm(true)}>Renounce…</button>)}
      </>}
    </div>
  );
}

function Draft({ s, p }: { s: GameState; p: Player }) {
  const [kind, setKind] = useState<TreatyKind>('non_aggression');
  const [withIds, setWith] = useState<string[]>([]);
  const [sig, setSig] = useState<SignatureInput | null>(null);
  const [open, setOpen] = useState(false);
  const multi = kind === 'alliance' || kind === 'cooperation';
  const others = s.players.filter((x) => x.alive && !x.isIndependent && x.id !== p.id);
  const chosen = withIds.filter((id) => others.some((o) => o.id === id));
  const toggle = (id: string) => setWith((w) => (multi ? (w.includes(id) ? w.filter((x) => x !== id) : [...w, id].slice(0, 3)) : [id]));
  if (!open) return <button className="small primary" onClick={() => setOpen(true)}>📜 Draft a treaty</button>;
  return (
    <div className="treaty draft-new">
      <div className="subhead">Draft a treaty</div>
      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
        {TREATY_ORDER.map((k) => <button key={k} className={'small' + (kind === k ? ' on' : '')} onClick={() => { setKind(k); setWith([]); }}>{TREATIES[k].name}</button>)}
      </div>
      <div className="muted" style={{ fontSize: 12 }}>{TREATIES[kind].text}</div>
      <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
        <span className="muted" style={{ fontSize: 12 }}>{multi ? 'With (up to 3):' : 'With:'}</span>
        {others.map((o) => (
          <button key={o.id} className={'small' + (chosen.includes(o.id) ? ' on' : '')} onClick={() => toggle(o.id)}>
            <span className="swatch" style={{ background: o.color }} /> {o.name} <span className="muted">{`${relationOf(s, p.id, o.id) > 0 ? '+' : ''}${relationOf(s, p.id, o.id)}`}</span>
          </button>))}
      </div>
      <SignaturePad name={p.name} onChange={setSig} />
      <div className="row" style={{ gap: 4 }}>
        <button className="small primary" disabled={!sig || !chosen.length} data-why={why([!sig, 'Sign first'], [!chosen.length, 'Choose the other nations first'])} onClick={() => { if (sig) act({ t: 'proposeTreaty', kind, with: chosen, signature: sig }); setOpen(false); setWith([]); }}>Sign and send</button>
        <button className="small" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      <Info text={"The draft comes into force when every party has signed. Unsigned drafts lapse after 2 turns."} />
    </div>
  );
}

export function TreatiesSection({ s, p }: { s: GameState; p: Player }) {
  const all = s.treaties ?? [];
  const forMe = all.filter((t) => t.status === 'draft' && t.parties.includes(p.id) && !t.signatures.some((x) => x.by === p.id));
  const mine = all.filter((t) => t.parties.includes(p.id) && !forMe.includes(t) && t.status !== 'ended');
  const world = all.filter((t) => !t.parties.includes(p.id) && t.status === 'in_force');
  const past = all.filter((t) => t.status === 'ended' && t.parties.includes(p.id)).slice(-4).reverse();
  return (
    <div className="section treaties">
      <h3><Icon n="log" size={14} />Treaties</h3>
      {forMe.map((t) => <TreatyDoc key={t.id} s={s} p={p} t={t} />)}
      {mine.map((t) => <TreatyDoc key={t.id} s={s} p={p} t={t} />)}
      {p.alive && <Draft s={s} p={p} />}
      {world.length > 0 && <details className="more"><summary>{`Other nations' treaties (${world.length})`}</summary>
        {world.map((t) => <TreatyDoc key={t.id} s={s} p={p} t={t} />)}</details>}
      {past.length > 0 && <details className="more"><summary>Past treaties</summary>
        {past.map((t) => <TreatyDoc key={t.id} s={s} p={p} t={t} />)}</details>}
    </div>
  );
}

// ---------- the web of relations ----------
const ONMAP: M = ['On the map', '지도로 보기', 'На карте', '在地图上看'];
export function RelationsWeb({ s, p }: { s: GameState; p: Player }) {
  const ns = s.players.filter((x) => x.alive && !x.isIndependent);
  const low = useLow(), RX = low ? 128 : 120, RY = low ? 56 : 120, CX = 160, CY = low ? 76 : 160;   // a phone gets a flat ring: wide, and its names stay readable
  const pos = Object.fromEntries(ns.map((n, i) => {
    const a = -Math.PI / 2 + (i / ns.length) * Math.PI * 2;
    return [n.id, [CX + RX * Math.cos(a), CY + RY * Math.sin(a)]];
  }));
  const edges: { a: string; b: string; color: string; w: number; dash?: string; tip: string }[] = [];
  for (const a of ns) for (const b of ns) {
    if (a.id >= b.id) continue;
    const war = s.battles.some((x) => (x.attacker === a.id && x.defender === b.id) || (x.attacker === b.id && x.defender === a.id));
    const ts = (s.treaties ?? []).filter((t) => t.status === 'in_force' && t.parties.includes(a.id) && t.parties.includes(b.id)).map((t) => t.kind);
    const r = relationOf(s, a.id, b.id);
    const tip = `${a.name} – ${b.name}: ${r > 0 ? '+' : ''}${r}`;
    if (war) edges.push({ a: a.id, b: b.id, color: '#dc2626', w: 3.5, tip });
    else if (ts.includes('alliance')) edges.push({ a: a.id, b: b.id, color: '#16a34a', w: 4, tip });
    else if (ts.includes('cooperation')) edges.push({ a: a.id, b: b.id, color: '#14b8a6', w: 2.5, tip });
    else if (ts.includes('peace') || ts.includes('non_aggression')) edges.push({ a: a.id, b: b.id, color: '#84cc16', w: 2, dash: '6 4', tip });
    else if (r <= -20) edges.push({ a: a.id, b: b.id, color: r <= -50 ? '#ef4444' : '#f97316', w: 1.5, dash: '2 4', tip });
    else if (r >= 20) edges.push({ a: a.id, b: b.id, color: '#86efac', w: 1.2, dash: '2 4', tip });
  }
  const inUse = (c: string) => !low || edges.some((e) => e.color === c || (c === '#f97316' && e.color === '#ef4444'));
  const kinds = ([['#16a34a', 'Alliance'], ['#14b8a6', 'Cooperation'], ['#84cc16', 'Peace / non-aggression'], ['#dc2626', 'At war'], ['#f97316', 'Tense'], ['#86efac', 'Friendly']] as const).filter(([c]) => inUse(c));
  return (
    <div className="section">
      <h3><Icon n="people" size={14} />Web of relations</h3>
      <svg viewBox={low ? '-14 0 348 172' : '-14 0 348 320'} className="relweb">
        {edges.map((e, i) => <line key={i} x1={pos[e.a][0]} y1={pos[e.a][1]} x2={pos[e.b][0]} y2={pos[e.b][1]} stroke={e.color} strokeWidth={e.w} strokeDasharray={e.dash} strokeLinecap="round"><title>{e.tip}</title></line>)}
        {ns.map((n) => (
          <g key={n.id} transform={`translate(${pos[n.id][0]},${pos[n.id][1]})`}>
            <circle r={n.id === p.id ? 15 : 12} fill={n.color} stroke={n.id === p.id ? '#fff' : 'rgba(0,0,0,.5)'} strokeWidth={2} />
            <text y={n.id === p.id ? 32 : 29} textAnchor="middle" fontSize={12.5} fill="currentColor">{n.name}</text>
            {alliesOf(s, n.id).length > 0 && <text y={4} textAnchor="middle" fontSize={11}>🛡</text>}
          </g>))}
      </svg>
      <div className="legend-row">
        {kinds.map(([c, k]) => <span key={c}><i style={{ background: c }} />{k}</span>)}
      </div>
      <button className={'small' + (low ? ' ug-open' : '')} onClick={() => window.dispatchEvent(new CustomEvent('annex:mapmode', { detail: 'diplomacy' }))}>{low ? <span data-notr>🗺 {say(ONMAP)}</span> : <>🗺 {'Open the diplomatic map'}</>}</button>
    </div>
  );
}
