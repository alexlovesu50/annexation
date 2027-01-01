// First-visit tutorials: the first time a screen opens, a short card explains it. "?" in the top bar replays
// the one for the screen in front. Seen cards are remembered on this device.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { forgetSeen } from './seen';
import { Portrait } from './guide/Portrait';

interface Tut { title: string; steps: string[]; prio: number }

export const TUTORIALS = {
  lobby: { prio: 0, title: 'Setting up a game', steps: [
    'Add AI nations with "Add AI" and pick each one\'s personality. Friends can join with the room code.',
    'Pick a scenario for how the world begins. Every number can be changed under Detailed settings.',
    'Press Start game at the bottom when everyone is in.'] },
  welcome: { prio: 0, title: 'Welcome to Annexation', steps: [
    'Drag to turn the globe, scroll or pinch to zoom. Tap a territory to see its terrain, resources, cities and units.',
    'The top bar shows your resources. Hover or tap a chip to learn what it is for. "?" replays these tips.',
    'Each turn has an economic phase (collect, pay upkeep, buy) and a military phase (move, fight). Most steps end when every player presses Ready.',
    'The side panel: Command for what to do now, then Nation, Economy, Military, Foreign Affairs and News. The handbook in the settings explains every step.'] },
  setup_capitals: { prio: 0, title: 'Choose your capital', steps: [
    'Pick a highlighted territory for your capital. It is where your nation starts.',
    'Your buying range spreads from the capital, so pick land near resources (switch to Terrain view to see them).'] },
  setup_cities: { prio: 0, title: 'Place your cities', steps: [
    'Players take turns placing city stacks on highlighted land.',
    'Cities make money every turn, and a city on resource-rich land also produces that resource.'] },
  setup_units: { prio: 0, title: 'Place your starting army', steps: [
    'Pick a unit type in the Command panel, then tap one of your city territories to place it. Sea units go on adjacent sea.',
    '"Auto-place the rest" spreads them for you.'] },
  econ_upkeep: { prio: 0, title: 'Upkeep', steps: [
    'Your army costs money every turn. Pay it here, or disband units you cannot afford.',
    'Press Ready when done.'] },
  econ_purchase: { prio: 0, title: 'Buying', steps: [
    'Tap one of your city territories to buy units there (one purchase per city per turn). Pulsing buttons are things you can afford now.',
    'On resource-rich land you can build oil wells, iron mines or farmland to raise production.',
    'Trade resources with other nations under Foreign Affairs → Trade. Press Ready when done.'] },
  mil_move: { prio: 0, title: 'Military movement', steps: [
    'All nations move at the same time. Select units on a territory, then tap a green tile to move or a red tile to attack.',
    'Going farther than usual costs 1 oil for every 2 steps. Press Ready when you have finished moving.',
    'The step ends when everyone is ready. If you are attacked after that, you get 30 seconds to answer.'] },
  mil_noncombat: { prio: 0, title: 'Regroup', steps: [
    'After battles, move units that did not fight and land your aircraft. Press Ready when done.'] },
  mil_combat: { prio: 0, title: 'Battles', steps: [
    'Every attacked territory becomes a battle. Yours open automatically. To watch the others, tap the battle bubble on the map.'] },
  negotiation: { prio: 1, title: 'Negotiation', steps: [
    'The game is paused for talks. Chat with other nations and send trades.',
    'Vote to end when you are done. The timer ends it anyway.'] },
  trade: { prio: 1, title: 'Trading', steps: [
    'Build an offer: what you give, what you want, and to whom. Resources, units and cities can all be traded.',
    'Trades happen during the economic phase. AI nations judge offers by what they need and how they feel about you.'] },
  chat: { prio: 1, title: 'Diplomacy chat', steps: [
    'Write to everyone or pick recipients for a private message. AI nations answer in your language.',
    'Ask them for peace, trades, an alliance or a joint attack ("let\'s attack X"). What they promise really changes how they act.'] },
  nation: { prio: 1, title: 'Your nation', steps: ["How your country is doing: capital, next turn's budget, stability, prices, people, leader, and culture.", 'Culture steadies your nation. Stability below 50 cuts income and makes borrowing expensive.', 'From turn 5, choose a national path here: military power, trading neutral, culture and science, or self-reliance. The choice is for good and decides which victories are open to you.'] },
  military: { prio: 1, title: 'Military', steps: ['Deployment, air defence, missiles, and the test range for rockets and nuclear devices. The research itself is under Nation → Research & development.'] },
  intel: { prio: 1, title: 'Intelligence', steps: ['Everything you know about the others: what agents, hackers, satellites and your own troops have found, one file per nation.', 'Plant agents first. Then you can watch their forces, steal technology, sabotage or meddle. Every operation can be caught.'] },
  economy: { prio: 1, title: 'Economy', steps: ['Treasury: money you do not spend stays, but inflation eats it, and buying far beyond your output in one turn costs more. Gold, foreign bonds and shares keep their value; issue bonds to borrow; buyers at the auction set your yield.', 'Taxes are most of your money: set a rate for each one, or pick a ready-made level. Higher rates bring in more now and cost votes, growth or stable prices.', 'Banks: policy and lending rates, household loans, national debt and foreign reserves. Stocks: national indices and six industries moved by output, investment and technology.'] },
  science: { prio: 1, title: 'Research & development', steps: ['Every technology is here, civil and military, in six fields. A card is one line of technology: finish a step and the next one opens.'] },
  assembly: { prio: 1, title: 'Diplomacy', steps: [
    'The World Assembly meets every 2 turns. Each nation may table one resolution on culture, the environment, the economy, health or security, and every nation votes.',
    'Votes are weighted by influence: culture, great works, embassies and aid. A resolution passes with more votes for than against and at least 40% of all votes.',
    'Relations: trade, aid, embassies and voting together warm them; attacks and denunciations sour them. Friends trade more generously and are slower to attack you.',
    'Treaties: draft a peace treaty, non-aggression pact, cooperation agreement or alliance and sign it by hand or electronically. It comes into force when every party has signed; allies share vision and territory and defend each other. Open the diplomatic map to see who stands with whom.'] },
  power: { prio: 2, title: 'Hard power', steps: [
    'Compare nations: economy, population, science and military.',
    'Foreign numbers only include what you can see, so the real strength may be higher.'] },
  battle_peace: { prio: 3, title: 'Fight or coexist?', steps: [
    'Before a battle, both commanders may agree to share the territory peacefully.',
    'Offer peace and wait for the answer, or press Fight! to start the battle at once. After about 30 seconds without a deal, the battle begins.'] },
  battle_wego: { prio: 3, title: 'Land battle', steps: [
    'Battles are fought on the real terrain, in at most 8 rounds. You have 30 seconds to give orders, then both sides act at the same time.',
    'Choose units, or nobody for all of them, then one task: Attack, Flank, Hold the line, Scout, Fall back or Retreat. Your staff finds the way and the targets, and the task holds until you change it.',
    'Artillery can fire or lay smoke on a point. You only see what your troops can see.',
    'Press Ready to play the round early. When the time runs out it starts anyway, and units keep their last orders. Retreat pulls everyone back to your edge.'] },
  battle_air: { prio: 3, title: 'Air battle', steps: [
    'An escorted raid has met interceptors. The attacker must get a bomber to the target, the defender must stop them all.',
    'Select an aircraft and pick an order, or tap an enemy with a fighter selected. Height matters: shots from above and from behind hit more often.',
    'You have 30 seconds to give orders, then both sides fly at the same time. Aircraft without a new order carry on with their last one.'] },
  battle_tactical: { prio: 3, title: 'Air battle', steps: [
    'First place your pieces on your rows, then the sides take turns moving.',
    'Legal moves are highlighted when you select a piece. Capture the enemy pieces to win, or retreat.'] },
} satisfies Record<string, Tut>;
export type TutId = keyof typeof TUTORIALS;

