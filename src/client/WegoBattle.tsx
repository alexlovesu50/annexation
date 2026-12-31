// Realism v2 M6: WEGO battle screen. Plan orders on the real terrain, press Ready, then watch the round play out.
import { feel, handOf, touchOfEvent } from './haptic';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { KEPT } from './revive';
import * as THREE from 'three';
import { generateBattlefield } from '../shared/battlefield';
import { UNITS } from '../shared/data';
import { facesOf, folkOf } from '../shared/people';
import type { Battle, GameState, Unit } from '../shared/types';
import { MAX_ROUNDS, STEPS, active, bearing, stat, wayOf, type Order, type WBattle, type WEvent, type WSide, type WUnit } from '../shared/wego/sim';
import { battleConditions, SKY_LABEL, type Conditions } from '../shared/wego/conditions';
import { frameOf } from '../shared/wego/view';
import { createFieldScene } from './fieldScene';
import { TERRAIN, TERRAIN_TIP, TerrainKey } from './TerrainKey';
import { buildUnit, UNIT_LENGTH } from './globe/models';
import { setDown } from './lie';
import { afloat } from './waves';
import { Rig } from './globe/rig';
import { aimOf, loft } from './laying';
import { loadUnitModels } from './globe/assets';
import { built } from './globe/ready';
import { Crew } from './soldiers/crew';
import { driveOf } from './soldiers/field';
import { gearOf } from './globe/gear';
import { fatLine } from './globe/borders';
import { drapedLight } from './globe/marks';
import { fieldFx } from './fieldFx';
import { ReadyBox, useClock, useDraft } from './battlePlan';
import { missile } from './globe/missiles';
import { PALE, SPRAY, Vapour } from './globe/vapour';
import { act } from './net';
import { HELP } from './help';
import { REINFORCE_MAX, SUPPORT_MAX, WEGO_WATCH_S, commandSide, loadTo, reinforceCandidates, supportCandidates } from '../shared/engine/battle';
import { TILES } from '../shared/map';
import { Icon } from './ui-icons';
import { UnitIcon } from './icons';
import { t, t as translate } from './i18n';
import { say, type M } from './guide/say';
import { T as UG } from './UnitGuide';
import { BLAST_R, CRUISE, MINE } from '../shared/wego/stats';
import { FilmBar, type FilmCtl } from './FilmView';
import { ArmButtons, armHint, hasArm, Magazines, type ArmMode } from './seaArms';
import { seaFx } from './seaFx';

type Mode = null | 'move' | 'fast' | 'careful' | 'assault' | 'overwatch' | 'fire' | 'smoke' | ArmMode;
export const PLAY_S = WEGO_WATCH_S - 1;       // seconds of playback for one 15-minute round
const isArm = (m: Mode): m is ArmMode => m === 'salvo' || m === 'cruise' || m === 'mine';
const MODE_HELP: Record<Exclude<Mode, null | ArmMode>, string> = {
  move: 'Click the ground to move there', fast: 'Click the ground: fast move (no firing on the way)', careful: 'Click the ground: careful move (harder to spot, fires on the way)',
  assault: 'Click the ground: advance; infantry charges the last 500 m', overwatch: 'Click the ground: watch that direction and fire first at anything entering it',
  fire: 'Click the target area: shells land early next round and hit everything within 250 m, friend or foe', smoke: 'Click where to lay a smoke screen (blocks sight this round)',
};

export function orderLabel(o: Order, w: WBattle) {
  switch (o.k) {
    case 'move': return `${o.speed === 'fast' ? 'Fast move' : o.speed === 'careful' ? 'Careful move' : 'Move'}`;
    case 'assault': return 'Assault';
    case 'overwatch': return `Overwatch ${Math.round(o.bearing)}°`;
    case 'target': { const t = w.units.find((u) => u.id === o.id); return `Target ${t ? UNITS[t.type].name : ''}`; }
    case 'fire': return 'Fire mission';
    case 'smoke': return 'Smoke';
    case 'salvo': return 'Missile salvo';
    case 'cruise': return 'Tomahawk';
    case 'mine': return 'Lay mines';
    case 'dig': return 'Dig in';
    case 'retreat': return 'Retreat';
    default: return 'Hold';
  }
}
const SCOUT = {
  title: ['Scout report', '정찰 보고', 'Донесение разведки', '侦察报告'],
  go: ['The enemy is somewhere inside the ring on the ground. The longer you search, the smaller it gets and the farther your units see.', '땅에 그려진 원 안 어딘가에 적이 있어요. 수색이 길어질수록 원이 좁아지고 부대가 더 멀리 봐요.', 'Противник где-то внутри круга на земле. Чем дольше поиск, тем уже круг и тем дальше видят ваши отряды.', '敌军就在地面圆圈内的某处。搜索越久，圆圈越小，部队看得越远。'],
  wait: ['The nearest enemy is somewhere inside the ring on the ground.', '가장 가까운 적이 땅에 그려진 원 안 어딘가에 있어요.', 'Ближайший противник где-то внутри круга на земле.', '最近的敌军就在地面圆圈内的某处。'],
  search: ['Send everyone to search', '모두 수색 보내기', 'Отправить всех на поиск', '全员前往搜索'],
} satisfies Record<string, M>;
export const FOE: M = ['ENEMY', '적', 'ВРАГ', '敌军'];
export const STATE_ICON: Record<WUnit['state'], string> = { ok: '', pinned: 'PINNED', routed: 'ROUTED', gone: 'LEFT', dead: 'DESTROYED' };

/** Lend artillery next door or aircraft in range to one side of a battle you are not fighting. */
const SUPPORT = {
  why: ["Artillery and warships next door, or fighters and bombers within range, can join one side. They follow that side's orders until the battle ends, and losses are yours. Up to {n} units.", '이웃한 포병과 군함, 사거리 안의 전투기·폭격기를 한쪽에 보낼 수 있어요. 전투가 끝날 때까지 그쪽 명령을 따르고, 손실은 내 몫이에요. 최대 {n}기까지.', 'Одной из сторон можно помочь артиллерией и кораблями с соседней территории или самолётами, которым хватает дальности. До конца боя они подчиняются её приказам, а потери несёте вы. Не больше {n}.', '相邻领土的炮兵和军舰，或航程内的战斗机和轰炸机，可以支援其中一方。它们在战斗结束前听从该方指挥，损失由你承担。最多 {n} 支。'],
  sky: ['Fighters within range can join one side. They follow that side\'s orders until the battle ends, and losses are yours. Up to {n} fighters.', '사거리 안의 전투기를 한쪽에 보탤 수 있어요. 전투가 끝날 때까지 그쪽 명령을 따르고, 손실은 내 몫이에요. 최대 {n}기까지예요.', 'Истребители в радиусе действия могут присоединиться к одной из сторон. До конца боя они выполняют её приказы, потери ваши. Не больше {n}.', '航程内的战斗机可加入一方。战斗结束前听从该方命令，损失由你承担。最多 {n} 架。'],
  att: ['Support {a} (attacker)', '{a} 지원 (공격 측)', 'Поддержать: {a} (атакует)', '支援{a}（进攻方）'], def: ['Support {a} (defender)', '{a} 지원 (방어 측)', 'Поддержать: {a} (обороняется)', '支援{a}（防守方）'],
  lent: ['Lent to {a}:', '{a}에 보낸 지원:', 'Помощь для {a}:', '已支援{a}：'],
} satisfies Record<string, M>;
export function SupportPanel({ s, b, me, name }: { s: GameState; b: Battle; me: string; name: (o: string) => string }) {
  const cands = supportCandidates(s, b, me);
  const mine = b.support?.filter((x) => x.by === me) ?? [];
  const [pick, setPick] = useState<string[]>([]);
  if (!cands.length && !mine.length) return null;
  const left = SUPPORT_MAX - mine.length;
  const send = (side: WSide) => act({ t: 'wegoSupport', battleId: b.id, unitIds: pick, side }).then((ok) => ok && setPick([]));
  return (
    <div className="wego-support">
      <b>Send support</b>
      <small className="muted" data-notr>{say(b.wego?.sky ? SUPPORT.sky : SUPPORT.why, { n: SUPPORT_MAX })}</small>
      {mine.length > 0 && <small><span data-notr>{say(SUPPORT.lent, { a: name(mine[0].side === 'A' ? b.attacker : b.defender) })}</span> {mine.map((x, i) => <Fragment key={x.id}>{i > 0 && ' · '}<span>{UNITS[s.units[x.id]?.type ?? 'artillery'].name}</span></Fragment>)}</small>}
      {left > 0 && cands.map((u) => (
        <label key={u.id} className="wego-support-unit">
          <input type="checkbox" checked={pick.includes(u.id)} disabled={!pick.includes(u.id) && pick.length >= left}
            onChange={(e) => setPick((p) => (e.target.checked ? [...p, u.id] : p.filter((x) => x !== u.id)))} />
          {UNITS[u.type].name} <span className="muted">· {TILES[u.tile].name}</span><Load u={u} tile={b.tile} />
        </label>
      ))}
      {left > 0 && cands.length > 0 && <div className="row" style={{ gap: 6 }}>
        {(['A', 'D'] as WSide[]).filter((sd) => !mine.length || mine[0].side === sd).map((sd) => (
          <button key={sd} className="small" disabled={!pick.length} data-why={'Pick units first'} onClick={() => send(sd)}><span data-notr>{say(sd === 'A' ? SUPPORT.att : SUPPORT.def, { a: name(sd === 'A' ? b.attacker : b.defender) })}</span></button>
        ))}
      </div>}
    </div>
  );
}

