import type { Badge, PlayerCard, Traits } from './character';
import type { PathId } from './paths';
import type { TechId } from './tech';
import type { Order, WBattle } from './wego/sim';
import type { Conditions } from './wego/conditions';
// Core data model for Annexation 6.4.0 (online edition).

export type ResKey = 'dev' | 'grain' | 'iron' | 'oil' | 'uranium';
export type Res = Record<ResKey, number>;
export type SourceKey = 'grain' | 'iron' | 'oil';

export type UnitType =
  | 'infantry' | 'mech' | 'general' | 'tank' | 'artillery'
  | 'cruiser' | 'destroyer' | 'battleship' | 'carrier' | 'submarine' | 'transport'
  | 'fighter' | 'bomber'
  | 'sam' | 'aaa';

export type Domain = 'land' | 'sea' | 'air';

export type SizeClass = 'S' | 'M' | 'L' | 'XL';

export interface MapTile {
  id: number;
  x: number;               // label / marker anchor (inside the territory)
  y: number;
  kind: 'land' | 'sea';
  desolate: boolean;
  name: string;
  country?: string;
  path: string;            // SVG path of the territory
  area: number;            // relative to an average land territory (1.0)
  size: SizeClass;
  cap: number;             // max cities
  deposit?: SourceKey;     // land: natural resource of the territory
  richness?: number;       // 1-3
  neighbors: number[];
  mountains: number[];     // neighbor ids separated by a mountain border
}

export interface MapData {
  width: number;
  height: number;
  mountainMarks: { x: number; y: number }[];
  tiles: MapTile[];
}

export interface Unit {
  id: string;
  type: UnitType;
  owner: string;
  tile: number;
  moveUsed: number;      // movement points spent this military phase
  moveBonus: number;     // extra points bought with oil this phase
  carriedBy?: string;    // transport / carrier / aircraft id
  battle?: string;       // battle id this unit is locked into
  fought?: boolean;      // took part in combat this turn
  enteredFrom?: number;  // tile this unit came from on its last move
  raid?: boolean;        // bomber/fighter flying a strategic raid
  salvos?: number;       // SAM missiles left this turn (refilled each military phase)
  pos?: { u: number; v: number }; // 0..1 inside the tile's box (u east, v south)
  facing?: number;       // degrees clockwise from north
  stance?: Stance;
  dig?: number;          // entrenchment 0..3, grows each turn spent in place
}

export type Stance = 'mobile' | 'defend' | 'entrenched';

/** A satellite (§8): geostationary ones watch a fixed group of territories, low-orbit ones sweep the globe phase by phase. */
/** A vote in a territory on joining a neighbouring nation. 'asked': waiting for its government's permission. */
export interface Referendum { id: string; tile: number; by: string; owner: string; turn: number; status: 'asked' | 'campaign' }
export type CourtKind = 'maritime' | 'territory' | 'treaty' | 'espionage';
/** A case at the International Court of Justice: applicant (by) v. respondent (vs). */
export interface CourtCase {
  id: string; kind: CourtKind; by: string; vs: string; tile?: number; evidence: number; merit: number; turn: number;
  status: 'filed' | 'pending' | 'closed';          // filed: awaiting the judges; pending: the respondent lost and must comply
  accepted?: boolean;                              // the respondent accepted the court's jurisdiction
  counsel: { by?: boolean; vs?: boolean };
  ruling?: { turn: number; votes: boolean[]; forBy: boolean };
  due?: number; outcome?: 'won' | 'lost' | 'dismissed' | 'complied' | 'defied';
}
export type MarineKind = 'fishery' | 'rig';
/** A merchant sea lane from its owner's coast to another nation's ports. */
export interface SeaLane { id: string; to: string; path: number[]; est: number; suspendedUntil?: number; attacks?: number }

/** Orbits in the order a space program masters them: low (~500 km), medium (~20,000 km), geostationary (36,000 km). */
export type Orbit = 'leo' | 'meo' | 'geo';
/** A nation's launch record for one orbit: test flights and real launches, and how many succeeded. */
export interface OrbitRecord { tests: number; testOk: number; launches: number; launchOk: number }
export interface SpaceProgram { pad?: number; orbits: Partial<Record<Orbit, OrbitRecord>>; unlocked: Orbit[]; testTurn?: number }

/** Nuclear tests: held, worked, the turn and place of the last one. */
export interface WarheadProgram { tests: number; ok: number; turn?: number; site?: number }

export interface Satellite {
  id: string;
  owner: string;
  kind: Orbit;
  tile?: number;          // geo: the territory it looks at (plus its neighbours)
  inc?: number;           // leo: orbital inclination, degrees
  node?: number;          // leo: longitude of the ascending node at launch, degrees
  phase?: number;         // leo: position along the orbit at launch, degrees
  step?: number;          // leo, meo: degrees along the orbit per tick (absent on satellites launched before orbits were chosen)
  aim?: number;           // leo, meo: the territory its track was chosen to pass over (only its owner knows)
  launched: number;       // orbital clock at launch
  aimedTurn?: number;     // geo: turn it was last re-aimed
}

export interface Nuke {
  id: string;
  owner: string;
  kind: MissileKind;       // the missile that carries it
  tile: number;
  onSub?: string;
  launched?: boolean;
  movedNonCombat?: boolean;
}

