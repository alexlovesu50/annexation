// AI diplomacy talk: answers people who write to it, in the voice of its personality and according to
// how it actually feels about them (grudges, targets, relative strength). Replies in the language it is written to
// (Korean, Russian, Chinese, otherwise English).
import type { Action, BotStyle, ChatMsg, GameState, Player, ResKey } from '../types';
import { isTarget, memoryOf, params, strength, styleOf, whim } from './personality';
import { TILES } from '../map';
import { translator } from '../phrases';
import { CHAT } from './chat-lang';
import { guess } from './understand';
import type { Intent } from './lessons';
import { FACT, GOODS, ROADS, VOICE, type Fact, type FactKey, type Line } from './words';
import { readOffer, weigh } from './haggle';
import { particles } from '../particles';
import { activeHumans } from '../engine/helpers';
import { foodNeed } from '../engine/food';
import { debtOf } from '../engine/finance';
import { victoryProgress } from '../engine/victory';
import { alliesOf, relationOf } from '../engine/worldrules';
import { priceOf } from '../engine/helpers';

type Mood = 'hostile' | 'wary' | 'friendly';

const YES = /^\s*(yes|yeah|yep|ok|okay|sure|deal|agreed|fine|좋아|좋습니다|좋다|그래|그러자|응|어|콜|오케이|ㅇㅋ|ㅇㅇ|수락|받을게|알겠|да(?![а-яё])|хорошо|ладно|соглас|давай|好|行|可以|同意|是的|没问题|成交)/i;
const NO = /^\s*(no|nope|nah|never|싫|아니|안 ?돼|노|거절|ㄴㄴ|됐어|нет(?![а-яё])|не |никогда|不|别|拒绝)/i;

const HOW = /잘 ?지내|어떻게 지내|잘 있|how (are|is|have)|how's|как (дела|ты|вы|жизнь)|最近|你好吗/i;
/** Less sure than this and it is better to ask back. */
const SURE = 0.18;
const POLITE: Intent[] = ['greet', 'laugh', 'thanks', 'praise', 'bye', 'smalltalk'];
/** What a message is about. A message of several sentences is read one by one: a greeting before a request is only a greeting. */
export function intentOf(text: string): Intent {
  const bits = text.split(/(?<=[.!?\n。！？])\s*/).map((x) => x.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x)).slice(0, 5);
  const sure = (x: string) => { const g = guess(x); return g.sure >= SURE ? g.intent : 'other'; };
  if (bits.length < 2) { const k = sure(text); return k === 'greet' && HOW.test(text) ? 'status' : k; }
  const each = bits.map(sure).filter((k) => k !== 'other');
  return each.find((k) => !POLITE.includes(k)) ?? each[0] ?? sure(text);
}

type Tongue = 'en' | 'ko' | 'ru' | 'zh';
const AT: Record<Tongue, 0 | 1 | 2 | 3> = { en: 0, ko: 1, ru: 2, zh: 3 };
type Vars = Record<string, string | number>;
/** Empires and dictators do not speak politely: 받아들이겠습니다 -> 받아들이겠다. */
const BLUNT: [RegExp, string][] = [
  [/천만에요\. 좋은 관계를 이어가죠\./g, '알아주니 됐다.'], [/어떻습니까\?/g, '어떠냐?'], [/입니까\?/g, '이냐?'], [/합니까\?/g, '하느냐?'], [/습니까\?/g, '느냐?'], [/칩시다/g, '치자'], [/(강|약|필요|충분|부족)합니다/g, '$1하다'], [/입니다/g, '이다'], [/합니다/g, '한다'],
  [/칩니다/g, '친다'], [/압니다/g, '안다'], [/습니다/g, '다'], [/죠(?=[.?!,]|$)/g, '지'], [/보내주세요/g, '보내라'], [/하세요/g, '해라'], [/하십시오/g, '해라'], [/십시오/g, '라'], [/겁니다/g, '거다'], [/고요\./g, '고.'], [/당신은\(는\)|당신은/g, '너는'], [/당신과/g, '너와'], [/당신을/g, '너를'], [/당신에게/g, '너에게'], [/당신(의)?(?= )/g, '네'],
];
export const blunt = (t: string) => BLUNT.reduce((x, [a, b]) => x.replace(a, b), t);
const WELL = /good|great|fine|well|not bad|okay|좋|잘|괜찮|굿|최고|평화|хорош|отлич|нормальн|неплох|好|不错|很棒/i, ILL = /bad|terrible|awful|hard|struggl|tired|not (so |very )?(good|well)|안 ?좋|힘들|별로|최악|망|어렵|죽겠|나쁘|плох|ужасн|тяжел|трудн|不好|糟|难|累/i;
export const tongueOf = (t: string): Tongue => (/[가-힣ㄱ-ㅣ]/.test(t) ? 'ko' : /[а-яё]/i.test(t) ? 'ru' : /[\u4e00-\u9fff]/.test(t) && !/[\u3040-\u30ff]/.test(t) ? 'zh' : 'en');
const same = (x: string) => x;
const SAY: Record<Tongue, (en: string) => string> = { en: same, ko: same, ru: translator({}, CHAT.map(([en, ru]) => [en, ru])), zh: translator({}, CHAT.map(([en, , zh]) => [en, zh])) };

type Lines = Record<BotStyle, Partial<Record<Intent | 'peace_yes' | 'peace_no', Record<Mood, string[]>>>>;
type Bi = { en: Lines; ko: Lines };

