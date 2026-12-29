import { NumInput } from './NumInput';
import { SettingsButton } from './SettingsPanel';
import { CityValue, ControlNote } from './CityValue';
import { loadAllMusic, setScene, type Scene } from './music';
import { Newspaper } from './Newspaper';
import { AvatarStack, Fold, HoldButton, Odo, ProgressButton, TabRow, pushToast, useExit, wipe } from './motion';
import { BlockedList, PersonButton } from './Safety';
import { useSheet } from './sheet';
import { LeaderPanel } from './LeaderPanel';
import { T as UG, UnitGuide, openUnitGuide } from './UnitGuide';
import { payload } from '../shared/wego/stats';
import { flushSync } from 'react-dom';
import { IntelTab } from './IntelTab';
import { SectionNav, useScrollMemory } from './SideScroll';
import { CrisisCards, MobilisePanel, SocietyPanel, TradeBalance, VictoryPanel } from './SocietyPanels';
import { Suspense, lazy, useLayoutEffect, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AIRBASE_COST, RADAR_COST, BUNKER_COST, ENRICHMENT_COST, ICBM_STEP, INFRA_COSTS, INFRA_MAX, SIZE_LABEL, UNITS, UNIT_ORDER, cityCost, infraFor, infraRoom, maxWells, sourceYield, tileYield, wellCost } from '../shared/data';
import { TILES, hexDistance, isLand, isSea, tilesWithin } from '../shared/map';
import { reachAll, type PathResult } from '../shared/engine/military';
import { supportCandidates } from '../shared/engine/battle';
import { capitalLocation, cityCap, cityTotal, money, priceOf, isFriendlyTile, movesLeft, reachLeft, RAID_LABEL, raidTargetsAt, rushOf, unfriendlyOwners, upkeepBill, upkeepOf, withinCapitalReach } from '../shared/engine/helpers';
import { ownedEnrichment } from '../shared/engine/economy';
import { validUnitPlacement } from '../shared/engine/setup';
import { styleLabel } from '../shared/bot/styles';
import type { BuyItem, GameState, Player, RaidTarget, Unit, UnitType } from '../shared/types';
import { MapView } from './MapView';
import { GlobeView } from './globe/GlobeView';
import { warmUp } from './globe/warm';
import { useStaged } from './strikes';
import { UnitIcon } from './icons';
import { BattleView } from './BattleView';
import { TerrainPreview } from './BattlefieldView';
import { AirDefensePanel, SAM_LABEL, SamAsat, TileAirPanel } from './AirPanel';
import { NationCard } from './NationCard';
import { jammed, outputShare } from '../shared/engine/blast';
import { BlastNote, MissileArsenal, MissileBuy, MissilesHere, StrikeCard } from './MissilePanel';
import { MISSILES, missileVictims } from '../shared/engine/missiles';
import { AutoDeployButton, DeployControls, compass, digLabel } from './DeployPanel';
import { act, leaveRoom, rejoinLink } from './net';
import { SpaceSection, SpaceTilePanel } from './SpacePanel';
import { Cost, HELP, RES_HELP, canAfford, setPriceLevel, useShortages, type ResKey, why } from './help';
import { Icon, type IconName } from './ui-icons';
import { DOMAINS, DomainTag } from './DomainTag';
import { HOLD_TITLE, HoldingsHere, HoldingsPanel } from './HoldingsPanel';
import type { Hit } from './holdings';
import { PATHS } from '../shared/paths';
import { coveredBy } from '../shared/engine/space';
import { forecastSky } from '../shared/wego/conditions';
import { ENDING, FORECAST, HOME, say, type M } from './guide/say';
import { SITE_KEY, siteOf, siteTime } from './sites';
import { BUY_HALL, hallName, hallsAt } from './culture';
import { PowerPanel, nationPower } from './PowerPanel';
import { recordPower } from './charts';
import { SeaLanes, SeaTile } from './SeaPanel';
import { ReferendumInbox, ReferendumTile } from './ReferendumPanel';
import { StepNote } from './Pebbles';
import { RESERVE_TURNS, foodNeed, foodReserveTarget } from '../shared/engine/food';
import { MoveButtons, Pebbles } from './Pebbles';
import { t as tr } from './i18n';
import { markSeen, wasSeen } from './seen';
import { NameBadges } from './end/badges';
import { explainTrade } from '../shared/bot/personality';
import { TUTORIALS, Tutorial, muteTips, playedBefore, replayTutorial, type TutId } from './tutorial';
import { ElenaCard } from './guide/ElenaCard';
import { OustedCard } from './guide/Ousted';
import { Story } from './guide/Story';
import { keep, useKept } from './guide/state';
import type { Go } from './guide/brief';
import { useBack } from './back';
import { PathPanel } from './PathPanel';
import { fx } from '../shared/engine/finance';
import { RushNote } from './PolicyPanel';
import { Arts, EconomyPanel, SciencePanel, StatePanel, type EconView } from './PolicyPanel';
import { AssemblyPanel } from './AssemblyPanel';
import { DIPLO_LEGEND, type MapMode } from './diplomap';
import { sessionOpen } from '../shared/engine/assembly';
import { has, unitCost } from '../shared/tech';
import { CULTURAL_COST, canBuildCultural } from '../shared/engine/finance';
import { AEGIS_HULLS } from '../shared/engine/airdefense';

const PHASE_LABEL: Record<GameState['phase'], string> = {
  lobby: 'Lobby', setup_resources: 'Setup · Strategic resources', setup_capitals: 'Setup · Capitals', setup_cities: 'Setup · Cities',
  setup_units: 'Setup · Units', econ_reconstitute: 'Economy · Collection & reconstitution', econ_upkeep: 'Economy · Upkeep',
  econ_purchase: 'Economy · Purchasing & placing', mil_move: 'Military · Movement', mil_combat: 'Military · Combat',
  mil_aftermove: 'Military · Further movement', mil_noncombat: 'Military · Non-combat movement', gameover: 'Game over',
};

/** How far a battle on the list has come. */
const FOUGHT: Record<'peace' | 'setup' | 'fight' | 'done' | 'won', M> = { peace: ['Peace talks', '평화 협상 중', 'Переговоры о мире', '和谈中'], setup: ['Deploying', '배치 중', 'Расстановка', '部署中'], fight: ['Fighting', '교전 중', 'Идёт бой', '交战中'], done: ['Over', '끝남', 'Окончен', '已结束'], won: ['{a} won', '{a} 승리', 'Победа: {a}', '{a} 获胜'] };
/** The word on the button that opens up a tile's resource. */
const BUILD_SOURCE: Record<string, M> = { oil: ['Build oil well', '유정 건설', 'Построить скважину', '建造油井'], iron: ['Build iron mine', '철광산 건설', 'Построить рудник', '建造铁矿场'], grain: ['Build farmland', '농지 건설', 'Построить ферму', '开垦农田'] };
type Tab = 'command' | 'nation' | 'military' | 'intel' | 'economy' | 'science' | 'assembly' | 'trade' | 'chat';
/** Where a system notice's action is taken, if it asks for one. */
function toastRoute(text: string): { tab: Tab; el?: string } | null {
  if (text.startsWith('⚖')) return { tab: 'assembly', el: '.section.court' };
  if (text.startsWith('🗳') && text.includes('asks you to allow')) return { tab: 'assembly', el: '.section.referendum' };
  if (text.startsWith('📜') && /proposes|expired/.test(text)) return { tab: 'assembly', el: '.section.treaties' };
  if (/sent you a trade offer|declined your trade|Trade accepted/.test(text)) return { tab: 'trade' };
  if (text.startsWith('🔬')) return { tab: 'science' };
  if (/^Upkeep due/.test(text)) return { tab: 'command', el: '.section.upkeepdue' };
  if (/^💸|bond/i.test(text)) return { tab: 'economy' };
  if (/calls for negotiation/.test(text)) return { tab: 'command' };
  return null;
}
/** Short form for the top bar: 1234 → 1.2k, 156.4 → 156, 24.7 stays. */
const compact = (v: number) => (Math.abs(v) >= 9999 ? Math.round(v / 1000) + 'k' : Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + 'k' : Math.abs(v) >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10));
/** The panel's tabs: Command is about the place you tapped, the next four run the nation, the last is talk. A tab with
 * several pages shows them in a second row and opens on the page used last. */
const GROUPS: { id: string; icon: IconName; label: string; pages: { tab: Tab; icon: IconName; label: string }[] }[] = [
  { id: 'command', icon: 'order', label: 'Command', pages: [{ tab: 'command', icon: 'order', label: 'Command' }] },
  { id: 'nation', icon: 'nation', label: 'Nation', pages: [{ tab: 'nation', icon: 'nation', label: 'Overview' }, { tab: 'science', icon: 'science', label: 'Science' }] },
  { id: 'economy', icon: 'dev', label: 'Economy', pages: [{ tab: 'economy', icon: 'dev', label: 'Economy' }] },
  { id: 'military', icon: 'shield', label: 'Military', pages: [{ tab: 'military', icon: 'land', label: 'Armed forces' }, { tab: 'intel', icon: 'eye', label: 'Intel' }] },
  { id: 'diplomacy', icon: 'globe', label: 'Foreign Affairs', pages: [{ tab: 'assembly', icon: 'globe', label: 'International' }, { tab: 'trade', icon: 'trade', label: 'Trade' }] },
  { id: 'news', icon: 'chat', label: 'News', pages: [{ tab: 'chat', icon: 'chat', label: 'Chat' }] },
];
type Aim = { kind: 'nuke'; nukeId: string } | { kind: 'icbm'; nukeId: string } | { kind: 'nukeMove'; nukeId: string } | { kind: 'missile'; missileId: string } | null;


