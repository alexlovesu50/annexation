// The end of a game: who won and how, what every nation was like, the standings, and the whole game turn by turn.
// The server sends the record (state.chron, state.finale) only once the game is over.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TILES } from '../../shared/map';
import { characterOf } from '../../shared/character';
import { STANDINGS, replay } from '../../shared/engine/annals';
import type { ChronTurn, GameState, NewsItem, Player, StandingKey } from '../../shared/types';
import { useAccount } from '../account';
import { useBack } from '../back';
import { HOME, bare, say, type M } from '../guide/say';
import { getLang, t as tr } from '../i18n';
import { TabRow } from '../motion';
import { storyOf } from '../Newspaper';
import { sectionOf } from '../newsText';
import { Remains } from '../mind/Mind';
import { leaveRoom } from '../net';
import { Carved, Slab, Stone } from '../stone/Stone';
import { Icon, type IconName } from '../ui-icons';
import { ODD, oddLine } from './oddities';
import { BADGE, CHARACTER, Medal, NameBadges, TraitBars, badgeWhy } from './badges';

const T = {
  tabs: { result: ['Result', '결과', 'Итог', '结果'], ranks: ['Rankings', '순위', 'Рейтинг', '排名'], recap: ['Look back', '돌아보기', 'Как это было', '回顾'] },
  victor: ['Victory', '승리', 'Победа', '胜利'], nobody: ['Nobody won', '승자 없음', 'Победителя нет', '无人获胜'],
  place: ['You finished in place {n} of {m}', '{m}개국 중 {n}위로 마쳤어요', 'Ваше место: {n} из {m}', '你在{m}国中名列第{n}'],
  old: ['This game began before maps were kept turn by turn: here are the news of the time, on the map of turn {n}.', '턴별 지도를 기록하기 전에 치른 턴이에요. 그때 소식을 {n}턴의 지도 위에 보여드려요.', 'Этот ход сыгран до того, как карты стали сохраняться: новости того времени показаны на карте хода {n}.', '该回合早于逐回合保存地图，以下新闻显示在第{n}回合的地图上。'],
  results: ['See the results', '결과 보기', 'Итоги игры', '查看结果'],
  fun: ['Records nobody was aiming for', '아무도 노리지 않은 기록', 'Рекорды, к которым никто не стремился', '没人想拿的纪录'],
  youwon: ['You won!', '우승을 축하해요!', 'Вы победили!', '恭喜你获胜！'],
  turns: ['Turns', '걸린 턴', 'Ходов', '回合'], battles: ['Battles won', '이긴 전투', 'Выиграно боёв', '战斗胜利'], treaties: ['Treaties', '맺은 조약', 'Договоров', '缔结条约'], calm: ['Stability', '안정도', 'Стабильность', '稳定度'], power: ['National power', '종합 국력', 'Мощь державы', '综合国力'],
  leaders: ['The leaders', '지도자들', 'Лидеры', '各国领袖'], moments: ['The moments that made it', '이 게임의 결정적 순간', 'Решающие моменты', '决定性时刻'],
  saved: ['Your badges are saved to your account.', '받은 뱃지를 계정에 저장했어요.', 'Ваши значки сохранены в аккаунте.', '徽章已保存到你的账号。'],
  guest: ['Sign in on the home screen and your badges will add up from game to game.', '첫 화면에서 로그인하면 다음 게임부터 뱃지가 쌓여요.', 'Войдите на главном экране, и значки будут копиться от игры к игре.', '在主页登录后，徽章会逐局累积。'],
  fell: ['fell on turn {n}', '{n}턴에 멸망', 'пал на ходу {n}', '第{n}回合灭亡'],
  overall: ['Overall national power', '종합 국력 순위', 'Общая мощь державы', '综合国力排名'], bycat: ['Place in each field', '항목별 순위', 'Место по областям', '各项排名'],
  pick: ['Tap a field to see its figures.', '항목을 누르면 수치가 나와요.', 'Нажмите на область, чтобы увидеть цифры.', '点击项目查看数值。'],
  turn: ['Turn {n}', '{n}턴', 'Ход {n}', '第{n}回合'], start: ['The beginning', '시작', 'Начало', '开局'], date: ['Year {y}, quarter {q}', '{y}년차 {q}분기', 'Год {y}, квартал {q}', '第{y}年第{q}季度'],
  quiet: ['A quiet quarter.', '큰 사건 없이 지나간 분기예요.', 'Спокойный квартал.', '平静的一个季度。'], play: ['Play', '재생', 'Пуск', '播放'], pause: ['Pause', '멈춤', 'Пауза', '暂停'], prev: ['Previous turn', '이전 턴', 'Предыдущий ход', '上一回合'], next: ['Next turn', '다음 턴', 'Следующий ход', '下一回合'],
  taken: ['Territories that changed hands: {n}', '주인이 바뀐 영토 {n}곳', 'Территорий сменило владельца: {n}', '易主领土：{n}处'],
  course: ['National power, turn by turn', '턴별 종합 국력', 'Мощь держав по ходам', '各回合综合国力'], close: ['See the map', '지도 보기', 'К карте', '查看地图'], home: HOME, me: ['you', '나', 'вы', '你'],
} satisfies Record<string, M | Record<string, M>>;
const FIELD: Record<StandingKey, { icon: IconName; name: M }> = {
  econ: { icon: 'dev', name: ['Economy', '경제', 'Экономика', '经济'] }, arms: { icon: 'battle', name: ['Military', '군사', 'Армия', '军事'] }, land: { icon: 'flag', name: ['Territory', '영토', 'Территория', '领土'] },
  people: { icon: 'people', name: ['Population', '인구', 'Население', '人口'] }, culture: { icon: 'log', name: ['Culture', '문화', 'Культура', '文化'] }, science: { icon: 'science', name: ['Science', '과학', 'Наука', '科学'] }, world: { icon: 'shield', name: ['Diplomacy', '외교', 'Дипломатия', '外交'] },
};
const ICON: Record<ReturnType<typeof sectionOf>, IconName> = { war: 'battle', politics: 'flag', economy: 'dev', society: 'people' };
type Tab = 'result' | 'ranks' | 'recap';
const place = (f: Record<string, number>, id: string) => 1 + Object.values(f).filter((v) => v > f[id]).length;
const num = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 100 ? Math.round(v).toLocaleString('en') : String(Math.round(v * 10) / 10));

