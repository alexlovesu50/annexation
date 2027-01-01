# Annexation Online — versions

Version numbers read **7.big.small**:

- **7**: the online game. It is built on the board game's rule manual 6.4.0.
- **big**: counts the big changes to gameplay or game logic, such as a new system, rule or kind of battle.
- **small**: counts smaller changes to gameplay or logic since the last big one, such as a rule tweak, balance or AI behaviour.

Changes that only touch the look, sound, screens, performance, accounts or hosting do not change the version.

## Security updates
Security updates have a date of their own (`securityPatch` in package.json), shown in small print in the game settings. They do not change the game version.
- **2026-12-23**: Malformed messages can no longer stop the server; made-up seat tokens are refused; rivals' hidden units, spying, research and dice are no longer sent to other players; limits on floods, password guessing and room-code guessing; longer room codes; the host can send people out of the lobby; updated network libraries.

## 7.45 — Everybody at once (2027-01-01)
- **7.45.0**: Nobody waits for a turn to move any more, and a battle is led in a few words.
  - **Move phase**: all nations move at the same time, each as many units to as many places as it likes. The step ends when everybody is ready; who has nothing to move is ready at once. Oil (1 each) now only buys +2 movement; going to another place costs nothing.
  - **Attacked after being ready**: that nation is called back and has 30 seconds to answer, then it counts as ready again.
  - **Battles wait for the moves**: peace talks and battles begin only when every nation has finished moving.
  - AI nations wait up to 15 seconds for the people to make their moves first.
  - **Battles**: choose units (or nobody, for all of them) and one task: *attack, flank, hold the line, scout, fall back* or *retreat*; in the air *engage, patrol, evade* or *break off*. The staff works out each unit's way and target every round from what its side can see. The task holds until it is changed. Orders by hand are still there and come first.
  - Units that were told nothing no longer stand about: attackers attack, defenders hold the line.

## 7.44 — Aircraft that fly (2026-12-31)
- **7.44.0**: Aircraft fly like aircraft, and meet each other.
  - **Interception**: when both sides have aircraft over a battle on land or at sea, each fighter goes for an enemy one first, bombers before fighters: 30% a round to bring down a bomber, 20% a fighter. At sea that takes the place of its first of three attacks.
  - **Bombers at sea** make one long run a round with three loads at once instead of three short ones. Ships shoot at them on the way in (half the chance), over the target and on the way out. When the target has gone down, what is left falls on the next ship within 3 km.
  - **Air battles**: fighters come in from the quarter behind a bomber, fire a short burst, break off and return; they need time to roll into a turn. Bombers are slower (150 m/s) and come in at 4.8 km, above their escort.
  - Chances to win are about as before in every kind of battle.

## 7.43 — Weapons of the fleet (2026-12-31)
- **7.43.0**: Warships fight with everything they carry, not with guns alone. What is left in the magazine lasts for the whole battle.
  - **Anti-ship missiles** (battleship and cruiser 6, destroyer 4, submarine 2): fired in pairs, once a round, at the enemy ship they hurt most, from up to 11 km; each hits 55% of the time. A new order, *missile salvo*, sends everything left at one ship to swamp its defence, at 38% each.
  - **Air defence**: cruisers and destroyers shoot at missiles and aircraft by themselves. With SM-2 they reach 6 km (50% a shot against missiles), with SM-6 10 km (65%), as long as their interceptors last (cruiser 12, destroyer 8); without them only a short-range missile (2.5 km, 25%). Fast guns are the last line of every big ship. SM-3 stays what it was: a shield against ballistic missiles on the world map.
  - **Torpedoes** of submarines and destroyers, **depth charges** within 1.5 km and **anti-submarine rockets** beyond (nearly twice as good as before) take time to arrive.
  - **Mines** (submarine 2 fields, destroyer 1): laid up to 2.5 km away and seen only by their owner until a ship strikes one.
  - **Tomahawks** (battleship and cruiser 4, destroyer and submarine 2): two at a time at a place or unit on land, 80% to hit. So cruisers, destroyers and submarines next to a land battle can now support it, as battleships could.
  - A destroyer's gun now does some harm to other destroyers and lighter ships beyond the reach of its torpedoes.
  - Ships stay on the water. A battle on land by the sea now has its coast on the field, with room for the ships that take part, and ships keep half their length off the shore; sent inland, they stop at the coast. (Battles begun before this version go on as they were.)
  - An army whose way out is the sea leaves from the shore.
  - AI nations use all of this.

