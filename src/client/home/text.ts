// The words of the home screen, in the four languages side by side.
import type { AGES, ETHNICITIES, GENDERS } from '../../shared/persona';
import type { M } from '../guide/say';
export type PanelId = 'found' | 'join' | 'me' | 'past' | 'learn' | 'install';
export const PANELS: Record<PanelId, M> = {
  found: ['New game', '새 게임', 'Новая игра', '新游戏'],
  join: ['Join with a code', '코드로 입장', 'Войти по коду', '用代码加入'],
  me: ['Profile', '프로필', 'Профиль', '个人资料'],
  past: ['Look back', '돌아보기', 'Хроника', '回顾'],
  learn: ['How to play', '게임 방법', 'Как играть', '游戏玩法'],
  install: ['Install the app', '앱으로 설치하기', 'Установка приложения', '安装应用'],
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
  color: ['Your nation\'s color', '내 나라 색', 'Цвет вашей страны', '我国的颜色'],
  colorText: ['Used in every new game. If a friend already has it, you get the next free one.', '새 게임마다 이 색으로 시작해요. 친구가 먼저 골랐다면 남은 색을 받아요.', 'Используется в каждой новой игре. Если его уже занял друг, вы получите следующий свободный.', '每局新游戏都会使用这个颜色。如果朋友已经选了，你会得到下一个空闲的颜色。'],
  colorGame: ['Changes this game only, for everyone in it. An AI nation swaps with you.', '이 게임에서만, 모두의 화면에서 바뀌어요. AI가 쓰던 색이면 서로 맞바꿔요.', 'Меняется только в этой игре, но у всех игроков. Если цвет занят ИИ, вы поменяетесь.', '只改变这一局，所有玩家都会看到。如果是 AI 正在用的颜色，会与你互换。'],
  taken: ['{c} (taken)', '{c} (이미 쓰는 중)', '{c} (занят)', '{c}（已被使用）'],
  leader: ['Your leader', '내 지도자', 'Ваш лидер', '你的领袖'], woman: ['Woman', '여성', 'Женщина', '女性'], man: ['Man', '남성', 'Мужчина', '男性'],
  skin: ["Your leader's skin", '내 지도자의 피부색', 'Цвет кожи вашего лидера', '领袖的肤色'], skinAuto: ['Any', '상관없음', 'Любой', '不限'], skinN: ['Skin {n} of {m}', '피부색 {n}/{m}', 'Оттенок {n} из {m}', '肤色 {n}/{m}'],
  skinText: ['Your generals and soldiers take after you. The more open your borders, the more of them come from elsewhere.', '내 장군과 병사들이 나를 닮아요. 국경을 활짝 열수록 여러 나라 출신이 섞여요.', 'Ваши генералы и солдаты похожи на вас. Чем открытее границы, тем больше среди них выходцев из других стран.', '你的将军和士兵会像你。边境越开放，来自各地的人就越多。'],
  turns: ['{n} turns', '{n}턴', 'ходов: {n}', '{n}回合'],
  signOut: ['Sign out', '로그아웃', 'Выйти', '退出登录'],
  tabRecord: ['My record', '내 기록', 'Мои игры', '我的战绩'], tabMe: ['About me', '개인 설정', 'Обо мне', '个人设置'],
  since: ['Playing since {d}', '{d}부터 함께했어요', 'В игре с {d}', '{d} 加入'],
  sPlayed: ['Games', '게임', 'Игры', '对局'], sWon: ['Won', '승리', 'Победы', '胜利'], sRate: ['Win rate', '승률', 'Доля побед', '胜率'], sPlace: ['Average place', '평균 순위', 'Среднее место', '平均名次'], sTurns: ['Turns played', '플레이한 턴', 'Сыграно ходов', '已玩回合'], sBest: ['Longest game', '가장 긴 게임', 'Самая долгая игра', '最长对局'],
  recent: ['Average place, turns and longest game are from your latest {n} games.', '평균 순위, 플레이한 턴, 가장 긴 게임은 최근 {n}판 기준이에요.', 'Среднее место, ходы и самая долгая игра — по последним {n} играм.', '平均名次、已玩回合和最长对局按最近{n}局计算。'],
  style: ['Play style', '플레이 성향', 'Стиль игры', '游戏风格'], badges: ['Badges', '뱃지', 'Значки', '徽章'], latest: ['Latest games', '최근 게임', 'Последние игры', '最近对局'],
  none: ['Finish your first game and your record appears here.', '첫 게임을 끝내면 여기에 전적이 쌓여요.', 'Закончите первую игру, и здесь появится ваша статистика.', '完成第一局后，战绩会显示在这里。'],
  guest: ['Records are kept with an account. Sign in to start yours.', '전적은 계정에 쌓여요. 로그인하면 시작할 수 있어요.', 'Статистика хранится в аккаунте. Войдите, чтобы начать её вести.', '战绩保存在账号中，登录后即可开始记录。'],
  age: ['Age', '나이', 'Возраст', '年龄'], gender: ['Gender', '성별', 'Пол', '性别'], ethnicity: ['Ethnicity', '인종', 'Этническая группа', '族裔'], nation: ['Nationality', '국적', 'Гражданство', '国籍'],
  unsaid: ['Prefer not to say', '밝히지 않음', 'Не указано', '不愿透露'],
  onlyYou: ['All optional, and only you can see it.', '모두 선택 사항이고, 나만 볼 수 있어요.', 'Всё по желанию, и видите это только вы.', '全部可选填，仅自己可见。'],
  keep: ['Keep with my account', '계정에도 저장하기', 'Хранить в аккаунте', '同时保存到账号'],
  keepText: ['I agree that my age, gender, ethnicity and nationality are stored on the server, so I see them on my other devices. Switch it off and they are deleted there.', '다른 기기에서도 볼 수 있도록 나이, 성별, 인종, 국적을 서버에 저장하는 데 동의해요. 끄면 서버에서 바로 지워요.', 'Я согласен на хранение возраста, пола, этнической группы и гражданства на сервере, чтобы видеть их на других устройствах. Выключите, и они будут удалены оттуда.', '我同意将年龄、性别、族裔和国籍保存到服务器，以便在其他设备上查看。关闭后会立即从服务器删除。'],
  here: ['Stored on this device only.', '이 기기에만 저장돼요.', 'Хранится только на этом устройстве.', '仅保存在本设备上。'],
  child: ['Under 14, this stays on your device only.', '14세 미만은 이 기기에만 저장돼요.', 'До 14 лет эти данные хранятся только на устройстве.', '未满14岁时，仅保存在本设备上。'],
} satisfies Record<string, M>;
export const AGE: Record<(typeof AGES)[number], M> = {
  u14: ['Under 14', '14세 미만', 'До 14', '14岁以下'], 14: ['14–19', '14~19세', '14–19', '14–19岁'], 20: ['20s', '20대', '20–29', '20多岁'], 30: ['30s', '30대', '30–39', '30多岁'],
  40: ['40s', '40대', '40–49', '40多岁'], 50: ['50s', '50대', '50–59', '50多岁'], 60: ['60s', '60대', '60–69', '60多岁'], 70: ['70 or over', '70세 이상', '70 и старше', '70岁及以上'],
};
export const GENDER: Record<(typeof GENDERS)[number], M> = { f: ['Woman', '여성', 'Женский', '女'], m: ['Man', '남성', 'Мужской', '男'], nb: ['Non-binary', '논바이너리', 'Небинарный', '非二元'], other: ['Other', '기타', 'Другое', '其他'] };
export const ETHNICITY: Record<(typeof ETHNICITIES)[number], M> = {
  east_asian: ['East Asian', '동아시아계', 'Восточная Азия', '东亚裔'], southeast_asian: ['Southeast Asian', '동남아시아계', 'Юго-Восточная Азия', '东南亚裔'], south_asian: ['South Asian', '남아시아계', 'Южная Азия', '南亚裔'], central_asian: ['Central Asian', '중앙아시아계', 'Центральная Азия', '中亚裔'],
  middle_eastern: ['Middle Eastern or North African', '중동·북아프리카계', 'Ближний Восток и Северная Африка', '中东或北非裔'], black: ['Black', '흑인', 'Чернокожие', '黑人'], white: ['White', '백인', 'Белые', '白人'], latino: ['Hispanic or Latino', '히스패닉·라틴계', 'Латиноамериканцы', '西班牙裔或拉丁裔'],
  indigenous: ['Indigenous', '원주민', 'Коренные народы', '原住民'], pacific: ['Pacific Islander', '태평양 섬 주민', 'Народы Океании', '太平洋岛民'], mixed: ['Mixed', '다인종', 'Смешанное происхождение', '混血'], other: ['Other', '기타', 'Другое', '其他'],
};
/** The nation colours by name, for people who cannot see or tell them apart. */
export const COLOR: Record<string, M> = {
  '#3b82f6': ['Blue', '파란색', 'Синий', '蓝色'], '#dc2626': ['Red', '빨간색', 'Красный', '红色'], '#22c55e': ['Green', '초록색', 'Зелёный', '绿色'], '#eab308': ['Yellow', '노란색', 'Жёлтый', '黄色'],
  '#a855f7': ['Purple', '보라색', 'Фиолетовый', '紫色'], '#ec4899': ['Pink', '분홍색', 'Розовый', '粉色'], '#14b8a6': ['Teal', '청록색', 'Бирюзовый', '青色'], '#f97316': ['Orange', '주황색', 'Оранжевый', '橙色'],
};