/** Paths are searched once per game state (states are never changed in place on the client), unit kind, owner and tile. */
const reachCache = new WeakMap<GameState, Map<string, Map<number, PathResult>>>();
function reachOf(s: GameState, u: Unit) {
  let m = reachCache.get(s);
  if (!m) { m = new Map(); reachCache.set(s, m); }
  const k = `${u.owner}|${u.tile}|${u.type}`;
  let r = m.get(k);
  if (!r) { r = reachAll(s, u); m.set(k, r); }
  return r;
}
const Finale = lazy(() => import('./end/Finale').then((m) => ({ default: m.Finale })));
const Handbook = lazy(() => import('./guide/Handbook').then((m) => ({ default: m.Handbook })));
/** Work done ahead, while the home screen shows, so that the map opens at once. */
export const prepare = () => { if (localStorage.getItem('annex.view') !== 'flat') warmUp(); };
export function Game({ s, me }: { s: GameState; me: string }) {
  const p = s.players.find((x) => x.id === me)!;
  setPriceLevel((p?.fin?.priceLevel ?? 1) * (p ? rushOf(p) : 1));
  const [sel, setSel] = useState<number | null>(null);
  const [ctlOpen, setCtlOpen] = useState(false);   // map options menu (top left of the map)
  const [selUnits, setSelUnits] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<Tab>('command');
  const [econView, setEconView] = useState<EconView>('treasury');
  const [chatView, setChatView] = useState<'chat' | 'news'>('chat');
  // the command panel can be lowered out of the way; it then shows only the chosen tile's essentials
  const [folded, setFolded] = useState(() => localStorage.getItem('annex.fold') === '1');
  useEffect(() => { localStorage.setItem('annex.fold', folded ? '1' : '0'); }, [folded]);
  // on phones (held upright) and upright tablets the panel is a bottom sheet with three heights: lowered, open, and tall (covers most of the map)
  const sheetQuery = '(max-width: 620px), (max-width: 900px) and (min-height: 521px), (orientation: portrait) and (min-width: 601px) and (max-width: 1100px)';
  const [sheet, setSheet] = useState(() => typeof matchMedia === 'function' && matchMedia(sheetQuery).matches);
  useEffect(() => { const m = matchMedia(sheetQuery); const h = () => setSheet(m.matches); m.addEventListener('change', h); return () => m.removeEventListener('change', h); }, []);
  const [tall, setTall] = useState(false);
  // a lowered panel is as tall as its text: measure it, so what floats above it (legend, zoom, tips) keeps the same gap
  const sideRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const side = sideRef.current, game = side?.closest<HTMLElement>('.game');
    if (!folded || !side || !game) return;
    const fit = () => { if (!side.style.height) game.style.setProperty('--fold-h', `${(side.offsetParent ?? game).clientHeight - side.offsetTop}px`); };   // not mid-glide
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(side); ro.observe(game);
    return () => ro.disconnect();
  }, [folded, sheet]);
  // drag the grip: the sheet follows the finger, then settles on the nearest height (a quick flick moves one step)
  const sheetMove = useSheet(sideRef, sheet, folded ? 'folded' : tall ? 'tall' : 'open');
  const drag = useRef<{ y0: number; h0: number; h: number; t0: number; top: number; moved: boolean; from: 0 | 1 | 2 } | null>(null);
  const heights = () => {
    const vh = innerHeight, upright = matchMedia('(orientation: portrait) and (min-width: 601px)').matches;
    const bar = sideRef.current?.closest('.game')?.querySelector<HTMLElement>('.topbar')?.offsetHeight ?? 0;
    return [72, vh * (upright ? 0.4 : 0.46), vh - bar - 120];
  };
  const dragged = useRef(false);
  const settle = (level: 0 | 1 | 2) => { setFolded(level === 0); setTall(level === 2); };
  const [pulling, setPulling] = useState(false);
  // the sheet is pulled by its grip, by its rows of tabs or, lowered, by any part of it. It is followed over the whole
  // window (a quick flick leaves the sheet before its first move is seen), and only a real move counts, so taps still work
  const pull = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      dragged.current = false;   // a drag may end without a click: it must not swallow the next tap
      if (!sheet || !e.isPrimary || e.button !== 0) return;
      if (!folded && !(e.target as Element).closest('.foldbtn, .side > .tabs, .side > .subtabs')) return;
      drag.current = { y0: e.clientY, h0: sheetMove.height(), h: 0, t0: performance.now(), top: heights()[2], moved: false, from: folded ? 0 : tall ? 2 : 1 };
      const mine = (f: (e: PointerEvent) => void) => (x: PointerEvent) => { if (x.pointerId === e.pointerId) f(x); };
      const move = mine(pulled), up = mine((x) => { off(); letGo(x); }), cancel = mine(() => { off(); giveUp(); });
      const off = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
    },
    onClickCapture: (e: React.MouseEvent) => { if (dragged.current) { dragged.current = false; e.stopPropagation(); e.preventDefault(); } },
  };
  const pulled = (e: PointerEvent) => {
    const d = drag.current; if (!d) return;
    const dy = e.clientY - d.y0;
    if (!d.moved && Math.abs(dy) < 6) return;
    if (!d.moved) {
      d.moved = true;
      sheetMove.start(d.top); setPulling(true); if (folded) setFolded(false);
    }
    d.h = Math.max(72, Math.min(d.top, d.h0 - dy));
    sheetMove.move(d.h);
  };
  const letGo = (e: PointerEvent) => {
    const d = drag.current; drag.current = null; if (!d?.moved) return;
    dragged.current = true;
    // a clear pull moves at least one step its way, however short; a long one goes to the nearest height
    const dy = e.clientY - d.y0;
    const near = heights().reduce((b, x, i, hs) => (Math.abs(x - d.h) < Math.abs(hs[b] - d.h) ? i : b), 0) as 0 | 1 | 2;
    const to = near === d.from && Math.abs(dy) > 24 ? (Math.max(0, Math.min(2, d.from + (dy < 0 ? 1 : -1))) as 0 | 1 | 2) : near;
    sheetMove.end(d.h, () => flushSync(() => { settle(to); setPulling(false); }));
  };
  const giveUp = () => { const d = drag.current; drag.current = null; if (d?.moved) sheetMove.end(d.h, () => flushSync(() => { settle(d.from); setPulling(false); })); };
  const [mode, setMode] = useState<MapMode>('political');
  useEffect(() => { const h = (e: Event) => { const t = (e as CustomEvent<number>).detail; if (!TILES[t]) return; setSel(t); setFolded(true); setTall(false); }; window.addEventListener('annex:flyto', h); return () => window.removeEventListener('annex:flyto', h); }, []);
  useEffect(() => { const h = (e: Event) => { setMode((e as CustomEvent<MapMode>).detail); setFolded(true); setTall(false); }; window.addEventListener('annex:mapmode', h); return () => window.removeEventListener('annex:mapmode', h); }, []);
  const [view, setView] = useState<'globe' | 'flat'>(() => (localStorage.getItem('annex.view') === 'flat' ? 'flat' : 'globe'));
  useEffect(() => { localStorage.setItem('annex.view', view); }, [view]);
  // one point a turn for the power-over-time chart
  useEffect(() => { recordPower(s.id, s.turn, Object.fromEntries(nationPower(s, me).map((n) => [n.id, n.index]))); }, [s.id, s.turn]); // eslint-disable-line react-hooks/exhaustive-deps
  const [placing, setPlacing] = useState<UnitType | null>(null);
  const [raid, setRaid] = useState<RaidTarget | null>(null);
  const [altitude, setAltitude] = useState<'high' | 'low'>('high');
  const [aim, setAim] = useState<Aim>(null);
  const [nationCard, setNationCard] = useState<string | null>(null);
  const [strike, setStrike] = useState<{ missileId: string; target: number } | null>(null);
  useEffect(() => { const h = (e: Event) => { setStrike(null); setAim({ kind: 'missile', missileId: (e as CustomEvent<string>).detail }); setFolded(true); }; window.addEventListener('annex:missileAim', h); return () => window.removeEventListener('annex:missileAim', h); }, []);
  useEffect(() => { const h = (e: Event) => { setStrike(null); setAim({ kind: 'nuke', nukeId: (e as CustomEvent<string>).detail }); setFolded(true); }; window.addEventListener('annex:nukeAim', h); return () => window.removeEventListener('annex:nukeAim', h); }, []);
  const [unitGuide, setUnitGuide] = useState<{ start: UnitType | null } | null>(null);
  useEffect(() => { const h = (e: Event) => setUnitGuide({ start: (e as CustomEvent<UnitType | null>).detail }); window.addEventListener('annex:unitguide', h); return () => window.removeEventListener('annex:unitguide', h); }, []);
  const [icbmTargets, setIcbmTargets] = useState<Record<string, number>>({});
  const [openBattle, setOpenBattle] = useState<string | null>(null);
  const [terrainTile, setTerrainTile] = useState<number | null>(null);
  useEffect(() => { const h = (e: Event) => setSel((e as CustomEvent<number>).detail); window.addEventListener('annex:select', h); return () => window.removeEventListener('annex:select', h); }, []);
  useEffect(() => { const h = (e: Event) => setTerrainTile((e as CustomEvent<number>).detail); window.addEventListener('annex:terrain', h); return () => window.removeEventListener('annex:terrain', h); }, []);
  const [hover, setHover] = useState<number | null>(null);
  const [seenChat, setSeenChat] = useState(0);

  // drop selections of units that vanished
  useEffect(() => {
    setSelUnits((cur) => { const n = new Set([...cur].filter((id) => s.units[id]?.owner === me)); return n.size === cur.size ? cur : n; });
  }, [s.units, me]);

  // auto-open my active battle
  const myBattle = s.battles.find((b) => b.stage !== 'done' && [b.attacker, b.defender].some((o) => (b.controller?.[o] ?? o) === me)
    && needsMe(s, b, me));
  useEffect(() => { if (myBattle && openBattle === null) setOpenBattle(myBattle.id); }, [myBattle?.id, myBattle?.stage, myBattle?.turn]); // eslint-disable-line

  const canMoveNow = !p.ousted && ((s.phase === 'mil_move' && s.moveCursor === me && !s.icbm) || (s.phase === 'mil_noncombat' && p.alive));
  const movers = [...selUnits].map((id) => s.units[id]).filter(Boolean) as Unit[];
  const reach = useMemo(() => {
    const ok = new Set<number>(), atk = new Set<number>(), boosted = new Set<number>();
    if (!canMoveNow || !movers.length) return { ok, atk, boosted };
    const oilPts = s.phase === 'mil_move' ? p.res.oil * 2 : 0;
    const top = movers.filter((u) => !(u.carriedBy && selUnits.has(u.carriedBy)));
    const range = Math.min(14, Math.max(...top.map((u) => Math.min(reachLeft(u), movesLeft(u) + oilPts))));
    const cand = new Set<number>();
    for (const tile of new Set(top.map((u) => u.tile))) for (const [t] of tilesWithin(tile, range)) cand.add(t);
    // one search per unit kind and starting tile, shared by the whole stack
    const reaches = top.map((u) => reachOf(s, u));
    for (const t of cand) {
      let needsOil = false;
      if (top.every((u, i) => {
        const path = u.tile === t ? null : reaches[i].get(t) ?? null;
        if (path && !path.unloadAll && path.cost > movesLeft(u)) needsOil = true;
        return path && (path.unloadAll || path.cost <= Math.min(reachLeft(u), movesLeft(u) + oilPts));
      })) {
        const hostile = unfriendlyOwners(s, t, me, true).length > 0;
        if (hostile) { if (s.phase === 'mil_move') atk.add(t); } else ok.add(t);
        if (needsOil) boosted.add(t);
      }
    }
    return { ok, atk, boosted };
  }, [s, selUnits, canMoveNow]); // eslint-disable-line

  // setup: my next city stack may go on any free land
  const settling = !!s.stacksToPlace[me]?.length && ((s.phase === 'setup_capitals' && p.capitalTile === null)
    || (s.phase === 'setup_cities' && s.cityPlacementOrder[s.cityPlacementCursor % s.cityPlacementOrder.length] === me)) ? s.stacksToPlace[me][0] : 0;

  const aimSet = useMemo(() => {
    if (!aim) return new Set<number>();
    if (aim.kind === 'missile') {
      const m = s.missiles?.[aim.missileId];
      if (!m) return new Set<number>();
      return new Set([...tilesWithin(m.tile, Math.min(MISSILES[m.kind].range, 60)).keys()].filter((t) => missileVictims(s, me, t).length > 0));
    }
    const n = s.nukes[aim.nukeId];
    if (!n) return new Set<number>();
    if (aim.kind === 'nukeMove') return new Set(TILES[n.tile].neighbors);
    return new Set(tilesWithin(n.tile, aim.kind === 'nuke' ? Math.min(MISSILES[n.kind].range, 60) : ICBM_STEP).keys());
  }, [aim, s.nukes, s.missiles, s.units]);

  const [hit, setHit] = useState<(Hit & { tile: number }) | null>(null);   // the building last tapped on the globe
  const onTile = async (t: number, on?: Hit) => {
    setHit(on ? { ...on, tile: t } : null);
    if (aim) {
      if (!aimSet.has(t)) { setAim(null); return; }
      if (aim.kind === 'missile') { setStrike({ missileId: aim.missileId, target: t }); setAim(null); return; }
      if (aim.kind === 'nuke') { if (confirm(tr(`Fire a nuclear ${s.nukes[aim.nukeId]?.kind} at ${TILES[t].name}? This cannot be undone.`))) await act({ t: 'launchNuke', nukeId: aim.nukeId, target: t }); }
      else if (aim.kind === 'icbm') setIcbmTargets({ ...icbmTargets, [aim.nukeId]: t });
      else await act({ t: 'moveNuke', nukeId: aim.nukeId, dest: t });
      setAim(null);
      return;
    }
    switch (s.phase) {
      // the first tap shows the territory and the button, a second one on the same land places
      case 'setup_capitals': case 'setup_cities': if (settling && sel === t && siteOf(s, t)) { await settleAt(t); return; } break;
      case 'setup_units': if (placing) { await act({ t: 'placeUnit', unitType: placing, tile: t }); return; } break;
      default: break;
    }
    // with units selected, clicking a reachable tile proposes a move (confirmed in the move bar);
    // clicking anywhere else just inspects that tile and keeps the selection (multi-tile selection)
    if (canMoveNow && movers.length && (reach.ok.has(t) || reach.atk.has(t))) setPendingDest(t);
    else setPendingDest(null);
    setSel(t);
  };

  const settleAt = async (t: number) => { if (await act({ t: s.phase === 'setup_capitals' ? 'placeCapital' : 'placeCityStack', tile: t })) setSel(null); };

  const [pendingDest, setPendingDest] = useState<number | null>(null);
  // phone Back: close the latest popup / selection instead of leaving the app
  useBack(tab !== 'command', () => setTab('command'));
  useBack(sel !== null, () => { setSel(null); setPendingDest(null); });
  useBack(selUnits.size > 0, () => setSelUnits(new Set()));
  useBack(placing !== null, () => setPlacing(null));
  useBack(raid !== null, () => setRaid(null));
  useBack(aim !== null, () => setAim(null));
  useBack(pendingDest !== null, () => setPendingDest(null));
  useBack(terrainTile !== null, () => setTerrainTile(null));
  useBack(openBattle !== null, () => setOpenBattle(null));
  useEffect(() => { setPendingDest(null); }, [selUnits, s.phase, s.moveCursor]);
  const oilFor = (t: number) => {
    let oil = s.phase === 'mil_move' && s.movesThisTurn > 0 ? 1 : 0;
    for (const u of movers) {
      if (u.carriedBy && selUnits.has(u.carriedBy)) continue;
      const path = u.tile === t ? null : reachOf(s, u).get(t) ?? null;
      if (path && !path.unloadAll && path.cost > movesLeft(u)) oil += Math.ceil((path.cost - movesLeft(u)) / 2);
    }
    return oil;
  };
  // bombers can aim at one facility instead of fighting for the whole territory
  // the farther aircraft fly, the more fuel and the fewer weapons they carry: the leanest load among those selected
  const load = pendingDest === null || s.phase !== 'mil_move' || !reach.atk.has(pendingDest) ? 1
    : Math.min(1, ...movers.filter((u) => UNITS[u.type].domain === 'air').map((u) => payload(u.type, u.moveUsed + (u.tile === pendingDest ? 0 : reachOf(s, u).get(pendingDest)?.cost ?? 0))));
  const strikeOptions: RaidTarget[] = pendingDest !== null && s.phase === 'mil_move' && movers.length > 0
    && movers.every((u) => u.type === 'bomber' || u.type === 'fighter') && movers.some((u) => u.type === 'bomber')
    ? raidTargetsAt(s, pendingDest, me) : [];
  useEffect(() => { if (raid && !strikeOptions.includes(raid)) setRaid(null); }, [pendingDest]); // eslint-disable-line
  const doMove = async () => {
    if (pendingDest === null) return;
    const flying = [...selUnits].some((id) => s.units[id] && UNITS[s.units[id].type].domain === 'air');
    const ok = await act({ t: 'move', unitIds: [...selUnits], dest: pendingDest, ...(raid ? { raid } : {}), ...(flying && s.phase === 'mil_move' ? { altitude } : {}) });
    if (ok) {
      setSelUnits(new Set()); setRaid(null);
      const from = movers.map((u) => u.tile).find((o) => Object.values(s.units).some((u) => u.owner === me && u.tile === o && !selUnits.has(u.id) && !u.battle && !u.carriedBy && movesLeft(u) > 0));
      if (from !== undefined) setSel(from);
    }
    setPendingDest(null);
  };

  // notices that ask for an action open the panel where it is done
  const goTo = (r: { tab: Tab; el?: string }) => {
    setTab(r.tab); setFolded(false);
    if (r.el) setTimeout(() => { const el = document.querySelector(r.el!); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); el?.classList.add('flash'); setTimeout(() => el?.classList.remove('flash'), 1600); }, 120);
  };
  // the chief of staff's card and the handbook lead to the place where a thing is done
  const goFor = (g: Go) => {
    if (g.tile !== undefined) { setTab('command'); window.dispatchEvent(new CustomEvent('annex:flyto', { detail: g.tile })); return; }
    if (g.econ) setEconView(g.econ);
    if (g.tab === 'command') setSel(null);
    goTo(g);
  };
  const [book, setBook] = useState(false);
  // the end: the celebration, when it happens before your eyes and whenever a finished game is opened again
  const [ending, setEnding] = useState(!!s.finale), over = useRef(!!s.finale);
  useEffect(() => { if (s.finale && !over.current) { over.current = true; setOpenBattle(null); setEnding(true); } }, [s.finale]);
  useEffect(() => { const h = () => setEnding(true); window.addEventListener('annex:finale', h); return () => window.removeEventListener('annex:finale', h); }, []);
  useEffect(() => { const h = () => setBook(true); window.addEventListener('annex:handbook', h); return () => window.removeEventListener('annex:handbook', h); }, []);
  const kept = useKept(), opening = !kept.story && (s.phase.startsWith('setup') || s.turn <= 1) && s.phase !== 'gameover';
  const toastFrom = useRef<number | null>(null), shown = useStaged(s);   // what a missile does is seen, and told, when it gets there
  useEffect(() => {
    const lastId = shown.chat.at(-1)?.id ?? 0;
    if (toastFrom.current === null) { toastFrom.current = lastId; return; }
    shown.chat.filter((m) => m.id > toastFrom.current! && m.from === 'system' && (!m.to || m.to.includes(me))).forEach((m) => { const r = toastRoute(m.text); pushToast(m.text, 'event', r ? 9000 : 6500, r ? () => goTo(r) : undefined); });
    toastFrom.current = lastId;
  }, [shown.chat, me]);
  const unreadChat = s.chat.filter((m) => m.id > seenChat && m.from !== me).length;
  const offersForMe = s.trades.filter((t) => t.to === me).length;
  const agendaForMe = (sessionOpen(s) ? (s.assembly?.proposals ?? []).filter((x) => !x.votes[me]).length : 0)
    + (s.treaties ?? []).filter((t) => t.status === 'draft' && t.parties.includes(me) && !t.signatures.some((x) => x.by === me)).length
    + (s.referendums ?? []).filter((r) => r.owner === me && r.status === 'asked').length;
  // the right tab for what has to be done: a new step or a tapped territory brings Command forward
  useEffect(() => { setTab((t) => (t === 'chat' || t === 'trade' ? t : 'command')); }, [s.phase, s.turn]);
  useEffect(() => { if (sel !== null) setTab((t) => (t === 'trade' ? t : 'command')); }, [sel]);
  useEffect(() => { if (tab === 'chat') setSeenChat(s.chat.at(-1)?.id ?? 0); }, [tab, s.chat]);

  const group = GROUPS.find((g) => g.pages.some((x) => x.tab === tab)) ?? GROUPS[0];
  const lastPage = useRef<Record<string, Tab>>({});
  useEffect(() => { lastPage.current[group.id] = tab; }, [group, tab]);
  const waitingIn: Partial<Record<Tab, number>> = { assembly: agendaForMe, trade: offersForMe, chat: unreadChat };
  const dots = (g: (typeof GROUPS)[number]) => g.pages.reduce((n, x) => n + (waitingIn[x.tab] ?? 0), 0);
  const bodyRef = useRef<HTMLDivElement>(null);
  const keepScroll = useScrollMemory(bodyRef, tab === 'command' ? `command:${sel}` : tab === 'chat' ? `chat:${chatView}` : tab, `${s.phase}:${s.turn}:${folded}`);

  const still: GameState = p.ousted ? { ...s, phase: 'mil_combat' } : s;
  const battleToShow = openBattle ? s.battles.find((b) => b.id === openBattle) : undefined;
  // music follows the scene: war, the negotiating table, the end (won or lost), or running the nation
  const scene: Scene = s.phase === 'gameover' ? (s.winner && s.winner !== me ? 'defeat' : 'ending') : battleToShow || (s.phase === 'mil_combat' && s.battles.some((b) => b.stage !== 'done' && (b.attacker === me || b.defender === me))) ? 'battle'
    : tab === 'assembly' || s.negotiation?.endsAt ? 'diplomacy' : 'nation';
  useEffect(() => { setScene(scene); }, [scene]);
  useEffect(() => { loadAllMusic(); }, []);

  // the map runs under the top bar: tell the layout how tall the bar is
  const gameRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const g = gameRef.current, bar = g?.querySelector('.topbar');
    if (!g || !bar) return;
    const ro = new ResizeObserver(() => {
      const h = `${(bar as HTMLElement).offsetHeight}px`;
      g.style.setProperty('--top-h', h);
      document.documentElement.style.setProperty('--game-top-h', h); // toasts live outside .game
    });
    ro.observe(bar);
    return () => { ro.disconnect(); document.documentElement.style.removeProperty('--game-top-h'); };
  }, []);

  return (
    <div className="game" ref={gameRef}>
      <TopBar s={s} p={p} />
      <div className="main">
        <div className="mapwrap">
          {(() => { const MapC = view === 'globe' ? GlobeView : MapView; return <MapC key={view} s={shown} me={me} selected={sel} mode={mode}
            highlight={aim ? aimSet : reach.ok} attackable={aim ? new Set() : reach.atk} boosted={aim ? new Set() : reach.boosted} onTile={onTile} onHover={setHover} />; })()}
          <Banner s={s} me={me} placing={placing} aim={aim} />
          {nationCard && <NationCard s={s} me={me} id={nationCard} onClose={() => setNationCard(null)} />}
          {strike && <StrikeCard s={s} p={p} missileId={strike.missileId} target={strike.target} onClose={() => setStrike(null)} />}
          {settling > 0 && sel !== null && (() => { const x = siteOf(s, sel), t = TILES[sel], lv = infraFor(settling, t.cap, t.desolate); return x && (
            <div className="movebar sitebar">
              <b>{t.name}</b>
              <span className="iconline" data-notr><Icon n="city" size={14} />{x.cap}{x.out.map(([k, n]) => <span key={k} className="iconline"><Icon n={k} size={14} />+{n}</span>)}</span>
              {lv > 0 && <small className="muted iconline" data-notr><Icon n="infra" size={13} />{say(SITE_KEY.infra, { l: lv })}</small>}
              <button className="primary small" onClick={() => settleAt(sel)} data-notr>{say(s.phase === 'setup_capitals' ? SITE_KEY.capital : SITE_KEY.cities, { n: settling })}</button>
            </div>); })()}
          {selUnits.size > 0 && (
            <div className="movebar">
              <span>{`${selUnits.size} unit${selUnits.size > 1 ? 's' : ''} selected`}{new Set(movers.map((u) => u.tile)).size > 1 ? ` from ${new Set(movers.map((u) => u.tile)).size} tiles` : ''}</span>
              {pendingDest !== null && (
                <>
                  <span>→ <b>{TILES[pendingDest].name}</b>{reach.atk.has(pendingDest) && !raid ? ' ⚔ attack' : ''}{oilFor(pendingDest) ? <> · <Icon n="oil" size={13} />{oilFor(pendingDest)}</> : ''}</span>
                  {s.phase === 'mil_move' && movers.some((u) => UNITS[u.type].domain === 'air') && (
                    <select value={altitude} onChange={(e) => setAltitude(e.target.value as 'high' | 'low')} style={{ fontSize: 12 }} title="High: safe from AA guns, easier for radar. Low: under the radar horizon, exposed to AA guns and small arms.">
                      <option value="high">High altitude</option><option value="low">Low altitude</option></select>)}
                  {s.phase === 'mil_move' && movers.some((u) => UNITS[u.type].domain === 'air') && (
                    <small className="alt-note">{altitude === 'high'
                      ? 'High: AA guns and small arms cannot reach you, but radar sees you from far off and SAMs hit at full strength.'
                      : 'Low: under the radar horizon (far less often detected from a distance) and SAMs hit 40% less, but AA guns and infantry over the target can shoot you down.'}</small>)}
                  {load < 1 && <small className="alt-note" data-notr>💣 <b>{say(UG.loadNow, { p: Math.round(load * 100) })}</b> · {say(UG.loadWhy)}</small>}
                  {strikeOptions.length > 0 && (
                    <label className="row" style={{ gap: 4, fontSize: 12 }}>Strike
                      <select value={raid ?? ''} onChange={(e) => setRaid((e.target.value || null) as RaidTarget | null)} style={{ fontSize: 12 }}>
                        <option value="">the whole territory (battle)</option>
                        {strikeOptions.map((t) => <option key={t} value={t}>{RAID_LABEL[t]}</option>)}
                      </select></label>)}
                  <button className="primary small" onClick={doMove}>{raid ? 'Strike' : reach.atk.has(pendingDest) ? 'Attack' : 'Move'}</button>
                </>
              )}
              <button className="small" onClick={() => { if (pendingDest !== null && sel === pendingDest && movers[0]) setSel(movers[0].tile); setSelUnits(new Set()); setPendingDest(null); }}>Clear</button>
            </div>
          )}
          <div className={'mapctl' + (ctlOpen ? ' open' : '')}>
            <button className="small mapctl-toggle" aria-expanded={ctlOpen} aria-label="Map options" onClick={() => setCtlOpen(!ctlOpen)}>🗺<span className="arrow">▾</span></button>
            {ctlOpen && <div className="mapctl-menu">
            <button className="small" onClick={(e) => wipe(e, () => setView(view === 'globe' ? 'flat' : 'globe'))}>{view === 'globe' ? <>🗺 {'2D map'}</> : <>🌐 {'3D globe'}</>}</button>
            <button className="small" onClick={(e) => wipe(e, () => setMode(mode === 'terrain' ? 'political' : 'terrain'))}>{mode === 'terrain' ? <>🏳 {'Political view'}</> : <>⛰ {'Terrain view'}</>}</button>
            <button className={'small' + (mode === 'diplomacy' ? ' primary' : '')} onClick={(e) => wipe(e, () => setMode(mode === 'diplomacy' ? 'political' : 'diplomacy'))}>{mode === 'diplomacy' ? <>🏳 {'Political view'}</> : <>🕊 {'Diplomatic map'}</>}</button>
            <button className={'small' + (mode === 'air' ? ' primary' : '')} data-tip="Who holds the skies: fighters, bombers, air defence and airbases, from the forces you can see." onClick={(e) => wipe(e, () => setMode(mode === 'air' ? 'political' : 'air'))}>✈ {'Air control'}</button>
            <button className={'small' + (mode === 'sea' ? ' primary' : '')} data-tip="Who holds the seas: warships, submarines and carriers, from the forces you can see." onClick={(e) => wipe(e, () => setMode(mode === 'sea' ? 'political' : 'sea'))}>⚓ {'Sea control'}</button>
            <button className="small" onClick={() => { setCtlOpen(false); goTo({ tab: 'nation', el: '.section.holdings' }); }} data-notr>🏗 {say(HOLD_TITLE)}</button>
            </div>}
          </div>
          <div className="legend">
            {mode !== 'diplomacy' && s.players.filter((x) => !x.isIndependent).map((x) => <span key={x.id} className="lg-item" role="button" data-tip={x.name} onClick={() => setNationCard(x.id)}><span className="swatch" style={{ background: x.color }} /><span className={'lg-name' + (x.founder ? ' foundername' : '')} data-notr>{x.name.replace(/^AI /, '')}</span><NameBadges p={x} size={15} />{!x.alive && ' ☠'}</span>)}
            {siteTime(s) && <span className="row lg-sites" data-notr><Icon n="city" size={13} />{say(SITE_KEY.cap)}<Icon n="grain" size={13} /><Icon n="iron" size={13} /><Icon n="oil" size={13} />{say(SITE_KEY.out)}</span>}
            {mode === 'diplomacy' && DIPLO_LEGEND.map(([c, l]) => <span key={l} className="row" style={{ gap: 4 }}><span className="swatch" style={{ background: c }} />{l}</span>)}
            {(mode === 'air' || mode === 'sea') && <span className="row" style={{ gap: 4 }}><span className="swatch" style={{ background: '#ef4444' }} />{'contested'} <span className="muted lg-note">{'(stronger colour = firmer hold)'}</span></span>}
            {mode === 'terrain' && <span className="row" style={{ gap: 6 }}>
              <span className="swatch" style={{ background: '#76a92a' }} />grain <span className="swatch" style={{ background: '#8792b3' }} />iron
              <span className="swatch" style={{ background: '#7a522c' }} />oil <span className="muted lg-note">(brighter = richer)</span></span>}
            {hover !== null && <span className="muted lg-hover">· {TILES[hover].name}{TILES[hover].kind === 'land' ? ` · ${SIZE_LABEL[TILES[hover].size]}, ${TILES[hover].deposit} ${'★'.repeat(TILES[hover].richness ?? 1)}` : ''}</span>}
          </div>
        </div>
        <div ref={sideRef} className={'side' + (folded ? ' folded' : '') + (sheet && tall && !folded ? ' tall' : '')} {...pull}><i className="frost" aria-hidden><canvas /></i>
          <button className="foldbtn" aria-label={folded ? 'Open the command panel' : 'Drag to resize the command panel'}
            data-tip={sheet ? 'Drag up or down to resize' : undefined}
            onClick={() => { if (!sheet) setFolded(!folded); else if (folded) settle(1); }}><span className="grip" />{folded ? '▴' : '▾'}</button>
          {/* kept (unseen) while a drag that began on it lasts: a finger's events end when what it touched is taken away */}
          {(folded || pulling) && <div style={{ display: folded ? 'contents' : 'none' }}><MiniTile s={s} p={p} tile={sel} hit={hit} onOpen={() => setFolded(false)} /></div>}
          {!folded && <>
          <TabRow className="tabs" on={group.id} onPick={(id) => { const g = GROUPS.find((x) => x.id === id)!; if (g !== group) setTab(lastPage.current[g.id] ?? g.pages[0].tab); }}
            items={GROUPS.map((g) => ({ id: g.id, label: <><span className="tabico" aria-hidden><Icon n={g.icon} size={18} /></span>{g.label}{g !== group && dots(g) > 0 ? <i className="tabdot">{dots(g) > 99 ? '99+' : dots(g)}</i> : ''}</> }))} />
          {group.pages.length > 1 && <TabRow key={group.id} className="subtabs pages" on={tab} onPick={(id) => setTab(id as Tab)}
            items={group.pages.map((x) => ({ id: x.tab, label: <><Icon n={x.icon} size={14} />{x.label}{tab !== x.tab && waitingIn[x.tab] ? <i className="tabdot">{waitingIn[x.tab]}</i> : ''}</> }))} />}
          {tab === 'chat' && <TabRow className="subtabs pages" on={chatView} onPick={(id) => setChatView(id as 'chat' | 'news')} items={[{ id: 'chat', label: <><Icon n="chat" size={14} />{'Chat'}</> }, { id: 'news', label: <><Icon n="news" size={14} />{'Newspaper'}</> }]} />}
          <div className="sidebody" ref={bodyRef} onScroll={keepScroll}>
            {tab !== 'command' && tab !== 'chat' && <SectionNav key={tab} id={tab} box={bodyRef} />}
            {tab === 'command' && (
              <>
                {sel === null && (p.ousted ? <OustedCard s={s} p={p} /> : <ElenaCard s={shown} p={p} go={goFor} />)}
                {sel === null && <CrisisCards s={s} p={p} />}
                {/* a fallen nation, or one out of its leader's hands, sees a territory as in a step in which nothing can be bought or moved */}
                {sel !== null && <TilePanel s={p.alive && !p.ousted ? s : { ...s, phase: 'mil_combat' }} p={p} tile={sel} hit={hit?.tile === sel ? hit : null} selUnits={selUnits} setSelUnits={setSelUnits} raid={raid} setRaid={setRaid} setAim={setAim} onClose={() => { setSel(null); setPendingDest(null); }} />}
                <PhasePanel s={s} p={p} placing={placing} setPlacing={setPlacing} setOpenBattle={setOpenBattle}
                  icbmTargets={icbmTargets} setIcbmTargets={setIcbmTargets} setAim={setAim} />
                {sel !== null && <CrisisCards s={s} p={p} />}
                {sel === null && <p className="muted" style={{ fontSize: 13 }}>{matchMedia('(pointer: coarse)').matches ? 'Tap a tile to inspect it. Pinch to zoom, drag to rotate.' : 'Click a tile to inspect it. Scroll to zoom, drag to rotate.'}</p>}
              </>
            )}
            {/* out of office: everything can be read, but it looks as in a step in which nothing can be done */}
            <div className={p.ousted ? 'outview' : undefined} style={{ display: 'contents' }}>
            {tab === 'nation' && <NationPanel s={still} p={p} />}
            {tab === 'military' && <MilitaryPanel s={still} p={p} />}
            {tab === 'intel' && <><NationsList s={s} p={p} /><IntelTab s={still} p={p} /></>}
            {tab === 'economy' && <EconomyPanel s={still} p={p} view={econView} setView={setEconView} />}
            {tab === 'science' && <SciencePanel s={still} p={p} />}
            {tab === 'assembly' && <><ReferendumInbox s={still} p={p} /><AssemblyPanel s={still} p={p} /></>}
            {tab === 'trade' && <TradePanel s={still} p={p} sel={sel} selUnits={selUnits} />}
            </div>
            {tab === 'chat' && (chatView === 'chat' ? <ChatPanel s={s} me={me} /> : <Newspaper s={shown} me={me} />)}
          </div></>}
        </div>
      </div>
      {unitGuide && <UnitGuide start={unitGuide.start} color={p.color} onClose={() => setUnitGuide(null)} />}
      {book && <Suspense fallback={null}><Handbook s={s} p={p} go={goFor} onClose={() => setBook(false)} /></Suspense>}
      {ending && <Suspense fallback={null}><Finale s={s} me={me} onClose={() => setEnding(false)} /></Suspense>}
      {opening && <Story s={s} p={p} onDone={(guide) => { if (guide === false) muteTips(); keep({ story: true, guide: guide ?? !playedBefore() ? 'on' : 'over' }); }} />}
      <Tutorial id="welcome" />
      {s.phase in TUTORIALS && <Tutorial id={s.phase as TutId} />}
      {s.negotiation?.endsAt && <Tutorial id="negotiation" />}
      {(tab === 'trade' || tab === 'chat' || tab === 'nation' || tab === 'military' || tab === 'intel' || tab === 'economy' || tab === 'science' || tab === 'assembly') && <Tutorial id={tab} />}
      {terrainTile !== null && !battleToShow && <TerrainPreview s={s} tile={terrainTile} onClose={() => setTerrainTile(null)} />}
      {battleToShow && <BattleView s={s} me={p.ousted ? '' : me} b={battleToShow} onClose={() => setOpenBattle(null)} />}
    </div>
  );
}

