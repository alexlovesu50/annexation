/** Language setting. The UI is written in English; in the other languages, visible text is swapped through a
 *  dictionary as it appears on screen (text, tooltips, labels), and place names are translated. Korean has its
 *  own patterns below; Russian and Chinese use the templates of shared/phrases.ts, loaded when chosen. */
import { particles } from '../shared/particles';
import { SlabUnder } from './stone/Stone';
import { useEffect, useState } from 'react';
import { KO } from './i18n-ko';
import { UNITS } from '../shared/data';
import { partIn, seaIn } from './places';
import { translator } from '../shared/phrases';
import type { UnitType } from '../shared/types';

export type Lang = 'en' | 'ko' | 'ru' | 'zh';
export const LANGS: [Lang, string][] = [['en', 'English'], ['ko', '한국어'], ['ru', 'Русский'], ['zh', '中文']];
const KEY = 'annex.lang';

export function getLang(): Lang {
  const v = localStorage.getItem(KEY);
  return LANGS.some(([l]) => l === v) ? v as Lang : 'en';
}
/** The dictionary of the chosen language, when it is one that is loaded on demand. */
let pack: { lang: Lang; tr: (x: string) => string; country: Record<string, string>; region: Record<string, string>; sea: Record<string, string> } | null = null;
/** Korean for what the patterns below do not cover. */
let koMore: ((x: string) => string) | null = null;
export async function loadLang(lang = getLang()) {
  if (lang === 'ko') {
    const { ROWS } = await import('./i18n-ko-rows');
    koMore = translator(KO, ROWS, { word: (x) => { const k = tr(Object.hasOwn(UNITS, x) ? UNITS[x as UnitType].name : x); return k === x ? undefined : k; } });
    return;
  }
  if (lang !== 'ru' && lang !== 'zh') return;
  const m = lang === 'ru' ? await import('./i18n-ru') : await import('./i18n-zh');
  const p = pack = { lang, tr: (x: string) => x, country: m.COUNTRY, region: m.REGION, sea: m.SEA };
  p.tr = translator(m.WORDS, m.ROWS, { list: lang === 'zh' ? '、' : ', ', word: (x) => {
    const unit = Object.hasOwn(UNITS, x) ? UNITS[x as UnitType].name : undefined;
    if (unit) return m.WORDS[unit];
    if (!/ — /.test(x) && !Object.hasOwn(m.COUNTRY, x) && !Object.hasOwn(m.SEA, x.replace(/ (\d+|[IVXL]+)$/, '')) && !seaIn(x, lang)) return undefined;
    const place = placeName(x, lang);
    return place === x ? undefined : place;
  } });
}
/** English and Korean side by side; the other languages translate the English. */
export const L = (en: string, ko: string) => (getLang() === 'ko' ? ko : t(en));
/** Switching reloads the page: every screen is redrawn in the new language and the game reconnects. */
export function setLang(l: Lang) {
  localStorage.setItem(KEY, l);
  location.reload();
}
export function useLang(): Lang {
  const [l] = useState(getLang);
  return l;
}

