/** Elena's card on top of the Command tab: the chapter in front (first game only) and this turn's report. It never pops up:
 *  folded it is one line, and it stays the way it was left. */
import { useEffect, useMemo, useState } from 'react';
import type { GameState, Player } from '../../shared/types';
import { Check } from '../motion';
import { Portrait } from './Portrait';
import { briefing, nearestRoad, quieten, T, type Go, type Item } from './brief';
import { CHAPTERS, EPILOGUE, S } from './chapters';
import { t } from '../i18n';
import { AIDES } from './aides';
import { AIM, ANY, O } from './office';
import { bare, say } from './say';
import { LetterLine, restLine } from '../mind/Mind';
import { chapterNow, keep, markGoals, tick, useKept } from './state';

const OPEN = 'annex.elenaOpen';
export const openBook = () => window.dispatchEvent(new Event('annex:handbook'));

export function ElenaCard({ s, p, go, rest = 0 }: { s: GameState; p: Player; go: (g: Go) => void; /** minutes at the game, when a break is due */ rest?: number }) {
  const kept = useKept();
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN) !== '0');
  const [all, setAll] = useState(false);
  useEffect(() => { markGoals(s, p); });
  useEffect(() => { setAll(false); }, [s.turn]);
  const live = s.turn >= 1 && p.alive && s.phase !== 'gameover' && !s.phase.startsWith('setup');
  const reports = kept.brief !== false;
  const told = useMemo(() => (live && reports ? quieten(briefing(s, p), kept.said, s.id, s.turn) : null), [s, p, live, reports]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = told?.items ?? [];
  // remember what was said, once a turn: only the turn's first report counts
  useEffect(() => { if (told && (kept.said?.game !== s.id || kept.said.turn !== s.turn)) keep({ said: told.said }); }, [told]); // eslint-disable-line react-hooks/exhaustive-deps
  const road = useMemo(() => (live && reports ? nearestRoad(s, p) : null), [s, p, live, reports]);
  if (s.phase === 'gameover' || (!p.alive && s.turn >= 1)) return <Epilogue s={s} p={p} />;
  // while the map is being settled: one line of advice toward the goal the leader set
  if (s.phase.startsWith('setup') && reports) {
    const step = s.phase as keyof typeof ANY, line = step !== 'setup_resources' && kept.aim ? AIM[kept.aim].tips[step] : ANY[step];
    if (line) return <div className="elenacard setuptip" data-notr><Portrait size={38} /><span><small>{say(AIDES[kept.aide ?? 'elena'].name)}{kept.aim ? ' · ' + say(O.aimIs, { a: say(AIM[kept.aim].name) }) : ''}</small>{say(line)}{step === 'setup_resources' && s.hostId === p.id ? ' ' + say(O.layout, { b: t('Confirm layout') }) : ''}</span></div>;
  }
  const now = live ? chapterNow(kept, s, p) : null;
  if (!live || (!reports && !now)) return null;
  const toggle = () => { localStorage.setItem(OPEN, open ? '0' : '1'); setOpen(!open); };
  const few = now && !now.done ? 2 : 3, shown = all ? items : items.slice(0, few);   // a lesson and a long report together are too much
  const urgent = (items[0]?.w ?? 0) >= 80;   // people starving or cities falling come before the lesson
  const lesson = now && <ChapterBlock now={now} p={p} go={go} />;
  const line = rest && !urgent ? restLine(rest) : items[0]?.text ?? say(T.quiet);
  return (
    <div className={'elenacard' + (open ? ' open' : '')} data-notr>
      <button className="ec-head" aria-expanded={open} onClick={toggle}>
        <Portrait size={30} />
        <span className="ec-line"><small>{say(AIDES[kept.aide ?? 'elena'].name)} · {say(S.report, { n: s.turn })}</small>{!open && <b>{reports ? line : now && say(now.chapter.title)}</b>}</span>
        {!open && items.length > 1 && <i className="ec-n">{items.length}</i>}
        <span aria-hidden>{open ? '▴' : '▾'}</span>
      </button>
      {open && <>
        {!urgent && lesson}
        {reports && (items.length
          ? <ul className="ec-items">{shown.map((x, i) => <Line key={x.id} x={shown.slice(0, i).some((y) => y.tip === x.tip) ? { ...x, tip: undefined } : x} go={go} />)}</ul>
          : (!now || now.done) && <p className="ec-quiet">{say(T.quiet)}</p>)}
        {urgent && lesson}
        {rest > 0 && <p className="ec-rest"><i aria-hidden>🍵</i>{restLine(rest)}</p>}
        {reports && <LetterLine s={s} p={p} />}
        <div className="ec-foot">
          {items.length > few && <button className="small" onClick={() => setAll(!all)}>{all ? say(S.less) : say(S.more, { n: items.length - few })}</button>}
          {road && <button className="ec-road" onClick={() => go({ tab: 'nation', el: '.section.roads' })}>🏆 {road.text}</button>}
          <button className="small" onClick={openBook}>📖 {say(S.book)}</button>
        </div>
      </>}
    </div>
  );
}

function Line({ x, go }: { x: Item; go: (g: Go) => void }) {
  return (
    <li className={x.tone}>
      <i aria-hidden>{x.icon}</i>
      <span><b>{x.text}</b>{x.why && <small>{x.why}</small>}{x.tip && <small className="tip">→ {x.tip}</small>}</span>
      {x.go && <button className="small" onClick={() => go(x.go!)}>{say(S.open)}</button>}
    </li>
  );
}

function ChapterBlock({ now, p, go }: { now: NonNullable<ReturnType<typeof chapterNow>>; p: Player; go: (g: Go) => void }) {
  const { at, chapter, goals, done, last } = now, next = CHAPTERS[at + 1];
  return (
    <section className="ec-chapter">
      <h4><span>{say(S.chapter, { n: at + 1 })}</span>{say(chapter.title)}</h4>
      {!done && <p>{say(chapter.story)}</p>}
      <ul>{goals.map((g) => (
        <li key={g.id} className={g.ok ? 'ok' : ''}>{g.ok ? <Check ok /> : <i className="ring" aria-hidden />}<span>{say(g.text)}</span>
          {!g.ok && g.go && <button className="small primary" onClick={() => { if (!g.done) tick(at, [g.id]); go(typeof g.go === 'function' ? g.go(p) : g.go!); }}>{say(S.open)}</button>}</li>))}</ul>
      {!done && <small className="ec-why"><b>{say(S.why)}</b> {say(chapter.why)}</small>}
      {done && <small className="ec-why">{last ? say(S.end) : say(S.done, { n: next.from })}</small>}
      <div className="ec-skip">
        {!done && !last && <button className="small" onClick={() => tick(at, chapter.goals.map((g) => g.id))}>{say(S.skipCh)}</button>}
        <button className="small" onClick={() => keep({ guide: 'over' })}>{say(done && last ? S.close : S.stop)}</button>
      </div>
    </section>
  );
}

function Epilogue({ s, p }: { s: GameState; p: Player }) {
  const won = s.phase === 'gameover' && s.winner === p.id;
  const line = won ? EPILOGUE[p.path ?? 'won'] : !p.alive ? EPILOGUE.fallen : EPILOGUE.lost;
  if (!won && p.alive && !s.winner) return null;
  return (
    <div className="elenacard open epilogue" data-notr>
      <Portrait size={56} /><p>{say(line, { a: bare(s.players.find((x) => x.id === s.winner)?.name) })}</p>
    </div>
  );
}
