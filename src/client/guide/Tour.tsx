/** What is where on the screen, before the first turn: one part after another stands in the light with a few words
 *  beside it. The tabs are really opened, so what is told can be seen. Shown once, reopened from the handbook. */
import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBack } from '../back';
import { Portrait } from './Portrait';
import { S } from './chapters';
import { say, type M } from './say';

interface Stop { at: string; tab?: number; title: M; text: M }
const TABS = '.main > .side .tabs button';
const STOPS: Stop[] = [
  { at: '.topbar .res > .reschip:not(.budgetchip)', title: ['What you have', '자원 잔량', 'Ваши запасы', '资源存量'],
    text: ['Money, gold, grain, iron, oil and uranium, then your cities. Red means you are running short. Tap one to see what it is for.', '돈, 금, 식량, 철, 석유, 우라늄과 도시 수예요. 빨갛게 바뀌면 모자란다는 뜻이고, 누르면 어디에 쓰는지 나와요.', 'Деньги, золото, зерно, железо, нефть, уран и число городов. Красный цвет означает нехватку. Нажмите, чтобы узнать, зачем это нужно.', '资金、黄金、粮食、铁、石油、铀和城市数量。变红表示不足，点按可查看用途。'] },
  { at: '.topbar .budgetchip', title: ['Income and spending', '수입과 지출', 'Доходы и расходы', '收入与支出'],
    text: ['Green comes in next turn, red goes out. If red is bigger, your money shrinks. Tap it for every item.', '초록은 다음 턴에 들어올 돈, 빨강은 나갈 돈이에요. 빨강이 더 크면 돈이 줄어요. 누르면 항목별로 볼 수 있어요.', 'Зелёное придёт в следующем ходу, красное уйдёт. Если красного больше, денег станет меньше. Нажмите, чтобы увидеть все статьи.', '绿色是下回合的收入，红色是支出。红色更大时资金会减少。点按可查看明细。'] },
  { at: '.topbar .pebbles', title: ['Steps of a turn', '턴의 순서', 'Шаги хода', '回合步骤'],
    text: ['First the economy: collect, pay, buy. Then the army: move, fight, regroup. Press Ready when you are done; the next step begins when everyone is ready.', '먼저 경제(수입, 유지비, 구매), 그다음 군사(이동, 전투, 재정비) 순서예요. 할 일을 마치면 준비 완료를 누르세요. 모두 준비하면 다음 단계로 넘어가요.', 'Сначала экономика: доход, содержание, покупки. Затем армия: движение, бой, перегруппировка. Закончив, нажмите «Готово»; следующий шаг начнётся, когда готовы все.', '先是经济：收入、维护、购买；再是军事：移动、战斗、重整。完成后点“准备”，全员准备好便进入下一步。'] },
  { at: '.main > .mapwrap', title: ['The world', '세계 지도', 'Карта мира', '世界地图'],
    text: ['Drag to turn the globe, pinch or scroll to come closer. Tap a territory to see its cities, resources and units. The button in the corner changes what the map shows.', '끌어서 지구를 돌리고, 두 손가락이나 휠로 확대해요. 영토를 누르면 도시, 자원, 부대가 나와요. 모서리 버튼으로 지도 종류를 바꿀 수 있어요.', 'Тяните, чтобы вращать глобус, сводите пальцы или крутите колесо для масштаба. Нажмите на землю, чтобы увидеть города, ресурсы и войска. Кнопка в углу меняет вид карты.', '拖动旋转地球，双指或滚轮缩放。点按领土可查看城市、资源和部队。角落的按钮可切换地图类型。'] },
  { at: TABS, tab: 0, title: ['Command', '명령', 'Приказы', '指挥'],
    text: ['What to do now. Your chief of staff reports here, and a territory you tap opens here: buy units, build, move.', '지금 할 일이 모이는 곳이에요. 비서실장의 보고를 받고, 누른 영토에서 부대를 사고 짓고 움직여요.', 'Что делать сейчас. Здесь докладывает глава аппарата и открывается выбранная земля: покупка войск, стройка, движение.', '当前要做的事都在这里。幕僚长在此汇报，点按的领土也在此打开：购买部队、建造、移动。'] },
  { at: TABS, tab: 1, title: ['Nation', '국가', 'Страна', '国家'],
    text: ['Stability, approval, laws and leaders, and research. Stability below 50 cuts your income.', '안정도, 지지율, 정책과 연구를 봐요. 안정도가 50 아래로 떨어지면 수입이 줄어요.', 'Стабильность, поддержка, законы и наука. При стабильности ниже 50 доход падает.', '稳定度、支持率、政策与科研。稳定度低于50会减少收入。'] },
  { at: TABS, tab: 2, title: ['Economy', '경제', 'Экономика', '经济'],
    text: ['Taxes, interest rate, bonds, gold and shares. Taxes are most of your money.', '세금, 금리, 국채, 금과 주식을 다뤄요. 수입은 대부분 세금에서 나와요.', 'Налоги, ставка, облигации, золото и акции. Основные деньги дают налоги.', '税收、利率、国债、黄金与股票。大部分收入来自税收。'] },
  { at: TABS, tab: 3, title: ['Military', '군사', 'Армия', '军事'],
    text: ['Your forces, air defence and missiles. Intel, next to it, tells what the others have and guards your own secrets.', '내 병력, 방공, 미사일을 봐요. 옆의 첩보에서는 다른 나라를 살피고 우리 비밀을 지켜요.', 'Войска, ПВО и ракеты. Рядом разведка: что есть у других и как уберечь свои тайны.', '部队、防空与导弹。旁边的情报页可查探他国并守护本国机密。'] },
  { at: TABS, tab: 4, title: ['Foreign Affairs', '외교통상', 'Внешние дела', '外交通商'],
    text: ['Treaties, votes in the World Assembly and trade. Buy the resources you lack from others here.', '조약, 세계 총회 투표, 무역을 해요. 모자란 자원은 여기서 다른 나라와 거래하세요.', 'Договоры, голосования Ассамблеи и торговля. Недостающие ресурсы покупайте здесь.', '条约、世界大会投票与贸易。缺少的资源可在此与他国交易。'] },
  { at: TABS, tab: 5, title: ['News', '소식', 'Новости', '消息'],
    text: ['Talk with the other nations, AI ones too, and read notices and the newspaper. A red number is something new.', '다른 나라와 대화하고 알림과 신문을 읽어요. AI 나라와도 이야기할 수 있어요. 빨간 숫자는 새 소식이에요.', 'Переписка с другими странами, в том числе с ИИ, уведомления и газета. Красное число означает новое.', '与各国（包括AI）交谈，查看通知和报纸。红色数字表示有新消息。'] },
  { at: '.topbar .powerbtn', title: ['Power', '국력', 'Мощь', '国力'],
    text: ['How you stand against the others and who is close to winning. You can see this tour again from the handbook in the settings.', '다른 나라와 내 국력을 견주고, 누가 승리에 가까운지 봐요. 이 설명은 설정의 안내서에서 다시 볼 수 있어요.', 'Сравнение с другими странами и кто ближе к победе. Этот показ можно повторить из справочника в настройках.', '与他国比较国力，看谁最接近胜利。此介绍可在设置中的手册里重看。'] },
];
export const TOUR = { open: ['See the screen explained again', '화면 설명 다시 보기', 'Показать экран ещё раз', '重看界面介绍'], go: ['Begin', '시작하기', 'Начать', '开始'] } satisfies Record<string, M>;
export const startTour = () => window.dispatchEvent(new CustomEvent('annex:tour'));

