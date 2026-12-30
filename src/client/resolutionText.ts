/** What each resolution does once it is adopted, one effect a line, and what it takes to pass it. The rules themselves are in
 *  shared/engine/worldrules.ts and assembly.ts; {n} is the nation it is about. */
import type { ResolutionKind } from '../shared/types';
import type { M } from './guide/say';
import type { IconName } from './ui-icons';

export type Effect = readonly [icon: IconName, text: M];
export const EFFECTS: Record<ResolutionKind, readonly Effect[]> = {
  world_expo: [
    ['dev', ['{n}: pays 8 money, once', '{n}: 돈 8 지불 (한 번)', '{n}: платит 8 ден. ед., один раз', '{n}：支付 8 资金（一次）']],
    ['art', ['{n}: culture +3 a turn', '{n}: 문화 매 턴 +3', '{n}: культура +3 за ход', '{n}：每回合文化 +3']],
    ['people', ['{n}: tourism income and some stability each turn', '{n}: 매 턴 관광 수입과 약간의 안정도', '{n}: доход от туризма и немного стабильности каждый ход', '{n}：每回合获得旅游收入和少量稳定度']]],
  cultural_exchange: [
    ['art', ['Every nation: culture +1 a turn per nation it is at peace with', '모든 나라: 평화로운 상대국 하나마다 문화 매 턴 +1', 'Все страны: культура +1 за ход за каждую страну, с которой мир', '所有国家：每与一国和平，每回合文化 +1']],
    ['people', ['Relations warm a little each turn', '매 턴 서로 관계가 조금씩 좋아짐', 'Отношения понемногу теплеют каждый ход', '各国关系每回合略有改善']]],
  olympics: [
    ['art', ['{n}: culture +10', '{n}: 문화 +10', '{n}: культура +10', '{n}：文化 +10']],
    ['people', ['{n}: stability +5', '{n}: 안정도 +5', '{n}: стабильность +5', '{n}：稳定度 +5']],
    ['battle', ['Truce: an attacker loses 8 stability and the goodwill of all', '올림픽 휴전: 공격한 나라는 안정도 −8, 모든 나라와 관계 악화', 'Перемирие: напавший теряет 8 стабильности и расположение всех', '奥运休战：进攻国稳定度 −8，并失去各国好感']]],
  climate_accord: [
    ['oil', ['Every nation: oil output −15%', '모든 나라: 석유 생산 −15%', 'Все страны: добыча нефти −15%', '所有国家：石油产量 −15%']],
    ['globe', ['Pollution builds up half as fast', '오염이 쌓이는 속도 절반', 'Загрязнение растёт вдвое медленнее', '污染累积速度减半']]],
  reforestation: [
    ['dev', ['Every nation: pays 1.5 money a turn', '모든 나라: 매 턴 돈 1.5 지불', 'Все страны: платят по 1,5 ден. ед. за ход', '所有国家：每回合支付 1.5 资金']],
    ['globe', ['Pollution −3 a turn', '오염 매 턴 −3', 'Загрязнение −3 за ход', '污染每回合 −3']]],
  free_trade: [
    ['dev', ['Every nation not under sanctions: money income +4%', '제재받지 않는 모든 나라: 돈 수입 +4%', 'Все страны без санкций: денежный доход +4%', '所有未受制裁的国家：资金收入 +4%']],
    ['trade', ['Trades build twice the goodwill', '거래로 좋아지는 관계 2배', 'Сделки сближают вдвое сильнее', '贸易带来的好感翻倍']]],
  sanctions: [
    ['dev', ['{n}: money income −20%', '{n}: 돈 수입 −20%', '{n}: денежный доход −20%', '{n}：资金收入 −20%']],
    ['trade', ['{n}: no trade, no foreign investment', '{n}: 거래와 외국인 투자 금지', '{n}: ни торговли, ни иностранных инвестиций', '{n}：禁止贸易和外国投资']],
    ['bank', ['{n}: bond yield +2 points', '{n}: 국채 금리 +2%p', '{n}: ставка облигаций +2 пункта', '{n}：国债利率 +2 个百分点']]],
  development_fund: [
    ['upkeep', ['Richer half: pays 4% of its money income each turn', '잘사는 절반: 매 턴 돈 수입의 4%를 냄', 'Богатая половина: отдаёт 4% дохода каждый ход', '较富裕的一半国家：每回合缴纳资金收入的 4%']],
    ['dev', ['Poorer half: shares it', '어려운 절반: 그 돈을 나눠 받음', 'Бедная половина: делит эти деньги', '较贫困的一半国家：平分这笔资金']]],
  pandemic_preparedness: [
    ['dev', ['Every nation: pays 1 money a turn', '모든 나라: 매 턴 돈 1 지불', 'Все страны: платят по 1 ден. ед. за ход', '所有国家：每回合支付 1 资金']],
    ['shield', ['Epidemics start and spread half as often', '전염병 발생과 확산 절반', 'Эпидемии вспыхивают и ширятся вдвое реже', '疫情爆发和传播减半']]],
  global_vaccination: [
    ['dev', ['Every nation: pays up to 3 money, once', '모든 나라: 돈 최대 3 지불 (한 번)', 'Все страны: платят до 3 ден. ед., один раз', '所有国家：支付最多 3 资金（一次）']],
    ['shield', ['The epidemic ends at once', '전염병 즉시 종식', 'Эпидемия сразу прекращается', '疫情立即结束']],
    ['people', ['Every nation: stability +3', '모든 나라: 안정도 +3', 'Все страны: стабильность +3', '所有国家：稳定度 +3']]],
  condemn_aggression: [
    ['people', ['{n}: stability −10', '{n}: 안정도 −10', '{n}: стабильность −10', '{n}：稳定度 −10']],
    ['flag', ['{n}: loses the goodwill of those who vote for it', '{n}: 찬성한 나라들과 관계 악화', '{n}: теряет расположение голосовавших «за»', '{n}：失去赞成国的好感']],
    ['bank', ['{n}: bond yield +1.5 points', '{n}: 국채 금리 +1.5%p', '{n}: ставка облигаций +1,5 пункта', '{n}：国债利率 +1.5 个百分点']]],
  tech_controls: [
    ['science', ['{n}: research succeeds half as often', '{n}: 연구 성공 확률이 절반으로 줄어듦', '{n}: исследования удаются вдвое реже', '{n}：研究成功率减半']]],
  arms_limitation: [
    ['build', ['Every nation: at most 3 new units a turn', '모든 나라: 새 유닛은 한 턴에 3개까지', 'Все страны: не более 3 новых частей за ход', '所有国家：每回合最多新建 3 个单位']]],
  maritime_task_force: [
    ['sea', ['Every navy escorts the merchant ships of all', '모든 해군이 모든 나라의 상선을 호위', 'Каждый флот охраняет торговые суда всех стран', '各国海军共同护航所有商船']],
    ['battle', ['Patrols drive pirates out faster', '초계로 해적을 더 빨리 몰아냄', 'Патрули быстрее изгоняют пиратов', '巡逻更快驱逐海盗']]],
  law_of_the_sea: [
    ['sea', ['Disputed waters are shared: working them no longer sours relations', '분쟁 수역을 함께 사용: 개발해도 관계가 나빠지지 않음', 'Спорные воды общие: работы в них не портят отношений', '共享争议海域：开发不再恶化关系']],
    ['shield', ['Only a hostile navy can blockade sea facilities', '해상 시설은 적대국 해군만 봉쇄 가능', 'Блокировать морские объекты может лишь враждебный флот', '只有敌对海军能封锁海上设施']]],
  council_seat: [
    ['shield', ['{n}: permanent seat on the Security Council', '{n}: 안보리 상임이사국이 됨', '{n}: постоянное место в Совете Безопасности', '{n}：成为安理会常任理事国']],
    ['vote', ['With it: a veto over new seats', '새 상임이사국 선출에 거부권을 가짐', 'С ним: вето на новые места', '对新增席位拥有否决权']],
    ['trade', ['The seat is lost under sanctions', '제재를 받으면 자리를 잃음', 'Под санкциями место теряется', '受制裁时失去席位']]],
  nuclear_censure: [
    ['shield', ['{n}: loses its permanent seat, none for 12 turns', '{n}: 상임이사국 자격 박탈, 12턴 동안 재선출 불가', '{n}: теряет постоянное место, 12 ходов без права вернуться', '{n}：失去常任席位，12 回合内不得重新当选']],
    ['trade', ['{n}: economic sanctions for 6 turns', '{n}: 6턴 동안 경제 제재', '{n}: экономические санкции на 6 ходов', '{n}：受经济制裁 6 回合']]],
  reserve_currency: [
    ['trade', ['Members trade in the money of {n}: its share of the world\'s money grows faster', '회원국끼리 {n}의 돈으로 거래: 세계 돈에서 차지하는 몫이 더 빨리 커짐', 'Участники торгуют в деньгах страны {n}: их доля в мире растёт быстрее', '成员国以{n}的货币结算：其在世界货币中的份额增长更快']],
    ['bank', ['Those who vote for it: bond yield −0.5 points', '찬성한 나라: 국채 금리 −0.5%p', 'Голосовавшие «за»: ставка облигаций −0,5 пункта', '赞成国：国债利率 −0.5 个百分点']],
    ['dev', ['Those who vote for it: share what {n} promised', '찬성한 나라: {n}에서 약속한 몫을 나눠 받음', 'Голосовавшие «за»: делят обещанное страной {n}', '赞成国：分享{n}承诺的份额']],
    ['battle', ['Ends if {n} attacks a member', '{n}의 회원국 공격 시 협정 종료', 'Прекращается, если {n} нападёт на участника', '若{n}攻击成员国，协定终止']],
    ['regroup', ['Replaces any earlier accord', '이전 협정을 대신함', 'Заменяет прежнее соглашение', '取代此前的协定']]],
  nuclear_test_ban: [
    ['uranium', ['No new nuclear weapons, tests or enrichment', '새 핵무기, 핵실험, 우라늄 농축 금지', 'Никаких новых ядерных зарядов, испытаний и обогащения', '禁止新增核武器、核试验和铀浓缩']],
    ['battle', ['Whoever fires one is put under sanctions at once', '핵무기를 쏜 나라는 바로 제재', 'Применивший оружие сразу попадает под санкции', '使用核武器的国家立即受到制裁']]],
};
/** What happens once and stays has no term. */
export const ONCE: Partial<Record<ResolutionKind, 'stays' | 'once'>> = { council_seat: 'stays', global_vaccination: 'once' };