// {n} = speaker's name, {me} = our name
const L: Bi = {
  en: {
    neutral: {
      greet: { friendly: ['Greetings, {n}. {me} wishes you a peaceful season.'], wary: ['Greetings, {n}. We are watching, but we are not your enemy.'], hostile: ['{n}. We speak, but our guard stays up.'] },
      threat: { friendly: ['We have no quarrel with you, {n}. Do not start one.'], wary: ['{me} does not want war. If you bring it, we will defend every border.'], hostile: ['You already attacked us. Try again and you will pay dearly.'] },
      trade: { friendly: ['Gladly. Send an offer through the Trade panel and we will look at it fairly.'], wary: ['A fair offer will be considered. Use the Trade panel.'], hostile: ['Trade with an aggressor? Stop attacking first.'] },
      ally: { friendly: ['{me} stays neutral, but you will always find an open door here.'], wary: ['We join no blocs. Peace with everyone is our policy.'], hostile: ['Allies do not invade each other. Prove it first.'] },
      insult: { friendly: ['Words cost nothing, {n}.'], wary: ['We will ignore that.'], hostile: ['Insults and invasions. We will remember both.'] },
      why: { friendly: ['We want quiet borders and fair trade. Nothing more.'], wary: ['Only peace and our own land.'], hostile: ['We want you off our land.'] },
      other: { friendly: ['Noted, {n}. {me} values good relations.'], wary: ['Understood.'], hostile: ['We hear you. Our answer depends on your armies, not your words.'] },
      peace_yes: { friendly: ['Peace it is. Let the past stay in the past.'], wary: ['Accepted. We forgive, and we hope you keep your word.'], hostile: ['Accepted. We forgive, and we hope you keep your word.'] },
      peace_no: { friendly: ['There is no war between us.'], wary: ['There is no war between us.'], hostile: ['Your troops still stand on our land. Withdraw, then we talk.'] },
    },
    merchant: {
      greet: { friendly: ['Welcome, {n}! {me} is always open for business.'], wary: ['Good day, {n}. What are you buying?'], hostile: ['Our markets are closed to you, {n}.'] },
      threat: { friendly: ['War is bad for business. Let us both stay rich instead.'], wary: ['Our fleets protect our trade. Think carefully.'], hostile: ['You already cost us a fortune. We have money for mercenaries too.'] },
      trade: { friendly: ['Now we are talking! Send an offer in the Trade panel. We pay well for oil and iron.'], wary: ['Every deal must profit both sides. Send your offer.'], hostile: ['No contracts with those who raid our cities.'] },
      ally: { friendly: ['A trade partnership? Gladly. Alliances are just long contracts.'], wary: ['Show us a few good deals first.'], hostile: ['Partners do not burn each other\'s warehouses.'] },
      insult: { friendly: ['Insults do not show up on the balance sheet.'], wary: ['Rude. Prices for you just went up.'], hostile: ['Your price just doubled.'] },
      why: { friendly: ['Profit, {n}. Simple as that.'], wary: ['Profit and safe sea lanes.'], hostile: ['Compensation for what you destroyed.'] },
      other: { friendly: ['Noted. Anything to trade?'], wary: ['Hm. Make it worth our while.'], hostile: ['Talk is cheap.'] },
      peace_yes: { friendly: ['Peace is profitable. Agreed.'], wary: ['Agreed. Contracts reopened.'], hostile: ['Agreed. Contracts reopened, but we keep the receipts.'] },
      peace_no: { friendly: ['We were never at war.'], wary: ['We were never at war.'], hostile: ['Not while your armies sit in our markets.'] },
    },
    opportunist: {
      greet: { friendly: ['{n}. Interesting times, aren\'t they?'], wary: ['Hello, {n}. Let us see how strong you really are.'], hostile: ['Ah, {n}. You look weaker than you think.'] },
      threat: { friendly: ['Bold words. We will see if your army matches them.'], wary: ['Threats from you? Look at your borders first.'], hostile: ['Come then. We were already coming for you.'] },
      trade: { friendly: ['Maybe. Send something worth our time.'], wary: ['Make an offer. A generous one.'], hostile: ['Why trade when we can take?'] },
      ally: { friendly: ['An alliance... against whom? Name the target.'], wary: ['We side with whoever is winning. Win first.'], hostile: ['Ally with the weak? No.'] },
      insult: { friendly: ['Careful. We remember who talks big.'], wary: ['Say that again when we are at your capital.'], hostile: ['Your words will make conquering you sweeter.'] },
      why: { friendly: ['Opportunity, {n}. We go where it is.'], wary: ['Whatever the weak cannot hold.'], hostile: ['Your land. You cannot hold it.'] },
      other: { friendly: ['We will consider it.'], wary: ['Hm.'], hostile: ['Your days are numbered.'] },
      peace_yes: { friendly: ['Fine. Peace, for now.'], wary: ['Fine. Peace, for now.'], hostile: ['Peace? Your army is strong enough to earn it. For now.'] },
      peace_no: { friendly: ['We are not at war.'], wary: ['We are not at war.'], hostile: ['Peace is for the strong. You are not.'] },
    },
    expansionist: {
      greet: { friendly: ['{n}. The Empire acknowledges you.'], wary: ['{n}. Enjoy your borders while they last.'], hostile: ['{n}. Our generals already have maps of your land.'] },
      threat: { friendly: ['Many have threatened the Empire. Their lands are ours now.'], wary: ['Then come. Our armies are ready.'], hostile: ['We accept your challenge.'] },
      trade: { friendly: ['Tribute is better than trade. But send your offer.'], wary: ['The Empire takes what it needs.'], hostile: ['We will take your oil, not buy it.'] },
      ally: { friendly: ['Kneel as a vassal and you will be spared.'], wary: ['The Empire has subjects, not allies.'], hostile: ['No.'] },
      insult: { friendly: ['Bold.'], wary: ['You will regret that.'], hostile: ['Noted. Your capital will burn first.'] },
      why: { friendly: ['Everything under one flag. Ours.'], wary: ['The world.'], hostile: ['Your land, {n}.'] },
      other: { friendly: ['The Empire has heard.'], wary: ['Hm.'], hostile: ['Prepare yourself.'] },
      peace_yes: { friendly: ['The Empire grants you peace. Remember who gave it.'], wary: ['The Empire grants you peace. Remember who gave it.'], hostile: ['Your strength earns a pause. Not forgiveness.'] },
      peace_no: { friendly: ['Peace is a gift the Empire gives to the strong.'], wary: ['Peace is a gift the Empire gives to the strong.'], hostile: ['Surrender is the only peace we offer.'] },
    },
    dictator: {
      greet: { friendly: ['The Supreme Leader welcomes you, {n}!'], wary: ['The Motherland is watching you, {n}.'], hostile: ['Spy! The Motherland sees through you, {n}.'] },
      threat: { friendly: ['Threats? Today the Leader is merciful. Tomorrow, who knows.'], wary: ['The Motherland trembles before no one!'], hostile: ['The glorious army will turn your cities to dust!'] },
      trade: { friendly: ['The Leader will graciously accept your goods. Send the offer.'], wary: ['Perhaps. If the price honours the Motherland.'], hostile: ['Tribute, not trade!'] },
      ally: { friendly: ['Yes! Together we will crush our enemies! Until further notice.'], wary: ['The Leader will think about it.'], hostile: ['An alliance with traitors? Never!'] },
      insult: { friendly: ['That joke will be forgotten. Once.'], wary: ['An insult to the Leader is an insult to the nation!'], hostile: ['For this insult, war!'] },
      why: { friendly: ['Glory for the Motherland!'], wary: ['Respect. And your oil.'], hostile: ['Your total submission.'] },
      other: { friendly: ['The Leader has noted your words.'], wary: ['Hm. Suspicious.'], hostile: ['Lies!'] },
      peace_yes: { friendly: ['In his wisdom, the Leader accepts peace!'], wary: ['In his wisdom, the Leader accepts peace!'], hostile: ['In his wisdom, the Leader accepts peace! Do not test him again.'] },
      peace_no: { friendly: ['There is no war today.'], wary: ['There is no war today.'], hostile: ['Peace with enemies of the state? Never!'] },
    },
  },
  ko: {
    neutral: {
      greet: { friendly: ['안녕하십니까, {n}. {me}은(는) 평화로운 관계를 바랍니다.'], wary: ['안녕하십니까, {n}. 지켜보고는 있지만 적은 아닙니다.'], hostile: ['{n}. 대화는 하겠지만 경계는 풀지 않겠습니다.'] },
      threat: { friendly: ['우리는 당신과 다툴 이유가 없습니다, {n}. 먼저 시작하지 마십시오.'], wary: ['{me}은(는) 전쟁을 원하지 않습니다. 하지만 쳐들어온다면 국경을 끝까지 지킬 겁니다.'], hostile: ['이미 우리를 공격했죠. 다시 한다면 대가를 치를 겁니다.'] },
      trade: { friendly: ['기꺼이요. 무역 창으로 제안을 보내주시면 공정하게 검토하겠습니다.'], wary: ['공정한 제안이라면 검토하겠습니다. 무역 창을 이용하세요.'], hostile: ['침략자와 거래요? 공격부터 멈추십시오.'] },
      ally: { friendly: ['{me}은(는) 중립을 지키지만, 당신에게 문은 늘 열려 있습니다.'], wary: ['우리는 어느 편에도 서지 않습니다. 모두와 평화가 원칙입니다.'], hostile: ['동맹은 서로 침공하지 않습니다. 먼저 증명하십시오.'] },
      insult: { friendly: ['말은 공짜죠, {n}.'], wary: ['못 들은 걸로 하겠습니다.'], hostile: ['모욕과 침공, 둘 다 기억하겠습니다.'] },
      why: { friendly: ['조용한 국경과 공정한 무역. 그게 전부입니다.'], wary: ['평화와 우리 땅뿐입니다.'], hostile: ['우리 땅에서 나가길 원합니다.'] },
      other: { friendly: ['잘 알겠습니다, {n}. {me}은(는) 좋은 관계를 소중히 여깁니다.'], wary: ['알겠습니다.'], hostile: ['들었습니다. 답은 말이 아니라 당신 군대에 달려 있습니다.'] },
      peace_yes: { friendly: ['좋습니다, 평화입니다. 지난 일은 묻어두죠.'], wary: ['받아들이겠습니다. 용서할 테니 약속을 지키십시오.'], hostile: ['받아들이겠습니다. 용서할 테니 약속을 지키십시오.'] },
      peace_no: { friendly: ['우리 사이에 전쟁은 없습니다.'], wary: ['우리 사이에 전쟁은 없습니다.'], hostile: ['당신 군대가 아직 우리 땅에 있습니다. 철수하면 이야기하죠.'] },
    },
    merchant: {
      greet: { friendly: ['어서 오세요, {n}! {me}은(는) 언제나 장사 중입니다.'], wary: ['안녕하세요, {n}. 뭘 사시겠습니까?'], hostile: ['당신에게 우리 시장은 닫혔습니다, {n}.'] },
      threat: { friendly: ['전쟁은 장사에 해롭습니다. 둘 다 부자로 지내죠.'], wary: ['우리 함대가 무역로를 지킵니다. 잘 생각하세요.'], hostile: ['이미 큰 손해를 봤습니다. 우리도 용병을 고용할 돈은 있습니다.'] },
      trade: { friendly: ['그렇죠! 무역 창으로 제안 보내세요. 석유와 철이면 값을 잘 쳐드립니다.'], wary: ['양쪽 다 이득이어야 합니다. 제안을 보내보세요.'], hostile: ['우리 도시를 약탈한 자와는 계약 안 합니다.'] },
      ally: { friendly: ['무역 동맹이요? 좋습니다. 동맹은 긴 계약일 뿐이죠.'], wary: ['좋은 거래 몇 번부터 보여주세요.'], hostile: ['동업자는 서로 창고를 불태우지 않습니다.'] },
      insult: { friendly: ['욕은 장부에 안 남습니다.'], wary: ['무례하군요. 당신 가격은 방금 올랐습니다.'], hostile: ['당신 가격은 두 배입니다.'] },
      why: { friendly: ['이윤이죠, {n}. 간단합니다.'], wary: ['이윤과 안전한 항로.'], hostile: ['당신이 부순 것에 대한 보상.'] },
      other: { friendly: ['알겠습니다. 거래할 거 있나요?'], wary: ['흠. 우리한테 득이 되게 해주세요.'], hostile: ['말로는 뭔들 못 하겠습니까.'] },
      peace_yes: { friendly: ['평화는 돈이 됩니다. 동의합니다.'], wary: ['동의합니다. 거래 재개합니다.'], hostile: ['동의합니다. 거래는 재개하지만 영수증은 보관하겠습니다.'] },
      peace_no: { friendly: ['우린 전쟁한 적 없습니다.'], wary: ['우린 전쟁한 적 없습니다.'], hostile: ['당신 군대가 우리 시장에 있는 한 안 됩니다.'] },
    },
    opportunist: {
      greet: { friendly: ['{n}. 재미있는 시절이죠?'], wary: ['안녕, {n}. 얼마나 강한지 한번 보죠.'], hostile: ['아, {n}. 생각보다 약해 보이는데요.'] },
      threat: { friendly: ['말은 세군요. 군대도 그만큼인지 보죠.'], wary: ['협박이요? 국경부터 챙기시죠.'], hostile: ['와보시죠. 어차피 우리가 가려던 참이었습니다.'] },
      trade: { friendly: ['글쎄요. 가치 있는 걸 보내보세요.'], wary: ['제안해보세요. 후하게.'], hostile: ['뺏을 수 있는데 왜 삽니까?'] },
      ally: { friendly: ['동맹이라… 누구를 칠 건데요? 목표를 대보세요.'], wary: ['우린 이기는 쪽에 섭니다. 먼저 이기세요.'], hostile: ['약자와 동맹? 사양합니다.'] },
      insult: { friendly: ['조심하세요. 큰소리친 사람은 기억합니다.'], wary: ['당신 수도 앞에서 다시 말해보시죠.'], hostile: ['그 말을 들으니 정복할 맛이 더 나는군요.'] },
      why: { friendly: ['기회죠, {n}. 기회 있는 곳으로 갑니다.'], wary: ['약자가 못 지키는 것 전부.'], hostile: ['당신 땅. 당신은 못 지킵니다.'] },
      other: { friendly: ['생각해보죠.'], wary: ['흠.'], hostile: ['당신에게 남은 날이 얼마 없습니다.'] },
      peace_yes: { friendly: ['좋습니다. 일단은 평화.'], wary: ['좋습니다. 일단은 평화.'], hostile: ['평화요? 당신 군대가 만만치 않으니, 일단은요.'] },
      peace_no: { friendly: ['우린 전쟁 중이 아닙니다.'], wary: ['우린 전쟁 중이 아닙니다.'], hostile: ['평화는 강자의 것입니다. 당신은 아니죠.'] },
    },
    expansionist: {
      greet: { friendly: ['{n}. 제국이 당신을 인정한다.'], wary: ['{n}. 지금 국경이나 실컷 봐둬라. 오래가진 않을 테니.'], hostile: ['{n}. 우리 장군들은 이미 당신 땅 지도를 펼쳐놨다.'] },
      threat: { friendly: ['제국을 협박한 자는 많았다. 그 땅은 지금 우리 것이다.'], wary: ['그럼 와라. 우리 군은 준비됐다.'], hostile: ['도전을 받아들이지.'] },
      trade: { friendly: ['무역보다 조공이 낫지. 그래도 제안은 보내봐라.'], wary: ['제국은 필요한 걸 가진다.'], hostile: ['당신 석유는 사는 게 아니라 빼앗을 것이다.'] },
      ally: { friendly: ['속국으로 무릎 꿇으면 살려주지.'], wary: ['제국에겐 동맹이 아니라 신하가 있을 뿐.'], hostile: ['거절한다.'] },
      insult: { friendly: ['대담하군.'], wary: ['후회하게 될 거다.'], hostile: ['기억해두지. 당신 수도부터 불태우겠다.'] },
      why: { friendly: ['온 세상을 한 깃발 아래. 우리 깃발 아래.'], wary: ['세계.'], hostile: ['당신 땅이다, {n}.'] },
      other: { friendly: ['잘 들었다.'], wary: ['흠.'], hostile: ['각오해라.'] },
      peace_yes: { friendly: ['제국이 평화를 허락한다. 누가 베풀었는지 기억해라.'], wary: ['제국이 평화를 허락한다. 누가 베풀었는지 기억해라.'], hostile: ['당신의 힘을 봐서 잠시 멈춰주마. 용서는 아니다.'] },
      peace_no: { friendly: ['평화는 제국이 강자에게만 주는 선물이다.'], wary: ['평화는 제국이 강자에게만 주는 선물이다.'], hostile: ['우리가 주는 평화는 항복뿐이다.'] },
    },
    dictator: {
      greet: { friendly: ['위대한 영도자께서 {n}을(를) 환영하신다!'], wary: ['조국이 당신을 지켜보고 있다, {n}.'], hostile: ['간첩이다! 조국은 다 알고 있다, {n}.'] },
      threat: { friendly: ['협박? 오늘은 영도자께서 자비로우시다. 내일은 모르지.'], wary: ['조국은 누구 앞에서도 떨지 않는다!'], hostile: ['영광스러운 군대가 당신 도시들을 잿더미로 만들 것이다!'] },
      trade: { friendly: ['영도자께서 당신 물자를 너그러이 받아주신다. 제안을 보내라.'], wary: ['조국의 위신에 맞는 값이라면 생각해보지.'], hostile: ['무역이 아니라 조공이다!'] },
      ally: { friendly: ['좋다! 함께 적을 쳐부수자! 별도 통보가 있을 때까지.'], wary: ['영도자께서 고려해보실 것이다.'], hostile: ['반역자와 동맹? 절대 안 된다!'] },
      insult: { friendly: ['그 농담은 한 번만 잊어주지.'], wary: ['영도자에 대한 모욕은 국가에 대한 모욕이다!'], hostile: ['이 모욕의 대가는 전쟁이다!'] },
      why: { friendly: ['조국의 영광을 위해!'], wary: ['존중. 그리고 당신 석유.'], hostile: ['당신의 완전한 굴복.'] },
      other: { friendly: ['영도자께서 당신 말을 새겨두셨다.'], wary: ['흠. 수상하군.'], hostile: ['거짓말!'] },
      peace_yes: { friendly: ['영도자께서 지혜로이 평화를 받아들이신다!'], wary: ['영도자께서 지혜로이 평화를 받아들이신다!'], hostile: ['영도자께서 평화를 받아들이신다! 다시는 시험하지 마라.'] },
      peace_no: { friendly: ['오늘은 전쟁이 없다.'], wary: ['오늘은 전쟁이 없다.'], hostile: ['국가의 적과 평화? 절대 없다!'] },
    },
  },
};

