// Giving orders in a battle, on the ground, at sea or in the air: the draft, the clock and the button that sends them.
import { useEffect, useState } from 'react';
import type { Battle, GameState } from '../shared/types';
import type { Order } from '../shared/wego/sim';
import { planSeconds } from '../shared/engine/battle';
import { act } from './net';
import { HELP } from './help';

export type Draft = Record<string, Order>;

/** Orders being drawn up. They reach the server a moment after each change, in case the clock runs out before Ready. */
export function useDraft(b: Battle, canOrder: boolean) {
  const [draft, setDraft] = useState<Draft>({});
  useEffect(() => { setDraft({}); }, [b.wego!.round]); // a round was fought (perhaps on the timer): start planning afresh
  useEffect(() => {
    if (!canOrder || !Object.keys(draft).length) return;
    const i = setTimeout(() => { void act({ t: 'wegoOrders', battleId: b.id, orders: draft, ready: false }); }, 800);
    return () => clearTimeout(i);
  }, [draft, canOrder, b.id]);
  return [draft, setDraft] as const;
}

/** Seconds left to plan, and to the next round of a battle the AI fights. */
export function useClock(s: GameState, b: Battle, over: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if ((!b.wegoDue && !b.wegoAutoAt) || over) return; const i = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(i); }, [b.wegoDue, b.wegoAutoAt, over]);
  // the clock covers the planning; the time to watch the last round comes on top and is not counted down
  return { left: b.wegoDue ? Math.max(0, Math.min(planSeconds(s, b), Math.ceil((b.wegoDue - now) / 1000))) : null, auto: b.wegoAutoAt ? Math.max(0, Math.ceil((b.wegoAutoAt - now) / 1000)) : null };
}

export function ReadyBox({ b, owner, playing, waitingFor, clock, send, children }: { b: Battle; owner: string; playing: boolean; waitingFor: string[]; clock: ReturnType<typeof useClock>; send: () => void; children?: React.ReactNode }) {
  const auto = !!b.wegoAuto?.includes(owner), ready = !!b.wegoReady?.includes(owner), { left } = clock;
  return (
    <div className="wego-ready">
      {ready ? <span className="muted">Orders sent. Waiting for {waitingFor.join(', ')}…</span>
        : <button className={'primary ready magnet' + (playing ? '' : ' pulse' + (waitingFor.length === 1 || (left !== null && left <= 10) ? ' urgent' : ''))} data-tip={HELP.clock} disabled={playing} onClick={send}>{playing ? 'Watching the last round…' : <>Ready — play round {b.wego!.round} ▶</>}</button>}
      {!ready && !auto && children}
      <label className="auto-battle" data-tip="The AI gives your orders every round. Switch off to take command again from the next round.">
        <input type="checkbox" className="switch" checked={auto} onChange={(e) => { void act({ t: 'wegoAuto', battleId: b.id, on: e.target.checked }); }} /> Auto battle</label>
      {auto && clock.auto !== null && <small className="muted">Next round in {clock.auto}s</small>}
    </div>
  );
}
