// What to do now, in plain words. Sits at the top of the Command tab.
import { MoveButtons, stepOf } from './Pebbles';
import { Icon, type IconName } from './ui-icons';
import type { Go } from './guide/brief';
import { useState } from 'react';
import { Check } from './motion';
import type { GameState, Phase, Player } from '../shared/types';
import { upkeepBill, upkeepOf } from '../shared/engine/helpers';
import { oilPlan } from '../shared/engine/energy';
import { act } from './net';
import { HELP } from './help';

/** The pages where the work of a step is done, one tap away. */
const PAGES: Partial<Record<Phase, { icon: IconName; label: string; go: Go }[]>> = {
  econ_upkeep: [{ icon: 'treasury', label: 'Treasury', go: { tab: 'economy', econ: 'treasury' } }, { icon: 'land', label: 'Armed forces', go: { tab: 'military' } }],
  econ_purchase: [{ icon: 'science', label: 'Science', go: { tab: 'science' } }, { icon: 'treasury', label: 'Treasury', go: { tab: 'economy', econ: 'treasury' } }, { icon: 'collect', label: 'Taxes', go: { tab: 'economy', econ: 'taxes' } },
    { icon: 'power', label: 'Energy', go: { tab: 'economy', econ: 'energy' } }, { icon: 'trade', label: 'Trade', go: { tab: 'trade' } }],
  mil_move: [{ icon: 'land', label: 'Armed forces', go: { tab: 'military' } }, { icon: 'globe', label: 'International', go: { tab: 'assembly' } }],
};

export function TurnGuide({ s, p, hasSel, go }: { s: GameState; p: Player; hasSel: boolean; go: (g: Go) => void }) {
  // folded: just the action buttons; open: the explanation too
  const [open, setOpen] = useState(() => localStorage.getItem('annex.tgOpen') === '1');
  const toggle = () => setOpen((o) => { localStorage.setItem('annex.tgOpen', o ? '0' : '1'); return !o; });
  if (s.phase === 'lobby' || s.phase === 'gameover' || s.phase.startsWith('setup') || !p.alive) return null;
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
      now = p.upkeepPaid ? 'Upkeep paid.' : `Upkeep is ${due} money${fuel.short > 0 ? ` (with ${fuel.importDev} for imported fuel)` : ''} but you have ${Math.round(p.res.dev * 10) / 10}. Tap a territory, select units and Disband until you can pay.`;
      next = 'Then: buying.';
      action = p.upkeepPaid ? ready() : <button className="primary small" disabled={p.res.dev < due} data-why={'Not enough money to pay the upkeep'} onClick={() => act({ t: 'setReady', ready: true })}>Pay {due} & continue</button>;
      break;
    }
    case 'econ_purchase':
      now = hasSel ? 'Buy below for this territory, or tap another of your territories.' : 'Tap one of your city territories (or a pulsing Recruit button) to buy units, cities, wells or mines. Trades happen under Diplomacy → Trade.';
      if (oilPlan(s, p).unserved > 0) warn = '⚡ Your power plants cannot meet demand: build one in Economy → Energy, or factories stop.';
      next = 'Then: military movement.';
      action = ready('Done buying ✓');
      break;
    case 'mil_move':
      if (s.moveCursor === p.id && !s.icbm) {
        now = 'Your move: tap a territory with your units, select them, then tap a green tile to move or a red tile to attack.';
        hint = 'The move goes round the table. Hand it on and it comes back to you; finish moving when you have nothing left to move this turn.';
        action = <span className="row" style={{ gap: 6 }}><MoveButtons s={s} p={p} small /></span>;
      } else {
        now = `${name(s.moveCursor)} is moving. You move when your turn comes round.`;
        action = <MoveButtons s={s} p={p} small />;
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

  const step = stepOf(s.phase), pages = hasSel ? undefined : PAGES[s.phase];
  return (
    <div className={'turnguide' + (open ? ' open' : ' folded')}>
      {open && <p className="tg-now">{now}{warn && <> <b className="warnv">{warn}</b></>}</p>}
      {open && hint && <p className="tg-hint muted">{hint}</p>}
      {!open && warn && <b className="warnv tg-warn">{warn}</b>}
      <div className="tg-foot">
        <button className="tg-more" aria-expanded={open} onClick={toggle}>{step && <Icon n={step.icon} size={15} />}{open ? 'Hide help' : 'What to do'} <span data-notr>{open ? '▴' : '▾'}</span></button>
        {open && next && <span className="muted tg-next">{next}</span>}
        {action}
      </div>
      {pages && <div className="tg-pages">{pages.map((x) => <button key={x.label} className="small" onClick={() => go(x.go)}><Icon n={x.icon} size={14} />{x.label}</button>)}</div>}
    </div>
  );
}