## 7.42 — The charge (2026-12-31)
- **7.42.0**: Infantry ordered to assault charges over the last stretch.
  - It starts when it sees an enemy within 500 m and ends 150 m from it, where the men stop and fire.
  - A charge is 1.5 times as fast as the march, and the men are hit 40% less often than while standing (20% for any other move).
  - They no longer halt for their shots on the way; like all fire on the move, these are half as accurate.
  - Heavy fire breaks a charge: from a suppression of 70% on, the unit goes on in bounds as before.
  - AI nations use it whenever they assault. Attacks by infantry alone succeed somewhat more often; battles with tanks and guns are about as even as before.

## 7.41 — The long game of spies (2026-12-31)
- **7.41.0**: Spying is something to prepare, to choose and to guard against, not a single roll of the dice.
  - **Preparation**: an operation can be carried out at once, or prepared first: 15 points likelier to work after one turn, 25 after two (90% at most). It is paid for when preparation begins. The target may notice signs of it, or uncover it before it begins.
  - **Three ways**: quiet work does about half as much and is traced half as often; bold work does about half as much again and is traced far more easily.
  - **Counter-intelligence**: a nation that notices something learns which place is in danger, not who is behind it. Its guards watch one place at a time (laboratories and launch pad, industry and power, banks, or government and army): operations there work 15 points less often and are traced more easily. Better cyber defence notices more.
  - **Agents** are lost only when they are caught, no longer by every failure.
  - **Computing** now also gives a third operation a turn, and as many can be prepared at the same time.
  - **Suggested operations**: the intelligence tab proposes what is worth doing now, and why.
  - AI nations prepare their operations, choose a way that fits their temperament, and guard the place where they noticed somebody.

## 7.40 — Nobody has won yet (2026-12-31)
- **7.40.0**: Every victory that has to be held can be taken away by nations that are behind, and the world is told when a count is broken.
  - **Science**: still 38 of 54 technologies, but the condition is lost while any other nation knows more. It also needs a working launch pad and an own geostationary satellite; the pad can be captured, bombed or hit by a missile. Research can be sped up by paying its price a second time (counts as three more turns, once a project).
  - **Hindering a leader**: a new spy operation sets every project back two turns and makes launches 25 points less likely to work, and a new Assembly resolution, Technology Export Controls, halves a nation's chance of research for six turns.
  - **Culture**: nations behind the first can hold up to three culture festivals a turn, each worth 4% of the leader's culture.
  - **Economy**: all bonds of a nation can be sold off at once. The seller no longer counts as a holder, and the issuer's currency and shares fall.
  - **Arms**: only the latest twelve battles count for the win rate, and the strongest nation must also outweigh any rival together with its allies.
  - AI nations use all of this, on borrowed money if need be, when a rival is about to win.

## 7.39 — Real borders (2026-12-30)
- **7.39.0**: The territories of the United States, Canada, Russia, Brazil, India, Australia and China follow real state, province and federal-subject borders instead of straight cuts. Each territory is a group of whole states; only Alaska, Krasnoyarsk Krai and the Sakha Republic, which are too large for one, are divided inside. The number of territories, their names and deposits stay the same, and running games go on.
  Some territories touch different neighbours now, so some land and sea routes changed. Six have a new city limit to match their area: Quebec and Beijing 8 (were 6), Manitoba, Amur and New South Wales 6 (were 8), and Labrador 4 (was 6). Battlefields there use the terrain of the new place.

