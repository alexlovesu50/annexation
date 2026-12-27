/** Taking office: from the first evening to the first room. The leader names a nation, picks a chief of staff, hears how the
 *  world works and what there is to win, then steps into it. Every step is one tap, and all of it can be skipped. */
import { useEffect, useRef, useState } from 'react';
import { SCENARIOS } from '../../shared/data';
import { PATH_IDS } from '../../shared/paths';
import { useBack } from '../back';
import { act, createRoom, joinRoom } from '../net';
import { muteTips, playedBefore } from '../tutorial';
import { AIDES, AIDE_IDS, type AideId } from './aides';
import { AIM, DIFFS, NAMES, O } from './office';
import { Portrait } from './Portrait';
import { LOBBY, SCENE, say, sceneFacts, type M } from './say';
import { keep, useKept } from './state';

export type Flow = { to: 'create' } | { to: 'join'; room: string } | { to: 'office' };
type Page = 'world' | 'name' | 'aide' | 'diff' | 'aim' | 'scene' | 'join';
const PAGES: Record<Flow['to'], Page[]> = {
  create: ['world', 'name', 'aide', 'diff', 'aim', 'scene'],
  join: ['world', 'name', 'aide', 'diff', 'aim', 'join'],
  office: ['aide', 'aim'],
};
const HEAD: Record<Page, [M, M]> = { world: [O.worldT, O.world], name: [O.nameT, O.name], aide: [O.aideT, O.aide], diff: [O.diffT, O.diff], aim: [O.aimT, O.aim], scene: [O.sceneT, O.scene], join: [O.joinT, O.join] };
const NAME = 'annexation-name';