export type MissileKind = 'SRBM' | 'MRBM' | 'IRBM' | 'ICBM';
export type Warhead = 'conventional' | 'nuclear';
/** A conventional ballistic missile waiting on its launcher. */
export interface Missile { id: string; owner: string; kind: MissileKind; tile: number }
/** What a missile is aimed at: the enemy's units there, or one of their facilities (as with bomber raids). */
export type MissileAim = 'units' | RaidTarget;
export interface MissileEvent {
  id?: number;
  from: number;             // -1: launched where this player cannot see
  to: number; owner: string; victim: string; kind: MissileKind | 'ASAT'; turn: number;
  result: string;           // 'intercepted', 'missed' (a satellite), or what was hit
  nuclear?: boolean;
  leg?: 'up' | 'down';      // an ICBM exchange: the launch, and later the way down
  shots?: Interceptor[];    // who tried to stop it, in order
  sat?: { lon: number; lat: number; body: Satellite };   // the satellite fired at
}
/** An interceptor fired at a missile. `from` -1: its launcher is out of sight. */
export interface Interceptor { from: number; by: string; hit: boolean; sea?: boolean }

export interface TileState {
  cultural?: Record<string, number>; // cultural centers (museums, theatres) by owner
  cities: Record<string, number>;     // owner -> city count
  sources: Record<SourceKey, number>;
  enrichment: number;                 // uranium enrichment centers
  infra?: number;                     // infrastructure level (0-3): each makes room for more cities
  bunkers: Record<string, number>;    // owner -> bunker count
  placedThisTurn: number;             // items placed via this tile this turn
  razedThisTurn: Record<string, number>;
  airbases?: Record<string, number>;  // owner -> airbase count
  radars?: RadarSite[];
  marine?: { owner: string; kind: MarineKind }[]; // fishing fleets and oil rigs (sea territories)
  /** after a nuclear explosion: last turn of radiation, of rebuilding and of the pulse; explosions right here */
  fallout?: { hot: number; rebuilt: number; emp: number; zero?: number };
  /** what war did to the town (for the eye only, see engine/scars): share in ruins after the last hit, the last turn nobody could rebuild, the turn of the hit, the worst there was */
  scar?: { hurt: number; from: number; hit: number; worst: number };
  sorties?: Record<string, number>;   // owner -> interceptor sorties flown from this tile this turn
}

/** What a strategic raid aims at: the cities (money) or one kind of facility. */
export type RaidTarget = 'dev' | 'enrichment' | 'oil' | 'iron' | 'grain' | 'airbase' | 'radar' | 'bunker' | 'pad';

/** A radar either holds its beam on one bearing (track: full strength there) or turns it all the way round (search: every direction, weaker). */
export type RadarMode = 'track' | 'search';
export interface RadarSite { id: string; owner: string; facing: number; emitting: boolean; mode?: RadarMode }
export type TechTrack = 'radar' | 'sam' | 'avionics' | 'ecm' | 'stealth';
export type AirPolicy = 'free' | 'tight' | 'hold';
export type Altitude = 'high' | 'low';
export type Weather = 'cloudy' | 'storm';
export interface AirEvent {
  id: number; turn: number;
  kind: 'detect' | 'scramble' | 'dogfight' | 'sam' | 'aaa' | 'ground';
  defender: string; attacker: string;
  tile: number;          // where it happened (route segment)
  from?: number;         // launch tile (radar / airbase / SAM site)
  hit?: boolean;
  victim?: UnitType;
}

export type Allegiance = 'hostile' | 'neutral' | 'allied';

export type BotStyle = 'neutral' | 'merchant' | 'opportunist' | 'expansionist' | 'dictator';

/** What an AI nation remembers between turns. */
export interface BotMemory {
  grudges: Record<string, number>;   // player -> last turn they attacked us
  proposed: Record<string, number>;  // player -> last turn we offered them a trade
  turnSeen: number;                  // last turn the per-turn update ran
  cities: number;                    // city count at that update
  stability: number;                 // dictatorship: drops when the regime loses cities
  enemy?: string;                    // dictatorship: current enemy of the state
  enemySince?: number;
  mood?: 'hostile' | 'cordial';      // dictatorship: current mood
  chatSeen?: number;                 // last chat message id read
  pacts?: Record<string, number>;    // player -> turn we promised peace (chat or battle)
  focus?: { id: string; until: number }; // a war we agreed to wage together
  talk?: Record<string, { ask?: 'trade' | 'join' | 'peace' | 'how'; about?: string; sit?: string; n: number;
    last?: string; said?: number[]; deal?: { give: ResKey; take: ResKey; g: number; t: number; cut?: boolean } }>; // conversation thread per person: what it was about, lines already used, the last price named
}