## 7.38 — Losing is not the end (2026-12-30)
- **7.38.1**: Bonds issued in the same turn count as one offering and all pay the same rate. Borrowing in small pieces within a turn used to be cheaper than borrowing the whole sum at once. Spreading loans over several turns still costs less.
- **7.38.0**: A nation that loses its capital is no longer out of the game while at least two other nations play on. Its leader chooses in the next Buy step:
  a **temporary capital** in a city that is still held, at once, for 15 stability and 10 approval; or a **government in exile**, hosted by an ally or the friendliest nation.
  An exiled government gathers backing every turn (2, plus up to 2 from a friendly host or ally and up to 2 from cities still held; at most 12). Backing pays for resistance in the occupied homeland (2; when it is full the territory rises and gives cities back, unless soldiers there put it down, at a cost to the occupier), for a campaign against the occupier abroad (2), and for passing on what people at home see to the host (1). From the third turn it can return to any territory with two of its cities and no foreign soldiers, for 6 backing (3 more for each later return), with soldiers, supplies and its old debts gone.
  Any nation can give a territory back to the exiles it once belonged to, which the world likes; peaceful AI nations sometimes do. AI nations use all of this themselves.
  A nation that has lost two fifths of its cities, or has fallen far behind, gets a special decision ("Backs to the wall") once in ten turns: call the people to arms, reform everything, or ask the world for help.

## 7.37 — Leaders who talk (2026-12-30)
- **7.37.0**: AI leaders understand far more of what people write, in English, Korean, Russian and Chinese. They used to look for fixed keywords; now the server learns what a sentence is about from about two thousand examples, without any outside service. They can talk about how things are going, their plans, what they think of you, who is winning, their economy, nuclear weapons, friends and enemies, old attacks, troops at the border and what you should do next, and they answer from the real state of the game.
  They bargain: name amounts ("5 oil for 3 iron") and they accept, ask for more or say how much they can spare, and the offer arrives in the Trade tab. A better price can be asked for once.
  Each kind of leader has its own voice and jokes, avoids repeating itself, asks back when it does not understand, and says honestly that it is an AI when asked.

## 7.36 — One tree of science (2026-12-30)
- **7.36.0**: All research happens in one place. Radar, air-defence missiles, fighter electronics, jamming, stealth and uranium enrichment used to be bought in the Military tab and were ready at once; now they are technologies like any other: they need a laboratory, take a few turns and have prerequisites (search radar needs electromagnetism, Patriots need rocketry, stealth needs metallurgy and better radar, and so on). The old Radar Theory and Phased-Array Radar are now steps 2 and 3 of radar.
  The tree has 54 technologies in five fields. Technologies that replace one another are steps on one card. Each nation starts with three laboratories instead of two (four with the Scientific Method), and research costs a little less. The scientific victory takes 38 technologies instead of 30 of 39.
  The tests stay in the Military tab, in a new Test range: test flights of rockets, and nuclear tests. Satellites are still launched from a territory. The Non-Proliferation Treaty stops enrichment research, also a project under way. Spies can steal military technologies but not enrichment.
  AI nations plan these steps ahead, and a military technology they cannot pay yet no longer holds up their other research. Games already under way keep everything they had.

## 7.35 — Battles in the sky (2026-12-29)
- **7.35.0**: Air battles leave the board and are fought in a 3D sky, like battles on land and at sea: both sides give orders at once, then the round plays out, for at most 8 rounds of 30 seconds. Fighters can fly somewhere, attack, escort the bombers, evade missiles or patrol, at low, middle or high altitude. Height gives missiles reach, a shot from behind hits more easily, and flares and hard turns shake missiles off. Each fighter carries a few missiles, then fights with its gun.
  Bombers fly to their target on their own. The attacker wins when a bomber gets there, and only the bombers that got through drop their bombs on the map; the defender wins by shooting them down or turning them away. Without bombers it is a fight for the sky. Both sides see every aircraft.
  Air battles already under way are finished on the board.

