// The newspapers (replace the plain log). Every nation has its own press: with a free press a left-leaning
// and a right-leaning paper, with a restricted one a cautious daily and the state gazette, under censorship
// only the state news agency. The same events get different headlines: a paper is kind to a government of
// its own leaning and hard on the other, the state press praises its own government and buries bad news,
// and every paper sees the world from its own country.
import { Translate, scriptOf } from './motion';
import { KEPT } from './revive';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TILES } from '../shared/map';
import type { MissileKind, GameState, NewsItem, Party, Player, SpeechStage, SpeechTheme } from '../shared/types';
import { activeHumans } from '../shared/engine/helpers';
import { relationOf } from '../shared/engine/worldrules';
import { L, getLang, placeName, t as tr, type Lang } from './i18n';
import { useBack } from './back';
import { adFor } from './ads';
import { say, type M } from './guide/say';
import { LINES } from './guide/speeches';
import { PersonButton } from './Safety';
import { SECTION, deskOf, factOf, hash, people, reactionOf, sectionOf, type Section } from './newsText';

type Lean = 'left' | 'right' | 'centre' | 'state';
interface Paper { id: string; nation: string; lean: Lean; en: string; ko: string }

export function papersOf(p: Player): Paper[] {
  const press = p.soc?.press ?? 70, n = p.name;
  const mk = (lean: Lean, en: string, ko: string): Paper => ({ id: `${p.id}.${lean}`, nation: p.id, lean, en, ko });
  if (press >= 60) return [mk('left', `The ${n} Tribune`, `${n} 트리뷴`), mk('right', `The ${n} Herald`, `${n} 헤럴드`)];
  if (press >= 25) return [mk('centre', `${n} Daily`, `${n} 데일리`), mk('state', `${n} Gazette`, `${n} 관보`)];
  return [mk('state', `${n} State News`, `${n} 국영통신`)];
}
const LEAN: Record<Lean, [string, string]> = { left: ['Left-leaning', '진보 성향'], right: ['Right-leaning', '보수 성향'], centre: ['Centrist', '중도'], state: ['State-run', '관영'] };

// ---------- deciding the slant ----------
type Angle = 'up' | 'down' | 'flat';
interface Ctx { s: GameState; paper: Paper; home: Player; lang: Lang; name: (id?: string) => string; place: (t?: number) => string }

/** How good the story is for the paper's own country (+ good, − bad, 0 not about us). */
function homeTone(it: NewsItem, home: string) {
  if (it.a === home) return it.tone;
  if (it.b === home) return it.kind === 'treaty' || it.kind === 'visit' ? it.tone : -it.tone;
  return 0;
}
function angleFor(c: Ctx, it: NewsItem): Angle | null {
  const ht = homeTone(it, c.home.id), gov: Party = c.home.soc?.party ?? 'centre';
  const lean = c.paper.lean;
  if (ht === 0) {
    // foreign news: the state press gloats over rivals' troubles
    const rel = it.a && it.a !== 'world' ? relationOf(c.s, c.home.id, it.a) : 0;
    if (lean === 'state' && rel < -15 && it.tone < 0) return 'down';
    return 'flat';
  }
  if (lean === 'state') {
    if (ht < 0 && ht <= -2 && (c.home.soc?.press ?? 70) < 25) return null;   // censored
    return ht > 0 ? 'up' : 'flat';
  }
  // topics the two sides always see differently
  if (it.kind === 'taxes') return lean === 'right' ? (it.tag === 'up' ? 'down' : 'up') : lean === 'left' ? (it.tag === 'up' ? 'up' : 'down') : 'flat';
  if (it.kind === 'battle' || it.kind === 'mobilise') return lean === 'right' ? (ht > 0 ? 'up' : 'flat') : ht > 0 ? 'flat' : 'down';
  if (it.kind === 'migration' || it.kind === 'immigration') return lean === 'right' ? 'down' : lean === 'left' ? 'up' : 'flat';
  const friendly = lean === gov || lean === 'centre';
  if (ht > 0) return friendly ? 'up' : 'flat';
  return friendly ? 'flat' : 'down';
}

// ---------- the headlines ----------
type H = { h: string; d?: string };
const pick = (c: Ctx, en: H, ko: H): H => (c.lang === 'ko' ? ko : c.lang === 'en' ? en : { h: tr(en.h), d: en.d && tr(en.d) });
const sgn = (x: number) => (x >= 0 ? '+' : '') + x;
const OPNAME: Record<string, [string, string]> = {
  network: ['planting agents', '요원 침투'], watch: ['spying on troops', '군사 동향 염탐'], steal_tech: ['stealing technology', '기술 탈취'],
  hinder: ['laboratory sabotage', '연구 방해 공작'], sabotage: ['sabotage', '파괴 공작'], meddle: ['election meddling', '선거 개입'], cyber_bank: ['a bank hack', '은행 해킹'],
  cyber_grid: ['a grid blackout', '전력망 공격'], cyber_air: ['blinding radars', '레이더 무력화'],
};
const CRISIS: Record<string, [string, string]> = {
  oil_shock: ['Oil shock', '오일 쇼크'], financial_crisis: ['Financial crisis', '금융 위기'], earthquake: ['Earthquake', '대지진'],
  breakthrough: ['Breakthrough', '과학 혁신'], refugees: ['Refugee crisis', '난민 위기'], drought: ['Drought', '가뭄'],
  flood: ['Floods', '대홍수'], scandal: ['Government scandal', '정부 스캔들'], strike: ['General strike', '총파업'], protests: ['Mass protests', '대규모 시위'],
  harvest: ['Bumper harvest', '대풍작'], discovery: ['New deposits', '신규 광맥 발견'], culture_wave: ['Cultural wave', '문화 열풍'], investment: ['Investment boom', '투자 붐'],
  pandemic: ['Pandemic', '팬데믹'], tech_boom: ['Technology boom', '기술 붐'], last_stand: ['Backs to the wall', '벼랑 끝'],
};
const PARTYN: Record<string, [string, string]> = { left: ['left', '진보'], centre: ['centrist', '중도'], right: ['right', '보수'] };
const TREATY: Record<string, [string, string]> = { peace: ['peace treaty', '평화 조약'], non_aggression: ['non-aggression pact', '불가침 조약'], cooperation: ['cooperation agreement', '협력 협정'], alliance: ['alliance', '동맹'] };

