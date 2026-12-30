// How a rival's victory can still be taken away: under Roads to victory, every nation close to winning gets a card with
// what its victory rests on, how it stands and where to go to break it. Also the five marks of the scientific victory.
import { TILES } from '../shared/map';
import { fightRecord, blocAgainst, CULTURE_LEAD, diploMarks, hegemony, holdOf, milPower, MIL_WINRATE, pathMarks, scienceMarks, TECH_WIN, victoryProgress } from '../shared/engine/victory';
import { bondHoldings, stabilityOf } from '../shared/engine/finance';
import { activeHumans } from '../shared/engine/helpers';
import { cultureLeader } from '../shared/engine/comeback';
import { relationOf } from '../shared/engine/worldrules';
import type { GameState, Player } from '../shared/types';
import { bare, say, type M } from './guide/say';
import { getLang, placeName, t as tr } from './i18n';
import { Check } from './motion';

const T = {
  techs: ['Technologies', '기술', 'Технологии', '科技'],
  lead: ['No nation knows more (you : next)', '더 많이 아는 나라가 없음 (우리 : 다음)', 'Никто не знает больше (мы : следующий)', '无人掌握更多科技（我方：次者）'],
  geo: ['Geostationary orbit mastered', '정지궤도 기술 완성', 'Освоена геостационарная орбита', '掌握地球静止轨道'],
  pad: ['A working launch pad', '쓸 수 있는 발사대', 'Исправная стартовая площадка', '可用的发射台'],
  sat: ['Own geostationary satellite in orbit', '우리 정지궤도 위성', 'Свой геостационарный спутник', '己方静止轨道卫星在轨'],
  stop: ['What can stop it', '막을 방법', 'Чем это остановить', '如何阻止'],
  gap: ['Know more technologies than it: {b}, we have {a}. Research faster by paying twice, on borrowed money if need be', '저쪽보다 기술을 더 많이 익히기 (저쪽 {b}, 우리 {a}). 빚을 내서라도 연구비를 더 넣으면 빨라져요', 'Изучите больше технологий: у них {b}, у нас {a}. Доплата ускоряет работу, хоть в долг', '掌握比它更多的科技：对方 {b}，我方 {a}。可追加经费加速，必要时借债'],
  ahead: ['We know more technologies ({a} : {b}). Keep it that way', '우리가 기술이 더 많아요 ({a} : {b}). 계속 앞서세요', 'У нас больше технологий ({a} : {b}). Так держать', '我方科技更多（{a}：{b}）。继续保持'],
  padAt: ['Take or strike its launch pad: {p}', '발사대를 점령하거나 폭격하기: {p}', 'Захватить или разбить стартовую площадку: {p}', '夺取或摧毁其发射台：{p}'],
  hinder: ['Send agents to hinder research and launches', '요원을 보내 연구와 발사 방해하기', 'Отправить агентов мешать науке и запускам', '派特工阻碍其研究与发射'],
  controls: ['Table export controls in the Assembly', '총회에 첨단기술 수출 통제 결의안 내기', 'Внести в Ассамблею экспортный контроль', '在大会提出技术出口管制'],
  bloc: ['Outweigh its army ({a}) with allies: the strongest group against it has {b}', '동맹을 합쳐 군사력 {a} 넘기기 (지금 가장 강한 반대편은 {b})', 'Превзойти его армию ({a}) союзом: сильнейшая группа против него — {b}', '以同盟压倒其军力（{a}）：目前最强对抗阵营为 {b}'],
  fights: ['Win battles against it: only its latest {n} count ({r}% won, needs {w}%)', '전투에서 이기기: 최근 {n}번만 세요 (승률 {r}%, {w}% 필요)', 'Побеждать его в боях: считаются последние {n} (побед {r}%, нужно {w}%)', '在战斗中击败它：只计最近 {n} 场（胜率 {r}%，需 {w}%）'],
  ally: ['Ally with nations in its sphere, so they leave it', '세력권에 든 나라와 동맹을 맺어 빼내기', 'Союз со странами его сферы выведет их из неё', '与其势力范围内的国家结盟，使其脱离'],
  dump: ['Sell off its bonds: we hold {n}', '우리가 가진 그 나라 국채 {n} 모두 팔기', 'Распродать его облигации: у нас {n}', '抛售其国债：我方持有 {n}'],
  holders: ['{a} nations hold its bonds and it needs {b}. Ask them to sell', '{a}개국이 그 나라 국채를 갖고 있어요 ({b}개국 필요). 팔도록 설득하기', 'Его облигации держат {a} стран (нужно {b}). Убедите их продать', '有 {a} 国持有其国债（需 {b} 国）。劝他们抛售'],
  hack: ['Hack its banks: shares and currency fall', '은행 해킹으로 주가와 통화 떨어뜨리기', 'Взломать его банки: акции и валюта упадут', '入侵其银行：股价与货币下跌'],
  fest: ['Raise the culture of the second ({b}, {n}) above {c}: hold festivals', '2위({n}, {b})의 문화를 {c} 넘게 올리기: 문화 축제 열기', 'Поднять культуру второго ({n}, {b}) выше {c}: проводите фестивали', '让第二名（{n}，{b}）的文化超过 {c}：举办文化节'],
  mine: ['Raise our culture from {b} above {c}: hold festivals', '우리 문화를 {b}에서 {c} 넘게 올리기: 문화 축제 열기', 'Поднять нашу культуру с {b} выше {c}: проводите фестивали', '将我方文化从 {b} 提升至 {c} 以上：举办文化节'],
  foe: ['One hostile nation is enough: relations of −50 or a war (ours: {n})', '적대국 하나면 깨져요: 관계 −50 이하 또는 전쟁 (우리와는 {n})', 'Достаточно одной враждебной страны: отношения −50 или война (с нами {n})', '一个敌国就够：关系降至 −50 或开战（与我方 {n}）'],
  calm: ['Meddle in its politics: stability {a}, it needs {b}', '정치 개입으로 안정도 흔들기 (지금 {a}, {b} 필요)', 'Вмешаться в политику: стабильность {a}, нужно {b}', '干预其政治：稳定度 {a}，需 {b}'],
  friends: ['It needs friends: {v}. Win them over, or raise tariffs on it', '친한 나라가 필요해요 ({v}). 그 나라들을 우리 편으로 돌리거나 관세 올리기', 'Ему нужны друзья: {v}. Переманите их или поднимите пошлины', '它需要友邦：{v}。拉拢他们，或对其加征关税'],
  peace: ['A war ends its peace', '전쟁이 나면 평화 조건이 깨져요', 'Война лишит его мира', '战争会打破其和平条件'],
} satisfies Record<string, M>;