## 7.34 — Voted out (2026-12-29)
- **7.34.2**: Armies find each other. A side on land that knows of no enemy gets a scout report: a ring on the battlefield with the nearest enemy somewhere inside. It shrinks, and units see farther, for every round without contact. Within 350 m nobody stays hidden, and darkness shortens sight to 60% instead of 40% (dusk to 80% instead of 70%). Attacking infantry starts about a kilometre closer, because it walks only a kilometre a round.
- **7.34.1**: Battles keep moving. Each round allows 30 seconds for orders (it was 90), after about 13 seconds to watch the last round; a commander who leads two or more battles at once has a minute. A battle lasts at most 8 rounds instead of 12. Peace talks, deploying and moves in the air have a clock of 30 seconds too: when it runs out the battle begins, the units are deployed automatically, or the move is passed.
  Everybody can watch a battle. Those who watch see both armies in full, but no orders; the commanders still see only what they have spotted. The last twelve battles of a game can be watched again by every player.
- **7.34.0**: Losing an election now costs the office. A government that wins less than half of the vote is out for 3 turns: a caretaker government, played by the AI, runs the nation, and its leader can only look on and chat. After that the nation is theirs again. The caretaker builds, trades, votes and defends; it starts no wars, fires no missiles, sells no cities or troops, signs or ends no treaties, sends no spies and picks no national path. AI nations that lose an election are held to the same limits.
  Elections come every 12 turns instead of 8 (the first one still between turns 9 and 12). Staged elections (press freedom under 25) are still always won, but cost 8 stability instead of 3, and 5 relations with every nation whose press freedom is 50 or more.
  The host can choose 2, 3 or 4 turns out of office, or none, under Detailed settings in the lobby. Games already under way keep the old rules.

## 7.33 — The world's money (2026-12-29)
- **7.33.2**: A sea lane shut by pirates no longer adds its 30% to trade that turn. Goods and arms traded by direct offers now count toward a nation's trade volume (for the reserve currency and the trade path), averaged over the last four turns. Gifts do not count, goods sent there and back cancel out, and deals count for at most as much as everyday trade.
- **7.33.1**: The reserve currency must be used in trade: only a nation with at least its equal part of world trade (a quarter among four nations) can take the crown, and trade now weighs as much as gold at first (35% each) and most of all once a common money is settled (45%).
  Economic hegemony: a bond yield within one percentage point of the lowest in the world now counts. Before, a nation had to be lowest alone, so once several nations sat together at the 0.3% floor nobody could meet the condition.
- **7.33.0**: Nobody votes for the reserve currency any more: it emerges. Each nation's money has a share of what the world keeps and trades in. The share drifts every turn toward the nation's part of the world's gold, trade, bonds held abroad and output, all multiplied by trust (stability, steady prices, bearable debt, peace, no default or sanctions). Gold counts most until the world has its first common money; after that, trade and safe bonds do. Money draws money, and habit keeps the leader ahead.
  At 50% it becomes the reserve currency (65% with two nations left), and it is lost below 38% or when another money reaches 50%. Its issuer borrows a point cheaper, but its strong currency makes exports dearer. A default, runaway prices or war debt bring it down fast. It remains one of the four marks of economic hegemony.
  The Assembly's Reserve Currency Accord is now the Currency Accord: it makes the host's share grow faster, the more members the faster, and the members keep their benefits. If the host attacks a member, the accord ends and its money loses a fifth of its share. In games already under way, an issuer the Assembly had named keeps its standing.