export function Inauguration({ flow, onDone }: { flow: Flow; onDone: () => void }) {
  const pages = PAGES[flow.to], kept = useKept();
  const [i, setI] = useState(0), page = pages[i], last = i === pages.length - 1;
  const [name, setName] = useState(() => localStorage.getItem(NAME) ?? '');
  const [scene, setScene] = useState(0), [guide, setGuide] = useState(() => !playedBefore()), [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const named = name.trim();
  const aide = kept.aide ?? 'elena';
  useEffect(() => { box.current?.scrollTo(0, 0); }, [i]);
  const can = page !== 'name' || !!named;
  const next = () => { if (!can || busy) return; if (!last) setI(i + 1); else if (flow.to === 'office') onDone(); };
  // skipping goes past the talk, never past what has to be decided
  const skip = () => (flow.to === 'office' ? onDone() : setI(named ? pages.length - 1 : pages.indexOf('name')));
  const back = () => (!busy && i > 0 ? setI(i - 1) : onDone());
  useBack(true, back);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') back(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); });
  const enter = async (solo: boolean) => {
    if (busy) return;
    setBusy(true);
    localStorage.setItem(NAME, named);
    const ok = flow.to === 'join' ? await joinRoom(flow.room, named) : await createRoom(named);
    if (!ok) return setBusy(false);
    if (!guide && !playedBefore()) muteTips();
    keep({ story: true, office: true, guide: guide ? 'on' : 'over' });
    if (flow.to === 'create') {
      const set = await act({ t: 'updateSettings', settings: structuredClone(SCENARIOS[scene].settings) });
      if (solo && set && await act({ t: 'addBot' }) && await act({ t: 'addBot' })) await act({ t: 'startGame' });
    }
    onDone();
  };
  const [title, text] = HEAD[page];
  const speaks = page === 'diff' || page === 'aim' || page === 'scene' || page === 'join';   // from here on the chief of staff does the talking
  return (
    <div className="story inaug" role="dialog" aria-modal aria-label={say(title)} data-notr>
      <div className="story-sky" />
      <div className="in-top">
        <button className="small" onClick={back}>‹ {say(i > 0 ? O.back : O.close)}</button>
        <div className="in-dots" aria-hidden>{pages.map((x, k) => <i key={x} className={k === i ? 'on' : k < i ? 'was' : ''} />)}</div>
        {!last ? <button className="small" onClick={skip}>{say(O.skip)}</button> : <span className="in-gap" />}
      </div>
      <div className="in-body" ref={box}>
        <div className="in-page" key={page}>
          {speaks && <div className="in-who"><Portrait size={58} /><span><b>{say(AIDES[aide].name)}</b><small>{say(O.who)}</small></span></div>}
          <h2>{say(title)}</h2>
          <p>{say(text, { me: named })}</p>
          {page === 'name' && <form className="in-name" onSubmit={(e) => { e.preventDefault(); next(); }}>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder={say(O.nameHint)} aria-label={say(O.nameHint)} />
            <div className="in-chips">{NAMES.map((x) => <button type="button" className="small" key={x[0]} onClick={() => setName(say(x))}>{say(x)}</button>)}</div>
          </form>}
          {page === 'aide' && <Aides big />}
          {page === 'diff' && <ul className="in-diffs">{DIFFS.map((d) => <li key={d.icon}><i aria-hidden>{d.icon}</i><span><b>{say(d.name)}</b><small>{say(d.text)}</small></span></li>)}</ul>}
          {page === 'aim' && <div className="in-list" role="radiogroup" aria-label={say(title)}>
            {PATH_IDS.map((id) => (
              <button key={id} role="radio" aria-checked={kept.aim === id} className={'scene' + (kept.aim === id ? ' on' : '')} onClick={() => keep({ aim: id })}>
                <span className="sc-i" aria-hidden>{AIM[id].icon}</span>
                <span className="sc-t"><b>{say(AIM[id].name)}</b><span>{say(AIM[id].how)}</span>{kept.aim === id && <small className="in-first">→ {say(O.first)}: {say(AIM[id].first)}</small>}</span>
              </button>))}
            <button role="radio" aria-checked={!kept.aim} className={'scene' + (kept.aim ? '' : ' on')} onClick={() => keep({ aim: undefined })}><span className="sc-i" aria-hidden>🧭</span><span className="sc-t"><b>{say(O.unsure)}</b></span></button>
          </div>}
          {page === 'scene' && <div className="in-list" role="radiogroup" aria-label={say(title)}>
            {SCENARIOS.map(({ id, settings }, k) => (
              <button key={id} role="radio" aria-checked={scene === k} className={'scene' + (scene === k ? ' on' : '')} onClick={() => setScene(k)}>
                <span className="sc-i" aria-hidden>{SCENE[id].icon}</span>
                <span className="sc-t"><b>{say(SCENE[id].name)}{k === 0 && <em>{say(LOBBY.first)}</em>}</b><span>{say(SCENE[id].about)}</span><small>{sceneFacts(settings)}</small></span>
              </button>))}
          </div>}
        </div>
      </div>
      <div className="in-foot">
        {page === 'scene' || page === 'join' ? <>
          <label className="in-guide"><input type="checkbox" className="switch" checked={guide} onChange={(e) => setGuide(e.target.checked)} />{say(O.guide)}</label>
          {page === 'scene' ? <div className="in-go">
            <button className="primary" disabled={busy} onClick={() => enter(true)}>{say(busy ? O.wait : O.solo)}</button>
            <button disabled={busy} onClick={() => enter(false)}>{say(O.friends)}</button>
          </div> : <button className="primary" disabled={busy} onClick={() => enter(false)}>{say(busy ? O.wait : O.enter)}</button>}
        </> : <button className="primary" disabled={!can} onClick={next}>{say(last ? O.done : O.next)}</button>}
      </div>
    </div>
  );
}

/** The four chiefs of staff, one of them chosen. */
export function Aides({ big }: { big?: boolean }) {
  const now: AideId = useKept().aide ?? 'elena';
  return (
    <div className={'aides' + (big ? ' big' : '')} role="radiogroup" aria-label={say(O.who)} data-notr>
      {AIDE_IDS.map((id) => (
        <button key={id} role="radio" aria-checked={now === id} className={'aide' + (now === id ? ' on' : '')} onClick={() => keep({ aide: id })}>
          <Portrait who={id} size={big ? 84 : 46} /><b>{say(AIDES[id].name)}</b>{big && <small>{say(AIDES[id].was)}</small>}
        </button>))}
    </div>
  );
}

/** The leader's own corner of the lobby: who works for them and what they are after. */
export function Office({ open }: { open: () => void }) {
  const kept = useKept();
  return (
    <div className="office" data-notr>
      <Portrait size={44} />
      <span><b>{say(AIDES[kept.aide ?? 'elena'].name)} <small>{say(O.who)}</small></b><span>{kept.aim ? say(O.aimIs, { a: say(AIM[kept.aim].name) }) : say(O.noAim)}</span></span>
      <button className="small" onClick={open}>{say(O.change)}</button>
    </div>
  );
}