function write(c: Ctx, it: NewsItem, ang: Angle): H {
  const A = c.name(it.a), B = c.name(it.b), P = c.place(it.tile), n = it.n ?? 0;
  const ko = c.lang === 'ko', home = c.home.id;
  const us = it.a === home, them = it.b === home;
  const lx = (k: Record<string, [string, string]>, key?: string) => (key && k[key] ? k[key][ko ? 1 : 0] : key ?? '');
  switch (it.kind) {
    case 'battle':
      if (us && ang === 'up') return pick(c, { h: `Glorious victory at ${P}!`, d: `Our forces crushed ${B}.` }, { h: `${P}에서 빛나는 승리!`, d: `우리 군이 ${B}을(를) 격파했다.` });
      if (us && ang === 'down') return pick(c, { h: `Victory at ${P} — but at what cost?`, d: 'Families count the losses.' }, { h: `${P} 승전, 그러나 그 대가는?`, d: '유가족들은 희생을 헤아리고 있다.' });
      if (them && ang === 'down') return pick(c, { h: `Defeat at ${P}: who answers for it?`, d: `${A} broke our lines.` }, { h: `${P} 패전, 책임은 누가 지나`, d: `${A}에 전선이 뚫렸다.` });
      if (them) return pick(c, { h: `Fighting at ${P}; troops regroup`, d: `${A} gained ground.` }, { h: `${P} 교전, 아군 재정비 중`, d: `${A}이(가) 진지를 확보했다.` });
      if (ang === 'down') return pick(c, { h: `${B} humiliated at ${P}`, d: `${A} won.` }, { h: `${B}, ${P}에서 망신`, d: `${A} 승리.` });
      return pick(c, { h: `${A} defeats ${B} at ${P}` }, { h: `${A}, ${P}에서 ${B} 격파` });
    case 'election': {
      const tag = it.tag ?? '';
      if (tag === 'rigged') return us ? pick(c, { h: `People back their leaders with ${n}%`, d: 'A historic show of unity.' }, { h: `국민, ${n}% 압도적 지지`, d: '역사적인 단결의 순간.' })
        : pick(c, { h: `${A} stages a ${n}% "election"`, d: 'Observers were not admitted.' }, { h: `${A}, ${n}% 득표 '요식 선거'`, d: '참관인 출입은 허용되지 않았다.' });
      if (tag.includes('>')) {
        const [was, now] = tag.split('>');
        if (us && ang === 'up') return pick(c, { h: `A new dawn: ${lx(PARTYN, now)} government takes office`, d: `Voters turned out the ${lx(PARTYN, was)} government (${n}%).` }, { h: `새 시대 개막: ${lx(PARTYN, now)} 정부 출범`, d: `유권자들이 ${lx(PARTYN, was)} 정부를 심판했다 (${n}%).` });
        if (us) return pick(c, { h: `Government falls; ${lx(PARTYN, now)} opposition wins`, d: `Only ${n}% backed the old government.` }, { h: `정권 교체, ${lx(PARTYN, now)} 야당 승리`, d: `기존 정부 지지는 ${n}%에 그쳤다.` });
        return pick(c, { h: `${A} votes out its government` }, { h: `${A}, 선거로 정권 교체` });
      }
      if (us && ang === 'up') return pick(c, { h: `Mandate renewed: ${n}% stand with the government` }, { h: `국민의 재신임: ${n}% 정부 지지` });
      if (us && ang === 'flat') return pick(c, { h: `Government scrapes back in with ${n}%` }, { h: `정부, ${n}%로 가까스로 재집권` });
      return pick(c, { h: `${A} re-elects its government (${n}%)` }, { h: `${A} 정부 재선 (${n}%)` });
    }
    case 'gdp':
      if (us && n > 0) return ang === 'up' ? pick(c, { h: `Boom! Economy grows ${n}%`, d: 'Factories hiring across the country.' }, { h: `호황! 경제 ${n}% 성장`, d: '전국 공장마다 채용 행렬.' }) : pick(c, { h: `Economy grows ${n}%; will wages follow?` }, { h: `경제 ${n}% 성장, 임금도 오를까` });
      if (us) return ang === 'down' ? pick(c, { h: `Economy shrinks ${-n}%: the government's failure`, d: 'Shops close, queues grow.' }, { h: `경제 ${-n}% 역성장, 정부 무능 드러나`, d: '문 닫는 가게, 길어지는 줄.' }) : pick(c, { h: `Economy pauses (${n}%); recovery expected` }, { h: `경제 숨 고르기(${n}%), 회복 전망` });
      return pick(c, { h: `${A}: economy ${sgn(n)}%` }, { h: `${A} 경제 ${sgn(n)}%` });
    case 'taxes': {
      const up = it.tag === 'up';
      if (!us) return pick(c, { h: up ? `${A} raises taxes` : `${A} cuts taxes` }, { h: up ? `${A}, 세금 인상` : `${A}, 세금 인하` });
      if (ang === 'up') return up ? pick(c, { h: 'Taxes rise so the nation can stand taller' }, { h: '세금 인상, 나라 살림 튼튼해진다' }) : pick(c, { h: 'Taxes cut: money back in our pockets' }, { h: '감세 단행, 국민 지갑 두툼해진다' });
      if (ang === 'down') return up ? pick(c, { h: 'Taxed to the bone', d: 'Shopkeepers ask what is left for them.' }, { h: '세금 폭탄, 허리 휘는 국민', d: '자영업자들은 남는 게 없다고 하소연한다.' }) : pick(c, { h: 'Tax cuts: who will pay for the schools?' }, { h: '감세, 학교와 병원 예산은 누가 메우나' });
      return pick(c, { h: up ? 'Government raises taxes' : 'Government cuts taxes' }, { h: up ? '정부, 세금 인상' : '정부, 세금 인하' });
    }
    case 'inflation':
      if (us) return ang === 'down' ? pick(c, { h: `Prices out of control: ${n}% inflation`, d: 'Families struggle to pay for bread.' }, { h: `물가 고삐 풀렸다: 인플레이션 ${n}%`, d: '빵값도 감당 못하는 가계.' }) : pick(c, { h: `Prices up ${n}%; central bank watching` }, { h: `물가 ${n}% 상승, 중앙은행 주시` });
      return pick(c, { h: `Inflation hits ${n}% in ${A}` }, { h: `${A} 인플레이션 ${n}%` });
    case 'hunger':
      return us ? pick(c, { h: 'Empty shelves: the nation goes hungry' }, { h: '텅 빈 진열대, 굶주리는 국민' }) : pick(c, { h: `Hunger spreads in ${A}` }, { h: `${A}에 기근 확산` });
    case 'migration':
      if (us && n > 0) return ang === 'up' ? pick(c, { h: `${Math.round(n * 1000)}k newcomers bring fresh hands`, d: 'Industry welcomes the workers.' }, { h: `이민자 ${people(n)} 명, 일손 보탠다`, d: '산업계 환영.' })
        : ang === 'down' ? pick(c, { h: `${Math.round(n * 1000)}k arrive: can we cope?`, d: 'Schools and housing under strain.' }, { h: `${people(n)} 명 유입, 감당할 수 있나`, d: '학교와 주택이 한계에 달했다.' }) : pick(c, { h: `${Math.round(n * 1000)}k migrants arrived this quarter` }, { h: `이번 분기 이민자 ${people(n)} 명` });
      if (us) return pick(c, { h: `${Math.round(-n * 1000)}k leave the country`, d: 'Young people look abroad.' }, { h: `${people(n)} 명 해외로 떠나`, d: '청년들이 나라를 떠난다.' });
      return pick(c, { h: `Migration: ${A} ${sgn(Math.round(n * 1000))}k` }, { h: `${A} 인구 이동 ${n >= 0 ? '+' : '−'}${people(n)} 명` });
    case 'immigration':
      return pick(c, { h: `${A} sets borders to "${it.tag}"` }, { h: `${A} 이민 정책 '${it.tag === 'open' ? '개방' : it.tag === 'closed' ? '폐쇄' : '관리'}'로 전환` });
    case 'protest':
      if (us) return ang === 'up' || c.paper.lean === 'state' ? pick(c, { h: 'Small groups disturb the peace', d: 'Police restore order.' }, { h: '일부 세력 소요, 경찰 질서 회복' }) : pick(c, { h: 'Tens of thousands march: "End the war!"', d: `War weariness at ${n}.` }, { h: '수만 명 거리로: "전쟁을 끝내라!"', d: `전쟁 피로도 ${n}.` });
      return pick(c, { h: `Anti-war protests in ${A}` }, { h: `${A}에서 반전 시위` });
    case 'censorship':
      return us && c.paper.lean === 'state' ? null as unknown as H : pick(c, { h: us ? 'Press freedom curtailed' : `${A} tightens its grip on the press`, d: `Index now ${n}.` }, { h: us ? '언론 자유 위축' : `${A}, 언론 통제 강화`, d: `언론 자유 지수 ${n}.` });
    case 'frenzy':
      if (us) return c.paper.lean === 'state' ? null as unknown as H : pick(c, { h: 'Rumours run wild: the street boils over', d: 'Headlines outrun the facts; the government pleads for calm.' }, { h: '걷잡을 수 없는 소문, 거리가 들끓다', d: '사실보다 앞서간 헤드라인에 정부는 자제를 호소.' });
      return pick(c, { h: `Media frenzy grips ${A}` }, { h: `${A}, 자극적 보도에 여론 들끓어` });
    case 'censure':
      if (it.tag === 'seat') return us ? pick(c, { h: 'We lost our seat on the Security Council', d: 'The bomb cost us our veto.' }, { h: '우리, 상임이사국 지위 박탈', d: '핵 사용의 대가로 거부권을 잃었다.' }) : pick(c, { h: `${A} thrown off the Security Council`, d: 'The price of using the bomb.' }, { h: `${A}, 상임이사국 지위 박탈`, d: '핵무기 사용의 대가다.' });
      return us ? pick(c, { h: 'The world punishes us for the bomb', d: 'Sanctions begin at once.' }, { h: '세계, 우리에게 핵 사용 책임 물어', d: '제재가 즉시 시작된다.' }) : pick(c, { h: `The world punishes ${A} for the bomb`, d: 'Sanctions begin at once.' }, { h: `세계, ${A}에 핵 사용 책임 물어`, d: '제재가 즉시 시작된다.' });
    case 'path': return ({
      power: pick(c, { h: `${A} chooses the way of arms` }, { h: `${A}, 군사 강국의 길 선택` }),
      trade: pick(c, { h: `${A} declares itself a trading neutral` }, { h: `${A}, 무역 중립국 선언` }),
      culture: pick(c, { h: `${A} bets on culture and science` }, { h: `${A}, 문화와 과학에 승부` }),
      self: pick(c, { h: `${A} vows to stand on its own` }, { h: `${A}, 자립 선언` }),
    } as Record<string, ReturnType<typeof pick>>)[it.tag ?? 'self'];
    case 'speech': {
      const world = (it.tag ?? '').startsWith('world'), great = (it.n ?? 50) >= 70;
      if (world) return pick(c, { h: us ? 'Our leader speaks to the world' : `${A} takes the floor at the World Assembly` }, { h: us ? '우리 지도자, 세계 앞에 서다' : `${A} 지도자, 세계 총회 연설` });
      if (us) return great ? pick(c, { h: 'A speech to remember', d: 'Crowds stayed in the square long after the broadcast.' }, { h: '오래 남을 연설', d: '방송이 끝난 뒤에도 광장의 인파는 흩어지지 않았다.' })
        : pick(c, { h: 'The leader addresses the nation' }, { h: '지도자, 대국민 연설' });
      return pick(c, { h: `The leader of ${A} addresses the nation` }, { h: `${A} 지도자, 대국민 연설` });
    }
    case 'comeback': return pick(c, us ? { h: 'The old government returns to office' } : { h: `The old government of ${A} returns to office` }, us ? { h: '옛 정부, 다시 정권 잡다' } : { h: `${A} 옛 정부, 다시 정권 잡다` });
    case 'visit':
      return us ? pick(c, { h: `Our leader is received in ${B}` }, { h: `우리 지도자, ${B} 국빈 방문` }) : it.b === c.home.id ? pick(c, { h: `The leader of ${A} comes to visit us` }, { h: `${A} 지도자, 우리나라 국빈 방문` }) : pick(c, { h: `${A} and ${B} shake hands` }, { h: `${A}·${B} 정상회담` });
    case 'pledge': {
      const how = (it.tag ?? '').split('.')[0];
      if (how === 'made') return pick(c, { h: us ? 'A promise to the people' : `A promise to the public in ${A}` }, { h: us ? '국민 앞에 내건 약속' : `${A} 지도자, 대국민 공약` });
      if (how === 'kept') return pick(c, { h: us ? 'Promise kept' : `${A} keeps its promise` }, { h: us ? '약속, 지켜졌다' : `${A}, 공약 이행` });
      return pick(c, { h: us ? 'Promise broken' : `Broken promise in ${A}` }, { h: us ? '지켜지지 않은 약속' : `${A}, 공약 파기` });
    }
    case 'reserve':
      if (it.tag === 'lost') return us ? pick(c, { h: 'The world turns away from our money', d: 'Savers abroad look for something safer.' }, { h: '세계가 우리 돈에 등을 돌리다', d: '해외 자금, 더 안전한 곳을 찾아 이동.' }) : pick(c, { h: `The reign of ${A}'s money is over` }, { h: `${A} 통화 시대 저물다` });
      return us ? pick(c, { h: 'Our money is now the world\'s money', d: 'Nobody voted for it. Everyone simply uses it.' }, { h: '우리 돈, 세계의 돈이 되다', d: '투표는 없었다. 모두가 그냥 쓰기 시작했을 뿐.' })
        : pick(c, { h: `The world now saves in the money of ${A}`, d: it.b ? `${B} loses the crown.` : 'Nobody voted for it. Everyone simply uses it.' }, { h: `세계의 돈, 이제 ${A} 통화`, d: it.b ? `${B}, 왕좌를 내주다.` : '투표는 없었다. 모두가 그냥 쓰기 시작했을 뿐.' });
    case 'council':
      return us ? pick(c, { h: 'A permanent seat on the Security Council!', d: 'A voice, and a veto, at the top table.' }, { h: '안보리 상임이사국 진출!', d: '세계 최고 무대에서 발언권과 거부권을 얻다.' })
        : pick(c, { h: `${A} joins the Security Council` }, { h: `${A}, 안보리 상임이사국 진출` });
    case 'mobilise':
      if (it.tag === 'on') return us ? (ang === 'up' ? pick(c, { h: 'The nation answers the call to arms!' }, { h: '조국이 부른다, 총동원령!' }) : pick(c, { h: 'Mobilisation: factories lose their workers' }, { h: '동원령 발령, 공장은 일손 잃어' })) : pick(c, { h: `${A} mobilises`, d: 'Neighbours on alert.' }, { h: `${A} 총동원령`, d: '주변국 긴장.' });
      return pick(c, { h: us ? 'Troops come home as mobilisation ends' : `${A} stands down` }, { h: us ? '동원 해제, 장병들 귀가' : `${A} 동원 해제` });
    case 'tariff': {
      const up = (it.n ?? 0) > (it.m ?? 0);
      if (us) return up ? (ang === 'up' || c.paper.lean === 'right' ? pick(c, { h: `${n}% tariff on ${B} protects our jobs` }, { h: `${B}에 관세 ${n}%, 일자리 지킨다` }) : pick(c, { h: `New ${n}% tariff on ${B}: shoppers will pay` }, { h: `${B}산 제품에 관세 ${n}%, 부담은 소비자 몫` }))
        : pick(c, { h: `Tariff on ${B} cut to ${n}%` }, { h: `${B} 관세 ${n}%로 인하` });
      if (them) return up ? pick(c, { h: `${A} slaps ${n}% tariff on our goods`, d: 'Exporters fear for orders.' }, { h: `${A}, 우리 제품에 관세 ${n}% 폭탄`, d: '수출업계 비상.' }) : pick(c, { h: `${A} eases tariffs on our goods` }, { h: `${A}, 우리 제품 관세 완화` });
      return pick(c, { h: `${A} ${up ? 'raises' : 'cuts'} tariffs on ${B} (${n}%)` }, { h: `${A}, ${B}에 대한 관세 ${n}%로 ${up ? '인상' : '인하'}` });
    }
    case 'trade':
      if (us) return n > 0 ? pick(c, { h: `Record exports: surplus ${n.toFixed(1)}` }, { h: `수출 호조, 무역흑자 ${n.toFixed(1)}` }) : ang === 'down' ? pick(c, { h: `Trade deficit widens to ${(-n).toFixed(1)}` }, { h: `무역적자 ${(-n).toFixed(1)}로 확대` }) : pick(c, { h: 'Imports strong as consumers spend' }, { h: '소비 살아나며 수입 증가' });
      return pick(c, { h: `${A} trade ${n > 0 ? 'surplus' : 'deficit'}: ${Math.abs(n).toFixed(1)}` }, { h: `${A} 무역${n > 0 ? '흑자' : '적자'} ${Math.abs(n).toFixed(1)}` });
    case 'court_filed': {
      const K: Record<string, [string, string]> = { maritime: ['over disputed waters', '분쟁 수역 문제로'], territory: ['over occupied land', '점령지 문제로'], treaty: ['for breaking a treaty', '조약 파기 혐의로'], espionage: ['over espionage', '간첩 행위 혐의로'] };
      const why = lx(K, it.tag);
      if (us) return pick(c, { h: `We take ${B} to the World Court ${why}`, d: P ? `At stake: ${P}.` : undefined }, { h: `우리 정부, ${B}을(를) ${why} 국제사법재판소에 제소`, d: P ? `쟁점: ${P}.` : undefined });
      if (them) return pick(c, { h: `${A} drags us to court ${why}`, d: c.paper.lean === 'state' ? 'A political stunt, says the government.' : 'Lawyers prepare our defence.' }, { h: `${A}, 우리를 ${why} 제소`, d: c.paper.lean === 'state' ? '정부 "정치적 쇼에 불과".' : '정부, 변호인단 구성 착수.' });
      return pick(c, { h: `${A} sues ${B} at the International Court` }, { h: `${A}, ${B}을(를) 국제사법재판소에 제소` });
    }
    case 'court_ruling':
      if (us) return pick(c, { h: `The court is with us: ${n}–${15 - n} ruling against ${B}`, d: P ? `${P} is ours by law.` : 'Justice is done.' }, { h: `국제사법재판소, ${n}대 ${15 - n}로 우리 손 들어줘`, d: P ? `${P}, 법적으로 우리 것.` : '정의가 실현됐다.' });
      if (them) return c.paper.lean === 'state' ? pick(c, { h: `Biased judges side with ${A}`, d: 'The government rejects the verdict.' }, { h: `편파 재판부, ${A} 편들어`, d: '정부, 판결 수용 불가.' }) : pick(c, { h: `We lose at the World Court, ${15 - n}–${n}`, d: `The judges sided with ${A}.` }, { h: `국제사법재판소 패소 (${15 - n}대 ${n})`, d: `재판부는 ${A}의 손을 들었다.` });
      return pick(c, { h: `World Court rules for ${A} against ${B}`, d: `${n} of 15 judges.` }, { h: `국제사법재판소, ${B} 상대 ${A} 승소 판결`, d: `재판관 15명 중 ${n}명 찬성.` });
    case 'court_complied':
      if (us) return pick(c, { h: 'We honour the court\'s ruling', d: c.paper.lean === 'right' ? 'A humiliation, say critics.' : 'The rule of law, says the government.' }, { h: '정부, 국제사법재판소 판결 이행', d: c.paper.lean === 'right' ? '굴욕이라는 비판도.' : '정부 "법치를 존중한다".' });
      if (them) return pick(c, { h: `${A} bows to the court`, d: P ? `${P} comes home.` : 'Reparations are paid.' }, { h: `${A}, 판결 이행`, d: P ? `${P}, 우리 품으로.` : '배상금 지급.' });
      return pick(c, { h: `${A} complies with World Court ruling` }, { h: `${A}, 국제사법재판소 판결 이행` });
    case 'court_defied':
      if (us) return c.paper.lean === 'state' ? pick(c, { h: 'We will not bow to foreign judges', d: 'Sovereignty above all.' }, { h: '외국 판사들에게 굴복하지 않는다', d: '주권이 최우선.' }) : pick(c, { h: 'Government defies the World Court', d: 'Allies voice alarm.' }, { h: '정부, 국제사법재판소 판결 불복', d: '우방국들도 우려 표명.' });
      if (them) return pick(c, { h: `${A} spits on international law`, d: 'The world must answer.' }, { h: `${A}, 국제법을 짓밟다`, d: '국제사회가 나서야 한다.' });
      return pick(c, { h: `${A} defies the World Court`, d: `${B} demands action.` }, { h: `${A}, 국제사법재판소 판결 불복`, d: `${B}, 국제사회 행동 촉구.` });
    case 'spy_caught': case 'cyber_caught': {
      const op = lx(OPNAME, it.tag);
      if (them) return pick(c, { h: `Caught! ${A} behind ${op}`, d: 'Our security services foiled the plot.' }, { h: `적발! ${A}의 ${op}`, d: '정보당국이 음모를 저지했다.' });
      if (us) return c.paper.lean === 'state' ? pick(c, { h: `${B} invents spy story`, d: 'Baseless accusations.' }, { h: `${B}, 간첩 사건 날조`, d: '근거 없는 주장.' }) : pick(c, { h: `Spy scandal: our agents exposed in ${B}`, d: `Accused of ${op}.` }, { h: `간첩 스캔들: 우리 요원 ${B}에서 적발`, d: `${op} 혐의.` });
      return pick(c, { h: `${B} exposes ${A} ${op}` }, { h: `${B}, ${A}의 ${op} 적발` });
    }
    case 'cyber':
      if (us) return pick(c, { h: `Cyber attack hits us: ${lx(OPNAME, it.tag)}`, d: 'Nobody has claimed it.' }, { h: `사이버 공격 받아: ${lx(OPNAME, it.tag)}`, d: '배후는 오리무중.' });
      return pick(c, { h: `${A} hit by unexplained cyber attack` }, { h: `${A}, 정체불명 사이버 공격 받아` });
    case 'tech_theft':
      return us ? pick(c, { h: 'Secrets stolen from our labs', d: 'Foreign agents suspected.' }, { h: '연구소 기술 유출', d: '외국 정보기관 소행 의심.' }) : pick(c, { h: `${A} loses technology secrets` }, { h: `${A} 기술 유출 사건` });
    case 'sabotage':
      return us ? pick(c, { h: `Explosion at ${P}`, d: it.tag === 'oil' ? 'An oil well burns.' : 'A mine is wrecked.' }, { h: `${P}에서 폭발`, d: it.tag === 'oil' ? '유정 화재.' : '광산 파괴.' }) : pick(c, { h: `Blast wrecks ${A} ${it.tag === 'oil' ? 'oil well' : 'mine'}` }, { h: `${A} ${it.tag === 'oil' ? '유정' : '광산'} 폭발` });
    case 'crisis': {
      const k = lx(CRISIS, it.tag);
      if (it.b === 'world') return pick(c, { h: `${k} sweeps the world` }, { h: `전 세계 ${k}` });
      if (it.tag === 'refugees') return us ? pick(c, { h: 'Thousands flee our war-torn land' }, { h: '전란 피해 국민 수천 명 국경으로' }) : pick(c, { h: `Refugees pour out of ${A}`, d: ang === 'down' ? 'Can we close the border?' : 'Nations debate who takes them in.' }, { h: `${A}에서 난민 대거 유출`, d: ang === 'down' ? '국경을 닫아야 하나?' : '누가 받아줄지 각국 논의.' });
      if (us) return it.tone > 0 ? (it.tag === 'breakthrough' ? pick(c, { h: `${k}! Our scientists astound the world` }, { h: `${k}! 우리 과학자들 세계를 놀라게 하다` }) : pick(c, { h: `${k} lifts the nation` }, { h: `${k}, 나라에 활기` })) : pick(c, { h: `${k} strikes the nation` }, { h: `${k} 강타` });
      return pick(c, { h: `${k} in ${A}` }, { h: `${A}에 ${k}` });
    }
    case 'crisis_choice': {
      const [k, ch] = (it.tag ?? '').split('.');
      const CH: Record<string, [string, string]> = { accept: ['opens its doors to refugees', '난민 수용 결정'], refuse: ['closes its border to refugees', '난민 수용 거부'], aid: ['accepts foreign aid', '해외 원조 수용'], rebuild: ['rebuilds on its own', '자력 재건 선언'],
        share: ['shares its discovery with the world', '연구 성과 세계와 공유'], keep: ['keeps its discovery secret', '연구 성과 비공개'], import: ['buys grain abroad', '해외 곡물 긴급 수입'], ration: ['rations food', '식량 배급제 실시'],
        bailout: ['bails out its banks', '은행 구제금융'], austerity: ['chooses austerity', '긴축 선택'], wait: ['lets the crisis run', '위기 방관'], release: ['releases oil reserves', '비축유 방출'], ride: ['rides out the oil shock', '오일 쇼크 감내'],
        cope: ['leaves flooded towns to cope', '수해 지역 방치'], relief: ['sends flood relief', '수해 구호 착수'], deny: ['denies the scandal', '스캔들 전면 부인'], sack: ['sacks a minister', '장관 경질'],
        concede: ['raises wages to end the strike', '임금 인상으로 파업 수습'], crush: ['breaks the strike', '파업 강제 해산'], ignore: ['ignores the protests', '시위 외면'], talk: ['opens talks with protesters', '시위대와 대화'], police: ['sends police against protesters', '시위 진압'],
        store: ['stores its bumper harvest', '풍작 곡물 비축'], export: ['exports its grain surplus', '잉여 곡물 수출'], mine: ['mines its new deposits', '신규 광산 개발'], sell: ['sells mining rights', '채굴권 매각'],
        enjoy: ['basks in its cultural wave', '문화 열풍 만끽'], promote: ['promotes its culture abroad', '해외 문화 홍보'], welcome: ['welcomes foreign money', '해외 투자 환영'], screen: ['screens foreign investment', '해외 투자 심사 강화'],
        open: ['stays open through the pandemic', '팬데믹 속 개방 유지'], lockdown: ['locks down', '봉쇄 조치'], cash: ['cashes in on the tech boom', '기술 붐 차익 실현'], reinvest: ['reinvests in technology', '기술 재투자'] };
      void k;
      return pick(c, { h: `${A} ${CH[ch]?.[0] ?? ch}` }, { h: `${A}, ${CH[ch]?.[1] ?? ch}` });
    }
    case 'default':
      return us ? (c.paper.lean === 'state' ? pick(c, { h: 'Debt restructured to protect the people' }, { h: '국민을 지키기 위한 채무 조정' }) : pick(c, { h: 'BANKRUPT: the state defaults', d: 'Savings and pensions in danger.' }, { h: '국가 부도 선언', d: '예금과 연금이 위험하다.' }))
        : pick(c, { h: `${A} defaults on its debt` }, { h: `${A}, 국가 부도 선언` });
    case 'bonds':
      if (us) return ang === 'down' ? pick(c, { h: `Government borrows ${n} more at ${it.m}%`, d: 'Who will pay it back?' }, { h: `정부, ${it.m}% 금리로 ${n} 추가 차입`, d: '누가 갚을 것인가?' }) : pick(c, { h: `Bond sale raises ${n} for the nation` }, { h: `국채 발행으로 ${n} 조달` });
      return pick(c, { h: `${A} borrows ${n} at ${it.m}%` }, { h: `${A}, ${it.m}%에 ${n} 국채 발행` });
    case 'bond_dump':
      if (them) return pick(c, { h: `${A} dumps our bonds`, d: 'Shares and currency slip.' }, { h: `${A}, 우리 국채 대량 매도`, d: '주가와 통화 가치 하락.' });
      if (us) return pick(c, { h: `We sell off the bonds of ${B}` }, { h: `우리 정부, ${B} 국채 전량 매도` });
      return pick(c, { h: `${A} dumps bonds of ${B}` }, { h: `${A}, ${B} 국채 대량 매도` });
    case 'launch':
      return us ? pick(c, { h: 'Liftoff! Our satellite reaches orbit' }, { h: '발사 성공! 우리 위성 궤도 진입' }) : pick(c, { h: `${A} puts a satellite in orbit` }, { h: `${A}, 위성 궤도 안착` });
    case 'launch_fail':
      return us ? (ang === 'down' ? pick(c, { h: 'Rocket explodes: billions up in smoke' }, { h: '로켓 폭발, 막대한 예산 공중분해' }) : pick(c, { h: 'Launch setback; engineers learn lessons' }, { h: '발사 실패, 값진 교훈 얻어' })) : pick(c, { h: `${A} rocket fails` }, { h: `${A} 로켓 발사 실패` });
    case 'missile_dev': {
      const near = !!c.s.players.find((x) => x.id === it.a)?.alarmed?.[it.tag as MissileKind]?.includes(home);
      if (us) return ang === 'down' ? pick(c, { h: 'New missile alarms the neighbours' }, { h: '새 미사일에 이웃 나라들 불안' }) : pick(c, { h: 'Our new missile is ready', d: 'Nobody will take us lightly now.' }, { h: '신형 미사일 개발 완료', d: '이제 누구도 우리를 얕보지 못한다.' });
      return near ? pick(c, { h: `${A}'s missiles can reach us`, d: 'The government demands an explanation.' }, { h: `${A} 미사일, 우리도 사정권`, d: '정부는 해명을 요구했다.' }) : pick(c, { h: `${A} develops a new missile` }, { h: `${A}, 신형 미사일 개발` });
    }
    case 'uprising': {
      const down = it.tag === 'crushed';
      if (us) return down ? pick(c, { h: `Rising in ${P} crushed`, d: 'They will try again.' }, { h: `${P} 봉기, 끝내 진압`, d: '사람들은 포기하지 않았다.' }) : pick(c, { h: `${P} is ours again!`, d: 'The people did it themselves.' }, { h: `${P}, 다시 우리 땅!`, d: '시민들이 스스로 해냈다.' });
      if (them) return down ? pick(c, { h: `Order restored in ${P}` }, { h: `${P} 소요 진압, 질서 회복` }) : pick(c, { h: `We lost ${P} to a rising` }, { h: `${P} 봉기로 통제권 상실` });
      return down ? pick(c, { h: `Rising against ${B} fails in ${P}` }, { h: `${P} 반${B} 봉기 실패` }) : pick(c, { h: `${P} rises against ${B}` }, { h: `${P}, ${B}에 맞서 봉기` });
    }
    case 'rebuilt': return us ? pick(c, { h: `${P} stands again`, d: 'We built it back, house by house.' }, { h: `${P}, 다시 일어서다`, d: '집 한 채씩, 우리 손으로 다시 지었다.' }) : pick(c, { h: `${P} rises from the ruins` }, { h: `${P}, 폐허를 딛고 재건` });
    case 'interim': return us ? pick(c, { h: `We fight on from ${P}` }, { h: `임시수도 ${P}, 끝까지 싸운다` }) : pick(c, { h: `${A} moves its capital to ${P}` }, { h: `${A}, ${P}에 임시수도` });
    case 'exile_home': return us ? pick(c, { h: 'We are home', d: `${P} is the new capital.` }, { h: '돌아왔다', d: `새 수도는 ${P}.` }) : pick(c, { h: `${A} is back`, d: `Its government has come home to ${P}.` }, { h: `${A}, 다시 일어서다`, d: `망명정부가 ${P}에 돌아왔다.` });
    case 'exile_voice': return them ? pick(c, { h: `Exiles of ${A} slander us abroad` }, { h: `${A} 망명 세력, 해외서 우리를 비방` }) : pick(c, { h: `Exiles of ${A} accuse ${B}` }, { h: `${A} 망명정부, ${B} 고발` });
    case 'liberated': return us ? pick(c, { h: `We gave ${P} back to its people` }, { h: `${P}, 원래 주인에게 돌려줬다` }) : pick(c, { h: `${A} returns ${P} to ${B}` }, { h: `${A}, ${P} ${B}에 반환` });
    case 'fallen':
      if (us) return pick(c, { h: 'Our capital has fallen', d: 'The government has fled.' }, { h: '우리 수도 함락', d: '정부는 수도를 떠났다.' });
      return it.b ? pick(c, { h: `${A} has fallen`, d: `Troops of ${B} stand in the capital.` }, { h: `${A} 멸망`, d: `${B}군이 수도를 점령했다.` }) : pick(c, { h: `${A} has fallen` }, { h: `${A} 멸망` });
    case 'nuke_strike':
      if (us) return ang === 'down' ? pick(c, { h: `We dropped the bomb on ${P}`, d: 'What have we done?' }, { h: `우리가 ${P}에 핵을 떨어뜨렸다`, d: '우리는 무슨 짓을 한 것인가.' }) : pick(c, { h: `Nuclear strike on ${P}`, d: 'The government calls it unavoidable.' }, { h: `${P} 핵 타격`, d: '정부는 불가피한 선택이었다고 밝혔다.' });
      return them ? pick(c, { h: `Nuclear attack on ${P}`, d: `${A} struck without mercy.` }, { h: `${P} 핵 공격 받아`, d: `${A}의 무자비한 공격이었다.` }) : pick(c, { h: `${A} uses a nuclear weapon`, d: `A cloud rises over ${P}.` }, { h: `${A}, 핵무기 사용`, d: `${P} 하늘에 버섯구름이 솟았다.` });
    case 'nuke_test': {
      const ok = it.tag === 'ok';
      if (us) return !ok ? pick(c, { h: 'Our nuclear test fizzles', d: 'Scientists promise another try.' }, { h: '핵실험, 기대에 못 미쳐', d: '연구진은 다시 시도하겠다고 밝혔다.' })
        : ang === 'down' ? pick(c, { h: 'We set off the bomb. At what price?', d: 'Neighbours recall their ambassadors.' }, { h: '핵실험 강행, 그 대가는', d: '이웃 나라들이 대사를 불러들였다.' })
        : pick(c, { h: 'Nuclear test succeeds', d: 'The ground shook on schedule.' }, { h: '핵실험 성공', d: '땅은 예정대로 흔들렸다.' });
      return ok ? pick(c, { h: `${A} tests a nuclear bomb`, d: 'Seismographs around the world jumped.' }, { h: `${A}, 핵실험 강행`, d: '전 세계 지진계가 일제히 흔들렸다.' })
        : pick(c, { h: `${A}'s nuclear test falls short` }, { h: `${A} 핵실험, 실패한 듯` });
    }
    case 'treaty':
      return pick(c, { h: `${A} and ${B} sign ${lx(TREATY, it.tag)}` }, { h: `${A}·${B} ${lx(TREATY, it.tag)} 체결` });
    case 'referendum':
      if (us) return pick(c, { h: `${P} votes to join us (${n}%)!` }, { h: `${P}, ${n}% 찬성으로 우리나라에 합류!` });
      if (them) return ang === 'down' ? pick(c, { h: `We lost ${P} in a vote`, d: `${n}% chose ${A}.` }, { h: `${P}을(를) 투표로 잃었다`, d: `${n}%가 ${A}을(를) 택했다.` }) : pick(c, { h: `${P} leaves for ${A}` }, { h: `${P}, ${A}에 편입` });
      return pick(c, { h: `${P} votes to join ${A} (${n}%)` }, { h: `${P}, ${A} 편입 투표 가결 (${n}%)` });
    case 'blackout':
      return us ? (ang === 'down' ? pick(c, { h: `Lights out: ${n}% of power missing`, d: 'Factories idle; no oil to be had.' }, { h: `전력 ${n}% 부족, 도시마다 암흑`, d: '기름이 없어 공장이 멈췄다.' }) : pick(c, { h: 'Power cuts as oil runs short' }, { h: '유류 부족으로 제한 송전' })) : pick(c, { h: `Blackouts in ${A}` }, { h: `${A} 대정전` });
    case 'oil_price':
      return pick(c, { h: `Oil soars to ${n.toFixed(2)}`, d: 'Importers feel the squeeze.' }, { h: `유가 ${n.toFixed(2)}로 급등`, d: '수입국 비명.' });
  }
  return pick(c, { h: `${A}: ${it.kind}` }, { h: `${A}: ${it.kind}` });
}