export interface Player {
  id: string;
  name: string;
  color: string;
  skin?: number;                   // the skin the leader chose (people.ts)
  seat: number;
  res: Res;
  capitalTile: number | null;      // fixed capital
  capitalGeneral: string | null;   // floating capital (general unit id)
  capitalMovedThisTurn: boolean;
  doneMoving?: boolean;              // passes automatically for the rest of this movement sub-phase
  alive: boolean;
  hasEnrichTech: boolean;
  alarmed?: Partial<Record<MissileKind, string[]>>; // nations each missile it developed has already upset
  warhead?: WarheadProgram; // nuclear tests held and how many worked
  space?: SpaceProgram;  // launch pad, test flights and the orbits it has mastered
  hasSpace?: boolean;    // Space Launch researched: may launch satellites and anti-satellite missiles
  tech?: Partial<Record<TechTrack, number>>;
  airPolicy?: AirPolicy;
  ready: boolean;
  connected: boolean;
  isIndependent: boolean;
  isBot?: boolean;                 // computer-controlled nation (played by the server)
  botStyle?: BotStyle;
  ousted?: { from: number; until: number };   // lost an election: a caretaker government (the AI) runs the nation until this turn
  botMemory?: BotMemory;
  allegiance?: Record<string, Allegiance>; // independents only
  indepHome?: number;
  indepLostOutside?: boolean;
  indepFoughtHome?: boolean;
  indepGifts?: Record<string, number>;
  pendingDevLoss: number;          // from strategic bombing, applied next collection
  upkeepPaid: boolean;
  /** combat supplies (ammunition, fuel, rations) the nation could not cover last turn, added to the next upkeep */
  warDebt?: number;
  /** what last turn's fighting cost */
  lastWarCost?: { units: number; grain: number; iron: number; oil: number; dev: number };
  /** science tree: researched technologies, and how many were researched this turn */
  research?: TechId[];
  projects?: { tech: TechId; started: number; rush?: boolean }[];   // research under way: each turn it may succeed, likelier the longer it runs
  researchedThisTurn?: number;
  /** treasury, central bank and markets */
  fin?: Finance;
  /** accumulated culture (soft power) and what was made last turn */
  culture?: number;
  record?: { won: number; lost: number; last?: number[] };   // battles fought to a result; last: the latest ones, 1 won, 0 lost
  festivals?: { turn: number; n: number };                     // culture festivals held this turn
  culturePerTurn?: number;
  /** public order 0-100: falls with defeats, default, extreme rates; rises with culture and victories */
  stability?: number;
  courtDefied?: number;             // last turn it defied the International Court
  works?: GreatWork[];             // great works of art
  hunger?: number;                 // grain short of what the people ate this turn
  lanes?: SeaLane[];               // merchant sea lanes this nation runs
  marineBlocked?: number[];        // sea territories where its facilities were blockaded this turn
  embassies?: string[];            // nations we have an embassy in
  aidGiven?: number;               // money sent as aid (influence)
  denounced?: Record<string, number>; // nation -> turn we last denounced it
  boughtUnits?: number;            // new units this turn (arms limitation)
  soc?: Society;                   // people, opinion, elections, war weariness
  intel?: Intel;                   // spy networks and cyber
  tariffs?: Record<string, number>; // nation -> tariff on its goods, percent
  energy?: Energy;
  path?: PathId;                   // the kind of country it chose to become (paths.ts), and when
  pathTurn?: number;
  tribute?: number;                // money received this turn from its sphere of influence
  tributePaid?: number;            // money paid this turn to the military power whose sphere it is in
  attackedBy?: Record<string, number>; // nation -> last turn it attacked us
  exile?: Exile;                   // its capital is lost and its government goes on from abroad (engine/exile.ts)
  returns?: number;                // times it has come back from exile
  peak?: number;                   // the most cities it has had; `stood`: the turn it was last given a way out of ruin
  stood?: number;
  tally?: { stability?: Record<string, number>; prices?: Record<string, number> };   // what moved them since the last briefing
  brief?: Brief;                   // the chief of staff's report for this turn (engine/brief.ts)
  deeds?: Partial<Record<DeedKey, number>>;   // what it did, counted for the end of the game (engine/annals.ts); secret until then
  card?: PlayerCard;               // how the person behind it has played so far, if they have an account
  founder?: number;                // founding member number, for the first people to open an account (looks only)
  honor?: true;                    // wears the honorary badge (looks only)
}
export type DeedKey = 'attacks' | 'held' | 'missiles' | 'nukes' | 'tests' | 'spy' | 'speeches' | 'visits' | 'sats' | 'signed' | 'broke' | 'betrayed' | 'defied' | 'trades';
export type StandingKey = 'econ' | 'arms' | 'land' | 'people' | 'culture' | 'science' | 'world';
/** The world at the end of a turn: national power, the territories that changed hands ('' = nobody holds it now), the news. */
export interface ChronTurn { turn: number; idx: Record<string, number>; own: [tile: number, owner: string][]; news: NewsItem[] }
export type OddityId = 'rust' | 'ornament' | 'unloved' | 'wallpaper' | 'debt' | 'dud' | 'rockets' | 'treadmill' | 'parade' | 'spy' | 'defeats' | 'motions' | 'lonely' | 'granary' | 'mattress' | 'chatter';
/** A funny record of the game and who holds it (several if they are level). */
export interface Oddity { id: OddityId; who: string[]; n: number; m?: number }
/** The book closed at the end of a game. `order`: nations by national power. */
export interface Finale {
  turn: number; at: number; order: string[]; power: Record<string, number>; figures: Record<StandingKey, Record<string, number>>; calm: Record<string, number>;
  badges: Record<string, Badge[]>; traits: Record<string, Traits>; top: NewsItem[];
  fun?: Oddity[];   // records nobody was playing for
  since?: number;   // the first turn whose map and power were written down, in a game older than the annals
}
export type ExileOp = 'interim' | 'abroad' | 'resist' | 'voice' | 'intel' | 'home' | 'host' | 'watch';
/** `power`: its backing. `unrest`: how far resistance has come, per territory of its homeland. `quiet`: only watches. `fresh`: the
 *  leader has yet to choose between a temporary capital at home and a government abroad. */
