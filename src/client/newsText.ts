// The words under the headlines: which section a story belongs to, what happened (from the story's own figures),
// and one reaction in the paper's own tone. Nothing here says more than the headline already tells every reader.
import type { NewsItem } from '../shared/types';
import { L, t } from './i18n';

export type Section = 'war' | 'politics' | 'economy' | 'society';
export const SECTION: Record<Section, [string, string]> = {
  war: ['Defence & security', '국방·안보'], politics: ['Politics & diplomacy', '정치·외교'],
  economy: ['Economy', '경제'], society: ['Society & science', '사회·과학'],
};
const KIND: Record<string, Section> = {
  nuke_test: 'war', nuke_strike: 'war', fallen: 'war', uprising: 'war', interim: 'politics', exile_home: 'politics', exile_voice: 'politics', liberated: 'politics', missile_dev: 'war',
  battle: 'war', mobilise: 'war', spy_caught: 'war', cyber_caught: 'war', cyber: 'war', sabotage: 'war', tech_theft: 'war',
  election: 'politics', comeback: 'politics', censorship: 'politics', frenzy: 'politics', council: 'politics', speech: 'politics', visit: 'politics', pledge: 'politics', censure: 'politics', treaty: 'politics', referendum: 'politics',
  court_filed: 'politics', court_ruling: 'politics', court_complied: 'politics', court_defied: 'politics', path: 'politics',
  bond_dump: 'economy', gdp: 'economy', taxes: 'economy', inflation: 'economy', tariff: 'economy', trade: 'economy', bonds: 'economy', default: 'economy', oil_price: 'economy', blackout: 'economy',
};
const ECO_CRISIS = new Set(['oil_shock', 'financial_crisis', 'investment', 'tech_boom', 'strike', 'discovery']);
export function sectionOf(it: NewsItem): Section {
  if (it.kind === 'crisis' || it.kind === 'crisis_choice') { const k = (it.tag ?? '').split('.')[0]; return ECO_CRISIS.has(k) ? 'economy' : k === 'scandal' ? 'politics' : 'society'; }
  return KIND[it.kind] ?? 'society';
}

/** A Korean particle that fits the word before it: J('독일', '을', '를'). */
export function J(word: string, closed: string, open: string) {
  const ch = word.trim().slice(-1), code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const end = (code - 0xac00) % 28;
    return word + (end && !(closed === '으로' && end === 8) ? closed : open);
  }
  return word + (/[lmnLMN013678]$/.test(ch) && !(closed === '으로' && /[lL178]/.test(ch)) ? closed : open);
}
/** People, given in millions: "15만", "8천". */
export const people = (m: number) => { const k = Math.round(Math.abs(m) * 1000); return k >= 10 ? `${Math.round(k / 10).toLocaleString()}만` : `${k}천`; };

const CRISIS_FACT: Record<string, [string, string]> = {
  oil_shock: ['Oil supplies have been cut and prices are climbing by the day.', '원유 공급이 끊기며 기름값이 하루가 다르게 오르고 있다.'],
  financial_crisis: ['Panicked depositors queue outside the banks as credit dries up.', '돈줄이 마르자 불안해진 예금자들이 은행 앞에 줄을 섰다.'],
  earthquake: ['Buildings have collapsed and rescuers are searching the rubble.', '건물이 무너져 내렸고 구조대가 잔해를 수색하고 있다.'],
  breakthrough: ['Researchers announced a result that colleagues abroad had thought years away.', '연구진이 몇 년은 더 걸린다던 성과를 내놓았다.'],
  refugees: ['Families are heading for the border with what they can carry.', '들 수 있는 짐만 챙긴 가족들이 국경으로 향하고 있다.'],
  drought: ['Reservoirs are at the bottom and the fields have cracked.', '저수지가 바닥을 드러내고 논밭이 갈라졌다.'],
  flood: ['Rivers have burst their banks and whole districts are under water.', '강둑이 터지면서 마을이 통째로 물에 잠겼다.'],
  scandal: ['Leaked papers put senior officials at the centre of the affair.', '유출된 문건에서 고위 관리들의 이름이 나왔다.'],
  strike: ['Workers have walked out; docks and railways stand still.', '노동자들이 일손을 놓으면서 항만과 철도가 멈췄다.'],
  protests: ['Crowds fill the squares and refuse to go home.', '광장을 메운 시민들이 자리를 뜨지 않고 있다.'],
  harvest: ['Granaries are full after the best season in memory.', '유례없는 풍작으로 곡물 창고가 가득 찼다.'],
  discovery: ['Surveyors have found rich new deposits underground.', '지질 조사단이 새로운 광맥을 찾아냈다.'],
  culture_wave: ['Its films and songs are suddenly heard everywhere.', '영화와 노래가 국경을 넘어 큰 인기를 끌고 있다.'],
  investment: ['Foreign capital is pouring in and cranes fill the skyline.', '외국 자본이 밀려들고 곳곳에서 공사가 시작됐다.'],
  pandemic: ['Hospitals are filling up and borders are being watched.', '병상이 빠르게 차고 있고 국경 검역이 강화됐다.'],
  last_stand: ['The cabinet sat all night. Nobody speaks of business as usual any more.', '내각은 밤새 회의를 이어 갔다. 평소처럼 하자는 사람은 이제 없다.'],
  tech_boom: ['Technology shares are the talk of every market.', '기술주가 온 시장의 화제가 됐다.'],
};
const ORBIT: Record<string, [string, string]> = { leo: ['low orbit', '저궤도'], meo: ['medium orbit', '중궤도'], geo: ['geostationary orbit', '정지궤도'] };