const WEIGHT: Record<string, number> = { bond_dump: 5, exile_home: 9, uprising: 7, rebuilt: 6, interim: 7, liberated: 7, exile_voice: 4, path: 7, court_ruling: 7, court_defied: 7, court_filed: 5, court_complied: 4, default: 9, election: 7, comeback: 5, battle: 6, crisis: 6, blackout: 6, referendum: 6, spy_caught: 5, cyber_caught: 5, protest: 5, cyber: 4,
  speech: 3, visit: 3, pledge: 4, treaty: 4, tariff: 4, taxes: 4, gdp: 3, inflation: 3, launch: 3, hunger: 4, mobilise: 4, oil_price: 4, tech_theft: 4, sabotage: 4, trade: 2, migration: 2, bonds: 2, crisis_choice: 2, launch_fail: 2, nuke_test: 8, nuke_strike: 12, fallen: 11, censure: 9, missile_dev: 5, immigration: 2, censorship: 3, frenzy: 3, council: 5, reserve: 8 };

/** A story as nobody's paper would tell it: the recap at the end of a game. */
export function storyOf(s: GameState, it: NewsItem): H {
  const lang = getLang(), home = { id: '', name: '' } as Player;
  const name = (id?: string) => (id === 'world' ? L('the world', '세계') : s.players.find((x) => x.id === id)?.name.replace(/^AI /, '') ?? '?');
  return write({ s, home, lang, name, paper: { id: '', nation: '', lean: 'centre', en: '', ko: '' }, place: (t) => (t === undefined ? '' : placeName(TILES[t].name, lang)) }, it, 'flat') ?? { h: '' };
}

