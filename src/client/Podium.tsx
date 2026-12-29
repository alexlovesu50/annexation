/** The speaker's platform: the player gives the speech in person, into the microphone and, if they like, the camera.
 *  Sound and picture stay on this device: only a score goes to the game, and nothing is recorded. Afterwards the hall answers: no marks, only how many stand up.
 *  Whoever cannot or would rather not speak puts the same thing in writing, for less effect. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GameState, Player, PledgeKind, SpeechStage, SpeechTheme } from '../shared/types';
import { PLEDGES, STATEMENT_MAX, THEMES, contentOf, moods, pledgeBlock, pledgeWorth, speechBlock, speechScore, statementWorth, wanted } from '../shared/engine/leader';
import { act } from './net';
import { useBack } from './back';
import { Glide } from './motion';
import { hush, musicPrefs } from './music';
import { RATE, applause, floorOf, judge, openMic, speaking, standing, type Mic, type Part, type Sample } from './delivery';
import { BYE, HELLO, LINES, VOW } from './guide/speeches';
import { Hall } from './Hall';
import { PLEDGE } from './promises';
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
  write: ['Written statement', '서면 입장표명', 'Письменное заявление', '书面声明'], publish: ['Publish it', '발표하기', 'Опубликовать', '发表'], speakInstead: ['Speak in person instead', '직접 연설로 바꾸기', 'Лучше выступить лично', '改为亲自演讲'],
  pen: ['No microphone needed. It moves people less than a speech, at home and abroad.', '마이크 없이 글로 밝혀요. 국내외에 미치는 영향은 연설보다 작아요.', 'Микрофон не нужен. Влияет слабее речи — и дома, и за рубежом.', '无需麦克风。对国内外的影响都小于演讲。'],
  words: ['Your statement', '입장문', 'Текст заявления', '声明内容'], printed: ['It is printed in the newspapers for every nation to read.', '신문에 실려 모든 나라가 읽어요.', 'Его напечатают газеты, и прочтут все страны.', '将刊登在报纸上，各国都能读到。'],
  sign: ['Leader of {me}', '{me} 지도자', 'Лидер страны. {me}', '{me} 领导人'],
  promise: ['Put a promise in the speech', '연설에 공약 넣기', 'Включить обещание в речь', '在演讲中加入承诺'], noPromise: ['No promise', '공약 없음', 'Без обещания', '不作承诺'], wanted: ['people want it', '국민이 원해요', 'народ просит', '民众期待'],
  jury: ['The hall weighs clear words, a strong and varied voice, pauses, and what you say: the subject people worry about, a promise they want, and whether you kept the last ones.', '청중은 또렷한 발음, 힘과 억양, 쉬는 때를 봐요. 내용도 봐요. 사람들이 걱정하는 주제인지, 원하는 공약이 있는지, 지난 약속을 지켰는지요.', 'Зал ценит ясную речь, силу и живость голоса, паузы и содержание: то ли волнует людей, есть ли нужное им обещание и сдержаны ли прежние.', '听众看重吐字清晰、声音有力有起伏、停顿得当，也看重内容：是否说中民众的忧虑、有没有他们想要的承诺、以往的承诺是否兑现。'],
  bound: ['One year to keep it. Kept: opinion {a}. Broken: {b}.', '기한은 1년이에요. 지키면 여론 {a}, 못 지키면 {b}.', 'Срок — год. Сдержите: мнение {a}. Нарушите: {b}.', '期限一年。兑现：民意 {a}；违背：{b}。'],
  restart: ['Start over', '처음부터 다시', 'Начать заново', '重新开始'],
  camera: ['Show my face with the camera', '카메라로 내 모습 비추기', 'Показать меня на камере', '用摄像头显示我'],
  safe: ['Your voice and picture never leave this device and are not recorded. Only how well it went over is sent.', '목소리와 영상은 이 기기를 떠나지 않고 녹음도 안 해요. 얼마나 잘 전해졌는지만 게임에 알려요.', 'Голос и видео не покидают устройство и не записываются. В игру уходит только то, как речь приняли.', '你的声音和画面不会离开本设备，也不会被录制，只会发送演讲的反响。'],
  effect: ['Opinion {a}, charm {c}', '여론 {a}, 매력 {c}', 'Мнение {a}, обаяние {c}', '民意 {a}，魅力 {c}'],
  rel: ['relations {r}', '관계 {r}', 'отношения {r}', '关系 {r}'],
  wait: ['Allow the microphone…', '마이크를 허용해 주세요…', 'Разрешите микрофон…', '请允许使用麦克风…'],
  denied: ['The microphone could not be opened. Allow it for this site in the browser settings, or put your words in writing.', '마이크를 열 수 없어요. 브라우저 설정에서 이 사이트의 마이크를 허용하거나, 서면으로 입장을 밝혀 보세요.', 'Не удалось включить микрофон. Разрешите его для сайта в настройках браузера или выступите письменно.', '无法打开麦克风。请在浏览器设置中允许本网站使用，或改用书面声明。'],
  quiet: ['We could hardly hear you. Try again a little closer.', '목소리가 거의 안 들렸어요. 조금 더 가까이에서 다시 해 보세요.', 'Вас почти не было слышно. Попробуйте ещё раз, чуть ближе.', '几乎听不到你的声音，请靠近一点再试。'],
  finish: ['Finish the speech', '연설 마치기', 'Закончить речь', '结束演讲'],
  next: ['Your own words are fine too. Tap the text for the next line.', '내 말로 바꿔도 돼요. 글을 누르면 다음 줄로 넘어가요.', 'Можно и своими словами. Нажмите на текст, чтобы перейти дальше.', '也可以用自己的话。点按文字进入下一句。'],
  live: ['LIVE', '생방송', 'ЭФИР', '直播'],
  close: ['Close', '닫기', 'Закрыть', '关闭'],
} satisfies Record<string, M>;
/** What the hall did, by the share of it that stood up. The first that fits. */
const VERDICT: [number, M][] = [
  [0.85, ['The whole hall is on its feet, and nobody wants to be the first to sit down.', '온 객석이 일어섰어요. 아무도 먼저 앉으려 하지 않아요.', 'Весь зал встал, и никто не хочет садиться первым.', '全场起立，没有人愿意先坐下。']],
  [0.55, ['Row after row stands up. They will quote this tomorrow.', '줄마다 사람들이 일어나 박수를 보내요. 내일 신문마다 인용될 거예요.', 'Ряд за рядом встаёт. Завтра это будут цитировать.', '一排接一排的人站了起来。明天会有人引用这段话。']],
  [0.25, ['Here and there people rise. The rest clap from their seats.', '군데군데 일어나는 사람들이 있어요. 나머지는 앉아서 박수를 쳐요.', 'Кое-где люди встают, остальные хлопают сидя.', '有些人站了起来，其余的人坐着鼓掌。']],
  [0.06, ['A few stand up. The applause is polite.', '몇 사람만 일어났어요. 예의 바른 박수예요.', 'Встали немногие. Аплодисменты вежливые.', '只有几个人起立，掌声礼貌而克制。']],
  [0, ['Short applause. Some are already looking for their coats.', '박수가 짧게 끝났어요. 벌써 외투를 챙기는 사람도 있어요.', 'Короткие хлопки. Кое-кто уже ищет пальто.', '掌声很短，有人已经在找外套。']],
];
const TIP: Record<Part | 'subject' | 'word' | 'promise', M> = {
  diction: ['Finish every word: slower, and open your mouth wider.', '말끝까지 또박또박, 조금 천천히 말해 보세요.', 'Договаривайте каждое слово: медленнее и чётче.', '把每个字说清楚，放慢一点，口型张开。'],
  subject: ['They came worried about something else. The bars under the subjects show what.', '사람들이 걱정하는 건 다른 이야기였어요. 주제 밑의 막대를 보면 알 수 있어요.', 'Людей волновало другое. Полоски под темами показывают, что именно.', '人们担心的是别的事。主题下方的条形可以看出来。'],
  promise: ['Fine words, but nothing they could hold you to. A promise people want would carry further.', '듣기 좋았지만 약속이 없었어요. 사람들이 원하는 공약을 넣으면 더 와닿아요.', 'Красиво, но без обязательств. Нужное людям обещание подействовало бы сильнее.', '话说得好听，却没有承诺。加入民众想要的承诺会更打动人。'],
  word: ['They remember the promises you did not keep.', '지키지 못한 약속을 사람들이 기억하고 있어요.', 'Люди помнят обещания, которых вы не сдержали.', '人们还记得你没有兑现的承诺。'],
  power: ['Speak up, as if to the last row.', '맨 뒷줄까지 들리게 크게 말해 보세요.', 'Говорите громче, словно для последнего ряда.', '大声一点，让最后一排也听见。'],
  tone: ['Lift the words that matter.', '중요한 말에 힘을 주고 높낮이를 살려 보세요.', 'Выделяйте голосом главные слова.', '重要的词语要抬高语调。'],
  pause: ['Stop for a breath after each sentence.', '한 문장이 끝나면 잠깐 쉬어 보세요.', 'Делайте вдох после каждой фразы.', '每句话后停顿片刻。'],
  length: ['Take your time: about half a minute.', '30초쯤 여유 있게 말해 보세요.', 'Не спешите: около полуминуты.', '不要急，讲半分钟左右。'],
};
const plus = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.round(Math.abs(x) * 10) / 10;
type Step = { k: 'plan'; note?: M } | { k: 'write' } | { k: 'open' } | { k: 'live' } | { k: 'done'; share: number; tip: M | null };
/** In writing the same words cost less when they are not kept. */
const MILD: Record<SpeechTheme, M> = {
  economy: ['Prices, food and jobs. If output shrinks next turn, charm −2.', '물가, 먹거리, 일자리 이야기예요. 다음 턴에 경제가 줄면 매력 −2.', 'Цены, еда, работа. Если экономика сожмётся в следующем ходу, обаяние −2.', '物价、食物与就业。若下回合经济萎缩，魅力 −2。'],
  peace: ['Every nation likes you a touch more. Attack someone within 4 turns: charm −5.', '모든 나라와의 관계가 아주 조금 좋아져요. 4턴 안에 먼저 공격하면 매력 −5.', 'Отношения со всеми чуть теплее. Нападёте в течение 4 ходов — обаяние −5.', '与各国关系略微改善。4 回合内若主动进攻，魅力 −5。'],
  unity: ['Raises stability a touch.', '안정도가 아주 조금 올라가요.', 'Чуть повышает стабильность.', '稳定度微升。'],
  strength: ['Eases war weariness a little; other nations take note: relations −1.', '전쟁 피로가 조금 줄지만 다른 나라들이 신경 써요. 관계 −1.', 'Немного снижает усталость от войны, но другие страны это замечают: отношения −1.', '略微缓解厌战情绪，但他国会留意：关系 −1。'],
};