export function ScienceMarks({ s, p }: { s: GameState; p: Player }) {
  const m = scienceMarks(s, p), text = { techs: T.techs, lead: T.lead, geo: T.geo, pad: T.pad, sat: T.sat } as Record<string, M>;
  return (
    <div className="marks" data-notr>
      {m.list.map((x) => <div key={x.id} className="gprow"><Check ok={x.ok} /><span className="grow">{say(text[x.id])}</span><b>{x.v}</b></div>)}
    </div>
  );
}

type Go = { tab?: string; el?: string; econ?: string; tile?: number; nation?: string };
const TREATIES: Go = { tab: 'assembly', el: '.section.treaties' }, FEST: Go = { tab: 'nation', el: '.section.culture' };
/** What the victory of `x` on this road rests on, and where each part can be undone. */
function waysOut(s: GameState, p: Player, x: Player, road: string): { text: string; go?: Go }[] {
  const SPIES: Go = { tab: 'intel', el: '.section.intel', nation: x.id };
  const nm = (q?: Player) => bare(q?.name), others = activeHumans(s).filter((q) => q.id !== x.id);
  if (road === 'science') {
    const m = scienceMarks(s, x), a = scienceMarks(s, p).n;
    return [{ text: say(a > m.n ? T.ahead : T.gap, { a, b: m.n }), go: { tab: 'science', el: '.sci-labs' } },
      ...(m.pad !== null ? [{ text: say(T.padAt, { p: placeName(TILES[m.pad].name, getLang()) }), go: { tile: m.pad } }] : []),
      { text: say(T.hinder), go: SPIES }, { text: say(T.controls), go: { tab: 'assembly' } }];
  }
  if (road === 'military') {
    const r = fightRecord(x), b = blocAgainst(s, x);
    return [{ text: say(T.fights, { n: r.fought, r: Math.round(r.rate * 100), w: Math.round(MIL_WINRATE * 100) }) }, { text: say(T.bloc, { a: Math.round(milPower(s, x.id)), b: Math.round(b.power) }), go: TREATIES }];
  }
  if (road === 'sphere') return [{ text: say(T.ally), go: TREATIES }];
  if (road === 'econ') {
    const h = hegemony(s, x), held = bondHoldings(s, p.id).filter((b) => b.issuer === x.id).reduce((n, b) => n + b.amount, 0);
    return [held > 0 ? { text: say(T.dump, { n: held.toFixed(1) }), go: { tab: 'economy', econ: 'treasury', el: '.section.lending' } } : { text: say(T.holders, { a: h.holders, b: h.need }), go: { tab: 'chat' } }, { text: say(T.hack), go: SPIES }];
  }
  if (road === 'culture') {
    const next = others.sort((a, b) => (b.culture ?? 0) - (a.culture ?? 0))[0], c = Math.floor((x.culture ?? 0) / CULTURE_LEAD), v = { b: Math.round(next?.culture ?? 0), n: nm(next), c };
    return cultureLeader(s)?.id === x.id && next ? [{ text: say(next.id === p.id ? T.mine : T.fest, v), go: FEST }] : [];
  }
  const calm = (need: number) => ({ text: say(T.calm, { a: Math.round(stabilityOf(x)), b: need }), go: SPIES });
  if (road === 'diplo') return [{ text: say(T.foe, { n: Math.round(relationOf(s, p.id, x.id)) }), go: { tab: 'assembly' } }, calm(Number(diploMarks(s, x).list.find((m) => m.id === 'stability')?.v.split('/')[1]) || 70)];
  if (road === 'hub') return [{ text: say(T.friends, { v: pathMarks(s, x).find((m) => m.id === 'friends')?.v ?? '' }), go: { tab: 'trade' } }, { text: say(T.peace) }];
  if (road === 'endure') return [calm(80)];
  return [];
}
export function RivalsNear({ s, p }: { s: GameState; p: Player }) {
  const near = activeHumans(s).filter((x) => x.id !== p.id).flatMap((x) => victoryProgress(s, x).filter((v) => v.value >= 0.6 || v.holding).map((v) => ({ x, v }))).sort((a, b) => (b.v.holding ?? 0) - (a.v.holding ?? 0) || b.v.value - a.v.value);
  if (!near.length) return null;
  return (
    <div className="warnbox rivalnear" data-notr>
      {near.map(({ x, v }) => {
        const ways = v.holding || v.value >= 0.75 ? waysOut(s, p, x, v.id) : [];
        return (
          <div key={x.id + v.id} className="rn">
            <div className="rn-hd"><b style={{ color: `color-mix(in srgb, ${x.color} 55%, #fff)` }}>{bare(x.name)}</b><span className="grow">{tr(v.label)}</span><b>{v.holding ? `⏳ ${v.holding}/${holdOf(v.id)}` : `${Math.round(v.value * 100)}%`}</b></div>
            {ways.length > 0 && <ul aria-label={say(T.stop)}>{ways.map((w, i) => (
              <li key={i}>{w.go ? <button className="small rn-go" onClick={() => window.dispatchEvent(new CustomEvent('annex:gofor', { detail: w.go }))}><span className="grow">{w.text}</span><i aria-hidden>›</i></button> : w.text}</li>))}</ul>}
          </div>);
      })}
    </div>
  );
}
