// The steps of a turn as a row of pebbles. The current pebble is opened out into the stage: the step's name, one dot
// per nation showing who has acted and who everybody waits for, and the buttons that carry the step on. When the step
// changes the stage closes into its pebble and the next one opens. During setup the row shows the setup steps.
import type { ReactNode } from 'react';
import type { GameState, Phase, Player } from '../shared/types';
import { activeHumans, nextSeat } from '../shared/engine/helpers';
import { act } from './net';
import { L } from './i18n';
import { HELP } from './help';
import { OUT } from './guide/Ousted';
import { EX } from './guide/Exile';
import { exileDeciding } from '../shared/engine/exile';
import { say } from './guide/say';
import { Icon, iconColor, type IconName } from './ui-icons';

/** Computer nations are called "AI Atlas": in the narrow stage the name alone is enough. */
const short = (p?: Player) => (p?.name ?? "").replace(/^AI\s+/, "");

export interface Step { phases: Phase[]; icon: IconName; label: string; tip: string }
export const STEPS: Step[] = [
  { phases: ['econ_reconstitute'], icon: 'collect', label: 'Collect', tip: 'Start of the turn: every nation collects money and resources from its cities. Infantry in enemy cities annex them; you may raze a city instead. Usually nothing to do: the game skips it.' },
  { phases: ['econ_upkeep'], icon: 'upkeep', label: 'Upkeep', tip: 'Your army costs money every turn. It is paid automatically if you can afford it; otherwise disband units first. Units that fought last turn also used up grain, iron or oil.' },
  { phases: ['econ_purchase'], icon: 'build', label: 'Buy', tip: 'Buy units, cities, wells and mines on your city tiles, research technology and trade.' },
  { phases: ['mil_move'], icon: 'move', label: 'Move', tip: 'Players take turns moving units and attacking, in rounds, until everyone passes.' },
  { phases: ['mil_combat', 'mil_aftermove'], icon: 'battle', label: 'Battle', tip: 'Every attacked territory is fought out as a battle.' },
  { phases: ['mil_noncombat'], icon: 'regroup', label: 'Regroup', tip: 'Units that did not fight may still move; aircraft must land. Then a new turn starts.' },
];
const SETUP: Step[] = [
  { phases: ['setup_resources'], icon: 'grain', label: 'Resources', tip: 'The host checks where the resources lie on the map.' },
  { phases: ['setup_capitals'], icon: 'capital', label: 'Capital', tip: 'Every nation picks its capital.' },
  { phases: ['setup_cities'], icon: 'city', label: 'Cities', tip: 'Nations take turns placing their other cities.' },
  { phases: ['setup_units'], icon: 'land', label: 'Units', tip: 'Every nation places its starting units.' },
];

export const stepOf = (phase: Phase) => STEPS.find((x) => x.phases.includes(phase));
/** "Done in this step": the step's sign and name as in the row on top, then what waits for it. */
export function StepNote({ phase, children }: { phase: Phase; children: ReactNode }) {
  const x = stepOf(phase)!;
  return <p className="stepnote"><b><Icon n={x.icon} size={13} />{x.label}</b><span>{children}</span></p>;
}

/** Who has acted in this step (`done`), whose turn it is where nations act one by one (`now`), and that in words. */
function whoActs(s: GameState, me: Player): { seats: { p: Player; done: boolean }[]; now: string | null; text: string; mine: boolean } {
  const all = s.phase === 'econ_purchase' ? s.players.filter((x) => !x.isIndependent && (x.alive || exileDeciding(x))) : activeHumans(s), of = (id: string | null | undefined) => s.players.find((x) => x.id === id);
  const seats = (done: (p: Player) => boolean, order = all) => order.map((p) => ({ p, done: done(p) }));
  const waitFor = (rest: Player[]) => (rest.length === 1 ? L(`Waiting for ${short(rest[0])}`, `${short(rest[0])} 기다리는 중`) : L(`Waiting for ${rest.length} nations`, `${rest.length}개국 기다리는 중`));
  const together = (done: (p: Player) => boolean, todo: string) => {
    const rest = all.filter((p) => !done(p)), mine = all.includes(me) && !done(me);
    return { seats: seats(done), now: null, mine, text: !rest.length ? L('One moment…', '잠시만요…') : !mine ? waitFor(rest) : rest.length === 1 && all.length > 1 ? L('Only you left', '나만 남았어요') : todo };
  };
  const cur = (id: string, order: Player[], verb: [string, string], todo: string, done: (p: Player) => boolean) =>
    ({ seats: seats(done, order), now: id, mine: id === me.id, text: id === me.id ? todo : L(`${short(of(id))} ${verb[0]}`, `${short(of(id))} ${verb[1]}`) });
  if (s.icbm) { const id = s.icbm.order[s.icbm.cursor]; return cur(id, all, ['answers the ICBM', 'ICBM 대응 중'], L('Answer the ICBM', 'ICBM에 대응하세요'), () => false); }
  switch (s.phase) {
    case 'mil_move': {
      const order: Player[] = [];
      for (let id = s.firstMover ?? s.moveCursor!, k = 0; k < s.players.length; id = nextSeat(s, id, 1), k++) { const p = of(id); if (!p || order.includes(p)) break; if (p.alive) order.push(p); }
      return cur(s.moveCursor!, order, ['is moving', '이동 중'], L('Your move', '내 이동 차례'), (p) => !!p.doneMoving);
    }
    case 'mil_combat': case 'mil_aftermove': {
      const open = s.battles.filter((b) => b.stage !== 'done'), busy = (p: Player) => open.some((b) => b.attacker === p.id || b.defender === p.id);
      return { seats: seats((p) => !busy(p)), now: null, mine: busy(me), text: busy(me) ? L('Fight your battle', '내 전투를 치르세요') : open.length ? L(`${open.length} battle${open.length > 1 ? 's' : ''} left`, `남은 전투 ${open.length}개`) : L('One moment…', '잠시만요…') };
    }
    case 'setup_resources': return cur(s.hostId, all, ['checks the map', '자원 배치 확인 중'], L('Check the layout', '자원 배치를 확인하세요'), () => false);
    case 'setup_capitals': return together((p) => p.capitalTile !== null, L('Pick on the map', '지도에서 고르세요'));
    case 'setup_cities': return cur(s.cityPlacementOrder[s.cityPlacementCursor % s.cityPlacementOrder.length], all, ['is choosing', '고르는 중'], L('Pick on the map', '지도에서 고르세요'), (p) => !s.stacksToPlace[p.id]?.length);
    case 'setup_units': return together((p) => !Object.values(s.unitPool[p.id] ?? {}).some((n) => (n ?? 0) > 0), L('Place your units', '유닛을 배치하세요'));
    default: { const n = all.filter((p) => p.ready).length; return together((p) => p.ready, L(`${n} of ${all.length} ready`, `${all.length}개국 중 ${n} 준비`)); }
  }
}

