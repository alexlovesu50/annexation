// Military tab: the road to nuclear weapons. Enrichment first, then tests until a warhead fits a missile.
import type { GameState, Player } from '../shared/types';
import { ENRICH_TECH_COSTS, NUKE_TEST_ANGER, NUKE_TEST_COST, WARHEAD_TESTS } from '../shared/data';
import { TILES } from '../shared/map';
import { ownedEnrichment } from '../shared/engine/economy';
import { testChance, testSite, warheadOf, warheadReady } from '../shared/engine/warhead';
import { inForce } from '../shared/engine/worldrules';
import { Cost, canAfford, why } from './help';
import { placeName } from './i18n';
import { act } from './net';

const pct = (x: number) => Math.round(x * 100) + '%';

export function NuclearPanel({ s, p }: { s: GameState; p: Player }) {
  const buying = s.phase === 'econ_purchase', banned = inForce(s, 'nuclear_test_ban');
  if (!p.hasEnrichTech) return (
    <div className="section"><h3>☢ {'Nuclear'}</h3>
      <div className="row"><button disabled={!buying} data-why={'Only in the purchasing step of the economy phase'} onClick={() => act({ t: 'buyEnrichTech' })}>Research Enrichment Technology</button><Cost c={ENRICH_TECH_COSTS[Math.min(s.enrichTechBuyers.length, 2)]} have={p.res} /></div>
    </div>
  );
  const w = warheadOf(p), site = testSite(s, p), tested = w.turn === s.turn, chance = testChance(p);
  return (
    <div className="section"><h3>☢ {'Nuclear'}</h3>
      <span style={{ fontSize: 13 }}>{`☢ Enrichment Technology acquired · ${ownedEnrichment(s, p.id)} enrichment centers`}</span>
      <div className="warheads">
        {(['MRBM', 'ICBM'] as const).map((k) => {
          const need = WARHEAD_TESTS[k], ok = Math.min(w.ok, need), done = warheadReady(p, k);
          return (
            <div key={k} className={done ? 'done' : ''}>
              <span className="wname">{done ? '✓' : '◌'} {k === 'MRBM' ? 'MRBM warhead' : 'ICBM warhead'}</span>
              <span className="wdots" data-tip="Successful nuclear tests / tests this warhead needs">{Array.from({ length: need }, (_, i) => <i key={i} className={i < ok ? 'on' : ''} />)}</span>
              <span className="muted tally" data-notr>{ok}/{need}</span>
            </div>
          );
        })}
      </div>
      {!warheadReady(p, 'ICBM') && <>
        <div className="row" style={{ gap: 6, fontSize: 13 }}>
          <button className={'small' + (canAfford(NUKE_TEST_COST, p.res) ? '' : ' cantpay')} disabled={!buying || tested || banned || site === null}
            data-why={why([banned, 'The Non-Proliferation Treaty forbids nuclear tests'], [!buying, 'Only in the purchasing step of the economy phase'], [tested, 'Already tested this turn'], [site === null, 'A test needs a territory where only you have cities'])}
            data-tip="Set off a device underground. A success counts toward the warheads; a failure still teaches something. One a turn."
            onClick={() => act({ t: 'testNuke' })}>☢ {'Nuclear test'} <b data-notr>{pct(chance)}</b></button>
          <Cost c={NUKE_TEST_COST} have={p.res} />
        </div>
        {site !== null && <small className="muted">{'Test site'}: <span data-notr>{placeName(TILES[site].name)}</span></small>}
        <small className="muted">{`Every test costs you ${NUKE_TEST_ANGER} relations with every nation.`}</small>
      </>}
      {w.tests > 0 && <small className="muted">{`Tests held: ${w.tests}, successful: ${w.ok}`}</small>}
    </div>
  );
}

/** In the build list: why no nuclear missile is offered yet. */
export function WarheadHint({ s, p }: { s: GameState; p: Player }) {
  if (!p.hasEnrichTech || warheadReady(p, 'ICBM') || ownedEnrichment(s, p.id) < 2) return null;
  const k = warheadReady(p, 'MRBM') ? 'ICBM' : 'MRBM';
  return <small className="muted">☢ {`${k}: ${WARHEAD_TESTS[k] - warheadOf(p).ok} more successful nuclear tests needed (Military tab).`}</small>;
}