interface FactCtx { ko: boolean; A: string; B: string; P: string; op: string; treaty: string; party: (k?: string) => string }
/** What happened, in one or two plain sentences. */
export function factOf(it: NewsItem, c: FactCtx): string {
  const { ko, A, B, P } = c, n = it.n ?? 0, m = it.m ?? 0, tag = it.tag ?? '';
  const say = (en: string, kr: string) => (ko ? kr : t(en));
  switch (it.kind) {
    case 'battle':
      if (tag === 'air') return say(`${A}'s air force beat ${B} in the skies over ${P}.`, `${P} 상공에서 벌어진 공중전에서 ${A} 공군이 ${B} 공군을 눌렀다.`);
      if (tag === 'defence') return say(`Troops of ${A} held ${P} against an attack by ${B}.`, `${A}군이 ${P}에 들어온 ${B}군의 공세를 막아 냈다.`);
      return say(`Troops of ${A} attacked at ${P} and drove back the forces of ${B}.`, `${A}군이 ${J(P, '을', '를')} 공격해 ${B}군을 밀어냈다.`);
    case 'mobilise': return tag === 'on' ? say(`The government of ${A} has called up its reserves. Workers are leaving the factories for the barracks.`, `${A} 정부가 총동원령을 내렸다. 예비군이 소집되고 산업 현장의 인력이 군으로 옮겨 간다.`)
      : say(`${A} has ended its mobilisation. Those called up are returning to work.`, `${J(A, '이', '가')} 동원령을 풀었다. 소집됐던 병력은 일터로 돌아간다.`);
    case 'election':
      if (tag === 'rigged') return say(`The authorities in ${A} say ${n}% voted for the ruling party.`, `${A} 당국은 집권 세력이 ${n}%를 얻었다고 발표했다.`);
      if (tag.includes('>')) { const [was, now] = tag.split('>'); return say(`With all votes counted the ruling party of ${A} held only ${n}%. Power passes from the ${c.party(was)} to the ${c.party(now)}.`, `${A} 총선 개표 결과 집권당의 득표율은 ${n}%에 그쳤다. 정권은 ${c.party(was)}에서 ${J(c.party(now), '으로', '로')} 넘어갔다.`); }
      return say(`With all votes counted the ruling party of ${A} took ${n}% and stays in office.`, `${A} 총선 개표 결과 집권당이 ${n}%를 얻어 정권을 지켰다.`);
    case 'gdp': return say(`The economy of ${A} ${n > 0 ? 'grew' : 'shrank'} by ${Math.abs(n)}% on the quarter before.`, `${A}의 경제 규모가 지난 분기보다 ${Math.abs(n)}% ${n > 0 ? '커졌다' : '줄었다'}.`);
    case 'taxes': return tag === 'up' ? say(`Households and firms in ${A} pay the new, higher rates from this quarter.`, `${A}의 가계와 기업은 이번 분기부터 오른 세율로 세금을 낸다.`)
      : say(`Households and firms in ${A} keep more of what they earn from this quarter.`, `${A}의 가계와 기업은 이번 분기부터 세금을 덜 낸다.`);
    case 'inflation': return say(`Prices in ${A} are rising at ${n}%.`, `${A}의 물가 상승률이 ${n}%를 기록했다.`);
    case 'hunger': return say(`Grain has run out in ${A} and more families go without meals.`, `${A}의 곡물이 바닥나 끼니를 잇지 못하는 가정이 늘고 있다.`);
    case 'migration': return n > 0 ? say(`About ${Math.round(n * 1000)},000 more people came to ${A} this quarter than left it.`, `이번 분기 ${A}에 들어온 사람이 떠난 사람보다 약 ${people(n)} 명 많았다.`)
      : say(`About ${Math.round(-n * 1000)},000 more people left ${A} this quarter than came to it.`, `이번 분기 ${J(A, '을', '를')} 떠난 사람이 들어온 사람보다 약 ${people(n)} 명 많았다.`);
    case 'immigration': return say(`The new rules at the borders of ${A} apply from this quarter.`, `${A} 정부가 정한 새 출입국 기준은 이번 분기부터 적용된다.`);
    case 'protest': return say(`Marches against the war went on in the main cities of ${A}.`, `${A} 주요 도시에서 전쟁에 반대하는 행진이 이어졌다.`);
    case 'censorship': return say(`New rules in ${A} leave editors with less room to print what they know.`, `${A} 정부의 새 규정으로 언론사가 다룰 수 있는 내용이 줄었다.`);
    case 'frenzy': return say(`One unconfirmed report after another has shaken public opinion in ${A}.`, `확인되지 않은 보도가 잇따르면서 ${A}의 여론이 크게 흔들리고 있다.`);
    case 'censure': return say(`Two thirds of the World Assembly found ${A} guilty of using a nuclear weapon. Trade with it is banned for 6 turns, and it cannot sit on the Security Council for 12.`, `세계 총회의 3분의 2가 ${A}의 핵무기 사용을 단죄했다. 6턴 동안 교역이 금지되고, 12턴 동안 상임이사국이 될 수 없다.`);
    case 'path': switch (tag) {
      case 'power': return say(`${A} is putting its army first. Smaller neighbours are counting their own divisions.`, `${J(A, '이', '가')} 군사 강국의 길을 택했다. 작은 이웃 나라들은 자국 병력을 헤아려 보고 있다.`);
      case 'trade': return say(`${A} says it will take no side in wars and will trade with everyone.`, `${J(A, '은', '는')} 어느 전쟁에서도 편을 들지 않고 모든 나라와 거래하겠다고 선언했다.`);
      case 'culture': return say(`${A} will put its schools, laboratories and stages before its barracks.`, `${J(A, '이', '가')} 병영보다 학교와 연구소, 무대에 먼저 투자하기로 했다.`);
      default: return say(`${A} means to feed, fuel and defend itself without help from abroad.`, `${J(A, '은', '는')} 식량과 연료, 국방을 해외 도움 없이 해결하겠다고 밝혔다.`);
    }
    case 'speech': return tag.startsWith('world')
      ? say(`The leader of ${A} addressed the World Assembly. Delegates listened to the end before they returned to their notes.`, `${A} 지도자가 세계 총회 연단에 섰다. 각국 대표단은 끝까지 자리를 지켰다.`)
      : say(`The leader of ${A} spoke to the nation on every channel this evening.`, `${A} 지도자가 저녁 시간 모든 채널을 통해 대국민 연설을 했다.`);
    case 'comeback': return say(`The caretaker government of ${A} has stepped down after its short term. The former leader is back in office.`, `${A} 임시 정부가 짧은 임기를 마치고 물러났다. 전임 지도자가 다시 집무실로 돌아왔다.`);
    case 'visit': return say(`The leader of ${A} was received in the capital of ${B}. Talks went on past midnight.`, `${A} 지도자가 ${B} 수도에서 영접을 받았다. 회담은 자정을 넘겨 이어졌다.`);
    case 'pledge': return tag.startsWith('made') ? say(`The leader of ${A} put a promise to the public in writing and gave it one year.`, `${A} 지도자가 1년 기한을 걸고 국민 앞에 약속했다.`)
      : tag.startsWith('kept') ? say(`A promise made in public has been carried out in ${A}.`, `${A} 정부가 국민 앞에 한 약속을 지켰다.`)
      : say(`The promise was made in public, and so is the disappointment in ${A}.`, `국민 앞에서 한 약속이었던 만큼 ${A} 여론의 실망도 크다.`);
    case 'council': return say(`The World Assembly voted ${A} onto the Security Council. It now holds a veto.`, `세계 총회 표결로 ${J(A, '이', '가')} 상임이사국 자리를 얻었다. 앞으로 거부권을 행사할 수 있다.`);
    case 'treaty': return say(`Delegates of ${A} and ${B} signed the ${c.treaty}.`, `${A} 대표단과 ${B} 대표단이 ${c.treaty} 문서에 서명했다.`);
    case 'referendum': return say(`${n}% of voters in ${P} chose ${A}. The territory passes to it from ${B}.`, `${P} 주민투표에서 ${n}%가 ${A} 편입에 찬성했다. 이 지역은 ${B}에서 ${J(A, '으로', '로')} 넘어간다.`);
    case 'court_filed': return say(`${A} has brought a case against ${B}. The judges will hear both sides before they rule.`, `${J(A, '이', '가')} ${J(B, '을', '를')} 상대로 소송을 냈다. 재판부는 양쪽 주장을 들은 뒤 판결한다.`);
    case 'court_ruling': return say(`${n} of the 15 judges sided with ${A}. ${B} must now decide whether to comply.`, `재판관 15명 가운데 ${n}명이 ${A}의 손을 들었다. ${J(B, '은', '는')} 판결을 따를지 정해야 한다.`);
    case 'court_complied': return say(`${A} has accepted the verdict and carried it out.`, `${J(A, '이', '가')} 판결을 받아들여 이행을 마쳤다.`);
    case 'court_defied': return say(`${A} says it will not carry out the verdict. ${B} is weighing its next step.`, `${A} 정부는 판결을 따르지 않겠다고 밝혔다. ${J(B, '은', '는')} 다음 대응을 저울질하고 있다.`);
    case 'spy_caught': case 'cyber_caught': return say(`Investigators in ${B} traced ${c.op} to ${A}. Relations have cooled sharply.`, `${B} 방첩 당국은 ${c.op} 사건의 배후로 ${J(A, '을', '를')} 지목했다. 두 나라 관계는 빠르게 얼어붙었다.`);
    case 'cyber': return say(`Systems in ${A} failed one after another. Investigators are looking for the source.`, `${A}의 전산망이 잇따라 멈췄다. 수사 당국이 공격의 출처를 쫓고 있다.`);
    case 'bond_dump': return say(`${A} has thrown its bonds of ${B} on the market. Traders expect ${B} to pay more for its next loan.`, `${J(A, '이', '가')} 갖고 있던 ${B} 국채를 시장에 모두 내놓았다. 다음 국채는 금리가 더 오를 것이라는 전망이 나온다.`);
    case 'tech_theft': return say(`${A} discovered too late that research files had left the building.`, `${A} 연구소의 기밀 문서가 밖으로 나간 사실이 뒤늦게 드러났다.`);
    case 'sabotage': return say(`The blast shut down ${tag === 'oil' ? 'an oil well' : 'a mine'} at ${P}. The police do not rule out sabotage.`, `폭발로 ${P}의 ${tag === 'oil' ? '유정' : '광산'} 가동이 멈췄다. 수사 당국은 고의 파괴 가능성도 열어 두고 있다.`);
    case 'crisis': { const f = CRISIS_FACT[tag]; return f ? L(...f) : ''; }
    case 'crisis_choice': return say(`The cabinet settled on its answer after a long night. The effects will show in the coming quarters.`, `내각은 긴 논의 끝에 대책을 정했다. 효과는 다음 분기부터 드러날 전망이다.`);
    case 'default': return say(`${A} will not repay its bonds. For now nobody abroad will lend to it.`, `${A} 정부가 국채를 갚지 못하겠다고 선언했다. 당분간 해외에서 돈을 빌리기 어렵다.`);
    case 'bonds': return say(`${A} sold bonds worth ${n} at ${m}% interest.`, `${A} 정부가 연 ${m}% 금리로 ${n} 규모의 국채를 발행했다.`);
    case 'uprising': return tag === 'crushed' ? say(`People in ${P} rose for ${A}. The garrison of ${B} put the rising down.`, `${P} 주민들이 ${J(A, '을', '를')} 되찾겠다며 일어섰으나 ${B} 주둔군이 진압했다.`)
      : say(`People in ${P} drove out the authorities of ${B}. The flag of ${A} flies there again.`, `${P} 주민들이 봉기해 ${B} 당국을 몰아냈다. 그곳에 다시 ${A} 국기가 걸렸다.`);
    case 'rebuilt': return say(`The last scaffolding is down and the lights are on again in ${P}. Where it was hit worst there is now a garden.`, `${P}에서 마지막 비계가 내려지고 다시 불이 켜졌다. 가장 크게 무너졌던 자리에는 정원이 들어섰다.`);
    case 'interim': return say(`The government of ${A} has moved to ${P} and says it will fight on from there.`, `${A} 정부가 ${J(P, '으로', '로')} 옮겨 그곳에서 싸움을 이어 가겠다고 밝혔다.`);
    case 'exile_home': return say(`The exiled government of ${A} has returned. ${P} is its new capital.`, `해외에 있던 ${A} 정부가 돌아왔다. 새 수도는 ${P}이다.`);
    case 'exile_voice': return say(`The exiled government of ${A} accused ${B} before the world of occupying its homeland.`, `${A} 망명정부가 고국을 점령한 ${J(B, '을', '를')} 국제사회에 고발했다.`);
    case 'liberated': return say(`${A} has handed ${P} back to the exiled government of ${B}.`, `${J(A, '이', '가')} ${J(P, '을', '를')} ${B} 망명정부에 돌려주었다.`);
    case 'fallen': return say(`The capital of ${A} is lost and its government is gone. What is left of its army fights on alone.`, `${A}의 수도가 함락되고 정부가 무너졌다. 남은 부대만 흩어져 버티고 있다.`);
    case 'nuke_strike': return say(`The explosion flattened half of ${P}. Radiation has emptied the surrounding districts, and phones, radars and engines went dead for hundreds of kilometres.`, `폭발로 ${P}의 절반이 무너졌다. 주변 지역은 방사능으로 텅 비었고, 수백 킬로미터 안의 전화와 레이더, 차량이 한꺼번에 멈췄다.`);
    case 'missile_dev': return say(`${A} finished work on the ${tag}. Capitals within its range are reviewing their defences.`, `${J(A, '이', '가')} ${tag} 개발을 마쳤다. 사거리 안에 든 나라들은 방어 태세를 점검하고 있다.`);
    case 'nuke_test': return tag === 'ok' ? say(`Stations on every continent recorded the blast beneath ${P}. Experts say ${A} is a step closer to a warhead for its missiles.`, `전 세계 관측소가 ${P} 지하의 폭발을 감지했다. 전문가들은 ${J(A, '이', '가')} 미사일 탄두에 한 걸음 다가섰다고 본다.`)
      : say(`The tremor beneath ${P} was weaker than expected. Experts think the device of ${A} did not work as planned.`, `${P} 지하에서 감지된 진동은 예상보다 약했다. 전문가들은 ${A}의 장치가 제대로 작동하지 않은 것으로 본다.`);
    case 'launch': return say(`The rocket of ${A} reached ${ORBIT[tag]?.[0] ?? 'orbit'} and released its satellite.`, `${A}의 로켓이 ${ORBIT[tag]?.[1] ?? '궤도'}에 올라 위성을 무사히 내려놓았다.`);
    case 'launch_fail': return say(`The rocket of ${A} never reached ${ORBIT[tag]?.[0] ?? 'orbit'}. Engineers are going through the data.`, `${A}의 로켓이 ${ORBIT[tag]?.[1] ?? '궤도'}에 이르지 못했다. 기술진이 비행 자료를 살피고 있다.`);
    case 'tariff': return say(`The duty on goods from ${B} goes from ${m}% to ${n}%.`, `${B}산 제품에 매기는 관세가 ${m}%에서 ${J(String(n) + '%', '로', '로')} 바뀐다.`);
    case 'trade': return say(`${A} closed the quarter with a trade ${n > 0 ? 'surplus' : 'deficit'} of ${Math.abs(n).toFixed(1)}.`, `${A}의 이번 분기 무역수지는 ${Math.abs(n).toFixed(1)} ${n > 0 ? '흑자' : '적자'}로 마감했다.`);
    case 'blackout': return say(`Power plants in ${A} cannot meet demand and districts are switched off in turn.`, `${A}의 발전소가 수요를 따라가지 못해 지역별로 돌아가며 전기를 끊고 있다.`);
    case 'oil_price': return say('Countries that buy their oil abroad will feel it first.', '기름을 사 오는 나라들이 가장 먼저 타격을 받을 전망이다.');
  }
  return '';
}

