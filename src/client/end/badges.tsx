// What the badges, the character types and the traits are called, how a badge looks, and the card people see of each other.
import { characterOf, TRAITS, type Badge, type BadgeId, type CharacterId, type PlayerCard, type Traits } from '../../shared/character';
import { FOUNDER, HONOR, say, type M } from '../guide/say';

type Metal = 'gold' | 'war' | 'peace' | 'wealth' | 'mind' | 'dark';
export const BADGE: Record<BadgeId, { m: Metal; g: string; name: M; why: M }> = {
  champion: { m: 'gold', g: 'M7 4h10v5a5 5 0 0 1-10 0zM7 5H4c0 4 1.500 5 3.400 5.400M17 5h3c0 4-1.500 5-3.400 5.400M12 14v3M9.500 20c0-2 1-3 2.500-3s2.500 1 2.500 3M8 20h8', name: ['Victor', '승리자', 'Победитель', '胜利者'], why: ['Won on turn {n}', '{n}턴에 승리했어요', 'Победа на ходу {n}', '第{n}回合获胜'] },
  diplomat: { m: 'peace', g: 'M6 4h10v13a3 3 0 0 0 3 3H9a3 3 0 0 1-3-3zM9 8h4M9 11.500h4M9 15h2', name: ['Master diplomat', '외교의 달인', 'Мастер дипломатии', '外交大师'], why: ['Treaties signed: {n} · Assembly votes won: {m}', '조약 {n}건, 총회 결의안 {m}건 통과', 'Договоров: {n} · принятых резолюций: {m}', '缔约{n}项 · 通过决议{m}项'] },
  hawk: { m: 'war', g: 'M5 4l11.500 11.500M19 4L7.500 15.500M13.500 17.500l4-4M10.500 17.500l-4-4M16.500 16.500L20 20M7.500 16.500L4 20', name: ['Warmonger', '가장 호전적인 지도자', 'Поджигатель войны', '好战之王'], why: ['Attacks launched: {n}', '공격 {n}번', 'Атак: {n}', '发动进攻{n}次'] },
  dove: { m: 'peace', g: 'M4 13c4 .5 5-1.500 6-4 1.200-3 3.500-4.500 6.500-4.500L20 6l-2 1.500c0 5.500-3 9-8 9l-3 3v-3.600C5.500 15.500 4.600 14.500 4 13zM10 9C8 8.500 6.500 7 6 4.500c3 0 5 .8 6.200 2.200', name: ['Dove of peace', '평화의 비둘기', 'Голубь мира', '和平之鸽'], why: ['Never attacked anyone in {n} turns', '{n}턴 동안 한 번도 공격하지 않았어요', 'Ни одной атаки за ходов: {n}', '{n}回合内从未进攻他国'] },
  marshal: { m: 'war', g: 'M12 4l2.400 5 5.400.7-4 3.800 1 5.400L12 16.300l-4.800 2.600 1-5.400-4-3.800 5.400-.7z', name: ['Grand marshal', '백전노장', 'Великий маршал', '常胜元帅'], why: ['Battles: {n} won, {m} lost', '전투 {n}승 {m}패', 'Побед в боях: {n}, поражений: {m}', '战斗{n}胜{m}负'] },
  shield: { m: 'war', g: 'M12 3.500l7 2.500v5c0 4.500-3 7.700-7 9.500-4-1.800-7-5-7-9.500V6zM12 8v7M8.500 11.500h7', name: ['Iron wall', '철벽 수비', 'Железная стена', '铜墙铁壁'], why: ['Attacks beaten back: {n}', '적의 공격을 {n}번 막아 냈어요', 'Отбито атак: {n}', '击退进攻{n}次'] },
  conqueror: { m: 'war', g: 'M9 17V4l8.500 3L9 10M3.500 20c2-3 5-4 8.500-4s6.500 1 8.500 4', name: ['Conqueror', '정복왕', 'Завоеватель', '征服者'], why: ['Territories taken: {n}', '남의 영토 {n}곳을 차지했어요', 'Захвачено территорий: {n}', '夺取领土{n}处'] },
  tycoon: { m: 'wealth', g: 'M5 20v-5M10 20v-8M15 20v-7M20 20V9M4 10.500l5.500-4.500 4 2.500L19.500 4M15.800 4h3.700v3.700', name: ['Economic giant', '경제 대국', 'Экономический гигант', '经济巨人'], why: ['Largest economy: GDP {n}', 'GDP {n}, 세계 1위', 'Крупнейший ВВП: {n}', 'GDP {n}，世界第一'] },
  trader: { m: 'wealth', g: 'M4 8.500h15l-3.500-3.500M20 15.500H5l3.500 3.500', name: ['Merchant', '큰손 무역상', 'Торговец', '贸易大亨'], why: ['Deals and trade routes: {n}', '거래와 무역로 {n}건', 'Сделок и торговых путей: {n}', '交易与商路{n}项'] },
  muse: { m: 'mind', g: 'M9 17V6l10-2v11M9 17a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 15a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z', name: ['Cultural beacon', '문화의 등불', 'Маяк культуры', '文化灯塔'], why: ['Culture {n}, the highest in the world', '문화 {n}, 세계 1위', 'Культура {n}, высшая в мире', '文化{n}，世界第一'] },
  builder: { m: 'mind', g: 'M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4.500 17h15M3.500 20h17', name: ['Builder of wonders', '위대한 건축가', 'Строитель чудес', '奇观建造者'], why: ['Landmarks built: {n}', '랜드마크 {n}곳을 세웠어요', 'Построено чудес: {n}', '建成地标{n}座'] },
  sage: { m: 'mind', g: 'M9.500 4h5M10.500 4v5.500L5.500 18a1.500 1.500 0 0 0 1.300 2h10.400a1.500 1.500 0 0 0 1.300-2l-5-8.500V4M8.300 14.500h7.400', name: ['Seat of learning', '지식의 전당', 'Храм науки', '学术殿堂'], why: ['Technologies researched: {n}', '기술 {n}개를 연구했어요', 'Изучено технологий: {n}', '研究科技{n}项'] },
  star: { m: 'mind', g: 'M9.300 12L12 9.300l2.700 2.700-2.700 2.700zM10.500 10.500l-4-4-3 3 4 4M13.500 13.500l4 4 3-3-4-4M15.500 4.500a4.500 4.500 0 0 1 4 4', name: ['Space pioneer', '우주 개척자', 'Покоритель космоса', '太空先驱'], why: ['Rockets launched: {n}', '로켓 {n}번 발사', 'Запусков ракет: {n}', '发射火箭{n}次'] },
  spy: { m: 'dark', g: 'M3 12c2.500-4 5.500-6 9-6s6.500 2 9 6c-2.500 4-5.500 6-9 6s-6.500-2-9-6zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z', name: ['Spymaster', '그림자 정보부장', 'Мастер шпионажа', '谍报之王'], why: ['Secret operations: {n}', '비밀 작전 {n}번', 'Тайных операций: {n}', '秘密行动{n}次'] },
  button: { m: 'dark', g: 'M7 11a4 4 0 0 1 1-7.200 5 5 0 0 1 8 0 4 4 0 0 1 1 7.200zM10.500 11c0 4-.5 6-2.500 8.500h8c-2-2.500-2.500-4.500-2.500-8.500M7 14.500h10', name: ['Finger on the button', '핵 단추를 누른 자', 'Палец на кнопке', '按下核按钮'], why: ['Nuclear weapons used: {n}', '핵무기 {n}발 사용', 'Применено ядерных зарядов: {n}', '使用核武器{n}枚'] },
  orator: { m: 'peace', g: 'M12 4a2.500 2.500 0 0 1 2.500 2.500v4a2.500 2.500 0 0 1-5 0v-4A2.500 2.500 0 0 1 12 4zM6.500 10.500a5.500 5.500 0 0 0 11 0M12 16v4M9 20h6', name: ['Great orator', '명연설가', 'Великий оратор', '雄辩家'], why: ['Speeches given: {n}', '연설 {n}번', 'Речей: {n}', '发表演讲{n}次'] },
  keeper: { m: 'peace', g: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM8.300 12.200l2.600 2.600 4.800-5.300', name: ['True to their word', '약속을 지키는 사람', 'Человек слова', '一诺千金'], why: ['Promises kept: {n}, none broken', '공약 {n}개를 모두 지켰어요', 'Выполнено обещаний: {n}, без нарушений', '兑现承诺{n}项，无一失信'] },
  turncoat: { m: 'dark', g: 'M12 3.500l2 3v8h-4v-8zM7.500 14.500h9M12 14.500v5M10.500 20h3', name: ['Turncoat', '배신의 아이콘', 'Перебежчик', '背信者'], why: ['Broken treaties, verdicts and promises: {n}', '조약·판결·공약을 {n}번 어겼어요', 'Нарушено договоров, решений и обещаний: {n}', '违背条约、判决与承诺{n}次'] },
  giver: { m: 'wealth', g: 'M12 19.500C6 15.500 4 12 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 3-2 6.500-8 10.500z', name: ['Generous friend', '통 큰 후원자', 'Щедрый друг', '慷慨之友'], why: ['Aid given: {n}', '원조 {n}을 보냈어요', 'Оказано помощи: {n}', '提供援助{n}'] },
  phoenix: { m: 'gold', g: 'M12 3.500c1 3.500 5.500 5.500 5.500 10.500a5.500 5.500 0 0 1-11 0c0-2 1-3.500 2.200-4.500.3 1.500 1 2.300 1.800 2.500-.3-3 .3-6 1.500-8.500z', name: ['Phoenix', '불사조', 'Феникс', '浴火凤凰'], why: ['Rose from place {n} to place {m}', '{n}위에서 {m}위까지 올라왔어요', 'С {n}-го места на {m}-е', '从第{n}名升至第{m}名'] },
  steady: { m: 'dark', g: 'M12 7v13M12 3.500a1.750 1.750 0 1 0 0 3.500 1.750 1.750 0 0 0 0-3.500zM8.500 10h7M5 13c0 4 3 7 7 7s7-3 7-7', name: ['Survivor', '끈질긴 생존자', 'Стойкий', '坚韧者'], why: ['Held out for {n} turns', '{n}턴을 버텼어요', 'Продержался ходов: {n}', '坚持了{n}回合'] },
};

export const CHARACTER: Record<CharacterId, { name: M; about: M }> = {
  conqueror: { name: ['Conqueror', '정복자', 'Завоеватель', '征服者'], about: ['Strikes first, and treaties do not stand in the way.', '먼저 공격하고, 조약에도 얽매이지 않아요.', 'Бьёт первым, и договоры не помеха.', '先发制人，条约也挡不住。'] },
  hegemon: { name: ['Hegemon', '패권가', 'Гегемон', '霸主'], about: ['Wages war, but with friends at the table.', '전쟁을 벌이면서도 우방을 곁에 둬요.', 'Воюет, но не без союзников.', '征战四方，也善结盟友。'] },
  general: { name: ['Field commander', '야전 사령관', 'Полководец', '野战统帅'], about: ['Lets the army speak and keeps their word.', '말보다 군대로 보여 주고, 약속은 지켜요.', 'За него говорит армия, а слово он держит.', '以军队说话，言出必行。'] },
  schemer: { name: ['Schemer', '책략가', 'Интриган', '谋略家'], about: ['Smiles in public. Read the small print.', '겉으로는 웃지만, 약속은 잘 살펴봐야 해요.', 'Улыбается на людях, но читайте мелкий шрифт.', '笑里藏锋，留意细则。'] },
  dealmaker: { name: ['Dealmaker', '협상가', 'Переговорщик', '谈判家'], about: ['There is always a deal to be made.', '언제나 거래할 거리를 찾아내요.', 'Всегда найдёт, о чём договориться.', '总能谈成交易。'] },
  statesman: { name: ['Statesman', '신중한 국정가', 'Государственник', '沉稳政治家'], about: ['Builds at home and acts when it counts.', '나라 안을 다지고, 필요할 때 움직여요.', 'Строит страну и действует, когда важно.', '先固根本，适时而动。'] },
  peacemaker: { name: ['Peacemaker', '평화의 중재자', 'Миротворец', '和平使者'], about: ['Talks first, and keeps the peace.', '대화를 먼저 꺼내고 평화를 지켜요.', 'Сначала говорит и бережёт мир.', '以对话为先，维护和平。'] },
  recluse: { name: ['Quiet builder', '조용한 개척자', 'Тихий созидатель', '静默建设者'], about: ['Leaves others alone and grows in peace.', '남을 건드리지 않고 조용히 성장해요.', 'Никого не трогает и растёт в тишине.', '不扰他国，静静成长。'] },
};
export const TRAIT: Record<(typeof TRAITS)[number], { lo: M; hi: M }> = {
  war: { lo: ['Peaceful', '평화적', 'Мирный', '和平'], hi: ['Warlike', '호전적', 'Воинственный', '好战'] },
  trust: { lo: ['Unpredictable', '예측 불가', 'Непредсказуем', '难以捉摸'], hi: ['True to their word', '신의', 'Верен слову', '守信'] },
  social: { lo: ['Keeps apart', '독자 노선', 'Сам по себе', '独来独往'], hi: ['Outgoing', '활발한 교류', 'Открытый', '广泛交往'] },
};
const T = {
  games: ['{n} games', '{n}판', 'Игр: {n}', '{n}局'], wins: ['{n} won', '{n}승', 'побед: {n}', '{n}胜'],
  mine: ['Your play style', '내 플레이 성향', 'Ваш стиль игры', '我的游戏风格'],
} satisfies Record<string, M>;

/** A struck medal with the badge's sign. */
export function Medal({ id, size = 40, n }: { id: BadgeId; size?: number; n?: number }) {
  const b = BADGE[id];
  return (
    <span className={`medal ${b.m}`} style={{ width: size, height: size }} data-tip={say(b.name)} role="img" aria-label={say(b.name)}>
      <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58} fill="none" stroke="currentColor" strokeWidth={size < 30 ? 2 : 1.700} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={b.g} /></svg>
      {n !== undefined && n > 1 && <i>{n}</i>}
    </span>
  );
}
/** The founding member's medal: a star between two laurel branches, with a slow gleam. Nothing for anyone else. */
export function Founder({ n, size = 16 }: { n?: number; size?: number }) {
  if (!n) return null;
  const name = say(FOUNDER.no, { n });
  return (
    <span className="medal gold founder" style={{ width: size, height: size }} data-tip={name} role="img" aria-label={name} data-notr>
      <svg viewBox="0 0 24 24" width={size * 0.72} height={size * 0.72} fill="currentColor" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
        <path d="M12 5.200l1.900 3.900 4.300.6-3.100 3 .7 4.200L12 14.900l-3.800 2 .7-4.200-3.100-3 4.300-.6z" strokeWidth="1" />
        <path d="M4.200 6.500C1.800 12 4 18.500 10 20.800M19.800 6.500c2.400 5.500.2 12-5.800 14.300" fill="none" strokeWidth={size < 24 ? 2.200 : 1.600} strokeDasharray={size < 24 ? undefined : '3 1.300'} />
      </svg>
    </span>
  );
}
/** The honorary first user's badge: a crown on violet enamel with a silver rim, and a 1 in the crown where there is room. */
export function Honor({ on, size = 16 }: { on?: boolean; size?: number }) {
  if (!on) return null;
  const name = say(HONOR.name);
  return (
    <span className="medal founder honor" style={{ width: size, height: size }} data-tip={name} role="img" aria-label={name} data-notr>
      <svg viewBox="0 0 24 24" width={size * 0.68} height={size * 0.68} fill="currentColor" stroke="currentColor" strokeWidth="1.200" strokeLinejoin="round" aria-hidden>
        <path d="M4.500 16L3 7.500l5 3.500 4-6.500 4 6.500 5-3.500L19.500 16zM5 18.300h14v1.700H5z" />
        {size >= 30 && <path d="M10.700 9.900L12.300 8.800v5.400" fill="none" stroke="var(--en)" strokeWidth="1.700" strokeLinecap="round" />}
      </svg>
    </span>
  );
}
type Own = { founder?: number; honor?: true };
/** The same with its name written out, where there is room for words. */
const HonorTag = ({ size }: { size: number }) => <span className="honortag" data-notr><Honor on size={size} />{say(HONOR.name)}</span>;
/** What stands beside a person's name: the badges that belong to them, not to one game. `full`: the honorary one says what it is. */
export const NameBadges = ({ p, size, full }: { p: Own; size: number; full?: boolean }) => <>{full && p.honor ? <HonorTag size={size} /> : <Honor on={p.honor} size={size} />}<Founder n={p.founder} size={size} /></>;
/** A person's own badges with what they mean: on the home screen and with their account in the settings. */
export const OwnBadges = ({ p }: { p: Own }) => <>
  {p.honor && <div className="founderrow honorrow" data-notr><Honor on size={38} /><span><b>{say(HONOR.name)}</b><small className="muted">{say(HONOR.about)}</small></span></div>}
  {p.founder && <div className="founderrow" data-notr><Founder n={p.founder} size={38} /><span><b className="foundername">{say(FOUNDER.no, { n: p.founder })}</b><small className="muted">{say(FOUNDER.about)}</small></span></div>}