const find = (x: Stop) => { const e = document.querySelectorAll<HTMLElement>(x.at)[x.tab ?? 0]; return e && e.offsetParent !== null ? e : null; };
type Box = { x: number; y: number; w: number; h: number };
/** Where it is: all of a row of chips; of the map, what neither the bar nor a phone's sheet covers. */
function boxOf(x: Stop, e: HTMLElement): Box {
  const all = (x.tab === undefined ? [...document.querySelectorAll<HTMLElement>(x.at)] : [e]).map((q) => q.getBoundingClientRect()), map = x.at.includes('mapwrap'), p = map ? -5 : 5;
  let l = Math.min(...all.map((r) => r.left)), t = Math.min(...all.map((r) => r.top)), r = Math.max(...all.map((q) => q.right)), b = Math.max(...all.map((q) => q.bottom));
  if (map) { const bar = document.querySelector('.topbar')?.getBoundingClientRect(), side = document.querySelector('.main > .side')?.getBoundingClientRect(); if (bar) t = Math.max(t, bar.bottom); if (side) { if (side.left <= l + 4) b = Math.min(b, side.top); else r = Math.min(r, side.left); } }
  l = Math.max(3, l - p); t = Math.max(3, t - p); r = Math.min(window.innerWidth - 3, r + p); b = Math.min(window.innerHeight - 3, b + p);
  return { x: l, y: t, w: r - l, h: b - t };
}

