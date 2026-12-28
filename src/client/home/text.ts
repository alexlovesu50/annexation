// The words of the home screen, in the four languages side by side.
import type { M } from '../guide/say';
export type ArmsId = 'go' | 'found' | 'join' | 'me' | 'past' | 'learn';
export const ARMS: Record<ArmsId, M> = {
  go: ['Continue', '이어하기', 'Продолжить', '继续游戏'],
  found: ['New game', '새 게임', 'Новая игра', '新游戏'],
  join: ['Join a friend', '친구 방', 'К другу', '加入好友'],
  me: ['Profile', '프로필', 'Профиль', '个人资料'],
  past: ['Look back', '돌아보기', 'Хроника', '回顾'],
  learn: ['How to play', '게임 방법', 'Как играть', '游戏玩法'],
};
export const H = {
  menu: ['Main menu', '첫 화면 메뉴', 'Главное меню', '主菜单'],
  none: ['None yet', '아직 없어요', 'Пока нет', '暂无'],
  many: ['{n} games', '{n}판', 'Игр: {n}', '{n}局'],
  turn: ['Turn {n}', '{n}턴', 'Ход {n}', '第{n}回合'],
  lobby: ['Waiting room', '대기실', 'В комнате', '等候室'],
  signin: ['Sign in', '로그인', 'Войти', '登录'],
  code: ['Room code', '방 코드', 'Код комнаты', '房间代码'],
  office: ['Take office', '취임하기', 'Вступить', '就任'],
  room: ['Your own room', '내 방 만들기', 'Своя комната', '创建房间'],
  rules: ['Handbook', '안내서', 'Справочник', '手册'],
  foundText: ['You get a room of your own. Invite friends or add computer nations, then start.', '내 방이 생겨요. 친구를 초대하거나 AI 나라를 넣고 시작하세요.', 'Откроется ваша комната. Пригласите друзей или добавьте страны ИИ и начинайте.', '你会得到一个房间。邀请好友或加入电脑国家，然后开始。'],
  joinText: ['Ask your friend for the room code, or open the invite link they sent.', '친구에게 방 코드를 물어보거나, 친구가 보낸 초대 링크를 여세요.', 'Спросите у друга код комнаты или откройте ссылку, которую он прислал.', '向好友要房间代码，或打开对方发来的邀请链接。'],
  goText: ['No game is under way. Start a new one, or join a friend.', '하고 있는 게임이 없어요. 새 게임을 시작하거나 친구 방에 들어가 보세요.', 'Сейчас нет начатых игр. Начните новую или присоединитесь к другу.', '目前没有进行中的游戏。开始新游戏，或加入好友的房间。'],
  pastText: ['Finish a game and you can look back on it here.', '게임을 끝내면 여기서 다시 돌아볼 수 있어요.', 'Закончите игру, и её можно будет вспомнить здесь.', '完成一局后，可以在这里回顾。'],
  record: ['Your record', '지난 기록', 'Прошлые игры', '过往战绩'],
  won: ['Victory', '승리', 'Победа', '胜利'],
  place: ['Place {n} of {m}', '{m}개국 중 {n}위', '{n}-е место из {m}', '{m}国中第{n}名'],
  turns: ['{n} turns', '{n}턴', 'ходов: {n}', '{n}回合'],
} satisfies Record<string, M>;