## 7.32 — Speeches and statements (2026-12-29)
- **7.32.0**: A leader can put a position in writing instead of speaking: to the nation, or to the World Assembly while it is in session. Players use their own words or a ready-made draft, and the text is printed in the newspapers for every nation. A written statement brings about half the approval of a middling speech, hardly any charm, and moves relations and stability less than a speech does. Going back on it also costs half as much. It takes the place of the spokesperson, and a leader gives one speech or statement a turn.
  Speeches are judged more strictly. Clear pronunciation now counts, one weak side pulls the whole speech down, and what is said counts too: whether the subject is what people worry about, whether the speech holds a promise they want, whether earlier promises were kept, and whether they have heard it all lately. A promise can be made in the speech itself. AI leaders' speeches are unchanged.
- **7.32.1**: Economic hegemony is within reach. The reserve currency needs two thirds of the Assembly's votes instead of every nation, your bonds must be held by two thirds of the other nations instead of all of them, and the second-strongest military is enough. The four marks must still be kept for 5 turns.
- **7.32.2**: Reasons to vote for a rival's reserve currency. Nations that vote for it join the accord for 12 turns: their bonds pay half a point less, and they split what the issuer promised when it tabled the vote (nothing, 2% or 4% of its output each turn). If the issuer attacks a member, its money stops being the reserve currency; a member that attacks the issuer is out. AI nations weigh the offer when they vote and make offers of their own.

## 7.31 — Taxes (2026-12-28)
- **7.31.3**: A call for negotiation can be taken back by the player who made it, and it lapses at the end of the turn or when that player's nation falls. In a game with only AI nations there is nobody to agree to one, so it can no longer be made there; trades and messages reach them at any time.
- **7.31.2**: Sales and food taxes follow household loans: each point their growth stands above the usual 1% a quarter brings in 3% more at the next income, and each point below 3% less, up to 15% either way.
- **7.31.1**: When the economy shrinks, families borrow to get by, so household loans grow in a downturn as well as in a boom. These loans do not push prices up. If the slump lasts more than three quarters, or more than 4% of loans are in arrears, banks hold back and household loans shrink.
- **7.31.0**: Money now comes from taxes, set one by one in Economy → Taxes: income, company, sales, food, fuel and property. Four ready-made levels (Low, Usual, High, Wartime) set them all at once. New rates count from the next income.
  At the usual rates (20, 20, 10, 0, 20 and 1%) a nation collects what it did before. Each further point brings in less than the one before it, and past a peak nothing more.
  What they cost: income and sales taxes cost the most approval; company tax slows growth over a year and lowers shares; sales, food and fuel taxes push prices up once when they rise; a food tax costs stability every turn; a property tax above 1% puts households behind on their loans. A sudden rise shakes stability once. A dear fuel tax saves energy. Low taxes win votes and let the economy grow.
  Company tax brings in more in a boom, sales tax while the country is calm. The right minds taxes more than the left.
  AI nations set their own: more in danger or debt while the public stands with them, less before a vote they may lose.

## 7.30 — Scenarios (2026-12-27)
- **7.30.0**: The host picks how the world begins from five scenarios: Balance of power (the settings a new room has always had), Young nations (5 territories, 20 cities and 12 units each), Eve of war, Age of peace (no armies) and Crowded world (8 independent nations). Every number can still be changed under the detailed settings, where starting land is now set by how many territories hold 6, 4 or 2 cities.
  A nation whose capital has fallen no longer sees recruiting and buying.

## 7.29 — Infrastructure (2026-12-27)
- **7.29.1**: At the start a nation may found its capital and place its first cities on any free territory, however small. Where the cities are more than the land holds, the infrastructure they need comes with them at no cost, up to level 3.
- **7.29.0**: The size of a territory no longer fixes how many cities it can hold. In the purchasing step a nation can raise the infrastructure of a territory where only it has cities, in three levels. Each level makes room for two more cities, or one in a wasteland, so a small territory grows from 2 to 8 cities and a huge one from 8 to 14.
  The levels cost 12 money, 4 iron and 1 oil; 20, 6 and 2; 30, 9 and 4. Each uses one of the territory's placements that turn.
  City prices go on rising by the same steps past the eighth city, and crowded cities eat more grain, as before.
  Infrastructure stays when the territory changes hands. A nuclear explosion there destroys half of its levels.
  AI nations raise infrastructure too, when a good territory is full and they are not under threat.