type Tone = 'up' | 'down' | 'flat';
const REACT: Record<Section, Record<Tone, [string, string][]>> = {
  war: {
    up: [['“Our soldiers earned this,” said the chief of staff.', '참모총장은 “장병들의 용기가 만든 결과”라고 말했다.'], ['Flags went up in the capital as the news arrived.', '소식이 전해지자 수도 곳곳에 국기가 걸렸다.'], ['The ministry of defence promised to stay on guard.', '국방부는 경계를 늦추지 않겠다고 밝혔다.']],
    down: [['The opposition demands to know who is responsible.', '야당은 책임자를 밝히라고 요구했다.'], ['“Somebody has to answer for this,” said one reader.', '한 독자는 “누군가는 책임져야 한다”고 말했다.'], ['The ministry of defence declined to comment.', '국방부는 답변을 거부했다.']],
    flat: [['Neither side has published its losses.', '양측 모두 피해 규모는 밝히지 않았다.'], ['Observers expect more in the coming quarter.', '전문가들은 다음 분기에도 긴장이 이어질 것으로 봤다.'], ['Neighbouring countries are following events closely.', '주변국들도 상황을 지켜보고 있다.']],
  },
  politics: {
    up: [['“A good day for the country,” said the head of government.', '정부 수반은 “나라에 좋은 날”이라고 평가했다.'], ['Supporters gathered outside the government building.', '지지자들이 정부 청사 앞에 모여 환호했다.']],
    down: [['Critics call it a step in the wrong direction.', '비판하는 쪽은 “거꾸로 가는 결정”이라고 지적했다.'], ['The debate in parliament lasted into the night.', '의회 공방은 밤늦게까지 이어졌다.']],
    flat: [['Diplomats abroad are studying what it means for them.', '각국 외교가는 파장을 따져 보고 있다.'], ['The foreign ministry said it had taken note.', '외교부는 “내용을 파악하고 있다”고만 밝혔다.'], ['Analysts are divided over what follows.', '앞으로의 전망을 두고 전문가들의 의견은 갈린다.']],
  },
  economy: {
    up: [['“Orders are coming in faster than we can fill them,” said a factory owner.', '한 공장주는 “주문을 다 대기 어려울 정도”라고 말했다.'], ['Traders welcomed the figures.', '시장은 이번 발표를 반겼다.']],
    down: [['“We are counting every coin,” said a shopkeeper.', '한 상인은 “하루하루 버티고 있다”고 토로했다.'], ['Economists blame the government for acting too late.', '경제학자들은 정부 대응이 늦었다고 지적했다.']],
    flat: [['The central bank said it was watching the figures.', '중앙은행은 지표를 지켜보고 있다고 밝혔다.'], ['Markets hardly moved.', '시장은 큰 움직임을 보이지 않았다.'], ['Trading partners are doing their sums.', '교역국들은 손익을 계산하고 있다.']],
  },
  society: {
    up: [['“We have waited a long time for this,” said a resident.', '한 시민은 “오래 기다려 온 소식”이라고 말했다.'], ['Schools and town halls joined in the celebrations.', '학교와 시청에서도 축하 행사가 열렸다.']],
    down: [['“Nobody told us anything,” said a resident.', '한 주민은 “아무 안내도 받지 못했다”고 말했다.'], ['Aid groups say help is coming too slowly.', '구호 단체들은 지원이 늦다고 지적했다.']],
    flat: [['The authorities ask the public to stay calm.', '당국은 침착하게 대응해 달라고 당부했다.'], ['Specialists are assessing the situation.', '전문가들이 상황을 살피고 있다.'], ['More details are expected soon.', '자세한 내용은 곧 나올 전망이다.']],
  },
};
export function hash(x: string) { let h = 7; for (const ch of x) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }
export function reactionOf(it: NewsItem, tone: Tone, seed: string): string {
  const pool = REACT[sectionOf(it)][tone];
  return L(...pool[hash(seed + it.kind + it.a + (it.b ?? '') + it.turn) % pool.length]);
}
const DESK: Record<Section, [string, string]> = { war: ['Defence desk', '국방부'], politics: ['Political desk', '정치부'], economy: ['Business desk', '경제부'], society: ['City desk', '사회부'] };
export const deskOf = (it: NewsItem, home: boolean) => (home ? L(...DESK[sectionOf(it)]) : L('Foreign desk', '국제부'));