/** What an aircraft from that far away still carries (nothing shown for a full load). */
const Load = ({ u, tile }: { u: Unit; tile: number }) => { const l = loadTo(u, tile); return l < 1 ? <small className="muted" data-notr>{say(UG.loadNow, { p: Math.round(l * 100) })}</small> : null; };

/** Your own side calls in more units mid-battle: troops next door march in, artillery and aircraft fire in. */
const REIN = {
  sky: ['Fighters within range fly in from your edge next round.', '사거리 안의 전투기가 다음 라운드에 우리 쪽 끝에서 날아와요.', 'Истребители в радиусе действия прилетят с вашего края в следующем раунде.', '航程内的战斗机将在下一轮从己方边缘飞入。'], fly: ['Flies in', '합류', 'Прилетит', '飞入'],
} satisfies Record<string, M>;
export function ReinforcePanel({ s, b, me }: { s: GameState; b: Battle; me: string }) {
  const side = commandSide(s, b, me);
  const cands = reinforceCandidates(s, b, me);
  const sent = side ? b.reinforced?.[side] ?? 0 : 0;
  const [pick, setPick] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  if (!side || (!cands.length && !sent)) return null;
  const left = REINFORCE_MAX - sent;
  const fires = (t: string) => t === 'artillery' || t === 'fighter' || t === 'bomber' || (UNITS[t as Unit['type']].domain === 'sea' && TILES[b.tile].kind !== 'sea');
  const send = () => act({ t: 'wegoReinforce', battleId: b.id, unitIds: pick }).then((ok) => { if (ok) { setPick([]); setOpen(false); } });
  return (
    <div className="wego-support reinforce">
      <div className="row" style={{ gap: 6 }}>
        <b className="grow">🚩 {'Reinforcements'}</b>
        <small className="muted" data-notr>{sent} / {REINFORCE_MAX}</small>
        {left > 0 && cands.length > 0 && <button className="small" onClick={() => setOpen(!open)}>{open ? 'Close' : <>{'Call in'} <span data-notr>({cands.length})</span></>}</button>}
      </div>
      {open && <>
        {b.wego?.sky ? <small className="muted" data-notr>{say(REIN.sky)}</small> : <small className="muted">{'Units next door march in and enter at your edge of the field next round. Artillery, warships off the coast and aircraft in range fire in from where they are.'}</small>}
        {cands.map((u) => (
          <label key={u.id} className="wego-support-unit">
            <input type="checkbox" checked={pick.includes(u.id)} disabled={!pick.includes(u.id) && pick.length >= left}
              onChange={(e) => setPick((p) => (e.target.checked ? [...p, u.id] : p.filter((x) => x !== u.id)))} />
            <span>{UNITS[u.type].name}</span> <span className="muted">· <span>{TILES[u.tile].name}</span></span><Load u={u} tile={b.tile} />
            {b.wego?.sky ? <small className="rf-kind march" data-notr>{say(REIN.fly)}</small> : <small className={'rf-kind ' + (fires(u.type) ? 'fire' : 'march')}>{fires(u.type) ? 'Fire support' : 'Marches in'}</small>}
          </label>
        ))}
        <button className="small primary" disabled={!pick.length} data-why={'Pick units first'} onClick={send}>{'Send reinforcements'} <span data-notr>({pick.length})</span></button>
      </>}
      {left <= 0 && <small className="muted">{'No more reinforcements for this battle.'}</small>}
    </div>
  );
}

/** Health shown for a unit's strength steps (3 → 100, 2 → 67, 1 → 33); a lost step is 33 damage. */
export const hpOf = (str: number) => Math.round((Math.max(0, str) / 3) * 100);
export const DMG = 33;

/** The fleet's flagship is the headquarters of this battle. */
const FLAG = {
  name: ['flagship', '기함 지휘', 'флагман', '旗舰指挥'],
  tip: ['Your aircraft carrier commands this battle: your units steady themselves twice as fast and break half as often, with or without a general.', '항공모함이 이 전투를 지휘해요. 장군이 없어도 내 부대가 두 배 빨리 침착해지고, 무너질 확률이 절반이에요.', 'Боем командует ваш авианосец: войска вдвое быстрее приходят в себя и вдвое реже бегут, даже без генерала.', '你的航空母舰正在指挥此战：即使没有将军，部队恢复镇定也快一倍，溃逃几率减半。'],
} satisfies Record<string, M>;

const MINE_HIT: M = ['Mine!', '기뢰 폭발', 'Мина!', '触雷'];
export const WATCH = {
  fog: ['You see both armies in full. The commanders see only what they have spotted.', '양쪽 부대가 모두 보여요. 지휘관들은 자기가 발견한 적만 볼 수 있어요.', 'Вам видны обе армии целиком. Командиры видят только то, что обнаружили сами.', '你能看到双方全部部队，指挥官只能看到各自发现的敌军。'],
  on: ['Watching.', '관전 중이에요.', 'Вы наблюдаете.', '观战中。'], wait: ['Waiting for {a}…', '{a} 기다리는 중…', 'Ждём: {a}…', '正在等待 {a}…'],
  lent: ['Your units fight for {a}, who gives their orders.', '내 유닛이 {a} 편에서 싸우고, 명령은 {a} 쪽에서 내려요.', 'Ваши войска сражаются за {a}; приказы отдаёт эта страна.', '你的部队为 {a} 作战，由其下达命令。'],
} satisfies Record<string, M>;