## 7.28 — Missile Shield (2026-12-27)
- **7.28.1**: An aircraft carrier is a flagship and commands like a general. In a sea battle it steadies every ship of its side; from the next sea it also commands its nation's troops in a land battle on the coast. No general is needed. Two commanders do not add up, and only a general can carry the government.
- **7.28.0**: SAM research now stands for real batteries, and every battery is refitted when the next one is researched: Patriot PAC-2, Patriot PAC-3, THAAD. Hit chances against aircraft stay as they were (35, 50, 65%).
  Against missiles each has its own strength. PAC-2: SRBM 25%, MRBM 15%. PAC-3: SRBM 50%, MRBM 40%, IRBM 15%. THAAD: SRBM 55%, MRBM 50%, IRBM 40%, and ICBM 20% with Hit-to-Kill. Guided Missiles add 10 points where a battery can reach at all.
  PAC-2 and PAC-3 protect their own and neighbouring territories, THAAD everything within two. The best two batteries in reach fire one salvo each, after any SM-3.
  Nuclear missiles can now be stopped on land too, but only by THAAD, by any nation with cities or troops where they come down.
  AI nations move on to PAC-3 and THAAD once a rival has missiles or enrichment.

## 7.27 — The Leader (2026-12-26)
- **7.27.0**: Every nation has a leader whose charm (50 is average) raises or lowers public opinion every turn, up to 10 points either way, and slowly returns to the middle.
  Speeches: once a turn, to the nation or before the World Assembly, on everyday life, peace, unity or resolve. A subject people worry about counts for more, and speaking often counts for less. The player can give the speech in person into the microphone, and the delivery is scored on their own device, or let a spokesperson read it. Words have a price: attacking within 4 turns of a call for peace costs 10 charm, and promising better days before the economy shrinks costs 4.
  State visits: once a turn, for 3 money, they warm relations and add charm. Visiting a hostile nation pleases a people tired of war and annoys one that is not.
  Promises: up to two at a time with 4 turns to keep them (food, prices, growth, power, new cities, no attacks). Keeping one that people ask for is worth 8 points of opinion; breaking any costs 7 points and 9 charm.
  Signed treaties, resolutions adopted on your proposal and aid also add charm; lost battles and hunger take it away. A government that falls brings a new leader. AI nations speak, travel and make promises too.

## 7.26 — National Paths (2026-12-24)
- **7.26.3**: Aircraft that fly far carry more fuel and fewer weapons. Bombers bring their full load up to 3 territories away and 40% at 12; fighters bring theirs up to 2 and 40% at 8. This counts in bombing raids, in attacks and when aircraft join a battle from afar. Aircraft defending their own territory are always fully armed.
- **7.26.2**: Low- and medium-orbit satellites are launched to watch a territory of your choice instead of into a random orbit. The track passes over it as often as physics allows and then repeats, every 2 turns in low orbit and every 8 in medium orbit. The tilt of the orbit cannot be less than the latitude of the launch pad. AI nations watch their main rival.
- **7.26.1**: A bombing raid without a battle, or the annexation of undefended cities, also counts as an attack: a trading neutral may strike back.
- **7.26.0**: From turn 5 each nation can choose, once and for good, what kind of country it is. Each path has its own strengths, weaknesses and victories, and closes the other victories.
  Military power: spends twice its output in a turn before prices rise, borrows cheaper, and takes tribute (3% of output) from nations with less than half its forces and no strong ally; its culture grows half as fast and others trust it less. New victory: Sphere of influence.
  Trading neutral: sells 25% more abroad, earns interest on its treasury and pays no trading fees; it may only attack nations that attacked it. New victory: Centre of world trade.
  Culture and science: culture grows 50% faster and research succeeds more often; the army costs 20% more to keep.
  Self-reliance: grain, iron and oil output +20%, and sanctions, energy prices and exchange rates do not touch it; foreign trade falls by 60% and it can neither sell bonds nor buy shares abroad. New victory: Unbowed nation.
  A nation that has walked its path for 10 turns no longer has to lead the world in everything to win. AI nations choose a path by temperament, standing and the turn of the game.