function editorial(c: Ctx): string {
  const q = c.home.soc, f = c.home.fin, lean = c.paper.lean;
  if (!q) return '';
  const said: [string, string][] = [];
  if (lean === 'state') said.push(['Under wise leadership the nation goes from strength to strength.', '현명한 지도 아래 조국은 날로 번영하고 있다.']);
  if (q.weariness > 30) said.push(lean === 'right' ? ['We must see this war through. Victory is near.', '이 전쟁은 끝까지 치러야 한다. 승리가 머지않았다.'] : ['Bring our soldiers home. This war has cost enough.', '장병들을 집으로. 이 전쟁의 대가는 이미 충분하다.']);
  if ((f?.inflation ?? 0) > 5) said.push(lean === 'left' ? ['Rising prices hurt the poorest first. Act now.', '물가 상승은 가장 약한 이들부터 덮친다. 지금 행동하라.'] : ['Spending must be reined in before prices run away.', '물가가 날뛰기 전에 재정 지출을 조여야 한다.']);
  if (q.foreign > 0.12) said.push(lean === 'right' ? ['Our borders need control, not slogans.', '국경에 필요한 것은 구호가 아니라 통제다.'] : ['Newcomers keep our factories running. Welcome them.', '이민자들이 공장을 돌린다. 그들을 환영하자.']);
  if ((c.home.energy?.last?.short ?? 0) > 0) said.push(['Energy security cannot wait: build power plants now.', '에너지 안보는 미룰 수 없다. 지금 발전소를 지어라.']);
  if (q.approval < 45 && lean !== 'state') said.push(lean === q.party ? ['The government must listen before it is too late.', '정부는 늦기 전에 민심을 들어야 한다.'] : ['This government has lost the country. Time for change.', '이 정부는 민심을 잃었다. 바꿀 때다.']);
  if (!said.length) said.push(lean === 'left' ? ['Growth must reach every household.', '성장의 과실은 모든 가정에 돌아가야 한다.'] : lean === 'right' ? ['A strong economy needs a strong defence.', '강한 경제에는 강한 국방이 필요하다.'] : ['Steady as she goes.', '안정 속의 전진.']);
  const pickOne = said[(c.s.turn + c.paper.lean.length) % said.length];
  return L(...pickOne);
}

