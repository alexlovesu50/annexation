// AI diplomacy talk: answers people who write to it, in the voice of its personality and according to
// how it actually feels about them (grudges, targets, relative strength). Replies in Korean to Korean.
import type { Action, BotStyle, ChatMsg, GameState, Player } from '../types';
import { isTarget, memoryOf, strength, styleOf, whim } from './personality';

type Intent = 'peace' | 'threat' | 'trade' | 'ally' | 'insult' | 'greet' | 'why' | 'other';
type Mood = 'hostile' | 'wary' | 'friendly';

const KW: [Intent, RegExp][] = [
  ['peace', /peace|truce|ceasefire|stop (the )?(war|attack|fight)|forgive|평화|휴전|정전|화해|그만|멈춰|용서/i],
  ['ally', /ally|alliance|together|team|join|partner|동맹|연합|같이|협력|손잡/i],
  ['threat', /attack|destroy|crush|invade|war|kill|nuke|surrender|die|공격|침공|전쟁|박살|없애|죽|항복|핵|쳐들어/i],
  ['trade', /trade|deal|offer|buy|sell|oil|iron|grain|exchange|거래|무역|교환|팔|사|석유|철|곡물|자원/i],
  ['insult', /stupid|idiot|weak|loser|dumb|바보|멍청|약해|약골|찌질|병신|ㅂㅅ|ㅋㅋ/i],
  ['why', /why|what do you want|\?|왜|뭘 원|뭐 원|어떻게 생각|원하는/i],
  ['greet', /^(hi|hello|hey|greetings|yo)\b|안녕|반가|하이|ㅎㅇ/i],
];

export function intentOf(text: string): Intent {
  for (const [k, re] of KW) if (re.test(text)) return k;
  return 'other';
}

