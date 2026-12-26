/** The speaker's platform: the player gives the speech in person, into the microphone and, if they like, the camera.
 *  Sound and picture stay on this device: only a score goes to the game, and nothing is recorded. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GameState, Player, SpeechStage, SpeechTheme } from '../shared/types';
import { READ_OUT, THEMES, moods, speechBlock, speechWorth } from '../shared/engine/leader';
import { act } from './net';
import { useBack } from './back';
import { Glide } from './motion';
import { hush, musicPrefs } from './music';
import { RATE, applause, floorOf, judge, openMic, speaking, type Delivery, type Mic, type Sample } from './delivery';
import { BYE, HELLO, LINES } from './guide/speeches';
import { bare, say, type M } from './guide/say';

const MOST = 75;   // seconds
export const THEME: Record<SpeechTheme, { icon: string; name: M; about: M }> = {
  economy: { icon: '🍞', name: ['Everyday life', '민생', 'Жизнь людей', '民生'], about: ['Prices, food and jobs. If output shrinks next turn, charm −4.', '물가, 먹거리, 일자리 이야기예요. 다음 턴에 경제가 줄면 매력 −4.', 'Цены, еда, работа. Если экономика сожмётся в следующем ходу, обаяние −4.', '物价、食物与就业。若下回合经济萎缩，魅力 −4。'] },
  peace: { icon: '🕊', name: ['Peace', '평화', 'Мир', '和平'], about: ['Every nation likes you a little more. Attack someone within 4 turns and it is held against you: charm −10.', '모든 나라와의 관계도 조금 좋아져요. 4턴 안에 먼저 공격하면 매력 −10.', 'Отношения со всеми чуть теплее. Нападёте в течение 4 ходов — обаяние −10.', '与各国关系略有改善。若 4 回合内率先进攻，魅力 −10。'] },
  unity: { icon: '🤝', name: ['Unity', '통합', 'Единство', '团结'], about: ['Also raises stability a little.', '안정도도 조금 올라가요.', 'Немного повышает и стабильность.', '稳定度也会略微上升。'] },
  strength: { icon: '🛡', name: ['Resolve', '결의', 'Решимость', '决心'], about: ['Eases war weariness, but every other nation grows wary: relations −3.', '전쟁 피로가 줄지만 다른 나라들이 경계해요. 관계 −3.', 'Снижает усталость от войны, но другие страны настораживаются: отношения −3.', '缓解厌战情绪，但其他国家会警惕：关系 −3。'] },
};
const T = {
  title: ['Give a speech', '연설하기', 'Выступить с речью', '发表演讲'],
  home: ['To the nation', '국민에게', 'К народу', '对国民'], world: ['World Assembly', '세계 총회', 'Всемирная ассамблея', '世界大会'],
  subject: ['What people want to hear about', '사람들이 듣고 싶은 이야기', 'О чём хотят услышать люди', '民众想听什么'],
  mic: ['Speak in person', '직접 연설하기', 'Выступить лично', '亲自演讲'],
  paper: ['Let the spokesperson read it', '대변인이 대신 읽기', 'Пусть прочтёт пресс-секретарь', '由发言人代读'],
  camera: ['Show my face with the camera', '카메라로 내 모습 비추기', 'Показать меня на камере', '用摄像头显示我'],
  safe: ['Your voice and picture never leave this device and are not recorded. Only the score is sent.', '목소리와 영상은 이 기기를 떠나지 않고 녹음도 안 해요. 점수만 게임에 전해져요.', 'Голос и видео не покидают устройство и не записываются. В игру уходит только оценка.', '你的声音和画面不会离开本设备，也不会被录制，只会发送得分。'],
  effect: ['Opinion {a}, charm {c}', '여론 {a}, 매력 {c}', 'Мнение {a}, обаяние {c}', '民意 {a}，魅力 {c}'],
  rel: ['relations {r}', '관계 {r}', 'отношения {r}', '关系 {r}'],
  range: ['In person: opinion {a} to {b} by how well you speak', '직접 하면 전달력에 따라 여론 {a}~{b}', 'Лично: мнение от {a} до {b}, смотря как скажете', '亲自演讲：视表现民意 {a} 至 {b}'],
  wait: ['Allow the microphone…', '마이크를 허용해 주세요…', 'Разрешите микрофон…', '请允许使用麦克风…'],
  denied: ['The microphone could not be opened. Allow it for this site in the browser settings, or let the spokesperson read it.', '마이크를 열 수 없어요. 브라우저 설정에서 이 사이트의 마이크를 허용하거나, 대변인에게 맡기세요.', 'Не удалось включить микрофон. Разрешите его для сайта в настройках браузера или доверьте речь пресс-секретарю.', '无法打开麦克风。请在浏览器设置中允许本网站使用，或由发言人代读。'],
  quiet: ['We could hardly hear you. Try again a little closer.', '목소리가 거의 안 들렸어요. 조금 더 가까이에서 다시 해 보세요.', 'Вас почти не было слышно. Попробуйте ещё раз, чуть ближе.', '几乎听不到你的声音，请靠近一点再试。'],
  finish: ['Finish the speech', '연설 마치기', 'Закончить речь', '结束演讲'],
  next: ['Your own words are fine too. Tap the text for the next line.', '내 말로 바꿔도 돼요. 글을 누르면 다음 줄로 넘어가요.', 'Можно и своими словами. Нажмите на текст, чтобы перейти дальше.', '也可以用自己的话。点按文字进入下一句。'],
  live: ['LIVE', '생방송', 'ЭФИР', '直播'],
  power: ['Voice', '힘 있는 목소리', 'Голос', '声音力度'], tone: ['Intonation', '억양', 'Интонация', '语调'], pause: ['Pauses', '쉬어 가기', 'Паузы', '停顿'], length: ['Length', '길이', 'Длина', '时长'],
  again: ['Again', '다시 하기', 'Ещё раз', '重来'], give: ['Broadcast it', '이대로 발표', 'Передать в эфир', '就此播出'],
  close: ['Close', '닫기', 'Закрыть', '关闭'],
} satisfies Record<string, M>;
const VERDICT: [number, M][] = [
  [0.85, ['The square will not stop clapping.', '광장의 박수가 그치지 않아요.', 'Площадь не перестаёт аплодировать.', '广场上掌声经久不息。']],
  [0.65, ['They will quote this tomorrow.', '내일 신문마다 인용될 연설이에요.', 'Завтра это будут цитировать.', '明天人们会引用这段话。']],
  [0.45, ['A solid speech.', '무난한 연설이에요.', 'Крепкая речь.', '一场稳健的演讲。']],
  [0, ['Some looked at their watches.', '시계를 보는 사람이 있었어요.', 'Кое-кто поглядывал на часы.', '有人在看表。']],
];
const TIP: Record<'power' | 'tone' | 'pause' | 'length', M> = {
  power: ['Speak up, as if to the last row.', '맨 뒷줄까지 들리게 크게 말해 보세요.', 'Говорите громче, словно для последнего ряда.', '大声一点，让最后一排也听见。'],
  tone: ['Lift the words that matter.', '중요한 말에 힘을 주고 높낮이를 살려 보세요.', 'Выделяйте голосом главные слова.', '重要的词语要抬高语调。'],
  pause: ['Stop for a breath after each sentence.', '한 문장이 끝나면 잠깐 쉬어 보세요.', 'Делайте вдох после каждой фразы.', '每句话后停顿片刻。'],
  length: ['Take your time: about 20 seconds.', '20초쯤 여유 있게 말해 보세요.', 'Не спешите: секунд двадцать.', '不要急，讲二十秒左右。'],
};
const plus = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.round(Math.abs(x) * 10) / 10;
type Step = { k: 'plan'; note?: M } | { k: 'open' } | { k: 'live' } | { k: 'done'; d: Delivery };

export function Podium({ s, p, onClose }: { s: GameState; p: Player; onClose: () => void }) {
  const mood = moods(s, p);
  const [stage, setStage] = useState<SpeechStage>('home');
  const [theme, setTheme] = useState<SpeechTheme>(() => [...THEMES].sort((a, b) => mood[b] - mood[a])[0]);
  const [camera, setCamera] = useState(false);
  const [step, setStep] = useState<Step>({ k: 'plan' });
  const [line, setLine] = useState(0);
  const mic = useRef<Mic | null>(null), heard = useRef<Sample[]>([]), alive = useRef(true), taps = useRef(0);
  const video = useRef<HTMLVideoElement>(null), level = useRef<HTMLDivElement>(null), clock = useRef<HTMLSpanElement>(null);
  const me = bare(p.name), script = [HELLO[stage], ...LINES[stage][theme], BYE[stage]];
  const off = () => { mic.current?.stop(); mic.current = null; hush(false); };
  const leave = () => { off(); onClose(); };
  useBack(true, leave);
  useEffect(() => { alive.current = true; return () => { alive.current = false; off(); }; }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') leave(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); });

  const begin = async () => {
    setStep({ k: 'open' }); setLine(0); heard.current = []; const turn = ++taps.current;
    try {
      const m = await openMic(camera);
      if (!alive.current || turn !== taps.current) { m.stop(); return; }
      mic.current = m; hush(true); setStep({ k: 'live' });
    } catch { if (alive.current && turn === taps.current) setStep({ k: 'plan', note: T.denied }); }
  };
  const finish = () => {
    const d = judge(heard.current);
    off();
    if (!d) { setStep({ k: 'plan', note: T.quiet }); return; }
    const m = musicPrefs();
    applause(d.score, m.on ? m.vol : 0);
    setStep({ k: 'done', d });
  };
  const end = useRef(finish); end.current = finish;
  // listening: the meter, the clock, and the next line after each spoken sentence
  useEffect(() => {
    if (step.k !== 'live') return;
    const m = mic.current!;
    if (video.current && camera) { video.current.srcObject = m.stream; void video.current.play().catch(() => {}); }
    let said = 0, rest = 0, was = performance.now();
    const begun = was;
    const id = window.setInterval(() => {
      const now = performance.now(), n = Math.min(RATE, Math.max(1, Math.round((now - was) / 1000 * RATE)));   // timers slip on phones: fill in what was missed
      was = now;
      const x = m.read();
      for (let i = 0; i < n; i++) heard.current.push(x);
      const on = heard.current.length > 10 && speaking(x.db, floorOf(heard.current.slice(-400)));
      if (on) { said += n; rest = 0; } else rest += n;
      if (said >= RATE * 1.6 && rest >= RATE * 0.45) { said = 0; setLine((l) => Math.min(l + 1, 4)); }
      if (level.current) level.current.style.clipPath = `inset(0 ${(100 - Math.max(2, Math.min(100, (x.db + 60) / 0.48))).toFixed(1)}% 0 0)`;
      const t = Math.floor((now - begun) / 1000);
      if (clock.current) clock.current.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      if (t >= MOST) end.current();
    }, 1000 / RATE);
    const hide = () => { if (document.hidden) { off(); setStep({ k: 'plan' }); } };   // the microphone never stays open behind another app
    document.addEventListener('visibilitychange', hide);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', hide); };
  }, [step.k]);

  const give = (delivery?: number) => { act({ t: 'speech', theme, stage, ...(delivery === undefined ? {} : { delivery }) }); leave(); };
  const words = (v: number) => { const w = speechWorth(s, p, theme, stage, v); return say(T.effect, { a: plus(w.approval), c: plus(w.charm) }) + (w.relations ? `, ${say(T.rel, { r: plus(w.relations) })}` : ''); };
  const low = speechWorth(s, p, theme, stage, 0.3).approval, high = speechWorth(s, p, theme, stage, 1).approval;
  const shut = speechBlock(s, p, stage), noWorld = stage === 'home' && !!speechBlock(s, p, 'world') && !shut;
  const live = step.k === 'live';

  return createPortal(
    <div className="modal-back podium-back" onClick={live || step.k === 'done' ? undefined : leave}>
      <div className="modal podium" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={say(T.title)} data-notr>
        <div className="ug-head"><h3 className="grow">{say(T.title)}</h3><button className="small" onClick={leave} aria-label={say(T.close)}>✕</button></div>
        <div className="pd-body">
          <div className={`pd-screen${live ? ' on' : ''}`} style={{ '--nation': p.color } as React.CSSProperties}>
            <Stage world={stage === 'world'} />
            {live && camera && <video ref={video} muted playsInline autoPlay />}
            {live && <span className="pd-live"><i />{say(T.live)} <span ref={clock}>0:00</span></span>}
            <div className="pd-band"><b>{me}</b><span>{say(stage === 'home' ? T.home : T.world)} · {say(THEME[theme].name)}</span></div>
          </div>
          {(step.k === 'plan' || step.k === 'open') && <>
            <Glide className="seg">{(['home', 'world'] as SpeechStage[]).map((x) => (
              <button key={x} className={stage === x ? 'on' : ''} disabled={x === 'world' && noWorld} data-why="The World Assembly is not in session" onClick={() => setStage(x)}>{x === 'home' ? '📺' : '🏛'} {say(T[x])}</button>))}</Glide>
            <small className="pd-lab">{say(T.subject)}</small>
            <div className="pd-themes">{THEMES.map((t) => (
              <button key={t} className={theme === t ? 'on' : ''} onClick={() => setTheme(t)}>
                <span>{THEME[t].icon} {say(THEME[t].name)}</span><i className="pd-want"><b style={{ width: `${mood[t] * 100}%` }} /></i></button>))}</div>
            <p className="pd-about">{say(THEME[theme].about)}</p>
            {step.k === 'plan' && step.note && <p className="pd-note">{say(step.note)}</p>}
            <label className="pd-cam"><input type="checkbox" checked={camera} onChange={(e) => setCamera(e.target.checked)} />{say(T.camera)}</label>
            <button className="primary pd-main" disabled={step.k === 'open' || !!shut} data-why={shut ?? undefined} onClick={() => void begin()}>🎙 {say(step.k === 'open' ? T.wait : T.mic)}</button>
            <small className="pd-lab">{say(T.range, { a: plus(low), b: plus(high) })}</small>
            <button className="pd-alt" disabled={!!shut} data-why={shut ?? undefined} onClick={() => give()}>{say(T.paper)}<small>{words(READ_OUT)}</small></button>
            <p className="pd-safe">🔒 {say(T.safe)}</p>
          </>}
          {live && <>
            <button className="pd-script" onClick={() => setLine((l) => Math.min(l + 1, script.length - 1))}>
              {script.map((m, i) => i >= line - 1 && i <= line + 1 && <p key={i} className={i === line ? 'now' : i < line ? 'past' : 'soon'}>{say(m, { me })}</p>)}
            </button>
            <div className="pd-level"><div ref={level} /></div>
            <small className="pd-lab">{say(T.next)}</small>
            <button className="primary pd-main" onClick={finish}>{say(T.finish)}</button>
          </>}
          {step.k === 'done' && <Verdict d={step.d} effect={words(Math.max(0.3, step.d.score))} again={() => void begin()} give={() => give(step.d.score)} />}
        </div>
      </div>
    </div>, document.body);
}

function Verdict({ d, effect, again, give }: { d: Delivery; effect: string; again: () => void; give: () => void }) {
  const parts = ['power', 'tone', 'pause', 'length'] as const, weak = [...parts].sort((a, b) => d[a] - d[b])[0];
  return (
    <>
      <div className="pd-score"><b>{Math.round(d.score * 100)}</b><span>{say(VERDICT.find(([x]) => d.score >= x)![1])}</span></div>
      <div className="pd-bars">{parts.map((k) => <div key={k}><span>{say(T[k])}</span><i><b style={{ width: `${Math.max(3, d[k] * 100)}%` }} /></i></div>)}</div>
      {d[weak] < 0.75 && <p className="pd-about">{say(TIP[weak])}</p>}
      <p className="pd-effect">{effect}</p>
      <div className="pd-two"><button onClick={again}>↻ {say(T.again)}</button><button className="primary" onClick={give}>📡 {say(T.give)}</button></div>
    </>
  );
}

/** The empty stage: curtain in the nation's colour, the lectern with its microphones, and heads in the front rows. */
function Stage({ world }: { world: boolean }) {
  return (
    <svg className="pd-stage" viewBox="0 0 320 180" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="pdWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0d1526" /><stop offset="1" stopColor="#1d2a44" /></linearGradient>
        <linearGradient id="pdFold" x1="0" x2="1"><stop offset="0" stopColor="#000" stopOpacity=".5" /><stop offset=".5" stopColor="#fff" stopOpacity=".12" /><stop offset="1" stopColor="#000" stopOpacity=".5" /></linearGradient>
        <linearGradient id="pdWood" x1="0" x2="1"><stop offset="0" stopColor="#3a2818" /><stop offset=".5" stopColor="#7a5733" /><stop offset="1" stopColor="#332213" /></linearGradient>
        <radialGradient id="pdSpot" cx=".5" cy=".1" r=".8"><stop offset="0" stopColor="#ffe9bd" stopOpacity=".5" /><stop offset="1" stopColor="#ffe9bd" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="320" height="180" fill="url(#pdWall)" />
      {world ? (
        <g fill="none" stroke="#d9b45b" strokeOpacity=".55" strokeWidth="1.4"><circle cx="160" cy="58" r="36" /><ellipse cx="160" cy="58" rx="15" ry="36" /><path d="M124 58h72M129 40h62M129 76h62" /><path d="M112 82c10 20 28 28 48 28s38-8 48-28" strokeWidth="2.4" /></g>
      ) : [0, 1, 2, 3, 4, 5].map((i) => { const x = i < 3 ? i * 30 : 230 + (i - 3) * 30; return <g key={i}><rect x={x} width="30" height="150" style={{ fill: 'var(--nation)' }} opacity=".8" /><rect x={x} width="30" height="150" fill="url(#pdFold)" /></g>; })}
      <rect width="320" height="180" fill="url(#pdSpot)" />
      <path d="M132 104h56l-5 52h-46z" fill="url(#pdWood)" /><path d="M126 98h68l-4 8h-60z" fill="#8f6a42" /><circle cx="160" cy="128" r="9" fill="none" stroke="#d9b45b" strokeWidth="1.6" /><path d="m160 121.500 1.900 4.300 4.700.4-3.600 3 1.100 4.600-4.100-2.500-4.100 2.500 1.100-4.600-3.600-3 4.700-.4z" fill="#d9b45b" />
      <g stroke="#11161f" strokeWidth="1.8" strokeLinecap="round"><path d="M150 99l4-13M170 99l-4-13" /></g><g fill="#2a313d"><ellipse cx="154.500" cy="84" rx="2.600" ry="4" /><ellipse cx="165.500" cy="84" rx="2.600" ry="4" /></g>
      <g fill="#060a13">{Array.from({ length: 13 }, (_, i) => { const x = 8 + i * 26 + (i % 3) * 3, y = 166 + (i % 2) * 5; return <g key={i}><circle cx={x} cy={y} r="8.500" /><path d={`M${x - 15} 184c1-12 7-15 15-15s14 3 15 15z`} /></g>; })}</g>
    </svg>
  );
}
