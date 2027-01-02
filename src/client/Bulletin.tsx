/** What must not be missed comes up by itself: a rival's step towards missiles or the bomb as soon as it is known, and a
 *  crisis, with its answers, when the turn's income has come in. It waits while a battle, a film or another window is open. */
import { useEffect, useRef, useState } from 'react';
import type { GameState, Player } from '../shared/types';
import { soleCityOwner } from '../shared/engine/helpers';
import { CRISES, GOOD } from '../shared/engine/crises';
import { MISSILES } from '../shared/engine/missiles';
import { nationsInRange } from '../shared/engine/arsenal';
import { TILES } from '../shared/map';
import { useBack } from './back';
import { placeParts } from './i18n';
import { CrisisAnswers } from './SocietyPanels';
import { newest, type Notice, type ThreatKind } from './notices';
import { Icon, type IconName } from './ui-icons';
import { bare, say, type M } from './guide/say';

const B = {
  threat: ['Threat', '주요 위협', 'Угроза', '重大威胁'], crisis: ['Your decision', '결정이 필요해요', 'Нужно решение', '需要你的决定'], luck: ['Good news', '좋은 소식', 'Хорошие новости', '好消息'],
  map: ['Show on the map', '지도에서 보기', 'На карте', '在地图上查看'], react: ['Respond with diplomacy', '외교로 대응하기', 'Ответить дипломатией', '用外交应对'], ok: ['OK', '확인', 'Понятно', '知道了'],
  later: ['Decide later', '나중에 정하기', 'Решить позже', '稍后决定'], where: ['It stays under Command until the turn ends.', '이번 턴이 끝날 때까지 명령 탭에 있어요.', 'До конца хода останется во вкладке приказов.', '本回合结束前可在命令页中找到。'],
} satisfies Record<string, M>;
const SAYS: Record<ThreatKind, { icon: IconName; title: M }> = {
  missile: { icon: 'missile', title: ['developed the {k}', '{k} 개발 완료', 'создаёт {k}', '研制出 {k}'] },
  reach: { icon: 'missile', title: ['now reaches us with the {k}', '{k} 사거리에 우리 도시가 들어왔어요', 'теперь достаёт до нас: {k}', '的 {k} 已能打到我们'] },
  tech: { icon: 'uranium', title: ['can now enrich uranium', '우라늄 농축 기술 확보', 'умеет обогащать уран', '掌握铀浓缩技术'] },
  center: { icon: 'uranium', title: ['built an enrichment center', '우라늄 농축 시설 건설', 'строит центр обогащения', '建成铀浓缩设施'] },
  test: { icon: 'uranium', title: ['tested a nuclear weapon', '핵실험 성공', 'испытывает ядерное оружие', '核试验成功'] },
  dud: { icon: 'uranium', title: ['failed a nuclear test', '핵실험 실패', 'провал ядерного испытания', '核试验失败'] },
  warhead: { icon: 'uranium', title: ['has a working warhead', '핵탄두 완성', 'готова боеголовка', '核弹头研制成功'] },
};
const MEANS = {
  hits: ['Range {n}. Our cities are within it.', '사거리 {n}칸. 우리 도시가 사거리 안이에요.', 'Дальность {n}. Наши города в её пределах.', '射程 {n} 格，我们的城市在射程内。'],
  short: ['Range {n}. It does not reach our cities yet.', '사거리 {n}칸. 아직 우리 도시에는 닿지 않아요.', 'Дальность {n}. До наших городов пока не достаёт.', '射程 {n} 格，目前打不到我们的城市。'],
  tech: ['With 2 enrichment centers it can build nuclear weapons.', '농축 시설을 2곳 지으면 핵무기를 만들 수 있어요.', 'С 2 центрами обогащения сможет делать ядерное оружие.', '建成 2 座浓缩设施即可制造核武器。'],
  one: ['{p}. Centers: {n}. Nuclear weapons take 2.', '{p}. 지금 {n}곳이에요. 2곳이면 핵무기를 만들 수 있어요.', '{p}. Центров: {n}. Для ядерного оружия нужно 2.', '{p}。现有 {n} 座，达到 2 座即可制造核武器。'],
  two: ['{p}. Centers: {n}. Enough for nuclear weapons.', '{p}. 지금 {n}곳이에요. 핵무기를 만들 수 있는 수예요.', '{p}. Центров: {n}. Достаточно для ядерного оружия.', '{p}。现有 {n} 座，已足以制造核武器。'],
  site: ['{p}. Tests that worked: {n}.', '{p}. 지금까지 성공 {n}번이에요.', '{p}. Удачных испытаний: {n}.', '{p}。累计成功 {n} 次。'],
  fits: ['It can be mounted on: {k}.', '{k}에 실을 수 있어요.', 'Можно установить на: {k}.', '可装在：{k}。'],
} satisfies Record<string, M>;

