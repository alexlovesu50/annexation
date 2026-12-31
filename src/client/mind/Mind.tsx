/** What looks after the person at the game rather than the nation: a letter from the people, a word when it is time for a break, what a
 *  sitting left behind, and what is left of a finished game whoever won it. None of it pops up, counts streaks or asks to come back. */
import { useEffect, useState } from 'react';
import type { GameState, Player } from '../../shared/types';
import { placeName, getLang } from '../i18n';
import { TILES } from '../../shared/map';
import { bare, say, type M } from '../guide/say';
import { keep, useKept } from '../guide/state';
import { LETTERS, post } from './letters';
import { gains, keepSitting, lastSitting, putAway, setWantsRest, tallyOf, wantsRest, type Gain } from './sitting';

const T = {
  letter: ['A letter', '편지', 'Письмо', '来信'],
  rest: ['About {n} minutes at the desk. The turn has just begun and everything is saved: a good moment for a break.', '{n}분쯤 자리를 지키셨어요. 턴이 막 시작됐고 게임도 저장돼 있으니, 지금이 쉬기 좋은 때예요.', 'Вы за столом уже около {n} мин. Ход только начался, всё сохранено: хороший момент для перерыва.', '您已经忙了约 {n} 分钟。回合刚刚开始，进度也已保存，现在正适合休息一下。'],
  today: ['What today left behind', '오늘 남긴 것', 'Что осталось от сегодняшнего дня', '今天留下的'],
  left: ['What you leave behind', '당신이 남긴 것', 'Что остаётся после вас', '你留下的一切'],
  leftText: ['A place in the standings is how one game ended. These are things you chose.', '순위는 한 판의 결과일 뿐이에요. 아래는 직접 골라서 이룬 일이에요.', 'Место в таблице лишь итог одной партии. А это вы выбрали сами.', '名次只是这一局的结果，而这些是你亲手的选择。'],
  close: ['Close', '닫기', 'Закрыть', '关闭'],
  title: ['Looking after yourself', '마음 챙기기', 'Забота о себе', '照顾自己'],
  remind: ['Tell me when to take a break', '쉴 때 알려주기', 'Напоминать о перерыве', '提醒我休息'],
  remindText: ['About every 50 minutes, one line in the turn report. The time is counted on this device only.', '50분쯤마다 턴 보고에 한 줄로 알려 드려요. 시간은 이 기기에서만 재요.', 'Примерно раз в 50 минут, одной строкой в докладе. Время считается только на этом устройстве.', '约每 50 分钟在回合汇报中提示一行。时间只在本设备上计算。'],
  hard: ['If your heart stays heavy after the game is closed, talk to someone.', '게임을 꺼도 마음이 계속 무겁다면 혼자 견디지 마세요. 이야기를 들어 줄 사람이 있어요.', 'Если на душе тяжело и после игры, поговорите с кем-нибудь.', '如果关掉游戏后心情依旧沉重，请找人聊聊。'],
  find: ['Find a helpline in your country', '다른 나라의 상담 전화 찾기', 'Найти телефон доверия в своей стране', '查找你所在国家的求助热线'],
} satisfies Record<string, M>;
const GAIN: Record<Gain, { icon: string; text: M }> = {
  works: { icon: '🎨', text: ['Great works made: {n}', '위대한 작품 {n}점을 남겼어요', 'Создано шедевров: {n}', '诞生杰作 {n} 件'] },
  treaties: { icon: '🕊', text: ['Treaties brought into force: {n}', '새로 지키게 된 약속 {n}건', 'Новых договоров в силе: {n}', '新生效的条约 {n} 项'] },
  techs: { icon: '🔬', text: ['Things nobody here knew yesterday: {n}', '어제는 몰랐던 기술 {n}개를 알아냈어요', 'Новых открытий: {n}', '掌握了 {n} 项新技术'] },
  embassies: { icon: '🤝', text: ['New embassies: {n}', '새 친구 나라에 대사관 {n}곳', 'Новых посольств: {n}', '新设大使馆 {n} 座'] },
  halls: { icon: '🎭', text: ['Cultural centres opened: {n}', '문화관 {n}곳을 열었어요', 'Открыто культурных центров: {n}', '新开文化中心 {n} 座'] },
  cities: { icon: '🏙', text: ['More cities with their lights on: {n}', '불 켜진 도시가 {n}곳 늘었어요', 'Новых городов с огнями в окнах: {n}', '新增 {n} 座亮灯的城市'] },
  peace: { icon: '🌿', text: ['Turns without a battle: {n}', '{n}턴 동안 전투 없이 지냈어요', 'Ходов без единого боя: {n}', '{n} 回合没有战斗'] },
  calm: { icon: '🌤', text: ['Your people are calmer: stability +{n}', '국민이 더 편안해졌어요. 안정도 +{n}', 'Людям спокойнее: стабильность +{n}', '人民更安心：稳定度 +{n}'] },
  won: { icon: '🛡', text: ['Battles won: {n}', '이긴 전투 {n}번', 'Выиграно боёв: {n}', '赢得战斗 {n} 场'] },
  turns: { icon: '🧭', text: ['Turns you led your people through: {n}', '{n}턴 동안 국민과 함께했어요', 'Ходов вместе с народом: {n}', '与人民共度 {n} 个回合'] },
};
const LATE: M = ['It is late. What is left will still be there tomorrow. Sleep well.', '늦은 시간이에요. 남은 일은 내일도 그대로 있어요. 푹 주무세요.', 'Уже поздно. Дела подождут до завтра. Доброй ночи.', '夜深了。剩下的事明天还在。晚安。'];
/** One small thing to do away from the screen, by the hour of the day. */
const AFTER: [from: number, text: M][] = [
  [22, LATE],
  [17, ['Is there someone you would like to tell about today?', '오늘 하루를 들려주고 싶은 사람이 있나요?', 'Есть ли кто-то, кому хочется рассказать о сегодняшнем дне?', '有没有想分享今天的人？']],
  [8, ['If there is light outside, go and stand in it for ten minutes. A grey sky counts too.', '밖에 빛이 있다면 10분만 쬐고 오세요. 흐린 하늘도 괜찮아요.', 'Если на улице светло, выйдите минут на десять. Пасмурное небо тоже годится.', '如果外面还亮着，就去晒十分钟光吧。阴天也可以。']],
  [5, ['Good morning. A glass of water first, then the day.', '좋은 아침이에요. 물 한 잔 마시고 하루를 시작해 보세요.', 'Доброе утро. Сначала стакан воды, потом новый день.', '早上好。先喝杯水，再开始新的一天。']],
  [0, LATE],
];
export const afterwards = (hour: number) => AFTER.find(([from]) => hour >= from)![1];