function moodToward(s: GameState, p: Player, o: string): Mood {
  const grudge = (p.botMemory?.grudges[o] ?? -99) >= s.turn - 3;
  if (grudge || isTarget(s, p, o)) return 'hostile';
  if (styleOf(p) === 'dictator') return p.botMemory?.mood === 'cordial' ? 'friendly' : 'wary';
  return styleOf(p) === 'neutral' || styleOf(p) === 'merchant' ? 'friendly' : 'wary';
}

/** Does this AI agree to bury the hatchet with `o`? */
function acceptsPeace(s: GameState, p: Player, o: string): boolean {
  const theirs = strength(s, o), ours = Math.max(1, strength(s, p.id));
  switch (styleOf(p)) {
    case 'neutral': return true;
    case 'merchant': return true;
    case 'opportunist': return theirs >= ours * 0.9;
    case 'expansionist': return theirs >= ours * 1.2;
    case 'dictator': return p.botMemory?.mood === 'cordial' || whim(p.id, s.turn, o, 'peace') < 0.35;
  }
}

/** Is this message for us? Private to us, or public and naming us (or nobody's name, then one AI answers). */
function addressedTo(s: GameState, p: Player, m: ChatMsg): boolean {
  if (m.to) return m.to.includes(p.id) && m.to.length <= 3;
  const text = m.text.toLowerCase();
  const bots = s.players.filter((x) => x.isBot && x.alive && !x.isIndependent);
  const named = bots.filter((b) => text.includes(b.name.toLowerCase()) || text.includes(b.name.toLowerCase().replace(/^ai\s+/, '')));
  if (named.length) return named.some((b) => b.id === p.id);
  if (/\b(all|everyone)\b|모두|다들|여러분|전부|(^|[^а-яё])все[мх]?([^а-яё]|$)|大家|所有人|各位/i.test(m.text)) return true;
  // general chatter: a single AI picks it up
  const pick = bots[Math.floor(whim(m.id, s.id) * bots.length)];
  return pick?.id === p.id;
}


