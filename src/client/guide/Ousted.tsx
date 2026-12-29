// Out of office: the nation has voted its government out and a caretaker (the AI) runs it for a few turns. The card
// stands where the chief of staff's report does; nothing pops up.
import type { GameState, Player } from '../../shared/types';
import { Icon } from '../ui-icons';
import { Portrait } from './Portrait';
import { say, type M } from './say';

const PARTY: Record<string, M> = { left: ['Left', '진보', 'левые', '左翼'], centre: ['Centre', '중도', 'центристы', '中间派'], right: ['Right', '보수', 'правые', '右翼'] };
export const OUT = {
  title: ['In opposition', '야당 시기', 'В оппозиции', '在野时期'],
  back: ['Back in office in {n} turns', '{n}턴 뒤 복귀', 'До возвращения ходов: {n}', '{n} 回合后重新执政'],
  bar: ['New government · you return on turn {t}', '새 정부가 운영 중 · {t}턴에 복귀', 'Новая власть · возврат на ходу {t}', '新政府执政中 · 第 {t} 回合回归'],
  why: ['You won only {v}% of the vote, so a new government ({p}) runs the nation for now.', '선거에서 {v}%를 얻는 데 그쳐, 새 정부({p})가 당분간 나라를 맡아요.', 'Вы набрали лишь {v}%, и страной пока правит новая власть ({p}).', '你只获得 {v}% 的选票，国家暂由新政府（{p}）执掌。'],
  does: ['It builds, trades and defends. It starts no wars, fires no missiles, sells no cities and signs no treaties.', '건설과 거래, 방어는 알아서 해요. 전쟁을 일으키거나 미사일을 쏘거나 도시를 팔지 않고, 조약도 맺지 않아요.', 'Она строит, торгует и обороняется, но не начинает войн, не запускает ракет, не продаёт города и не подписывает договоров.', '它会建设、贸易和防守，但不会开战、发射导弹、出售城市或签订条约。'],
  can: ['You can look at everything, watch the battles and chat. On turn {t} the nation is yours again.', '그동안 모든 화면과 전투를 볼 수 있고 채팅도 돼요. {t}턴에 다시 직접 이끌게 돼요.', 'Можно всё смотреть, следить за боями и писать в чат. На ходу {t} страна снова ваша.', '期间可以查看一切、观战和聊天。第 {t} 回合起国家重新由你领导。'],
  card: ['Caretaker government', '임시 정부', 'Временное правительство', '看守政府'], until: ['until turn {t}', '{t}턴까지', 'до хода {t}', '至第 {t} 回合'],
} satisfies Record<string, M>;
export const turnsOut = (s: GameState, p: Player) => (p.ousted ? Math.max(1, p.ousted.until - s.turn) : 0);

export function OustedCard({ s, p }: { s: GameState; p: Player }) {
  const o = p.ousted!, left = turnsOut(s, p), el = p.soc?.elections?.at(-1);
  return (
    <div className="elenacard ousted" data-notr>
      <div className="ec-head"><Portrait size={38} /><span className="ec-line"><small><Icon n="vote" size={12} /> {say(OUT.title)}</small><b>{say(OUT.back, { n: left })}</b></span>
        <span className="outdots" aria-hidden>{Array.from({ length: o.until - o.from }, (_, i) => <i key={i} className={i < s.turn - o.from ? 'done' : i === s.turn - o.from ? 'on' : ''} />)}</span></div>
      <p>{el && say(OUT.why, { v: Math.round(el.share), p: say(PARTY[p.soc!.party]) })} {say(OUT.does)}</p>
      <p className="muted">{say(OUT.can, { t: o.until })}</p>
    </div>);
}
