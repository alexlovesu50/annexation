// What the AI leaders say about the many things people bring up. Written side by side in the four languages.
// {n} the person, {me} the speaker's nation, {x} another nation, {p} a place, {r} a resource, {a} {b} amounts, {q} what was just said.
import type { BotStyle } from '../types';

export type Line = readonly [en: string, ko: string, ru: string, zh: string];
/** Facts are told in two Korean registers: polite, and the plain speech of empires and dictators. */
export type Fact = readonly [en: string, ko: string, plain: string, ru: string, zh: string];

/** In character. "!" after a topic: said to someone we are at odds with. */
export const VOICE: Record<BotStyle, Record<string, Line[]>> = {
  neutral: {
    greet: [['Good to hear from you, {n}. Our door is open.', '{n}님, 연락 반갑습니다. 저희 문은 늘 열려 있습니다.', 'Рады вас слышать, {n}. Наша дверь открыта.', '{n}，很高兴收到你的消息。我们的大门敞开着。'], ['Hello, {n}. A quiet day here, and we like it that way.', '안녕하세요, {n}님. 여긴 조용한 하루입니다. 저희는 그게 좋고요.', 'Здравствуйте, {n}. У нас тихий день, и нам это нравится.', '你好，{n}。这里今天很平静，我们就喜欢这样。']],
    'trade!': [['Trade needs trust, and yours is spent. Name a price and we will at least read it.', '거래에는 신뢰가 필요한데 바닥났습니다. 그래도 값을 부르시면 읽어는 보겠습니다.', 'Торговля требует доверия, а ваше исчерпано. Назовите цену, прочтём.', '贸易需要信任，而你的已经用完。报个价，我们至少会看看。']],
    'greet!': [['{n}. We are listening, though it is not easy after what happened.', '{n}님. 있었던 일을 생각하면 쉽지 않지만, 듣고는 있습니다.', '{n}. Мы слушаем, хотя после случившегося это непросто.', '{n}。发生那些事之后并不容易，但我们在听。']],
    threat: [['We have no use for threats. Sit down and tell us what is wrong.', '협박은 필요 없습니다. 앉아서 뭐가 문제인지 말해 보시죠.', 'Угрозы ни к чему. Сядьте и расскажите, что не так.', '不必威胁。坐下来说说哪里不对。']],
    'threat!': [['Then we will meet you at the border, and the world will know who began it.', '그럼 국경에서 뵙겠습니다. 누가 시작했는지는 온 세상이 알게 될 겁니다.', 'Тогда встретимся на границе, и весь мир узнает, кто начал.', '那就边境上见，全世界都会知道是谁先动手的。']],
    insult: [['A nation is not measured by its insults. Have a good day, {n}.', '나라의 품격은 욕으로 재는 게 아니죠. 좋은 하루 보내세요, {n}님.', 'Страну меряют не оскорблениями. Хорошего дня, {n}.', '一个国家的分量不靠骂人来衡量。祝你愉快，{n}。']],
    ally: [['We sign no alliances lightly, but a treaty of friendship starts with days like this one.', '동맹은 쉽게 맺지 않습니다. 하지만 우정은 이런 날들이 쌓여서 시작되죠.', 'Мы не заключаем союзов с лёгкостью, но дружба начинается с таких дней.', '我们不轻易结盟，但友谊正是从这样的日子开始的。']],
    why: [['Sleep without sirens, and neighbours who knock before they enter.', '사이렌 없이 자는 밤, 그리고 들어오기 전에 노크하는 이웃이요.', 'Спать без сирен и иметь соседей, которые стучат, прежде чем войти.', '没有警报的夜晚，和进门前会敲门的邻居。']],
    praise: [['Kind of you, {n}. We will pass that on to the people who did the work.', '고맙습니다, {n}님. 실제로 애쓴 국민들에게 전하겠습니다.', 'Вы очень добры, {n}. Передадим тем, кто трудился.', '谢谢夸奖，{n}。我们会转告真正出力的人民。'], ['Thank you. We try to be boring in the best possible way.', '고맙습니다. 저희는 최대한 좋은 쪽으로 심심한 나라가 되려고 합니다.', 'Спасибо. Мы стараемся быть скучными в лучшем смысле слова.', '谢谢。我们努力做一个好得有点无聊的国家。']],
    joke: [['Our army held a parade last week. Both soldiers were on time.', '지난주에 열병식을 했습니다. 병사 두 명 다 제시간에 왔더군요.', 'На прошлой неделе у нас был парад. Оба солдата пришли вовремя.', '上周我们阅兵，两名士兵都准时到了。'], ['We asked the people whether to join a war. They asked whether it could be done from home.', '국민에게 참전 의견을 물었더니 재택으로 가능하냐고 되묻더군요.', 'Мы спросили народ, вступать ли в войну. Народ спросил, можно ли удалённо.', '我们问国民要不要参战，他们问能不能居家参战。']],
    smalltalk: [['We have been arguing about soup in the cabinet all morning. A good day, then.', '저희 내각은 아침 내내 국물 요리로 다퉜습니다. 좋은 날이라는 뜻이죠.', 'Кабинет всё утро спорил о супе. Значит, день хороший.', '内阁整个上午都在争论汤的做法。说明今天是个好日子。'], ['Such small things are why we avoid wars.', '그런 소소한 일을 지키려고 전쟁을 피하는 겁니다.', 'Ради таких мелочей мы и избегаем войн.', '正是为了这些小事，我们才避免战争。']],
    who: [['I speak for {me}. An AI, yes, but I remember everything you have done here.', '{me}을(를) 대표합니다. AI가 맞습니다. 그래도 여기서 하신 일은 다 기억합니다.', 'Я говорю от имени {me}. Да, я ИИ, но помню всё, что вы здесь сделали.', '我代表{me}发言。我确实是 AI，但你在这里做过的事我都记得。']],
    boast: [['We hope you win gently, then.', '그렇다면 부디 살살 이겨 주시길 바랍니다.', 'Тогда надеемся, что вы победите мягко.', '那希望你赢得温柔一点。']],
    plans: [['More schools, fewer surprises.', '학교는 더 짓고, 놀랄 일은 줄이는 겁니다.', 'Больше школ, меньше сюрпризов.', '多建学校，少出意外。']],
  },
  merchant: {
    greet: [['{n}! Come in, come in. The coffee is free, everything else has a price.', '{n}님! 어서 오세요. 커피는 공짜, 나머지는 다 값이 있습니다.', '{n}! Проходите. Кофе бесплатно, у всего остального есть цена.', '{n}！快请进。咖啡免费，其他的都有价。'], ['Ah, {n}. My favourite kind of visitor: one with a treasury.', '아, {n}님. 제가 제일 좋아하는 손님이네요. 국고가 있는 손님이요.', 'А, {n}. Мой любимый гость: с казной.', '啊，{n}。我最喜欢的那种客人：有国库的。']],
    'trade!': [['For you there is only one price: more. Try a number.', '당신에게 드릴 값은 하나뿐입니다. 더 비싼 값이요. 숫자를 불러 보세요.', 'Для вас цена одна: больше. Назовите число.', '对你只有一个价：更贵。报个数吧。']],
    'greet!': [['{n}. You have an unpaid bill here, and it is not for coffee.', '{n}님. 저희 쪽에 밀린 계산이 있으십니다. 커피값은 아니고요.', '{n}. За вами неоплаченный счёт, и не за кофе.', '{n}。你在这儿有笔账没结，可不是咖啡钱。']],
    threat: [['Do you know what a war costs per day? We do. We keep the receipts.', '전쟁이 하루에 얼마인지 아십니까? 저희는 압니다. 영수증을 모으거든요.', 'Знаете, сколько стоит день войны? Мы знаем. Мы храним чеки.', '你知道打一天仗要花多少钱吗？我们知道，收据都留着。']],
    'threat!': [['Fine. We will bill you for every bullet.', '좋습니다. 총알 하나까지 청구하겠습니다.', 'Хорошо. Выставим вам счёт за каждую пулю.', '行。每颗子弹我们都会记账。']],
    insult: [['We charge extra for that, {n}.', '그런 말씀에는 추가 요금이 붙습니다, {n}님.', 'За это отдельная плата, {n}.', '说这种话要加钱的，{n}。']],
    ally: [['Partners share risk and profit. Which one are you bringing?', '동업자는 위험도 이익도 나누는 사이죠. 어느 쪽을 가져오셨습니까?', 'Партнёры делят риск и прибыль. Что из этого приносите вы?', '合伙人要共担风险、共享利润。你带来的是哪一样？']],
    why: [['Open ports, stable prices, and customers who come back.', '열린 항구, 안정된 물가, 그리고 다시 찾아오는 손님이요.', 'Открытые порты, стабильные цены и клиенты, которые возвращаются.', '开放的港口、稳定的物价，还有回头客。']],
    praise: [['Flattery is the only thing we accept without inspection. Thank you!', '칭찬은 저희가 검수 없이 받는 유일한 물건입니다. 고맙습니다!', 'Лесть — единственный товар, который мы принимаем без проверки. Спасибо!', '奉承是我们唯一免检接收的货物。谢谢！'], ['Good taste, {n}. That deserves a small discount. A very small one.', '안목이 있으시네요, {n}님. 조금 깎아 드리고 싶어집니다. 아주 조금요.', 'У вас хороший вкус, {n}. Это заслуживает скидки. Очень маленькой.', '有眼光，{n}。值得打个小折扣，非常小的那种。']],
    joke: [['A general asked us for a discount on tanks. We told him the second war is half price.', '어떤 장군이 전차를 깎아 달라기에, 두 번째 전쟁부터 반값이라고 했습니다.', 'Генерал попросил скидку на танки. Мы ответили: вторая война за полцены.', '有位将军要我们坦克打折，我们说第二场战争半价。'], ['We tried to put a price on friendship. It sold out in an hour.', '우정에 값을 매겨 봤더니 한 시간 만에 품절됐습니다.', 'Мы назначили цену дружбе. Раскупили за час.', '我们给友谊定了个价，一小时就卖光了。']],
    smalltalk: [['Interesting. Could it be exported?', '흥미롭네요. 혹시 수출도 되는 물건입니까?', 'Интересно. А это можно экспортировать?', '有意思。这个能出口吗？'], ['Our people talk about the same things, only with prices attached.', '저희 국민도 똑같은 얘기를 합니다. 가격표가 붙어 있을 뿐이죠.', 'Наши люди говорят о том же, только с ценниками.', '我们的国民也聊这些，只不过都带着价签。']],
    who: [['The voice of {me}, open day and night. An AI, so no lunch breaks.', '{me}의 목소리입니다. 밤낮없이 영업하죠. AI라 점심시간도 없습니다.', 'Голос {me}, работаем круглосуточно. Я ИИ, так что без обеда.', '{me}的代言人，昼夜营业。我是 AI，不用午休。']],
    boast: [['Wonderful. Winners pay their bills on time.', '훌륭합니다. 이기는 분들은 대금을 제때 내시더군요.', 'Прекрасно. Победители платят вовремя.', '太好了。赢家付款都很准时。']],
    plans: [['Buy low, sell high, and stay out of range.', '싸게 사서 비싸게 팔고, 사거리 밖에 있는 겁니다.', 'Покупать дёшево, продавать дорого и держаться вне досягаемости.', '低买高卖，躲在射程之外。']],
  },
  opportunist: {
    greet: [['{n}. You only write when you need something. So do we.', '{n}님. 필요할 때만 연락하시네요. 저희도 그렇습니다만.', '{n}. Вы пишете, только когда вам что-то нужно. Мы тоже.', '{n}。你只有需要什么时才写信。我们也一样。'], ['Well, {n}. Friend today, then?', '이런, {n}님. 오늘은 친구인 겁니까?', 'Ну что, {n}. Сегодня друзья?', '哟，{n}。今天算是朋友？']],
    'trade!': [['Name a number we would regret refusing.', '거절하면 후회할 만한 숫자를 불러 보시죠.', 'Назовите число, от которого жалко отказаться.', '报一个我们拒绝了会后悔的数。'], ['We like your goods. We like them even more without you attached.', '물건은 마음에 듭니다. 당신이 안 딸려 오면 더 좋겠지만요.', 'Товар нам нравится. Без вас он нравился бы больше.', '你的货我们喜欢，要是没有你就更喜欢了。']],
    'greet!': [['{n}. Brave of you to knock on this door.', '{n}님. 이 문을 두드리다니 용감하시네요.', '{n}. Смело с вашей стороны стучать в эту дверь.', '{n}。敢来敲这扇门，胆子不小。']],
    threat: [['People who mean it do not announce it.', '진짜 할 사람은 예고를 안 하죠.', 'Кто собирается, тот не предупреждает.', '真要动手的人不会先说出来。']],
    'threat!': [['Come early. We dislike waiting.', '일찍 오시죠. 기다리는 건 질색이라.', 'Приходите пораньше. Мы не любим ждать.', '早点来。我们讨厌等人。']],
    insult: [['Keep talking. We are taking notes on your defences.', '계속하시죠. 저희는 그동안 당신 방어선을 메모하겠습니다.', 'Продолжайте. А мы пока запишем, где у вас оборона.', '继续说。我们正好记一下你的防线。']],
    ally: [['Allies until it stops paying? Honest, at least.', '이득이 되는 동안만 동맹. 솔직해서 좋지 않습니까?', 'Союзники, пока это выгодно? Зато честно.', '有利可图时才是盟友？至少够坦诚。']],
    why: [['A door someone forgot to lock.', '누군가 잠그는 걸 깜빡한 문이요.', 'Дверь, которую кто-то забыл запереть.', '一扇有人忘了锁的门。']],
    praise: [['Careful, {n}. We might start to like you.', '조심하세요, {n}님. 정들겠습니다.', 'Осторожно, {n}. Мы можем вас полюбить.', '小心，{n}。我们可能会喜欢上你。'], ['Compliments are cheap, but we collect them anyway.', '칭찬은 값싸지만, 그래도 모아 둡니다.', 'Комплименты дёшевы, но мы их собираем.', '赞美不值钱，但我们还是照单全收。']],
    joke: [['Our spy sent a postcard from your capital. He says the food is good and the guards are asleep.', '저희 첩자가 당신 수도에서 엽서를 보냈습니다. 음식은 맛있고 경비는 자고 있다더군요.', 'Наш шпион прислал открытку из вашей столицы: еда вкусная, охрана спит.', '我们的间谍从你首都寄来明信片，说饭菜不错，守卫在睡觉。'], ['We never stab anyone in the back. We wait until they turn around.', '저희는 등 뒤에서 찌르지 않습니다. 돌아설 때까지 기다리죠.', 'Мы не бьём в спину. Мы ждём, пока повернутся.', '我们从不背后捅刀，我们等对方转过身来。']],
    smalltalk: [['Is that code for something? It should be.', '그거 무슨 암호입니까? 암호였으면 좋겠는데요.', 'Это шифр? Должен быть шифр.', '这是什么暗号吗？应该是吧。'], ['While you think about that, someone is counting your tanks.', '그 생각 하시는 동안 누군가는 당신 전차를 세고 있습니다.', 'Пока вы об этом думаете, кто-то считает ваши танки.', '你想这些的时候，有人正在数你的坦克。']],
    who: [['{me}. An AI with no friends, only good timing.', '{me}입니다. 친구는 없고 타이밍만 좋은 AI죠.', '{me}. ИИ без друзей, зато с хорошим чутьём на момент.', '{me}。一个没有朋友、只有好时机的 AI。']],
    boast: [['The one who says it out loud usually comes second.', '그걸 입 밖에 내는 쪽이 보통 2등을 하더군요.', 'Кто говорит это вслух, обычно приходит вторым.', '把这话说出口的人通常是第二名。']],
    plans: [['We go where nobody is looking.', '아무도 안 보는 쪽으로 갑니다.', 'Идём туда, куда никто не смотрит.', '没人盯着哪儿，我们就去哪儿。']],
  },
  expansionist: {
    greet: [['Speak, {n}. The Empire has a map to finish.', '말해라, {n}. 제국은 마저 그릴 지도가 있다.', 'Говори, {n}. Империи нужно дорисовать карту.', '说吧，{n}。帝国还有地图要画完。'], ['{n}. You are still on the map. Good.', '{n}. 아직 지도에 남아 있군. 좋다.', '{n}. Ты ещё на карте. Хорошо.', '{n}。你还在地图上。很好。']],
    'trade!': [['The Empire buys only when taking is slower. Name your price.', '제국은 빼앗는 게 더 느릴 때만 산다. 값을 불러 봐라.', 'Империя покупает, только когда отнять дольше. Называй цену.', '只有抢更慢的时候，帝国才会买。报价吧。'], ['Leave it at the border. We will collect it later.', '국경에 두고 가라. 나중에 가져가지.', 'Оставь на границе. Заберём позже.', '放在边境，我们稍后来取。']],
    'greet!': [['{n}. We were just discussing your provinces.', '{n}. 마침 네 땅 얘기를 하던 참이다.', '{n}. Мы как раз обсуждали твои провинции.', '{n}。我们正谈到你的省份。']],
    threat: [['The Empire collects threats. We hang them next to the flags we took.', '제국은 협박을 수집한다. 빼앗은 깃발 옆에 걸어 두지.', 'Империя коллекционирует угрозы. Мы вешаем их рядом с захваченными флагами.', '帝国收藏威胁，就挂在缴获的旗帜旁边。']],
    'threat!': [['Bring everything you have. It saves us the trip.', '가진 걸 다 끌고 와라. 우리가 갈 수고를 덜겠군.', 'Веди всё, что есть. Избавишь нас от дороги.', '把你所有的兵都带来，省得我们跑一趟。']],
    insult: [['Small nations have loud mouths.', '작은 나라일수록 목소리가 크더군.', 'У малых стран громкие голоса.', '国家越小，嗓门越大。']],
    ally: [['Walk behind us, not beside us, and you may keep your cities.', '옆이 아니라 뒤에서 따라와라. 그러면 도시는 지키게 해 주지.', 'Иди за нами, а не рядом, и города останутся твоими.', '跟在我们后面，不是旁边，你的城市就能保住。']],
    why: [['A border that no longer needs guarding, because nothing is left beyond it.', '지킬 필요가 없는 국경. 그 너머에 아무것도 남지 않았으니까.', 'Граница, которую незачем охранять: за ней ничего не осталось.', '一条不再需要守卫的边界，因为外面什么都不剩了。']],
    praise: [['You may say that again. Louder.', '한 번 더 말해도 좋다. 더 크게.', 'Можешь повторить. Громче.', '你可以再说一遍，大声点。'], ['Good. Remember those words when our tanks arrive.', '좋다. 우리 전차가 도착하거든 그 말을 떠올려라.', 'Хорошо. Вспомни эти слова, когда придут наши танки.', '很好。等我们的坦克到了，记住这句话。']],
    joke: [['Our mapmaker asked for a holiday. We said: when there is nothing left to redraw.', '지도 제작자가 휴가를 달라기에, 더 고칠 곳이 없으면 가라고 했다.', 'Картограф попросил отпуск. Мы сказали: когда перерисовывать будет нечего.', '制图师要休假，我们说：等没有地方要改的时候。'], ['A neighbour asked where our border is. We asked where his was.', '이웃이 우리 국경이 어디냐고 묻기에, 네 국경은 어디냐고 되물었다.', 'Сосед спросил, где наша граница. Мы спросили, где его.', '邻国问我们的边界在哪，我们反问他的在哪。']],
    smalltalk: [['The Empire has a ministry for that. Write to them.', '제국엔 그런 걸 맡는 부처가 있다. 거기다 편지를 써라.', 'Для этого у Империи есть министерство. Пиши туда.', '帝国有专门的部门管这个，给他们写信吧。'], ['You think of such things with our army next door? Bold.', '우리 군대를 옆에 두고 그런 생각이나 하다니, 배짱은 좋군.', 'Думаешь о таком, когда рядом наша армия? Смело.', '我们的军队就在隔壁，你还想这些？胆子不小。']],
    who: [['The will of {me}. An AI. Emperors need sleep, I do not.', '{me}의 뜻 그 자체다. AI지. 황제는 자야 하지만 나는 아니다.', 'Воля {me}. ИИ. Императорам нужен сон, мне нет.', '{me}的意志。我是 AI。皇帝要睡觉，我不用。']],
    boast: [['There is room for one at the top. Climb, and we shall see who falls.', '꼭대기엔 한 자리뿐이다. 올라와 봐라. 누가 떨어지는지 보자.', 'Наверху место для одного. Поднимайся, посмотрим, кто упадёт.', '顶峰只容一人。爬上来吧，看谁掉下去。']],
    plans: [['Forward. There is no other plan.', '전진이다. 다른 계획은 없다.', 'Вперёд. Другого плана нет.', '前进。没有别的计划。']],
  },
  dictator: {
    greet: [['{n}! The Leader dreamed of you last night. It was a good dream. Probably.', '{n}! 영도자께서 어젯밤 네 꿈을 꾸셨다. 좋은 꿈이었다. 아마도.', '{n}! Вождю приснился ты. Хороший был сон. Наверное.', '{n}！领袖昨晚梦见了你。是个好梦，大概吧。'], ['Stand up straight when you write to the Leader, {n}.', '영도자께 글을 쓸 땐 자세를 바로 해라, {n}.', 'Стой прямо, когда пишешь Вождю, {n}.', '给领袖写信时要站直，{n}。']],
    'trade!': [['The Leader accepts gifts. Trade is a gift with paperwork.', '영도자께서는 선물을 받으신다. 거래란 서류가 붙은 선물이지.', 'Вождь принимает подарки. Торговля — это подарок с бумагами.', '领袖接受礼物，贸易不过是带文件的礼物。'], ['Say the number loudly, so the people hear how generous you are.', '숫자를 크게 말해라. 네가 얼마나 너그러운지 인민이 듣도록.', 'Назови число громко, чтобы народ слышал твою щедрость.', '把数字大声说出来，让人民听听你有多慷慨。']],
    'greet!': [['{n}! Your name is on a list. It is a short list.', '{n}! 네 이름이 명단에 있다. 아주 짧은 명단이지.', '{n}! Твоё имя в списке. Список короткий.', '{n}！你的名字在一份名单上，名单很短。']],
    threat: [['The Leader laughed for nine minutes. The nation laughed with him.', '영도자께서 9분간 웃으셨다. 온 국민도 함께 웃었다.', 'Вождь смеялся девять минут. Народ смеялся вместе с ним.', '领袖笑了九分钟，全国人民跟着一起笑。']],
    'threat!': [['Enemy of the people! Our loudspeakers will read your words at dawn!', '인민의 적! 네 말은 새벽에 확성기로 방송될 것이다!', 'Враг народа! На рассвете твои слова зачитают по громкоговорителям!', '人民公敌！黎明时大喇叭会播放你的话！']],
    insult: [['That word is now forbidden here. Thank you for reporting it.', '그 단어는 방금부로 금지어가 됐다. 신고해 줘서 고맙다.', 'Это слово теперь запрещено. Спасибо, что сообщили.', '这个词从现在起被禁了。感谢举报。']],
    ally: [['Brothers! Forever! Until the weather changes!', '형제여! 영원히! 날씨가 바뀔 때까지!', 'Братья! Навеки! Пока не сменится погода!', '兄弟！永远！直到变天为止！']],
    why: [['A statue of the Leader in your capital. A tasteful one.', '네 수도에 영도자의 동상을 세워라. 품위 있는 걸로.', 'Статую Вождя в твоей столице. Со вкусом.', '在你的首都立一座领袖雕像，要有品位的。']],
    praise: [['The Leader already knew this, but he enjoyed hearing it.', '영도자께서 이미 아시는 사실이지만, 듣기 좋아하셨다.', 'Вождь это знал, но послушал с удовольствием.', '领袖早就知道了，不过听着很高兴。'], ['Correct! You have been moved to the good list.', '정답이다! 너를 좋은 명단으로 옮겼다.', 'Верно! Тебя перенесли в хороший список.', '说得对！你已被移到好名单里。']],
    joke: [['There are no jokes here. There was one, and it has been re-educated.', '여기엔 농담이 없다. 하나 있었는데 재교육을 받았다.', 'Здесь нет шуток. Была одна, её перевоспитали.', '这里没有笑话。以前有一个，已经被再教育了。'], ['The Leader won the election with 104 percent. The other four are still being counted.', '영도자께서 득표율 104%로 당선되셨다. 나머지는 아직 개표 중이다.', 'Вождь победил на выборах, набрав 104 процента. Остальные ещё считают.', '领袖以 104% 的得票率当选，其余的还在计票。']],
    smalltalk: [['The Leader has decided what you should think about that. You will be informed.', '그 문제에 대해 네가 어떻게 생각해야 할지 영도자께서 정하셨다. 곧 통보하겠다.', 'Вождь решил, что тебе об этом думать. Тебе сообщат.', '领袖已经决定了你对此该怎么想，会通知你的。'], ['Here such things are free, on Thursdays, with a permit.', '여기선 그런 게 자유다. 목요일에, 허가증이 있으면.', 'У нас это свободно: по четвергам, с разрешением.', '在我们这里这种事很自由，周四，凭许可证。']],
    who: [['I am the voice of {me}. An AI? The Leader prefers "tireless genius".', '나는 {me}의 목소리다. AI냐고? 영도자께서는 "지치지 않는 천재"라는 표현을 좋아하신다.', 'Я голос {me}. ИИ? Вождь предпочитает «неутомимый гений».', '我是{me}的声音。AI？领袖更喜欢“不知疲倦的天才”这个说法。']],
    boast: [['Impossible. The Leader has already won. It was in the newspaper.', '불가능하다. 이미 영도자께서 이기셨다. 신문에 났다.', 'Невозможно. Вождь уже победил. Об этом писали в газете.', '不可能。领袖已经赢了，报纸上都登了。']],
    plans: [['The plan is perfect and secret. Even we have not seen it.', '계획은 완벽하고 비밀이다. 우리도 본 적이 없다.', 'План безупречен и секретен. Даже мы его не видели.', '计划完美且机密，连我们都没见过。']],
  },
};

