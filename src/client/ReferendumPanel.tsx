// Referendums in the side panel: the expected vote in a bordering territory (with what drives it),
// and requests from other nations to let one of your territories vote.
import { Cost } from './help';
import { TILES } from '../shared/map';
import type { GameState, Player } from '../shared/types';
import { REFERENDUM_COST, REFERENDUM_CULTURE, referendumBlock, referendumOdds, referendumOwner } from '../shared/engine/referendum';
import { act } from './net';
import { Blink } from './Waiting';
import { Icon, Info } from './ui-icons';

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function ReferendumTile({ s, p, tile }: { s: GameState; p: Player; tile: number }) {
  const owner = referendumOwner(s, tile);
  if (!owner || owner === p.id || TILES[tile].kind !== 'land') return null;
  if (!TILES[tile].neighbors.some((n) => (s.tiles[n].cities[p.id] ?? 0) > 0)) return null;
  const pending = (s.referendums ?? []).find((r) => r.tile === tile);
  const block = referendumBlock(s, p.id, tile);
  const { yes, factors } = referendumOdds(s, p.id, tile);
  const buying = s.phase === 'econ_purchase';
  const culture = Math.floor(p.culture ?? 0);
  return (
    <div className="section referendum">
      <h3><Icon n="vote" size={14} />{'Referendum'}</h3>
      <Info text="A territory bordering your cities can vote to join you peacefully. Closeness, warm relations between your peoples, your cultural pull, a better economy and unrest at home raise the yes vote. An independent territory decides for itself; another nation must allow the vote. The result swings a few points either way on the day." />
      <div className="votebar" data-tip={`Expected yes vote ${pct(yes)} (±6)`}>
        <i style={{ width: pct(yes) }} className={yes >= 0.5 ? 'win' : ''} /><span className="mid" /><b>{pct(yes)}</b>
      </div>
      <div className="factors">
        {factors.map((f) => <span key={f.key} className={f.v > 0 ? 'up' : 'down'} data-tip={f.label}>{f.icon} {f.v > 0 ? '+' : ''}{Math.round(f.v * 100)}</span>)}
      </div>
      {pending ? <div className="muted" style={{ fontSize: 12 }}>{pending.status === 'asked' ? '⏳ Waiting for permission' : '🗳 Vote at the start of next turn'}</div>
        : block ? <div className="muted" style={{ fontSize: 12 }}>{block}</div>
        : buying && culture < REFERENDUM_CULTURE ? <div className="muted" style={{ fontSize: 12 }}>🎭 {'Not enough culture for a campaign'} ({culture}/{REFERENDUM_CULTURE})</div>
        : buying && <button className="small primary" disabled={culture < REFERENDUM_CULTURE} data-why={'Not enough culture'} onClick={() => act({ t: 'callReferendum', tile })}
            data-tip={`Campaign: ${REFERENDUM_COST.dev} dev + ${REFERENDUM_CULTURE} culture (you have ${culture})`}>🗳 {'Call a referendum'} <Cost c={REFERENDUM_COST} have={p.res} /> <span className="cost" data-notr><span className="costpart"><Icon n="art" size={13} />{REFERENDUM_CULTURE}</span></span></button>}
    </div>
  );
}

/** Other nations asking to let one of your territories vote. */
export function ReferendumInbox({ s, p }: { s: GameState; p: Player }) {
  const asks = (s.referendums ?? []).filter((r) => r.owner === p.id && r.status === 'asked');
  if (!asks.length) return null;
  const name = (id: string) => s.players.find((x) => x.id === id)?.name ?? id;
  return (
    <div className="section referendum ask">
      <h3><Icon n="vote" size={14} />{'Referendum request'}</h3>
      {asks.map((r) => {
        const { yes } = referendumOdds(s, r.by, r.tile);
        return (
          <div key={r.id} className="row" style={{ gap: 6, fontSize: 13 }}>
            <span className="grow"><b>{name(r.by)}</b> → {TILES[r.tile].name} <span className="muted" data-tip="Expected yes vote">({pct(yes)})</span></span>
            <Blink /><button className="small" onClick={() => act({ t: 'answerReferendum', id: r.id, allow: true })}>✓ {'Allow'}</button>
            <button className="small danger" onClick={() => act({ t: 'answerReferendum', id: r.id, allow: false })}>✕ {'Refuse'}</button>
          </div>
        );
      })}
    </div>
  );
}