// ---------- pictures ----------
let earth: Record<string, Promise<HTMLImageElement>> = {};
const earthImage = (file: 'color' | 'night') => (earth[file] ??= new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = bad; im.src = `/assets/earth/${file}.jpg`; }));

/** A printed photograph: the real satellite picture of a territory, its border inked in. */
function Photo({ tile, night, wide = 24, ratio = 0.62 }: { tile: number; night?: boolean; wide?: number; ratio?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, T = TILES[tile], g = cv?.getContext('2d', KEPT);
    if (!cv || !g) return;
    let live = true;
    void earthImage(night ? 'night' : 'color').then((im) => {
      if (!live) return;
      const W = cv.width, H = cv.height, K = 6, lat = 78 - T.y / K, lon = T.x / K - 169;   // map pixels to degrees (globe/geo.ts)
      const span = Math.max(wide, Math.min(80, 10 * Math.sqrt(T.area) + 24)), tall = Math.min(100, span * ratio * Math.max(0.35, Math.cos((lat * Math.PI) / 180)));
      const px = im.width / 360, sx = (lon + 180 - span / 2) * px, sy = Math.max(0, Math.min(im.height - tall * px, (90 - lat - tall / 2) * px));
      g.setTransform(1, 0, 0, 1, 0, 0);
      for (const off of [-360, 0, 360]) g.drawImage(im, -(sx + off * px) * (W / (span * px)), -sy * (W / (span * px)) * (H / W) * (span / tall), im.width * (W / (span * px)), im.height * (H / (tall * px)));
      const kx = W / span / K, ky = H / tall / K, top = 90 - sy / px;
      g.setTransform(kx, 0, 0, ky, -(T.x * kx - W / 2), -(78 - top) * K * ky);
      const path = new Path2D(T.path);
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fill(path);
      g.setTransform(1, 0, 0, 1, 0, 0);
      const line = new Path2D(); line.addPath(path, new DOMMatrix([kx, 0, 0, ky, -(T.x * kx - W / 2), -(78 - top) * K * ky]));
      g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.75)'; g.stroke(line); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(line);
    }).catch(() => {});
    return () => { live = false; };
  }, [tile, night, wide, ratio]);
  return <span className="ph"><canvas ref={ref} width={560} height={Math.round(560 * ratio)} /></span>;
}
/** A small printed graph of a figure over time. */
function Graph({ pts, first }: { pts: number[]; first?: number }) {
  const lo = Math.min(...pts), hi = Math.max(...pts), W = 200, H = 84, y = (v: number) => H - 12 - ((v - lo) / (hi - lo || 1)) * (H - 26), x = (k: number) => 6 + (k / Math.max(1, pts.length - 1)) * (W - 12);
  const d = pts.map((v, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(v).toFixed(1)}`).join('');
  return (
    <svg className="graph" viewBox={`0 0 ${W} ${H}`} aria-hidden>
      {[0, 1, 2, 3].map((k) => <line key={k} x1="4" x2={W - 4} y1={14 + k * 19} y2={14 + k * 19} className="gl" />)}
      <path d={`${d}L${x(pts.length - 1)},${H - 8}L${x(0)},${H - 8}Z`} className="ga" /><path d={d} className="gp" />
      <circle cx={x(pts.length - 1)} cy={y(pts[pts.length - 1])} r="3.2" />
      <text x="5" y={H - 1}>{first !== undefined ? `T${first}` : ''}</text><text x={W - 5} y="10" textAnchor="end">{pts[pts.length - 1].toFixed(hi < 20 ? 2 : 0)}</text>
    </svg>
  );
}

const LETTER: Record<'title' | 'home' | 'world', M> = {
  title: ['Statements', '성명', 'Заявления', '声明'],
  home: ['The leader of {x}, to the nation', '{x} 지도자가 국민에게', 'Лидер страны {x} — народу', '{x} 领导人致国民'],
  world: ['The leader of {x}, to the World Assembly', '{x} 지도자가 세계 총회에', 'Лидер страны {x} — Всемирной ассамблее', '{x} 领导人致世界大会'],
};
type Story = { it: NewsItem; h: H; ang: Angle; score: number };

/** One issue of one paper, laid out as a front page. It fits itself to the width it is given. */
function FrontPage({ s, me, paper, issue }: { s: GameState; me: string; paper: Paper; issue: number }) {
  const lang = getLang(), ko = lang === 'ko';
  const home = s.players.find((x) => x.id === paper.nation)!;
  const name = (pid?: string) => (pid === 'world' ? (L('the world', '세계')) : s.players.find((x) => x.id === pid)?.name ?? '?');
  const place = (t?: number) => (t === undefined ? '' : placeName(TILES[t].name, lang));
  const c: Ctx = { s, paper, home, lang, name, place };
  const latest = issue === s.turn;
  const stories = (s.news ?? []).filter((it) => it.turn <= issue && it.turn >= issue - 1 && it.kind !== 'statement').map((it): Story | null => {
    const ang = angleFor(c, it);
    if (ang === null) return null;
    const h = write(c, it, ang);
    if (!h) return null;
    const near = it.a === home.id || it.b === home.id ? 2.2 : 1;
    return { it, h, ang, score: (WEIGHT[it.kind] ?? 2) * near * (it.turn === issue ? 1 : 0.4) * (1 + Math.abs(it.tone) * 0.2) };
  }).filter((x): x is Story => !!x).sort((a, b) => b.score - a.score);
  // the top of the page never carries two stories of one kind
  const lead = stories[0], used = new Set(lead ? [lead] : []), kinds = new Set(lead ? [lead.it.kind] : []);
  const second: Story[] = [];
  for (const x of stories) { if (second.length === 2) break; if (!used.has(x) && !kinds.has(x.it.kind)) { second.push(x); used.add(x); kinds.add(x.it.kind); } }
  const left = stories.filter((x) => !used.has(x));
  const sections = (['war', 'politics', 'economy', 'society'] as Section[]).map((k) => ({ k, list: left.filter((x) => sectionOf(x.it) === k).slice(0, 4) })).filter((x) => x.list.length > 0);
  const inSections = new Set(sections.flatMap((x) => x.list));
  const briefs = left.filter((x) => !inSections.has(x)).slice(0, 6);

  // what leaders put in writing, word for word: a ready-made draft is read in one's own language
  const letters = (s.news ?? []).filter((it) => it.kind === 'statement' && it.turn === issue).map((it) => {
    const [stage, theme] = (it.tag ?? '').split('.') as [SpeechStage, SpeechTheme];
    return { it, stage, text: it.text ?? LINES[stage]?.[theme]?.map((m) => say(m)).join(' ') ?? '' };
  });

  const q = home.soc, f = home.fin;
  const shownApproval = paper.lean === 'state' ? Math.max(q?.approval ?? 50, 72) : q?.approval ?? 50;
  const abroad = paper.nation !== me, script = scriptOf(paper.nation, lang);
  const X = (text: string, delay = 0, ms = 700) => (abroad ? <Translate key={paper.id + issue + text} text={text} script={script} delay={delay} ms={ms} /> : text);
  const y = Math.floor((issue - 1) / 4) + 1, qn = ((issue - 1) % 4) + 1;
  const lx = (k: Record<string, [string, string]>, key?: string) => (key && k[key] ? k[key][ko ? 1 : 0] : key ?? '');
  const isHome = (it: NewsItem) => it.a === home.id || it.b === home.id;
  const where = (it: NewsItem) => (it.tile !== undefined ? place(it.tile) : name(it.a === 'world' ? home.id : it.a));
  const text = (x: Story) => {
    const fact = factOf(x.it, { ko, A: name(x.it.a), B: name(x.it.b), P: place(x.it.tile), op: lx(OPNAME, x.it.tag), treaty: lx(TREATY, x.it.tag), party: (k) => lx(PARTYN, k) });
    return { fact, react: reactionOf(x.it, x.ang, paper.id) };
  };
  const deck = (x: Story) => x.h.d;
  /** The picture that belongs to a story: a graph for figures, otherwise the place it happened. */
  const picture = (x: Story, big: boolean) => {
    const it = x.it, who = s.players.find((pp) => pp.id === it.a);
    const from = (h: number[]) => Math.max(1, s.turn - h.length + 1);
    if (latest && it.kind === 'oil_price' && (s.oilHistory?.length ?? 0) > 2) return { el: <Graph pts={s.oilHistory!.slice(-16)} first={from(s.oilHistory!.slice(-16))} />, cap: L('The price of oil', '국제 유가 추이') };
    if (latest && ['gdp', 'inflation', 'trade', 'bonds', 'default'].includes(it.kind) && who && (s.marketHistory?.[who.id]?.length ?? 0) > 2) { const h = s.marketHistory![who.id].slice(-16); return { el: <Graph pts={h} first={from(h)} />, cap: L(`Share index, ${name(who.id)}`, `${name(who.id)} 주가지수`) }; }
    const tile = it.tile ?? who?.capitalTile ?? home.capitalTile;
    if (tile === null || tile === undefined) return null;
    const night = it.kind === 'blackout';
    return { el: <Photo tile={tile} night={night} ratio={big ? 0.56 : 0.6} />, cap: it.tile !== undefined ? (L(`${place(tile)}, seen from orbit`, `위성에서 본 ${place(tile)}`)) : night ? (L(`${name(who?.id)} by night`, `불 꺼진 ${name(who?.id)}의 밤`)) : L(`The capital region of ${name(who?.id ?? home.id)}`, `${name(who?.id ?? home.id)} 수도 일대`) };
  };
  const Figure = ({ x, big = false }: { x: Story; big?: boolean }) => { const pic = picture(x, big); return pic && <figure>{pic.el}<figcaption>{pic.cap}</figcaption></figure>; };
  const Byline = ({ x }: { x: Story }) => <span className="by">{L(`${where(x.it).toUpperCase()} (${deskOf(x.it, isHome(x.it))}) — `, `【${where(x.it)}=${deskOf(x.it, isHome(x.it))}】`)}</span>;

  const weather = home.capitalTile !== null && latest ? s.weather?.[home.capitalTile] ?? 'clear' : null;
  const WX: Record<string, [string, string, string]> = { clear: ['☀', 'Fair', '맑음'], cloudy: ['☁', 'Cloudy', '흐림'], storm: ['⛈', 'Storms', '폭풍'] };
  const shares = s.marketHistory?.[home.id] ?? [];
  const ad = adFor(hash(paper.id), issue, new Set((s.news ?? []).filter((it) => it.turn === issue).map((it) => it.kind)));
  return (
    <article className={'fp lean-' + paper.lean} data-notr>
      <header className="fp-mast">
        <div className="ear">{weather ? <><b>{L('Weather', '오늘 날씨')}</b><span>{WX[weather][0]} {L(WX[weather][1], WX[weather][2])}</span></> : <><b>{L('Back issue', '지난 호')}</b><span>{L(`Turn ${issue}`, `${issue}턴`)}</span></>}</div>
        <div className="mh-name">{L(paper.en, paper.ko)}</div>
        <div className="ear right"><b>{L(...LEAN[paper.lean])}</b><span>{L('Press', '언론 자유')} {Math.round(q?.press ?? 70)}</span></div>
      </header>
      <div className="fp-date"><span>{L(`No. ${issue}`, `제${issue}호`)}</span><span>{L(`Year ${y}, quarter ${qn}`, `${y}년차 ${qn}분기`)}</span><span>{abroad ? (L('Translated', '번역본')) : L('Page 1', '1면')}</span></div>

      <div className="fp-body">
        <div className="fp-main">
          {lead ? (() => { const b = text(lead); return (
            <section className={'fp-lead ang-' + lead.ang}>
              <div className="kick">{L(...SECTION[sectionOf(lead.it)])}</div>
              <h1>{X(lead.h.h, 0, 900)}</h1>
              {deck(lead) && <p className="deck">{X(deck(lead)!, 300)}</p>}
              <div className="fp-leadbody"><Figure x={lead} big /><div className="copy"><p><Byline x={lead} />{X(b.fact, 400)}</p><p>{X(b.react, 600)}</p></div></div>
            </section>); })() : <section className="fp-lead"><h1>{L('A quiet quarter', '평온한 분기')}</h1><p className="deck">{L('The quarter passed without great events.', '큰 사건 없이 한 분기가 지나갔다.')}</p>{home.capitalTile !== null && <figure><Photo tile={home.capitalTile} ratio={0.5} /><figcaption>{L(`The capital region of ${home.name}`, `${home.name} 수도 일대`)}</figcaption></figure>}</section>}
          {second.length > 0 && <div className={'fp-second n' + second.length}>{second.map((x, k) => { const b = text(x); return (
            <section key={k} className={'ang-' + x.ang}>{k === 0 && <Figure x={x} />}<h2>{X(x.h.h, 500 + k * 120, 600)}</h2>{deck(x) && <p className="deck">{X(deck(x)!, 600)}</p>}<p><Byline x={x} />{X(b.fact, 700)} {X(b.react, 800)}</p></section>); })}</div>}
          {sections.length > 0 && <div className={'fp-secs n' + sections.length}>{sections.map(({ k, list }) => (
            <section key={k}><h5>{L(...SECTION[k])}</h5>
              {list.map((x, j) => <div key={j} className={(j === 0 ? 'first' : 'also') + ' ang-' + x.ang}><h3>{X(x.h.h, 700 + j * 100, 550)}</h3>{j === 0 && <p>{X(x.h.d ?? '', 800)}{x.h.d ? ' ' : ''}{X(text(x).fact, 850)}</p>}</div>)}
            </section>))}</div>}
        </div>
        <aside className="fp-rail">
          {letters.length > 0 && <section className="fp-letters"><h5>{say(LETTER.title)}</h5>{letters.map(({ it, stage, text }) => (
            <div key={it.a}><p>{text}</p><small>{say(stage === 'world' ? LETTER.world : LETTER.home, { x: name(it.a) })}{it.text && <PersonButton s={s} me={me} id={it.a} />}</small></div>))}</section>}
          <section className="fp-ed"><h5>{L('Editorial', '사설')}</h5><p>{editorial(c)}</p></section>
          {latest && <section className="fp-fig"><h5>{L('The figures', '오늘의 지표')}</h5>
            {shares.length > 2 && <figure><Graph pts={shares.slice(-16)} first={Math.max(1, s.turn - Math.min(16, shares.length) + 1)} /><figcaption>{L('Share index', '주가지수')}</figcaption></figure>}
            <dl><dt>{L('Approval', '정부 지지율')}</dt><dd>{shownApproval.toFixed(0)}%</dd><dt>{L('Inflation', '물가 상승률')}</dt><dd>{(f?.inflation ?? 2).toFixed(1)}%</dd>
              <dt>{L('Currency', '통화 가치')}</dt><dd>{(f?.currency ?? 100).toFixed(0)}</dd><dt>{L('Oil', '유가')}</dt><dd>{(s.oilPrice ?? 1.2).toFixed(2)}</dd></dl></section>}
          {briefs.length > 0 && <section className="fp-briefs"><h5>{L('In brief', '단신')}</h5>{briefs.map((x, k) => <p key={k}>{X(x.h.h, 900)}</p>)}</section>}
          <section className="fp-ad"><small>{L('Advertisement', '광고')}</small><b>{say(ad.h)}</b><span>{say(ad.t)}</span>{ad.s && <i>{say(ad.s)}</i>}</section>
        </aside>
      </div>
    </article>
  );
}

/** Serif faces for the printed page, fetched the first time a paper is opened. */
function usePressFonts() {
  useEffect(() => {
    if (document.getElementById('press-fonts')) return;
    const l = document.createElement('link');
    l.id = 'press-fonts'; l.rel = 'stylesheet';
    const lang = getLang(), face = 'family=Noto+Serif' + (lang === 'ko' ? '+KR' : lang === 'zh' ? '+SC' : '');
    l.href = `https://fonts.googleapis.com/css2?${face}:wght@400;700;900&family=Playfair+Display:wght@700;900&display=swap`;
    document.head.appendChild(l);
  }, []);
}

