// Where we are in the turn and what to do now, in plain words. Sits at the top of the Command tab.
import { useState } from 'react';
import { Check } from './motion';
import type { GameState, Player } from '../shared/types';
import { upkeepBill, upkeepOf } from '../shared/engine/helpers';
import { oilPlan } from '../shared/engine/energy';
import { act } from './net';
import { HELP } from './help';

type Phase = GameState['phase'];
const STEPS: { phases: Phase[]; label: string; tip: string }[] = [
  { phases: ['econ_reconstitute'], label: 'Collect', tip: 'Start of the turn: every nation collects development and resources from its cities. Infantry in enemy cities annex them; you may raze a city instead. Usually nothing to do: the game skips it.' },
  { phases: ['econ_upkeep'], label: 'Upkeep', tip: 'Your army costs development every turn. It is paid automatically if you can afford it; otherwise disband units first. Units that fought last turn also used up grain, iron or oil.' },
  { phases: ['econ_purchase'], label: 'Buy', tip: 'Buy units, cities, wells and mines on your city tiles, research technology and trade.' },
  { phases: ['mil_move'], label: 'Move', tip: 'Players take turns moving units and attacking, in rounds, until everyone passes.' },
  { phases: ['mil_combat', 'mil_aftermove'], label: 'Battle', tip: 'Every attacked territory is fought out as a battle.' },
  { phases: ['mil_noncombat'], label: 'Regroup', tip: 'Units that did not fight may still move; aircraft must land. Then a new turn starts.' },
];

export function TurnGuide({ s, p, hasSel }: { s: GameState; p: Player; hasSel: boolean }) {
  // folded: just the steps and the action buttons; open: the explanation too
  const [open, setOpen] = useState(() => localStorage.getItem('annex.tgOpen') === '1');
  const toggle = () => setOpen((o) => { localStorage.setItem('annex.tgOpen', o ? '0' : '1'); return !o; });
  if (s.phase === 'lobby' || s.phase === 'gameover' || s.phase.startsWith('setup') || !p.alive) return null;
  const idx = STEPS.findIndex((st) => st.phases.includes(s.phase));
  const name = (id: string | null) => s.players.find((x) => x.id === id)?.name ?? '';
  let now = '', next = '', warn = '', hint = '';
  let action: JSX.Element | null = null;
  const ready = (label = 'Ready ✓') => p.ready
    ? <span className="muted iconline"><Check ok /> Ready — waiting for the others</span>
    : <button className="primary small" onClick={() => act({ t: 'setReady', ready: true })}>{label}</button>;

  switch (s.phase) {
    case 'econ_reconstitute':
      now = 'Your infantry stand in enemy cities. They annex 2 cities each; you may raze a city instead: tap that territory.';
      next = 'Then: upkeep and buying.';
      action = ready('Done');
      break;
    case 'econ_upkeep': {
      const due = upkeepOf(s, p.id);
      const fuel = upkeepBill(s, p.id);
      now = p.upkeepPaid ? 'Upkeep paid.' : `Upkeep is ${due} development${fuel.short > 0 ? ` (with ${fuel.importDev} for imported fuel)` : ''} but you have ${p.res.dev}. Tap a territory, select units and Disband until you can pay.`;
      next = 'Then: buying.';
      action = p.upkeepPaid ? ready() : <button className="primary small" disabled={p.res.dev < due} data-why={'Not enough development to pay the upkeep'} onClick={() => act({ t: 'setReady', ready: true })}>Pay {due} & continue</button>;
      break;
    }
    case 'econ_purchase':
      now = hasSel ? 'Buy below for this territory, or tap another of your territories.' : 'Tap one of your city territories (or a pulsing Recruit button) to buy units, cities, wells or mines. Trades happen in the Trade tab.';
      if (oilPlan(s, p).unserved > 0) warn = '⚡ Your power plants cannot meet demand: build one in Economy → Energy, or factories stop.';
      next = 'Then: military movement.';
      action = ready('Done buying ✓');
      break;
    case 'mil_move':
      if (s.moveCursor === p.id && !s.icbm) {
        now = 'Your move: tap a territory with your units, select them, then tap a green tile to move or a red tile to attack.';
        hint = 'Nations take turns moving. Pass turn hands over and your turn comes back. Done moving ✓ ends your movement for this turn.';
        action = <span className="row" style={{ gap: 6 }}><button className="small" data-tip={HELP.endTurn} onClick={() => act({ t: 'endMoveTurn' })}>{'Pass turn'}</button><button className={(p.doneMoving ? 'on' : 'primary pulse') + ' small'} data-tip={p.doneMoving ? 'Click to take back: you move again when your turn comes round.' : HELP.doneMoving} onClick={() => act({ t: 'doneMoving', done: !p.doneMoving })}>{p.doneMoving ? 'Done moving · undo' : 'Done moving ✓'}</button></span>;
      } else {
        now = `${name(s.moveCursor)} is moving. You move when your turn comes round.`;
        action = <button className={(p.doneMoving ? 'on' : 'primary pulse') + ' small'} data-tip={p.doneMoving ? 'Click to take back: you move again when your turn comes round.' : HELP.doneMoving} onClick={() => act({ t: 'doneMoving', done: !p.doneMoving })}>{p.doneMoving ? 'Done moving · undo' : 'Done moving ✓'}</button>;
      }
      next = 'Then: battles for every attacked territory.';
      break;
    case 'mil_combat': case 'mil_aftermove':
      now = s.battles.some((b) => b.stage !== 'done' && (b.attacker === p.id || b.defender === p.id))
        ? 'Your battles are listed below. Open one to fight it.' : 'Other nations are fighting. You can watch from the list below.';
      next = 'Then: regroup units that did not fight.';
      break;
    case 'mil_noncombat':
      now = 'Move units that did not fight, and land your aircraft on friendly land or a carrier.';
      next = 'Then a new turn: collect, upkeep, buy.';
      action = ready();
      break;
  }

  return (
    <div className={'turnguide' + (open ? ' open' : ' folded')}>
      <div className="tg-steps">
        {STEPS.map((st, i) => (
          <span key={st.label} className={'tg-step' + (i === idx ? ' on' : i < idx ? ' done' : '')} data-tip={st.tip}>{st.label}</span>
        ))}
      </div>
      {open && <p className="tg-now">{now}{warn && <> <b className="warnv">{warn}</b></>}</p>}
      {open && hint && <p className="tg-hint muted">{hint}</p>}
      {!open && warn && <b className="warnv tg-warn">{warn}</b>}
      <div className="tg-foot">
        <button className="tg-more" aria-expanded={open} onClick={toggle}>{open ? 'Hide help' : 'What to do'} <span data-notr>{open ? '▴' : '▾'}</span></button>
        {open && next && <span className="muted tg-next">{next}</span>}
        {action}
      </div>
    </div>
  );
}