function needsMe(s: GameState, b: GameState['battles'][number], me: string) {
  if (s.players.find((x) => x.id === me)?.ousted) return false;   // the caretaker fights it
  const actor = (o: string) => b.controller?.[o] ?? o;
  if (b.stage === 'peace') return me === b.attacker || me === b.defender;
  if (b.stage === 'setup') return [b.attacker, b.defender].some((o) => actor(o) === me && !b.setupDone.includes(o));
  if (b.stage === 'fight') return actor(b.turn === 'A' ? b.attacker : b.defender) === me;
  return false;
}

function TopBar({ s, p }: { s: GameState; p: Player }) {
  const simultaneous = ['econ_reconstitute', 'econ_upkeep', 'econ_purchase', 'mil_noncombat'].includes(s.phase);
  const neg = s.negotiation;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  const negLeft = neg?.endsAt ? Math.max(0, Math.round((neg.endsAt - now) / 1000)) : null;
  const nations = s.players.filter((x) => !x.isIndependent && x.alive);
  const waitingP = nations.filter((x) => !x.ready), waiting = waitingP.map((x) => x.name);
  const totalN = nations.length, readyN = totalN - waitingP.length;
  const lastOne = !p.ready && waiting.length === 1; // everyone else is ready
  const shorts = useShortages();
  const dueNow = s.phase === 'econ_upkeep' && !p.upkeepPaid ? upkeepOf(s, p.id) : 0;
  const [power, setPower] = useState(false);
  useBack(power, () => setPower(false));
  const resChip = (k: ResKey, label: string) => {
    const food = k === 'grain' && s.turn > 0 ? { need: foodNeed(s, p.id), target: foodReserveTarget(s, p.id) } : null;
    const sh = shorts[k] ?? (food && p.hunger ? { need: p.hunger, at: s.turn } : undefined), low = (k === 'dev' && dueNow > p.res.dev) || (!!food && p.res[k] < food.target);
    return (
      <span key={k} className={'reschip' + (sh ? ' short' : low ? ' low' : '')} aria-label={`${label} ${compact(p.res[k])}`} data-tip={(RES_HELP[k].startsWith(label) ? RES_HELP[k] : `${label}: ${RES_HELP[k]}`) + (low && k === 'dev' ? `\nUpkeep due now: ${dueNow} — you are ${compact(dueNow - p.res.dev)} short.` : '') + (food ? `
🌾 Your people eat ${food.need} a turn; a secure reserve is ${food.target} (${RESERVE_TURNS} turns).${p.hunger ? ` Hunger: ${p.hunger} short last turn — import grain.` : p.res.grain < food.target ? ' Reserve is low.' : ''}` : '')}>
        <Icon n={k} size={17} /><b><Odo value={p.res[k]} format={compact} /></b>
        {sh && shorts[k] && <i key={sh.at} className="shortbubble">{sh.need > 0 ? `need +${sh.need}` : 'need more'}</i>}
      </span>
    );
  };
  return (
    <div className="topbar"><i className="frost" aria-hidden><canvas /></i>
      <b className="turnno">{s.phase.startsWith('setup') ? 'Setup' : `Turn ${s.turn || '—'}`}</b>
      <Pebbles s={s} p={p}>
        {p.ousted && p.alive ? null : simultaneous && p.alive ? (
          <ProgressButton active={p.ready} progress={readyN / Math.max(1, totalN)} className={p.ready ? '' : 'primary pulse magnet' + (lastOne ? ' urgent' : '')}
            tip={p.ready ? 'Click to take back your Ready.' : lastOne ? HELP.readyNow : HELP.ready} onClick={() => act({ t: 'setReady', ready: !p.ready })}
            label="Ready ✓" activeLabel="Ready · undo" />
        ) : s.phase === 'mil_move' && p.alive ? (
          <MoveButtons s={s} p={p} />
        ) : s.phase === 'setup_resources' && s.hostId === p.id ? (
          <><button onClick={() => act({ t: 'rerollResources' })}>🎲 Re-roll</button><button className="primary magnet" onClick={() => act({ t: 'setReady', ready: true })}>Confirm layout</button></>
        ) : s.phase === 'setup_units' && Object.values(s.unitPool[p.id] ?? {}).some((n) => (n ?? 0) > 0) ? (
          <button className="primary magnet" onClick={() => act({ t: 'autoPlaceUnits' })}>Auto-place the rest</button>
        ) : null}
      </Pebbles>
      <div className="res">
        {resChip('dev', 'Money')}{resChip('grain', 'Grain')}{resChip('iron', 'Iron')}{resChip('oil', 'Oil')}{resChip('uranium', 'Uranium')}
        <span className="reschip stat" data-tip={`Cities: ${HELP.cities}`}><Icon n="city" size={17} /><b><Odo value={cityTotal(s, p.id)} format={compact} /></b></span>
        <span className="reschip stat" data-tip={`Upkeep: ${HELP.upkeep}`}><Icon n="upkeep" size={17} /><b><Odo value={upkeepOf(s, p.id)} format={compact} /></b></span>
      </div>
      <button className="small iconbtn" data-tip="Compare nations: economy, population, science and defence." onClick={() => setPower(true)}><Icon n="rank" /><span className="lbl"> Power</span></button>
      {power && <><PowerPanel s={s} me={p.id} onClose={() => setPower(false)} /><Tutorial id="power" /></>}
      <div className="grow" />
      {negLeft !== null && <span className="negchip" data-tip="Negotiation in progress">🕊 {Math.floor(negLeft / 60)}:{String(negLeft % 60).padStart(2, '0')} <button className="small" aria-label="Vote to end" onClick={() => act({ t: 'endNegotiation' })}>⏹<span className="lbl"> Vote to end</span></button></span>}
      {neg && !neg.endsAt && neg.requestedBy !== p.id && <span className="negchip" data-tip={`${s.players.find((x) => x.id === neg.requestedBy)?.name} wants to negotiate`}>🕊<span className="nm">{s.players.find((x) => x.id === neg.requestedBy)?.name}</span>?
        <button className="small primary" aria-label="Agree" onClick={() => act({ t: 'requestNegotiation' })}>✓<span className="lbl"> Agree</span></button></span>}
      <SettingsButton onHelp={replayTutorial} link={rejoinLink()} />
      <HoldButton className="small leave" tip='Leave to the home screen. The game is saved: continue it any time from "Your games".' onConfirm={leaveRoom}><svg className="ico" viewBox="0 0 16 16" width={15} height={15} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden><path d="M8 1.8v6" /><path d="M4.6 4a5.2 5.2 0 1 0 6.8 0" /></svg><span className="lbl"> Leave</span></HoldButton>
    </div>
  );
}