export function WegoBattle({ s, b, me, film, filmed, onPlaying }: { s: GameState; b: Battle; me: string; film?: FilmCtl; filmed?: Conditions; onPlaying?: (on: boolean) => void }) {
  const w = b.wego!;
  const actor = (o: string) => b.controller?.[o] ?? o;
  const command: WSide | null = actor(b.attacker) === me ? 'A' : actor(b.defender) === me ? 'D' : null;
  const lent = b.support?.find((x) => x.by === me)?.side ?? null; // a supporter watches from the side it helps
  const mySide: WSide | null = command ?? lent;
  const feltBy = handOf(b, film?.me ?? me) ?? mySide;
  const myOwner = command === 'A' ? b.attacker : command === 'D' ? b.defender : null;
  const ready = !!myOwner && !!b.wegoReady?.includes(myOwner);
  const over = !!w.result || b.stage === 'done';
  const owner = (o: string) => s.players.find((p) => p.id === o), color = (o: string) => owner(o)?.color ?? '#888';
  const name = (o: string) => s.players.find((p) => p.id === o)?.name ?? o;
  const cond = filmed ?? battleConditions(s, b.tile);

  const [sel, setSel] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>(null);
  const [gen, setGen] = useState(0);   // the battlefield is built again if the 3D context is lost for good
  const [speed, setSpeed] = useState(1);
  const [pbUi, setPbUi] = useState<{ playing: boolean; step: number }>({ playing: false, step: STEPS });
  const shown = useRef(false);
  useEffect(() => { onPlaying?.(pbUi.playing); if (shown.current && !pbUi.playing) film?.ended(); shown.current = pbUi.playing; }, [pbUi.playing]); // eslint-disable-line react-hooks/exhaustive-deps
  const host = useRef<HTMLDivElement>(null);
  const field = useMemo(() => generateBattlefield(b.tile, { from: w.from, cities: w.cities, shore: w.shore }), [b.id, b.tile]); // eslint-disable-line react-hooks/exhaustive-deps
  const [plan, setPlan] = useState(() => localStorage.getItem('annex.terrain') === 'on');   // the planning map over the ground
  const [spot, setSpot] = useState<[number, number] | null>(null);   // the place looked at on it
  const canOrder = !!command && !ready && !over;
  const [draft, setDraft] = useDraft(b, canOrder);
  const live = useRef({ w, draft, sel, mode, mySide, feltBy, speed, canOrder: false, plan });
  live.current = { w, draft, sel, mode, mySide, feltBy, speed, canOrder, plan };
  useEffect(() => { setMode(null); }, [w.round]);
  const clock = useClock(s, b, over), { left } = clock;
  const ctl = useRef<{ replay: () => void; skip: () => void; focus: (id: string) => void; map: (on: boolean) => void } | null>(null);

  // apply a ground-click order to the selected units, spread in a small formation
  const orderAt = (m: Mode, p: [number, number], id?: string) => {
    const { w: W, sel: S } = live.current;
    const units = S.map((id) => W.units.find((u) => u.id === id)!).filter(Boolean);
    const next: Record<string, Order> = {};
    units.forEach((u, i) => {
      const st = stat(u);
      if (isArm(m)) {
        if (!hasArm(u, m)) return;
        if (m === 'mine') { const d = Math.hypot(p[0] - u.x, p[1] - u.y), k = Math.min(1, MINE.reach / Math.max(1, d)); next[u.id] = { k: 'mine', at: [Math.round(u.x + (p[0] - u.x) * k), Math.round(u.y + (p[1] - u.y) * k)] }; }
        else next[u.id] = m === 'salvo' ? { k: 'salvo', id: id! } : { k: 'cruise', at: [Math.round(p[0]), Math.round(p[1])], ...(id ? { id } : {}) };
        return;
      }
      const spot: [number, number] = [p[0] + ((i % 3) - 1) * 180 * (units.length > 1 ? 1 : 0), p[1] + Math.floor(i / 3) * 180];
      if (m === 'fire' || m === 'smoke') { if (st.indirect) next[u.id] = { k: m, at: p }; return; }
      if (st.indirect && m !== 'move' && m !== 'fast' && m !== 'careful') return;
      if (m === 'overwatch') { if (st.weapon) next[u.id] = { k: 'overwatch', bearing: Math.round(bearing(u.x, u.y, p[0], p[1])), arc: 90, range: Math.min(st.weapon.range, Math.round(Math.hypot(p[0] - u.x, p[1] - u.y)) + 300) }; return; }
      if (m === 'assault') { next[u.id] = { k: 'assault', to: spot }; return; }
      next[u.id] = { k: 'move', to: spot, speed: m === 'fast' ? 'fast' : m === 'careful' ? 'careful' : 'normal' };
    });
    setDraft((d) => ({ ...d, ...next }));
    setMode(null);
  };
  const orderAll = (o: Order) => setDraft((d) => ({ ...d, ...Object.fromEntries(sel.map((id) => [id, o])) }));
  const orderAtRef = useRef(orderAt); orderAtRef.current = orderAt;

  useEffect(() => {
    const el = host.current!;
    const fs = createFieldScene(el, field, cond, () => setGen((n) => n + 1));
    const { scene, toWorld } = fs;
    const unitsG = new THREE.Group(), ordersG = new THREE.Group(), fxG = new THREE.Group(), ghostsG = new THREE.Group();
    ordersG.userData.unmirrored = ghostsG.userData.unmirrored = true;   // orders and plans are not in the world
    fs.atmo.fires = fxG; fxG.userData.glows = true;   // fire, flashes and tracers light the air round them
    scene.add(unitsG, ordersG, fxG, ghostsG);

    // ---- unit models with strength labels and selection rings ----
    interface Rec { g: THREE.Group; lie: THREE.Group; model: THREE.Object3D; rig?: Rig | null; foe?: string; laid?: boolean; label: THREE.Sprite; ring: THREE.Mesh; key: string; light?: { lay: (h: (x: number, z: number) => number) => void }; at?: string }
    const recs = new Map<string, Rec>();
    const ringGeo = new THREE.RingGeometry(0.13, 0.16, 32); ringGeo.rotateX(-Math.PI / 2);
    // infantry: every man on his own (soldiers/), and a box round the squad to catch the finger
    let closed = false;
    const TALL = 0.2, crew = new Crew((x, z) => Math.max(fs.heightAt(x, z), fs.sea ?? -Infinity), TALL, (o) => built(fs.renderer, o, fs.camera, true, () => closed, scene)); unitsG.add(crew.group); crew.bend(fs.atmo.normals);
    const grip = new THREE.BoxGeometry(TALL * 2, TALL * 1.2, TALL * 2.4).translate(0, TALL * 0.6, 0), unseen = new THREE.MeshBasicMaterial({ visible: false });
    const modelOf = (u: WUnit) => {
      if (u.type === 'infantry') { const m = new THREE.Mesh(grip, unseen); m.userData.unitId = u.id; return m; }
      const model = buildUnit(u.type, color(u.owner), gearOf(owner(u.owner), u.type), facesOf(folkOf(owner(u.owner)), u.id));
      model.scale.setScalar(0.32);
      if (stat(u).naval) model.position.y = 0.32 * (u.type === 'submarine' ? -0.16 : -0.025) - 0.02;   // a hull lies in the water to its waterline, a submarine deeper
      model.traverse((o) => { o.castShadow = true; o.userData.unitId = u.id; });
      return model;
    };
    // opened before the models had arrived: the plain pieces make way for them
    void loadUnitModels().then(() => { for (const u of live.current.w.units) { const r = recs.get(u.id); if (!r) continue; const now = modelOf(u); now.position.copy(r.model.position); now.rotation.copy(r.model.rotation); now.visible = r.model.visible; r.lie.remove(r.model); r.lie.add(now); r.model = now; r.rig = rigOf(u, now); r.laid = false; r.at = undefined; r.key = ''; } });
    const rigOf = (u: WUnit, model: THREE.Object3D) => (UNITS[u.type].domain === 'land' && u.type !== 'infantry' ? Rig.of(model) : null);
    const ensure = (u: WUnit) => {
      let r = recs.get(u.id);
      if (r) return r;
      const g = new THREE.Group();
      const model = modelOf(u);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.95, depthWrite: false }));
      ring.position.y = 0.01; ring.visible = false;
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false, toneMapped: false }));
      label.scale.set(0.1, 0.025, 1); label.position.y = 0.3; label.renderOrder = 5;   // constant size on screen, over the woods
      const lie = new THREE.Group(); lie.add(model, ring);   // tips with the ground
      g.add(lie, label);
      unitsG.add(g);
      r = { g, lie, model, label, ring, key: '', rig: rigOf(u, model) };
      if (UNITS[u.type].domain === 'land') { const [pool, lay] = drapedLight(color(u.owner), 0.32 * UNIT_LENGTH[u.type] * 0.8); g.add(pool); r.light = { lay }; }
      recs.set(u.id, r);
      return r;
    };
    const labelTex = (u: WUnit, mine: boolean) => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64;
      const x = c.getContext('2d', KEPT)!;
      x.fillStyle = 'rgba(8,12,20,.88)'; x.beginPath(); x.roundRect(0, 6, 256, 52, 12); x.fill();
      x.strokeStyle = color(u.owner); x.lineWidth = 4; x.stroke();
      // health: strength 3/2/1 shown as 100/67/33 HP
      const hp = hpOf(u.str), hc = hp > 60 ? '#5cd17a' : hp > 30 ? '#f2c14e' : '#ef5a4a';
      x.fillStyle = 'rgba(255,255,255,.14)'; x.beginPath(); x.roundRect(14, 18, 74, 12, 4); x.fill();
      x.fillStyle = hc; x.beginPath(); x.roundRect(14, 18, Math.max(4, 74 * hp / 100), 12, 4); x.fill();
      x.fillStyle = '#f4f7fb'; x.font = 'bold 17px system-ui'; x.textBaseline = 'middle'; x.fillText(`HP ${hp}`, 14, 44);
      x.fillStyle = '#fff'; x.font = 'bold 22px system-ui'; x.textBaseline = 'middle';
      const tag = (STATE_ICON[u.state] && translate(STATE_ICON[u.state])) || (u.dug ? '⛏'.repeat(Math.min(3, u.dug)) : mine || !live.current.mySide ? '' : say(FOE));
      x.fillStyle = u.state === 'routed' || u.state === 'pinned' ? '#ffb8a0' : '#f4f7fb';
      x.fillText(tag, 100, 33, 148);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    // ---- effects ----
    const { glow, puff, tracer, ring, tag, step, add } = fieldFx(toWorld, fxG);
    const UP = new THREE.Vector3(0, 1, 0), vapour = new Vapour(() => fs.atmo.daylight(), () => scene.fog); scene.add(vapour.mesh); const wet = TILES[b.tile].kind === 'sea'; fs.atmo.smoke = vapour;
    /** An interceptor on its flame, trailing smoke, and the burst when it meets the aircraft. */
    const rise = (from: THREE.Vector3, to: THREE.Vector3, col: string) => {
      const way = to.clone().sub(from).normalize(), o = new THREE.Group(), m = new THREE.SpriteMaterial({ map: glow, color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), flame = new THREE.Sprite(m);
      flame.position.x = -0.62; flame.scale.setScalar(0.7); o.add(missile('guard', col), flame); o.scale.setScalar(0.2); o.position.copy(from);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), way); fxG.add(o);
      puff(from, 0xffd9a0, 0.3, 0.4, 1); let last = 0;
      add({ o, ttl: 0.9, life: 0.9, tick: (k) => { const f = (1 - k) * (1 - k); o.position.lerpVectors(from, to, f); flame.scale.setScalar(0.4 + Math.random() * 0.2); for (; f - last > 0.03; last += 0.03) vapour.smoke(from.clone().lerp(to, last).addScaledVector(way, -0.13), UP, 0.11, PALE, 1.5, 0.6); }, end: () => { m.dispose(); puff(to, 0xff8a3c, 0.4, 0.6, 1); vapour.burst(to, UP, 0.24); } });
    };
    /** The unit that was hit jolts sideways for a moment. */
    const jolt = (id?: string) => {
      const r = id && recs.get(id); if (!r) return;
      const m = r.model, x0 = (m.userData.x0 ??= m.position.x) as number;
      add({ o: new THREE.Object3D(), ttl: 0.35, life: 0.35, tick: (k) => { m.position.x = k > 0.06 ? x0 + Math.sin(k * 40) * 0.025 * k : x0; }, end: () => { m.position.x = x0; } });
    };
    const unitType = (id?: string) => live.current.w.units.find((x) => x.id === id)?.type;
    /** Shots worth labelling: artillery shells and air strikes (rifle fire would clutter the field). */
    const armoured = (id?: string) => { const u = id && live.current.w.units.find((x) => x.id === id); return !!u && stat(u).armour[1] > 0; };
    const heavy = (id?: string) => { const W = live.current.w; return !!id && (W.air.some((a) => a.id === id) || !!W.units.find((u) => u.id === id && stat(u).indirect)); };
    let banks: (() => void)[] = [];
    const drawSmokes = (list: WBattle['smokes'], fresh = false) => {
      for (const end of banks) end();
      banks = list.map((sm) => vapour.screen((x, z) => toWorld(sm.x + x * 1000, sm.y + z * 1000, 0.1), UP, sm.r / 1000, 1e6, fresh));
    };

    // ---- playback of the last round ----
    const pb = { round: w.round, t: STEPS as number, playing: false, next: 0, seen: new Set<string>(), killAt: new Map<string, number>(), fires: [] as WEvent[], salvo: [] as string[] };
    const startPlayback = () => {
      const W = live.current.w;
      if (!Object.keys(W.track).length) return;
      arms.clear(); fs.wakes?.clear(); pb.t = 0; pb.playing = true; pb.next = 0; pb.seen = new Set(); pb.killAt = new Map();
      pb.fires = W.events.filter((e) => e.k === 'fire'); pb.salvo = W.pending.flatMap((p) => (p.src ? [p.src] : []));
      for (const e of W.events) if (e.k === 'kill' && e.b) pb.killAt.set(e.b, e.s);
      drawSmokes([]);
    };
    const posAt = (u: WUnit, t: number): [number, number, number] => {
      const tr = live.current.w.track[u.id];
      if (!tr || !pb.playing) return [u.x, u.y, u.facing];
      const n = tr.length / 3, f = Math.max(0, Math.min(n - 1, t)), i = Math.floor(f), j = Math.min(n - 1, i + 1), q = f - i;
      const da = ((tr[j * 3 + 2] - tr[i * 3 + 2] + 540) % 360) - 180;
      return [tr[i * 3] + (tr[j * 3] - tr[i * 3]) * q, tr[i * 3 + 1] + (tr[j * 3 + 1] - tr[i * 3 + 1]) * q, tr[i * 3 + 2] + da * q];
    };
    const unitPos = (id: string | undefined, lift = 0.08) => {
      const u = id && live.current.w.units.find((x) => x.id === id);
      if (!u) return null;
      const [x, y] = posAt(u, pb.t);
      return toWorld(x, y, lift);
    };
    /** A place on a unit: `along` its hull in its own lengths, `up` in world units. */
    const deck = (id: string | undefined, along = 0, up = 0.05) => {
      const p = unitPos(id, up), r = id && recs.get(id); if (!p || !r) return p;
      const l = along * 0.32 * UNIT_LENGTH[unitType(id)!], a = r.model.rotation.y; return p.set(p.x + Math.cos(a) * l, p.y, p.z - Math.sin(a) * l);
    };
    const arms = seaFx({ fxG, fx: { glow, puff, tracer, ring, tag, step, add }, vapour, deck, type: unitType, events: () => live.current.w.events, floor: (x, z) => Math.max(fs.heightAt(x, z), fs.sea ?? -Infinity), spot: (x, y) => toWorld(x, y, 0.05), track: (key, x, z) => fs.wakes?.bubble(key, x, z),
      colour: (id) => color(live.current.w.units.find((x) => x.id === id)?.owner ?? '') });
    /** What a weapon of the sea does to the water where it goes off. */
    const under = (e: WEvent) => e.w === 'torp' || e.w === 'mine' || e.w === 'dc' || e.w === 'asroc';
    const playEvent = (e: WEvent) => {
      const my = live.current.mySide, touch = touchOfEvent(e, live.current.feltBy, (id) => (live.current.w.units.find((x) => x.id === id) ?? live.current.w.air.find((x) => x.id === id))?.side);
      if (touch) setTimeout(() => feel(touch), e.k === 'strike' ? 700 / live.current.speed : 0);   // the bomb takes a moment to fall
      switch (e.k) {
        case 'fire': {
          const a = unitPos(e.a, 0.1), c = unitPos(e.b, 0.06);
          if (my && e.a) pb.seen.add(e.a); if (my && e.b) pb.seen.add(e.b);
          if (a && c && arms.shot(e)) break;
          if (a && c && UNITS[unitType(e.a)!].domain === 'sea') {   // every turret that bears fires
            const guns = unitType(e.a) === 'battleship' ? [0.26, 0.17, -0.26] : unitType(e.a) === 'cruiser' ? [0.31] : [0.35], side = c.clone().sub(a).setY(0).normalize();
            guns.forEach((g, i) => { const from = deck(e.a, g, 0.07)!.addScaledVector(side, 0.05); setTimeout(() => { tracer(from, c.clone().add(new THREE.Vector3((i - 1) * 0.04, 0, (i % 2) * 0.05)), 0xffd27a); vapour.muzzle(from, side, UP, unitType(e.a) === 'battleship' ? 0.2 : 0.11); }, (i * 90) / live.current.speed); });
          }
          else if (a && c) { const from = recs.get(e.a!)?.rig; tracer(from?.armed ? from.muzzle(new THREE.Vector3()) : a, c, 0xffd27a); const way = c.clone().sub(a).normalize(), small = unitType(e.a) === 'infantry'; const gun = small ? null : recs.get(e.a!)?.rig;
            if (gun?.armed) { const out = gun.muzzle(new THREE.Vector3()), to = c.clone().sub(out).normalize(); vapour.muzzle(out, to, UP, 0.14); }
            else if (small) crew.fire(e.a!, Math.atan2(way.z, way.x)); else vapour.muzzle(a.clone().addScaledVector(way, 0.17), way, UP, 0.14); }
          else if (e.a && unitType(e.a) === 'infantry') { const u = live.current.w.units.find((x) => x.id === e.a)!; crew.fire(e.a, ((posAt(u, pb.t)[2] - 90) * Math.PI) / 180); }
          break;
        }
        case 'loss': case 'hit': {
          const c = unitPos(e.b, 0.08);
          if (!c) break;
          crew.shock(e.b!, e.k === 'loss' ? 1 : 0.4);
          if (under(e)) arms.splash(unitPos(e.b, 0)!, e.w === 'mine' || e.w === 'torp' ? 0.2 : 0.1);
          if (e.k === 'loss' && e.w !== 'dc' && e.w !== 'asroc') { puff(c, 0xff8a3c, 0.16, 0.4, 1); vapour.blast(c, UP, 0.12, 0.5, wet); } else if (e.k === 'hit') vapour.hit(c, UP, 0.09, wet);
          if (e.k === 'loss') { tag(c, `−${DMG}`, '#ff5a43', 1.8, 1.15); jolt(e.b); }
          else if (heavy(e.a) || armoured(e.b) || e.w) tag(c, `0 · ${t('Blocked')}`, '#d9dee6', 1.3, 0.8);
          break;
        }
        case 'miss': {
          const c = unitPos(e.b, 0.08); if (!c) break;
          if (heavy(e.a) || e.w === 'asm') tag(c, t('Miss'), '#cfd8e3', 1.4);
          // shells and missiles that go by throw up water beside the ship
          if (wet && !under(e) && UNITS[unitType(e.a) ?? 'infantry'].domain === 'sea') arms.splash(unitPos(e.b, 0)!.add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0, (Math.random() < 0.5 ? -1 : 1) * (0.14 + Math.random() * 0.12))), 0.08, 0.6);
          break;
        }
        case 'launch': if (my && e.a) pb.seen.add(e.a); arms.launch(e); break;
        case 'lay': arms.lay(e); break;
        case 'boom': { const c = toWorld(e.x!, e.y!, 0.02); arms.splash(c, 0.26, 1.2); vapour.blast(c, UP, 0.12, 0.4, true); tag(c, say(MINE_HIT), '#ffb0a0', 1.8); jolt(e.b); break; }
        case 'kill': { const c = unitPos(e.b, 0.05); if (c) { const men = unitType(e.b) === 'infantry'; puff(c, 0xff8a3c, men ? 0.2 : 0.4, 0.7, 1.2); vapour.blast(c, UP, men ? 0.13 : 0.24, men ? 0.5 : 1, wet); if (!men) vapour.burn(c, UP, 0.16, 7); tag(c, `−${DMG} ✖ ${t('Destroyed')}`, '#ff3b2f', 2.4, 1.2); jolt(e.b); } break; }
        case 'blast': { ring(e.x!, e.y!, e.r ?? 250, 0xff8a3a); const c = toWorld(e.x!, e.y!, 0.05); puff(c, 0xff9a4c, 0.45, 0.5, 1); vapour.blast(c, UP, 0.3, 1, wet); crew.blast(c.x, c.z, 0.45); break; }
        case 'impact': {
          const c = toWorld(e.x!, e.y!, 0.03);
          puff(c, 0xff8a3c, 0.2, 0.4, 1); vapour.blast(c, UP, 0.17, 0.6, wet); crew.blast(c.x, c.z, 0.35);
          break;
        }
        case 'smoke': drawSmokes([{ x: e.x!, y: e.y!, r: 220, ttl: 30 }], true); break;
        case 'strike': {
          const c = toWorld(e.x!, e.y!, 0.05);
          const plane = buildUnit(live.current.w.air.find((a) => a.id === e.a)?.type ?? 'fighter', color(live.current.w.air.find((a) => a.id === e.a)?.owner ?? ''));
          plane.scale.setScalar(0.4); fxG.add(plane);
          const from = c.clone().add(new THREE.Vector3(-3, 1.4, -1)), to = c.clone().add(new THREE.Vector3(3, 1.6, 1));
          plane.lookAt(to);
          add({ o: plane, ttl: 1.6, life: 1.6, tick: (k) => { plane.position.lerpVectors(from, to, 1 - k); } });
          setTimeout(() => { puff(c, 0xff8a3c, 0.45, 0.7, 1); vapour.blast(c, UP, 0.32, 1, wet); crew.blast(c.x, c.z, 0.45); ring(e.x!, e.y!, e.r ?? 60, 0xff5a4a, 1.8); }, 700 / live.current.speed);
          break;
        }
        case 'shotdown': { const a = unitPos(e.a, 0.1), by = live.current.w.units.find((x) => x.id === e.a); if (a) { const top = a.clone().add(new THREE.Vector3(0.4, 1.4, 0.2)); if (by && by.type !== 'aaa') { rise(a, top, color(by.owner)); break; } tracer(a, top, 0xff6040); puff(top, 0xff8a3c, 0.4, 0.6, 1); vapour.burst(top, UP, 0.24); } break; }
        default: break;
      }
    };

    // ---- order overlay ----
    let ordersKey = '';
    const drapeLine = (pts: [number, number][], col: number, dashed = false) => {
      const v: THREE.Vector3[] = [];
      for (let k = 0; k < pts.length - 1; k++) for (let q = 0; q < 12; q++) {
        const t = q / 12;
        v.push(toWorld(pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t, 0.04));
      }
      v.push(toWorld(pts[pts.length - 1][0], pts[pts.length - 1][1], 0.04));
      // over the bright colours of the planning map a hair line would be lost
      if (live.current.plan) {
        const p = v.slice(1).flatMap((b, i) => (dashed && i % 2 ? [] : [...v[i].toArray(), ...b.toArray()]));
        for (const [c, w, o] of [[0x0a0e14, 6, 0.75], [col, 3, 1]] as const) { const l = fatLine(p, c, w, o); (l.material as THREE.Material).depthTest = false; l.renderOrder = 4; ordersG.add(l); }
        return;
      }
      const geo = new THREE.BufferGeometry().setFromPoints(v);
      const m = dashed ? new THREE.LineDashedMaterial({ color: col, dashSize: 0.06, gapSize: 0.04, depthTest: false, transparent: true }) : new THREE.LineBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.9 });
      const l = new THREE.Line(geo, m); l.renderOrder = 4;
      if (dashed) l.computeLineDistances();
      ordersG.add(l);
    };
    const disc = (x: number, y: number, r: number, col: number, op = 0.25) => {
      const g = new THREE.CircleGeometry(r / 1000, 32); g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, depthTest: false }));
      m.position.copy(toWorld(x, y, 0.05)); m.renderOrder = 3; ordersG.add(m);
    };
    const fan = (u: WUnit, brg: number, arc: number, range: number) => {
      const pts: [number, number][] = [[u.x, u.y]];
      for (let k = 0; k <= 12; k++) { const a = ((brg - arc / 2 + (arc * k) / 12) * Math.PI) / 180; pts.push([u.x + Math.sin(a) * range, u.y - Math.cos(a) * range]); }
      pts.push([u.x, u.y]);
      drapeLine(pts, 0x7ad7ff);
    };
    const ORDER_COL: Record<string, number> = { salvo: 0xff5a4a, cruise: 0xffa040, mine: 0xffd166, move: 0x6fb6ff, fast: 0x37e0ff, careful: 0x7dff9a, assault: 0xff5a4a, retreat: 0xbbbbbb, fire: 0xffa040, smoke: 0xffffff, target: 0xff5a4a };
    const rebuildOrders = () => {
      const { w: W, draft: D, mySide: my } = live.current;
      for (const c of ordersG.children as THREE.Mesh[]) { c.geometry.dispose(); (c.material as THREE.Material).dispose(); } ordersG.clear();
      if (!my || pb.playing) return;
      for (const u of W.units) {
        if (u.side !== my || (u.state !== 'ok' && u.state !== 'pinned')) continue;
        const o = D[u.id] ?? u.order, pending = !!D[u.id];
        // with the planning map on, the way they will really take
        const way = (to: [number, number]) => (live.current.plan && wayOf(field, u, to)?.pts) || [[u.x, u.y], to] as [number, number][];
        if (o.k === 'move') drapeLine(way(o.to), ORDER_COL[o.speed === 'fast' ? 'fast' : o.speed === 'careful' ? 'careful' : 'move'], !pending);
        else if (o.k === 'assault') drapeLine(way(o.to), ORDER_COL.assault, !pending);
        else if (o.k === 'overwatch') fan(u, o.bearing, o.arc ?? 120, o.range ?? stat(u).weapon?.range ?? 1000);
        else if (o.k === 'fire' || o.k === 'smoke') { drapeLine([[u.x, u.y], o.at], ORDER_COL[o.k], true); disc(o.at[0], o.at[1], o.k === 'fire' ? BLAST_R : 220, ORDER_COL[o.k]); }
        else if (o.k === 'target' || o.k === 'salvo') { const t = W.units.find((x) => x.id === o.id); if (t) drapeLine([[u.x, u.y], [t.x, t.y]], ORDER_COL.target, o.k === 'target'); }
        else if (o.k === 'cruise' || o.k === 'mine') { drapeLine([[u.x, u.y], o.at], ORDER_COL[o.k], true); disc(o.at[0], o.at[1], o.k === 'cruise' ? CRUISE.r : MINE.r, ORDER_COL[o.k]); }
        else if (o.k === 'retreat') drapeLine([[u.x, u.y], [u.x, u.y]], ORDER_COL.retreat);
      }
      // minefields: one's own, and those somebody has run into
      for (const m of W.mines ?? []) disc(m.x, m.y, m.r, m.side === my ? 0xffd166 : 0xff5a4a, 0.2);
      // pending artillery on its way
      for (const p of W.pending) if (p.side === my) disc(p.at[0], p.at[1], BLAST_R, 0xffa040, 0.18);
    };

    // ---- per-frame update ----
    let uiT = 0, ghostKey = '', mineKey = ''; const minesG = new THREE.Group(); scene.add(minesG);
    const layMines = () => {
      minesG.clear();
      for (const m of live.current.w.mines ?? []) for (let i = 0; i < 6; i++) { const a = i * 2.4 + m.x, r = m.r * Math.sqrt((i + 0.4) / 6) * 0.9, o = arms.mine(), p = toWorld(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, 0); o.position.copy(p); o.rotation.y = a; o.userData.at = p.y; minesG.add(o); }
    };
    const tilt = new THREE.Quaternion(), lean = new THREE.Vector3();
    const aimFrom = new THREE.Vector3(), overField = (p: THREE.Vector3) => p.y - Math.max(fs.heightAt(p.x, p.z), fs.sea ?? -Infinity);
    fs.onFrame((dt) => {
      const L = live.current, W = L.w, my = L.mySide;
      if (W.round !== pb.round) { pb.round = W.round; startPlayback(); }
      if (pb.playing) {
        pb.t += (dt * STEPS * L.speed) / PLAY_S;
        while (pb.next < W.events.length && W.events[pb.next].s <= pb.t) playEvent(W.events[pb.next++]);
        arms.update(pb.t);
        // shells that will land in the next round leave the barrel once it is laid
        if (pb.salvo.length && pb.t > STEPS * 0.12) { for (const id of pb.salvo.splice(0)) { const r = recs.get(id); if (r?.g.visible && r.rig?.armed) { const out = r.rig.muzzle(new THREE.Vector3()), to = r.rig.bore(new THREE.Vector3()); puff(out, 0xffc27a, 0.12, 0.25, 1); vapour.muzzle(out, to, UP, 0.2); } } }
        if (pb.t >= STEPS - 1) { arms.update(STEPS); arms.clear(); pb.playing = false; pb.t = STEPS; drawSmokes(W.smokes); }
      } else if (!banks.length && W.smokes.length) drawSmokes(W.smokes);
      uiT += dt;
      if (uiT > 0.2) { uiT = 0; setPbUi((p) => (p.playing === pb.playing && Math.abs(p.step - pb.t) < 0.5 ? p : { playing: pb.playing, step: pb.t })); }

      for (const u of W.units) {
        const r = ensure(u);
        const mine = !my || u.side === my;
        let vis = mine || W.visible[my!].includes(u.id) || (pb.playing && pb.seen.has(u.id));
        if (u.state === 'gone') vis = pb.playing && vis;
        if (u.state === 'dead') vis = pb.playing && vis && pb.t < (pb.killAt.get(u.id) ?? STEPS);
        const men = u.type === 'infantry', fell = men && u.state === 'dead' && pb.playing && pb.killAt.has(u.id) && (mine || pb.seen.has(u.id) || W.visible[my!].includes(u.id));   // the fallen stay to the end of the round
        r.g.visible = vis;
        if (men) {
          const [x, y, facing] = posAt(u, pb.t), at = toWorld(x, y), d = driveOf(W, field, u, pb.t, pb.playing, { x: at.x, z: at.z, facing });
          if (!crew.has(u.id)) crew.add(u.id, color(u.owner), facesOf(folkOf(owner(u.owner)), u.id), d); crew.drive(u.id, d, vis || fell);
        }
        if (!vis) continue;
        const [x, y, f] = posAt(u, pb.t);
        const land = UNITS[u.type].domain === 'land';
        r.g.position.copy(toWorld(x, y, land ? 0 : 0.02));
        const turn = r.model.rotation.y = Math.PI / 2 - (f * Math.PI) / 180, spot = `${x.toFixed(1)},${y.toFixed(1)},${f.toFixed(0)}`;
        // a ship rides the waves: only what one sees of it, its place stays where it is
        if (!land && fs.sea !== null) {
          const a = (f * Math.PI) / 180, fx = Math.sin(a), fz = -Math.cos(a), long = 0.32 * UNIT_LENGTH[u.type], beam = long * 0.15, p = r.g.position, on = afloat(fs.wave, p.x, p.z, fx, fz, long, beam);
          const dive = u.type === 'submarine' ? 0.6 : 1, k = 1 - Math.exp(-dt * 7);   // a heavy hull follows the water a little late
          r.lie.position.y += (on.lift * dive - r.lie.position.y) * k;
          const px = fx * on.pitch - fz * on.roll * 0.7, pz = fz * on.pitch + fx * on.roll * 0.7;
          r.lie.quaternion.slerp(tilt.setFromUnitVectors(UP, lean.set(-px * 0.85, 1, -pz * 0.85).normalize()), k);
          if (fs.wakes) { const run = fs.wakes.sail(u.id, p.x, p.z, fx, fz, long, beam, dt); if (run > 0.55 && Math.random() < dt * 14 * run) vapour.smoke(aimFrom.set(p.x + fx * long * 0.44, fs.sea + on.lift + 0.012, p.z + fz * long * 0.44), UP, 0.05 + long * 0.05, SPRAY, 0.55, 0.5); }
        }
        const moved = land && spot !== r.at;
        if (moved) {
          r.at = spot;
          const p = r.g.position, high = (dx: number, dz: number) => Math.max(fs.heightAt(p.x + dx, p.z + dz), fs.sea ?? -Infinity) - p.y;
          setDown(r.lie, u.type, high, turn, 0.16 * UNIT_LENGTH[u.type], r.rig);
          r.light?.lay((dx, dz) => high(dx, dz) + 0.012);
        }
        if (r.rig) {
          // the turret swings to the enemy, on the move too, and the gun keeps its angle however the hull tips
          const o = aimOf(W, u, { t: pb.t, playing: pb.playing, my, at: (e) => { const [ex, ey] = posAt(e, pb.t); return [ex, ey]; }, shown: (e) => !!recs.get(e.id)?.g.visible, draft: L.draft, fires: pb.fires, ahead: (1.6 * STEPS * L.speed) / PLAY_S, was: r.foe });
          r.foe = o?.id; const way = o && toWorld(o.at[0], o.at[1], 0.05).sub(aimFrom.copy(r.g.position).setY(r.g.position.y + 0.08)), flat = way ? Math.hypot(way.x, way.z) : 0;
          const up = !way ? r.rig.rest : o.arc ? (moved && r.laid ? 0.2 : loft(flat * 1000)) : Math.max(u.type === 'aaa' ? 0.2 : -1, Math.atan2(way.y, flat));
          r.rig.aim(way, up, UP, r.laid ? dt * (pb.playing ? Math.max(1, L.speed) : 1) : 1e3, overField); r.laid = true;
        }
        r.ring.visible = L.sel.includes(u.id);
        const fr = frameOf(W, u, pb.t, pb.playing);
        const key = `${fr.str}${fr.state}${u.dug}${mine}`;
        if (key !== r.key) { r.key = key; (r.label.material.map as THREE.Texture | null)?.dispose(); r.label.material.map = labelTex({ ...u, ...fr }, mine); r.label.material.needsUpdate = true; }
      }
      crew.update(dt * (pb.playing ? L.speed : 1), fs.camera, fs.renderer.domElement.height);
      fs.wakes?.update(dt * (pb.playing ? L.speed : 1));
      for (const o of minesG.children) o.position.y = o.userData.at + fs.wave(o.position.x, o.position.z) - 0.02;
      // last-known positions of enemies out of sight
      const gk = my && !pb.playing ? JSON.stringify([W.intel[my], W.visible[my], W.round, W.report?.[my]]) : '';
      if (gk !== ghostKey) { ghostKey = gk; for (const c of ghostsG.children) { (c as THREE.Sprite).material.dispose(); if (c instanceof THREE.Mesh) c.geometry.dispose(); } ghostsG.clear(); }
      // where scouts say an unseen enemy is: a broken ring on the ground
      const rep = my && gk && !ghostsG.children.length ? W.report?.[my] : undefined;
      if (rep) {
        const [rx, ry, rr] = rep, at: number[] = [], N = 96;
        const p = (k: number, r: number) => { const a = (k / N) * Math.PI * 2, q = toWorld(Math.max(60, Math.min(11940, rx + Math.sin(a) * r)), Math.max(60, Math.min(11940, ry + Math.cos(a) * r)), 0.05); return [q.x, q.y, q.z]; };
        for (let k = 0; k < N; k++) if (k % 4 !== 3) { const a = p(k, rr - 45), b1 = p(k, rr), c = p(k + 1, rr - 45), d = p(k + 1, rr); at.push(...a, ...b1, ...c, ...c, ...b1, ...d); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
        const ring = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffb74d, transparent: true, opacity: 0.85, depthTest: false, side: THREE.DoubleSide, toneMapped: false }));
        ring.renderOrder = 4; ghostsG.add(ring);
      }
      if (my && gk && ghostsG.children.length <= (rep ? 1 : 0)) for (const [id, [x, y, rd]] of Object.entries(W.intel[my])) {
        const u = W.units.find((q) => q.id === id);
        if (W.visible[my].includes(id) || (u && (u.state === 'dead' || u.state === 'gone')) || W.round - rd > 3) continue;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff4040, transparent: true, opacity: 0.55 - (W.round - rd) * 0.12, depthTest: false }));
        sp.position.copy(toWorld(x, y, 0.12)); sp.scale.setScalar(0.18); ghostsG.add(sp);
      }
      const mk = pb.playing ? mineKey : JSON.stringify(W.mines ?? []); if (mk !== mineKey) { mineKey = mk; layMines(); }
      const ok = JSON.stringify([W.mines, L.plan, L.draft, W.round, pb.playing, my, W.units.map((u) => u.state)]);
      if (ok !== ordersKey) { ordersKey = ok; rebuildOrders(); }
      step(dt * Math.max(1, L.speed * 0.7));
      vapour.update(dt * Math.max(1, L.speed * 0.7), fs.camera.position);
    });

    // ---- input ----
    const dom = fs.renderer.domElement;
    let down: [number, number] | null = null;
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    const unitUnder = (cx: number, cy: number) => {
      const r = dom.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, fs.camera);
      const hits = ray.intersectObjects([...recs.values()].filter((q) => q.g.visible).map((q) => q.model), true);
      return hits[0]?.object.userData.unitId as string | undefined;
    };
    /** A finger is wider than a far ship: the nearest unit to where it came down, or to the bar over it. */
    const unitBy = (cx: number, cy: number, reach: number, ok: (id: string) => boolean) => {
      const r = dom.getBoundingClientRect(), at = new THREE.Vector3(); let best: string | undefined, bd = reach;
      for (const [id, q] of recs) if (q.g.visible && ok(id)) { at.setFromMatrixPosition(q.g.matrixWorld).project(fs.camera); if (at.z > 1) continue; const x = r.left + ((at.x + 1) / 2) * r.width, y = r.top + ((1 - at.y) / 2) * r.height, d = Math.hypot(Math.max(0, Math.abs(cx - x) - 8), cy < y ? Math.max(0, y - cy - 14) : cy - y); if (d < bd) { bd = d; best = id; } }
      return best;
    };
    const onDown = (e: PointerEvent) => { down = [e.clientX, e.clientY]; };
    let looked = 0;
    const onMove = (e: PointerEvent) => {
      if (!live.current.plan || e.buttons || e.pointerType !== 'mouse' || performance.now() - looked < 90) return;
      looked = performance.now(); setSpot(fs.pick(e.clientX, e.clientY));
    };
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) { down = null; return; }
      down = null;
      const L = live.current, foe = (q: string) => L.w.units.find((x) => x.id === q)?.side !== L.mySide, aims = L.mode === 'salvo' || L.mode === 'cruise';
      const id = unitUnder(e.clientX, e.clientY) ?? (aims || !L.mode ? unitBy(e.clientX, e.clientY, e.pointerType === 'mouse' ? 10 : 22, (q) => !aims || foe(q)) : undefined);
      if (L.plan && e.pointerType !== 'mouse') setSpot(fs.pick(e.clientX, e.clientY));
      const u = id ? L.w.units.find((q) => q.id === id) : undefined;
      if (e.button === 2) {
        if (!L.canOrder || !L.sel.length) return;
        if (u && u.side !== L.mySide) { setDraft((d) => ({ ...d, ...Object.fromEntries(L.sel.filter((q) => stat(L.w.units.find((x) => x.id === q)!).weapon).map((q) => [q, { k: 'target', id: u.id } as Order])) })); return; }
        const p = fs.pick(e.clientX, e.clientY);
        if (p) orderAtRef.current('move', p);
        return;
      }
      if (L.mode && isArm(L.mode) && L.mode !== 'mine' && L.canOrder && u && u.side !== L.mySide) { if (L.mode === 'cruise' || (stat(u).naval && !stat(u).sub)) orderAtRef.current(L.mode, [u.x, u.y], u.id); return; }
      if (L.mode === 'salvo') return;
      if (L.mode && L.canOrder) { const p = fs.pick(e.clientX, e.clientY); if (p) orderAtRef.current(L.mode, p); return; }
      if (u && (!L.mySide || u.side === L.mySide)) setSel((sv) => (e.shiftKey ? (sv.includes(u.id) ? sv.filter((q) => q !== u.id) : [...sv, u.id]) : [u.id]));
      else if (u && L.sel.length && L.canOrder) setDraft((d) => ({ ...d, ...Object.fromEntries(L.sel.filter((q) => stat(L.w.units.find((x) => x.id === q)!).weapon).map((q) => [q, { k: 'target', id: u.id } as Order])) }));
      else if (!e.shiftKey) setSel([]);
    };
    const noMenu = (e: Event) => e.preventDefault();
    dom.addEventListener('pointerdown', onDown); dom.addEventListener('pointerup', onUp); dom.addEventListener('pointermove', onMove); dom.addEventListener('contextmenu', noMenu);

    ctl.current = {
      replay: () => startPlayback(),
      map: (on) => fs.setMap(on),
      skip: () => { if (pb.playing) { arms.clear(); while (pb.next < live.current.w.events.length) pb.next++; pb.t = STEPS; pb.playing = false; drawSmokes(live.current.w.smokes); } },
      focus: (id) => { const u = live.current.w.units.find((q) => q.id === id); if (u) { const p = toWorld(u.x, u.y); const d = fs.camera.position.clone().sub(fs.controls.target); fs.controls.target.copy(p); fs.camera.position.copy(p).add(d.setLength(Math.min(d.length(), 4))); } },
    };
    if (w.round > 1) startPlayback(); // joined right after a round: show it
    return () => { dom.removeEventListener('pointerdown', onDown); dom.removeEventListener('pointerup', onUp); dom.removeEventListener('pointermove', onMove); dom.removeEventListener('contextmenu', noMenu); closed = true; crew.dispose(); grip.dispose(); unseen.dispose(); vapour.dispose(); fs.dispose(); ctl.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.id, b.tile, gen]);
  useEffect(() => { ctl.current?.map(plan); try { localStorage.setItem('annex.terrain', plan ? 'on' : 'off'); } catch { /* private mode */ } if (!plan) setSpot(null); }, [plan, b.id, b.tile, gen]);

  // hotkeys
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || !live.current.canOrder) return;
      const m: Record<string, Mode> = { m: 'move', f: 'fast', c: 'careful', a: 'assault', o: 'overwatch' };
      if (m[e.key]) setMode(m[e.key]);
      else if (e.key === 'h') orderAll({ k: 'hold' });
      else if (e.key === 'd') orderAll({ k: 'dig' });
      else if (e.key === 'Escape' && live.current.mode) { e.stopPropagation(); setMode(null); }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });

  const my = w.units.filter((u) => u.side === mySide);
  const selUnits = sel.map((id) => w.units.find((u) => u.id === id)!).filter(Boolean);
  // how long the slowest of the chosen units is on its way: to the place looked at while a move is being ordered, or where it is going
  const eta = useMemo(() => {
    if (!plan || !sel.length) return undefined;
    const going = mode === 'move' || mode === 'fast' || mode === 'careful' || mode === 'assault' ? mode : null;
    const times = sel.slice(0, 4).flatMap((id) => {
      const u = w.units.find((x) => x.id === id); if (!u || !active(u)) return [];
      const o = draft[id] ?? u.order, to = going && spot ? spot : o.k === 'move' || o.k === 'assault' ? o.to : null; if (!to) return [];
      return [wayOf(field, u, to, (going && spot ? (going === 'fast' || going === 'careful' ? going : 'normal') : o.k === 'move' ? o.speed : 'normal') ?? 'normal')?.time ?? null];
    });
    return !times.length ? undefined : times.some((x) => x === null) ? null : Math.max(...(times as number[]));
  }, [plan, sel, mode, spot, draft, w, field]);
  const lead = selUnits[0] ?? my.find((u) => active(u)) ?? my[0];
  const hasArty = selUnits.some((u) => stat(u).indirect), hasGun = selUnits.some((u) => stat(u).weapon);
  const fr = (u: WUnit) => frameOf(w, u, pbUi.step, pbUi.playing);
  const strength = (side: WSide) => w.units.filter((u) => u.side === side).map(fr).filter((f) => f.state === 'ok' || f.state === 'pinned').reduce((a, f) => a + f.str, 0);
  const shownOver = over && !pbUi.playing;
  const logShown = pbUi.playing ? w.log.filter((l) => !l.startsWith(`R${w.round - 1}:`) && !l.startsWith('Battle over')) : w.log;
  const waitingFor = [b.attacker, b.defender].filter((o) => !b.wegoReady?.includes(o)).map(name);
  const roundShown = over || film ? w.round - 1 : Math.min(w.round, MAX_ROUNDS);
  const rep = mySide && !over && !film && !pbUi.playing ? w.report?.[mySide] : undefined;
  /** Everybody who can fight goes to look, spread over the circle. */
  const search = () => {
    const go = my.filter((u) => (u.state === 'ok' || u.state === 'pinned') && stat(u).weapon && !stat(u).naval);
    setDraft((d) => ({ ...d, ...Object.fromEntries(go.map((u, i) => { const a = i * 2.4, r = go.length > 1 ? rep![2] * 0.6 * Math.sqrt((i + 0.5) / go.length) : 0; return [u.id, { k: 'move', to: [Math.max(150, Math.min(11850, Math.round(rep![0] + Math.sin(a) * r))), Math.max(150, Math.min(11850, Math.round(rep![1] + Math.cos(a) * r)))], speed: 'normal' } as Order]; })) }));
  };
  const sendReady = () => { act({ t: 'wegoOrders', battleId: b.id, orders: draft, ready: true }).then((ok) => { if (ok) { setDraft({}); setMode(null); } }); };
  const hh = `${String(Math.floor(cond.hour)).padStart(2, '0')}:${String(Math.floor((cond.hour % 1) * 60)).padStart(2, '0')}`;

  return (
    <div className="wego">
      <div className={'bfield wego-field' + (mode ? ' aiming' : '')}>
        <div ref={host} className="bfield-gl" />
        <div className="wego-top">
          <b data-tip={HELP.round}>{shownOver ? `Ended after round ${roundShown}` : `Round ${roundShown} / ${MAX_ROUNDS}`}</b>
          {!over && left !== null && <span className={'wego-clock' + (left <= 10 ? ' warn' : '')} data-tip={HELP.clock}>⏱ {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}
          <span className="muted">{hh} · {SKY_LABEL[cond.sky]} · <span data-tip={HELP.sight}>sight {Math.round((mySide ? w.visBy?.[mySide] ?? w.vis : w.vis) * 100)}%</span></span>
          {mySide && w.visBy && (w.visBy[mySide] ?? w.vis) > w.vis && <span className="wego-sat" data-tip="Your satellite's weather data halves the weather's effect on your troops' sight here."><Icon n="satellite" size={12} /> weather data</span>}
          {mySide && (w.flagship?.includes(mySide) || w.units.some((u) => u.side === mySide && u.type === 'carrier' && active(u))) && <span className="wego-sat" data-notr data-tip={say(FLAG.tip)}><Icon n="flag" size={12} /> {say(FLAG.name)}</span>}
          {mySide && w.recon?.includes(mySide) && <span className="wego-sat" data-tip="Your low-orbit satellite is passing over: enemy units in the open are spotted at the start of each round."><Icon n="satellite" size={12} /> recon pass</span>}
          <span className="wego-str" data-tip={mySide === 'D' ? HELP.strengthSeen : HELP.strength} style={{ color: `color-mix(in srgb, ${color(b.attacker)} 42%, #fff)` }}>{name(b.attacker)} {strength('A')}{mySide === 'D' ? ' seen' : ''}</span>
          <span className="wego-str" data-tip={mySide === 'A' ? HELP.strengthSeen : HELP.strength} style={{ color: `color-mix(in srgb, ${color(b.defender)} 42%, #fff)` }}>{name(b.defender)} {strength('D')}{mySide === 'A' ? ' seen' : ''}</span>
          {mode && <span className="wego-hint">{isArm(mode) ? <span data-notr>{armHint(mode)}</span> : <span>{MODE_HELP[mode]}</span>}{!matchMedia('(pointer: coarse)').matches && <> <span>{'· Esc to cancel'}</span></>}</span>}
        </div>
        {pbUi.playing && <div className="wego-play">
          <span>▶ {`Round ${w.round - 1} / ${MAX_ROUNDS}`}</span>
          <div className="wego-bar"><i style={{ width: `${(pbUi.step / STEPS) * 100}%` }} /></div>
          {[1, 2, 4].map((v) => <button key={v} className={'small' + (speed === v ? ' on' : '')} onClick={() => setSpeed(v)}>{v}×</button>)}
          <button className="small" aria-label="Skip" data-tip="Skip" onClick={() => ctl.current?.skip()}>⏭</button>
        </div>}
        <button className={'small wego-terrain' + (plan ? ' on' : '') + (pbUi.playing ? ' up' : '')} data-notr aria-pressed={plan} data-tip={say(TERRAIN_TIP)} onClick={() => setPlan(!plan)}><Icon n="compass" size={14} /> <span>{say(TERRAIN)}</span></button>
        {plan && !pbUi.playing && <TerrainKey field={field} type={lead?.type ?? 'infantry'} at={spot} from={selUnits[0] ? [selUnits[0].x, selUnits[0].y] : null} eta={eta} />}
        {shownOver && <div className="wego-over"><b>{w.result ? (w.result.winner === 'A' ? name(b.attacker) : name(b.defender)) : b.result ? name(b.result.winner) : ''} wins</b><span>{w.result?.reason ?? b.result?.reason}</span></div>}
      </div>
      <aside className="wego-side col">
        {film && <FilmBar f={film} again={() => ctl.current?.replay()} />}
        {myOwner && !over && (
          <ReadyBox b={b} owner={myOwner} playing={pbUi.playing} waitingFor={waitingFor} clock={clock} send={sendReady}>
            <small className="muted">{matchMedia('(pointer: coarse)').matches ? 'Tap a unit, pick an order, then tap the ground.' : 'Click a unit, pick an order, click the ground. Right-click: move / target. Shift-click: select more.'}</small>
          </ReadyBox>
        )}
        {!command && !over && !film && <span className="muted" data-notr>{lent ? say(WATCH.lent, { a: name(lent === 'A' ? b.attacker : b.defender) }) : say(WATCH.on)} {waitingFor.length > 0 && say(WATCH.wait, { a: waitingFor.join(', ') })}{!lent && <small className="wego-fog">{say(WATCH.fog)}</small>}</span>}
        {!command && !over && !film && <SupportPanel s={s} b={b} me={me} name={name} />}
        {command && !over && <ReinforcePanel s={s} b={b} me={me} />}
        {w.round > 1 && !pbUi.playing && !film && <button className="small" onClick={() => ctl.current?.replay()}>⟲ Replay round {w.round - 1}</button>}
        {rep && <div className="wego-scout" data-notr><b>{say(SCOUT.title)}</b><small>{say(command === 'A' ? SCOUT.go : SCOUT.wait)}</small>{canOrder && command === 'A' && <button className="small" onClick={search}>{say(SCOUT.search)}</button>}</div>}
        {canOrder && selUnits.length > 0 && (
          <div className="wego-orders">
            <div className="muted" style={{ fontSize: 12 }}>{selUnits.length} selected</div>
            <Magazines units={selUnits} tier={w.sm?.[mySide!] ?? 0} />
            <div className="wego-btns">
              <button className={mode === 'move' ? 'on' : ''} onClick={() => setMode('move')} data-tip={HELP.move}>Move</button>
              <button className={mode === 'fast' ? 'on' : ''} onClick={() => setMode('fast')} data-tip={HELP.fast}>Fast</button>
              <button className={mode === 'careful' ? 'on' : ''} onClick={() => setMode('careful')} data-tip={HELP.careful}>Careful</button>
              {hasGun && <button className={mode === 'assault' ? 'on' : ''} onClick={() => setMode('assault')} data-tip={HELP.assault}>Assault</button>}
              {hasGun && <button className={mode === 'overwatch' ? 'on' : ''} onClick={() => setMode('overwatch')} data-tip={HELP.overwatch}>Overwatch</button>}
              <button onClick={() => orderAll({ k: 'hold' })} data-tip={HELP.hold}>Hold</button>
              {!selUnits.every((u) => stat(u).naval) && <button onClick={() => orderAll({ k: 'dig' })} data-tip={HELP.dig}>Dig in</button>}
              <ArmButtons units={selUnits} land={TILES[b.tile].kind !== 'sea'} mode={mode} set={setMode} />
              {hasArty && <button className={mode === 'fire' ? 'on' : ''} onClick={() => setMode('fire')} data-tip={HELP.fire}>Fire mission</button>}
              {hasArty && <button className={mode === 'smoke' ? 'on' : ''} onClick={() => setMode('smoke')} data-tip={HELP.smoke}>Smoke</button>}
              <button className="danger" data-tip={HELP.retreat} onClick={() => orderAll({ k: 'retreat' })}>Retreat</button>
            </div>
          </div>
        )}
        {mySide && (
          <div className="wego-units">
            {my.map((u) => {
              const o = draft[u.id] ?? u.order;
              const f = fr(u);
              return (
                <div key={u.id} className={'wego-unit' + (sel.includes(u.id) ? ' sel' : '') + (f.state === 'dead' || f.state === 'gone' ? ' out' : '')}
                  onClick={(e) => setSel((sv) => (e.shiftKey ? (sv.includes(u.id) ? sv.filter((q) => q !== u.id) : [...sv, u.id]) : [u.id]))}
                  onDoubleClick={() => ctl.current?.focus(u.id)}>
                  <span className="hpbar" data-notr title={`HP ${hpOf(f.str)}`}><i style={{ width: `${hpOf(f.str)}%`, background: hpOf(f.str) > 60 ? '#1f7f42' : hpOf(f.str) > 30 ? '#8f6206' : '#c0281c' }} /><small>{hpOf(f.str)}</small></span>
                  <UnitIcon type={u.type} size={24} color={s.players.find((x) => x.id === me)?.color} />
                  <b>{UNITS[u.type].name}</b>
                  <small className={f.state === 'ok' ? 'muted' : 'warn'}>{STATE_ICON[f.state] || orderLabel(o, w)}{draft[u.id] ? ' •' : ''}{u.dug ? ` ⛏${u.dug}` : ''}</small>
                </div>
              );
            })}
            {w.air.filter((a) => a.side === mySide).map((a) => <div key={a.id} className={'wego-unit' + (a.alive ? '' : ' out')}><span className="hpbar"><Icon n="air" size={13} /></span><UnitIcon type={a.type} size={24} color={s.players.find((x) => x.id === me)?.color} /><b>{UNITS[a.type].name}</b><small className="muted">{a.alive ? 'Air strike each round' : 'Shot down'}</small></div>)}
          </div>
        )}
        <div className="wego-events">
          {logShown.slice(-8).map((l, i) => <div key={i}>{l}</div>)}
        </div>
      </aside>
    </div>
  );
}