export function Podium({ s, p, onClose, writing }: { s: GameState; p: Player; onClose: () => void; writing?: boolean }) {
  const mood = moods(s, p);
  const [stage, setStage] = useState<SpeechStage>('home');
  const [theme, setTheme] = useState<SpeechTheme>(() => [...THEMES].sort((a, b) => mood[b] - mood[a])[0]);
  const [camera, setCamera] = useState(false);
  const [step, setStep] = useState<Step>({ k: writing ? 'write' : 'plan' });
  const [promise, setPromise] = useState<PledgeKind | ''>('');
  const [text, setText] = useState<string | null>(null);   // null: the ready-made draft, untouched
  const [line, setLine] = useState(0);
  const mic = useRef<Mic | null>(null), heard = useRef<Sample[]>([]), alive = useRef(true), taps = useRef(0);
  const video = useRef<HTMLVideoElement>(null), level = useRef<HTMLDivElement>(null), clock = useRef<HTMLSpanElement>(null);
  const me = bare(p.name), vow = stage === 'home' && promise ? promise : undefined, script = [HELLO[stage], ...LINES[stage][theme], ...(vow ? [VOW[vow]] : []), BYE[stage]], paper = text ?? draftOf(stage, theme);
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
    const m = musicPrefs(), v = speechScore(s, p, theme, stage, d.score, vow), said = contentOf(s, p, theme, stage, vow);
    applause(v, m.on ? m.vol : 0);
    // one thing to do better, if anything was amiss: what was said weighs before how it was said
    const weak = (['diction', 'tone', 'pause', 'power', 'length'] as Part[]).sort((a, b) => d[a] - d[b])[0];
    const broke = (p.soc?.leader?.record ?? []).some((x) => !x.kept && s.turn - x.turn <= 8);
    const tip = said < 0.62 && said < d[weak] + 0.15 ? (mood[theme] < 0.5 && THEMES.some((t) => mood[t] >= 0.8) ? TIP.subject : broke ? TIP.word : stage === 'home' && !vow ? TIP.promise : TIP[weak]) : d[weak] < 0.75 ? TIP[weak] : null;
    act({ t: 'speech', theme, stage, delivery: d.score, ...(vow ? { pledge: vow } : {}) });
    setStep({ k: 'done', share: standing(v), tip });
  };
  const lines = useRef(4); lines.current = script.length - 1;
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
      if (said >= RATE * 1.6 && rest >= RATE * 0.45) { said = 0; setLine((l) => Math.min(l + 1, lines.current)); }
      if (level.current) level.current.style.clipPath = `inset(0 ${(100 - Math.max(2, Math.min(100, (x.db + 60) / 0.48))).toFixed(1)}% 0 0)`;
      const t = Math.floor((now - begun) / 1000);
      if (clock.current) clock.current.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      if (t >= MOST) end.current();
    }, 1000 / RATE);
    const hide = () => { if (document.hidden) { off(); setStep({ k: 'plan' }); } };   // the microphone never stays open behind another app
    document.addEventListener('visibilitychange', hide);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', hide); };
  }, [step.k]);

  const publish = () => { act({ t: 'statement', theme, stage, ...(text === null || text === draftOf(stage, theme) ? {} : { text }) }); leave(); };
  const w = statementWorth(s, p, theme, stage);
  const vows = PLEDGES.filter((k) => !pledgeBlock(s, p, k)).map((k) => ({ k, want: wanted(s, p, k) })).sort((a, b) => +b.want - +a.want);
  const shut = speechBlock(s, p, stage), noWorld = stage === 'home' && !!speechBlock(s, p, 'world') && !shut;
  const live = step.k === 'live', pen = step.k === 'write';

  return createPortal(
    <div className="modal-back podium-back" onClick={live || pen ? undefined : leave}>
      <div className="modal podium" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={say(pen ? T.write : T.title)} data-notr>
        <div className="ug-head"><h3 className="grow">{say(pen ? T.write : T.title)}</h3><button className="small" onClick={leave} aria-label={say(T.close)}>✕</button></div>
        <div className="pd-body">
          {!pen && <div className={`pd-screen${live ? ' on' : ''}`} style={{ '--nation': p.color } as React.CSSProperties}>
            {step.k === 'done' ? <Hall share={step.share} color={p.color} world={stage === 'world'} seed={s.turn * 97 + theme.length} /> : <Stage world={stage === 'world'} />}
            {live && camera && <video ref={video} muted playsInline autoPlay />}
            {live && <span className="pd-live"><i />{say(T.live)} <span ref={clock}>0:00</span></span>}
            {step.k !== 'done' && <div className="pd-band"><b>{me}</b><span>{say(stage === 'home' ? T.home : T.world)} · {say(THEME[theme].name)}</span></div>}
          </div>}
          {(step.k === 'plan' || step.k === 'open' || pen) && <>
            <Glide className="seg">{(['home', 'world'] as SpeechStage[]).map((x) => (
              <button key={x} className={stage === x ? 'on' : ''} disabled={x === 'world' && noWorld} data-why="The World Assembly is not in session" onClick={() => setStage(x)}>{x === 'home' ? '📺' : '🏛'} {say(T[x])}</button>))}</Glide>
            <small className="pd-lab">{say(T.subject)}</small>
            <div className="pd-themes">{THEMES.map((t) => (
              <button key={t} className={theme === t ? 'on' : ''} onClick={() => setTheme(t)}>
                <span>{THEME[t].icon} {say(THEME[t].name)}</span><i className="pd-want"><b style={{ width: `${mood[t] * 100}%` }} /></i></button>))}</div>
            <p className="pd-about">{say(pen ? MILD[theme] : THEME[theme].about)}</p>
          </>}
          {pen && <>
            <label className="pd-letter" style={{ '--nation': p.color } as React.CSSProperties}><small>{say(T.words)}</small>
              <textarea value={paper} maxLength={STATEMENT_MAX} rows={7} onChange={(e) => setText(e.target.value)} />
              <span><b>{say(T.sign, { me })}</b><i>{paper.length}/{STATEMENT_MAX}</i></span></label>
            <p className="pd-about">{say(T.pen)} {say(T.printed)}</p>
            <button className="primary pd-main" disabled={!!shut || !paper.trim()} data-why={shut ?? undefined} onClick={publish}>✍️ {say(T.publish)}</button>
            <small className="pd-lab">{say(T.effect, { a: plus(w.approval), c: plus(w.charm) })}{w.relations ? `, ${say(T.rel, { r: plus(w.relations) })}` : ''}</small>
            <button className="pd-alt" onClick={() => setStep({ k: 'plan' })}>🎙 {say(T.speakInstead)}</button>
          </>}
          {(step.k === 'plan' || step.k === 'open') && <>
            {stage === 'home' && vows.length > 0 && <label className="pd-vow"><span>{say(T.promise)}</span><select value={promise} onChange={(e) => setPromise(e.target.value as PledgeKind | '')}>
              <option value="">{say(T.noPromise)}</option>{vows.map(({ k, want }) => <option key={k} value={k}>{PLEDGE[k].icon} {say(PLEDGE[k].name)}{want ? ` · ${say(T.wanted)}` : ''}</option>)}</select>
              {vow && <small>{say(T.bound, { a: plus(pledgeWorth(wanted(s, p, vow)).kept), b: plus(pledgeWorth(false).broken) })}</small>}</label>}
            {step.k === 'plan' && step.note && <p className="pd-note">{say(step.note)}</p>}
            <label className="pd-cam"><input type="checkbox" checked={camera} onChange={(e) => setCamera(e.target.checked)} />{say(T.camera)}</label>
            <button className="primary pd-main" disabled={step.k === 'open' || !!shut} data-why={shut ?? undefined} onClick={() => void begin()}>🎙 {say(step.k === 'open' ? T.wait : T.mic)}</button>
            <p className="pd-about">{say(T.jury)}</p>
            <button className="pd-alt" onClick={() => setStep({ k: 'write' })}>✍️ {say(T.write)}</button>
            <p className="pd-safe">🔒 {say(T.safe)}</p>
          </>}
          {live && <>
            <button className="pd-script" onClick={() => setLine((l) => Math.min(l + 1, script.length - 1))}>
              {script.map((m, i) => i >= line - 1 && i <= line + 1 && <p key={i} className={i === line ? 'now' : i < line ? 'past' : 'soon'}>{say(m, { me })}</p>)}
            </button>
            <div className="pd-level"><div ref={level} /></div>
            <small className="pd-lab">{say(T.next)}</small>
            <div className="pd-two"><button onClick={() => { off(); void begin(); }}>↻ {say(T.restart)}</button><button className="primary" onClick={finish}>{say(T.finish)}</button></div>
          </>}
          {step.k === 'done' && <div className="pd-end"><p>{say(VERDICT.find(([x]) => step.share >= x)![1])}</p>{step.tip && <small>{say(step.tip)}</small>}<button className="primary pd-main" onClick={leave}>{say(T.close)}</button></div>}
        </div>
      </div>
    </div>, document.body);
}

const draftOf = (stage: SpeechStage, theme: SpeechTheme) => LINES[stage][theme].map((m) => say(m)).join(' ');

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