</>;
export const badgeWhy = (b: Badge) => say(BADGE[b.id].why, { n: b.n ?? 0, m: b.m ?? 0 });

export function TraitBars({ t }: { t: Traits }) {
  return (
    <div className="traits" data-notr>
      {TRAITS.map((k) => <div key={k}><span>{say(TRAIT[k].lo)}</span><span className="track"><i style={{ left: `${Math.max(3, Math.min(97, t[k]))}%` }} /></span><span>{say(TRAIT[k].hi)}</span></div>)}
    </div>
  );
}

/** How a person has played so far. `mine`: their own card on the home screen. */
export function CharacterCard({ card, mine }: { card: PlayerCard; mine?: boolean }) {
  const c = CHARACTER[characterOf(card)];
  return (
    <details className="charcard" data-notr>
      <summary>
        <span className="cc-head">{mine && <small>{say(T.mine)}</small>}<b>{say(c.name)}</b><small className="muted">{say(T.games, { n: card.games })} · {say(T.wins, { n: card.wins })}</small></span>
        <span className="cc-medals">{card.badges.slice(0, 4).map(([id, n]) => <Medal key={id} id={id} n={n} size={26} />)}</span>
      </summary>
      <p>{say(c.about)}</p>
      <TraitBars t={card} />
      {card.badges.length > 0 && <ul className="cc-list">{card.badges.map(([id, n]) => <li key={id}><Medal id={id} size={22} /><span>{say(BADGE[id].name)}</span>{n > 1 && <small className="muted">×{n}</small>}</li>)}</ul>}
    </details>
  );
}