export interface Exile { since: number; home: number[]; power: number; unrest: Record<number, number>; host?: string; by?: string; done?: string[]; intel?: number; quiet?: true; fresh?: true; returns?: number }
export interface BriefFigures { stability: number; inflation: number; approval: number; weariness: number; cities: number; gdp: number; rel: Record<string, number> }
/** The nation's own figures a turn ago and now; why stability moved, what pushed prices, and why each relation changed. */
export interface Brief { turn: number; was: BriefFigures; now: BriefFigures; why: Record<string, number>; push: Record<string, number>; relWhy: Record<string, Record<string, number>> }
export type PlantKind = 'thermal' | 'renewable' | 'nuclear';
/** Power: plants, how much oil to keep in reserve, and last turn's balance. */
export interface Energy {
  plants: Record<PlantKind, number>;
  reserveTurns: number;     // turns of oil to keep before selling the rest on the world market
  sell: boolean;            // offer oil above the reserve on the world market
  last?: { demand: number; thermal: number; renewable: number; nuclear: number; oilBurned: number; uranium: number;
    bought: number; cost: number; sold: number; revenue: number; short: number; price: number };
  hist?: { turn: number; demand: number; supply: number; stock: number; price: number }[];
}

export type Party = 'left' | 'centre' | 'right';
export type MigrationPolicy = 'open' | 'managed' | 'closed';
/** The people: how many, how old, where from, what they think of the government. */
export interface Society {
  repress?: number;       // the shock of recent press crackdowns (fades by half a turn)
  frenzy?: number;        // turn of the last media frenzy
  pop: number;            // millions
  old: number;            // share aged 65+
  base: number;           // working-age people at the start (labour reference)
  births: number;         // per 1000 a year
  migrants: number;       // net arrivals last turn, millions
  foreign: number;        // share born abroad
  mix?: number;           // share of soldiers of other origins (people.ts): looks only
  immigration: MigrationPolicy;
  approval: number;       // 0-100
  drivers?: Record<string, number>;
  party: Party;
  nextElection: number;
  elections?: { turn: number; party: Party; share: number; won: boolean; rigged?: boolean }[];
  weariness: number;      // war weariness 0-100
  mobilised?: boolean;
  leader?: Leader;
  press: number;          // press freedom 0-100
  cities?: number;
  hist?: { turn: number; pop: number; approval: number; weariness: number; old: number }[];
}
export type SpeechTheme = 'economy' | 'peace' | 'unity' | 'strength';
export type SpeechStage = 'home' | 'world';
export type PledgeKind = 'food' | 'prices' | 'growth' | 'power' | 'homes' | 'peace';
/** A public promise: `goal` is the figure to reach, `held` how many turns in a row it has been met. */
export interface Pledge { kind: PledgeKind; turn: number; due: number; goal: number; held?: number; want?: boolean }
export interface Leader {
  charm: number;                       // 0-100, 50 = average
  speeches?: { turn: number; theme: SpeechTheme; stage: SpeechStage; score: number; live?: boolean; written?: boolean; approval: number; charm: number }[];
  visited?: number; visits?: Record<string, number>;   // turn of the last state visit, and of the last one to each nation
  pledges?: Pledge[];
  record?: { kind: PledgeKind; turn: number; kept: boolean }[];
  calm?: number;                       // turn of the last call for peace
  mild?: boolean;                      // that call was only written: going back on it costs half
  boast?: number;                      // turn of the last promise of better days
  boastMild?: boolean;
}
export type SpyOp = 'network' | 'watch' | 'steal_tech' | 'hinder' | 'sabotage' | 'meddle' | 'cyber_bank' | 'cyber_grid' | 'cyber_air';
/** What an operation brought home, kept for the intelligence tab. */
export interface SpyFinding { tech?: string; tile?: number; src?: 'oil' | 'iron'; n?: number; k?: number; units?: Partial<Record<UnitType, number>>; where?: [tile: number, units: number][] }
/** How an operation is carried out: how much it does against how easily it is traced. */
export type SpyStyle = 'quiet' | 'normal' | 'bold';
/** What a nation's guards can stand watch over, one at a time. */
export type GuardPlace = 'labs' | 'industry' | 'banks' | 'state';
/** An operation being prepared: every turn it waits it is likelier to work, and may be noticed. */
export interface SpyPlan { id: string; op: SpyOp; target: string; since: number; style: SpyStyle }
export interface Intel {
  nets: Record<string, number>;      // agent network in each nation, 0-3
  cyber: number;                      // cyber defence level 0-3
  ops?: { turn: number; op: SpyOp; target: string; ok: boolean; caught: boolean; by?: string; got?: SpyFinding; style?: SpyStyle; foiled?: boolean }[]; // foiled: uncovered while it was prepared
  opsTurn?: number; opsCount?: number;
  watch?: Record<string, number>;     // nation -> last turn we see its forces
  plans?: SpyPlan[];
  guard?: { place: GuardPlace; turn: number };
  hints?: { turn: number; place: GuardPlace }[];   // signs that somebody prepares something against us
  gridDown?: boolean | number;                 // power grid hit: next income is lower
  sabotaged?: number;                 // last turn its rockets are less likely to work
  sabCut?: number;                    // how much less likely
  airDown?: number;                   // turn its radars are blinded
}
export type CrisisKind = 'oil_shock' | 'financial_crisis' | 'earthquake' | 'breakthrough' | 'refugees' | 'drought'
  | 'flood' | 'scandal' | 'strike' | 'protests' | 'harvest' | 'discovery' | 'culture_wave' | 'investment' | 'pandemic' | 'tech_boom' | 'last_stand';
export interface Crisis { id: string; kind: CrisisKind; turn: number; nations: string[]; origin?: string; choices: Record<string, string> }
/** A story for the newspapers: who, what, and whether it is good (+) or bad (−) news for the subject. */
export interface NewsItem {
  turn: number; kind: string; a: string; b?: string; n?: number; m?: number; tone: number; tile?: number; tag?: string;
  text?: string;   // the author's own words (a written statement)
}