## 7.25 — Money and Landmarks (2026-12-24)
- **7.25.0**: Development is now money. What a nation does not spend stays in its treasury, where inflation slowly eats it.
  Buying more than a quarter beyond the nation's output in one turn makes everything dearer, up to double, and pushes prices up. Money can be traded between nations at the exchange rate, and AI nations offer to buy with it. Taking a capital seizes half its treasury. Energy prices and tariffs now count in inflation.
  Architecture commissions are now 13 landmarks, each built in a territory of your choice and shown on the globe. Each great work costs 15% more than the last, and the cultural victory needs 900 culture instead of 600.

## 7.24 — Warheads, Fallout and Judgment (2026-12-23)
- **7.24.0**: Every ballistic missile (SRBM, MRBM, IRBM, ICBM) carries either a conventional or a nuclear warhead: choose it when you buy the missile, or swap it later in the purchasing step (8 development and 6 uranium; the uranium comes back when it is removed). A nuclear warhead needs enrichment, two enrichment centers and enough successful tests: 3 for SRBM and MRBM, 4 for IRBM, 5 for ICBM. The MRBM is now a missile of its own with its own research (range 5).
  A nuclear explosion leaves radiation: ground zero produces nothing and cannot be built on for 8 turns, its neighbours for 4, followed by 6 and 4 turns of rebuilding at half output. The map shows a radiation sign with the turns left. The electromagnetic pulse reaches one territory further and shuts down radars, air defence, airbases, missiles, launch pads and vehicles for 1 to 3 turns.
  Using a nuclear weapon costs 40 relations with the nations hit and 15 with all others, and brings the attacker before the next session of the World Assembly. Two thirds of the votes of the other nations (no veto, and the accused cannot vote) strip its permanent seat on the Security Council, bar it from one for 12 turns and put it under sanctions for 6.

## 7.23 — Missiles alarm the nations in range (2026-12-23)
- **7.23.0**: Developing a ballistic missile worsens relations with every nation in its range, once for each kind: SRBM −8, MRBM and IRBM −10, both ICBMs −12. A nation that comes within range later reacts the same way. SRBM, MRBM, IRBM and both ICBMs now share one panel in the Military tab, with their range, the nations they reach, your stock, Fire buttons and nuclear tests.

## 7.22 — Nuclear tests (2026-12-23)
- **7.22.0**: A nation must test its nuclear warheads before it can build nuclear weapons: 3 successful tests for the MRBM warhead, 5 for the ICBM warhead. One test a turn, in the purchase phase, for development and 2 uranium; the chance of success starts at 65% and rises with every test. Each test costs 5 relations with every nation, and the Non-Proliferation Treaty forbids tests. Launching is unchanged, and nations that already hold nuclear weapons keep their warheads.

## 7.21 — More world events (2026-12-22)
- **7.21.0**: Events now reach each nation about twice a year, good and bad: floods, scandals, strikes, protests, bumper harvests, new deposits, cultural waves and investment booms for one nation; pandemics and technology booms for the whole world, alongside the old crises.

## 7.20 — Ballistic missiles (2026-12-22)
- **7.20.1**: Fuel upkeep: engines burn oil every turn (tanks 0.3, fighters 0.4, battleships and carriers 0.8; infantry none). Oil you lack is imported at the world price and paid in development.
- **7.20.0**: Conventional SRBM, IRBM and ICBM: research them in the weapons tree, build them on your city territories and fire them at enemy troops or facilities. SAMs and Aegis SM-3 ships can intercept them. The AI builds and fires them too.