/** Counts the time in front of the game and says whether this turn began with a break due. */
export function useSitting(s: GameState, p: Player | undefined) {
  const [due, setDue] = useState(0), live = !!p && s.turn >= 1 && s.phase !== 'gameover';
  useEffect(() => {
    if (!live) return;
    let last = Date.now();
    const beat = () => {
      const now = Date.now(), mins = document.hidden ? 0 : Math.min(2, (now - last) / 60_000);
      last = now;
      const x = keepSitting(s, p!, mins);
      setDue(x.restTurn === s.turn && wantsRest() ? Math.round(x.mins / 10) * 10 : 0);
    };
    beat();
    const id = setInterval(beat, 60_000);
    return () => { beat(); clearInterval(id); };
  }, [live, s.turn, s.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return due;
}
export const restLine = (n: number) => say(T.rest, { n });

/** Folded to one line; it stays as it was left. */
export function LetterLine({ s, p }: { s: GameState; p: Player }) {
  const kept = useKept(), now = post(kept.letter, s, p);
  useEffect(() => { if (now && now !== kept.letter) keep({ letter: now }); }, [now?.id, now?.turn, s.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const l = now && LETTERS.find((x) => x.id === now.id);
  if (!l) return null;
  const who = l.who?.(s, p);
  const from = say(l.from, { p: now.tile >= 0 ? placeName(TILES[now.tile].name) : '' }), text = say(l.text, { a: bare(s.players.find((x) => x.id === who)?.name) });
  return (
    <details className="ec-letter" open={kept.letterOpen !== false} onToggle={(e) => { const o = e.currentTarget.open; if (o !== (kept.letterOpen !== false)) keep({ letterOpen: o }); }}>
      <summary><i aria-hidden>✉</i><span>{say(T.letter)}</span><small>{from}</small></summary>
      <p lang={getLang()}>{text}</p>
    </details>
  );
}

/** On the home screen, after a game: what the sitting left behind, and one thing to do away from the screen. */
export function Today() {
  const [x, setX] = useState(() => lastSitting());
  if (!x) return null;
  return (
    <section className="today" aria-label={say(T.today)}>
      <h2>{say(T.today)}<button aria-label={say(T.close)} onClick={() => { putAway(); setX(null); }}>✕</button></h2>
      <ul>{gains(x).map((g) => <li key={g.id}><i aria-hidden>{GAIN[g.id].icon}</i>{say(GAIN[g.id].text, { n: g.n })}</li>)}</ul>
      <p>{say(afterwards(new Date().getHours()))}</p>
    </section>
  );
}

/** At the end of a game, for everyone who was in it: what they made, before the places are given out. */
export function Remains({ s, me }: { s: GameState; me: string }) {
  const p = s.players.find((x) => x.id === me);
  if (!p) return null;
  const t = tallyOf(s, p), turn = s.finale?.turn ?? s.turn;
  const list = ([['works', t.works], ['treaties', t.treaties], ['techs', t.techs], ['embassies', t.embassies], ['halls', t.halls], ['cities', t.cities], ['turns', turn]] as [Gain, number][]).filter(([, n]) => n > 0).slice(0, 6);
  return (
    <section className="fin-sec remains">
      <h2>{say(T.left)}</h2>
      <p className="muted">{say(T.leftText)}</p>
      <ul>{list.map(([id, n]) => <li key={id}><i aria-hidden>{GAIN[id].icon}</i><b>{n}</b><span>{say(LEFT[id]!)}</span></li>)}</ul>
      {!!p.works?.length && <p className="rm-works">{p.works.slice(-4).map((w) => `“${w.title}”`).join('  ')}</p>}
    </section>
  );
}
const LEFT: Partial<Record<Gain, M>> = {
  works: ['great works', '위대한 작품', 'шедевров', '件杰作'], treaties: ['treaties still kept', '지키고 있는 조약', 'действующих договоров', '项仍在履行的条约'], techs: ['technologies', '알아낸 기술', 'технологий', '项科技'],
  embassies: ['embassies', '대사관', 'посольств', '座大使馆'], halls: ['cultural centres', '문화관', 'культурных центров', '座文化中心'], cities: ['cities with their lights on', '불 켜진 도시', 'городов с огнями в окнах', '座亮着灯的城市'], turns: ['turns with your people', '국민과 함께한 턴', 'ходов вместе с народом', '个与人民共度的回合'],
};

/** Settings: the reminder, and somewhere to turn on a hard day. */
export function MindSettings({ Switch }: { Switch: (x: { on: boolean; set: (on: boolean) => void }) => JSX.Element }) {
  const [on, setOn] = useState(wantsRest), ko = getLang() === 'ko';
  return (
    <section data-notr>
      <h4><i>🌱</i>{say(T.title)}</h4>
      <label className="setrow" aria-label={say(T.remind)}>
        <span className="grow">{say(T.remind)}<small className="muted">{say(T.remindText)}</small></span>
        <Switch on={on} set={(v) => { setOn(v); setWantsRest(v); }} />
      </label>
      <p className="mindhelp muted">{say(T.hard)} {ko && <><a href="tel:109">자살예방 상담전화 109</a> · <a href="tel:15770199">정신건강 위기상담 1577-0199</a> (24시간) · </>}<a href="https://findahelpline.com" target="_blank" rel="noopener noreferrer">{say(T.find)}</a></p>
    </section>
  );
}