export const BILL = {
  needs: ['To pass', '통과 요건', 'Чтобы принять', '通过条件'], does: ['If it passes', '통과되면', 'Если примут', '通过后'], votes: ['Votes', '투표 현황', 'Голоса', '投票情况'],
  share: ['For: at least {f} of the votes', '전체 표의 {f} 이상 찬성', '«За»: не менее {f} голосов', '赞成票至少占 {f}'], shareOthers: ['For: at least {f}, without the accused', '당사국을 뺀 표의 {f} 이상 찬성', '«За»: не менее {f}, без обвиняемого', '除被告外，赞成票至少占 {f}'],
  more: ['More for than against', '반대보다 찬성이 많음', '«За» больше, чем «против»', '赞成多于反对'],
  noveto: ['No permanent member votes against', '상임이사국의 반대(거부권) 없음', 'Никто из постоянных членов не против', '没有常任理事国反对'], cantveto: ['Nobody can veto it', '거부권 없음', 'Вето невозможно', '任何国家不得否决'],
  vetoed: ['Vetoed by {x}', '거부권 행사: {x}', 'Вето: {x}', '{x} 行使否决权'], accused: ['You stand accused: you may speak, but not vote', '우리가 당사국이라 발언만 할 수 있고 투표는 못 해요', 'Вы обвиняемый: можно выступить, но не голосовать', '你是被告：可以发言，但不能投票'],
  of: ['{x} of {n}', '{x} / {n}표', '{x} из {n}', '{x} / {n} 票'], yes: ['For', '찬성', 'За', '赞成'], no: ['Against', '반대', 'Против', '反对'], needMark: ['needed {x}', '필요 {x}', 'нужно {x}', '需要 {x}'],
  turns: ['for {n} turns', '{n}턴 동안', 'на {n} ход.', '持续 {n} 回合'], stays: ['no time limit', '기한 없음', 'бессрочно', '无期限'], once: ['once', '한 번', 'один раз', '一次'],
  by: ['Tabled by {x}', '{x} 발의', 'Внесено: {x}', '{x} 提出'], byAll: ['Tabled by the Assembly', '총회가 직접 발의', 'Внесено самой Ассамблеей', '由大会提出'],
  agenda: ['On the agenda', '표결 안건', 'Повестка дня', '表决议案'], left: ['until turn {t}', '{t}턴까지', 'до хода {t}', '至第 {t} 回合'],
  hall: ['All votes', '전체 표', 'Всего голосов', '总票数'], seats: ['Security Council', '안전보장이사회', 'Совет Безопасности', '安全理事会'],
} satisfies Record<string, M>;