// ---------- place names ----------
const COUNTRY: Record<string, string> = {
  Fiji: '피지', Tanzania: '탄자니아', 'W. Sahara': '서사하라', Canada: '캐나다', USA: '미국', Kazakhstan: '카자흐스탄', Uzbekistan: '우즈베키스탄',
  'Papua New Guinea': '파푸아뉴기니', Indonesia: '인도네시아', Argentina: '아르헨티나', Chile: '칠레', 'DR Congo': '콩고민주공화국', Somalia: '소말리아',
  Kenya: '케냐', Sudan: '수단', Chad: '차드', Haiti: '아이티', 'Dominican Rep.': '도미니카공화국', Russia: '러시아', Bahamas: '바하마', Falklands: '포클랜드',
  Norway: '노르웨이', Greenland: '그린란드', Kerguelen: '케르겔렌', 'East Timor': '동티모르', 'South Africa': '남아공', Lesotho: '레소토', Mexico: '멕시코',
  Uruguay: '우루과이', Brazil: '브라질', Bolivia: '볼리비아', Peru: '페루', Colombia: '콜롬비아', Panama: '파나마', 'Costa Rica': '코스타리카',
  Nicaragua: '니카라과', Honduras: '온두라스', 'El Salvador': '엘살바도르', Guatemala: '과테말라', Belize: '벨리즈', Venezuela: '베네수엘라',
  Guyana: '가이아나', Suriname: '수리남', France: '프랑스', Ecuador: '에콰도르', 'Puerto Rico': '푸에르토리코', Jamaica: '자메이카', Cuba: '쿠바',
  Zimbabwe: '짐바브웨', Botswana: '보츠와나', Namibia: '나미비아', Senegal: '세네갈', Mali: '말리', Mauritania: '모리타니', Benin: '베냉', Niger: '니제르',
  Nigeria: '나이지리아', Cameroon: '카메룬', Togo: '토고', Ghana: '가나', 'Ivory Coast': '코트디부아르', Guinea: '기니', 'Guinea-Bissau': '기니비사우',
  Liberia: '라이베리아', 'Sierra Leone': '시에라리온', 'Burkina Faso': '부르키나파소', 'C. African Rep.': '중앙아프리카', Congo: '콩고', Gabon: '가봉',
  'Eq. Guinea': '적도기니', Zambia: '잠비아', Malawi: '말라위', Mozambique: '모잠비크', eSwatini: '에스와티니', Angola: '앙골라', Burundi: '부룬디',
  Israel: '이스라엘', Lebanon: '레바논', Madagascar: '마다가스카르', Gambia: '감비아', Tunisia: '튀니지', Algeria: '알제리', Jordan: '요르단',
  'United Arab Emirates': '아랍에미리트', Qatar: '카타르', Kuwait: '쿠웨이트', Iraq: '이라크', Oman: '오만', Cambodia: '캄보디아', Thailand: '태국',
  Laos: '라오스', Myanmar: '미얀마', Vietnam: '베트남', 'North Korea': '북한', 'South Korea': '한국', Mongolia: '몽골', India: '인도', Bangladesh: '방글라데시',
  Bhutan: '부탄', Nepal: '네팔', Pakistan: '파키스탄', Afghanistan: '아프가니스탄', Tajikistan: '타지키스탄', Kyrgyzstan: '키르기스스탄',
  Turkmenistan: '투르크메니스탄', Iran: '이란', Syria: '시리아', Armenia: '아르메니아', Sweden: '스웨덴', Belarus: '벨라루스', Ukraine: '우크라이나',
  Poland: '폴란드', Austria: '오스트리아', Hungary: '헝가리', Moldova: '몰도바', Romania: '루마니아', Lithuania: '리투아니아', Latvia: '라트비아',
  Estonia: '에스토니아', Germany: '독일', Bulgaria: '불가리아', Greece: '그리스', Turkey: '튀르키예', Albania: '알바니아', Croatia: '크로아티아',
  Switzerland: '스위스', Belgium: '벨기에', Netherlands: '네덜란드', Portugal: '포르투갈', Spain: '스페인', Ireland: '아일랜드', 'New Caledonia': '뉴칼레도니아',
  'Solomon Is.': '솔로몬 제도', 'New Zealand': '뉴질랜드', Australia: '호주', 'Sri Lanka': '스리랑카', China: '중국', Taiwan: '대만', Italy: '이탈리아',
  Denmark: '덴마크', UK: '영국', Iceland: '아이슬란드', Azerbaijan: '아제르바이잔', Georgia: '조지아', Philippines: '필리핀', Malaysia: '말레이시아',
  Brunei: '브루나이', Slovenia: '슬로베니아', Finland: '핀란드', Slovakia: '슬로바키아', Czechia: '체코', Eritrea: '에리트레아', Japan: '일본',
  Paraguay: '파라과이', Yemen: '예멘', 'Saudi Arabia': '사우디아라비아', Morocco: '모로코', Egypt: '이집트', Libya: '리비아', Ethiopia: '에티오피아',
  Djibouti: '지부티', Somaliland: '소말릴란드', Uganda: '우간다', Rwanda: '르완다', Bosnia: '보스니아', Macedonia: '북마케도니아', Serbia: '세르비아',
  Montenegro: '몬테네그로', Kosovo: '코소보', 'South Sudan': '남수단',
};
const REGION: Record<string, string> = {
  North: '북부', South: '남부', East: '동부', West: '서부', Central: '중부',
  Northeast: '북동부', Northwest: '북서부', Southeast: '남동부', Southwest: '남서부',
};
const SEA: Record<string, string> = {
  'Arctic Ocean': '북극해', 'North Pacific': '북태평양', 'Gulf of Alaska': '알래스카만', 'Hudson Bay': '허드슨만', 'North Atlantic': '북대서양',
  'North Sea': '북해', 'Bering Sea': '베링해', 'East Sea': '동해', 'Sea of Okhotsk': '오호츠크해', Mediterranean: '지중해', 'Red Sea': '홍해',
  'Arabian Sea': '아라비아해', 'Bay of Bengal': '벵골만', 'South China Sea': '남중국해', Caribbean: '카리브해', 'Indian Ocean': '인도양',
  'South Pacific': '남태평양', 'South Atlantic': '남대서양', 'Coral Sea': '산호해', 'Southern Ocean': '남극해', 'Tasman Sea': '태즈먼해',
  'Caspian Sea': '카스피해', 'Baltic Sea': '발트해', 'Gulf of Mexico': '멕시코만', 'Yellow Sea': '서해',
};

/** A tile name split for display: the country (or sea) and the part of it. */
export function placeParts(name: string, lang = getLang()): { main: string; sub?: string } {
  const [country, part] = name.split(' — ');
  if (lang === 'en') return { main: country, sub: part };
  const named = part && partIn(part, lang), water = seaIn(country, lang);
  const names = lang === 'ko' ? { country: COUNTRY, region: REGION, sea: SEA } : pack?.lang === lang ? pack : null;
  if (!names) return { main: water ?? country, sub: named ?? part };
  if (water) return { main: water, sub: named };
  if (named) return { main: names.sea[country] ?? names.country[country] ?? country, sub: named };
  // names from before the regions had their own (old saved news): "West 2", "Indian Ocean VII"
  const sea = name.match(/^(.*?)(?: (\d+|[IVXL]+))?$/);
  if (sea && names.sea[sea[1]]) return { main: names.sea[sea[1]] + (sea[2] ? ' ' + sea[2] : '') };
  let sub: string | undefined;
  if (part) { const m = part.match(/^(\w+)(?: (\d+))?$/); sub = m && names.region[m[1]] ? names.region[m[1]] + (m[2] ? ' ' + m[2] : '') : part; }
  return { main: names.country[country] ?? country, sub };
}
export function placeName(name: string, lang = getLang()) {
  const { main, sub } = placeParts(name, lang);
  return !sub ? main : lang === 'en' ? `${main} — ${sub}` : `${main}${lang === 'ru' ? ',' : ''} ${sub}`;
}

