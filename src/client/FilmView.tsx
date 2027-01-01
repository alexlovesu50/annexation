// Watching a battle again: the same screen as the battle itself, fed from the film the server kept.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Battle, FilmFrame, GameState } from '../shared/types';
import { BattleView } from './BattleView';
import type { FieldScene } from './fieldScene';
import { getFilm } from './net';
import { say, type M } from './guide/say';

const FILM = {
  tag: ['Replay', '다시 보기', 'Повтор', '重看'], play: ['Play', '재생', 'Смотреть', '播放'], pause: ['Pause', '멈춤', 'Пауза', '暂停'],
  round: ['Round {n}', '{n}라운드', 'Раунд {n}', '第 {n} 轮'], move: ['Move {a} of {b}', '{b}수 중 {a}번째', 'Ход {a} из {b}', '第 {a}/{b} 步'], load: ['Loading the replay…', '전투 기록을 불러오는 중…', 'Загружаем повтор…', '正在载入战斗记录…'],
} satisfies Record<string, M>;
export const filmTag = () => say(FILM.tag);

export interface FilmCtl { i: number; n: number; first: number; ground: boolean; running: boolean; go: (i: number) => void; run: (on: boolean) => void; ended: () => void; /** whose film it is: they feel the hits on their own side again */ me: string;
  /** the trailer moves the camera itself, and the time */ see?: (f: FieldScene) => void; speed?: number; /** what of it can be heard, and how far across the picture: -1 left, 1 right */ heard?: (k: 'gun' | 'rifle' | 'blast', side: number) => void }

/** Rounds to pick from; a battle in the air has many moves, so it gets a slider. */
export function FilmBar({ f, again }: { f: FilmCtl; again?: () => void }) {
  return (
    <div className="filmbar" data-notr>
      {f.ground
        ? <div className="film-rounds" role="group" aria-label={say(FILM.tag)}>{Array.from({ length: f.n }, (_, k) => <button key={k} className={'small' + (k === f.i ? ' on' : '')} aria-label={say(FILM.round, { n: k + f.first })} aria-pressed={k === f.i} onClick={() => (k === f.i ? again?.() : f.go(k))}>{k + f.first}</button>)}</div>
        : <><button className="small" onClick={() => { if (!f.running && f.i >= f.n - 1) f.go(0); f.run(!f.running); }}>{f.running ? `⏸ ${say(FILM.pause)}` : `▶ ${say(FILM.play)}`}</button>
          <input type="range" min={0} max={f.n - 1} value={f.i} aria-label={say(FILM.tag)} onChange={(e) => { f.run(false); f.go(+e.target.value); }} /></>}
      <small className="muted">{f.ground ? say(FILM.round, { n: f.i + f.first }) : say(FILM.move, { a: f.i, b: f.n - 1 })}</small>
    </div>);
}

export function FilmView({ s, me, id, onClose }: { s: GameState; me: string; id: string; onClose: () => void }) {
  const card = s.films?.find((f) => f.id === id);
  const [frames, setFrames] = useState<FilmFrame[] | null>(null);
  const [i, setI] = useState(0), [running, run] = useState(true), [over, setOver] = useState(false);
  useEffect(() => { let on = true; void getFilm(id).then((f) => { if (!on) return; if (f) setFrames(f); else onClose(); }); return () => { on = false; }; }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = frames?.length ?? 0, ground = !!frames?.[0]?.w;
  const go = useCallback((k: number) => { setOver(false); setI(k); }, []);
  const ended = useCallback(() => { if (i < n - 1) setI(i + 1); else setOver(true); }, [i, n]);
  // in the air, one move after another
  useEffect(() => {
    if (!frames || ground || !running) return;
    const t = setTimeout(() => { if (i < n - 1) setI(i + 1); else { run(false); setOver(true); } }, 1200);
    return () => clearTimeout(t);
  }, [frames, ground, running, i, n]);
  const b = useMemo<Battle | null>(() => {
    if (!card || !frames?.[i]) return null;
    const x = frames[i], end = over && i === n - 1 && !!card.winner;
    return {
      id: `film ${id}`, tile: card.tile, domain: card.domain, attacker: card.attacker, defender: card.defender, pool: [], force: {}, stage: end ? 'done' : 'fight',
      peaceVotes: [], mountain: false, paratrooper: false, noAttackerRetreat: false, setup: {}, setupDone: [], pieces: x.pieces ?? [], reserves: {}, turn: x.turn ?? 'A', movesLeft: 1, consecutivePasses: 0, log: [],
      wego: x.w, result: end ? { winner: card.winner!, loser: card.winner === card.attacker ? card.defender : card.attacker, reason: card.reason ?? '' } : undefined,
    };
  }, [card, frames, i, n, over, id]);
  if (!card || !b) return <div className="bscreen film-wait"><button className="small" onClick={onClose}>← Back to map</button><p className="muted" data-notr>{say(FILM.load)}</p></div>;
  return <BattleView s={s} me="" b={b} onClose={onClose} film={{ i, n, first: (frames?.[0]?.w?.round ?? 2) - 1, ground, running, go, run, ended, me }} cond={card.cond} />;
}