export function Finale({ s, me, onClose }: { s: GameState; me: string; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('result'), [at, setAt] = useState<number | null>(null), [cheer, setCheer] = useState(s.winner === me);
  useBack(true, onClose);
  useBack(cheer, () => setCheer(false));
  const f = s.finale, body = useRef<HTMLDivElement>(null);
  useEffect(() => { body.current?.scrollTo({ top: 0 }); }, [tab]);
  if (!f) return null;
  if (cheer) return createPortal(<Cheer s={s} me={me} go={(x) => { setTab(x); setCheer(false); }} />, document.body);
  return createPortal(
    <div className="finale" role="dialog" aria-label={say(T.tabs[tab])} data-notr>
      <header className="fin-bar">
        <TabRow className="tabs fin-tabs" on={tab} onPick={(x) => setTab(x as Tab)} items={(['result', 'ranks', 'recap'] as const).map((x) => ({ id: x, label: say(T.tabs[x]) }))} />
        <Slab onClick={onClose}>{say(T.close)}</Slab>
        <Slab ruby onClick={leaveRoom}>{say(T.home)}</Slab>
      </header>
      <div className="fin-body" ref={body}>
        {tab === 'result' && <Result s={s} me={me} look={(turn) => { setAt(turn); setTab('recap'); }} />}
        {tab === 'ranks' && <Ranks s={s} me={me} />}
        {tab === 'recap' && <Recap s={s} me={me} at={at} />}
      </div>
    </div>, document.body);
}

const Dot = ({ p }: { p?: Player }) => <i className="fin-dot" style={{ background: p?.color ?? '#888' }} />;
const useNations = (s: GameState) => useMemo(() => new Map(s.players.map((p) => [p.id, p])), [s.players]);

// ---------- the result ----------
/** Why the game was won, without the winner's name in front of it. */
function reason(s: GameState, w?: Player) {
  const all = tr(s.winReason ?? ''), name = w ? bare(w.name) : '', at = name ? all.indexOf(name) : -1;
  return at < 0 ? all : all.slice(at + name.length).replace(/^[^:：—]*[:：—]\s*/, '');
}
/** The monument: the winner's name cut into marble. White and gold for the winner to see; the others get it in black, and split. */
function Stele({ s, w, mine }: { s: GameState; w?: Player; mine: boolean }) {
  const head = say(w ? T.victor : T.nobody), why = reason(s, w), name = w ? bare(w.name) : '';
  return (
    <Carved className={`stele st-${getLang()}`} words={head + why} own={name} cut={mine ? { tone: 'white', large: true } : { tone: 'black', large: true, cracked: true }}>
      <Laurel /><small>{head}</small>{w && <h1 className={name.length > 14 ? 'long' : ''}>{name}</h1>}{w && <i className="st-keep inlay" style={{ background: w.color }} />}{why && <p>{why}</p>}
    </Carved>
  );
}
/** You won: the whole screen is yours for a moment. */
function Cheer({ s, me, go }: { s: GameState; me: string; go: (tab: Tab) => void }) {
  const f = s.finale!, p = s.players.find((x) => x.id === me)!, badges = (f.badges[me] ?? []).slice(0, 4), odd = f.fun?.find((o) => o.who.includes(me));
  return (
    <div className="cheer" role="dialog" aria-label={say(T.youwon)} style={{ ['--c' as string]: p.color }} data-notr>
      <i className="ch-motes" aria-hidden />
      <Fireworks color={p.color} big />
      <div className="ch-body">
        <h1>{say(T.youwon)}</h1>
        <Stele s={s} w={p} mine />
        <p className="ch-who"><NameBadges p={p} size={26} />{say(T.turn, { n: f.turn })}</p>
        <ul>{badges.map((b) => <li key={b.id}><Medal id={b.id} size={54} /><b>{say(BADGE[b.id].name)}</b></li>)}</ul>
        {odd && <p className="ch-odd"><span aria-hidden>{ODD[odd.id].e}</span><span><b>{say(ODD[odd.id].name)}</b><small>{oddLine(odd)}</small></span></p>}
        <div className="ch-go"><Stone onClick={() => go('result')}>{say(T.results)}</Stone><Stone black onClick={() => go('recap')}>{say(T.tabs.recap)}</Stone><Stone ruby onClick={leaveRoom}>{say(T.home)}</Stone></div>
      </div>
    </div>
  );
}
function Result({ s, me, look }: { s: GameState; me: string; look: (turn: number | null) => void }) {
  const f = s.finale!, by = useNations(s), w = s.winner ? by.get(s.winner) : undefined, account = useAccount();
  const signed = (id: string) => (s.treaties ?? []).filter((t) => t.parties.includes(id) && t.from !== undefined).length;
  const stats: [string, string][] = w ? [
    [say(T.turns), String(f.turn)], [say(T.power), num(f.power[w.id])], ['GDP', num(f.figures.econ[w.id])], [say(FIELD.land.name), num(f.figures.land[w.id])],
    [say(T.battles), `${w.record?.won ?? 0}`], [say(T.treaties), String(signed(w.id))], [say(FIELD.culture.name), num(f.figures.culture[w.id])], [say(T.calm), String(f.calm[w.id])],
  ] : [];
  const mine = f.order.indexOf(me) + 1;
  return (
    <>
      <section className="fin-hero" style={{ ['--c' as string]: w?.color ?? '#8a8f98' }}>
        {w && <Fireworks color={w.color} />}
        <div className="fin-crown">
          <Stele s={s} w={w} mine={s.winner === me} />
          {mine > 0 && <p className="fin-mine">{s.winner === me ? say(T.youwon) : say(T.place, { n: mine, m: f.order.length })}</p>}
        </div>
        {w && <dl className="fin-stats">{stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        <div className="fin-acts">{(s.chron?.length ?? 0) > 1 && <Stone black onClick={() => look(null)}>{say(T.tabs.recap)}</Stone>}<Stone ruby onClick={leaveRoom}>{say(T.home)}</Stone></div>
      </section>
      <Remains s={s} me={me} />
      <section className="fin-sec">
        <h2>{say(T.leaders)}</h2>
        <div className="fin-leaders">
          {[...f.order].sort((a, b) => Number(b === s.winner) - Number(a === s.winner)).map((id) => {
            const p = by.get(id), badges = f.badges[id] ?? [];
            if (!p) return null;
            const gone = fellOn(s, id);
            return (
              <article key={id} className={'fin-card' + (id === me ? ' me' : '')} style={{ ['--c' as string]: p.color }}>
                <div className="fc-head"><b className="fc-place">{id === s.winner ? '🏆' : f.order.indexOf(id) + 1}</b><Dot p={p} /><b className="fc-name">{bare(p.name)}</b>{id === me && <small className="muted">({say(T.me)})</small>}
                  <small className="fc-char">{say(CHARACTER[characterOf(f.traits[id])].name)}{gone ? ` · ${say(T.fell, { n: gone })}` : ''}</small></div>
                <ul>{badges.slice(0, 3).map((b, k) => <li key={b.id} className={k ? '' : 'first'}><Medal id={b.id} size={k ? 32 : 46} /><span><b>{say(BADGE[b.id].name)}</b><small>{badgeWhy(b)}</small></span></li>)}</ul>
                {badges.length > 3 && <div className="fc-more">{badges.slice(3).map((b) => <span key={b.id} data-tip={badgeWhy(b)}><Medal id={b.id} size={22} />{say(BADGE[b.id].name)}</span>)}</div>}
                <TraitBars t={f.traits[id]} />
              </article>);
          })}
        </div>
        {f.turn >= 4 && f.order.includes(me) && <p className="muted fin-note">{say(account && by.get(me)?.card ? T.saved : T.guest)}</p>}
      </section>
      {!!f.fun?.length && <section className="fin-sec">
        <h2>{say(T.fun)}</h2>
        <ul className="fin-fun">{f.fun.map((o) => <li key={o.id} className={o.who.includes(me) ? 'me' : ''}>
          <span className="ff-e" aria-hidden>{ODD[o.id].e}</span>
          <div><b>{say(ODD[o.id].name)}</b><span className="ff-who">{o.who.map((id) => <span key={id}><Dot p={by.get(id)} />{bare(by.get(id)?.name)}</span>)}</span><small>{oddLine(o)}</small></div></li>)}</ul>
      </section>}
      {f.top.length > 0 && <section className="fin-sec">
        <h2>{say(T.moments)}</h2>
        <ol className="fin-moments">{f.top.map((n, i) => <li key={i}><button onClick={() => look(n.turn)}><small>{say(T.turn, { n: n.turn })}</small><Story s={s} n={n} /></button></li>)}</ol>
      </section>}
    </>
  );
}
/** The turn a nation's last strength was gone, or 0 if it still stands. */
function fellOn(s: GameState, id: string) {
  if (s.players.find((p) => p.id === id)?.alive !== false) return 0;
  const last = Math.max(-1, ...(s.chron ?? []).filter((c) => (c.idx[id] ?? 0) > 0).map((c) => c.turn));
  return last + 1;
}
function Story({ s, n }: { s: GameState; n: NewsItem }) {
  const h = storyOf(s, n);
  return <span className="fin-story"><Icon n={ICON[sectionOf(n)]} size={15} /><span><b>{h.h}</b>{h.d && <small>{h.d}</small>}</span></span>;
}
function Laurel() {
  const leaf = (a: number) => <path key={a} d="M0-34c4 3 5 8 1.500 13C-3-24-3.500-30 0-34z" transform={`rotate(${a})`} />;
  return <svg className="laurel" viewBox="-44 -44 88 78" aria-hidden><g fill="currentColor">{[-36, -54, -72, -90, -108, -126, -144].map((a) => <g key={a}>{leaf(a)}{leaf(-a)}</g>)}</g>
    <path d="M0-20l5.500 11.500 12.500 1.700-9.200 8.700 2.300 12.500L0 8.300l-11.100 6.100 2.300-12.500-9.200-8.700 12.500-1.700z" fill="currentColor" /></svg>;
}

/** Fireworks over the winner's name: ten seconds, then the sky is quiet again. `big`: the whole screen, longer, with confetti. */
function Fireworks({ color, big }: { color: string; big?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, g = cv?.getContext('2d');
    if (!cv || !g || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const dpr = Math.min(1.5, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; g.scale(dpr, dpr);
    type P = { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; r: number };
    let ps: P[] = [], last = performance.now(), next = 0, raf = 0;
    const t0 = last, long = big ? 18 : 10, small = W < 600, tones = [color, '#ffe2a0', '#fff6df', '#f0b429'];
    const burst = () => {
      const x = W * (0.12 + 0.76 * Math.random()), y = H * (0.1 + 0.36 * Math.random()), c = tones[Math.floor(Math.random() * tones.length)], n = W < 600 ? 46 : 80, v = (W < 600 ? 95 : 150) * (0.8 + 0.4 * Math.random());
      for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI + Math.random() * 0.1, k = v * (Math.random() < 0.6 ? 0.85 + 0.15 * Math.random() : 0.2 + 0.65 * Math.random()); ps.push({ x, y, vx: Math.cos(a) * k, vy: Math.sin(a) * k, life: 0, max: 1.3 + Math.random() * 0.9, c: Math.random() < 0.2 ? '#fff6df' : c, r: 0.9 + Math.random() * 0.9 }); }
    };
    // paper from both sides, then a light fall from above
    type C = { x: number; y: number; vx: number; vy: number; a: number; s: number; c: string; r: number };
    let cs: C[] = [], fall = 0;
    const paper = ['#f0b429', '#ffe2a0', '#ffffff', color, '#e5484d', '#4aa3ff', '#46c28e'], piece = (x: number, y: number, vx: number, vy: number): C => ({ x, y, vx, vy, a: Math.random() * 6.3, s: 2 + Math.random() * 6, c: paper[Math.floor(Math.random() * paper.length)], r: (small ? 3.4 : 4.6) + Math.random() * 3 });
    if (big) for (let i = 0; i < (small ? 90 : 170); i++) { const side = i % 2; cs.push(piece(side ? W + 6 : -6, H * (0.66 + 0.12 * Math.random()), (side ? -1 : 1) * (0.15 + Math.random()) * Math.min(W, 1200) * 0.8, -(0.45 + Math.random()) * H * 0.85)); }
    const papers = (dt: number, t: number) => {
      if (t > 1.5 && t < long - 3 && t > fall && cs.length < 220) { cs.push(piece(Math.random() * W, -10, 0, 40)); fall = t + (small ? 0.09 : 0.05); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.95;
      for (const p of cs) {
        const drag = Math.exp(-1.5 * dt); p.vx *= drag; p.vy = p.vy * drag + 170 * dt; p.a += p.s * dt; p.x += (p.vx + 22 * Math.sin(p.a * 0.6)) * dt; p.y += p.vy * dt;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a * 0.5); g.scale(1, Math.cos(p.a)); g.fillStyle = p.c; g.fillRect(-p.r / 2, -p.r, p.r, p.r * 2); g.restore();
      }
      cs = cs.filter((p) => p.y < H + 20);
    };
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000), t = (now - t0) / 1000;
      last = now;
      if (t < long && t > next) { burst(); if (big && t < 3 && !small) burst(); next = t + (big ? 0.25 : 0.35) + Math.random() * (big ? 0.5 : 0.7); }
      g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
      for (const p of ps) {
        p.life += dt; const drag = Math.exp(-1.7 * dt); p.vx *= drag; p.vy = p.vy * drag + 42 * dt;
        const x = p.x + p.vx * dt, y = p.y + p.vy * dt, k = 1 - p.life / p.max;
        g.strokeStyle = p.c; g.globalAlpha = Math.max(0, k * k) * (k < 0.4 && Math.random() < 0.3 ? 0.3 : 0.9); g.lineWidth = p.r; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x - p.vx * 0.09, y - p.vy * 0.09); g.lineTo(x, y); g.stroke();
        p.x = x; p.y = y;
      }
      if (big) papers(dt, t);
      g.globalAlpha = 1; ps = ps.filter((p) => p.life < p.max);
      if (t < long || ps.length || cs.length) raf = requestAnimationFrame(step); else g.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [color, big]);
  return <canvas ref={ref} className="fin-sky" aria-hidden />;
}

// ---------- the standings ----------
function Ranks({ s, me }: { s: GameState; me: string }) {
  const f = s.finale!, by = useNations(s), [key, setKey] = useState<StandingKey>('econ');
  const top = Math.max(1e-6, ...Object.values(f.figures[key]));
  const list = [...f.order].sort((a, b) => f.figures[key][b] - f.figures[key][a]);
  return (
    <div className="fin-cols">
      <section className="fin-sec">
        <h2>{say(T.overall)}</h2>
        <ol className="fin-bars">{f.order.map((id, i) => <Bar key={id} n={i + 1} p={by.get(id)} me={id === me} v={f.power[id]} max={Math.max(1, f.power[f.order[0]])} />)}</ol>
      </section>
      <section className="fin-sec">
        <h2>{say(T.bycat)}</h2>
        <div className="fin-grid" style={{ gridTemplateColumns: `minmax(88px, 1.6fr) repeat(${STANDINGS.length}, minmax(0, 1fr))` }} role="table">
          <span />
          {STANDINGS.map((x) => <button key={x.id} className={'fg-h' + (key === x.id ? ' on' : '')} aria-pressed={key === x.id} aria-label={say(FIELD[x.id].name)} data-tip={say(FIELD[x.id].name)} onClick={() => setKey(x.id)}><Icon n={FIELD[x.id].icon} size={17} /><small>{say(FIELD[x.id].name)}</small></button>)}
          {f.order.map((id) => <div key={id} className={'fg-row' + (id === me ? ' me' : '')}>
            <span className="fg-name"><Dot p={by.get(id)} /><span>{bare(by.get(id)?.name)}</span></span>
            {STANDINGS.map((x) => { const n = place(f.figures[x.id], id); return <span key={x.id} className={`fg-c r${Math.min(4, n)}` + (key === x.id ? ' on' : '')}>{n}</span>; })}
          </div>)}
        </div>
        <h3 className="fin-field"><Icon n={FIELD[key].icon} size={16} />{say(FIELD[key].name)}</h3>
        <ol className="fin-bars">{list.map((id) => <Bar key={id} n={place(f.figures[key], id)} p={by.get(id)} me={id === me} v={f.figures[key][id]} max={top} />)}</ol>
        <p className="muted fin-note">{say(T.pick)}</p>
      </section>
    </div>
  );
}
function Bar({ n, p, v, max, me }: { n: number; p?: Player; v: number; max: number; me: boolean }) {
  return <li className={me ? 'me' : ''}><b>{n}</b><span className="fb-name"><Dot p={p} /><span>{bare(p?.name)}</span></span><span className="fb-track"><i style={{ width: `${Math.max(1, (100 * v) / max)}%`, background: p?.color }} /></span><span className="fb-v">{num(v)}</span></li>;
}

// ---------- turn by turn ----------
function Recap({ s, me, at }: { s: GameState; me: string; at: number | null }) {
  const chron = s.chron ?? [], from = at === null ? 0 : Math.max(0, chron.findIndex((c) => c.turn === at));
  const [i, setI] = useState(from), [run, setRun] = useState(false), c = chron[i];
  useEffect(() => {
    if (!run) return;
    if (i >= chron.length - 1) { setRun(false); return; }
    const id = setTimeout(() => setI(i + 1), chron[i].news.length ? 2000 : 1100);
    return () => clearTimeout(id);
  }, [run, i, chron]);
  const go = (n: number) => { setRun(false); setI(Math.max(0, Math.min(chron.length - 1, n))); };
  const own = useMemo(() => replay(chron, s.tiles.length, i + 1), [chron, s.tiles.length, i]);
  // on a phone the map is wider than the screen: bring what happened this turn into view
  const view = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const v = view.current, t = c?.news.find((n) => n.tile !== undefined)?.tile ?? (i ? c?.own[0]?.[0] : undefined);
    if (v && t !== undefined && v.scrollWidth > v.clientWidth + 4) v.scrollTo({ left: (TILES[t].x / 2160) * v.scrollWidth - v.clientWidth / 2, behavior: 'smooth' });
  }, [c, i]);
  if (!c) return null;
  // in a game older than the annals only some turns know how strong everybody was
  const known = chron.filter((x) => Object.keys(x.idx).length), here = known.findIndex((x) => x.turn >= c.turn), old = c.turn < (s.finale!.since ?? 0);
  const moved = i ? c.own.length : 0, y = Math.floor((c.turn - 1) / 4) + 1, q = ((c.turn - 1) % 4) + 1;
  return (
    <div className="recap">
      <div className="rc-map">
        <div className="rc-scroll" ref={view}><WorldMap s={s} own={own} fresh={i ? c.own.map((x) => x[0]) : NONE} marks={c.news} /></div>
        <div className="rc-date"><b>{c.turn ? say(T.turn, { n: c.turn }) : say(T.start)}</b>{c.turn > 0 && <small>{say(T.date, { y, q })}</small>}</div>
      </div>
      <div className="rc-ctl">
        <button aria-label={say(T.prev)} disabled={!i} onClick={() => go(i - 1)}>◀</button>
        <button className="primary" aria-label={say(run ? T.pause : T.play)} onClick={() => { if (!run && i >= chron.length - 1) setI(0); setRun(!run); }}>{run ? '❚❚' : '▶'}</button>
        <button aria-label={say(T.next)} disabled={i >= chron.length - 1} onClick={() => go(i + 1)}>▶|</button>
        <input type="range" min={0} max={chron.length - 1} value={i} aria-label={say(T.turn, { n: c.turn })} onChange={(e) => go(+e.target.value)} />
      </div>
      <div className="rc-cols">
        <section className="fin-sec rc-news">
          {c.news.length ? <ul>{c.news.map((n, k) => <li key={`${c.turn}.${k}`}><Story s={s} n={n} /></li>)}</ul> : <p className="muted">{say(T.quiet)}</p>}
          {old && <p className="muted">{say(T.old, { n: s.finale!.since! })}</p>}
          {moved > 0 && <p className="muted">{say(T.taken, { n: moved })}</p>}
        </section>
        {known.length > 1 && <section className="fin-sec"><h2>{say(T.course)}</h2><Course s={s} chron={known} i={Math.max(0, here)} go={(k) => go(chron.indexOf(known[Math.max(0, Math.min(known.length - 1, k))]))} me={me} /></section>}
      </div>
    </div>
  );
}
const NONE: number[] = [];
const LAND = TILES.flatMap((t, i) => (t.kind === 'land' ? [i] : []));
/** The satellite map (6 map units to a degree, see globe/geo.ts) with every territory in its holder's colour. */
const WorldMap = memo(function WorldMap({ s, own, fresh, marks }: { s: GameState; own: string[]; fresh: number[]; marks: NewsItem[] }) {
  const color = useMemo(() => new Map(s.players.map((p) => [p.id, p.color])), [s.players]), hot = new Set(fresh);
  const spots = [...new Map(marks.filter((n) => n.tile !== undefined).map((n) => [n.tile!, n])).values()];
  return (
    <svg className="worldmap" viewBox="0 20 2160 780" preserveAspectRatio="xMidYMid slice">
      {[-66, 2094].map((x) => <image key={x} href="/assets/earth/color.jpg" x={x} y={-72} width={2161} height={1080} preserveAspectRatio="none" />)}
      <rect x="0" y="0" width="2200" height="820" className="wm-dim" />
      {LAND.map((t) => <path key={t} d={TILES[t].path} fill={color.get(own[t]) ?? 'transparent'} className={'wm-t' + (own[t] ? ' held' : '') + (hot.has(t) ? ' hot' : '')} />)}
      {spots.map((n) => <g key={`${n.turn}.${n.tile}.${n.kind}`} transform={`translate(${TILES[n.tile!].x} ${TILES[n.tile!].y})`} className={'wm-mark ' + (n.kind === 'nuke_strike' ? 'nuke' : '')}><circle r="16" /><circle r="16" className="ring" /></g>)}
    </svg>
  );
});

