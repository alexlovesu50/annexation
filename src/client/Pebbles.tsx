// The steps of a turn as a row of pebbles: the current one grows and shows its name, the ones behind are worn smooth
// and filled, the ones ahead are bare. During setup the row shows the setup steps instead.
import type { Phase } from '../shared/types';

export interface Step { phases: Phase[]; label: string; tip: string }
export const STEPS: Step[] = [
  { phases: ['econ_reconstitute'], label: 'Collect', tip: 'Start of the turn: every nation collects development and resources from its cities. Infantry in enemy cities annex them; you may raze a city instead. Usually nothing to do: the game skips it.' },
  { phases: ['econ_upkeep'], label: 'Upkeep', tip: 'Your army costs development every turn. It is paid automatically if you can afford it; otherwise disband units first. Units that fought last turn also used up grain, iron or oil.' },
  { phases: ['econ_purchase'], label: 'Buy', tip: 'Buy units, cities, wells and mines on your city tiles, research technology and trade.' },
  { phases: ['mil_move'], label: 'Move', tip: 'Players take turns moving units and attacking, in rounds, until everyone passes.' },
  { phases: ['mil_combat', 'mil_aftermove'], label: 'Battle', tip: 'Every attacked territory is fought out as a battle.' },
  { phases: ['mil_noncombat'], label: 'Regroup', tip: 'Units that did not fight may still move; aircraft must land. Then a new turn starts.' },
];
const SETUP: Step[] = [
  { phases: ['setup_resources'], label: 'Resources', tip: 'The host checks where the resources lie on the map.' },
  { phases: ['setup_capitals'], label: 'Capital', tip: 'Every nation picks its capital.' },
  { phases: ['setup_cities'], label: 'Cities', tip: 'Nations take turns placing their other cities.' },
  { phases: ['setup_units'], label: 'Units', tip: 'Every nation places its starting units.' },
];

export function Pebbles({ phase, turn }: { phase: Phase; turn: number }) {
  if (phase === 'gameover') return <div className="phase"><b className="turnno">Turn {turn || '—'}</b><span className="pebend">{'Game over'}</span></div>;
  const setup = phase.startsWith('setup'), steps = setup ? SETUP : STEPS;
  const at = steps.findIndex((x) => x.phases.includes(phase));
  return (
    <div className="phase">
      <b className="turnno">{setup ? 'Setup' : <>Turn {turn || '—'}</>}</b>
      {/* a new row for each turn, so the pebbles start over instead of rolling back */}
      <ol className="pebbles" key={setup ? 'setup' : turn}>
        {steps.map((x, i) => (
          <li key={x.label} className={'pebble' + (i === at ? ' on' : i < at ? ' done' : '')} data-tip={x.tip} aria-current={i === at ? 'step' : undefined}>
            <span><i>{x.label}</i></span>
          </li>
        ))}
      </ol>
    </div>
  );
}