## 7.19 — Reinforcements (2026-12-22)
- **7.19.0**: Both sides of a battle can send in their own units while it is being fought.

## 7.18 — International Court of Justice (2026-12-19)
- **7.18.0**: International Court of Justice: nations can take disputed land and waters to court.
- **7.18.1**: The AI answers peace offers in any phase.
- **7.18.2**: Upkeep depends on how heavy a unit is.

## 7.17 — Energy (2026-12-16)
- **7.17.0**: Power plants are needed from the start, and oil shocks bite.
- **7.17.1**: The AI builds nuclear power.

## 7.16 — Naval war (2026-12-16)
- **7.16.0**: Naval battles are fought on open water. The AI commands independent nations.
- **7.16.1**: Naval counters, shore bombardment, carrier strikes, ship prices and auto battle.

## 7.15 — Victory (2026-12-15)
- **7.15.0**: Winning needs world-power status.
- **7.15.1**: Diplomatic victory.
- **7.15.2**: Research takes time.

## 7.14 — Society (2026-12-15)
- **7.14.0**: Society, trade, energy, intelligence, crises, new victories and the newspaper.
- **7.14.1**: Society starts gently in games already under way.

## 7.13 — Financial markets (2026-12-15)
- **7.13.0**: Bond auctions, sector stock markets, and air and sea control.
- **7.13.1**: Commercial rates, household loans and national debt.
- **7.13.2**: Foreign reserves move the currency.

## 7.12 — Space program (2026-12-15)
- **7.12.0**: Launch pad, test flights, orbits reached in order, and launch failures.

## 7.11 — Food and referendums (2026-12-15)
- **7.11.0**: Food security, and annexation by referendum.

## 7.10 — Treaties (2026-12-14)
- **7.10.0**: Signed treaties and AI alliances.
- **7.10.1**: Radar and SAM reach depend on technology.

## 7.9 — World Assembly (2026-12-14)
- **7.9.0**: World Assembly, relations, world events and great works.

## 7.8 — Money (2026-12-14)
- **7.8.0**: Inflation, price level, decimal money, credit support and quantitative easing.

## 7.7 — Government (2026-12-14)
- **7.7.0**: Science tree, treasury and culture, and Aegis ships.

## 7.6 — Resources (2026-12-13)
- **7.6.0**: Oil and iron can be opened on resource-rich land. AI nations answer chat.
- **7.6.1**: Resource-rich land produces, and you can invest in wells and mines.
- **7.6.2**: Conversational AI chat. Peace answers in battle come at once.
- **7.6.3**: Steps with nothing to buy are skipped.
- **7.6.4**: Facility strikes.
- **7.6.5**: Beachheads: troops holding empty land can found a city there.
- **7.6.6**: Units that fought use up grain, iron or oil.

## 7.5 — Space (2026-12-13)
- **7.5.0**: Satellites, world-map fog of war, weather forecasts and anti-satellite missiles.
- **7.5.1**: Bots play by the same rules.

## 7.4 — Simultaneous (WEGO) battles (2026-12-13)
- **7.4.0**: Battles are fought with simultaneous orders.
- **7.4.1**: Tactical AI and balance.
- **7.4.2**: Fog of war and a planning timer.
- **7.4.3**: Third nations can lend support in a battle.

## 7.3 — Real battlefields (2026-12-13)
- **7.3.0**: Battlefields are drawn from the territory's real geography.

## 7.2 — Position and facing (2026-12-13)
- **7.2.0**: Unit position, facing, stance and entrenchment, and flank and rear attacks.

## 7.1 — Air defense (2026-12-12)
- **7.1.0**: Radar, airbases, SAM and AAA, research and interception.

## 7.0 — Annexation Online (2026-12-12)
- **7.0.0**: The board game played online.
- **7.0.1**: AI players.
- **7.0.2**: AI personalities and sea invasions.