export type Sector = 'agri' | 'energy' | 'industry' | 'defense' | 'tech' | 'consumer';
/** A stock-market sector: its index, earnings, and the inputs that last moved it. */
export interface SectorState { idx: number; earn: number; out: number; cap: number; hist?: number[]; drivers?: Record<string, number> }
export interface Bond { id: string; amount: number; rate: number; issued: number; due: number; held?: Record<string, number>; heldFx?: Record<string, number> } // held: the part other nations bought
export type TaxId = 'income' | 'company' | 'goods' | 'food' | 'fuel' | 'property';
export interface Finance {
  tax?: Record<TaxId, number>;      // tax rates in force from the next income, percent (see engine/taxes)
  taxWas?: Record<TaxId, number>;   // rates the last income was collected at
  taxDrag?: number;                 // output lost to them (fraction; negative when low taxes let business grow)
  taxed?: Record<TaxId, number>;    // what each brought in last income, in money
  gdp: number;            // output last turn, in money
  prevGdp: number;
  bonds: Bond[];
  policyRate: number;     // central bank rate, percent
  currency: number;       // value of the currency, 100 = par
  gold: number;           // gold reserve, tonnes
  stocks: Record<string, number>; // shares held in each nation's market
  offer?: { bonds: string[]; home: number; market: number; fx: number }; // bonds sold this turn: one offering at one rate, and what home savers and the open market took of it, and the currency when it opened
  issuedThisTurn: number;
  spent?: number;         // bought this turn, before any rush surcharge (see rushOf)
  defaultedUntil?: number; // shut out of the bond market until this turn
  lastCoupon?: number;
  lastYield?: number;
  cityLoss?: number;      // cities lost last turn (for stability and markets)
  lastCities?: number;
  priceLevel?: number;    // 1 = prices at the start of the game
  lastOil?: number;       // oil produced last turn (pollution)
  lastIncome?: { grain: number; iron: number; oil: number; uranium: number };
  trade?: { x: number; m: number; nx: number; tariffRev: number; income: number; ca: number; partners: Record<string, { x: number; m: number }>; deals?: number };   // deals: goods traded by direct offers, a turn (see engine/trade)
  tradeHist?: { turn: number; x: number; m: number; ca: number }[];
  inflation?: number;     // annual rate, percent (4 turns = 1 year)
  creditSupport?: number; // money put into backing the credit market (fades by half each turn)
  qeThisTurn?: number;    // bonds the central bank bought back with new money this turn
  supportThisTurn?: number;
  shun?: Record<string, number>;    // nation -> last turn we buy none of its bonds, after selling them off
  bondBid?: { budget: number; minYield: number }; // standing order for other nations' new bonds
  fxFlow?: number;        // money sent abroad (−) or brought home (+) this turn
  household?: number;     // household loans outstanding (nominal)
  creditGrowth?: number;  // household loan growth last turn (fraction)
  livingLoans?: number;   // the part of it borrowed to get by while the economy shrank
  slump?: number;         // quarters in a row the economy has been shrinking
  delinq?: number;        // share of household loans in arrears, percent
  lendRate?: number;      // commercial banks' lending rate, percent a year
  depositRate?: number;
  bankHist?: { turn: number; policy: number; lend: number; bond: number; gov: number; hh: number }[];
  bondBoughtThisTurn?: number;
  sectors?: Partial<Record<Sector, SectorState>>;
}

export type Phase =
  | 'lobby'
  | 'setup_resources'
  | 'setup_capitals'
  | 'setup_cities'
  | 'setup_units'
  | 'econ_reconstitute'
  | 'econ_upkeep'
  | 'econ_purchase'
  | 'mil_move'
  | 'mil_combat'
  | 'mil_aftermove'
  | 'mil_noncombat'
  | 'gameover';

export interface StarterKit {
  name: string;
  units: Partial<Record<UnitType, number>>;
  tier3: number;
  tier2: number;
  tier1: number;
  res: { grain: number; iron: number; oil: number; dev: number };
}

export interface GameSettings {
  kit: StarterKit;
  resourcesPerType: number; // 6-9
  independents: number;
  negotiationSeconds: number;
  outTurns?: number;        // turns a government that loses an election is out of office (0 or none: only the party changes)
}

// ---------- Tactical ----------
export type Side = 'A' | 'D';

export interface TPiece {
  id: string;      // unit id
  type: UnitType;
  side: Side;
  owner: string;
  r: number;
  c: number;
  shield?: boolean; // dug in: survives the first hit
}

export interface TMove {
  pieceId: string;
  to: [number, number];
  kind: 'move' | 'capture' | 'blitz' | 'jump' | 'flyby' | 'ranged' | 'bomb';
  kills: string[];           // piece ids killed
  stay?: boolean;            // ranged attack staying in place
}

