/** The opening: four short scenes over the night side of the Earth, shown once and replayable from the handbook. */
import { useEffect, useState } from 'react';
import type { GameState, Player } from '../../shared/types';
import { activeHumans } from '../../shared/engine/helpers';
import { useBack } from '../back';
import { Portrait } from './Portrait';
import { S, STORY } from './chapters';
import { AIDES } from './aides';
import { ROLE, bare, say } from './say';
import { useKept } from './state';
import { Stone } from '../stone/Stone';

export function Story({ s, p, replay, onDone }: { s?: GameState; p?: Player; replay?: boolean; onDone: (guide?: boolean) => void }) {
  const [i, setI] = useState(0), aide = AIDES[useKept().aide ?? 'elena'];
  const last = i === STORY.length - 1, scene = STORY[i];
  const all = s ? s.players.filter((x) => !x.isIndependent) : [];
  const next = () => (last ? undefined : setI(i + 1));
  useBack(true, () => (i > 0 ? setI(i - 1) : onDone()));
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onDone(); else if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft' && i > 0) setI(i - 1); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  return (
    <div className="story" role="dialog" aria-modal aria-label={say(scene.title)} data-notr onClick={next}>
      <div className="story-sky" />
      <button className="small story-skip" onClick={(e) => { e.stopPropagation(); onDone(); }}>{say(replay ? S.close : S.skip)}</button>
      <div className="story-card" key={i}>
        {i === 2 && <div className="story-who"><Portrait size={92} /><span><b>{say(aide.name)}</b><small>{say(ROLE)}</small></span></div>}
        <h2>{say(scene.title)}</h2>
        <p>{say(scene.text, { n: s ? activeHumans(s).length : 5, me: p ? bare(p.name) : '…', iam: say(aide.iam) })}</p>
        {i === 1 && all.length > 0 && <div className="story-nations">{all.map((x, k) => <span key={x.id} style={{ animationDelay: `${0.25 + k * 0.12}s` }}><i style={{ background: x.color }} />{bare(x.name)}</span>)}</div>}
        {last && !replay ? (
          <div className="story-pick">
            <Stone onClick={(e) => { e.stopPropagation(); onDone(true); }}>{say(S.teach)}</Stone>
            <Stone black onClick={(e) => { e.stopPropagation(); onDone(false); }}>{say(S.alone)}</Stone>
          </div>
        ) : <Stone className="story-next" onClick={(e) => { e.stopPropagation(); if (last) onDone(); else next(); }}>{say(last ? S.close : S.next)}</Stone>}
      </div>
      <div className="story-dots" aria-hidden>{STORY.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</div>
    </div>
  );
}
