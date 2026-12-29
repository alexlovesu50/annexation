// Battles just fought, on the land they were fought over: a tap plays them again. Only this turn's and the last one's.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FilmCard, GameState } from '../shared/types';
import { followMap, type SpotOf } from './mapSpots';
import { openFilm } from './WarBar';
import { say, type M } from './guide/say';

const T = {
  won: ['{a} won', '{a} 승리', 'Победа: {a}', '{a}获胜'], open: ['Undecided', '승부 안 남', 'Без исхода', '未分胜负'], vs: ['vs {a}', 'vs {a}', 'против {a}', '对 {a}'],
  now: ['this turn', '이번 턴', 'этот ход', '本回合'], last: ['last turn', '지난 턴', 'прошлый ход', '上回合'],
  watch: ['Watch the battle again: {a} against {b}', '{a} 대 {b} 전투 다시 보기', 'Посмотреть бой снова: {a} против {b}', '重看战斗：{a} 对 {b}'],
} satisfies Record<string, M>;
const watched = new Set<string>();   // seen once, a sign draws in to its button

/** The films to show on the map; a battle that goes on is not over yet. */
export const recentFilms = (s: GameState) => (s.films ?? []).filter((f) => f.turn >= s.turn - 1 && !s.battles.some((b) => b.id === f.battle && b.stage !== 'done')).reverse();

function Row({ s, f, onSeen }: { s: GameState; f: FilmCard; onSeen: () => void }) {
  const of = (id: string) => s.players.find((p) => p.id === id), a = of(f.attacker), d = of(f.defender), bare = (x?: { name: string }) => x?.name.replace(/^AI /, '') ?? '';
  const w = f.winner ? of(f.winner) : undefined, other = f.winner === f.defender ? a : d;
  return (
    <button className="bp-row" aria-label={say(T.watch, { a: bare(a), b: bare(d) })} onClick={() => { watched.add(f.id); onSeen(); openFilm(f.id); }}>
      <span className="bp-play" aria-hidden style={{ '--a': a?.color, '--d': d?.color } as React.CSSProperties}><svg viewBox="0 0 16 16" width="12" height="12"><path d="M5 3.2v9.6L12.6 8z" fill="currentColor" /></svg></span>
      <span className="bp-txt"><b>{w ? say(T.won, { a: bare(w) }) : say(T.open)}</b><small>{say(T.vs, { a: bare(other) })} · {say(f.turn === s.turn ? T.now : T.last)}</small></span>
    </button>);
}

export function BattlePins({ s }: { s: GameState }) {
  const box = useRef<HTMLDivElement>(null), [, look] = useState(0);
  const films = recentFilms(s), at = new Map<number, FilmCard[]>();
  for (const f of films) at.set(f.tile, [...(at.get(f.tile) ?? []), f]);
  const sites = [...at], some = sites.length > 0;
  const place = useRef<SpotOf>(() => null), edge = useRef(Infinity);   // where the open map ends: a panel at the side covers the rest
  // newest first: the first ones find room for their words, those they would cover keep the button alone
  const lay = () => {
    const taken: [number, number, number, number][] = [];
    for (const el of box.current?.children ?? []) {
      const e = el as HTMLElement, p = place.current(+e.dataset.tile!);
      e.style.visibility = p ? '' : 'hidden';
      if (!p) continue;
      const w = +e.dataset.w! || 140, h = +e.dataset.h! || 38, r: [number, number, number, number] = [p[0] - w / 2 - 4, p[1] - h - 26, p[0] + w / 2 + 4, p[1] - 14];
      const small = e.dataset.seen === '1' || r[0] < 0 || r[2] > edge.current || taken.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
      taken.push(small ? [p[0] - 18, r[1], p[0] + 18, r[3]] : r);
      e.classList.toggle('small', small);
      e.style.transform = `translate(${p[0].toFixed(1)}px, ${(p[1] - 20).toFixed(1)}px) translate(-50%, -100%)`;
    }
  };
  const again = useRef(lay); again.current = lay;
  useLayoutEffect(() => {
    // measured once with its words, so that moving the map never has to ask for sizes
    for (const el of box.current?.children ?? []) { const e = el as HTMLElement; e.classList.remove('small'); e.dataset.w = String(e.offsetWidth); e.dataset.h = String(e.offsetHeight); }
    const ends = () => {
      const map = box.current?.getBoundingClientRect(), side = document.querySelector('.main > .side')?.getBoundingClientRect();
      if (!map) return;
      edge.current = side && side.height > 0 && side.left > map.left + map.width * .3 ? side.left - map.left : map.width;
      again.current();
    };
    ends();
    const later = setTimeout(ends, 450);   // the panel slides
    return () => clearTimeout(later);
  });
  useEffect(() => (some ? followMap((f) => { place.current = f; again.current(); }) : undefined), [some]);
  if (!some) return null;
  return (
    <div className="battlepins" ref={box} data-notr>
      {sites.map(([tile, list]) => <div key={tile} className="bpin" data-tile={tile} data-seen={list.every((f) => watched.has(f.id)) ? 1 : 0}>{list.slice(0, 3).map((f) => <Row key={f.id} s={s} f={f} onSeen={() => look((n) => n + 1)} />)}</div>)}
    </div>);
}