export interface Battle {
  id: string;
  tile: number;
  domain: 'land' | 'sea' | 'air';
  attacker: string;
  defender: string;
  controller?: Record<string, string>; // side owner -> human controlling (independents)
  pool: string[];                      // multi-nation queue of remaining combatants
  force: Record<string, string[]>;     // owner -> unit ids eligible for this battle
  raid?: { owner: string; target: RaidTarget; victim: string };
  stage: 'peace' | 'setup' | 'fight' | 'done';
  peaceVotes: string[];
  peaceRefused?: string;               // who chose to fight
  mountain: boolean;
  paratrooper: boolean;
  noAttackerRetreat: boolean;
  setup: Record<string, Record<string, [number, number]>>; // owner -> unitId -> square
  setupDone: string[];
  pieces: TPiece[];
  reserves: Record<string, string[]>;   // owner -> unit ids not on board
  turn: Side;
  movesLeft: number;                    // moves remaining for current side this turn
  bonusReason?: string;
  exposure?: 'front' | 'flank' | 'rear'; // how the attack caught the defenders
  surpriseMoves?: number;               // attacker's extra moves on its first turn
  lastShieldHit?: boolean;              // last move struck a dug-in piece instead of killing it
  consecutivePasses: number;
  retreating?: Side;                    // side that called retreat (opponent has free moves)
  generalFollowUp?: { side: Side; allowed: string[] };
  log: string[];
  result?: { winner: string; loser: string; reason: string };
  wego?: WBattle;                       // realism v2 battle on the real terrain (land battles)
  wegoReady?: string[];                 // owners whose orders for this round are in
  wegoAuto?: string[];                  // owners who left their side to the AI (auto battle)
  wegoAutoAt?: number;                  // ms epoch: when every side's orders came from the AI, the round plays then (time to watch the last one)
  support?: { id: string; by: string; side: Side }[]; // units firing in from outside: third nations' loans and the sides' own fire support
  reinforced?: Partial<Record<Side, number>>;  // units each side has sent in since the battle began
  wegoDue?: number;                     // ms epoch: orders not in by then stand as they are (planning timer)
  due?: number;                         // ms epoch: the peace talks, the drawing up or the move in the air must be settled by then
  dueFor?: string;                      // what that clock was started for
}

/** A battle that can be watched again. */
export interface FilmCard { id: string; battle: string; turn: number; tile: number; domain: Battle['domain']; attacker: string; defender: string; rounds: number; winner?: string; reason?: string; cond?: Conditions }
/** One round on the ground or at sea, or one move in the air. */
export interface FilmFrame { w?: WBattle; pieces?: TPiece[]; turn?: Side }

export interface Trade {
  id: string;
  from: string;
  to: string;
  give: TradeBundle;
  take: TradeBundle;
}

export type ResolutionKind =
  | 'maritime_task_force' | 'law_of_the_sea'
  | 'world_expo' | 'cultural_exchange' | 'olympics'
  | 'climate_accord' | 'reforestation'
  | 'free_trade' | 'sanctions' | 'development_fund'
  | 'pandemic_preparedness' | 'global_vaccination'
  | 'condemn_aggression' | 'tech_controls' | 'arms_limitation' | 'nuclear_test_ban'
  | 'reserve_currency' | 'council_seat' | 'nuclear_censure';
export type Vote = 'yes' | 'no' | 'abstain';
export interface Speech { by: string; stance: Vote; text: string }
export interface Proposal { id: string; kind: ResolutionKind; by: string; target?: string; turn: number; votes: Record<string, Vote>; speeches: Speech[]; share?: number }
/** share, members: a reserve currency's accord. The issuer pays that part of its output each turn to the nations that voted for it. */
export interface Resolution { id: string; kind: ResolutionKind; by: string; target?: string; from: number; until: number; share?: number; members?: string[] }
export interface AssemblyRecord { turn: number; kind: ResolutionKind; by: string; target?: string; passed: boolean; yes: number; no: number }
export interface Assembly { proposals: Proposal[]; active: Resolution[]; history: AssemblyRecord[]; council?: string[];   // council: permanent Security Council members
  strikes?: { by: string; victim?: string; turn: number; tabled?: boolean }[] }   // nuclear weapons used in anger
export interface WorldState {
  pollution: number;                       // 0-100
  epidemic?: { cases: Record<string, number>; recovered?: string[] }; // nation -> turn it fell ill; recovered nations are immune
  events?: { turn: number; text: string }[];
  crises?: Crisis[];
}
export type TreatyKind = 'peace' | 'non_aggression' | 'cooperation' | 'alliance';
/** A handwritten signature (strokes of x,y points, 0-1000) or a typed electronic one. */
export interface SignatureInput { method: 'drawn' | 'typed'; strokes?: number[][]; text?: string }
export interface Signature extends SignatureInput { by: string; turn: number }
export interface Treaty {
  id: string; kind: TreatyKind; parties: string[]; by: string; turn: number;
  signatures: Signature[];
  status: 'draft' | 'in_force' | 'ended';
  from?: number; until?: number;
  ended?: { how: 'expired' | 'renounced' | 'declined' | 'lapsed'; by?: string; turn: number };
}
export type ArtKind = 'literature' | 'music' | 'painting' | 'architecture' | 'film' | 'digital';
export interface GreatWork { id: string; kind: ArtKind; title: string; turn: number; design?: string; tile?: number }   // design, tile: landmarks (see landmarks.ts)

/** Goods that went from `a` to `b` (below zero: from `b` to `a`) in one accepted offer; arms at what they cost to build. */
export interface Deal { turn: number; a: string; b: string; goods: Partial<Record<'grain' | 'iron' | 'oil' | 'uranium' | 'arms', number>> }
export interface TradeBundle {
  res: Partial<Record<'dev' | 'grain' | 'iron' | 'oil' | 'uranium', number>>;   // dev: money, counted in the giver's own currency
  units: string[];
  cities: { tile: number; count: number }[];
}

export interface ChatMsg {
  id: number;
  from: string;     // player id or 'system'
  to: string[] | null; // null = everyone
  text: string;
  at: number;
  turn?: number;    // system messages: the turn it happened in, and the territory it is about
  tile?: number;
}

export interface IcbmState {
  launcher: string;
  order: string[];      // turn order starting with launcher
  step: 'respond' | 'move1' | 'move2';
  cursor: number;       // index into order for respond / move steps
  launched: string[];   // nuke ids
  origin: Record<string, number>;
}

export interface Negotiation {
  requestedBy: string;
  seconded: string | null;
  endsAt: number | null;
  endVotes: string[];
}

