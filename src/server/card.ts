// The card shown when the game's address is sent in a chat: a picture, a title and a line about the game. The apps that draw
// it only read the page's head and run nothing, so the server writes it there, in the language the asker seems to speak.
import type { IncomingHttpHeaders } from 'node:http';

type Lang = 'en' | 'ko' | 'ru' | 'zh';
const LOCALE: Record<Lang, string> = { en: 'en_US', ko: 'ko_KR', ru: 'ru_RU', zh: 'zh_CN' };
const WORDS: Record<'home' | 'join', Record<Lang, [title: string, about: string]>> = {
  home: {
    en: ['Annexation Online', 'Lead a nation on a living globe. Win by arms, by money, by culture, or by holding out. Play with friends or against the computer.'],
    ko: ['Annexation Online', '한 나라의 지도자가 되어 보세요. 힘으로, 돈으로, 문화로, 버티는 힘으로도 이길 수 있어요. 친구와도, AI와도 함께해요.'],
    ru: ['Annexation Online', 'Возглавьте страну на живом глобусе. Побеждайте силой, деньгами, культурой или стойкостью. С друзьями или против ИИ.'],
    zh: ['Annexation Online', '在真实的地球上领导一个国家。凭武力、财富、文化或坚守取胜。可与好友同玩，也可对战电脑。'],
  },
  join: {
    en: ['You are invited to a game of Annexation', 'A friend has kept a seat for you. Open the link to join.'],
    ko: ['Annexation 게임에 초대받았어요', '친구가 자리를 비워 두고 기다려요. 링크를 열고 바로 들어오세요.'],
    ru: ['Вас приглашают в игру Annexation', 'Друг ждёт вас за столом. Откройте ссылку и присоединяйтесь.'],
    zh: ['好友邀请你加入 Annexation', '位置已经留好。打开链接，马上加入。'],
  },
};

/** Chat apps name themselves; anyone else says which languages they read. */
export function cardLang(h: IncomingHttpHeaders): Lang {
  const ua = String(h['user-agent'] ?? '');
  if (/kakao|naver|yeti|daum/i.test(ua)) return 'ko';
  if (/vkshare|odklbot|yandex/i.test(ua)) return 'ru';
  if (/micromessenger|wechat|weibo|\bqq\//i.test(ua)) return 'zh';
  for (const x of String(h['accept-language'] ?? '').toLowerCase().split(',')) { const l = x.trim().slice(0, 2); if (l in LOCALE) return l as Lang; }
  return 'en';
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The page with the card in its head. `site`: the game's own address. Of the asked address only an invitation's room code
 *  is repeated: the link back to one's own seat carries a secret. */
export function withCard(page: string, site: string, h: IncomingHttpHeaders, join: unknown): string {
  const code = typeof join === 'string' && /^[A-Za-z0-9]{4,12}$/.test(join) ? join : null, lang = cardLang(h), [title, about] = WORDS[code ? 'join' : 'home'][lang];
  const tags: [string, string][] = [['og:type', 'website'], ['og:site_name', 'Annexation Online'], ['og:title', title], ['og:description', about], ['og:url', `${site}/${code ? `?join=${code}` : ''}`],
    ['og:image', `${site}/assets/card.jpg?v=1`], ['og:image:type', 'image/jpeg'], ['og:image:width', '1200'], ['og:image:height', '630'], ['og:image:alt', 'Annexation: the Earth at daybreak'], ['og:locale', LOCALE[lang]]];
  const head = tags.map(([p, v]) => `<meta property="${p}" content="${esc(v)}" />`).join('\n    ') + '\n    <meta name="twitter:card" content="summary_large_image" />';
  return page.replace('</head>', () => `  ${head}\n  </head>`);
}
