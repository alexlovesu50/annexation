// The words of the home screen, in the four languages side by side.
import type { M } from '../guide/say';
export type PanelId = 'found' | 'join' | 'me' | 'past' | 'learn';
export const PANELS: Record<PanelId, M> = {
  found: ['New game', '새 게임', 'Новая игра', '新游戏'],
  join: ['Join with a code', '코드로 입장', 'Войти по коду', '用代码加入'],
  me: ['Profile', '프로필', 'Профиль', '个人资料'],
  past: ['Look back', '돌아보기', 'Хроника', '回顾'],
  learn: ['How to play', '게임 방법', 'Как играть', '游戏玩法'],
};
export const H = {
  menu: ['Main menu', '첫 화면 메뉴', 'Главное меню', '主菜单'],
  turn: ['Turn {n}', '{n}턴', 'Ход {n}', '第{n}回合'],
  go: ['Continue', '이어하기', 'Продолжить', '继续'],
  rooms: ['Your games', '내 게임방', 'Ваши игры', '我的游戏'],
  setup: ['Getting ready', '준비', 'Подготовка', '准备'], econ: ['Economy', '경제 단계', 'Экономика', '经济阶段'], mil: ['Military', '군사 단계', 'Военная фаза', '军事阶段'], over: ['Finished', '끝난 게임', 'Окончена', '已结束'],
  due: ['Your turn', '내 차례', 'Ваш ход', '轮到你'], fell: ['Fallen', '멸망', 'Пала', '已灭亡'], winner: ['{a} won', '{a} 승리', 'Победа: {a}', '{a} 获胜'], now: ['just now', '방금', 'только что', '刚刚'],
  drop: ['Remove?', '목록에서 뺄까요?', 'Убрать?', '移除？'], dropWhy: ["Remove from this device's list. The game itself goes on.", '이 기기의 목록에서만 빠져요. 게임은 그대로 남아요.', 'Убрать из списка на этом устройстве. Сама игра останется.', '仅从本设备的列表中移除，游戏本身不受影响。'],
  lobby: ['Waiting room', '대기실', 'В комнате', '等候室'],
  office: ['Take office', '지도자로 취임하기', 'Вступить в должность', '就任领袖'],
  foundText: ['You get a room of your own. Invite friends or add computer nations, then start.', '내 방이 생겨요. 친구를 초대하거나 AI 나라를 넣고 시작하세요.', 'Откроется ваша комната. Пригласите друзей или добавьте страны ИИ и начинайте.', '你会得到一个房间。邀请好友或加入电脑国家，然后开始。'],
  joinText: ['Ask your friend for the room code, or open the invite link they sent.', '친구에게 방 코드를 물어보거나, 친구가 보낸 초대 링크를 여세요.', 'Спросите у друга код комнаты или откройте ссылку, которую он прислал.', '向好友要房间代码，或打开对方发来的邀请链接。'],
  pastText: ['Finish a game and you can look back on it here.', '게임을 끝내면 여기서 다시 돌아볼 수 있어요.', 'Закончите игру, и её можно будет вспомнить здесь.', '完成一局后，可以在这里回顾。'],
  record: ['Your record', '지난 기록', 'Прошлые игры', '过往战绩'],
  won: ['Victory', '승리', 'Победа', '胜利'],
  place: ['Place {n} of {m}', '{m}개국 중 {n}위', '{n}-е место из {m}', '{m}国中第{n}名'],
  skin: ['Your skin', '내 피부색', 'Ваш цвет кожи', '你的肤色'], skinAuto: ['Any', '상관없음', 'Любой', '不限'], skinN: ['Skin {n} of {m}', '피부색 {n}/{m}', 'Оттенок {n} из {m}', '肤色 {n}/{m}'],
  skinText: ['Your generals and soldiers take after you. The more open your borders, the more of them come from elsewhere.', '내 장군과 병사들이 나를 닮아요. 국경을 활짝 열수록 여러 나라 출신이 섞여요.', 'Ваши генералы и солдаты похожи на вас. Чем открытее границы, тем больше среди них выходцев из других стран.', '你的将军和士兵会像你。边境越开放，来自各地的人就越多。'],
  turns: ['{n} turns', '{n}턴', 'ходов: {n}', '{n}回合'],
} satisfies Record<string, M>;