const hasHangul = (t: string) => /[가-힣]/.test(t);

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
      greet: { friendly: ['안녕하십니까, {n}. {me}는 평화로운 관계를 바랍니다.'], wary: ['안녕하십니까, {n}. 지켜보고는 있지만 적은 아닙니다.'], hostile: ['{n}. 대화는 하겠지만 경계는 풀지 않겠습니다.'] },
      threat: { friendly: ['우리는 당신과 다툴 이유가 없습니다, {n}. 먼저 시작하지 마십시오.'], wary: ['{me}는 전쟁을 원하지 않습니다. 하지만 쳐들어온다면 국경을 끝까지 지킬 겁니다.'], hostile: ['이미 우리를 공격했죠. 다시 한다면 대가를 치를 겁니다.'] },
      trade: { friendly: ['기꺼이요. 무역 창으로 제안을 보내주시면 공정하게 검토하겠습니다.'], wary: ['공정한 제안이라면 검토하겠습니다. 무역 창을 이용하세요.'], hostile: ['침략자와 거래요? 공격부터 멈추십시오.'] },
      ally: { friendly: ['{me}는 중립을 지키지만, 당신에게 문은 늘 열려 있습니다.'], wary: ['우리는 어느 편에도 서지 않습니다. 모두와 평화가 원칙입니다.'], hostile: ['동맹은 서로 침공하지 않습니다. 먼저 증명하십시오.'] },
      insult: { friendly: ['말은 공짜죠, {n}.'], wary: ['못 들은 걸로 하겠습니다.'], hostile: ['모욕과 침공, 둘 다 기억하겠습니다.'] },
      why: { friendly: ['조용한 국경과 공정한 무역. 그게 전부입니다.'], wary: ['평화와 우리 땅뿐입니다.'], hostile: ['우리 땅에서 나가길 원합니다.'] },
      other: { friendly: ['잘 알겠습니다, {n}. {me}는 좋은 관계를 소중히 여깁니다.'], wary: ['알겠습니다.'], hostile: ['들었습니다. 답은 말이 아니라 당신 군대에 달려 있습니다.'] },
      peace_yes: { friendly: ['좋습니다, 평화입니다. 지난 일은 묻어두죠.'], wary: ['받아들이겠습니다. 용서할 테니 약속을 지키십시오.'], hostile: ['받아들이겠습니다. 용서할 테니 약속을 지키십시오.'] },
      peace_no: { friendly: ['우리 사이에 전쟁은 없습니다.'], wary: ['우리 사이에 전쟁은 없습니다.'], hostile: ['당신 군대가 아직 우리 땅에 있습니다. 철수하면 이야기하죠.'] },
    },
    merchant: {
      greet: { friendly: ['어서 오세요, {n}! {me}는 언제나 장사 중입니다.'], wary: ['안녕하세요, {n}. 뭘 사시겠습니까?'], hostile: ['당신에게 우리 시장은 닫혔습니다, {n}.'] },
      threat: { friendly: ['전쟁은 장사에 해롭습니다. 둘 다 부자로 지내죠.'], wary: ['우리 함대가 무역로를 지킵니다. 잘 생각하세요.'], hostile: ['이미 큰 손해를 봤습니다. 우리도 용병 살 돈은 있습니다.'] },
      trade: { friendly: ['그렇죠! 무역 창으로 제안 보내세요. 석유와 철이면 값을 잘 쳐드립니다.'], wary: ['양쪽 다 이득이어야 합니다. 제안을 보내보세요.'], hostile: ['우리 도시를 약탈한 자와는 계약 안 합니다.'] },
      ally: { friendly: ['무역 동맹이요? 좋습니다. 동맹은 긴 계약일 뿐이죠.'], wary: ['좋은 거래 몇 번부터 보여주세요.'], hostile: ['동업자는 서로 창고를 불태우지 않습니다.'] },
      insult: { friendly: ['욕은 장부에 안 남습니다.'], wary: ['무례하군요. 당신 가격은 방금 올랐습니다.'], hostile: ['당신 가격은 두 배입니다.'] },
      why: { friendly: ['이윤이죠, {n}. 간단합니다.'], wary: ['이윤과 안전한 항로.'], hostile: ['당신이 부순 것에 대한 보상.'] },
      other: { friendly: ['알겠습니다. 거래할 거 있나요?'], wary: ['흠. 우리한테 득이 되게 해주세요.'], hostile: ['말은 싸죠.'] },
      peace_yes: { friendly: ['평화는 돈이 됩니다. 동의합니다.'], wary: ['동의합니다. 거래 재개합니다.'], hostile: ['동의합니다. 거래는 재개하지만 영수증은 보관하겠습니다.'] },
      peace_no: { friendly: ['우린 전쟁한 적 없습니다.'], wary: ['우린 전쟁한 적 없습니다.'], hostile: ['당신 군대가 우리 시장에 있는 한 안 됩니다.'] },
    },
    opportunist: {
      greet: { friendly: ['{n}. 재미있는 시절이죠?'], wary: ['안녕, {n}. 얼마나 강한지 한번 보죠.'], hostile: ['아, {n}. 생각보다 약해 보이는데요.'] },
      threat: { friendly: ['말은 세군요. 군대도 그만큼인지 보죠.'], wary: ['협박이요? 국경부터 챙기시죠.'], hostile: ['와보시죠. 어차피 우리가 가려던 참이었습니다.'] },
      trade: { friendly: ['글쎄요. 가치 있는 걸 보내보세요.'], wary: ['제안해보세요. 후하게.'], hostile: ['뺏을 수 있는데 왜 삽니까?'] },
      ally: { friendly: ['동맹이라… 누구를 칠 건데요? 목표를 대보세요.'], wary: ['우린 이기는 쪽에 섭니다. 먼저 이기세요.'], hostile: ['약자와 동맹? 사양합니다.'] },
      insult: { friendly: ['조심하세요. 큰소리친 사람은 기억합니다.'], wary: ['당신 수도 앞에서 다시 말해보시죠.'], hostile: ['그 말 덕분에 정복이 더 달콤하겠군요.'] },
      why: { friendly: ['기회죠, {n}. 기회 있는 곳으로 갑니다.'], wary: ['약자가 못 지키는 것 전부.'], hostile: ['당신 땅. 당신은 못 지킵니다.'] },
      other: { friendly: ['생각해보죠.'], wary: ['흠.'], hostile: ['얼마 안 남았습니다.'] },
      peace_yes: { friendly: ['좋습니다. 일단은 평화.'], wary: ['좋습니다. 일단은 평화.'], hostile: ['평화요? 당신 군대가 만만치 않으니, 일단은요.'] },
      peace_no: { friendly: ['우린 전쟁 중이 아닙니다.'], wary: ['우린 전쟁 중이 아닙니다.'], hostile: ['평화는 강자의 것입니다. 당신은 아니죠.'] },
    },
    expansionist: {
      greet: { friendly: ['{n}. 제국이 당신을 인정한다.'], wary: ['{n}. 국경을 즐겨둬라. 오래가진 않을 테니.'], hostile: ['{n}. 우리 장군들은 이미 당신 땅 지도를 펼쳐놨다.'] },
      threat: { friendly: ['제국을 협박한 자는 많았다. 그 땅은 지금 우리 것이다.'], wary: ['그럼 와라. 우리 군은 준비됐다.'], hostile: ['도전을 받아들이지.'] },
      trade: { friendly: ['무역보다 조공이 낫지. 그래도 제안은 보내봐라.'], wary: ['제국은 필요한 걸 가진다.'], hostile: ['당신 석유는 사는 게 아니라 빼앗을 것이다.'] },
      ally: { friendly: ['속국으로 무릎 꿇으면 살려주지.'], wary: ['제국에겐 동맹이 아니라 신하가 있을 뿐.'], hostile: ['거절한다.'] },
      insult: { friendly: ['대담하군.'], wary: ['후회하게 될 거다.'], hostile: ['기억해두지. 당신 수도부터 불태우겠다.'] },
      why: { friendly: ['하나의 깃발 아래 모든 것. 우리 깃발.'], wary: ['세계.'], hostile: ['당신 땅이다, {n}.'] },
      other: { friendly: ['제국이 들었다.'], wary: ['흠.'], hostile: ['각오해라.'] },
      peace_yes: { friendly: ['제국이 평화를 허락한다. 누가 베풀었는지 기억해라.'], wary: ['제국이 평화를 허락한다. 누가 베풀었는지 기억해라.'], hostile: ['당신의 힘이 잠시 휴전을 샀다. 용서는 아니다.'] },
      peace_no: { friendly: ['평화는 제국이 강자에게만 주는 선물이다.'], wary: ['평화는 제국이 강자에게만 주는 선물이다.'], hostile: ['우리가 주는 평화는 항복뿐이다.'] },
    },
    dictator: {
      greet: { friendly: ['위대한 영도자께서 {n}을 환영하신다!'], wary: ['조국이 당신을 지켜보고 있다, {n}.'], hostile: ['간첩이다! 조국은 다 알고 있다, {n}.'] },
      threat: { friendly: ['협박? 오늘은 영도자께서 자비로우시다. 내일은 모르지.'], wary: ['조국은 누구 앞에서도 떨지 않는다!'], hostile: ['영광스러운 군대가 당신 도시들을 잿더미로 만들 것이다!'] },
      trade: { friendly: ['영도자께서 당신 물자를 너그러이 받아주신다. 제안을 보내라.'], wary: ['조국의 위신에 맞는 값이라면 생각해보지.'], hostile: ['무역이 아니라 조공이다!'] },
      ally: { friendly: ['좋다! 함께 적을 쳐부수자! 별도 통보가 있을 때까지.'], wary: ['영도자께서 고려해보실 것이다.'], hostile: ['반역자와 동맹? 절대 안 된다!'] },
      insult: { friendly: ['그 농담은 한 번만 잊어주지.'], wary: ['영도자에 대한 모욕은 국가에 대한 모욕이다!'], hostile: ['이 모욕의 대가는 전쟁이다!'] },
      why: { friendly: ['조국의 영광을 위해!'], wary: ['존중. 그리고 당신 석유.'], hostile: ['당신의 완전한 굴복.'] },
      other: { friendly: ['영도자께서 당신 말을 기록하셨다.'], wary: ['흠. 수상하군.'], hostile: ['거짓말!'] },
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
  if (/\b(all|everyone)\b|모두|다들|여러분|전부/i.test(m.text)) return true;
  // general chatter: a single AI picks it up
  const pick = bots[Math.floor(whim(m.id, s.id) * bots.length)];
  return pick?.id === p.id;
}