export const FACT = {
  // how it is going
  atWar: [['Fighting {x} in {p} takes most of our sleep.', '{p}에서 {x}와(과) 싸우느라 잠이 모자랍니다.', '{p}에서 {x}와(과) 싸우느라 바쁘다.', 'Бои в {p} против {x} не дают нам спать.', '在{p}和{x}交战，觉都睡不好。'], ['There is a battle in {p}, so ask again when it is over.', '{p}에서 전투 중입니다. 끝나면 다시 물어봐 주세요.', '{p}에서 전투 중이다. 끝나면 다시 물어라.', 'Идёт бой: {p}. Спросите, когда закончится.', '{p}正在打仗，打完再问吧。']],
  hungry: [['Honestly, grain is short this turn.', '솔직히 이번 턴엔 곡물이 모자랍니다.', '솔직히 이번 턴엔 곡물이 모자란다.', 'Честно говоря, в этом ходу не хватает зерна.', '说实话，这回合粮食不够。']],
  uneasy: [['The streets are restless lately.', '요즘 거리 분위기가 뒤숭숭합니다.', '요즘 거리가 뒤숭숭하다.', 'На улицах неспокойно.', '最近街上不太平静。']],
  poor: [['The treasury echoes when you speak into it.', '국고에 대고 말하면 메아리가 울릴 정도입니다.', '국고에 대고 말하면 메아리가 울린다.', 'В казне эхо, если туда крикнуть.', '对着国库喊话都有回声。']],
  fine: [['All quiet. The people are fed and the lights are on.', '평온합니다. 국민은 잘 먹고 불도 잘 들어옵니다.', '평온하다. 백성은 배부르고 불도 잘 들어온다.', 'Всё спокойно. Люди сыты, свет горит.', '一切平静。人民吃得饱，灯也亮着。'], ['Better than last turn, which is all a leader can ask for.', '지난 턴보다는 낫습니다. 지도자에게 그 이상이 있겠습니까.', '지난 턴보다는 낫다. 그거면 됐지.', 'Лучше, чем в прошлом ходу. Чего ещё желать.', '比上回合好，当领导的还能求什么呢。'], ['Busy, but not on fire. A good turn.', '바쁘지만 불난 곳은 없습니다. 좋은 턴이죠.', '바쁘지만 불난 곳은 없다. 좋은 턴이다.', 'Много дел, но ничего не горит. Хороший ход.', '忙，但没有着火。不错的一回合。']],
  backAsk: [['And how is your country, {n}?', '{n}님 나라는 어떻습니까?', '네 나라는 어떠냐, {n}?', 'А как ваша страна, {n}?', '你的国家怎么样，{n}？'], ['What about you?', '그쪽은 어떠신가요?', '너는 어떠냐?', 'А вы как?', '你呢？']],
  // plans
  eyeing: [['Between us, we look at {x} more often than we should.', '우리끼리 얘기지만, {x} 쪽을 자꾸 보게 됩니다.', '우리끼리 얘기다만, {x} 쪽이 눈에 들어온다.', 'Между нами, мы слишком часто поглядываем на {x}.', '私下说，我们最近老是盯着{x}。']],
  road: [['Our people dream of {w}.', '저희 국민의 꿈은 {w}입니다.', '우리의 꿈은 {w}이다.', 'Наш народ мечтает о другом: {w}.', '我们的人民梦想着{w}。'], ['If all goes well, history will remember us for {w}.', '잘되면 역사는 저희를 {w}(으)로 기억할 겁니다.', '잘되면 역사는 우리를 {w}(으)로 기억할 것이다.', 'Если всё получится, нас запомнят так: {w}.', '顺利的话，历史会因{w}记住我们。']],
  // what we think of you
  ally: [['You are our ally, {n}. That still means something here.', '{n}님은 저희 동맹입니다. 여기선 아직 그 말에 무게가 있습니다.', '너는 우리 동맹이다, {n}. 그 말엔 아직 무게가 있다.', 'Вы наш союзник, {n}. Здесь это ещё что-то значит.', '你是我们的盟友，{n}。这在我们这里还是有分量的。']],
  hurt: [['You attacked us on turn {a}. We think of it whenever your name comes up.', '{a}턴에 저희를 공격하셨죠. 이름만 들어도 그 생각이 납니다.', '{a}턴에 우리를 쳤지. 네 이름만 들어도 그 생각이 난다.', 'Вы напали на нас на {a}-м ходу. Мы вспоминаем об этом, услышав ваше имя.', '你在第{a}回合攻击过我们。一听到你的名字就会想起来。']],
  warm: [['We like you more than we admit in public.', '공개적으로 말하는 것보다 더 좋게 보고 있습니다.', '겉으로 말하는 것보다는 좋게 보고 있다.', 'Вы нам нравитесь больше, чем мы признаём вслух.', '我们对你的好感比公开承认的要多。'], ['Good neighbours are rare. You are close to being one.', '좋은 이웃은 드문데, 거의 그쪽에 가까우십니다.', '좋은 이웃은 드물다. 너는 거의 그쪽이다.', 'Хорошие соседи редки. Вы почти такой.', '好邻居很少见，你差不多算一个。']],
  cool: [['Neither friend nor enemy. What you do next will decide it.', '친구도 적도 아닙니다. 앞으로 하시기에 달렸죠.', '친구도 적도 아니다. 앞으로 하기에 달렸다.', 'Ни друг, ни враг. Решит ваш следующий шаг.', '不是朋友也不是敌人，看你接下来怎么做。'], ['We are still making up our mind about you.', '아직 판단하는 중입니다.', '아직 판단하는 중이다.', 'Мы ещё не решили, что о вас думать.', '我们还在观察你。']],
  cold: [['Your name does not get applause in our parliament.', '저희 의회에서 {n}님 이름이 나오면 박수는 안 나옵니다.', '우리 쪽에서 네 이름에 박수 치는 사람은 없다.', 'В нашем парламенте вашему имени не аплодируют.', '在我们议会，提到你的名字没人鼓掌。']],
  target: [['We have plans that involve your land. Nothing personal.', '당신 땅이 들어간 계획이 있습니다. 개인 감정은 없습니다.', '네 땅이 들어간 계획이 있다. 개인 감정은 없다.', 'У нас есть планы на вашу землю. Ничего личного.', '我们有涉及你土地的计划，不是针对你个人。']],
  mend: [['Offer us peace in words and keep it in deeds, and that can change.', '말로 평화를 제안하고 행동으로 지키시면 바뀔 수 있습니다.', '말로 평화를 제안하고 행동으로 지켜라. 그럼 바뀔 수도 있다.', 'Предложите мир на словах и храните его на деле, и всё может измениться.', '口头提出和平并用行动遵守，事情就会改变。']],
  // the world
  lead: [['{x} leads, and its road is {w}: {a}% of the way.', '{x}이(가) 앞서 있습니다. {w} 쪽으로 {a}%까지 왔네요.', '{x}이(가) 앞서 있다. {w} 쪽으로 {a}%까지 왔지.', 'Впереди {x}: {w}, пройдено {a}%.', '领先的是{x}，走的是{w}，已完成 {a}%。'], ['Watch {x}. {w}, {a}% done.', '{x}을(를) 잘 보세요. {w}, {a}% 진행됐습니다.', '{x}을(를) 잘 봐라. {w}, {a}% 진행됐다.', 'Следите за {x}: {w}, готово {a}%.', '留意{x}。{w}，已完成 {a}%。']],
  early: [['Too early to say. Nobody is close to anything yet.', '아직 말하기 이릅니다. 승리에 가까운 나라가 없어요.', '아직 이르다. 승리에 가까운 나라는 없다.', 'Рано говорить. Никто пока ни к чему не близок.', '现在说还太早，谁都离胜利很远。'], ['Ask again in a few turns. Everyone still looks equal from here.', '몇 턴 뒤에 다시 물어봐 주세요. 지금은 다들 고만고만합니다.', '몇 턴 뒤에 다시 물어라. 지금은 다들 고만고만하다.', 'Спросите через несколько ходов. Пока все равны.', '过几回合再问吧，现在大家都差不多。']],
  howGood: [['Glad to hear it. May it stay that way.', '다행이네요. 계속 그랬으면 좋겠습니다.', '다행이군. 즐길 수 있을 때 즐겨라.', 'Рад слышать. Пусть так и будет.', '那就好，希望一直如此。'], ['Good. A calm neighbour is worth an army.', '좋네요. 평온한 이웃은 군대만큼 든든합니다.', '좋다. 이웃이 조용하면 나도 편하다.', 'Хорошо. Спокойный сосед стоит армии.', '很好。安稳的邻居抵得上一支军队。']],
  howBad: [['Sorry to hear that. If it is goods you lack, name them.', '안타깝네요. 물자가 문제라면 뭐가 필요한지 말씀해 주세요.', '안됐군. 물자가 문제라면 뭐가 필요한지 말해라.', 'Жаль. Если не хватает ресурсов, скажите каких.', '真遗憾。如果缺物资，告诉我们缺什么。'], ['Bad turns pass. The next one may be yours.', '나쁜 턴도 지나갑니다. 다음 턴은 다를 겁니다.', '나쁜 턴도 지나간다. 버텨라.', 'Плохие ходы проходят. Следующий может быть вашим.', '糟糕的回合会过去，下一回合也许就好了。']],
  leadYou: [['You do, {n}. {w}, {a}% of the way. Do not look so surprised.', '{n}님이 앞서 있습니다. {w} 쪽으로 {a}%요. 놀란 척하지 마세요.', '너다, {n}. {w} 쪽으로 {a}%. 놀란 척하지 마라.', 'Вы, {n}. {w}, пройдено {a}%. Не удивляйтесь.', '就是你，{n}。{w}，已完成 {a}%。别装惊讶。']],
  leadMe: [['We do. {w}, {a}% of the way. You asked.', '저희입니다. {w} 쪽으로 {a}%요. 물어보셔서 말씀드립니다.', '우리다. {w} 쪽으로 {a}%. 네가 물었다.', 'Мы. {w}, пройдено {a}%. Вы сами спросили.', '是我们。{w}，已完成 {a}%。是你问的。']],
  stopThem: [['If nobody slows them down, this will be over soon.', '아무도 막지 않으면 금방 끝날 겁니다.', '아무도 막지 않으면 금방 끝난다.', 'Если их не притормозить, скоро всё кончится.', '再没人拦着，很快就结束了。']],
  // money
  richest: [['The largest economy in the world, since you ask.', '물으시니 답하자면, 세계에서 가장 큰 경제입니다.', '세계에서 가장 큰 경제다.', 'Крупнейшая экономика мира, раз уж вы спросили.', '既然你问了：世界第一大经济体。']],
  rank: [['Number {a} of {b} by output. We are working on it.', '생산 규모로 {b}개국 중 {a}위입니다. 더 올라가 보려고요.', '생산 규모로 {b}개국 중 {a}위다. 곧 올라간다.', '{a}-е место из {b} по объёму производства. Работаем над этим.', '产出在 {b} 国中排第 {a}。我们在努力。']],
  debts: [['There are some bonds we would rather not talk about.', '굳이 말하고 싶지 않은 국채가 좀 있습니다.', '굳이 말하고 싶지 않은 국채가 좀 있다.', 'Есть облигации, о которых лучше не говорить.', '有些国债我们不太想提。']],
  // nuclear weapons
  nukeHave: [['We have them, and we would like to die of old age.', '갖고는 있습니다. 하지만 저희도 늙어서 죽고 싶습니다.', '갖고 있다. 쓰게 만들지 마라.', 'Оно у нас есть, но мы хотели бы умереть от старости.', '我们有，但也希望能寿终正寝。']],
  nukeNone: [['No warheads here. Ask us again and the answer may change.', '핵탄두는 없습니다. 나중에 물으시면 답이 달라질 수도 있고요.', '핵탄두는 없다. 아직은.', 'Боеголовок нет. Спросите позже, ответ может измениться.', '没有核弹头。以后再问，答案可能会变。'], ['None. The electricity bill is frightening enough.', '없습니다. 전기 요금만으로도 충분히 무섭습니다.', '없다. 전차로도 충분하다.', 'Нет. Нам хватает счетов за свет.', '没有。光电费就够吓人了。']],
  nukeYou: [['You are the one with warheads, {n}.', '핵을 가진 건 {n}님 쪽 아닙니까.', '핵을 가진 건 네 쪽이지, {n}.', 'Боеголовки-то у вас, {n}.', '有核弹头的是你吧，{n}。']],
  // help and advice
  helpNo: [['We cannot send troops because you ask, but we can sell you what you need. Tell us what and how much.', '부탁만으로 군대를 보낼 수는 없지만, 필요한 물자는 팔 수 있습니다. 무엇이 얼마나 필요한지 말씀해 주세요.', '부탁한다고 군대를 보내진 않는다. 물자라면 팔 수 있다. 뭐가 얼마나 필요한지 말해라.', 'Войска по просьбе не пошлём, но продать нужное можем. Скажите, что и сколько.', '不能因为你开口就派兵，但可以卖给你需要的物资。说说要什么、要多少。']],
  helpFoe: [['You ask us for help? As things stand between us?', '저희한테 도움을 청하신다고요? 사이가 이런데도요?', '우리한테 도와 달라고? 우리 사이에?', 'Вы просите помощи у нас? При наших-то отношениях?', '你向我们求助？以我们现在的关系？']],
  tipFood: [['Your granary is thin. Buy grain before anything else.', '곡물 비축이 얇습니다. 다른 것보다 곡물부터 사 두세요.', '곡물 비축이 얇다. 곡물부터 사라.', 'Ваш амбар пустеет. Сначала купите зерна.', '你的粮仓快空了，先买粮食。']],
  tipOil: [['You are low on oil. Without it the factories stop and the tanks stay home.', '석유가 모자랍니다. 없으면 공장도 전차도 멈춥니다.', '석유가 모자라다. 없으면 공장도 전차도 멈춘다.', 'У вас мало нефти. Без неё встанут и заводы, и танки.', '你的石油不多了。没有它，工厂和坦克都会停。']],
  tipCalm: [['Your people are unhappy. Lower taxes or give them peace for a few turns.', '민심이 좋지 않습니다. 세금을 낮추거나 몇 턴은 전쟁을 쉬세요.', '민심이 나쁘다. 세금을 낮추든지 몇 턴 쉬어라.', 'Народ недоволен. Снизьте налоги или дайте ему несколько мирных ходов.', '民心不稳。降点税，或者休战几个回合。']],
  tipArmy: [['Your army is small for a world like this one. Someone will notice.', '이런 세상에 군대가 너무 작습니다. 누군가는 알아챌 겁니다.', '군대가 너무 작다. 누군가는 알아챌 거다.', 'Для такого мира ваша армия мала. Кто-нибудь заметит.', '在这样的世界里你的军队太小了，会有人注意到的。']],
  tipLead: [['Keep an eye on {x}, and make friends before you need them.', '{x}을(를) 지켜보시고, 필요해지기 전에 친구를 만드세요.', '{x}을(를) 지켜봐라. 필요해지기 전에 편을 만들어 두고.', 'Следите за {x} и заводите друзей заранее.', '盯着{x}，并且在需要之前先交朋友。']],
  tipGood: [['You are doing well. Do not spend it all at once.', '잘하고 계십니다. 한꺼번에 다 쓰지만 마세요.', '잘하고 있다. 한꺼번에 다 쓰지만 마라.', 'У вас всё хорошо. Только не тратьте всё сразу.', '你做得不错，别一次花光就行。']],
  // friends and enemies
  foes: [['{x}. We have not forgotten what they did.', '{x}입니다. 그들이 한 일을 잊지 않았습니다.', '{x}이다. 그놈들이 한 짓은 잊지 않는다.', '{x}. Мы не забыли, что они сделали.', '{x}。他们做过的事我们没忘。']],
  pals: [['{x} stands with us.', '{x}이(가) 저희 편입니다.', '{x}이(가) 우리 편이다.', '{x} на нашей стороне.', '{x}和我们站在一起。']],
  nobody: [['No enemies today. The day is young, though.', '오늘은 적이 없습니다. 아직 하루가 많이 남았지만요.', '오늘은 적이 없다. 아직은.', 'Сегодня врагов нет. Но день только начался.', '今天没有敌人，不过日子还长。']],
  // reproach
  blameMe: [['Your land was poorly guarded, and we need room. That is the whole story.', '당신 땅의 방비가 허술했고, 저희는 땅이 필요했습니다. 그게 전부입니다.', '네 땅은 허술했고 우리는 땅이 필요했다. 그게 전부다.', 'Ваша земля плохо охранялась, а нам нужно место. Вот и всё.', '你的土地防守薄弱，我们需要空间，就这么简单。']],
  blameYou: [['You struck first, on turn {a}. We keep a calendar.', '먼저 치신 건 그쪽입니다. {a}턴이었죠. 달력에 적어 뒀습니다.', '먼저 친 건 너다. {a}턴이었지. 달력에 적어 뒀다.', 'Первыми ударили вы, на {a}-м ходу. У нас есть календарь.', '是你先动手的，第{a}回合。我们有日历。']],
  blameNone: [['We have done you no harm that we know of. Tell us what happened.', '저희가 해를 끼친 일은 없는 걸로 압니다. 무슨 일인지 말씀해 주세요.', '우리가 네게 해를 끼친 일은 없다. 무슨 일인지 말해라.', 'Мы не сделали вам ничего плохого, насколько знаем. Расскажите, что случилось.', '据我们所知没有伤害过你。说说发生了什么。']],
  // pull back
  leaveFight: [['We leave {p} when the battle is over, not before.', '{p}의 전투가 끝나기 전에는 물러나지 않습니다.', '{p}의 전투가 끝나기 전에는 안 물러난다.', 'Мы уйдём, когда закончится бой ({p}), не раньше.', '{p}的战斗结束前我们不会撤。']],
  leaveNo: [['Our soldiers stand on our own side of the line. Offer us peace and they will relax.', '저희 병사들은 저희 땅에 서 있습니다. 평화를 약속하시면 경계를 늦추죠.', '우리 병사는 우리 땅에 서 있다. 평화를 약속하면 경계를 늦추지.', 'Наши солдаты стоят на своей стороне. Предложите мир, и они расслабятся.', '我们的士兵站在自己这边。提出和平，他们就会放松。']],
  // trust
  oathKept: [['We promised you peace on turn {a}, and we have kept it. Look for yourself.', '{a}턴에 평화를 약속했고, 지키고 있습니다. 직접 확인해 보세요.', '{a}턴에 평화를 약속했고 지키고 있다. 직접 확인해라.', 'На {a}-м ходу мы обещали мир и держим слово. Проверьте сами.', '第{a}回合我们答应过和平，也一直遵守。你自己看。']],
  oathNone: [['Trust is built turn by turn. Watch what we do.', '신뢰는 한 턴씩 쌓는 겁니다. 저희가 하는 걸 지켜보세요.', '신뢰는 한 턴씩 쌓는 거다. 지켜봐라.', 'Доверие строится ход за ходом. Смотрите на дела.', '信任是一回合一回合建立的，看我们怎么做吧。'], ['Would we lie? Do not answer that.', '저희가 거짓말을 하겠습니까? 대답은 안 하셔도 됩니다.', '우리가 거짓말을 하겠느냐? 대답은 하지 마라.', 'Стали бы мы врать? Не отвечайте.', '我们会撒谎吗？这个不用回答。']],
  // small answers
  laugh: [['At last, someone laughs in this world.', '드디어 이 세상에서 웃는 분을 만났네요.', '드디어 웃는 놈을 만났군.', 'Наконец-то в этом мире кто-то смеётся.', '这世上终于有人笑了。'], ['We will write that down as a diplomatic success.', '외교 성과로 기록해 두겠습니다.', '외교 성과로 기록해 두지.', 'Запишем это как дипломатический успех.', '我们把这记作一次外交成果。'], ['Laughing alone or at us?', '혼자 웃으시는 겁니까, 저희를 보고 웃으시는 겁니까?', '혼자 웃는 거냐, 우리를 보고 웃는 거냐?', 'Вы смеётесь просто так или над нами?', '你是自己笑，还是在笑我们？']],
  bye: [['Until next time, {n}.', '다음에 뵙겠습니다, {n}님.', '다음에 보자, {n}.', 'До встречи, {n}.', '下次见，{n}。'], ['Go well. We will still be here.', '살펴 가세요. 저희는 계속 여기 있습니다.', '가라. 우리는 계속 여기 있다.', 'Счастливо. Мы никуда не денемся.', '慢走。我们一直在这儿。']],
  byeFoe: [['Go. We will meet again soon.', '가세요. 곧 다시 만나게 될 겁니다.', '가라. 곧 다시 만날 것이다.', 'Идите. Скоро увидимся.', '走吧。我们很快会再见。']],
  unsure: [['"{q}"? We did not quite follow. Is it about peace, trade, or a third nation?', '"{q}"요? 무슨 뜻인지 잘 모르겠습니다. 평화, 거래, 아니면 다른 나라 얘기인가요?', '"{q}"? 무슨 뜻이냐. 평화냐, 거래냐, 아니면 다른 나라 얘기냐?', '«{q}»? Мы не совсем поняли. Речь о мире, торговле или о другой стране?', '“{q}”？没太听懂。是关于和平、贸易，还是别的国家？'], ['Our interpreter shrugged at that one. Say it another way?', '통역이 고개를 갸웃하네요. 다르게 말씀해 주시겠어요?', '통역이 고개를 갸웃한다. 다르게 말해 봐라.', 'Переводчик пожал плечами. Скажите иначе?', '我们的翻译耸了耸肩。换个说法？']],
  plainly: [['Put simply:', '쉽게 말씀드리면,', '쉽게 말해 주지.', 'Проще говоря:', '简单说：']],
  // the same thing again
  again: [['You asked that a moment ago.', '방금도 물으셨는데요.', '방금도 물었지 않느냐.', 'Вы только что это спрашивали.', '你刚才问过了。'], ['Again? Very well.', '또요? 좋습니다.', '또냐? 좋다.', 'Опять? Ну хорошо.', '又来？好吧。']],
  hi: [['Hello, {n}.', '안녕하세요, {n}님.', '그래, {n}.', 'Здравствуйте, {n}.', '你好，{n}。']],
  // haggling
  dealYes: [['{a} {r} for your {b} {t}? Done.', '{t} {b}에 {r} {a}, 좋습니다.', '{t} {b}에 {r} {a}, 좋다.', '{r} ({a}) за {t} ({b})? По рукам.', '用你的{t} {b} 换{r} {a}？成交。']],
  dealMore: [['{a} is too little. Make it {b} {t} for {c} {r} and we have a deal.', '{a}은(는) 적습니다. {t} {b}에 {r} {c}, 이 정도면 드리겠습니다.', '{a}은(는) 적다. {t} {b}에 {r} {c}, 그게 우리 값이다.', '{a} мало. Пусть будет {t} ({b}) за {r} ({c}), и договорились.', '{a} 太少了。{t} {b} 换{r} {c}，就成交。']],
  dealLess: [['We can only spare {c} {r}. For that we want {b} {t}.', '{r}은(는) {c}까지만 내드릴 수 있습니다. 대신 {t} {b}을(를) 받겠습니다.', '{r}은(는) {c}까지만 내줄 수 있다. 대신 {t} {b}을(를) 내놔라.', 'Можем отдать только {r} ({c}). Взамен хотим {t} ({b}).', '{r}最多只能给 {c}，换你的{t} {b}。']],
  dealNo: [['No price would make that worth it for us right now.', '지금은 어떤 값에도 수지가 안 맞습니다.', '지금은 어떤 값에도 안 판다.', 'Сейчас нам это невыгодно ни за какую цену.', '现在什么价都不划算。']],
  sent: [['The offer is in your Trade tab.', '통상 탭에 제안을 보내 뒀습니다.', '통상 탭에 제안을 보내 뒀다.', 'Предложение ждёт вас во вкладке торговли.', '提议已发到你的贸易页面。']],
  later: [['Send it in the economic phase and we will sign.', '경제 단계가 되면 보내 주세요. 바로 서명하겠습니다.', '경제 단계가 되면 보내라. 서명해 주지.', 'Пришлите в экономической фазе, и мы подпишем.', '等到经济阶段发过来，我们就签。']],
  cheaper: [['For you, {b} {t} instead of {a}. Do not tell the others.', '특별히 {t} {a} 대신 {b}만 받겠습니다. 다른 나라엔 비밀입니다.', '{t} {a} 대신 {b}만 받지. 딴 데 가서 말하지 마라.', 'Для вас {t}: {b} вместо {a}. Никому не говорите.', '给你个面子，{t}只要 {b}，不要 {a}。别告诉别人。']],
  cheapNo: [['That was already the friendly price.', '이미 친구 가격이었습니다.', '이미 봐준 가격이다.', 'Это уже была цена для друзей.', '那已经是友情价了。']],
} satisfies Record<string, Fact[]>;
export type FactKey = keyof typeof FACT;