function Banner({ s, me, placing, aim }: { s: GameState; me: string; placing: UnitType | null; aim: Aim }) {
  const name = (id: string | null) => s.players.find((x) => x.id === id)?.name ?? '';
  // only what this player has to do: who everybody waits for stands in the turn bar
  let text = '';
  if (aim?.kind === 'missile') text = 'Pick a target: highlighted territories hold enemy forces in range. Tap elsewhere to cancel.';
  else if (aim) text = aim.kind === 'nukeMove' ? 'Click an adjacent tile to move the nuke' : `Click a target tile (range ${aim.kind === 'nuke' ? MISSILES[s.nukes[aim.nukeId]?.kind ?? 'SRBM'].range : ICBM_STEP}). Click elsewhere to cancel.`;
  else if (s.phase === 'gameover') text = s.winReason ?? 'Game over';
  else if (s.icbm) text = `☢ ICBM exchange — ${s.icbm.step === 'respond' ? 'responding' : 'steering'}: ${name(s.icbm.order[s.icbm.cursor])}`;
  else if (s.phase === 'setup_resources') text = s.hostId === me ? 'Review the resource layout (G/I/O), then confirm.' : '';
  else if (s.phase === 'setup_capitals') text = s.players.find((x) => x.id === me)?.capitalTile === null ? `Pick your capital: any free territory. Its ${s.stacksToPlace[me]?.[0]} cities go there.` : '';
  else if (s.phase === 'setup_cities') {
    const cur = s.cityPlacementOrder[s.cityPlacementCursor % s.cityPlacementOrder.length];
    text = cur === me ? `Place your next ${s.stacksToPlace[me][0]} cities on any free territory.` : '';
  } else if (s.phase === 'setup_units') text = placing ? `Click your city tile (sea units: adjacent sea) to place ${UNITS[placing].name}.` : 'Choose a unit type in the Command panel, or auto-place.';
  else if (s.phase === 'mil_move') text = s.moveCursor === me && !s.players.find((x) => x.id === me)?.ousted ? 'Your move: select units, click a destination. Extra destinations cost 1 oil.' : '';
  else if (s.phase === 'mil_combat') text = 'Battles are being fought. Check the Command panel.';
  // a hint about the step fades after a few seconds that could really be read, and the ones that come back every turn
  // are shown once; what still needs an answer stays
  const stays = !!aim || !!s.icbm || s.phase === 'gameover';
  const read = useReadFor(text, 3500, stays, s.phase.startsWith('mil'));
  if (!text) return null;
  return <div className={'banner' + (read ? ' gone' : '') + (stays ? '' : ' brief')} aria-hidden={read || undefined}>{text}</div>;
}
/** True once `text` has been in plain sight for `ms`: the clock stands still while a notice, the opening, a battle, a
 * window or a tutorial card covers it. */