export interface GameState {
  id: string;
  version: number;
  phase: Phase;
  turn: number;
  /** world gold price (money per tonne at par currency) and each nation's stock index */
  goldPrice?: number;
  assembly?: Assembly;
  treaties?: Treaty[];
  marketHistory?: Record<string, number[]>;  // nation -> stock index, one point a turn (oldest first)
  goldHistory?: number[];
  world?: WorldState;
  relations?: Record<string, number>;   // 'a|b' (ids sorted) -> -100..100
  relWhy?: Record<string, Record<string, number>>;   // why each of them changed since the last briefing (server only)
  markets?: Record<string, number>;
  settings: GameSettings;
  hostId: string;
  players: Player[];
  tiles: TileState[];
  units: Record<string, Unit>;
  nukes: Record<string, Nuke>;
  missiles?: Record<string, Missile>;       // conventional ballistic missiles
  missileSeq?: number;
  missileEvents?: MissileEvent[];          // the latest launches, for the news and the globe
  nextId: number;
  rngState: number;
  // setup
  cityPlacementOrder: string[];
  cityPlacementCursor: number;
  stacksToPlace: Record<string, number[]>;  // player -> remaining stack sizes (desc)
  unitPool: Record<string, Partial<Record<UnitType, number>>>;
  lastCityPlacer: string | null;
  // military
  firstMover: string | null;
  moveCursor: string | null;
  movesThisTurn: number;
  passesInRow: number;
  battles: Battle[];
  raids: { tile: number; owner: string; target: RaidTarget }[];
  icbm: IcbmState | null;
  enrichTechBuyers: string[];
  referendums?: Referendum[];
  court?: CourtCase[];
  seaAwards?: Record<number, string>;   // sea territory -> nation the International Court gave it to
  referendumCooldown?: Record<number, number>; // territory -> first turn it may vote again
  piracy?: Record<number, number>;    // pirate activity by sea territory (0-1)
  weather?: Record<number, Weather>;  // tiles with bad weather this turn (absent = clear)
  weatherNext?: Record<number, Weather>; // next turn's weather, already decided: the satellite forecast reveals it
  satellites?: Satellite[];
  airEvents?: AirEvent[];
  airEventSeq?: number;
  permissions: Record<string, Record<string, number[]>>; // granter -> grantee -> tiles
  trades: Trade[];
  dealLog?: Deal[];                // goods that changed hands in accepted offers, this last year (each side sees its own)
  negotiation: Negotiation | null;
  negotiationsThisTurn: number;
  chat: ChatMsg[];
  blocked?: string[];       // only in what the server sends one person: whom they have blocked
  log: string[];
  news?: NewsItem[];
  oilPrice?: number;        // world oil price, money per barrel-unit at par
  oilHistory?: number[];
  oilShockUntil?: number;
  /** The world's money: each nation's share in percent (now and a turn ago), and whose is the reserve currency (see engine/reserve). */
  reserve?: { share: Record<string, number>; was?: Record<string, number>; holder?: string; since?: number };
  victoryTrack?: { econ: Record<string, number>; hold?: Record<string, number> };   // hold: "pid:road" -> turns a reached victory has been kept
  winner: string | null;
  winReason: string | null;
  chron?: ChronTurn[];      // turn by turn, on the server until the game is over
  films?: FilmCard[];              // battles that can be watched again, oldest first (the pictures are kept by the server)
  finale?: Finale;
}