type R = 'grain' | 'iron' | 'oil';
const RES: R[] = ['grain', 'iron', 'oil'];
const RES_RE: Record<R, RegExp> = { oil: /oil|석유|기름|нефт|石油/i, iron: /iron|철|желез|铁/i, grain: /grain|food|곡물|식량|밀|зерн|粮/i };
const RES_KO: Record<R, string> = { oil: '석유', iron: '철', grain: '곡물' };
const CHEAPER = /깎|싸게|할인|에누리|discount|cheaper|lower|less|скидк|дешевле|уступи|便宜|打折|少一点/i;
const GIVE_RE = /i('ll| will| can)? give|we('ll| will)? give|offer you|for you|줄게|줄께|드릴|드리|줄 수|줄테니|줄 테니|보내줄|넘겨|(я|мы) (дам|дадим|отда)|предлага|给你|我(们)?给|送你/i;
const ATTACK_RE = /attack|hit|invade|crush|war on|strike|destroy|공격|쳐|치자|칠래|침공|박살|밀어|없애|атак|напад|удар|уничтож|вторг|打|进攻|攻击|消灭|入侵/i;

/** Things this AI knows about `o` that are worth bringing up. */
function situation(s: GameState, p: Player, o: string, tongue: Tongue): string | null {
  const ko = tongue === 'ko';
  const plain = styleOf(p) === 'expansionist' || styleOf(p) === 'dictator';
  // proud regimes speak down to people
  const T = (k: string, e: string) => (ko ? (plain ? k.replace(/할 말입니까?/, '할 말이냐?').replace(/일입니다./, '일이다.').replace(/봤습니다./, '봤다.').replace(/않았습니다./, '않았다.').replace(/유효합니다./, '유효하다.').replace(/강하죠./, '강하다.').replace(/압니다./, '안다.') : k) : SAY[tongue](e));
  const mem = p.botMemory;
  const live = s.battles.filter((b) => b.stage !== 'done');
  const theyHit = live.find((b) => b.attacker === o && (b.defender === p.id || b.pool.includes(p.id)));
  if (theyHit) return T(`지금 ${TILES[theyHit.tile].name}에서 우리를 공격하고 있으면서 할 말입니까?`, `You are attacking us in ${TILES[theyHit.tile].name} right now, and you say this?`);
  const weHit = live.find((b) => b.attacker === p.id && b.defender === o);
  if (weHit) return T(`${TILES[weHit.tile].name}의 전투는 당신이 자초한 일입니다.`, `The battle in ${TILES[weHit.tile].name} is your own doing.`);
  const g = mem?.grudges[o];
  if (g !== undefined && g >= s.turn - 3) {
    const ago = s.turn - g;
    return ago === 0 ? T('이번 턴에 우리 땅을 친 걸 똑똑히 봤습니다.', 'We saw you strike our land this turn.')
      : T(`${ago}턴 전에 우리를 공격한 건 잊지 않았습니다.`, `We have not forgotten your attack ${ago} turn${ago > 1 ? 's' : ''} ago.`);
  }
  if ((mem?.pacts?.[o] ?? -99) >= s.turn - 2) return T('지난번 약속은 아직 유효합니다.', 'Our last agreement still stands.');
  if (styleOf(p) === 'dictator' && mem?.enemy && mem.enemy !== o) {
    const e = s.players.find((x) => x.id === mem.enemy)?.name;
    if (e) return T(`지금 조국의 적은 ${e}다.`, `The enemy of the people is ${e}.`);
  }
  const ratio = strength(s, p.id) / Math.max(1, strength(s, o));
  if (styleOf(p) === 'opportunist' || styleOf(p) === 'expansionist') {
    if (ratio > 1.4) return T('솔직히 우리 군이 훨씬 강하죠.', 'Frankly, our army is far stronger.');
    if (ratio < 0.7) return T('당신 군대가 만만치 않다는 건 압니다.', 'We know your army is no joke.');
  }
  return null;
}