function useReadFor(text: string, ms: number, never: boolean, once: boolean) {
  const [done, setDone] = useState('');
  const old = once && !never && done !== text && wasSeen(text);
  useEffect(() => {
    if (!text || never || (once && wasSeen(text))) return;
    setDone('');
    let left = ms;
    const id = setInterval(() => {
      if (document.hidden || document.querySelector('.toastcard, .intro, .story, .bscreen, .modal-back, .tut')) return;
      left -= 250;
      if (left <= 0) { clearInterval(id); if (once) markSeen(text); setDone(text); }
    }, 250);
    return () => clearInterval(id);
  }, [text, ms, never, once]);
  return old || (!never && done === text && text !== '');
}

function PhasePanel({ s, p, placing, setPlacing, setOpenBattle, icbmTargets, setIcbmTargets, setAim }: {
  s: GameState; p: Player; placing: UnitType | null; setPlacing: (u: UnitType | null) => void; setOpenBattle: (id: string) => void;
  icbmTargets: Record<string, number>; setIcbmTargets: (x: Record<string, number>) => void; setAim: (a: Aim) => void;
}) {
  const parts: JSX.Element[] = [], mayAct = p.alive && !p.ousted;
  const goHome = <button className="homebtn" data-notr onClick={leaveRoom}><Icon n="home" size={15} /> {say(HOME)}</button>;
  if (s.phase === 'gameover') parts.push(<div key="go" className="section"><h3>Game over</h3><b>{s.winReason}</b>{s.finale && <button className="primary" data-notr onClick={() => window.dispatchEvent(new Event('annex:finale'))}>🏆 {say(ENDING)}</button>}{goHome}</div>);
  if (!p.alive && s.phase !== 'gameover') parts.push(<div key="dead" className="section"><h3><Icon n="flag" size={14} />Fallen</h3><p style={{ margin: 0 }}>Your remaining units can only defend. The game goes on: watch it from here, or leave and see how it ended from the home screen.</p>{goHome}</div>);
  if (s.phase === 'setup_units') {
    const pool = s.unitPool[p.id] ?? {};
    parts.push(
      <div key="pool" className="section"><h3><Icon n="land" size={14} />Units to place</h3>
        <div className="reserve">{(Object.keys(pool) as UnitType[]).filter((u) => pool[u]).map((u) => (
          <span key={u} className={'chip' + (placing === u ? ' on' : '')} onClick={() => setPlacing(u)}><UnitIcon type={u} size={16} color={p.color} /> {UNITS[u].name} ×{pool[u]}</span>))}</div>
        <button onClick={() => act({ t: 'autoPlaceUnits' })}>Auto-place the rest</button>
      </div>);
  }
  if (s.phase === 'mil_noncombat' && mayAct) {
    const foughtTiles = new Set(s.battles.filter((b) => b.domain !== 'air').map((b) => b.tile));
    const doomed = Object.values(s.units).filter((u) => u.owner === p.id && UNITS[u.type].domain === 'air'
      && !(u.carriedBy && s.units[u.carriedBy]?.type === 'carrier')
      && !(isLand(u.tile) && isFriendlyTile(s, u.tile, p.id) && !(u.fought && foughtTiles.has(u.tile))));
    if (doomed.length) parts.push(<div key="air" className="section" style={{ borderColor: 'var(--danger)' }}><h3>⚠ Aircraft without a landing spot</h3>
      <p style={{ margin: 0, fontSize: 13 }}>These will be lost at the end of the turn unless they land on a friendly land tile or one of your carriers
        {foughtTiles.size ? ' (not the tile they just fought in)' : ''}:</p>
      {doomed.map((u) => <span key={u.id} style={{ fontSize: 13 }}>{UNITS[u.type].name} in {TILES[u.tile].name} · {movesLeft(u)} mp left</span>)}
    </div>);
  }
  if (s.phase === 'econ_upkeep' && mayAct) {
    parts.push(<div key="up" className="section upkeepdue"><h3><Icon n="upkeep" size={14} />Upkeep</h3>
      <p style={{ margin: 0, fontSize: 13 }}>{p.upkeepPaid ? 'Paid.' : `Due: ${upkeepOf(s, p.id)} money (you have ${compact(p.res.dev)}). Select units on the map and disband them until you can pay.`}</p></div>);
  }
  if (s.phase === 'econ_purchase' && mayAct) {
    if (p.capitalGeneral) parts.push(<div key="cap" className="section"><h3><Icon n="flag" size={14} />Capital</h3><button onClick={() => act({ t: 'fixCapital' })}>Re-fix capital on the general's tile</button></div>);
    const ready = recruitTiles(s, p);
    parts.push(<div key="recruit" className="section recruit"><h3><Icon n="people" size={14} />Recruit</h3>
      <RushNote p={p} />
      {ready.length ? <>
        <span style={{ fontSize: 12 }}>You can afford new units. Pick a city tile:</span>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{ready.slice(0, 6).map(({ tile, left }) => (
          <button key={tile} className="small primary pulse" onClick={() => { window.dispatchEvent(new CustomEvent('annex:select', { detail: tile })); }}>{TILES[tile].name} <span style={{ opacity: .7 }}>· {left}</span></button>))}
          {ready.length > 6 && <span className="muted" style={{ fontSize: 12 }}>{`+${ready.length - 6} more city tiles`}</span>}</div>
      </> : <span className="muted" style={{ fontSize: 12 }}>{cheapestUnit(p) ? 'No free placement slots left this turn.' : 'Not enough resources for any unit this turn.'}</span>}
    </div>);
  }
  if (s.phase === 'mil_combat' || s.battles.some((b) => b.stage !== 'done')) {
    parts.push(<div key="bat" className="section"><h3><Icon n="battle" size={14} />Battles</h3>
      {s.battles.length === 0 && <span className="muted">None</span>}
      {s.battles.map((b) => (
        <div key={b.id} className="row" style={{ fontSize: 13 }}>
          <span className="grow">⚔ {TILES[b.tile].name} <span className="muted" data-notr><Icon n={b.domain} size={12} /> {b.result ? say(FOUGHT.won, { a: s.players.find((x) => x.id === b.result!.winner)?.name ?? '' }) : say(FOUGHT[b.stage])}</span></span>
          <button className="small" onClick={() => setOpenBattle(b.id)} title={supportCandidates(s, b, p.id).length ? 'You have artillery or aircraft that can join this battle' : undefined}>{needsMe(s, b, p.id) ? 'Your move' : supportCandidates(s, b, p.id).length ? 'Support?' : 'View'}</button>
        </div>))}
    </div>);
  }
  if (s.icbm) {
    const st = s.icbm;
    const mine = st.order[st.cursor] === p.id && !p.ousted;
    if (st.step === 'respond' && mine) {
      const ready = Object.values(s.nukes).filter((n) => n.owner === p.id && n.kind === 'ICBM' && !n.launched);
      parts.push(<IcbmRespond key="ir" ids={ready.map((n) => n.id)} names={ready.map((n) => TILES[n.tile].name)} />);
    }
    if (st.step !== 'respond' && mine) {
      const flying = st.launched.filter((id) => s.nukes[id]?.owner === p.id);
      parts.push(<div key="im" className="section"><h3><Icon n="missile" size={14} />{`Steer your ICBMs (${st.step === 'move1' ? 'first' : 'second'} ${ICBM_STEP} tiles)`}</h3>
        {flying.map((id) => <div key={id} className="row" style={{ fontSize: 13 }}>
          <span className="grow">☢ over {TILES[s.nukes[id].tile].name} → {icbmTargets[id] !== undefined ? TILES[icbmTargets[id]].name : '(stay)'}</span>
          <button className="small" onClick={() => setAim({ kind: 'icbm', nukeId: id })}>Aim</button></div>)}
        <button className="primary" onClick={async () => { if (await act({ t: 'icbmMove', moves: icbmTargets })) setIcbmTargets({}); }}>Confirm flight</button>
      </div>);
    }
  }
  return <>{parts}</>;
}

function IcbmRespond({ ids, names }: { ids: string[]; names: string[] }) {
  const [pick, setPick] = useState<Set<string>>(new Set());
  return (
    <div className="section"><h3>☢ Respond to the ICBM launch?</h3>
      {ids.map((id, i) => <label key={id} className="row" style={{ fontSize: 13 }}><input type="checkbox" checked={pick.has(id)}
        onChange={() => { const n = new Set(pick); if (n.has(id)) n.delete(id); else n.add(id); setPick(n); }} /> ICBM in {names[i]}</label>)}
      <button className="danger" onClick={() => act({ t: 'icbmRespond', nukeIds: [...pick] })}>{pick.size ? `Launch ${pick.size}` : 'Hold fire'}</button>
    </div>
  );
}

function TilePanel({ s, p, tile, hit, selUnits, setSelUnits, raid, setRaid, setAim, onClose }: {
  s: GameState; p: Player; tile: number; hit: Hit | null; selUnits: Set<string>; setSelUnits: (x: Set<string>) => void;
  raid: RaidTarget | null; setRaid: (r: RaidTarget | null) => void; setAim: (a: Aim) => void; onClose: () => void;
}) {
  const t = TILES[tile];
  const ts = s.tiles[tile];
  const name = (id: string) => s.players.find((x) => x.id === id)?.name ?? id;
  const color = (id: string) => s.players.find((x) => x.id === id)?.color ?? '#888';
  const all = Object.values(s.units).filter((u) => u.tile === tile);
  const TYPE_ORDER = Object.keys(UNITS) as UnitType[];
  const mine = all.filter((u) => u.owner === p.id).sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || movesLeft(b) - movesLeft(a) || a.id.localeCompare(b.id));
  const mineRows = useExit(mine, (u) => u.id, 280, tile);
  // the share slider: keep the mix of the chosen unit types, move only part of each
  const [share, setShare] = useState(100);
  useEffect(() => setShare(100), [tile]);
  const free = (u: Unit) => !(u.carriedBy && mine.some((m) => m.id === u.carriedBy));
  const ofType = (t: UnitType) => mine.filter((u) => u.type === t && free(u));
  const chosenTypes = [...new Set(mine.filter((u) => selUnits.has(u.id)).map((u) => u.type))];
  const applyShare = (pct: number, types: UnitType[]) => {
    const keep = new Set([...selUnits].filter((id) => s.units[id]?.tile !== tile || !types.includes(s.units[id].type)));
    for (const t of types) { const g = ofType(t); const n = Math.max(1, Math.round((g.length * pct) / 100)); g.slice(0, n).forEach((u) => keep.add(u.id)); }
    setSelUnits(keep);
  };
  const toggleType = (t: UnitType) => {
    const g = ofType(t);
    if (g.length && g.every((u) => selUnits.has(u.id))) setSelUnits(new Set([...selUnits].filter((id) => !g.some((u) => u.id === id))));
    else applyShare(share, [t]);
  };
  const others = all.filter((u) => u.owner !== p.id);
  const nukes = Object.values(s.nukes).filter((n) => n.tile === tile);
  const toggle = (id: string) => { const n = new Set(selUnits); if (n.has(id)) n.delete(id); else n.add(id); setSelUnits(n); };
  const selList = [...selUnits].map((id) => s.units[id]).filter(Boolean);
  const myCities = ts.cities[p.id] ?? 0;
  const capHere = s.players.find((x) => x.capitalTile === tile);
  const forecast = useMemo(() => (s.phase !== 'lobby' && coveredBy(s, p.id).has(tile) ? forecastSky(s, tile) : null), [s.weatherNext, s.satellites, s.phase, s.turn, tile]);   // only where my satellites see
  const total = Object.values(ts.cities).reduce((a, b) => a + b, 0);

  const summary = (list: Unit[]) => {
    const m = new Map<string, number>();
    for (const u of list) m.set(`${u.owner}|${u.type}`, (m.get(`${u.owner}|${u.type}`) ?? 0) + 1);
    return [...m.entries()];
  };

  const moving = s.phase === 'mil_move' || s.phase === 'mil_noncombat';
  // what is done here comes first: the facts about the territory go below the orders or the shop
  const factsBelow = moving || (s.phase === 'econ_purchase' && (ts.cities[p.id] ?? 0) > 0);
  const [spread, setSpread] = useState<Set<UnitType>>(new Set());   // unit types shown one by one
  const unitsSection = mine.length > 0 && (
        <div className="section">
          <div className="row"><h3 className="grow">{`Your units (${mine.length})`}</h3>
            <button className="small" onClick={() => setSelUnits(new Set([...selUnits, ...mine.filter((u) => !u.carriedBy || !mine.some((m) => m.id === u.carriedBy)).map((u) => u.id)]))}>Select all</button>
            <button className="small" onClick={() => setSelUnits(new Set([...selUnits].filter((id) => s.units[id]?.tile !== tile)))}>None</button></div>
          {mine.some((u) => UNITS[u.type].domain === 'air' && !(u.carriedBy && s.units[u.carriedBy]?.type === 'carrier')) && (() => {
            const fought = new Set(s.battles.filter((b) => b.domain !== 'air').map((b) => b.tile));
            const air = mine.filter((u) => UNITS[u.type].domain === 'air' && !(u.carriedBy && s.units[u.carriedBy]?.type === 'carrier'));
            const ok = isLand(tile) && isFriendlyTile(s, tile, p.id);
            const lost = air.filter((u) => !ok || (u.fought && fought.has(tile)));
            return lost.length === 0
              ? <div className="landok">🛬 Aircraft here land automatically at the end of the turn (friendly land). No button needed.</div>
              : <div className="landbad">⚠ <span>{`${lost.length} aircraft cannot land here and will be lost at the end of the turn. In the regroup step, move them to your own land (or a carrier).`}</span></div>;
          })()}
          <div className="unitlist">
            {mineRows.map(({ item: u, leaving }, i) => (
              <Fragment key={u.id}>{(i === 0 || mineRows[i - 1].item.type !== u.type) && (() => {
                const g = ofType(u.type), k = g.filter((x) => selUnits.has(x.id)).length, every = mine.filter((x) => x.type === u.type);
                const spent = moving ? every.filter((x) => !x.battle && movesLeft(x) <= 0).length : 0, inBattle = every.filter((x) => x.battle).length;
                return <div className={'unitgroup' + (k === g.length && k ? ' sel' : k ? ' part' : '')} onClick={() => toggleType(u.type)}>
                  <input type="checkbox" readOnly checked={k > 0 && k === g.length} ref={(el) => { if (el) el.indeterminate = k > 0 && k < g.length; }} />
                  <UnitIcon type={u.type} size={18} color={p.color} /><b className="grow">{UNITS[u.type].name}</b>
                  {inBattle > 0 && <small className="muted" data-notr>⚔ {inBattle}</small>}{spent > 0 && <small className="muted"><span data-notr>{spent}</span> {'moved'}</small>}
                  <span className="muted" data-notr>{k ? `${k}/` : ''}{every.length}</span>
                  <button className="small spread" aria-label="Show units one by one" aria-expanded={spread.has(u.type)} onClick={(e) => { e.stopPropagation(); setSpread((cur) => { const n = new Set(cur); if (n.has(u.type)) n.delete(u.type); else n.add(u.type); return n; }); }} data-notr>{spread.has(u.type) ? '▴' : '▾'}</button>
                </div>;
              })()}
              {(spread.has(u.type) || leaving) && <Fold leaving={leaving}><div className={'unitrow sub' + (selUnits.has(u.id) ? ' sel' : '')} onClick={() => toggle(u.id)}>
                <input type="checkbox" readOnly checked={selUnits.has(u.id)} />
                <UnitIcon type={u.type} size={18} color={p.color} />
                <span className="grow">{UNITS[u.type].name}{u.carriedBy ? ` (on ${UNITS[s.units[u.carriedBy]?.type ?? 'transport'].name})` : ''}{u.id === p.capitalGeneral ? ' ★' : ''}<span className="muted" style={{ fontSize: 11 }}>{u.facing !== undefined && UNITS[u.type].domain !== 'air' ? ` · ${compass(u.facing)}` : ''}{u.stance === 'entrenched' ? ' · entrenched' : u.stance === 'mobile' ? ' · mobile' : ''}{digLabel(u)}</span></span>
                <span className="cost">{u.battle ? '⚔' : u.raid ? 'raid' : `${movesLeft(u)} mp`}{u.fought ? ' · fought' : ''}</span>
              </div></Fold>}</Fragment>))}
          </div>
          {selList.length > 0 && <div className="unitacts">
            {chosenTypes.length > 0 && <div className="movshare">
              <span className="muted">{'Move'}</span>
              <input type="range" min={10} max={100} step={10} value={share} onChange={(e) => { const v = +e.target.value; setShare(v); applyShare(v, chosenTypes); }} />
              <b data-notr>{share}%</b>
              <small className="muted sharemix">{chosenTypes.map((t, i) => <span key={t}>{i ? ' · ' : ''}<span>{UNITS[t].name}</span> <span data-notr>{ofType(t).filter((u) => selUnits.has(u.id)).length}/{ofType(t).length}</span></span>)}</small>
            </div>}
            <UnitActions s={s} p={p} tile={tile} sel={selList} raid={raid} setRaid={setRaid} />
          </div>}
          <DeployControls s={s} p={p} tile={tile} sel={selList} />
        </div>
      );

  return (
    <>
      <div className="section tilehead">
        <div className="row"><h3 className="grow" style={{ color: 'var(--text)', textTransform: 'none', fontSize: 15 }}>{t.name}</h3>
          <button className="small" aria-label="Close" onClick={onClose}>✕</button></div>
        <div className="row">
          <span className="muted" style={{ fontSize: 12 }}>{t.kind === 'sea' ? 'sea' : `${SIZE_LABEL[t.size]} · ${Math.max(cityCap(s, tile), total)} ${Math.max(cityCap(s, tile), total) === 1 ? 'city' : 'cities'} max`}{t.desolate ? ' · desolate' : ''}{t.kind === 'land' && <button className="small" style={{ marginLeft: 6 }} onClick={() => window.dispatchEvent(new CustomEvent('annex:terrain', { detail: tile }))}>🗺 Terrain</button>}{t.mountains.length ? <> · <span>{`${t.mountains.length} mountain border${t.mountains.length > 1 ? 's' : ''}`}</span></> : null}</span></div>
        {capHere && <span style={{ fontSize: 13 }}>★ {`Capital of ${capHere.name}`}</span>}
        {forecast && <span style={{ fontSize: 13 }} data-notr>{{ haze: '🌫', overcast: '☁', rain: '🌧', storm: '⛈', fog: '🌫', snow: '🌨' }[forecast]} {say(s.phase.startsWith('econ') ? FORECAST.now : FORECAST.next, { sky: say(FORECAST.sky[forecast]) })}</span>}
        <HoldingsHere s={s} tile={tile} hit={hit} />
        {!factsBelow && <TileInfo s={s} p={p} tile={tile} />}
        {others.length > 0 && <div style={{ fontSize: 13 }}>{summary(others).map(([k, n]) => {
          const [o, type] = k.split('|');
          return <div key={k} className="row" style={{ gap: 6 }}><UnitIcon type={type as UnitType} size={18} color={color(o)} />{n}× {UNITS[type as UnitType].name} <span className="muted">({name(o)})</span></div>;
        })}</div>}
      </div>
      {moving && unitsSection}
      {s.phase === 'econ_purchase' && <><BuildPanel s={s} p={p} tile={tile} total={total} />{unitsSection}</>}
      {factsBelow && <div className="section"><TileInfo s={s} p={p} tile={tile} /></div>}
      {t.kind === 'sea' && <SeaTile s={s} p={p} tile={tile} />}
      <SamAsat s={s} p={p} tile={tile} />
      <ReferendumTile s={s} p={p} tile={tile} />

      {!moving && s.phase !== 'econ_purchase' && unitsSection}

      {s.phase === 'econ_reconstitute' && mine.some((u) => u.type === 'infantry') && Object.keys(ts.cities).some((o) => o !== p.id && ts.cities[o] > 0) && (
        <div className="section"><h3><Icon n="flag" size={14} />Occupation</h3>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>Your infantry annexed 2 enemy cities each this turn. You may also raze one city per infantry.</p>
          <HoldButton tip="Raze one enemy city here." onConfirm={() => act({ t: 'raze', tile })}>Raze a city</HoldButton></div>
      )}
      <TileAirPanel s={s} p={p} tile={tile} />
      <MissilesHere s={s} p={p} tile={tile}>
          {nukes.length > 0 && nukes.map((n) => (
            <div key={n.id} className="row msl-row">
              <span className="grow">☢ {n.kind} · {name(n.owner)}{n.onSub ? ' (on sub)' : ''}{n.launched ? ' · in flight' : ''}</span>
              {n.owner === p.id && !n.launched && (s.phase === 'mil_move' && s.moveCursor === p.id || s.phase === 'mil_noncombat') && !s.icbm && (
                n.kind !== 'ICBM' ? <button className="small danger" disabled={!n.onSub && jammed(s, tile)} data-why="The pulse has knocked out the launchers here" onClick={() => setAim({ kind: 'nuke', nukeId: n.id })}>Fire</button>
                  : <HoldButton ms={1400} tip="Launch this ICBM. Other nations may respond." onConfirm={() => act({ t: 'launchICBMs', nukeIds: [n.id] })}>Launch</HoldButton>)}
              {n.owner === p.id && s.phase === 'mil_noncombat' && !n.onSub && <button className="small" onClick={() => setAim({ kind: 'nukeMove', nukeId: n.id })}>Move</button>}
              {n.owner !== p.id && isLand(tile) && s.phase.startsWith('mil_') && <button className="small" onClick={() => act({ t: 'stealNuke', nukeId: n.id })}>Seize</button>}
            </div>))}
      </MissilesHere>
      <MissileBuy s={s} p={p} tile={tile} />
      <SpaceTilePanel s={s} p={p} tile={tile} />
      {s.phase !== 'lobby' && s.turn > 0 && <PermissionPanel s={s} p={p} tile={tile} />}
    </>
  );
}

