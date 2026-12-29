/** What the leader reads from the teleprompter, by audience and subject. {me} is the nation. */
import type { PledgeKind, SpeechStage, SpeechTheme } from '../../shared/types';
import type { M } from './say';

export const HELLO: Record<SpeechStage, M> = {
  home: ['My fellow citizens, I speak to you tonight as the leader of {me}.', '국민 여러분, 오늘 저는 {me}의 지도자로서 이 자리에 섰습니다.', 'Дорогие сограждане! Сегодня я обращаюсь к вам как лидер страны. {me}.', '同胞们，今晚我以{me}领导人的身份向大家讲话。'],
  world: ['Delegates of the world, I speak for {me}.', '각국 대표 여러분, {me}을(를) 대표해 말씀드립니다.', 'Уважаемые делегаты! Я говорю от имени страны. {me}.', '各国代表，我代表{me}发言。'],
};
export const LINES: Record<SpeechStage, Record<SpeechTheme, M[]>> = {
  home: {
    economy: [
      ['I know what it costs to fill a basket this winter. I have read your letters.', '장바구니가 얼마나 무거워졌는지 압니다. 보내 주신 편지를 모두 읽었습니다.', 'Я знаю, сколько сегодня стоит наполнить корзину. Я читаю ваши письма.', '我知道如今填满菜篮要花多少钱。你们的来信，我都读过。'],
      ['Bread on the table and work in the morning: nothing comes before these.', '저녁 밥상과 내일의 일자리, 이보다 앞서는 일은 없습니다.', 'Хлеб на столе и работа по утрам: важнее этого нет ничего.', '餐桌上的面包，清晨的工作，没有什么比这更重要。'],
      ['Give me a year. Judge me by your own kitchen, not by my words.', '1년만 지켜봐 주십시오. 제 말이 아니라 여러분의 살림으로 저를 평가해 주십시오.', 'Дайте мне год. Судите не по моим словам, а по своей кухне.', '请给我一年时间。不要听我怎么说，要看你们的日子过得怎样。'],
    ],
    peace: [
      ['Every name on the wall was somebody\'s child.', '저 벽에 새겨진 이름은 모두 누군가의 아이였습니다.', 'Каждое имя на этой стене было чьим-то ребёнком.', '墙上的每一个名字，都曾是某个人的孩子。'],
      ['It takes courage to fight. It takes more to be the first to stop.', '싸우는 데는 용기가 필요합니다. 먼저 멈추는 데는 더 큰 용기가 필요합니다.', 'Чтобы сражаться, нужна смелость. Чтобы остановиться первым, её нужно больше.', '战斗需要勇气，而率先停下需要更大的勇气。'],
      ['Let us bring them home, and give them a country worth coming home to.', '이제 그들을 집으로 데려옵시다. 돌아오고 싶은 나라를 만듭시다.', 'Вернём их домой, в страну, куда хочется возвращаться.', '让我们接他们回家，回到一个值得归来的国家。'],
    ],
    unity: [
      ['We have argued, and we will argue again. That is what a free house sounds like.', '우리는 다퉜고, 앞으로도 다툴 것입니다. 살아 있는 집은 원래 시끄럽습니다.', 'Мы спорили и будем спорить. Так звучит живой дом.', '我们争吵过，以后还会争吵。充满生气的家本就如此。'],
      ['But when the storm comes, nobody asks who built which wall.', '그러나 폭풍이 오면, 어느 벽을 누가 쌓았는지 묻는 사람은 없습니다.', 'Но когда приходит буря, никто не спрашивает, кто какую стену строил.', '但风暴来临时，没有人会问哪面墙是谁砌的。'],
      ['Stand next to one another tonight. Tomorrow we build together.', '오늘 밤은 서로의 곁에 서 주십시오. 내일은 함께 짓겠습니다.', 'Встаньте сегодня рядом друг с другом. Завтра будем строить вместе.', '今晚，请站在彼此身旁。明天，我们一起建设。'],
    ],
    strength: [
      ['They thought we would look away. They do not know us.', '저들은 우리가 고개를 돌릴 줄 알았습니다. 우리를 모르는 것입니다.', 'Они думали, что мы отвернёмся. Они нас не знают.', '他们以为我们会视而不见。他们不了解我们。'],
      ['Not one step of this land was given to us. Not one step will be taken.', '이 땅은 한 뼘도 거저 얻지 않았습니다. 한 뼘도 내주지 않겠습니다.', 'Ни пяди этой земли нам не подарили. Ни пяди мы не отдадим.', '这片土地没有一寸是别人赠予的，我们也绝不让出一寸。'],
      ['To those who guard us tonight: the whole nation is awake with you.', '오늘 밤 우리를 지키는 이들에게 전합니다. 온 나라가 여러분과 함께 깨어 있습니다.', 'Тем, кто охраняет нас этой ночью: вся страна не спит вместе с вами.', '致今夜守护我们的人：全国与你们一同醒着。'],
    ],
  },
  world: {
    economy: [
      ['A ship that is stopped in one harbour leaves shelves empty in another.', '한 항구에서 배가 멈추면, 다른 나라의 진열대가 빕니다.', 'Корабль, остановленный в одном порту, оставляет пустые полки в другом.', '一艘船停在一个港口，另一处的货架就会空空如也。'],
      ['Prosperity that stops at a border does not last long on either side of it.', '국경에서 멈춘 번영은 어느 쪽에서도 오래가지 못합니다.', 'Благополучие, которое кончается у границы, недолговечно по обе её стороны.', '止步于国界的繁荣，在哪一边都不会长久。'],
      ['Open your markets to us, and you will find ours open.', '여러분의 시장을 열어 주십시오. 우리의 시장도 열려 있을 것입니다.', 'Откройте нам свои рынки, и вы увидите открытыми наши.', '向我们敞开你们的市场，你们会看到我们的市场也敞开着。'],
    ],
    peace: [
      ['This hall was built by people who had seen cities burn.', '이 회의장은 도시가 불타는 것을 본 사람들이 지었습니다.', 'Этот зал построили люди, видевшие, как горят города.', '这座大厅，是由目睹过城市燃烧的人们建造的。'],
      ['We can count our weapons again, or we can count our children.', '우리는 또다시 무기를 셀 수도 있고, 아이들을 셀 수도 있습니다.', 'Мы можем снова считать оружие, а можем считать детей.', '我们可以再次清点武器，也可以清点我们的孩子。'],
      ['My country chooses to talk first. I ask yours to answer.', '우리나라는 먼저 대화를 택하겠습니다. 여러분의 답을 기다립니다.', 'Моя страна первой выбирает разговор. Прошу вас ответить.', '我国选择率先对话。请你们作出回应。'],
    ],
    unity: [
      ['Rivers and weather have never asked to see a passport.', '강물과 날씨는 여권을 보자고 한 적이 없습니다.', 'Реки и погода никогда не спрашивали паспорт.', '河流与天气从不查验护照。'],
      ['No nation in this room is large enough to be alone.', '이 자리에 혼자서도 충분할 만큼 큰 나라는 없습니다.', 'В этом зале нет страны достаточно большой, чтобы быть одной.', '在座没有哪个国家大到可以独善其身。'],
      ['Let us leave this hall with one promise we all mean to keep.', '우리 모두가 지킬 약속 하나를 안고 이 자리를 나섭시다.', 'Выйдем из этого зала с одним обещанием, которое сдержим все.', '让我们带着一个大家都会信守的承诺，走出这座大厅。'],
    ],
    strength: [
      ['We came to this table in good faith. We did not come on our knees.', '우리는 선의로 이 자리에 왔습니다. 무릎을 꿇으러 온 것이 아닙니다.', 'Мы пришли к этому столу с добрыми намерениями, но не на коленях.', '我们怀着诚意来到这张桌前，但不是跪着来的。'],
      ['A line has been drawn. My country did not draw it, but it will hold it.', '선이 그어졌습니다. 우리가 그은 선은 아니지만, 우리가 지키겠습니다.', 'Черта проведена. Не моей страной, но она её удержит.', '一条界线已经划下。它不是我国划的，但我国会守住它。'],
      ['Our friends may sleep soundly. Others should think twice.', '우리의 친구들은 편히 주무십시오. 다른 이들은 한 번 더 생각하십시오.', 'Наши друзья могут спать спокойно. Остальным стоит подумать дважды.', '我们的朋友可以安睡，其他人则应三思。'],
    ],
  },
};
export const BYE: Record<SpeechStage, M> = {
  home: ['Thank you, and good night.', '고맙습니다. 편안한 밤 되십시오.', 'Спасибо, и доброй ночи.', '谢谢大家，晚安。'],
  world: ['Thank you.', '경청해 주셔서 감사합니다.', 'Благодарю за внимание.', '谢谢各位。'],
};
/** The promise, said aloud. */
export const VOW: Record<PledgeKind, M> = {
  food: ['I give you my word: within a year, nobody in this country will go to bed hungry.', '약속드립니다. 1년 안에, 이 나라에서 굶고 잠드는 사람이 없게 하겠습니다.', 'Даю слово: через год в нашей стране никто не ляжет спать голодным.', '我向大家承诺：一年之内，这个国家不会再有人饿着肚子入睡。'],
  prices: ['I give you my word: within a year, prices will be under control.', '약속드립니다. 1년 안에 물가를 잡겠습니다.', 'Даю слово: через год цены будут под контролем.', '我向大家承诺：一年之内，稳住物价。'],
  growth: ['I give you my word: a year from now, this economy will stand taller than today.', '약속드립니다. 1년 뒤 우리 경제는 오늘보다 더 커져 있을 것입니다.', 'Даю слово: через год наша экономика будет больше, чем сегодня.', '我向大家承诺：一年之后，我们的经济会比今天更强大。'],
  power: ['I give you my word: within a year, the lights will stay on in every home.', '약속드립니다. 1년 안에, 어느 집도 불이 꺼지지 않게 하겠습니다.', 'Даю слово: через год свет не погаснет ни в одном доме.', '我向大家承诺：一年之内，让每个家庭灯火长明。'],
  homes: ['I give you my word: within a year, new cities will stand where there are fields today.', '약속드립니다. 1년 안에, 오늘의 빈 들에 새 도시를 세우겠습니다.', 'Даю слово: через год там, где сегодня поля, встанут новые города.', '我向大家承诺：一年之内，在今天的旷野上建起新的城市。'],
  peace: ['I give you my word: we will not be the first to attack anyone.', '약속드립니다. 우리가 먼저 누군가를 공격하는 일은 없을 것입니다.', 'Даю слово: мы ни на кого не нападём первыми.', '我向大家承诺：我们绝不首先攻击任何人。'],
};