const placeOf = (t?: number) => { if (t === undefined) return ''; const a = placeParts(TILES[t].name); return a.sub ? `${a.main} ${a.sub}` : a.main; };
function meaning(s: GameState, me: string, n: Notice, x: Player): string {
  const { k, kind } = n.threat!, m = MISSILES[kind as keyof typeof MISSILES];
  switch (k) {
    case 'missile': case 'reach': return m ? say(k === 'reach' || nationsInRange(s, x.id, m.range).includes(me) ? MEANS.hits : MEANS.short, { n: m.range }) : '';
    case 'tech': return say(MEANS.tech);
    case 'center': { const c = s.tiles.reduce((a, t, i) => a + (t.enrichment && soleCityOwner(s, i) === x.id ? t.enrichment : 0), 0); return say(c >= 2 ? MEANS.two : MEANS.one, { p: placeOf(n.tile), n: Math.max(1, c) }); }
    case 'test': case 'dud': return say(MEANS.site, { p: placeOf(n.tile), n: x.warhead?.ok ?? 0 });
    case 'warhead': return say(MEANS.fits, { k: kind ?? '' });
  }
}
const BUSY = '.intro, .story, .bscreen, .modal-back, .tour, .finale';
const typing = () => { const a = document.activeElement; return (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement) && !!a.closest('.chat, form') && !!a.value; };

export function Bulletin({ s, p, notes, from, seen, show, respond }: { s: GameState; p: Player; notes: Notice[]; /** threats up to this notice have been seen */ from: number; seen: (id: number) => void; show: (n: Notice) => void; respond: () => void }) {
  const [later, setLater] = useState<string[]>([]), [open, setOpen] = useState<string | null>(null);
  const threats = newest(notes.filter((n) => n.threat && n.id > from && (n.turn ?? s.turn) >= s.turn - 2));
  const crisis = p.alive && !p.ousted && s.phase.startsWith('econ') ? (s.world?.crises ?? []).find((c) => c.nations.includes(p.id) && !c.choices[p.id] && !later.includes(c.id)) : undefined;
  const want = s.phase === 'gameover' ? null : threats.length ? 'threat' : crisis?.id ?? null;
  useEffect(() => {
    if (!want || open === want) { if (!want) setOpen(null); return; }
    setOpen(null);
    const id = setInterval(() => { if (!document.hidden && !document.querySelector(BUSY) && !typing()) setOpen(want); }, 450);
    return () => clearInterval(id);
  }, [want, open]);
  // a finger already on its way to something else must not answer
  const since = useRef(0); useEffect(() => { since.current = performance.now(); }, [open]);
  const sure = (f: () => void) => () => { if (performance.now() - since.current > 500) f(); };
  const top = Math.max(0, ...threats.map((n) => n.id));
  const close = () => { if (open === 'threat') seen(top); else if (open) setLater((l) => [...l, open]); };
  const up = !!open && open === want;
  useBack(up, close);
  if (!up) return null;
  if (open === 'threat') return (
    <div className="modal-back"><div className="modal bulletin threat" role="alertdialog" aria-label={say(B.threat)} data-notr>
      <small className="bl-tag">{say(B.threat)}</small>
      {threats.map((n) => {
        const x = s.players.find((q) => q.name === n.threat!.who); if (!x) return null;
        const t = SAYS[n.threat!.k];
        return <div key={n.id} className="bl-row"><Icon n={t.icon} size={26} /><div>
          <h3><span style={{ color: x.color }}>{bare(x.name)}</span> {say(t.title, { k: n.threat!.kind ?? '' })}</h3>
          <p>{meaning(s, p.id, n, x)}</p>
          {n.tile !== undefined && <button className="linkish" onClick={sure(() => { seen(top); show(n); })}>{say(B.map)}</button>}
        </div></div>;
      })}
      <div className="bl-go"><button onClick={sure(() => { seen(top); respond(); })}>{say(B.react)}</button><button className="primary" autoFocus onClick={sure(close)}>{say(B.ok)}</button></div>
    </div></div>);
  const c = crisis!, spec = CRISES[c.kind], origin = c.origin ? s.players.find((x) => x.id === c.origin)?.name : null;
  return (
    <div className="modal-back"><div className="modal bulletin crisis" role="alertdialog" aria-label={say(B.crisis)}>
      <small className={'bl-tag' + (GOOD.has(c.kind) ? ' luck' : '')} data-notr>{say(GOOD.has(c.kind) ? B.luck : B.crisis)}</small>
      <div className="bl-row"><i className="bl-pic" aria-hidden>{spec.icon}</i><div><h3><span>{spec.name}</span>{origin && <> · {origin}</>}</h3><p>{spec.text}</p></div></div>
      <div className="bl-answers"><CrisisAnswers c={c} p={p} guard={sure} /></div>
      <div className="bl-foot"><small>{'If you do not answer this turn, the first option applies.'}</small><button className="linkish" data-notr data-tip={say(B.where)} onClick={sure(close)}>{say(B.later)}</button></div>
    </div></div>);
}