const SEEN = 'annex.tut.seen', OFF = 'annex.tut.off';
const read = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(SEEN) ?? '[]')); } catch { return new Set(); } };
let seen = read();
let off = localStorage.getItem(OFF) === '1';
let open: TutId[] = [];
let forced: TutId | null = null;
let snap = '';
const subs = new Set<() => void>();

function current(): TutId | null {
  if (forced && open.includes(forced)) return forced;
  if (off) return null;
  let best: TutId | null = null;
  for (const id of open) if (!seen.has(id) && (!best || TUTORIALS[id].prio > TUTORIALS[best].prio)) best = id;
  return best;
}
function emit() { snap = String(current()); subs.forEach((f) => f()); }
const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f); };

function close(id: TutId, all = false) {
  seen.add(id);
  localStorage.setItem(SEEN, JSON.stringify([...seen]));
  if (all) { off = true; localStorage.setItem(OFF, '1'); }
  forced = null;
  emit();
}

/** Did this device already play before the story existed? */
export const playedBefore = () => seen.has('econ_purchase');
export function muteTips() { off = true; localStorage.setItem(OFF, '1'); emit(); }

/** Replays the tutorial of the screen in front (the most important one open). */
export function replayTutorial() {
  let best: TutId | null = null;
  for (const id of open) if (!best || TUTORIALS[id].prio >= TUTORIALS[best].prio) best = id;
  forced = best;
  off = false; localStorage.removeItem(OFF);
  forgetSeen();
  emit();
}

/** Declares that a screen is showing. Its tutorial appears the first time. */
export function Tutorial({ id }: { id: TutId }) {
  useEffect(() => { open.push(id); emit(); return () => { open = open.filter((x) => x !== id); if (forced === id) forced = null; emit(); }; }, [id]);
  const top = useSyncExternalStore(subscribe, () => snap);
  return top === id ? <TutCard id={id} /> : null;
}

function TutCard({ id }: { id: TutId }) {
  const t: Tut = TUTORIALS[id];
  const [i, setI] = useState(0);
  useEffect(() => setI(0), [id]);
  const last = i >= t.steps.length - 1;
  return (
    <div className="tut" role="dialog" aria-label={t.title}>
      <div className="tut-head"><b><Portrait size={26} />{t.title}</b><span className="muted">{i + 1}/{t.steps.length}</span></div>
      <p>{t.steps[i]}</p>
      <div className="tut-foot">
        <button className="small linkish" onClick={() => close(id, true)}>Turn off tips</button>
        <div className="grow" />
        {i > 0 && <button className="small" onClick={() => setI(i - 1)}>Back</button>}
        <button className="small primary" onClick={() => (last ? close(id) : setI(i + 1))}>{last ? 'Got it' : 'Next'}</button>
      </div>
    </div>
  );
}