/** One dot a nation: hollow while it still has to act, full once it is finished; a ring slides to whose turn it is. */
function Seats({ who }: { who: ReturnType<typeof whoActs> }) {
  const at = who.seats.findIndex((x) => x.p.id === who.now);
  return (
    <span className="pseats" aria-hidden>
      {who.seats.map(({ p, done }) => <i key={p.id} className={done ? 'done' : ''} style={{ ['--c' as string]: p.color }} data-tip={p.name} />)}
      {at >= 0 && <em style={{ ['--at' as string]: at }} />}
    </span>);
}

export function Pebbles({ s, p, children }: { s: GameState; p: Player; children?: ReactNode }) {
  const { phase, turn } = s;
  if (phase === 'gameover') return <div className="phase"><span className="pebend">{'Game over'}</span></div>;
  const setup = phase.startsWith('setup'), steps = setup ? SETUP : STEPS;
  const at = steps.findIndex((x) => x.phases.includes(phase)), acts = whoActs(s, p);
  const who = p.ousted && p.alive ? { ...acts, mine: false, text: say(OUT.bar, { t: p.ousted.until }) } : p.exile && !p.alive && !acts.mine ? { ...acts, text: say(EX.bar) } : acts;
  return (
    <div className="phase">
      {/* a new row for each turn, so the pebbles start over instead of rolling back */}
      <ol className="pebbles" key={setup ? 'setup' : turn}>
        {steps.map((x, i) => (
          <li key={x.label} className={'pebble' + (i === at ? ' on' : i < at ? ' done' : '')} data-tip={i === at ? undefined : `${x.label}: ${x.tip}`} aria-current={i === at ? 'step' : undefined} style={{ ['--pc' as string]: iconColor(x.icon) }}>
            {i !== at && <Icon n={x.icon} size={12} style={{ color: 'currentColor' }} />}
            {i === at && <div className={'pstage' + (who.mine ? ' mine' : '')}>
              <div className="stinfo" data-tip={x.tip}>
                <span className="stname"><b><Icon n={x.icon} size={15} />{x.label}</b><Seats who={who} /></span>
                <small data-notr="" role="status">{who.text}</small>
              </div>
              {children && <div className="mainact">{children}</div>}
            </div>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Who gets the move after `from`, leaving out nations that are finished for this turn (null: nobody else is left). */
function nextMover(s: GameState, from: string): Player | null {
  for (let id = nextSeat(s, from, 1), k = 0; id !== from && k < s.players.length; id = nextSeat(s, id, 1), k++) {
    const p = s.players.find((x) => x.id === id);
    if (p?.alive && !p.doneMoving) return p;
  }
  return null;
}

/** Moving goes round the table. The buttons say to whom the move goes, so that handing it on is not mistaken for
 *  giving up the whole turn. */
export function MoveButtons({ s, p }: { s: GameState; p: Player }) {
  const mine = s.moveCursor === p.id && !s.icbm, next = nextMover(s, p.id);
  // nobody has moved since the last full round: handing on now closes the step for everyone
  const last = mine && s.movesThisTurn === 0 && s.passesInRow + 1 >= activeHumans(s).length;
  return (
    <>
      {!p.doneMoving && mine && next && !last && (
        <button className="handon" data-tip={HELP.endTurn} onClick={() => act({ t: 'endMoveTurn' })}>
          <span className="two" data-notr=""><small>{L('Hand move to', '순서 넘기기')}</small><b><i style={{ background: next.color }} /><span>{short(next)}</span> ›</b></span>
        </button>)}
      <button className={(p.doneMoving ? 'on' : 'primary ready pulse') + ' magnet'} data-tip={p.doneMoving ? 'Click to take back: you move again when your turn comes round.' : HELP.doneMoving}
        onClick={() => act({ t: 'doneMoving', done: !p.doneMoving })}>
        <span className="two" data-notr=""><small>{p.doneMoving ? L('Finished moving', '내 이동 끝냄') : L('This turn', '이번 턴')}</small><b>{p.doneMoving ? L('Undo', '취소') : L('Finish ✓', '이동 끝 ✓')}</b></span>
      </button>
    </>
  );
}