function UnitActions({ s, p, tile, sel, raid, setRaid }: { s: GameState; p: Player; tile: number; sel: Unit[]; raid: RaidTarget | null; setRaid: (r: RaidTarget | null) => void }) {
  if (!sel.length) return null;
  const ids = sel.map((u) => u.id);
  const buttons: JSX.Element[] = [];
  if (s.phase.startsWith('econ_')) buttons.push(<HoldButton key="d" tip={`Disband ${ids.length} units.`} onConfirm={() => act({ t: 'disband', unitIds: ids })}>Disband</HoldButton>);
  const myTurn = s.phase === 'mil_move' && s.moveCursor === p.id;
  if (myTurn || s.phase === 'mil_noncombat') {
    const planes = sel.filter((u) => u.type === 'fighter' || u.type === 'bomber');
    const troops = sel.filter((u) => UNITS[u.type].domain === 'land' && !u.carriedBy);
    if (planes.length === 1 && troops.length === 1) buttons.push(<button key="l" className="small" onClick={() => act({ t: 'load', cargo: [troops[0].id], carrier: planes[0].id })}>Load onto {UNITS[planes[0].type].name}</button>);
    const airCargo = sel.filter((u) => u.carriedBy && UNITS[s.units[u.carriedBy]?.type]?.domain === 'air');
    if (airCargo.length) buttons.push(<button key="u" className="small" onClick={() => act({ t: 'unload', cargo: airCargo.map((u) => u.id) })}>Drop troops</button>);
  }
  if (myTurn) {
    if (sel.every((u) => u.type === 'bomber' || u.type === 'fighter') && sel.some((u) => u.type === 'bomber')) {
      buttons.push(<span key="r" className="muted" style={{ fontSize: 12 }}>Bombers: pick an enemy territory, then choose what to strike (cities or a facility).</span>);
    }
    const inf = sel.find((u) => u.type === 'infantry');
    if (inf && s.players.some((x) => x.capitalTile === tile && x.id !== p.id && !x.isIndependent)) buttons.push(<button key="s" className="small danger" onClick={() => act({ t: 'sack', unitId: inf.id })}>Sack capital</button>);
    const gen = sel.find((u) => u.type === 'general');
    if (gen && p.capitalTile === tile && s.movesThisTurn === 0) buttons.push(<button key="g" className="small" onClick={() => { if (confirm('Move your capital onto this general? You may only move the general this turn.')) act({ t: 'capitalToGeneral', generalId: gen.id }); }}>Capital → general</button>);
  }
  if ((myTurn || s.phase === 'mil_noncombat') && !raid) buttons.push(<span key="h" className="muted" style={{ fontSize: 12 }}>Click a green (move) or red (attack) tile.</span>);
  return <div className="row">{buttons}</div>;
}

/** Unit types the player can pay for right now (land/air built on land tiles). */
function cheapestUnit(p: Player) {
  return UNIT_ORDER.some((u) => UNITS[u].domain !== 'sea' && (u !== 'sam' || p.tech?.sam) && canAfford(UNITS[u].cost, p.res));
}
/** Own uncontested city tiles with free placement slots, when some unit is affordable. */
function recruitTiles(s: GameState, p: Player) {
  if (!cheapestUnit(p)) return [];
  const out: { tile: number; left: number }[] = [];
  s.tiles.forEach((ts, tile) => {
    const mine = ts.cities[p.id] ?? 0;
    if (!mine || Object.values(ts.cities).filter((n) => n > 0).length > 1) return;
    const left = mine - ts.placedThisTurn;
    if (left > 0) out.push({ tile, left });
  });
  return out.sort((a, b) => b.left - a.left);
}

const SOURCES = ['grain', 'iron', 'oil'] as const;

/** Lowered command panel: just the chosen tile's owner, output and forces. */
function MiniTile({ s, tile, hit, onOpen }: { s: GameState; p: Player; tile: number | null; hit: (Hit & { tile: number }) | null; onOpen: () => void }) {
  if (tile === null) return <div className="minitile muted" onClick={onOpen}><span>{PHASE_LABEL[s.phase]}</span><span>Tap a territory to see its resources and forces.</span></div>;
  const t = TILES[tile], ts = s.tiles[tile];
  const pl = (o: string) => s.players.find((x) => x.id === o);
  const cities = Object.entries(ts.cities).filter(([, n]) => n > 0);
  const out = t.kind === 'land' ? SOURCES.map((k) => [k, tileYield(t.deposit, t.richness, ts.sources[k], k)] as const).filter(([, n]) => n > 0) : [];
  const forces = new Map<string, number>();
  for (const u of Object.values(s.units)) if (u.tile === tile && !u.carriedBy) forces.set(`${u.owner}|${u.type}`, (forces.get(`${u.owner}|${u.type}`) ?? 0) + 1);
  return (
    <div className="minitile">
      <div className="row" style={{ gap: 8 }}><b className="grow">{t.name}</b>
        {t.kind === 'sea' && <span className="muted">sea</span>}</div>
      <HoldingsHere s={s} tile={tile} hit={hit?.tile === tile ? hit : null} />
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        {out.map(([k, n]) => <span key={k} className="row" style={{ gap: 3 }}><Icon n={k} size={14} /><b>+{n}</b></span>)}
        {cities.length > 0 && <span className="row" style={{ gap: 3 }}><Icon n="dev" size={14} /><b>+{2 * cities.reduce((a, [, n]) => a + n, 0)}</b></span>}
        {forces.size === 0 ? <span className="muted">No forces seen</span>
          : [...forces.entries()].map(([k, n]) => { const [o, type] = k.split('|'); return <span key={k} className="row" style={{ gap: 2 }} data-tip={`${pl(o)?.name}: ${UNITS[type as UnitType].name}`}><UnitIcon type={type as UnitType} size={16} color={pl(o)?.color ?? '#999'} />{n}</span>; })}
      </div>
    </div>
  );
}
const DEPOSIT_NAME = { grain: 'Fertile farmland', iron: 'Iron ore', oil: 'Oil field' } as const;