export function Tour({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0), [box, setBox] = useState<Box | null>(null), stop = STOPS[i], last = i === STOPS.length - 1;
  const end = () => { if (find(STOPS[4])) document.querySelectorAll<HTMLElement>(TABS)[0]?.click(); onDone(); };
  const go = (d: 1 | -1) => { let k = i + d; while (STOPS[k] && !find(STOPS[k])) k += d; if (k >= STOPS.length) end(); else if (k >= 0) setI(k); };
  useBack(true, () => (i > 0 ? go(-1) : end()));
  useEffect(() => { if (stop.tab !== undefined) { const e = find(stop); if (e && !e.classList.contains('on')) e.click(); } }, [stop]);
  // follows its part of the screen: the bar grows, a phone turns
  useLayoutEffect(() => {
    const look = () => { const e = find(stop); if (!e) { setBox(null); return; } const n = boxOf(stop, e);
      setBox((b) => (b && Math.abs(b.x - n.x) + Math.abs(b.y - n.y) + Math.abs(b.w - n.w) + Math.abs(b.h - n.h) < 1 ? b : n)); };
    look(); const t = setInterval(look, 150); window.addEventListener('resize', look);
    return () => { clearInterval(t); window.removeEventListener('resize', look); };
  }, [stop]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') end(); else if (e.key === 'ArrowRight' || e.key === 'Enter') go(1); else if (e.key === 'ArrowLeft') go(-1); else return; e.preventDefault(); e.stopPropagation(); };
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true);
  });
  const H = window.innerHeight, W = window.innerWidth, wide = Math.min(380, W - 24);
  // beside the light where there is room, or inside its lower edge when it fills the screen
  const under = box ? H - box.y - box.h : 0, over = box ? box.y : 0;
  const left = box ? Math.max(12, Math.min(W - wide - 12, box.x + box.w / 2 - wide / 2)) : (W - wide) / 2;
  const place = !box ? { left, top: H / 2 - 90 } : under > 230 ? { left, top: box.y + box.h + 12 } : over > 230 ? { left, bottom: H - box.y + 12 } : { left, bottom: under + 16 };
  return createPortal(
    <div className="tour" role="dialog" aria-modal aria-label={say(stop.title)} data-notr onClick={() => go(1)}>
      <i className="tour-light" style={box ? { left: box.x, top: box.y, width: box.w, height: box.h } : { left: W / 2, top: H / 2, width: 0, height: 0 }} />
      <div className="tour-card" key={i} style={{ width: wide, ...place }} onClick={(e) => e.stopPropagation()}>
        <div className="tour-head"><Portrait size={28} /><b>{say(stop.title)}</b><small>{i + 1}/{STOPS.length}</small></div>
        <p>{say(stop.text)}</p>
        <div className="tour-foot"><button className="linkish" onClick={end}>{say(S.skip)}</button><span className="grow" />
          {i > 0 && <button className="small" onClick={() => go(-1)}>{say(BACK)}</button>}<button className="small primary" onClick={() => go(1)}>{say(last ? TOUR.go : S.next)}</button></div>
      </div>
    </div>, document.body);
}
const BACK: M = ['Back', '이전', 'Назад', '上一步'];