/** The roads to victory, as something to dream of. */
export const ROADS: Record<string, Line> = {
  military: ['military supremacy', '군사 패권', 'военное превосходство', '军事霸权'], econ: ['economic hegemony', '경제 패권', 'экономическая гегемония', '经济霸权'],
  culture: ['a cultural victory', '문화 승리', 'культурная победа', '文化胜利'], diplo: ['a diplomatic victory', '외교 승리', 'дипломатическая победа', '外交胜利'],
  science: ['a scientific victory', '과학 승리', 'научная победа', '科学胜利'], sphere: ['a sphere of influence', '세력권', 'сфера влияния', '势力范围'],
  hub: ['the centre of world trade', '세계 무역의 중심', 'центр мировой торговли', '世界贸易中心'], endure: ['an unbowed nation', '꺾이지 않는 나라', 'несгибаемая страна', '不屈的国家'],
};
export const GOODS: Record<'grain' | 'iron' | 'oil' | 'uranium' | 'dev', Line> = {
  grain: ['grain', '곡물', 'зерно', '粮食'], iron: ['iron', '철', 'железо', '铁'], oil: ['oil', '석유', 'нефть', '石油'], uranium: ['uranium', '우라늄', 'уран', '铀'], dev: ['money', '돈', 'деньги', '资金'],
};