/** Someone we would happily see fought, other than `o`. */
function favouriteTarget(s: GameState, p: Player, o: string): Player | undefined {
  return s.players.filter((x) => x.alive && !x.isIndependent && x.id !== p.id && x.id !== o && isTarget(s, p, x.id))
    .sort((a, b) => strength(s, a.id) - strength(s, b.id))[0];
}

/** A concrete swap: we give `give` of one resource for `take` of another. */
function dealFor(p: Player, wantFromUs: R | null, offeredToUs: R | null, asked?: number) {
  const res = p.res as Record<R, number>;
  let give: R, take: R;
  if (wantFromUs) {
    give = wantFromUs;
    take = offeredToUs && offeredToUs !== give ? offeredToUs : RES.filter((r) => r !== give).sort((a, b) => res[a] - res[b])[0];
  } else if (offeredToUs) {
    take = offeredToUs;
    give = RES.filter((r) => r !== take).sort((a, b) => res[b] - res[a])[0];
  } else {
    give = [...RES].sort((a, b) => res[b] - res[a])[0];
    take = RES.filter((r) => r !== give).sort((a, b) => res[a] - res[b])[0];
  }
  const rate = styleOf(p) === 'neutral' ? 0.75 : styleOf(p) === 'merchant' ? 1.25 : 1;
  const giveN = Math.min(asked && asked > 0 ? asked : 8, Math.floor(res[give] / (asked ? 2 : 3)));
  return { give, take, giveN, takeN: Math.max(1, Math.round(giveN * rate)), stock: res[give] };
}

const pick = (pool: string[], ...seed: (string | number)[]) => pool[Math.floor(whim(...seed) * pool.length)];