function TileInfo({ s, p, tile }: { s: GameState; p: Player; tile: number }) {
  const t = TILES[tile], ts = s.tiles[tile];
  if (t.kind === 'sea') return <div className="tileinfo"><span className="muted">Open sea · no resources. Ships are built here from a neighbouring city tile.</span></div>;
  const share = outputShare(s, tile);
  const myCities = ts.cities[p.id] ?? 0;
  const owners = Object.values(ts.cities).filter((n) => n > 0).length;
  const has = SOURCES.filter((k) => tileYield(t.deposit, t.richness, ts.sources[k], k) > 0);
  const collect = myCities === 0 ? 'Build or capture a city here to collect.' : owners > 1 ? 'Contested: nobody collects while rival cities share the tile.' : 'You collect this every turn.';
  const k = t.deposit, max = k ? maxWells(k, t.richness, k) : 0, built = k ? ts.sources[k] : 0;
  const next = k && built < max ? wellCost(built + 1) : null;
  const canBuild = !!next && s.phase === 'econ_purchase' && myCities > 0 && owners === 1 && withinCapitalReach(s, p, tile)
    && ts.placedThisTurn < myCities;
  const wellName = k === 'oil' ? 'oil well' : k === 'iron' ? 'iron mine' : 'farmland';
  return (
    <div className="tileinfo">
      <BlastNote s={s} tile={tile} />
      <CityValue s={s} me={p.id} tile={tile} />
      <ControlNote s={s} tile={tile} />
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <span className="muted">Terrain</span>
        {t.deposit ? <b className="row" style={{ gap: 3 }}><Icon n={t.deposit} size={14} />{DEPOSIT_NAME[t.deposit]} <span style={{ color: 'var(--accent)' }}>{'★'.repeat(t.richness ?? 1)}</span><span className="muted">{'☆'.repeat(3 - (t.richness ?? 1))}</span></b> : <b>Plain land</b>}
        {t.desolate && <span className="muted">· desolate</span>}
        {t.mountains.length > 0 && <span className="muted">· <span>{`${t.mountains.length} mountain border${t.mountains.length > 1 ? 's' : ''}`}</span></span>}
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="muted">Produces</span>
        {has.length ? has.map((k) => <span key={k} className="row" style={{ gap: 3 }}><Icon n={k} size={14} /><b>+{tileYield(t.deposit, t.richness, ts.sources[k], k) * share}</b></span>)
          : <span>nothing yet</span>}
        <span className="row" style={{ gap: 3 }}><Icon n="dev" size={14} /><b>+{2 * share}</b><span className="muted">per city</span></span>
        {ts.enrichment > 0 && <span className="row" style={{ gap: 3 }}><Icon n="uranium" size={14} /><b>+{ts.enrichment * share}</b></span>}
      </div>
      <span className="muted" style={{ fontSize: 12 }}>{has.length || ts.enrichment ? collect : 'No natural resources on this tile.'}</span>
      {k && max > 0 && (
        <div className="wells">
          <span className="row" style={{ gap: 4 }}><Icon n={k} size={13} />{`${wellName}s`} <b>{built}/{max}</b>
            <span className="muted">{`· each adds +${sourceYield(k, t.richness, k)}/turn`}</span></span>
          {next && (canBuild
            ? <div className="row" style={{ gap: 6 }}>
                <button className={'small' + (canAfford(next, p.res) ? ' primary pulse' : ' cantpay')} onClick={() => act({ t: 'buildWell', tile, source: k })} data-notr>{say(BUILD_SOURCE[k])}</button>
                <Cost c={next} have={p.res} /></div>
            : <span className="muted" style={{ fontSize: 12 }}>{myCities === 0 ? 'Hold a city here to invest.' : owners > 1 ? 'Contested tile.' : s.phase !== 'econ_purchase' ? 'Invest during the purchasing step.' : 'No placement slot left on this tile this turn.'} Next: <Cost c={next} have={p.res} /></span>)}
          {!next && <span className="muted" style={{ fontSize: 12 }}>Fully developed.</span>}
        </div>)}
    </div>
  );
}

const BUY: M = ['Buy', '구매', 'Купить', '购买'];
/** The shelves of the shop: units by land, sea and air, then buildings. */
const shelf = (item: BuyItem) => UNITS[item as UnitType]?.domain ?? 'works';
const INFRA: Record<'buy' | 'full' | 'done', M> = {
  buy: ['Infrastructure {l} (cities +{n})', '기반시설 {l}단계 (도시 +{n})', 'Инфраструктура {l} (города +{n})', '基础设施 {l} 级（城市 +{n}）'],
  full: ['No room for another city ({n}/{n}). Raise the infrastructure to make room.', '도시가 가득 찼어요({n}/{n}). 기반시설을 올리면 더 지을 수 있어요.', 'Места для городов нет ({n}/{n}). Развивайте инфраструктуру, и оно появится.', '城市已满（{n}/{n}）。提升基础设施即可继续建造。'],
  done: ['No room for another city ({n}/{n}), and the infrastructure is complete.', '도시가 가득 찼고({n}/{n}) 기반시설도 최고 단계예요.', 'Места для городов нет ({n}/{n}), инфраструктура развита полностью.', '城市已满（{n}/{n}），基础设施也已达最高级。'],
};
const WORKS: Partial<Record<BuyItem, IconName>> = { city: 'city', infra: 'infra', bunker: 'shield', airbase: 'air', radar: 'airdef', enrichment: 'uranium', cultural: 'art' };
function BuildPanel({ s, p, tile, total }: { s: GameState; p: Player; tile: number; total: number }) {
  const t = TILES[tile];
  const mine = s.tiles[tile].cities[p.id] ?? 0;
  const contested = Object.keys(s.tiles[tile].cities).filter((o) => s.tiles[tile].cities[o] > 0).length > 1;
  const room = cityCap(s, tile), level = s.tiles[tile].infra ?? 0;
  const items: { item: BuyItem; label: string; cost: Partial<Record<string, number>>; via?: number }[] = [];
  if (isLand(tile) && mine > 0 && !contested) {
    for (const u of UNIT_ORDER) if (UNITS[u].domain !== 'sea' && (u !== 'sam' || p.tech?.sam)) items.push({ item: u, label: u === 'sam' ? say(SAM_LABEL[p.tech?.sam ?? 1]) : UNITS[u].name, cost: UNITS[u].cost });
    if (total < room) items.push({ item: 'city', label: `City (#${total + 1})`, cost: cityCost(total) });
    if (level < INFRA_MAX) items.push({ item: 'infra', label: say(INFRA.buy, { l: level + 1, n: infraRoom(t.desolate) }), cost: INFRA_COSTS[level] });
    items.push({ item: 'bunker', label: 'Bunker', cost: BUNKER_COST });
    items.push({ item: 'airbase', label: 'Airbase (interceptors scramble from here)', cost: AIRBASE_COST });
    if (p.tech?.radar) items.push({ item: 'radar', label: 'Radar site (aim it afterwards)', cost: RADAR_COST });
    if (p.hasEnrichTech) items.push({ item: 'enrichment', label: 'Enrichment center', cost: ENRICHMENT_COST });
    if (canBuildCultural(s, p, tile)) items.push({ item: 'cultural', label: say(BUY_HALL, { x: hallName(hallsAt(tile, (s.tiles[tile].cultural?.[p.id] ?? 0) + 1).at(-1)!) }), cost: CULTURAL_COST });
  }
  if (isSea(tile)) {
    const via = t.neighbors.find((n) => (s.tiles[n].cities[p.id] ?? 0) > 0);
    if (via !== undefined) {
      for (const u of UNIT_ORDER) if (UNITS[u].domain === 'sea') items.push({ item: u, label: UNITS[u].name + (has(p, 'aegis') && AEGIS_HULLS.includes(u) ? ' (Aegis)' : ''), cost: unitCost(p, u), via });
    }
  }
  if (isLand(tile) && total === 0) {
    const via = t.neighbors.find((n) => (s.tiles[n].cities[p.id] ?? 0) > 0);
    const holding = Object.values(s.units).some((u) => u.tile === tile && u.owner === p.id && UNITS[u.type].domain === 'land' && !u.carriedBy)
      && !unfriendlyOwners(s, tile, p.id, true).length;
    if (via !== undefined) items.push({ item: 'city', label: 'Found a city here', cost: cityCost(0), via });
    else if (holding) items.push({ item: 'city', label: 'Found a city (your troops hold this land)', cost: cityCost(0) });
  }
  const independents = s.players.filter((x) => x.isIndependent && x.alive);
  if (!items.length) {
    const why = isSea(tile)
      ? 'Ships are built in a sea next to one of your city territories. None of your cities touch this sea: pick a sea beside your coast, then sail the ship here.'
      : mine === 0 && total > 0 ? 'Foreign cities stand here. Keep infantry on this land: at the start of each turn every infantry annexes 2 of them (enemy units must be gone).'
      : mine === 0 ? 'You have no city here. To found one, move land units onto this territory (or hold a city next to it), then buy a city in the purchasing step.'
      : contested ? 'Another nation also has cities here (contested), so nothing can be built. Pick a territory where only you have cities.'
      : 'Nothing can be built here right now.';
    return <div className="section"><h3><Icon n="build" size={14} />Build</h3><span className="muted" style={{ fontSize: 13 }}>{why}</span></div>;
  }
  const viaTile = items[0].via ?? tile;
  // a new city brings people: national population grows by pop / (cities + 3) at the next turn's census
  const newPeople = p.soc ? p.soc.pop / (cityTotal(s, p.id) + 3) : null;
  const beachhead = mine === 0 && items.length === 1 && items[0].item === 'city' && items[0].via === undefined;
  const slotsLeft = beachhead ? 1 - s.tiles[tile].placedThisTurn : (s.tiles[viaTile].cities[p.id] ?? 0) - s.tiles[viaTile].placedThisTurn;
  return (
    <div className="section">
      <h3><Icon n="build" size={14} />Build here <span className="muted" style={{ textTransform: 'none' }} data-tip={HELP.placed}>{`· ${s.tiles[viaTile].placedThisTurn}/${s.tiles[viaTile].cities[p.id] ?? 0} placed`}</span></h3>
      <button className="small ug-open" onClick={() => openUnitGuide()} data-notr><Icon n="book" size={13} /> {say(UG.title)}</button>
      <div className="buildgrid">
        {items.map((it, i) => (
          <div key={i} className="shopitem">
            {items.length > 3 && (i === 0 || shelf(items[i - 1].item) !== shelf(it.item)) && <><DomainTag d={shelf(it.item)} />{!UNITS[it.item as UnitType] && mine > 0 && total >= room && <small className="shopnote" data-notr>{say(level < INFRA_MAX ? INFRA.full : INFRA.done, { n: room })}</small>}</>}
            <span className="row" style={{ gap: 6 }}>{UNITS[it.item as UnitType] ? <button className="linkish ug-link" onClick={() => openUnitGuide(it.item as UnitType)}><UnitIcon type={it.item as UnitType} size={18} color={p.color} /><span>{it.label}</span></button> : <span className="iconline"><Icon n={WORKS[it.item] ?? 'build'} size={16} />{it.label}</span>} <Cost c={it.cost} have={p.res} />{UNITS[it.item as UnitType] && <small className="muted upk" data-tip="Upkeep: money paid every turn to keep this unit"><Icon n="upkeep" size={12} />{money(UNITS[it.item as UnitType].upkeep * priceOf(p))}</small>}{it.item === 'city' && newPeople !== null && <small className="popgain" data-tip="A new city brings people: your population grows by this much at the next turn"><Icon n="people" size={12} /><span data-notr>+{newPeople >= 1 ? newPeople.toFixed(1) : newPeople.toFixed(2)}M</span></small>}</span>
            <button className={'small' + (!canAfford(it.cost, p.res) ? ' cantpay' : (UNITS[it.item as UnitType] || (it.item === 'infra' && total >= room)) && slotsLeft > 0 ? ' primary pulse' : '')} data-tip={canAfford(it.cost, p.res) ? undefined : 'Not enough resources — the missing ones are marked red'} onClick={() => act({ t: 'buy', item: it.item, tile, via: it.via })} data-notr>{say(BUY)}</button>
          </div>))}
      </div>
      {independents.length > 0 && isLand(tile) && mine > 0 && (
        <details style={{ fontSize: 12 }}><summary className="muted">Gift units to an independent nation</summary>
          {independents.map((ind) => (
            <div key={ind.id} className="row" style={{ marginTop: 4 }}>{ind.name} ({ind.allegiance?.[p.id]})
              {(['infantry', 'tank', 'artillery', 'mech'] as UnitType[]).map((u) => <button key={u} className="small" onClick={() => act({ t: 'buy', item: u, tile, via: tile, forIndependent: ind.id })}>{UNITS[u].name}</button>)}
            </div>))}
        </details>
      )}
    </div>
  );
}

function PermissionPanel({ s, p, tile }: { s: GameState; p: Player; tile: number }) {
  const others = s.players.filter((x) => !x.isIndependent && x.id !== p.id);
  const present = (s.tiles[tile].cities[p.id] ?? 0) > 0 || Object.values(s.units).some((u) => u.tile === tile && u.owner === p.id);
  if (!present || !others.length) return null;
  return (
    <details className="section" style={{ fontSize: 13 }}>
      <summary className="muted">Friendly access to this tile</summary>
      {others.map((o) => {
        const has = s.permissions[p.id]?.[o.id]?.includes(tile);
        return <label key={o.id} className="row"><input type="checkbox" checked={!!has} onChange={() => act({ t: 'grantPermission', to: o.id, tile, grant: !has })} />{o.name} may treat it as friendly</label>;
      })}
    </details>
  );
}