/** National power of every nation over the game; a tap goes to that turn. */
function Course({ s, chron, i, go, me }: { s: GameState; chron: ChronTurn[]; i: number; go: (n: number) => void; me: string }) {
  const f = s.finale!, by = useNations(s), W = 520, H = 200, L = 28, R = 10, top = 10, B = 20, n = Math.max(1, chron.length - 1);
  const X = (k: number) => L + ((W - L - R) * k) / n, Y = (v: number) => top + (H - top - B) * (1 - v / 100);
  const lines = useMemo(() => f.order.map((id) => ({ id, d: chron.map((c, k) => `${k ? 'L' : 'M'}${X(k).toFixed(1)},${Y(c.idx[id] ?? 0).toFixed(1)}`).join('') })), [chron, f.order]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = chron[i], rows = [...f.order].sort((a, b) => (now.idx[b] ?? 0) - (now.idx[a] ?? 0));
  const pick = (e: React.PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); go(Math.round((((e.clientX - r.left) / r.width) * W - L) / ((W - L - R) / n))); };
  return (
    <>
      <svg className="course" viewBox={`0 0 ${W} ${H}`} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }} onPointerMove={(e) => { if (e.buttons) pick(e); }}>
        {[0, 50, 100].map((v) => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} /><text x={L - 5} y={Y(v) + 4} textAnchor="end">{v}</text></g>)}
        <text x={L} y={H - 4}>{chron[0].turn}</text><text x={W - R} y={H - 4} textAnchor="end">{chron[chron.length - 1].turn}</text>
        {lines.map((l) => <path key={l.id} d={l.d} stroke={by.get(l.id)?.color} strokeWidth={l.id === me ? 3 : 2} />)}
        <line className="now" x1={X(i)} x2={X(i)} y1={top} y2={H - B} />
        {f.order.map((id) => <circle key={id} cx={X(i)} cy={Y(now.idx[id] ?? 0)} r="4.5" fill={by.get(id)?.color} />)}
      </svg>
      <ul className="course-key">{rows.map((id) => <li key={id}><Dot p={by.get(id)} />{bare(by.get(id)?.name)}<b>{num(now.idx[id] ?? 0)}</b></li>)}</ul>
    </>
  );
}