// ---------- on-screen translation ----------
const SIZE_KO: Record<string, string> = { Small: '소형', Medium: '중형', Large: '대형', Huge: '초대형' };
const COURT_KO: Record<string, string> = { 'maritime boundary': '해양 경계 획정', 'unlawful occupation': '불법 점령', 'treaty violation': '조약 위반', espionage: '간첩 행위' };
const PATTERNS: [RegExp, (...m: string[]) => string][] = [
  [/^(?:(\[T\d+\]) )?⚖ (.+) brought a case against (.+) at the International Court: (.+?)(?: over (.+))?\. The judges rule next turn\.$/, (_, tt, a, b, k, w) => `${tt ? tt + ' ' : ''}⚖ ${a}이(가) ${b}을(를) 국제사법재판소에 제소: ${COURT_KO[k] ?? k}${w ? ` (${placeName(w)})` : ''}. 다음 턴에 판결해요.`],
  [/^⚖ (.+) is taking you to the International Court \((.+?)(?: over (.+))?\)\. Accept or refuse the court's jurisdiction\.$/, (_, a, k, w) => `⚖ ${a}이(가) 우리를 국제사법재판소에 제소했어요 (${COURT_KO[k] ?? k}${w ? `, ${placeName(w)}` : ''}). 외교통상 탭에서 관할권을 수락하거나 거부하세요.`],
  [/^(?:(\[T\d+\]) )?⚖ (.+) accepts the court's jurisdiction in the case brought by (.+)\.$/, (_, tt, a, b) => `${tt ? tt + ' ' : ''}⚖ ${a}, ${b}이(가) 제기한 소송의 재판 관할권 수락.`],
  [/^(?:(\[T\d+\]) )?⚖ (.+) refuses to recognise the court in the case brought by (.+)\. The judges will hear it anyway\.$/, (_, tt, a, b) => `${tt ? tt + ' ' : ''}⚖ ${a}, ${b}이(가) 제기한 소송의 관할권 거부. 재판은 그대로 열려요.`],
  [/^(?:(\[T\d+\]) )?⚖ The International Court ruled (\d+)–(\d+) for (.+) in (.+) v\. (.+)\.$/, (_, tt, x, y, w, a, b) => `${tt ? tt + ' ' : ''}⚖ 국제사법재판소, ${a} 대 ${b} 사건에서 ${x}대 ${y}로 ${w} 승소 판결.`],
  [/^⚖ Ruling: (.+) wins (.+) v\. (.+) \((\d+)–(\d+)\)\.$/, (_, w, a, b, x, y) => `⚖ 판결: ${a} 대 ${b} 사건, ${w} 승소 (${x}대 ${y}).`],
  [/^⚖ The court ruled against you\. .+ You have until turn (\d+) to comply\.$/, (_, n) => `⚖ 패소했어요. ${n}턴까지 판결을 이행하지 않으면 불복으로 간주돼요.`],
  [/^(?:(\[T\d+\]) )?⚖ (.+) complied with the court's ruling in favour of (.+)\.$/, (_, tt, a, b) => `${tt ? tt + ' ' : ''}⚖ ${a}, ${b} 승소 판결 이행.`],
  [/^(?:(\[T\d+\]) )?⚖ (.+) defied the International Court's ruling in favour of (.+)\. Nations around the world condemn it\.$/, (_, tt, a, b) => `${tt ? tt + ' ' : ''}⚖ ${a}, ${b} 승소 판결에 불복. 세계 각국이 규탄했어요.`],
  [/^⚖ (.+) defied the International Court\.$/, (_, a) => `⚖ ${a}, 국제사법재판소 판결에 불복.`],
  [/^(?:(\[T\d+\]) )?⚖ The International Court dismissed the case of (.+) v\. (.+): there is nothing left to decide\.$/, (_, tt, a, b) => `${tt ? tt + ' ' : ''}⚖ 국제사법재판소, ${a} 대 ${b} 사건 각하: 더 이상 다툴 쟁점이 없어요.`],
  [/^Next round in (\d+)s$/, (_, n) => `다음 라운드까지 ${n}초`],
  [/^(.+)'s fleet offshore joins in: (.+)\.$/, (_, n, w) => `${n}의 앞바다 함대가 합류: ${w.replace(/(\d+) battleships? for shore bombardment/, '전함 $1척 함포 사격').replace(/(\d+) carrier aircraft/, '함재기 $1대').replace(' and ', ', ')}`],
  [/^R(\d+): barrage from (\S+) — (\d+) units? caught in the blast, (\d+) lost strength$/, (_, r, u, n, h) => `R${r}: ${u} 포격 — 폭발 범위에 ${n}개 유닛, ${h}개 전력 손실`],
  [/^R(\d+): barrage from (\S+) — fell on empty ground$/, (_, r, u) => `R${r}: ${u} 포격 — 빈 땅에 떨어짐`],
  [/^R(\d+): (fighter|bomber) (\S+) strikes (\w+) (\S+)(?: and (\d+) more nearby)? — (?:(\d+) hit|missed)$/, (_, r, a, id, ty, tid, more, hit) => `R${r}: ${a === 'bomber' ? '폭격기' : '전투기'} ${id}가 ${tr(ty.charAt(0).toUpperCase() + ty.slice(1))} ${tid}${more ? ` 외 주변 ${more}개` : ''} 공습 — ${hit ? `${hit}개 명중` : '빗나감'}`],
  [/^(\d)\/4 marks of financial hegemony, kept (\d+)\/(\d+) turns$/, (_, m, x, y) => `금융 패권 조건 ${m}/4 · ${x}/${y}턴 유지`],
  [/^⚠ (.+) has reached a (.+): it wins if it keeps it for (\d+) turns\.$/, (_, n, v, t) => `⚠ ${n}이(가) ${tr(v)}에 도달했어요: ${t}턴을 지키면 승리해요.`],
  [/^🛑 (.+) no longer meets the (.+): its count starts again\.$/, (_, n, v) => `🛑 ${n}: ${tr(v)} 조건이 깨졌어요. 카운트는 처음부터 다시예요.`],
  [/^⚠ (.+): (.+) — (\d+) turns to stop it\.$/, (_, n, v, t) => `⚠ ${n}: ${tr(v)} — 막을 시간 ${t}턴`],
  [/^Battles (\d+)\/(\d+) · won (\d+)% \(needs (\d+)%\) · strongest military (.)$/, (_, a, b, r, n, ok) => `전투 ${a}/${b} · 승률 ${r}% (${n}% 필요) · 군사력 1위 ${ok}`],
  [/^Culture (\d+)\/(\d+), and ([\d.]+)× any other nation \((\d+)\)$/, (_, a, b, k, r) => `문화 ${a}/${b}, 그리고 다른 나라의 ${k}배 (최고 ${r})`],
  [/^\s*· (\d+)\/(\d+) · labs (\d+)\/(\d+)$/, (_, a, b, x, y) => ` · ${a}/${b} · 연구실 ${x}/${y}`],
  [/^turn (\d+)$/, (_, n) => `${n}턴째`],
  [/^All (\d+) laboratories are busy$/, (_, n) => `연구실 ${n}곳이 모두 사용 중이에요`],
  [/^🔬 (.+) began researching (.+)\.$/, (_, n, t) => `🔬 ${n}이(가) ${tr(t)} 연구를 시작했어요.`],
  [/^🔬 (.+) completed (.+) after (\d+) turns? of research\.$/, (_, n, t, k) => `🔬 ${n}이(가) ${k}턴 연구 끝에 ${tr(t)}을(를) 완성했어요.`],
  [/^🔬 Breakthrough: (.+) is ready\.$/, (_, t) => `🔬 연구 성공: ${tr(t)} 완성!`],
  [/^(\d+)\/(\d+) of your resolutions passed · (\d+)\/(\d+) conditions$/, (_, a, b, x, y) => `내 결의안 통과 ${a}/${b} · 조건 ${x}/${y}`],
  [/^Founded on turn (\d+)$/, (_, t) => `${t}턴에 창설`],
  [/^🏛 The Security Council is founded\. Permanent members: (.+)\.$/, (_, m) => `🏛 안전보장이사회 창설. 상임이사국: ${m}.`],
  [/^🏛 Security Council founded: (.+)\.$/, (_, m) => `🏛 안보리 창설: ${m}.`],
  [/^🏛 (.+) lost its permanent seat on the Security Council\.$/, (_, n) => `🏛 ${n}이(가) 안보리 상임이사국 자리를 잃었어요.`],
  [/^🏛 (.+) was vetoed by (.+)\.$/, (_, w, n) => `🏛 ${w.replace(/^(.+?)( \(.+\))?$/, (_x: string, k: string, who = '') => tr(k) + who)} — ${n}의 거부권 행사로 부결.`],
  [/^(\d+)\/(\d+) of (\d+) technologies · geostationary orbit (.)$/, (_, a, b, n, g) => `기술 ${a}/${b} (전체 ${n}) · 정지궤도 ${g}`],
  [/^🗳 (.+) is back in office\.$/, (_, a) => `🗳 ${a}이(가) 다시 정권을 잡았어요.`],
  [/^🗳 (.+): the government lost the election \((\d+)%\)\. The (\w+) opposition takes power\.$/, (_, a, n, p) => `🗳 ${a}: 정부가 선거에서 패배했어요(${n}%). ${({ left: '진보', centre: '중도', right: '보수' } as Record<string, string>)[p] ?? p} 야당이 집권해요.`],
  [/^🗳 (.+): the (\w+) government was (declared re-elected|re-elected) \((\d+)%\)\.$/, (_, a, p, d, n) => `🗳 ${a}: ${({ left: '진보', centre: '중도', right: '보수' } as Record<string, string>)[p] ?? p} 정부가 ${d === 're-elected' ? '재선됐어요' : '재선을 선언했어요'} (${n}%).`],
  [/^📯 (.+) ordered a general mobilisation\.$/, (_, a) => `📯 ${a}이(가) 총동원령을 내렸어요.`],
  [/^(.+) stood down its mobilisation\.$/, (_, a) => `${a}이(가) 동원령을 해제했어요.`],
  [/^(.+) set its borders to (\w+) immigration\.$/, (_, a, p) => `${a}이(가) 이민 정책을 '${p === 'open' ? '개방' : p === 'closed' ? '폐쇄' : '관리'}'로 바꿨어요.`],
  [/^🚢 (.+) (raised|cut) its tariff on (.+) to (\d+)%\.$/, (_, a, d, b, n) => `🚢 ${a}이(가) ${b}에 대한 관세를 ${n}%로 ${d === 'raised' ? '올렸어요' : '내렸어요'}.`],
  [/^🕵 (.+) uncovered our operation while it was being prepared \((.+)\)\.$/, (_, a, o) => `🕵 ${a}이(가) 우리가 준비하던 작전을 알아냈어요(${tr(o.charAt(0).toUpperCase() + o.slice(1))}).`],
  [/^🕵 We uncovered an operation of (.+) before it began \((.+)\)\.$/, (_, a, o) => `🕵 ${a}의 작전을 시작 전에 알아냈어요(${tr(o.charAt(0).toUpperCase() + o.slice(1))}).`],
  [/^🕵 (.+) caught (.+) (spying|behind a cyber attack) \((.+)\)\.$/, (_, a, b, k, o) => `🕵 ${a}이(가) ${b}의 ${k === 'spying' ? '첩보 활동' : '사이버 공격'}을 적발했어요(${tr(o.charAt(0).toUpperCase() + o.slice(1))}).`],
  [/^💻 (.+) was hit by a cyber attack \((.+)\)\. Nobody claimed it\.$/, (_, a, o) => `💻 ${a}이(가) 사이버 공격을 받았어요(${tr(o.charAt(0).toUpperCase() + o.slice(1))}). 배후는 밝혀지지 않았어요.`],
  [/^🛡 (.+) strengthened its cyber defence \(level (\d)\)\.$/, (_, a, n) => `🛡 ${a}이(가) 사이버 방어를 강화했어요(${n}단계).`],
  [/^🔌 (.+) ran out of energy: (\d+)% of demand unmet\. Factories stand still\.$/, (_, a, n) => `🔌 ${a} 에너지 부족: 수요의 ${n}%를 못 채웠어요. 공장이 멈췄어요.`],
  [/^(🏭|🌬|⚛) (.+) built a (thermal plant|solar & wind farm|nuclear plant)\.$/, (_, i, a, k) => `${i} ${a}이(가) ${tr(k.charAt(0).toUpperCase() + k.slice(1))}를 지었어요.`],
  [/^💥 An explosion wrecked (an oil well|a mine) in (.+)\.$/, (_, k, t) => `💥 ${placeName(t)}에서 폭발로 ${k === 'a mine' ? '광산' : '유정'}이 파괴됐어요.`],
  [/^(🛢|📉|🌋|💡|⛺|☀) (Oil shock|Financial crisis|Earthquake|Scientific breakthrough|Refugee crisis|Drought): (.+)\.$/, (_, i, k, w) => `${i} ${tr(k)}: ${w === 'the world' ? '전 세계' : w}.`],
  [/^Radar · (\d+) km · 360°$/, (_, k) => `레이더 · ${k} km · 360°`],
  [/^Radar · (\d+) km · 360° sweep$/, (_, k) => `레이더 · ${k} km · 360° 회전 수색`],
  [/^Radar · (\d+) km · (\d+)° facing (\d+)°$/, (_, k, a, f) => `레이더 · ${k} km · ${a}° · 방향 ${f}°`],
  [/^Turn the beam all the way round: every direction, at (\d+)% detection\.$/, (_, p) => `빔을 계속 돌려요: 모든 방향을 보지만 탐지율은 ${p}%.`],
  [/^The dish turns: every direction is covered, at (\d+)% of the tracking detection\.$/, (_, p) => `안테나가 돌아요: 모든 방향을 감시하지만 탐지율은 추적 모드의 ${p}%예요.`],
  [/^📜 (.+) proposes an? (.+) with (.+)\. Read and sign it in the Foreign Affairs tab\.$/, (_, a, k, w) => `📜 ${a}이(가) ${w} 사이의 ${tr(k)}을(를) 제안했어요. 외교통상 탭에서 읽고 서명하세요.`],
  [/^📜 Signed: (.+) between (.+), in force until turn (\d+)\.$/, (_, k, w, n) => `📜 서명 완료: ${w}의 ${tr(k)}, ${n}턴까지 발효.`],
  [/^📜 (.+) signed an? (.+) \(until turn (\d+)\)\.$/, (_, w, k, n) => `📜 ${w}이(가) ${tr(k)}에 서명했어요(${n}턴까지).`],
  [/^📜 (.+) declined the (.+)\.$/, (_, a, k) => `📜 ${a}이(가) ${tr(k)}을(를) 거절했어요.`],
  [/^📜 (.+) renounced the (.+) with (.+)\.$/, (_, a, k, w) => `📜 ${a}이(가) ${w}와(과)의 ${tr(k)}을(를) 파기했어요.`],
  [/^📜 (.+) renounced the (.+)\.$/, (_, a, k) => `📜 ${a}이(가) ${tr(k)}을(를) 파기했어요.`],
  [/^📜 The (.+) between (.+) has expired\. Sign a new one to renew it\.$/, (_, k, w) => `📜 ${w}의 ${tr(k)}이(가) 만료됐어요. 새로 서명하면 갱신돼요.`],
  [/^🛡 Your ally (.+) was attacked by (.+)\.$/, (_, a, b) => `🛡 동맹국 ${a}이(가) ${b}의 공격을 받았어요.`],
  [/^You have a treaty with (.+) — renounce it in the Foreign Affairs tab before attacking$/, (_, a) => `${a}와(과) 조약을 맺고 있어요. 공격하려면 먼저 외교통상 탭에서 파기하세요`],
  [/^(.+) attacked our ally (.+)\. We stand with our ally\.$/, (_, a, b) => `${a}이(가) 우리 동맹국 ${b}을(를) 공격했다. 우리는 동맹과 함께한다.`],
  [/^In force until turn (\d+)$/, (_, n) => `${n}턴까지 발효`],
  [/^Renounced by (.+)$/, (_, a) => `${a}이(가) 파기`],
  [/^Declined by (.+)$/, (_, a) => `${a}이(가) 거절`],
  [/^Drafted by (.+) on turn (\d+)\.$/, (_, a, n) => `${n}턴에 ${a}이(가) 작성.`],
  [/^ ?· turn (\d+)$/, (_, n) => ` · ${n}턴`],
  [/^Other nations' treaties \((\d+)\)$/, (_, n) => `다른 나라들의 조약 (${n})`],
  [/^At most (\d+) nations$/, (_, n) => `최대 ${n}개국`],
  [/^(\d+) aircraft cannot land here and will be lost at the end of the turn\. In the regroup step, move them to your own land \(or a carrier\)\.$/, (_, n) => `항공기 ${n}대가 여기에 착륙할 수 없어 턴이 끝나면 잃어요. 재정비 단계에 내 땅(또는 항공모함)으로 옮기세요.`],
  [/^✈ (\d+) fighters? on alert here: scramble against detected enemy aircraft within (\d+) km\.$/, (_, n, km) => `✈ 전투기 ${n}대 대기 중: 탐지된 적기가 ${km}km 안에 오면 출격해요.`],
  [/^([\d.]+) money owed for combat supplies: taken from next turn's income\.$/, (_, n) => `전투 보급 미납 자금 ${n}: 다음 턴 수입에서 차감돼요.`],
  [/^Last turn's fighting \((\d+) units\): (.*)$/, (_, n, r) => `지난 턴 전투(유닛 ${n}): ${r.replace(/grain/g, '곡물').replace(/iron/g, '철').replace(/oil/g, '석유').replace(/money/g, '자금')}`],
  [/^Combat supplies for (\d+) units? that fought: (.*)$/, (_, n, r) => `싸운 유닛 ${n}개의 전투 보급: ${r.replace(/grain/g, '곡물').replace(/iron/g, '철').replace(/oil/g, '석유').replace(/money to cover what was missing/, '자금(부족분 대체)').replace(/taken from next turn's income/, '다음 턴 수입에서 차감')}`],
  [/^at ([\d.]+)%\/yr · pays ([\d.]+)\/turn for ([\d.]+) years$/, (_, r, c, n) => `연 ${r}% · ${n}년간 매 턴 이자 ${c}`],
  [/^([\d.-]+)%\/yr$/, (_, r) => `연 ${r}%`],
  [/^ ?· prices ×([\d.]+)$/, (_, r) => ` · 물가 ×${r}`],
  [/^([+-][\d.]+)%p$/, (_, r) => `${r}%p`],
  [/^active ([\d.]+)$/, (_, r) => `진행 중 ${r}`], [/^(.+) \(yours\)$/, (_, n) => `${n} (우리나라)`],
  [/^The central bank can buy at most ([\d.-]+) this turn \(half a quarter's output\)$/, (_, n) => `이번 턴 중앙은행 매입 한도는 ${n}이에요(분기 생산의 절반).`],
  [/^([\d.]+) at ([\d.]+)% · due turn (\d+)$/, (_, a, r, d) => `${a} · 금리 ${r}% · ${d}턴 만기`],
  [/^Buy \(([\d.]+)\)$/, (_, n) => `매수 (${n})`], [/^Sell \(([\d.]+)\)$/, (_, n) => `매도 (${n})`],
  [/^\+([\d.]+)\/turn$/, (_, n) => `+${n}/턴`], [/^· interest ([\d.]+)\/turn$/, (_, n) => `· 이자 ${n}/턴`],
  [/^Next session: turn (\d+)\. The Assembly meets every (\d+) turns \(twice a year\)\.$/, (_, t, n) => `다음 회기: ${t}턴. 세계 총회는 ${n}턴마다(1년에 두 번) 열려요.`],
  [/^([\d.]+) for · ([\d.]+) against$/, (_, y, n) => `찬성 ${y} · 반대 ${n}`],
  [/^Tabled by (.+)\.$/, (_, n) => `${n} 발의.`],
  [/^Lasts (\d+) turns?\.$/, (_, n) => `${n}턴 동안 유지돼요.`],
  [/^until turn (\d+)$/, (_, n) => `${n}턴까지`],
  [/^(.+): (yes|no|abstain|not voted yet) \(([\d.]+) votes\)$/, (_, n, v, w) => `${n}: ${({ yes: '찬성', no: '반대', abstain: '기권', 'not voted yet': '아직 투표 안 함' } as Record<string, string>)[v]} (${w}표)`],
  [/^Culture \+(\d+)\/turn · tourism \+([\d.]+)$/, (_, c, t) => `문화 +${c}/턴 · 관광 +${t}`],
  [/^(Novel|Symphony|Painting|Landmark|Film|Digital work) No\. (\d+)$/, (_, k, n) => `${({ Novel: '소설', Symphony: '교향곡', Painting: '회화', Landmark: '랜드마크', Film: '영화', 'Digital work': '디지털 작품' } as Record<string, string>)[k]} ${n}번`],
  [/^🏛 Resolution adopted: (.+?)(?: \((.+)\))?\. (.+)$/, (_, n, t, d) => `🏛 결의 채택: ${KO[n] ?? n}${t ? ` (${t})` : ''}. ${KO[d] ?? d}`],
  [/^🦠 An epidemic broke out in (.+)\.$/, (_, n) => `🦠 ${n}에서 전염병이 발생했어요.`],
  [/^🦠 The epidemic reached (.+)\.$/, (_, n) => `🦠 전염병이 ${n}까지 퍼졌어요.`],
  [/^A climate disaster struck (.+): harvests lost and people shaken\.$/, (_, n) => `${n}에 기후 재난: 수확을 잃고 민심이 흔들렸어요.`],
  [/^(.+) broke the Olympic truce\.$/, (_, n) => `${n}이(가) 올림픽 휴전을 깼어요.`],
  [/^🏛 (.+) broke the Non-Proliferation Treaty: it is under sanctions for 8 turns\.$/, (_, n) => `🏛 ${n}이(가) 핵확산금지조약을 어겨 8턴간 제재를 받아요.`],
  [/^(.+) was removed by the host\.$/, (_, n) => `방장이 ${n} 님을 내보냈어요.`],
  [/^Round (\d+) \/ (\d+)$/, (_, a, b) => `라운드 ${a} / ${b}`],
  [/^Ended after round (\d+)$/, (_, a) => `${a}라운드에 끝났어요`],
  [/^Requires (.+)$/, (_, n) => `${KO[n.replace(/\b\w/g, (x: string) => x.toUpperCase())] ?? n} 연구가 필요해요`],
  [/^Upkeep of ([\d.]+) paid\.$/, (_, n) => `유지비 ${n} 납부 완료.`],
  [/^Upkeep is ([\d.]+) money but you have ([\d.]+)\. Tap a territory, select units and Disband until you can pay\.$/, (_, d, h) => `유지비는 자금 ${d}인데 ${h}밖에 없어요. 영토를 눌러 유닛을 고르고, 낼 수 있을 때까지 해산하세요.`],
  [/^Due: ([\d.]+) money \(you have ([\d.]+)\)\. Select units on the map and disband them until you can pay\.$/, (_, d, h) => `납부액: 자금 ${d} (보유 ${h}). 지도에서 유닛을 골라 낼 수 있을 때까지 해산하세요.`],
  [/^Upkeep due: ([\d.]+) money, you have ([\d.]+)\. Disband units until you can pay\.$/, (_, d, h) => `유지비 ${d} 납부 필요, 보유 ${h}. 낼 수 있을 때까지 유닛을 해산하세요.`],
  [/^· ([\d.]+) per tonne$/, (_, n) => `· 톤당 ${n}`], [/^In default: no lending until turn (\d+)\.$/, (_, n) => `국가 부도 상태: ${n}턴까지 돈을 빌릴 수 없어요.`],
  [/^needs (.+)$/, (_, l) => '필요: ' + l.split(', ').map((x: string) => KO[x] ?? x).join(', ')],
  [/^· (\d+)\/(\d+) · (\d+) this turn$/, (_, a, b, c) => `· ${a}/${b} · 이번 턴 ${c}개`],
  [/^Research (.+) first$/, (_, l) => l.split(' and ').map((x: string) => KO[x] ?? x).join(', ') + '을(를) 먼저 연구하세요'],
  [/^Turn (\d+)$/, (_, n) => `${n}턴`],
  [/^Capital of (.+)$/, (_, n) => `${n}의 수도`],
  [/^(.+): (\d+) cit(?:y|ies)$/, (_, n, k) => `${n}: 도시 ${k}개`],
  [/^(\d+) cit(?:y|ies) max$/, (_, k) => `최대 도시 ${k}개`],
  [/^(Small|Medium|Large|Huge) · (\d+) cit(?:y|ies) max$/, (_, z, k) => `${SIZE_KO[z]} · 최대 도시 ${k}개`],
  [/^City \(#(\d+)\)$/, (_, k) => `도시 (#${k})`],
  [/^need \+(\d+)$/, (_, k) => `+${k} 필요`],
  [/^(\d+) mountain borders?$/, (_, k) => `산맥 경계 ${k}`],
  [/^(.+) is placing cities…$/, (_, n) => `${n}이(가) 도시를 놓는 중…`],
  [/^Click your city tile \(sea units: adjacent sea\) to place (.+)\.$/, (_, u) => `도시가 있는 영토를 눌러 ${tr(u)}을(를) 배치하세요 (해군: 인접한 바다).`],
  [/^(.+) is moving…$/, (_, n) => `${n}이(가) 이동 중…`],
  [/^Click a target tile \(range (\d+)\)\. Click elsewhere to cancel\.$/, (_, r) => `목표 영토를 누르세요 (사거리 ${r}). 다른 곳을 누르면 취소.`],
  [/^☢ ICBM exchange — (responding|steering): (.+)$/, (_, k, n) => `☢ ICBM 교전 — ${k === 'responding' ? '대응' : '조종'}: ${n}`],
  [/^(\d+)\/(\d+) ready$/, (_, a, b) => `${a}/${b} 준비`],
  [/^Disband (\d+) units\.$/, (_, n) => `유닛 ${n}개를 해산해요.`],
  [/^Waiting for (.+) to answer…$/, (_, n) => `${n}의 답을 기다리는 중…`],
  [/^No agreement in time in (.+)\. The battle begins\.$/, (_, b) => `${tr(b)}에서 제때 합의하지 못했어요. 전투가 시작됩니다.`],
  [/^(.+) refuses peace in (.+)\. The battle begins\.$/, (_, a, b) => `${a}이(가) ${tr(b)}에서 평화를 거절했어요. 전투가 시작됩니다.`],
  [/^(\d+) units? selected$/, (_, n) => `유닛 ${n}개 선택됨`], [/^(\d+) selected units$/, (_, n) => `선택한 유닛 ${n}개`],
  [/^Your units \((\d+)\)$/, (_, n) => `내 유닛 (${n})`],
  [/^· each adds \+([\d.]+)\/turn$/, (_, n) => `· 하나당 턴마다 +${n}`],
  [/^(\d+) units? could face their threats? better$/, (_, n) => `유닛 ${n}개를 더 유리하게 배치할 수 있어요`],
  [/^\(AI · (.+)\)$/, (_, x) => `(AI · ${tr(x)})`], [/^(.+) joined\.$/, (_, n) => `${n} 님이 들어왔어요.`],
  [/^Airbases (\d+) · radars (\d+) · SAM (\d+) · AAA (\d+)$/, (_, a, b, c, d) => `공군기지 ${a} · 레이더 ${b} · 지대공 미사일 ${c} · 대공포 ${d}`], [/^airbases (\d+)$/, (_, n) => `공군기지 ${n}`],
  [/^(\d+) km, (\d+)° sector$/, (_, k, a) => `${k} km, ${a}° 구역`],
  [/^missile hit chance (\d+)%(, reaches adjacent tiles)?$/, (_, n, x) => `미사일 명중률 ${n}%${x ? ', 인접 영토까지 닿음' : ''}`],
  [/^air-to-air (?:(\+\d+)|baseline), intercept range (\d+) km$/, (_, n, k) => `공대공 ${n ?? '기본'}, 요격 거리 ${k} km`],
  [/^enemy detection and missiles (.+)$/, (_, n) => `적 탐지·미사일 ${n}`], [/^detection (.+) \(bombers; half for mixed flights\)$/, (_, n) => `피탐지 ${n} (폭격기, 섞인 편대는 절반)`],
  [/^([\d.]+) (money|grain|iron|oil|uranium)(?: — you are ([\d.]+) short)?$/, (_, n, r, x) => `${tr(r)} ${n}${x ? ` — ${x} 부족` : ''}`],
  [/^Policy rate \+ spread (.+)$/, (_, n) => `기준금리 + 가산금리 ${n}`], [/^World oil price per barrel \(base (.+)\)$/, (_, n) => `국제 유가, 배럴당 (기준 ${n})`],
  [/^Research: (.+)$/, (_, n) => `연구: ${tr(n)}`],
  [/^(.+) refused peace\. The battle begins!$/, (_, n) => `${n}이(가) 평화를 거절했어요. 전투 시작!`],
  [/^· (\d+)\/(\d+) placed$/, (_, a, b) => `· ${b}칸 중 ${a} 사용`],
  // battle log: unit types by name instead of their code
  [/^R(\d+): (\w+) \w+ joins the (attack|defence) in support$/, (_, r, u, x) => `R${r}: ${unitKo(u)} 지원 합류 (${x === 'attack' ? '공격' : '방어'} 측)`],
  [/^R(\d+): (\w+) \w+ (destroyed|routs|left the field|reached the target)$/, (_, r, u, x) => `R${r}: ${unitKo(u)} ${x === 'destroyed' ? '격파' : x === 'routs' ? '패주' : x === 'reached the target' ? '목표 도달' : '전장 이탈'}`],
  [/^R(\d+): (\w+) \w+ struck a mine$/, (_, r, u) => `R${r}: ${unitKo(u)} 기뢰 접촉`],
  [/^R(\d+): anti-ship missiles from (\w+) at (\w+) — (?:(\d+) of (\d+) went home|all shot down)$/, (_, r, u, v, h, n) => `R${r}: ${unitKo(u)} 대함 미사일 → ${unitKo(v)}, ${h === undefined ? '모두 요격됨' : `${n}발 중 ${h}발 타격`}`],
  [/^R(\d+): cruise missiles from (\w+) — (?:(\d+) strength lost at the target|all shot down)$/, (_, r, u, h) => `R${r}: ${unitKo(u)} 토마호크, ${h === undefined ? '모두 요격됨' : `표적 전력 ${h} 손실`}`],
  [/^R(\d+): (\w+) \w+ shot down by (\w+)$/, (_, r, u, g) => `R${r}: ${unitKo(u)} 격추 (${unitKo(g)})`],
  [/^Battle over: the (attacker|defender) withdrew in good order$/, (_, x) => `전투 종료: ${x === 'attacker' ? '공격' : '방어'} 측이 질서 있게 물러났어요`],
  [/^T(\d+)$/, (_, n) => `${n}턴`],
  // charts and long tips: line by line, "label: value" by its label
  [/^[\s\S]+\n[\s\S]+$/, (all) => all.split('\n').map(tr).join('\n')],
  [/^([A-Z][^:\n]*): (-?[\d.,]+%?(?: \(\d+%\))?)$/, (all, k, v) => (KO[k] ? `${KO[k]}: ${v}` : all)],
];

const unitKo = (type: string) => tr(UNITS[type as UnitType]?.name ?? type);

function tr(text: string): string {
  const hit = KO[text];
  if (hit !== undefined) return hit;
  for (const [re, f] of PATTERNS) { const m = text.match(re); if (m) return f(...m); }
  if (COUNTRY[text.split(' — ')[0]] || SEA[text.split(' — ')[0].replace(/ (\d+|[IVXL]+)$/, '')] || seaIn(text.split(' — ')[0], 'ko')) {
    const p = placeName(text, 'ko');
    if (p !== text) return p;
  }
  return text;
}

export { particles };

/** Translate one piece of on-screen text, keeping its surrounding spaces. */
export function t(text: string): string {
  const lang = getLang();
  if (lang === 'en' || (lang !== 'ko' && pack?.lang !== lang)) return text;
  const m = text.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
  if (!m[2] || !/[A-Za-z]/.test(m[2])) return text;
  let out = lang === 'ko' ? tr(m[2]) : pack!.tr(m[2]);
  if (lang === 'ko' && out === m[2] && koMore) out = koMore(m[2]);
  if (lang === 'ko') out = particles(out);
  return out === m[2] ? text : m[1] + out + m[3];
}

const ATTRS = ['data-tip', 'data-why', 'title', 'aria-label', 'placeholder', 'label'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE']);

function doText(n: Text) {
  const p = n.parentElement;
  if (!p || SKIP.has(p.tagName) || p.closest('[data-notr]')) return;
  const v = n.nodeValue ?? '';
  const out = t(v);
  if (out !== v) n.nodeValue = out;
}
function doEl(el: Element) {
  if (SKIP.has(el.tagName) && el.tagName !== 'INPUT') return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) { const out = t(v); if (out !== v) el.setAttribute(a, out); }
  }
}
function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) { doText(root as Text); return; }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  doEl(root as Element);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) doText(n as Text); else doEl(n as Element);
  }
}

let started = false;
export function startTranslator() {
  const lang = getLang();
  if (started || lang === 'en') return;
  started = true;
  document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : lang;
  walk(document.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target as Text);
      else if (m.type === 'attributes') doEl(m.target as Element);
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  // native confirm/alert dialogs
  const c = window.confirm.bind(window), al = window.alert.bind(window);
  window.confirm = (msg?: string) => c(msg && t(msg));
  window.alert = (msg?: string) => al(msg && t(msg));
}

export function LangToggle({ className = 'small' }: { className?: string }) {
  const l = useLang();
  useEffect(() => { startTranslator(); }, []);
  return (
    <SlabUnder words={LANGS.find(([k]) => k === l)![1]}><select className={'langpick ' + className} data-notr="" aria-label="Language" value={l} onChange={(e) => setLang(e.target.value as Lang)}>
      {LANGS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
    </select></SlabUnder>
  );
}