function NationPanel({ s, p }: { s: GameState; p: Player }) {
  const cap = capitalLocation(s, p);
  return (
    <>
      <div className="section"><h3><span className="swatch" style={{ background: p.color }} /><span className={p.founder ? 'foundername' : ''}>{p.name}</span><NameBadges p={p} size={20} full /></h3>
        <span className="iconline"><Icon n="flag" /> Capital: {cap !== null ? TILES[cap].name : '—'}{p.capitalGeneral ? ' (floating on a general)' : ''}</span>
        {(() => { const b = upkeepBill(s, p.id); return <span className="iconline" data-tip={HELP.upkeep}><Icon n="upkeep" /> {'Upkeep next turn'}: <b data-notr>{b.dev}</b> <Icon n="dev" size={13} />
          {b.fuel > 0 && <span data-tip="Fuel the units burn each turn, taken from your oil. What you lack is imported at the world oil price and paid in money."> · ⛽ <b data-notr>{b.fuel}</b> <Icon n="oil" size={13} /> {'fuel'}{b.short > 0 && <span className="warnv"> ({'Fuel short'} <span data-notr>{b.short}</span>, {'imported for'} <span data-notr>{b.importDev}</span>)</span>}</span>}</span>; })()}
        {(p.warDebt ?? 0) > 0 && <span className="iconline" style={{ color: '#ffb4a2' }}>{`${p.warDebt} money owed for combat supplies: taken from next turn's income.`}</span>}
        {p.lastWarCost && <span className="iconline muted" style={{ fontSize: 12 }} data-tip="Units that fought (battles, raids, interceptions) use up ammunition, fuel and rations, charged at the end of the turn. Missing resources are paid in money (2 each).">{`Last turn's fighting (${p.lastWarCost.units} units): ${(['grain', 'iron', 'oil'] as const).filter((k) => p.lastWarCost![k]).map((k) => `${p.lastWarCost![k]} ${k}`).join(', ')}${p.lastWarCost.dev ? ` + ${p.lastWarCost.dev} money` : ''}`}</span>}
        {p.pendingDevLoss > 0 && <span className="iconline" style={{ color: '#ff8a80' }}><Icon n="missile" /> Bombing will cost {p.pendingDevLoss} money next turn</span>}
      </div>
      <StatePanel s={s} p={p} />
      <SocietyPanel s={s} p={p} />
      <LeaderPanel s={s} p={p} />
      <PathPanel s={s} p={p} />
      <VictoryPanel s={s} p={p} />
      <HoldingsPanel s={s} p={p} />
      <Arts s={s} p={p} buying={s.phase === 'econ_purchase'} />
    </>
  );
}

/** Intel tab: the other nations at a glance, their path, cities and the forces we can see. The Nation tab is about one's own country only. */
function NationsList({ s, p }: { s: GameState; p: Player }) {
  return (
    <>
      <div className="section"><h3><Icon n="city" size={14} />Cities and forces</h3>
        {s.players.filter((x) => x.id !== p.id).map((x) => (
          <div key={x.id} className="row" style={{ fontSize: 13 }}>
            <span className="swatch" style={{ background: x.color }} />
            <span className="grow">{x.name}{x.isBot ? ` (AI · ${styleLabel(x.botStyle)})` : ''}{x.isIndependent ? ` (independent: ${x.allegiance?.[p.id] ?? '?'})` : ''}{!x.alive ? ' ☠' : ''}{!x.connected && !x.isIndependent ? ' · offline' : ''}{x.path && <small className="muted"> · {PATHS[x.path].name}</small>}</span>
            <span className="cost"><span className="costpart" data-tip="Cities"><Icon n="city" size={13} />{cityTotal(s, x.id)}</span><span className="costpart" data-tip="Units of theirs you can see"><Icon n="land" size={13} />≥{Object.values(s.units).filter((u) => u.owner === x.id).length}</span></span>
          </div>))}
      </div>
    </>
  );
}

/** Military tab: deployment, air defence, air and sea control, space and nuclear programmes. */
function MilitaryPanel({ s, p }: { s: GameState; p: Player }) {
  return (
    <>
      <OwnForces s={s} p={p} />
      <div className="section"><h3><Icon n="move" size={14} />Deployment</h3><AutoDeployButton s={s} p={p} />
        <div className="ctl-links"><small className="muted">🗺 {'On the map'}</small>
          <button className="linkish" onClick={() => window.dispatchEvent(new CustomEvent('annex:mapmode', { detail: 'air' }))}><Icon n="air" size={13} /> {'Air control'}</button>
          <button className="linkish" onClick={() => window.dispatchEvent(new CustomEvent('annex:mapmode', { detail: 'sea' }))}><Icon n="sea" size={13} /> {'Sea control'}</button></div>
      </div>
      <MobilisePanel s={s} p={p} />
      <AirDefensePanel s={s} p={p} />
      <MissileArsenal s={s} p={p} />
      <SpaceSection s={s} p={p} />
    </>
  );
}

/** What we have under arms, by land, sea and air; a unit opens its page in the unit guide. */
function OwnForces({ s, p }: { s: GameState; p: Player }) {
  const count = new Map<UnitType, number>();
  for (const x of Object.values(s.units)) if (x.owner === p.id) count.set(x.type, (count.get(x.type) ?? 0) + 1);
  return (
    <div className="section forces"><h3><Icon n="shield" size={14} />Units</h3>
      {DOMAINS.map((d) => { const own = UNIT_ORDER.filter((u) => UNITS[u].domain === d && count.has(u)); return own.length > 0 && (
        <div key={d} className={'force-row ' + d} data-notr>
          <DomainTag d={d} n={own.reduce((a, u) => a + count.get(u)!, 0)} />
          <div>{own.map((u) => <button key={u} className="force" onClick={() => openUnitGuide(u)}><UnitIcon type={u} size={22} color={p.color} /><span>{tr(UNITS[u].name)}</span><b>{count.get(u)}</b></button>)}</div>
        </div>); })}
      <button className="small ug-open" onClick={() => openUnitGuide()} data-notr><Icon n="book" size={13} /> {say(UG.title)}</button>
    </div>
  );
}

const TRADED = ['dev', 'grain', 'iron', 'oil', 'uranium'] as const;
function TradePanel({ s, p, sel, selUnits }: { s: GameState; p: Player; sel: number | null; selUnits: Set<string> }) {
  const others = s.players.filter((x) => !x.isIndependent && x.alive && x.id !== p.id);
  const [to, setTo] = useState(others[0]?.id ?? '');
  const empty = { dev: 0, grain: 0, iron: 0, oil: 0, uranium: 0 };
  const [give, setGive] = useState({ ...empty });
  const [take, setTake] = useState({ ...empty });
  const [giveCities, setGiveCities] = useState(0);
  const [withUnits, setWithUnits] = useState(false);
  const name = (id: string) => s.players.find((x) => x.id === id)?.name ?? id;
  const open = s.phase.startsWith('econ_');
  const offers = useExit(s.trades, (x) => x.id);
  const fmt = (b: GameState['trades'][number]['give']) => {
    const res = TRADED.filter((k) => b.res[k]);
    return <span className="tradeitems">
      {res.map((k) => <span key={k} className="iconline" data-notr><Icon n={k} />{compact(b.res[k]!)}</span>)}
      {b.units.length > 0 && <span>{`${b.units.length} units`}</span>}
      {b.cities.map((c) => <span key={c.tile}>{`${c.count} cities in ${TILES[c.tile].name}`}</span>)}
      {!res.length && !b.units.length && !b.cities.length && <span>nothing</span>}
    </span>;
  };
  const send = async () => {
    const strip = (o: typeof give) => Object.fromEntries(Object.entries(o).filter(([, v]) => v > 0));
    const ok = await act({
      t: 'proposeTrade', to,
      give: { res: strip(give), units: withUnits ? [...selUnits] : [], cities: giveCities && sel !== null ? [{ tile: sel, count: giveCities }] : [] },
      take: { res: strip(take), units: [], cities: [] },
    });
    if (ok) { setGive({ ...empty }); setTake({ ...empty }); setGiveCities(0); setWithUnits(false); }
  };
  return (
    <>
      {offers.length > 0 && <div className="section"><h3><Icon n="trade" size={14} />Offers</h3>
        {offers.map(({ item: t, leaving }) => (
          <Fold key={t.id} leaving={leaving}><div className="col" style={{ fontSize: 13, gap: 4 }}>
            <span className="offer"><span data-notr>{name(t.from)}</span>{fmt(t.give)}<i aria-hidden>⇄</i><span data-notr>{name(t.to)}</span>{fmt(t.take)}</span>
            <div className="row">{t.to === p.id ? <><button className="small primary" onClick={() => act({ t: 'respondTrade', tradeId: t.id, accept: true })}>Accept</button>
              <button className="small" onClick={() => act({ t: 'respondTrade', tradeId: t.id, accept: false })}>Decline</button></>
              : <button className="small" onClick={() => act({ t: 'cancelTrade', tradeId: t.id })}>Withdraw</button>}</div>
          </div></Fold>))}
      </div>}
      <div className="section"><h3><Icon n="trade" size={14} />New offer</h3>
        {!open && <StepNote phase="econ_purchase">Trading opens during the economic phase.</StepNote>}
        <select value={to} onChange={(e) => setTo(e.target.value)}>{others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        {(() => { const o = s.players.find((x) => x.id === to); return o ? <span className="muted iconline theyhold">They hold: {TRADED.map((k) => <span key={k} className="iconline"><Icon n={k} />{compact(o.res[k])}</span>)}</span> : null; })()}
        <div className="buildgrid">
          <b style={{ fontSize: 12 }}>You give</b><span />
          {TRADED.map((k) => <div key={k} style={{ display: 'contents' }}><span className="iconline"><Icon n={k} />{k === 'dev' ? 'money' : k}</span>
            <NumInput min={0} decimals={k === 'dev' ? 1 : 0} value={give[k]} onChange={(n) => setGive({ ...give, [k]: n })} /></div>)}
          {sel !== null && (s.tiles[sel].cities[p.id] ?? 0) > 0 && <><span>cities in {TILES[sel].name}</span>
            <NumInput min={0} max={s.tiles[sel].cities[p.id]} decimals={0} value={giveCities} onChange={setGiveCities} /></>}
          {selUnits.size > 0 && <><span>{`${selUnits.size} selected units`}</span><input type="checkbox" checked={withUnits} onChange={(e) => setWithUnits(e.target.checked)} /></>}
          <b style={{ fontSize: 12 }}>You receive</b><span />
          {TRADED.map((k) => <div key={k + 't'} style={{ display: 'contents' }}><span className="iconline"><Icon n={k} />{k === 'dev' ? 'money' : k}</span>
            <NumInput min={0} decimals={k === 'dev' ? 1 : 0} value={take[k]} onChange={(n) => setTake({ ...take, [k]: n })} /></div>)}
        </div>
        {(() => {
          const ai = s.players.find((x) => x.id === to && x.isBot);
          const strip = (o: typeof give) => Object.fromEntries(Object.entries(o).filter(([, v]) => v > 0));
          const draft = { id: 'draft', from: p.id, to, give: { res: strip(give), units: withUnits ? [...selUnits] : [], cities: giveCities && sel !== null ? [{ tile: sel, count: giveCities }] : [] }, take: { res: strip(take), units: [], cities: [] } };
          const empty = !Object.keys(draft.give.res).length && !draft.give.units.length && !draft.give.cities.length && !Object.keys(draft.take.res).length;
          if (!ai || empty) return null;
          const v = explainTrade(s, ai, draft);
          return (
            <div className={'tradeodds ' + (v.accept ? 'yes' : 'no')}>
              <b>{v.accept ? '✓ ' + ai.name + ' would likely accept' : '✗ ' + ai.name + ' would likely refuse'}</b>
              {v.reasons.map((r, i) => <span key={i}>{r}</span>)}
            </div>
          );
        })()}
        <button className="primary" disabled={!open || !to} data-why={why([!to, 'Choose a destination first'])} onClick={send}>Send offer</button>
        {(() => { const o = s.players.find((x) => x.id === to); return o && (give.dev > 0 || take.dev > 0) ? <small className="muted">{give.dev > 0 && <span>{`Your ${give.dev} is worth ${Math.round(give.dev * fx(p, o) * 10) / 10} in their money.`} </span>}{take.dev > 0 && <span>{`Their ${take.dev} is worth ${Math.round(take.dev * fx(o, p) * 10) / 10} in your money.`}</span>}</small> : null; })()}
        <details className="more"><summary>How AI nations judge trades</summary>
          <ul className="tradehelp">
            <li>Money counts at the exchange rate, and a little more when their treasury runs dry.</li>
            <li>Each resource is worth 1 to them, up to 2 when they hold less than 20 of it. Uranium is worth 3, units twice their strength, a city 6.</li>
            <li>Neutral states accept small losses (up to 25%). Opportunists want an even deal. Merchants want 10% profit, expansionists 30%.</li>
            <li>Dictatorships swing with their mood: generous when cordial, demanding (50% profit) when hostile.</li>
            <li>Nobody trades with a nation they are about to attack or that attacked them in the last 3 turns, except neutral states. Making peace in chat lifts this.</li>
            <li>They must actually own what you ask for.</li>
          </ul>
        </details>
      </div>
      <TradeBalance s={s} p={p} />
      <SeaLanes s={s} p={p} />
    </>
  );
}

function ChatPanel({ s, me }: { s: GameState; me: string }) {
  const [text, setText] = useState('');
  const [to, setTo] = useState<string>('all');
  const name = (id: string) => (id === 'system' ? '' : s.players.find((x) => x.id === id)?.name ?? id);
  const color = (id: string) => s.players.find((x) => x.id === id)?.color ?? 'var(--muted)';
  const send = () => { if (!text.trim()) return; act({ t: 'chat', text, to: to === 'all' ? null : [to] }); setText(''); };
  return (
    <div className="chat">
      <div className="msgs">
        {s.chat.map((m) => (
          <div key={m.id} className={'msg' + (m.from === 'system' ? ' sys' : '') + (m.to ? ' priv' : '')}>
            {m.from !== 'system' && <b style={{ color: color(m.from) }}>{name(m.from)}{m.to ? ` → ${m.to.filter((x) => x !== m.from).map(name).join(', ')}` : ''}: </b>}{m.text}
            {m.from !== 'system' && <PersonButton s={s} me={me} id={m.from} messageId={m.id} />}
          </div>))}
      </div>
      <BlockedList s={s} />
      <div className="row">
        <select value={to} onChange={(e) => setTo(e.target.value)} style={{ maxWidth: 110 }}>
          <option value="all">Everyone</option>
          {s.players.filter((x) => !x.isIndependent && x.id !== me).map((x) => <option key={x.id} value={x.id}>@{x.name}</option>)}
        </select>
        <input className="grow" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send(); }} placeholder="Message…" />
        <button onClick={send}>Send</button>
      </div>
    </div>
  );
}

void hexDistance; void validUnitPlacement;