export type Action =
  | { t: 'setReady'; ready: boolean }
  | { t: 'updateSettings'; settings: Partial<GameSettings> }
  | { t: 'addBot'; style?: BotStyle }
  | { t: 'removeBot'; id: string }
  | { t: 'setBotStyle'; id: string; style: BotStyle }
  | { t: 'botMemory'; memory: BotMemory; say?: string; sayTo?: string[]; trade?: { to: string; give: TradeBundle; take: TradeBundle } }
  | { t: 'setColor'; color: string }
  | { t: 'startGame' }
  | { t: 'rerollResources' }
  | { t: 'placeCapital'; tile: number }
  | { t: 'placeCityStack'; tile: number }
  | { t: 'placeUnit'; unitType: UnitType; tile: number }
  | { t: 'autoPlaceUnits' }
  | { t: 'buildWell'; tile: number; source: SourceKey }
  | { t: 'raze'; tile: number }
  | { t: 'disband'; unitIds: string[] }
  | { t: 'buy'; item: BuyItem; tile: number; via?: number; forIndependent?: string; facing?: number }
  | { t: 'researchSpace' }
  | { t: 'research'; tech: TechId }
  | { t: 'cancelResearch'; tech: TechId }
  | { t: 'rushResearch'; tech: TechId }
  | { t: 'holdFestival' }
  | { t: 'dumpBonds'; nation: string }
  | { t: 'issueBonds'; amount: number }
  | { t: 'setBondBid'; budget: number; minYield: number }
  | { t: 'repayBond'; bondId: string }
  | { t: 'setPolicyRate'; rate: number }
  | { t: 'setTaxes'; rates: Partial<Record<TaxId, number>> }
  | { t: 'tradeGold'; tonnes: number }
  | { t: 'invest'; nation: string; dev: number; sector?: Sector }
  | { t: 'divest'; nation: string; shares: number }
  | { t: 'creditSupport'; dev: number }
  | { t: 'quantitativeEasing'; amount: number }
  | { t: 'propose'; kind: ResolutionKind; target?: string; share?: number }
  | { t: 'vote'; proposalId: string; vote: Vote; speech?: string }
  | { t: 'openEmbassy'; nation: string }
  | { t: 'sendAid'; nation: string; dev: number }
  | { t: 'denounce'; nation: string }
  | { t: 'choosePath'; path: PathId }
  | { t: 'exile'; op: ExileOp; tile?: number; nation?: string }
  | { t: 'liberate'; tile: number; to: string }
  | { t: 'commissionWork'; kind: ArtKind; design?: string; tile?: number }
  | { t: 'proposeTreaty'; kind: TreatyKind; with: string[]; signature: SignatureInput }
  | { t: 'signTreaty'; treatyId: string; signature: SignatureInput }
  | { t: 'declineTreaty'; treatyId: string }
  | { t: 'renounceTreaty'; treatyId: string }
  | { t: 'launchSatellite'; kind: Orbit; tile: number }
  | { t: 'buildLaunchPad'; tile: number }
  | { t: 'testLaunch'; orbit: Orbit }
  | { t: 'testNuke' }
  | { t: 'aimSatellite'; satId: string; tile: number }
  | { t: 'callReferendum'; tile: number }
  | { t: 'answerReferendum'; id: string; allow: boolean }
  | { t: 'fileCase'; kind: CourtKind; vs: string; tile?: number; evidence: number }
  | { t: 'answerCase'; id: string; accept: boolean }
  | { t: 'hireCounsel'; id: string }
  | { t: 'complyRuling'; id: string }
  | { t: 'defyRuling'; id: string }
  | { t: 'buildMarine'; tile: number; kind: MarineKind }
  | { t: 'establishLane'; to: string }
  | { t: 'closeLane'; laneId: string }
  | { t: 'samAsat'; samId: string; satId: string }
  | { t: 'launchAsat'; satId: string; from: number }
  | { t: 'setAirPolicy'; policy: AirPolicy }
  | { t: 'deploy'; unitIds?: string[]; facing?: number; stance?: Stance; auto?: boolean }
  | { t: 'setRadar'; radarId: string; tile: number; facing?: number; emitting?: boolean; mode?: RadarMode }
  | { t: 'fixCapital' }
  | { t: 'move'; unitIds: string[]; dest: number; raid?: RaidTarget; altitude?: Altitude }
  | { t: 'load'; cargo: string[]; carrier: string }
  | { t: 'unload'; cargo: string[] }
  | { t: 'endMoveTurn' }
  | { t: 'doneMoving'; done: boolean }
  | { t: 'sack'; unitId: string }
  | { t: 'capitalToGeneral'; generalId: string }
  | { t: 'launchNuke'; nukeId: string; target: number }
  | { t: 'buyMissile'; tile: number; kind: MissileKind; warhead?: Warhead }
  | { t: 'armMissile'; id: string; warhead: Warhead }
  | { t: 'fireMissile'; missileId: string; target: number; aim: MissileAim; victim?: string }
  | { t: 'launchICBMs'; nukeIds: string[] }
  | { t: 'icbmRespond'; nukeIds: string[] }
  | { t: 'icbmMove'; moves: Record<string, number> }
  | { t: 'moveNuke'; nukeId: string; dest: number; subId?: string }
  | { t: 'stealNuke'; nukeId: string }
  | { t: 'battlePeace'; battleId: string; agree: boolean }
  | { t: 'battleSetup'; battleId: string; placement: Record<string, [number, number]> }
  | { t: 'battleMove'; battleId: string; move: TMove }
  | { t: 'battlePass'; battleId: string }
  | { t: 'battleRetreat'; battleId: string }
  | { t: 'battleSkipFollowUp'; battleId: string }
  | { t: 'wegoOrders'; battleId: string; orders: Record<string, Order>; ready: boolean }
  | { t: 'wegoSupport'; battleId: string; unitIds: string[]; side: Side }
  | { t: 'wegoReinforce'; battleId: string; unitIds: string[] }
  | { t: 'wegoAuto'; battleId: string; on: boolean }
  | { t: 'proposeTrade'; to: string; give: TradeBundle; take: TradeBundle }
  | { t: 'respondTrade'; tradeId: string; accept: boolean }
  | { t: 'cancelTrade'; tradeId: string }
  | { t: 'grantPermission'; to: string; tile: number; grant: boolean }
  | { t: 'requestNegotiation' }
  | { t: 'endNegotiation' }
  | { t: 'chat'; text: string; to: string[] | null }
  | { t: 'setImmigration'; policy: MigrationPolicy }
  | { t: 'setPress'; level: number }
  | { t: 'setMobilisation'; on: boolean }
  | { t: 'statement'; theme: SpeechTheme; stage: SpeechStage; text?: string }   // no text: the ready-made draft, which everyone reads in their own language
  | { t: 'speech'; theme: SpeechTheme; stage: SpeechStage; delivery?: number; pledge?: PledgeKind }
  | { t: 'stateVisit'; nation: string }
  | { t: 'pledge'; kind: PledgeKind }
  | { t: 'setTariff'; nation: string; rate: number }
  | { t: 'spyOp'; nation: string; op: SpyOp; style?: SpyStyle }
  | { t: 'prepareOp'; nation: string; op: SpyOp; style?: SpyStyle }
  | { t: 'runOp'; id: string }
  | { t: 'dropOp'; id: string }
  | { t: 'guard'; place: GuardPlace }
  | { t: 'cyberDefense' }
  | { t: 'buildPlant'; kind: PlantKind }
  | { t: 'setEnergy'; reserveTurns: number; sell: boolean }
  | { t: 'respondCrisis'; id: string; choice: string };

export type BuyItem = UnitType | 'city' | 'enrichment' | 'bunker' | 'airbase' | 'radar' | 'cultural' | 'infra';