export function Newspaper({ s, me }: { s: GameState; me: string }) {
  const lang = getLang(), ko = lang === 'ko';
  usePressFonts();
  const papers = useMemo(() => activeHumans(s).flatMap(papersOf), [s]);
  const mine = papers.find((x) => x.nation === me);
  const [id, setId] = useState(mine?.id ?? papers[0]?.id);
  const [back, setBack] = useState(0);   // how many issues back from today's
  const [big, setBig] = useState(false);
  useBack(big, () => setBig(false));
  useEffect(() => {
    if (!big) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setBig(false); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [big]);
  const paper = papers.find((x) => x.id === id) ?? mine ?? papers[0];
  if (!paper) return <div className="muted">—</div>;
  const oldest = Math.max(1, s.news?.[0]?.turn ?? s.turn), issue = Math.max(Math.min(oldest, s.turn), s.turn - back);
  const wire = s.log.filter((l) => l.startsWith(`[T${s.turn}]`) || l.startsWith(`[T${s.turn - 1}]`)).slice(-14).reverse();
  const bar = (
    <div className="paperbar" data-notr>
      <select className="paperpick" aria-label={L('Choose a paper', '신문 고르기')} value={paper.id} onChange={(e) => setId(e.target.value)}>
        {activeHumans(s).map((x) => <optgroup key={x.id} label={x.name}>{papersOf(x).map((pp) => <option key={pp.id} value={pp.id}>{L(pp.en, pp.ko)} · {L(...LEAN[pp.lean])}</option>)}</optgroup>)}
      </select>
      <span className="issues"><button className="small" aria-label={L('Previous issue', '이전 호')} disabled={issue <= oldest} onClick={() => setBack(s.turn - issue + 1)}>‹</button>
        <b>{L(`No. ${issue}`, `제${issue}호`)}</b>
        <button className="small" aria-label={L('Next issue', '다음 호')} disabled={issue >= s.turn} onClick={() => setBack(Math.max(0, s.turn - issue - 1))}>›</button></span>
      <button className="small" onClick={() => setBig((b) => !b)}>{big ? '✕' : L('⤢ Open', '⤢ 펼치기')}</button>
    </div>
  );
  return (
    <div className="press">
      {bar}
      <div className="paper"><FrontPage s={s} me={me} paper={paper} issue={issue} /></div>
      {big && createPortal(<div className="modal-back pressback" onClick={() => setBig(false)}><div className="modal broadsheet" role="dialog" aria-label={L(paper.en, paper.ko)} onClick={(e) => e.stopPropagation()}>{bar}<div className="paper"><FrontPage s={s} me={me} paper={paper} issue={issue} /></div></div></div>, document.body)}
      <details className="wire"><summary>{L('Wire (full log)', '통신 (전체 기록)')}</summary>
        <div className="blog" style={{ maxHeight: 'none' }}>{wire.map((l, k) => <div key={k}>{tr(l)}</div>)}
          {[...s.log].reverse().slice(wire.length, 200).map((l, k) => <div key={'o' + k} className="muted">{l}</div>)}</div></details>
    </div>
  );
}