const fill = (t: string, n: string, me: string) => t.replaceAll('{n}', n).replaceAll('{me}', me);

/** Reply to the oldest unanswered message from a person. Also records peace and grudges said in chat. */
export function chatAction(s: GameState, p: Player): Action | null {
  const mem = memoryOf(p);
  const seen = mem.chatSeen ?? 0;
  const now = Date.now();
  const msg = s.chat.find((m) => m.id > seen && m.from !== 'system' && m.from !== p.id && now - m.at < 120_000
    && !s.players.find((x) => x.id === m.from)?.isBot);
  if (!msg) return null;
  mem.chatSeen = msg.id;
  if (!addressedTo(s, p, msg)) return { t: 'botMemory', memory: mem };

  const from = s.players.find((x) => x.id === msg.from)!;
  const lang = hasHangul(msg.text) ? L.ko : L.en;
  const style = styleOf(p);
  let mood = moodToward(s, p, from.id);
  let intent: Intent | 'peace_yes' | 'peace_no' = intentOf(msg.text);

  if (intent === 'peace') {
    if (mood !== 'hostile') intent = 'peace_no';  // "no war between us"
    else if (acceptsPeace(s, p, from.id)) { intent = 'peace_yes'; delete mem.grudges[from.id]; if (mem.enemy === from.id) mem.enemy = undefined; }
    else intent = 'peace_no';
  }
  // threats and insults sour proud nations
  if ((intent === 'threat' || intent === 'insult') && (style === 'dictator' || style === 'expansionist') && whim(p.id, msg.id) < 0.5) {
    mem.grudges[from.id] = s.turn;
    if (style === 'dictator') { mem.enemy = from.id; mem.enemySince = s.turn; }
    mood = 'hostile';
  }

  const pool = lang[style][intent]?.[mood] ?? lang[style].other![mood];
  const say = fill(pool[Math.floor(whim(p.id, msg.id, 'line') * pool.length)], from.name, p.name);
  return { t: 'botMemory', memory: mem, say, sayTo: msg.to ? [from.id] : undefined };
}
