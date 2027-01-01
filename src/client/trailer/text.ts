// What the trailer says, in the four languages side by side.
import type { M } from '../guide/say';
export const T = {
  what: ['What is this game?', '어떤 게임인가요?', 'Что это за игра?', '这是什么游戏？'], long: ['45 seconds', '45초', '45 секунд', '45秒'],
  me: ['Your nation', '나의 나라', 'Ваша страна', '我的国家'], other: ['Atlas', '아틀라스', 'Атлас', '阿特拉斯'],
  dawn: ['Ten years ago, the borders fell.', '10년 전, 국경이 무너졌습니다.', 'Десять лет назад рухнули границы.', '十年前，国界崩塌了。'],
  dawn2: ['The nations are drawing the map again.', '이제 나라들이 지도를 다시 그립니다.', 'Теперь страны рисуют карту заново.', '如今，各国正在重画地图。'],
  land: ['One of them is waiting for you.', '그중 한 나라가 당신을 기다립니다.', 'Одна из них ждёт вас.', '其中一个国家，正在等你。'],
  build: ['Build its cities. Feed its people.', '도시를 세우고, 국민을 먹여 살리세요.', 'Стройте города. Кормите людей.', '建造城市，养活人民。'],
  talk: ['Meet the other leaders. Make promises.', '다른 지도자를 만나 약속을 나누세요.', 'Встречайтесь с лидерами. Давайте обещания.', '会见他国领袖，许下承诺。'],
  t1: ['We have iron. You have grain. Shall we?', '우리에겐 철이, 그쪽에는 식량이 있군요. 어떻습니까?', 'У нас железо, у вас зерно. Договоримся?', '我们有铁，你们有粮。如何？'],
  t2: ['Agreed. And nobody crosses the border.', '좋습니다. 대신 서로 국경은 넘지 맙시다.', 'Согласны. И границу никто не переходит.', '成交。但谁也不得越过边界。'],
  t3: ['You have my word.', '제 이름을 걸고 약속하죠.', 'Даю вам слово.', '我向你保证。'],
  war: ['Not every promise is kept.', '모든 약속이 지켜지지는 않습니다.', 'Не каждое слово держат.', '并非每个承诺都会兑现。'],
  strike: ['One decision can cost a city.', '결정 하나에 도시 하나가 무너집니다.', 'Одно решение может стоить города.', '一个决定，就可能毁掉一座城市。'],
  heal: ['And still, the city rises again.', '그래도 도시는 다시 일어섭니다.', 'И всё же город поднимается снова.', '即便如此，城市仍会重新站起。'],
  end: ['How will your nation be remembered?', '당신의 나라는 어떻게 기억될까요?', 'Какой запомнят вашу страну?', '你的国家将如何被铭记？'],
  end2: ['Plays in the browser, with friends or AI nations.', '설치 없이 바로, 친구나 AI 나라와 함께.', 'Прямо в браузере, с друзьями или странами ИИ.', '无需安装，与好友或AI国家同玩。'],
  again: ['Watch again', '다시 보기', 'Ещё раз', '再看一遍'],
} satisfies Record<string, M>;