/** Reply to the oldest unanswered message from a person. Also records peace, pacts and grudges said in chat. */
export function chatAction(s: GameState, p: Player): Action | null {
  const mem = memoryOf(p);
  const seen = mem.chatSeen ?? 0;
  const now = Date.now();
  const msg = s.chat.find((m) => m.id > seen && m.from !== 'system' && m.from !== p.id && now - m.at < 120_000
    && !s.players.find((x) => x.id === m.from)?.isBot);
  if (!msg) return null;
  mem.chatSeen = msg.id;
  const thread = (mem.talk ??= {})[msg.from] ?? { n: 0 };
  const pending = thread.ask && thread.n > 0;
  if (!addressedTo(s, p, msg) && !(pending && (msg.to?.includes(p.id) || !msg.to) && (YES.test(msg.text) || NO.test(msg.text)))) {
    return { t: 'botMemory', memory: mem };
  }

  const from = s.players.find((x) => x.id === msg.from)!;
  const tongue = tongueOf(msg.text), ko = tongue === 'ko';
  const style = styleOf(p), plain = style === 'expansionist' || style === 'dictator';
  const T = (k: string, e: string) => (ko ? (plain ? blunt(k) : k) : SAY[tongue](e));
  const lang = ko ? L.ko : L.en;
  const text = msg.text;
  let mood = moodToward(s, p, from.id);
  const seed = [p.id, msg.id];
  const parts: string[] = [];
  let ask: typeof thread.ask;
  let about: string | undefined;
  let trade: Extract<Action, { t: 'botMemory' }>['trade'];
  const voice = (k: Intent | 'peace_yes' | 'peace_no', m = mood) => {
    const own = lang[style][k]?.[m], more = VOICE[style][m === 'hostile' ? k + '!' : k] ?? [];
    return line([...(own ?? (more.length ? [] : lang[style].other![m])).map((x) => (ko && plain ? blunt(x) : SAY[tongue](x))), ...more.map((x) => x[AT[tongue]])]);
  };
  /** One of several ways to say it: not one this person has heard lately. */
  const line = (pool: string[], v: Vars = {}) => {
    const said = (thread.said ??= []), id = (x: string) => Math.floor(whim(x) * 1e6), fresh = pool.filter((x) => !said.includes(id(x)));
    const x = pick(fresh.length ? fresh : pool, ...seed, 'v', thread.n, parts.length);
    said.push(id(x)); if (said.length > 14) said.splice(0, said.length - 14);
    return x.replace(/\{(\w+)\}/g, (_, k: string) => String({ n: from.name, me: p.name, ...v }[k] ?? ''));
  };
  const fact = (k: FactKey, v: Vars = {}) => line((FACT[k] as Fact[]).map((x) => (ko ? (plain ? x[2] : x[1]) : x[{ en: 0, ru: 3, zh: 4 }[tongue as 'en' | 'ru' | 'zh']])), v);
  const word = (x: Line) => x[AT[tongue]];
  const own = (k: string) => { const l = VOICE[style][k]; if (l?.length) parts.push(line(l.map(word))); };
  const promise = () => { (mem.pacts ??= {})[from.id] = s.turn; delete mem.grudges[from.id]; if (mem.enemy === from.id) mem.enemy = undefined; mood = 'wary'; };

  /** Things people ask about that have an answer in the state of the world. True when it was answered. */
  function topic(k: Intent): boolean {
    const nations = activeHumans(s), foe = mood === 'hostile';
    const live = s.battles.filter((b) => b.stage !== 'done');
    const mine = live.find((b) => b.attacker === p.id || b.defender === p.id), rival = mine && s.players.find((x) => x.id === (mine.attacker === p.id ? mine.defender : mine.attacker));
    const best = nations.map((x) => ({ x, v: [...victoryProgress(s, x)].sort((a, b) => b.value - a.value)[0] })).filter((x) => x.v).sort((a, b) => b.v.value - a.v.value);
    const road = (id: string) => word(ROADS[id] ?? ROADS.econ);
    const hit = from.id in (p.attackedBy ?? {}) ? p.attackedBy![from.id] : p.botMemory?.grudges[from.id];
    const rel = relationOf(s, p.id, from.id);
    switch (k) {
      case 'status':
        if (mine && rival) parts.push(fact('atWar', { x: rival.name, p: TILES[mine.tile].name }));
        else if (p.hunger || p.res.grain < foodNeed(s, p.id)) parts.push(fact('hungry'));
        else if ((p.stability ?? 60) < 40) parts.push(fact('uneasy'));
        else if (p.res.dev < 6 * priceOf(p)) parts.push(fact('poor'));
        else parts.push(fact('fine'));
        if (!foe) { parts.push(fact('backAsk')); ask = 'how'; }
        return true;
      case 'plans': {
        const fav = favouriteTarget(s, p, from.id), top = best.find((b) => b.x.id === p.id);
        own('plans');
        if (fav && !foe && (style === 'opportunist' || plain) && whim(p.id, msg!.id, 'tell') < 0.6) parts.push(fact('eyeing', { x: fav.name }));
        else if (top && top.v.value > 0.1) parts.push(fact('road', { w: road(top.v.id) }));
        return true;
      }
      case 'aboutme':
        if (alliesOf(s, p.id).includes(from.id)) parts.push(fact('ally'));
        else if (hit !== undefined && hit >= s.turn - 8) { parts.push(fact('hurt', { a: hit })); if (foe) parts.push(fact('mend')); }
        else if (foe) parts.push(fact('target'), fact('mend'));
        else parts.push(fact(rel >= 15 || (mood === 'friendly' && rel > -15) ? 'warm' : rel <= -25 ? 'cold' : 'cool'));
        return true;
      case 'leader': {
        const b = best[0];
        if (!b || b.v.value < 0.1) { parts.push(fact('early')); return true; }
        const v = { x: b.x.name, w: road(b.v.id), a: Math.round(b.v.value * 100) };
        parts.push(fact(b.x.id === from.id ? 'leadYou' : b.x.id === p.id ? 'leadMe' : 'lead', v));
        if (b.x.id !== from.id && b.x.id !== p.id && b.v.value >= 0.6) parts.push(fact('stopThem'));
        return true;
      }
      case 'economy': {
        const order = [...nations].sort((a, b) => (b.fin?.gdp ?? 0) - (a.fin?.gdp ?? 0)), at = order.findIndex((x) => x.id === p.id) + 1;
        parts.push(at === 1 ? fact('richest') : fact('rank', { a: at, b: order.length }));
        if (p.res.dev < 6 * priceOf(p)) parts.push(fact('poor')); else if (debtOf(p) > 30 * priceOf(p)) parts.push(fact('debts'));
        return true;
      }
      case 'nukes': {
        const has = (id: string) => Object.values(s.nukes ?? {}).some((n) => n.owner === id);
        parts.push(fact(has(p.id) ? 'nukeHave' : 'nukeNone'));
        if (has(from.id) && !has(p.id)) parts.push(fact('nukeYou'));
        return true;
      }
      case 'praise': case 'joke': case 'smalltalk': case 'who': case 'boast': own(k); return parts.length > 0;
      case 'laugh': parts.push(fact('laugh')); return true;
      case 'bye': parts.push(fact(foe ? 'byeFoe' : 'bye')); return true;
      case 'help': parts.push(fact(foe ? 'helpFoe' : 'helpNo')); return true;
      case 'advice': {
        const b = best.find((x) => x.x.id !== from.id && x.x.id !== p.id);
        parts.push(from.res.grain < foodNeed(s, from.id) * 2 ? fact('tipFood') : from.res.oil < 5 ? fact('tipOil') : (from.stability ?? 60) < 45 ? fact('tipCalm')
          : strength(s, from.id) < 8 ? fact('tipArmy') : b && b.v.value > 0.35 ? fact('tipLead', { x: b.x.name }) : fact('tipGood'));
        return true;
      }
      case 'enemies': {
        const name = (id?: string) => s.players.find((x) => x.id === id)?.name;
        const g = Object.entries(p.botMemory?.grudges ?? {}).filter(([o, t]) => t >= s.turn - 6 && o !== from.id && name(o)).sort((a, b) => b[1] - a[1])[0]?.[0] ?? p.botMemory?.enemy ?? rival?.id;
        const pal = alliesOf(s, p.id)[0];
        if (g && name(g) && g !== from.id) parts.push(fact('foes', { x: name(g)! }));
        else if (hit !== undefined && hit >= s.turn - 6) parts.push(fact('hurt', { a: hit }));
        else parts.push(fact('nobody'));
        if (pal && name(pal)) parts.push(fact('pals', { x: name(pal)! }));
        return true;
      }
      case 'blame':
        parts.push(hit !== undefined && !(p.id in (from.attackedBy ?? {})) ? fact('blameYou', { a: hit }) : p.id in (from.attackedBy ?? {}) || live.some((b) => b.attacker === p.id && b.defender === from.id) ? fact('blameMe') : fact('blameNone'));
        return true;
      case 'withdraw': {
        const f = live.find((b) => [b.attacker, b.defender].includes(p.id) && [b.attacker, b.defender].includes(from.id));
        parts.push(f ? fact('leaveFight', { p: TILES[f.tile].name }) : fact('leaveNo'));
        return true;
      }
      case 'doubt': { const t = p.botMemory?.pacts?.[from.id]; parts.push(t !== undefined && t >= s.turn - 6 ? fact('oathKept', { a: t }) : fact('oathNone')); return true; }
      case 'confused': parts.push(fact('plainly'), voice('why')); return true;
      case 'other': { const q = text.trim(); parts.push(q.length <= 24 && !/[<>"]/.test(q) ? fact('unsure', { q }) : voice('other')); return true; }
      default: return false;
    }
  }

  // other nations named in the message
  const others = s.players.filter((x) => x.id !== p.id && x.id !== from.id && !x.isIndependent && x.alive);
  const named = others.find((x) => { const n = x.name.toLowerCase(); return text.toLowerCase().includes(n) || text.toLowerCase().includes(n.replace(/^ai\s+/, '')); });

  let intent: Intent = intentOf(text);
  if (pending && YES.test(text)) intent = 'yes';
  else if (pending && NO.test(text)) intent = 'no';

  // ---- a reply to something we asked
  if (intent === 'yes' && thread.ask === 'trade') intent = 'trade';
  else if (intent === 'yes' && thread.ask === 'peace') intent = 'peace';
  else if (intent === 'yes' && thread.ask === 'join') {
    const x = s.players.find((y) => y.id === thread.about);
    if (x?.alive) {
      mem.focus = { id: x.id, until: s.turn + 2 }; promise();
      parts.push(T(`좋습니다. 함께 ${x.name}을(를) 칩시다. 앞으로 두 턴, 당신과 싸울 일은 없습니다.`, `Good. Together against ${x.name}. For the next two turns we will not fight you.`));
    } else parts.push(T('그 나라는 이미 끝났더군요. 다음 기회에.', 'That nation is already finished. Another time.'));
    intent = 'other'; thread.ask = undefined;
  } else if (intent === 'yes' || intent === 'no') {
    parts.push(intent === 'no'
      ? (mood === 'hostile' ? T('후회하게 될 겁니다.', 'You will regret that.') : T('아쉽군요. 마음이 바뀌면 말하십시오.', 'A pity. Tell us if you change your mind.'))
      : T('좋습니다.', 'Good.'));
    thread.ask = undefined;
  }

  // ---- a price was named, or a better one is asked for
  const goods = (r: ResKey) => word(GOODS[r]);
  const put = (give: ResKey, g: number, take: ResKey, t: number) => {
    thread.deal = { give, take, g, t, cut: thread.deal?.cut };
    if (!s.phase.startsWith('econ_')) { parts.push(fact('later')); return; }
    trade = { to: from.id, give: { res: { [give]: g }, units: [], cities: [] }, take: { res: { [take]: t }, units: [], cities: [] } };
    parts.push(fact('sent'));
  };
  const haggled = () => {
    const d = thread.deal;
    if (d && CHEAPER.test(text)) {
      const t = Math.max(1, Math.min(d.t - 1, Math.floor(d.t * 0.85)));
      const a = d.cut || t >= d.t ? null : weigh(s, p, from.id, { r: d.give, n: d.g }, { r: d.take, n: t });
      if (a?.kind !== 'yes') { parts.push(fact('cheapNo')); return true; }
      thread.deal = { ...d, cut: true };
      parts.push(fact('cheaper', { a: d.t, b: t, t: goods(d.take) }));
      put(d.give, d.g, d.take, t);
      return true;
    }
    const { give, want } = readOffer(text);
    if (!give?.n || !want?.n || give.r === want.r) return false;
    const a = weigh(s, p, from.id, { r: want.r, n: want.n }, { r: give.r, n: give.n });
    if (a.kind === 'no') { parts.push(fact('dealNo')); return true; }
    const v = { r: goods(want.r), t: goods(give.r) };
    parts.push(a.kind === 'yes' ? fact('dealYes', { ...v, a: a.give, b: a.take }) : a.kind === 'more' ? fact('dealMore', { ...v, a: give.n, b: a.take, c: a.give }) : fact('dealLess', { ...v, b: a.take, c: a.give }));
    thread.deal = undefined;
    put(want.r, a.give, give.r, a.take);
    return true;
  };

  // ---- the same question again
  if (!parts.length && thread.last === intent && thread.n > 0 && ['status', 'plans', 'aboutme', 'leader', 'economy', 'nukes', 'who', 'enemies', 'advice', 'why'].includes(intent)) parts.push(fact('again'));
  const lead = parts.length;   // what has been said so far only opens the answer
  thread.last = intent;
  if (intent === 'status' && ILL.test(text) && !/[?？]/.test(text)) parts.push(fact('howBad'));
  else if (thread.ask === 'how' && text.length < 40 && ['other', 'praise', 'status', 'yes', 'no', 'economy', 'smalltalk', 'confused', 'thanks'].includes(intent) && (ILL.test(text) || WELL.test(text))) { parts.push(fact(ILL.test(text) ? 'howBad' : 'howGood')); thread.ask = undefined; }
  else if (parts.length === lead && !named && topic(intent)) { /* answered */ } else if (lead && parts.length === lead) parts.length = 0;

  if (!parts.length && named && ATTACK_RE.test(text)) {
    // ---- "let's attack X"
    const x = named;
    const ratio = strength(s, from.id) + strength(s, p.id) > strength(s, x.id) * 1.2;
    if (style === 'neutral' || style === 'merchant') {
      parts.push(style === 'merchant' ? T(`${x.name}와(과) 전쟁하면 장사가 망합니다. 우린 빠지겠습니다.`, `War with ${x.name} is bad for business. Count us out.`)
        : T(`${p.name}은(는) 침략 전쟁에 끼지 않습니다. ${x.name}이(가) 먼저 치지 않는 한.`, `${p.name} joins no war of aggression, unless ${x.name} strikes first.`));
    } else if (mood === 'hostile') {
      parts.push(T(`${x.name}보다 당신부터 걱정하시죠.`, `Worry about yourself before ${x.name}.`));
    } else if (isTarget(s, p, x.id) || (mem.grudges[x.id] ?? -99) >= s.turn - 3 || (ratio && style !== 'dictator') || (style === 'dictator' && whim(p.id, msg.id, 'join') < 0.5)) {
      mem.focus = { id: x.id, until: s.turn + 2 }; promise();
      if (style === 'dictator') { mem.enemy = x.id; mem.enemySince = s.turn; }
      parts.push(style === 'dictator' ? T(`좋다! ${x.name}은(는) 이제 인민의 적이다! 우리 군이 움직인다.`, `Yes! ${x.name} is now an enemy of the people! Our army marches.`)
        : style === 'expansionist' ? T(`${x.name}의 땅은 제국이 가져가겠다. 당신은 옆에서 거들어라.`, `The Empire will take ${x.name}'s land. You may help.`)
        : T(`${x.name}라… 좋습니다. 우리도 두 턴 안에 칩니다. 그동안 당신과는 휴전입니다.`, `${x.name}... fine. We strike within two turns, and hold peace with you meanwhile.`));
    } else {
      parts.push(T(`${x.name}은(는) 지금 건드리기엔 너무 강합니다. 더 약해지면 다시 얘기하죠.`, `${x.name} is too strong to touch right now. Ask again when they weaken.`));
    }
  } else if (!parts.length && named) {
    // ---- "what about X?"
    const x = named;
    const g = mem.grudges[x.id];
    const r = strength(s, x.id) / Math.max(1, strength(s, p.id));
    if (g !== undefined && g >= s.turn - 3) parts.push(T(`${x.name}요? ${s.turn - g ? `${s.turn - g}턴 전에` : '이번 턴에'} 우리를 친 자들입니다. 믿지 마십시오.`, `${x.name}? They attacked us ${s.turn - g ? `${s.turn - g} turn(s) ago` : 'this turn'}. Do not trust them.`));
    else if (style === 'dictator' && mem.enemy === x.id) parts.push(T(`${x.name}은(는) 인민의 적이다!`, `${x.name} is an enemy of the people!`));
    else if (isTarget(s, p, x.id) && style !== 'neutral') parts.push(style === 'expansionist' ? T(`${x.name}은(는) 곧 제국의 일부가 될 것이다.`, `${x.name} will soon belong to the Empire.`) : T(`${x.name}요? 기회를 보고 있습니다.`, `${x.name}? We are watching for an opening.`));
    else parts.push(T(`${x.name}와는 지금 문제 없습니다.`, `We have no quarrel with ${x.name} right now.`));
    parts.push(r > 1.3 ? T(`군대는 우리보다 강하니 조심하시죠.`, `Their army is stronger than ours, so be careful.`)
      : r < 0.7 ? T(`군대는 우리보다 약하더군요.`, `Their army looks weaker than ours.`) : T('군사력은 우리와 비슷합니다.', 'Their army is about as strong as ours.'));
  } else if (!parts.length && intent === 'peace') {
    // ---- peace
    if (mood !== 'hostile') {
      promise();
      parts.push(voice('peace_no'), T('그래도 약속하죠. 앞으로 두 턴간 당신을 공격하지 않겠습니다.', 'Still, you have our word: no attack on you for two turns.'));
    } else if (acceptsPeace(s, p, from.id)) {
      promise();
      parts.push(voice('peace_yes'), T('두 턴간 공격하지 않겠습니다. 전장에서 평화를 제안하면 받아들이죠.', 'We will not attack you for two turns, and will accept peace on the battlefield.'));
    } else {
      parts.push(voice('peace_no'));
      const sit = situation(s, p, from.id, tongue);
      if (sit && sit !== thread.sit) { parts.push(sit); thread.sit = sit; }
    }
    thread.ask = undefined;
  } else if (!parts.length && intent === 'trade' && haggled()) {
    thread.ask = undefined;
  } else if (!parts.length && intent === 'trade') {
    // ---- trade, with a real offer
    const asked = readOffer(text).want?.n;
    const wants = RES.find((r) => RES_RE[r].test(text) && !GIVE_RE.test(text.split(RES_RE[r])[1] ?? '') && !GIVE_RE.test(text)) ?? null;
    const offers = GIVE_RE.test(text) ? RES.find((r) => RES_RE[r].test(text)) ?? null : null;
    if (mood === 'hostile' && style !== 'neutral') parts.push(voice('trade', 'hostile'));
    else {
      const d = dealFor(p, wants, offers, asked);
      const nm = (r: R) => (ko ? RES_KO[r] : r);
      if (d.giveN < 2) parts.push(T(`${nm(d.give)}은(는) 우리도 모자랍니다. 줄 게 없네요.`, `We are short of ${d.give} ourselves. Nothing to spare.`));
      else if (!s.phase.startsWith('econ_')) {
        parts.push(T(`${nm(d.give)} ${d.giveN}을(를) ${nm(d.take)} ${d.takeN}와(과) 바꾸는 건 어떻습니까? 경제 단계가 되면 무역 창으로 보내주세요.`, `How about ${d.giveN} ${d.give} for ${d.takeN} ${d.take}? Send it in the Trade panel during the economic phase.`));
      } else {
        thread.deal = { give: d.give, take: d.take, g: d.giveN, t: d.takeN };
        trade = { to: from.id, give: { res: { [d.give]: d.giveN }, units: [], cities: [] }, take: { res: { [d.take]: d.takeN }, units: [], cities: [] } };
        parts.push(T(`${nm(d.give)} ${d.giveN}을(를) 드리고 ${nm(d.take)} ${d.takeN}을(를) 받겠습니다. 방금 제안을 보냈으니 무역 창에서 확인하세요.`, `We give ${d.giveN} ${d.give} for ${d.takeN} ${d.take}. Offer sent, check your Trade panel.`));
      }
    }
    thread.ask = undefined;
  } else if (!parts.length && intent === 'strength') {
    const r = strength(s, p.id) / Math.max(1, strength(s, from.id));
    parts.push(style === 'dictator' ? T('조국의 군대는 무적이다! 당신 군대 따위는 상대도 안 된다.', 'The army of the Motherland is invincible! Yours is nothing.')
      : style === 'merchant' ? T('군대 얘기는 사양합니다. 다만 우리를 지킬 만큼은 있습니다.', 'We would rather not discuss armies. We have enough to defend ourselves.')
      : style === 'neutral' ? T('지킬 만큼은 있습니다. 그 이상은 필요 없고요.', 'Enough to defend ourselves. No more is needed.')
      : r > 1.3 ? T(`우리 군대가 당신보다 ${r >= 1.9 ? '두 배는' : '훨씬'} 강합니다.`, `Our army is ${r >= 1.9 ? 'twice' : 'well over'} yours.`)
      : r < 0.75 ? T('수는 당신이 많을지 몰라도, 싸움은 수로 하는 게 아닙니다.', 'You may have more troops. Numbers are not everything.')
      : T('비슷하죠. 그러니 서로 조심하는 게 좋겠습니다.', 'About even. Best we both stay careful.'));
  } else if (!parts.length && intent === 'sorry') {
    if (mood === 'hostile' && acceptsPeace(s, p, from.id)) { promise(); parts.push(T('사과는 받아들이겠습니다. 이번 한 번입니다.', 'Apology accepted. Once.')); }
    else if (mood === 'hostile') parts.push(T('사과로는 부족합니다. 군대를 빼십시오.', 'An apology is not enough. Pull your army back.'));
    else parts.push(T('사과할 일은 없었습니다.', 'There is nothing to apologise for.'));
  } else if (!parts.length && intent === 'thanks') {
    parts.push(mood === 'hostile' ? T('감사할 일은 없을 겁니다.', 'You will find little to thank us for.') : T('천만에요. 좋은 관계를 이어가죠.', 'You are welcome. Let us keep it that way.'));
  } else if (!parts.length) {
    // ---- greetings, threats, insults, questions: the nation's voice, then what is on its mind
    if ((intent === 'threat' || intent === 'insult') && (style === 'dictator' || style === 'expansionist') && whim(p.id, msg.id) < 0.5) {
      mem.grudges[from.id] = s.turn;
      if (style === 'dictator') { mem.enemy = from.id; mem.enemySince = s.turn; }
      mood = 'hostile';
    }
    parts.push(voice(intent));
    const sit = situation(s, p, from.id, tongue);
    if (sit && sit !== thread.sit && whim(p.id, msg.id, 'sit') < 0.8) { parts.push(sit); thread.sit = sit; }
  }

  // ---- keep the conversation going: one question back, now and then
  if (!thread.ask && !trade && parts.length < 3 && whim(p.id, msg.id, 'hook') < 0.6) {
    const fav = favouriteTarget(s, p, from.id);
    const d = dealFor(p, null, null);
    if (mood === 'hostile' && acceptsPeace(s, p, from.id)) { ask = 'peace'; parts.push(T('끝낼 생각이 있다면 휴전을 받아들이겠습니다. 어떻습니까?', 'If you want this to end, we would accept a truce. Well?')); }
    else if (mood !== 'hostile' && fav && style !== 'neutral' && style !== 'merchant') { ask = 'join'; about = fav.id; parts.push(T(`그건 그렇고, ${fav.name}을(를) 같이 치는 건 어떻습니까?`, `By the way, how about we hit ${fav.name} together?`)); }
    else if (mood !== 'hostile' && params(p).proposeTrades && d.giveN >= 3 && (p.res as Record<R, number>)[d.take] < 20) { ask = 'trade'; parts.push(T(`${RES_KO[d.take]}이(가) 좀 필요한데, ${RES_KO[d.give]}와(과) 바꾸시겠습니까?`, `We could use some ${d.take}. Swap for ${d.give}?`)); }
  }

  // "Hello! Got any oil?": the hello is returned too
  if (thread.n === 0 && intent !== 'greet' && mood !== 'hostile' && guess(text.split(/[.!?,\n。！？，]/)[0]).intent === 'greet') parts.unshift(fact('hi'));

  thread.n++;
  if (ask) { thread.ask = ask; thread.about = about; }
  mem.talk[from.id] = thread;
  return { t: 'botMemory', memory: mem, say: ko ? particles(parts.join(' ')) : parts.join(tongue === 'zh' ? '' : ' '), sayTo: msg.to ? [from.id] : undefined, trade };
}
