// The battle in the air: aircraft over the target of an escorted raid. Give orders while the sky stands still, press Ready,
// then watch ten seconds of flying play out. The rules are in shared/wego/sky.ts.
import { feel, handOf, touchOfEvent } from './haptic';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { KEPT } from './revive';
import { generateBattlefield } from '../shared/battlefield';
import { UNITS } from '../shared/data';
import type { Battle, GameState } from '../shared/types';
import { MAX_ROUNDS, STEPS, active, type Order, type WEvent, type WSide, type WUnit } from '../shared/wego/sim';
import { LEVELS, levelOf, missileRange, type Level } from '../shared/wego/sky';
import { battleConditions, SKY_LABEL, type Conditions } from '../shared/wego/conditions';
import { frameOf } from '../shared/wego/view';
import { createFieldScene } from './fieldScene';
import { fieldFx } from './fieldFx';
import { cloudBank, wordSprite } from './skyClouds';
import { Contrails } from './contrail';
import { Tracers, airMark, wreck as fallDown } from './airFx';
import { t as tr } from './i18n';
import { ReadyBox, TaskBar, useClock, useDraft, useTasks } from './battlePlan';
import { DMG, FOE, PLAY_S, ReinforcePanel, SupportPanel, WATCH, hpOf } from './WegoBattle';
import { buildUnit } from './globe/models';
import { loadUnitModels } from './globe/assets';
import { gearOf } from './globe/gear';
import { missile } from './globe/missiles';
import { onTouch } from './globe/pace';
import { PALE, Vapour } from './globe/vapour';
import { act } from './net';
import { HELP } from './help';
import { UnitIcon } from './icons';
import { say, type M } from './guide/say';
import { Outcome } from './Outcome';
import { UnitLine } from './UnitGuide';
import { FilmBar, type FilmCtl } from './FilmView';

const T = {
  fly: ['Fly to', '이동', 'Лететь', '飞往'], target: ['Attack', '공격', 'Атака', '攻击'], escort: ['Escort', '호위', 'Прикрыть', '护航'], evade: ['Evade', '회피', 'Уклонение', '规避'],
  hold: ['Patrol', '초계', 'Патруль', '巡逻'], bomb: ['Bomb run', '폭격 진입', 'На цель', '轰炸'], retreat: ['Break off', '이탈', 'Выйти из боя', '脱离'],
  flyTip: ['Fly to a point at the chosen height, then patrol there.', '고른 고도로 그 지점까지 날아가 초계해요.', 'Лететь в точку на выбранной высоте и патрулировать там.', '以所选高度飞往该点并在那里巡逻。'],
  targetTip: ['Chase one enemy. Missiles hit best from behind and from above.', '적 한 기를 쫓아요. 미사일은 뒤나 위에서 쏠 때 잘 맞아요.', 'Преследовать одну цель. Ракеты точнее сзади и сверху.', '追击一架敌机。从后方和上方发射导弹最准。'],
  escortTip: ['Stay with a friendly aircraft and take on the fighters that threaten it.', '아군 곁을 지키면서 위협하는 전투기를 상대해요.', 'Держаться рядом со своим и отбивать угрожающих ему истребителей.', '伴随友机，迎击威胁它的战斗机。'],
  evadeTip: ['Hard turns and flares: much harder to hit, but no shooting. Bombers get to the target later.', '급선회와 플레어로 훨씬 덜 맞지만 쏘지는 못해요. 폭격기는 목표에 늦게 도착해요.', 'Резкие виражи и ловушки: попасть гораздо труднее, но и стрелять нельзя. Бомбардировщики придут к цели позже.', '急转并投放干扰弹：更难被击中，但不能开火。轰炸机会更晚到达目标。'],
  holdTip: ['Circle here and take on whoever comes near.', '이 자리를 돌면서 다가오는 적을 상대해요.', 'Кружить здесь и встречать всех, кто приблизится.', '在此盘旋，迎击靠近的敌机。'],
  bombTip: ['Straight to the target and drop the bombs.', '목표로 곧장 날아가 폭탄을 떨어뜨려요.', 'Прямо к цели и сбросить бомбы.', '直飞目标投弹。'],
  retreatTip: ['Leave by your own edge. The aircraft is saved, but its mission is over.', '우리 쪽 끝으로 빠져나가요. 기체는 살지만 임무는 끝나요.', 'Уйти через свой край. Самолёт уцелеет, но задание прервано.', '从己方边缘撤离。飞机得以保全，但任务结束。'],
  flyHint: ['Tap the sky: fly there', '하늘을 누르면 그곳으로 날아가요', 'Коснитесь неба: лететь туда', '点按天空：飞往该处'],
  targetHint: ['Tap an enemy aircraft', '공격할 적기를 누르세요', 'Коснитесь самолёта противника', '点按敌机'],
  escortHint: ['Tap the aircraft to protect', '지킬 아군기를 누르세요', 'Коснитесь самолёта, который нужно прикрыть', '点按要保护的友机'],
  height: ['Height', '고도', 'Высота', '高度'], low: ['Low', '저고도', 'Малая', '低空'], mid: ['Middle', '중고도', 'Средняя', '中空'], high: ['High', '고고도', 'Большая', '高空'],
  heightTip: ['Shots from above hit more often. Climbing slows an aircraft down, diving speeds it up.', '위에서 쏘면 더 잘 맞아요. 올라가면 느려지고 내려가면 빨라져요.', 'Сверху попадать легче. Набор высоты замедляет, снижение разгоняет.', '居高射击更准。爬升会减速，俯冲会加速。'],
  heightNo: ['It follows the aircraft it was sent to', '맡은 기체의 고도를 따라가요', 'Держит высоту своей цели', '跟随目标飞机的高度'],
  how: ['Select an aircraft, then pick an order. With a fighter selected, tap an enemy to attack.', '기체를 고르고 명령을 내리세요. 전투기를 고른 채 적기를 누르면 공격해요.', 'Выберите самолёт и отдайте приказ. Если выбран истребитель, коснитесь врага, чтобы атаковать.', '选择飞机，再下达命令。选中战斗机时点按敌机即可攻击。'],
  goalA: ['Get a bomber to the target.', '폭격기를 한 대라도 목표까지 보내세요.', 'Доведите до цели хотя бы один бомбардировщик.', '让至少一架轰炸机抵达目标。'],
  goalD: ['Stop every bomber before it reaches the target.', '폭격기가 목표에 닿기 전에 모두 막으세요.', 'Остановите все бомбардировщики до цели.', '在轰炸机抵达目标前全部拦下。'],
  goalN: ['Escorted raid: the bombers must reach the target.', '호위 폭격: 폭격기가 목표에 닿아야 해요.', 'Налёт с прикрытием: бомбардировщики должны дойти до цели.', '护航空袭：轰炸机必须抵达目标。'],
  bombers: ['Bombers on the way: {n} · at the target: {t}', '비행 중인 폭격기 {n} · 목표 도달 {t}', 'Бомбардировщиков в пути: {n} · у цели: {t}', '途中轰炸机：{n} · 抵达目标：{t}'],
  msl: ['Missiles {n}', '미사일 {n}', 'Ракет: {n}', '导弹 {n}'], through: ['Bombs dropped', '폭격 성공', 'Бомбы сброшены', '已投弹'], left: ['Left', '이탈함', 'Ушёл', '已脱离'], down: ['Shot down', '격추', 'Сбит', '被击落'],
  goal: ['Target', '목표', 'Цель', '目标'], miss: ['Miss', '빗나감', 'Мимо', '未命中'], reach: ['missile range {n} km', '미사일 사거리 {n}km', 'дальность ракет {n} км', '导弹射程 {n} 公里'],
  reachTip: ['How far missiles can lock on in this weather and light. Cannon fire only within 900 m.', '지금 날씨와 밝기에서 미사일이 조준할 수 있는 거리예요. 기관포는 900 m 안에서만 쏴요.', 'На какой дальности ракеты захватывают цель при такой погоде и освещении. Пушки бьют только до 900 м.', '在当前天气和光线下导弹可锁定的距离。机炮仅在 900 米内开火。'],
  follow: ['Follow the fight', '전투 따라가기', 'Следить за боем', '跟随战斗'],
  km: ['km', 'km', 'км', 'km'],
  pick: ['{n} selected', '{n}기 선택', 'Выбрано: {n}', '已选 {n} 架'],
} satisfies Record<string, M>;
const LEVEL_NAME = [T.low, T.mid, T.high];
type Mode = null | 'fly' | 'target' | 'escort';
const HINT = { fly: T.flyHint, target: T.targetHint, escort: T.escortHint };
const hasLevel = (o: Order): o is Extract<Order, { k: 'fly' | 'hold' | 'evade' | 'bomb' }> => o.k === 'fly' || o.k === 'hold' || o.k === 'evade' || o.k === 'bomb';
const km = (alt: number) => (alt / 1000).toFixed(1);

/** World height of a flight level over the highest ground of the field. */
const RISE = 0.00052;

export function SkyBattle({ s, b, me, film, filmed, onPlaying }: { s: GameState; b: Battle; me: string; film?: FilmCtl; filmed?: Conditions; onPlaying?: (on: boolean) => void }) {
  const w = b.wego!;
  const actor = (o: string) => b.controller?.[o] ?? o;
  const command: WSide | null = actor(b.attacker) === me ? 'A' : actor(b.defender) === me ? 'D' : null;
  const lent = b.support?.find((x) => x.by === me)?.side ?? null, mySide: WSide | null = command ?? lent, feltBy = handOf(b, film?.me ?? me) ?? mySide;
  const myOwner = command === 'A' ? b.attacker : command === 'D' ? b.defender : null;
  const over = !!w.result || b.stage === 'done', canOrder = !!myOwner && !b.wegoReady?.includes(myOwner) && !over;
  const owner = (o: string) => s.players.find((p) => p.id === o), color = (o: string) => owner(o)?.color ?? '#888', name = (o: string) => owner(o)?.name ?? o;
  const cond = filmed ?? battleConditions(s, b.tile);

  const [draft, setDraft] = useDraft(b, canOrder), clock = useClock(s, b, over), { left } = clock;
  const [sel, setSel] = useState<string[]>([]), [mode, setMode] = useState<Mode>(null), [lvl, setLvl] = useState<Level | null>(null), [speed, setSpeed] = useState(1);
  const [gen, setGen] = useState(0);   // the scene is built again if the 3D context is lost for good
  const [free, setFree] = useState(false);   // the player has taken the camera
  const [pbUi, setPbUi] = useState({ playing: false, step: STEPS as number });
  useEffect(() => { setMode(null); }, [w.round]);
  const shown = useRef(false);
  useEffect(() => { onPlaying?.(pbUi.playing); if (shown.current && !pbUi.playing) film?.ended(); shown.current = pbUi.playing; }, [pbUi.playing]); // eslint-disable-line react-hooks/exhaustive-deps
  const host = useRef<HTMLDivElement>(null);
  const field = useMemo(() => generateBattlefield(b.tile, { from: w.from, cities: w.cities }), [b.id, b.tile]); // eslint-disable-line react-hooks/exhaustive-deps
  const tasks = useTasks(b, command, canOrder, draft, setDraft), planned = tasks.planned;
  const live = useRef({ w, draft: planned, sel, mode, mySide, feltBy, speed, canOrder, lvl });
  live.current = { w, draft: planned, sel, mode, mySide, feltBy, speed, canOrder, lvl };
  const ctl = useRef<{ replay: () => void; skip: () => void; focus: (id: string) => void; follow: () => void } | null>(null);

  const give = (make: (u: WUnit, i: number, n: number) => Order | null) => {
    const L = live.current, units = L.sel.map((id) => L.w.units.find((u) => u.id === id)!).filter((u) => u && active(u)), next: Record<string, Order> = {};
    units.forEach((u, i) => { const o = make(u, i, units.length); if (o) next[u.id] = o; });
    setDraft((d) => ({ ...d, ...next })); setMode(null);
  };
  const at = (u: WUnit): Level => live.current.lvl ?? levelOf(u.alt!);
  const flyTo = (p: [number, number]) => give((u, i, n) => ({ k: 'fly', to: [Math.round(p[0] + (n > 1 ? ((i % 3) - 1) * 450 : 0)), Math.round(p[1] + Math.floor(i / 3) * 450)], alt: at(u) }));
  const onUnit = (id: string) => {
    const L = live.current, t = L.w.units.find((u) => u.id === id)!, foe = !!L.mySide && t.side !== L.mySide;
    if (L.canOrder && L.sel.length && foe && L.mode !== 'escort') { give((u) => (u.type === 'fighter' ? { k: 'target', id } : null)); return; }
    if (L.canOrder && L.mode === 'escort' && !foe) { give((u) => (u.type === 'fighter' && u.id !== id ? { k: 'escort', id } : null)); return; }
    if (!foe) { setSel([id]); setLvl(null); setMode(null); }
  };
  const acts = useRef({ flyTo, onUnit }); acts.current = { flyTo, onUnit };

  useEffect(() => {
    const el = host.current!, lite = onTouch();
    const fs = createFieldScene(el, field, cond, () => setGen((n) => n + 1), true);
    const { scene, camera, controls, size } = fs;
    const unitsG = new THREE.Group(), ordersG = new THREE.Group(), fxG = new THREE.Group();
    ordersG.userData.unmirrored = true; fs.atmo.fires = fxG; fxG.userData.glows = true;
    scene.add(unitsG, ordersG, fxG);
    // the aircraft fly over the highest ground there is
    let top = 0; for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) top = Math.max(top, fs.toWorld((i / 24) * size * 1000, (j / 24) * size * 1000).y);
    const floor = top + 0.35, up = (alt: number) => floor + alt * RISE, aloft = (x: number, y: number, alt: number) => new THREE.Vector3(x / 1000 - size / 2, up(alt), y / 1000 - size / 2);
    const mid = up(LEVELS[1]), S0 = live.current.mySide === 'D' ? -1 : 1, eb = ((field.entry?.bearing ?? 180) * Math.PI) / 180;
    const back = Math.min(17, 10.5 / Math.min(1, Math.max(0.45, el.clientWidth / Math.max(1, el.clientHeight)) ** 0.7));
    camera.position.set(Math.sin(eb) * back * S0, mid + back * 0.42, -Math.cos(eb) * back * S0); controls.target.set(0, mid - 0.5, 0); controls.maxPolarAngle = 1.5;
    // up here one looks over the mist, not through it
    const fog = scene.fog as THREE.FogExp2; fog.density = Math.min(fog.density, 0.028);

    const F = fieldFx(fs.toWorld, fxG), UP = new THREE.Vector3(0, 1, 0), vapour = new Vapour(() => fs.atmo.daylight(), () => scene.fog); scene.add(vapour.mesh); fs.atmo.smoke = vapour;
    // the lines behind the wings show how each of them flew and how wide it turned
    const trails = new Contrails(lite, () => fs.atmo.daylight(), () => scene.fog), guns = new Tracers(), surface = (x: number, z: number) => Math.max(fs.heightAt(x, z), fs.sea ?? -Infinity); scene.add(trails.mesh); fxG.add(guns.mesh);
    const clouds = cloudBank(cond, floor, size, lite, fs.atmo.daylight()); scene.add(clouds);

    // ---- the target on the ground ----
    const goalAt = fs.toWorld(live.current.w.objective[0], live.current.w.objective[1], 0.03), goal = new THREE.Group(); goal.position.copy(goalAt); goal.userData.unmirrored = true;
    const raid = live.current.w.units.some((u) => u.type === 'bomber' && u.side === 'A');
    const amber = (o: number) => new THREE.MeshBasicMaterial({ color: 0xffb74d, transparent: true, opacity: o, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    goal.add(new THREE.Mesh(new THREE.RingGeometry(0.3, 0.33, 48).rotateX(-Math.PI / 2), amber(0.9)), new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 32).rotateX(-Math.PI / 2), amber(0.9)));
    const word = wordSprite(say(T.goal)); word.position.y = 0.2; goal.add(word); goal.visible = raid; scene.add(goal);

    // ---- the camera keeps the aircraft in view until the player takes it ----
    let hands = false; const take = (v: boolean) => { hands = v; setFree(v); };
    const eye = new THREE.Vector3(), aim = new THREE.Vector3(), way = new THREE.Vector3(), toEye = new THREE.Vector3(), right = new THREE.Vector3(), over3 = new THREE.Vector3(), rel = new THREE.Vector3(), box = new THREE.Box3(); let framed = false;
    const film3 = (dt: number, pts: THREE.Vector3[]) => {
      if (hands || !pts.length) return;
      box.setFromPoints(pts).getCenter(aim);
      const t = Math.tan((camera.fov * Math.PI) / 360), k = framed ? 1 - Math.exp(-dt * 0.9) : 1; framed = true;
      way.copy(camera.position).sub(controls.target); toEye.copy(way).normalize(); right.crossVectors(UP, toEye).normalize(); over3.crossVectors(toEye, right);
      // the distance at which each of them is inside the middle of the picture
      let d = 4.2; for (const p of pts) { rel.copy(p).sub(aim); d = Math.max(d, rel.dot(toEye) + Math.max((Math.abs(rel.dot(over3)) + 0.15) / (t * 0.66), (Math.abs(rel.dot(right)) + 0.3) / (t * camera.aspect * 0.88))); }
      d = Math.min(d, 26); aim.addScaledVector(over3, t * d * 0.13);
      const now = way.length(); eye.copy(controls.target).lerp(aim, k);
      controls.target.copy(eye); camera.position.copy(eye).add(way.setLength(now + (d - now) * k));
    };

    // ---- aircraft ----
    interface Rec { g: THREE.Group; model: THREE.Object3D; label: THREE.Sprite; ring: THREE.Mesh; key: string; roll: number; nose: number; lift: number; mark: ReturnType<typeof airMark>; tips: number; tint: THREE.Color; type: WUnit['type'] }
    const recs = new Map<string, Rec>(), ringGeo = new THREE.RingGeometry(0.27, 0.3, 40).rotateX(-Math.PI / 2);
    const modelOf = (u: Pick<WUnit, 'type' | 'owner'>) => { const m = buildUnit(u.type, color(u.owner), gearOf(owner(u.owner), u.type)); m.scale.setScalar(u.type === 'bomber' ? 0.42 : 0.5); m.rotation.order = 'YZX'; m.traverse((o) => { o.castShadow = false; }); return m; };
    void loadUnitModels().then(() => { for (const u of live.current.w.units) { const r = recs.get(u.id); if (!r) continue; const m = modelOf(u); m.rotation.copy(r.model.rotation); r.g.remove(r.model); r.g.add(m); r.model = m; } });
    const ensure = (u: WUnit) => {
      let r = recs.get(u.id); if (r) return r;
      const g = new THREE.Group(), model = modelOf(u), ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
      ring.visible = false;
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false, toneMapped: false, fog: false }));
      label.scale.set(0.1, 0.025, 1); label.position.y = 0.3; label.renderOrder = 5;
      g.add(model, ring, label); unitsG.add(g);
      const big = u.type === 'bomber', box = new THREE.Box3().setFromObject(model), mark = airMark(big, big ? 0.7 : 0.45, color(u.owner)); scene.add(mark.g);
      recs.set(u.id, r = { g, model, label, ring, key: '', roll: 0, nose: 0, lift: 0, mark, tips: Math.min(box.max.z, -box.min.z) * (big ? 0.42 : 0.94), tint: new THREE.Color(0xffffff).lerp(new THREE.Color(color(u.owner)), 0.42), type: u.type });
      return r;
    };
    const labelTex = (u: WUnit, mine: boolean, alt: number, small: boolean) => {
      const c = document.createElement('canvas'); c.width = small ? 128 : 256; c.height = small ? 28 : 64;
      const x = c.getContext('2d', KEPT)!, hp = hpOf(u.str);
      if (small) {
        x.fillStyle = 'rgba(8,12,20,.85)'; x.beginPath(); x.roundRect(2, 2, 124, 24, 8); x.fill(); x.strokeStyle = color(u.owner); x.lineWidth = 4; x.stroke();
        x.fillStyle = hp > 60 ? '#5cd17a' : hp > 30 ? '#f2c14e' : '#ef5a4a'; x.beginPath(); x.roundRect(9, 9, Math.max(6, (110 * hp) / 100), 10, 4); x.fill();
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
      }
      x.fillStyle = 'rgba(8,12,20,.88)'; x.beginPath(); x.roundRect(0, 6, 256, 52, 12); x.fill(); x.strokeStyle = color(u.owner); x.lineWidth = 4; x.stroke();
      x.fillStyle = 'rgba(255,255,255,.14)'; x.beginPath(); x.roundRect(14, 18, 74, 12, 4); x.fill();
      x.fillStyle = hp > 60 ? '#5cd17a' : hp > 30 ? '#f2c14e' : '#ef5a4a'; x.beginPath(); x.roundRect(14, 18, Math.max(4, (74 * hp) / 100), 12, 4); x.fill();
      x.fillStyle = '#f4f7fb'; x.textBaseline = 'middle'; x.font = 'bold 17px system-ui'; x.fillText(`HP ${hp}`, 14, 44);
      x.font = 'bold 22px system-ui'; x.fillText(`${km(alt)} ${say(T.km)}`, 102, 33, 80);
      if (!mine) { x.fillStyle = '#ffb8a0'; x.textAlign = 'right'; x.fillText(say(FOE), 246, 33, 62); }
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
    };

    const dirX = new THREE.Vector3(1, 0, 0), wingL = new THREE.Vector3(), wingR = new THREE.Vector3();
    // ---- playback of the last round ----
    const pb = { round: live.current.w.round, t: STEPS as number, playing: false, next: 0, down: new Map<string, number>() };
    let shots: { from: THREE.Vector3; b: string; s: number; until: number; o: THREE.Group; flame: THREE.Sprite; last: THREE.Vector3; way: THREE.Vector3 }[] = [];
    const endShots = () => { for (const m of shots) { fxG.remove(m.o); m.flame.material.dispose(); } shots = []; };
    const startPlayback = () => {
      const W = live.current.w; if (!Object.keys(W.track).length) return;
      endShots(); trails.clear(); guns.clear(); pb.t = 0; pb.playing = true; pb.next = 0; pb.down = new Map(W.events.filter((e) => e.k === 'kill').map((e) => [e.b!, e.s]));
    };
    /** Place, height, heading, and how it turns and climbs, at a moment of the round. */
    const poseAt = (u: WUnit, t: number) => {
      const tr = live.current.w.track[u.id], al = live.current.w.alts?.[u.id];
      if (!tr || !al || !pb.playing) return { x: u.x, y: u.y, alt: u.alt!, f: u.facing, turn: 0, climb: 0 };
      const n = al.length, f = Math.max(0, Math.min(n - 1, t)), i = Math.floor(f), j = Math.min(n - 1, i + 1), q = f - i, k = Math.max(0, i - 2), l = Math.min(n - 1, i + 3);
      const da = (a: number, c: number) => ((c - a + 540) % 360) - 180, mix = (a: number, c: number) => a + (c - a) * q;
      return { x: mix(tr[i * 3], tr[j * 3]), y: mix(tr[i * 3 + 1], tr[j * 3 + 1]), alt: mix(al[i], al[j]), f: tr[i * 3 + 2] + da(tr[i * 3 + 2], tr[j * 3 + 2]) * q, turn: l > k ? da(tr[k * 3 + 2], tr[l * 3 + 2]) / (l - k) : 0, climb: l > k ? (al[l] - al[k]) / (l - k) : 0 };
    };
    const placeOf = (id?: string) => { const u = id && live.current.w.units.find((x) => x.id === id); if (!u) return null; const p = poseAt(u, pb.t); return aloft(p.x, p.y, p.alt); };
    const typeOf = (id?: string) => live.current.w.units.find((x) => x.id === id)?.type;
    /** Burning, turning over and trailing smoke, down to the ground. */
    const wreck = (id: string) => {
      const u = live.current.w.units.find((x) => x.id === id), r = recs.get(id); if (!u || !r) return;
      const p = poseAt(u, pb.t), o = modelOf(u), a = (p.f * Math.PI) / 180, v = new THREE.Vector3(Math.sin(a) * 0.75, 0.05, -Math.cos(a) * 0.75), big = u.type === 'bomber';
      o.position.copy(aloft(p.x, p.y, p.alt)); o.rotation.set(r.model.rotation.x, r.model.rotation.y, r.model.rotation.z, 'YZX');
      fallDown(o, v, big, { fxG, add: F.add, puff: F.puff, vapour, ground: surface, wet: (x, z) => fs.sea !== null && fs.heightAt(x, z) <= fs.sea, pull: 0.85, size: 1 });
    };
    const playEvent = (e: WEvent) => {
      const touch = touchOfEvent(e, live.current.feltBy, (id) => live.current.w.units.find((x) => x.id === id)?.side);
      if (touch) setTimeout(() => feel(touch), e.k === 'bombs' ? 1200 : 0);   // the bombs take a moment to fall
      switch (e.k) {
        case 'launch': {
          const from = placeOf(e.a); if (!from) break;
          const o = new THREE.Group(), flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: F.glow, color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
          flame.position.x = -0.6; flame.scale.setScalar(0.8); o.add(missile('guard', color(live.current.w.units.find((u) => u.id === e.a)?.owner ?? '')), flame); o.scale.setScalar(0.2); o.position.copy(from); from.y -= 0.05;
          fxG.add(o); shots.push({ from, b: e.b!, s: e.s, until: Math.max(e.s + 1, e.until ?? e.s + 8), o, flame, last: from.clone(), way: new THREE.Vector3(1, 0, 0) });
          break;
        }
        case 'fire': {
          const a = placeOf(e.a), c = placeOf(e.b); if (!a || !c) break;
          const way = c.clone().sub(a).normalize(); a.addScaledVector(way, 0.16);
          // a short burst: eight rounds, from where he is to where the other one will be
          for (let k = 0; k < 8; k++) F.add({ o: new THREE.Object3D(), ttl: 0.01 + k * 0.06, life: 1, end: () => { const p = placeOf(e.a), q = placeOf(e.b); if (!p || !q) return; const to = q.clone().sub(p).normalize(); p.addScaledVector(to, 0.18); guns.shoot(p, q.add(new THREE.Vector3().randomDirection().multiplyScalar(0.07)).addScaledVector(to, 0.3), 5); if (k % 2) vapour.flash(p, 0.07); } });
          break;
        }
        case 'flares': { const c = placeOf(e.b); if (c) for (let k = 0; k < 6; k++) { const p = c.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, -0.05 - k * 0.03, (Math.random() - 0.5) * 0.3)); F.puff(p, 0xfff0c0, 0.09, 0.7 + k * 0.08, 0.3, true, -0.25); } break; }
        case 'loss': { const c = placeOf(e.b); if (c) { F.puff(c, 0xff8a3c, 0.3, 0.45); vapour.burst(c, UP, 0.15, 0.7); F.tag(c, `−${Math.min(100, DMG * (e.n ?? 1) + (e.n === 2 ? 1 : 0))}`, '#ff5a43', 1.6, 0.85); } break; }
        case 'miss': { const c = placeOf(e.b); if (c) { const p = c.clone().add(new THREE.Vector3(0.16, -0.12, 0.1)); vapour.burst(p, UP, 0.07, 0.4); F.tag(p.add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.25, 0)), say(T.miss), '#cfd8e3', 1.1, 0.5); } break; }
        case 'kill': { const c = placeOf(e.b); if (c) { F.puff(c, 0xff8a3c, 0.6, 0.7); vapour.burst(c, UP, typeOf(e.b) === 'bomber' ? 0.34 : 0.24); F.tag(c, `✖ ${say(T.down)}`, '#ff3b2f', 2.4, 0.9); wreck(e.b!); } break; }
        case 'bombs': {
          const c = placeOf(e.a); if (!c) break;
          const at0 = goalAt.clone(), u = live.current.w.units.find((x) => x.id === e.a)!, a = (u.facing * Math.PI) / 180, run = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
          for (let k = 0; k < 6; k++) {
            const o = missile('bomb', color(u.owner)).clone(), was = c.clone(), go = new THREE.Vector3(); o.scale.setScalar(0.17);
            const to = at0.clone().addScaledVector(run, (k - 2.5) * 0.16), from = c.clone().addScaledVector(run, (k - 2.5) * 0.05); fxG.add(o); o.position.copy(from);
            F.add({ o, ttl: 1.2 + k * 0.12, life: 1.2 + k * 0.12, tick: (q) => { const f = 1 - q; o.position.lerpVectors(from, to, f); o.position.y = from.y + (to.y - from.y) * f * f; if (go.copy(o.position).sub(was).lengthSq() > 1e-8) o.quaternion.setFromUnitVectors(dirX, go.normalize()); was.copy(o.position); }, end: () => { F.puff(to, 0xff9a4c, 0.5, 0.6); if (fs.sea !== null && to.y <= fs.sea + 0.05) vapour.fountain(to, UP, 0.24); vapour.blast(to, UP, 0.26, 1, fs.sea !== null && to.y <= fs.sea + 0.05); if (k === 5) vapour.burn(to, UP, 0.14, 6); } });
          }
          F.tag(c, say(T.through), '#ffc46b', 2.4, 0.9);
          break;
        }
        default: break;
      }
    };

    // ---- orders drawn in the sky ----
    let ordersKey = '';
    const line = (a: THREE.Vector3, c: THREE.Vector3, col: number, dashed: boolean, op = 0.95) => {
      const len = a.distanceTo(c), n = dashed ? Math.min(60, Math.max(1, Math.round(len / 0.2))) : 1, m = new THREE.MeshBasicMaterial({ color: col, fog: false, depthTest: false, transparent: true, opacity: op, toneMapped: false });
      const l = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.011, 0.011, (len / n) * (dashed ? 0.6 : 1), 6), m, n), q = new THREE.Quaternion().setFromUnitVectors(UP, c.clone().sub(a).normalize()), one = new THREE.Vector3(1, 1, 1), M4 = new THREE.Matrix4();
      for (let i = 0; i < n; i++) l.setMatrixAt(i, M4.compose(a.clone().lerp(c, (i + 0.5) / n), q, one));
      l.frustumCulled = false; l.renderOrder = 4; ordersG.add(l);
    };
    const mark = (p: THREE.Vector3, col: number) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide, toneMapped: false, fog: false })); m.position.copy(p); m.renderOrder = 4; ordersG.add(m); };
    const ground = (p: THREE.Vector3) => fs.toWorld((p.x + size / 2) * 1000, (p.z + size / 2) * 1000, 0.02);
    const COL = { fly: 0x6fb6ff, target: 0xff5a4a, escort: 0x7dff9a, bomb: 0xffb74d, retreat: 0xbbbbbb };
    const rebuildOrders = () => {
      for (const c of ordersG.children as THREE.Mesh[]) { c.geometry.dispose(); (c.material as THREE.Material).dispose(); } ordersG.clear();
      const L = live.current; if (!L.mySide || pb.playing || L.w.result) return;
      for (const u of L.w.units) {
        if (u.side !== L.mySide || !active(u)) continue;
        const o = L.draft[u.id] ?? u.order, here = aloft(u.x, u.y, u.alt!), old = !L.draft[u.id], other = 'id' in o ? L.w.units.find((x) => x.id === o.id && active(x)) : undefined;
        if (o.k === 'fly') { const p = aloft(o.to[0], o.to[1], LEVELS[o.alt ?? levelOf(u.alt!)]); line(here, p, COL.fly, old); mark(p, COL.fly); line(p, ground(p), COL.fly, true, 0.35); }
        else if ((o.k === 'target' || o.k === 'escort') && other) line(here, aloft(other.x, other.y, other.alt!), COL[o.k], old);
        else if (o.k === 'bomb') line(here, goalAt, COL.bomb, old);
        if (L.sel.includes(u.id)) line(here, ground(here), 0xffffff, true, 0.4);   // how high it is, and over what
      }
      // where a tap on the sky will send them
      if (L.mode === 'fly' && L.canOrder) {
        const u = L.w.units.find((x) => x.id === L.sel[0]), g = new THREE.GridHelper(size, 12, 0x6fb6ff, 0x6fb6ff), m = g.material as THREE.LineBasicMaterial; g.position.y = up(LEVELS[L.lvl ?? levelOf(u?.alt ?? 3000)]); m.transparent = true; m.opacity = 0.22; m.depthWrite = false; ordersG.add(g);
      }
    };

    // ---- every frame ----
    let uiT = 0, clockT = 0;
    fs.onFrame((dt) => {
      const L = live.current, W = L.w, my = L.mySide, quick = dt * Math.max(1, L.speed * 0.7), seen: Rec[] = []; clockT += dt;
      if (W.round !== pb.round) { pb.round = W.round; startPlayback(); }
      if (pb.playing) {
        pb.t += (dt * STEPS * L.speed) / PLAY_S;
        while (pb.next < W.events.length && W.events[pb.next].s <= pb.t) playEvent(W.events[pb.next++]);
        if (pb.t >= STEPS - 1) { while (pb.next < W.events.length) playEvent(W.events[pb.next++]); pb.playing = false; pb.t = STEPS; endShots(); }
      }
      uiT += dt;
      if (uiT > 0.2) { uiT = 0; setPbUi((p) => (p.playing === pb.playing && Math.abs(p.step - pb.t) < 0.5 ? p : { playing: pb.playing, step: pb.t })); }
      for (const u of W.units) {
        const r = ensure(u), out = u.state === 'gone' || u.state === 'dead';
        r.g.visible = !out || (pb.playing && !!W.track[u.id] && pb.t < (pb.down.get(u.id) ?? STEPS));
        r.mark.g.visible = r.g.visible; if (!r.g.visible) continue;
        const p = poseAt(u, pb.t); r.g.position.copy(aloft(p.x, p.y, p.alt)); r.model.position.y = pb.playing ? 0 : Math.sin(clockT * 1.1 + p.x) * 0.02;
        // leans into its turns and lifts its nose to climb
        const ease = Math.min(1, dt * 6); r.roll += (Math.max(-1.25, Math.min(1.25, p.turn * (u.type === 'bomber' ? 0.32 : 0.27))) - r.roll) * ease; r.nose += (Math.max(-0.5, Math.min(0.5, p.climb / 95)) - r.nose) * ease;
        r.model.rotation.set(r.roll, Math.PI / 2 - (p.f * Math.PI) / 180, r.nose, 'YZX');
        r.ring.visible = L.sel.includes(u.id) && !pb.playing;
        const q = r.g.position, a = (p.f * Math.PI) / 180, gy = surface(q.x, q.z); r.mark.lay(q.x, gy + 0.02, q.z, a - Math.PI / 2, 1.5);
        if (pb.playing) {
          const fx = Math.sin(a), fz = -Math.cos(a), c = Math.cos(r.roll) * r.tips, d = Math.sin(r.roll) * r.tips, big = u.type === 'bomber', bx = q.x - fx * 0.1, bz = q.z - fz * 0.1;
          trails.lay(u.id, wingL.set(bx + fz * c, q.y + d, bz - fx * c), wingR.set(bx - fz * c, q.y - d, bz + fx * c), big ? 0.75 : 0.45 + 0.55 * Math.min(1, Math.abs(r.roll)), r.tint, big ? 0.02 : 0.011, big ? 9 : 7);
        }
        const fr = frameOf(W, u, pb.t, pb.playing), mine = !my || u.side === my, small = pb.playing, key = `${fr.str}${small ? 's' : Math.round(p.alt / 200)}${mine}`;
        if (key !== r.key) { r.key = key; r.label.material.map?.dispose(); r.label.material.map = labelTex({ ...u, ...fr }, mine, p.alt, small); r.label.material.needsUpdate = true; if (small) r.label.scale.set(0.042, 0.0092, 1); else r.label.scale.set(0.1, 0.025, 1); }
        seen.push(r);
      }
      film3(quick, [...seen.map((r) => r.g.position), ...(raid && !pb.playing ? [goalAt] : [])]);
      // name plates never cover one another: the one behind moves up
      const half = Math.tan((camera.fov * Math.PI) / 360), plates: [number, number, number, number][] = [];
      for (const r of seen.map((q) => { const v = q.g.position.clone(); v.y += 0.3; v.project(camera); return { q, x: v.x * camera.aspect, y: v.y }; }).sort((a, c) => a.y - c.y)) {
        const w0 = r.q.label.scale.x / half, h0 = r.q.label.scale.y / half; let y = r.y, hit = true;
        for (let n = 0; hit && n < 12; n++) { hit = false; for (const [px, py, pw, ph] of plates) if (Math.abs(px - r.x) < (pw + w0) / 2 && Math.abs(py - y) < (ph + h0) / 2) { y = py + (ph + h0) / 2 + h0 * 0.08; hit = true; } }
        plates.push([r.x, y, w0, h0]); r.q.lift += ((y - r.y) / h0 - r.q.lift) * Math.min(1, dt * 8); r.q.label.center.set(0.5, 0.5 - r.q.lift);
      }
      shots = shots.filter((m) => {
        const to = placeOf(m.b), f = (pb.t - m.s) / (m.until - m.s);
        if (!to || f >= 1 || f < 0) { fxG.remove(m.o); m.flame.material.dispose(); return false; }
        const now = m.from.clone().lerp(to, f); now.y -= Math.sin(f * Math.PI) * 0.06;
        if (now.distanceToSquared(m.o.position) > 1e-6) m.way.copy(now).sub(m.o.position).normalize();
        m.o.position.copy(now); m.o.quaternion.setFromUnitVectors(dirX, m.way); m.flame.scale.setScalar(0.6 + Math.random() * 0.3);
        for (let k = 0; k < 6 && now.distanceTo(m.last) > 0.05; k++) { m.last.addScaledVector(now.clone().sub(m.last).normalize(), 0.05); vapour.smoke(m.last, UP, 0.07, PALE, 1.6, 0.6); }
        return true;
      });
      const ok = JSON.stringify([L.draft, L.sel, L.mode, L.lvl, L.canOrder, W.round, pb.playing, my, W.units.length]);
      if (ok !== ordersKey) { ordersKey = ok; rebuildOrders(); }
      word.visible = !pb.playing || pb.t < 8;
      F.step(quick); trails.update(pb.playing ? dt * L.speed : dt); guns.update(quick); vapour.update(quick, camera.position);
    });

    // ---- input: aircraft are small, so a tap takes the nearest one ----
    const dom = fs.renderer.domElement; let down: [number, number] | null = null;
    const under = (cx: number, cy: number, reach: number) => {
      const q = dom.getBoundingClientRect(), v = new THREE.Vector3(); let best: string | undefined, bd = reach;
      for (const [id, r] of recs) { if (!r.g.visible) continue; v.copy(r.g.position).project(camera); if (v.z > 1) continue; const d = Math.hypot(((v.x + 1) / 2) * q.width + q.left - cx, ((1 - v.y) / 2) * q.height + q.top - cy); if (d < bd) { bd = d; best = id; } }
      return best;
    };
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    const skyPoint = (cx: number, cy: number): [number, number] | null => {
      const q = dom.getBoundingClientRect(), L = live.current, u = L.w.units.find((x) => x.id === L.sel[0]); if (!u) return null;
      ndc.set(((cx - q.left) / q.width) * 2 - 1, -((cy - q.top) / q.height) * 2 + 1); ray.setFromCamera(ndc, camera);
      const hit = ray.ray.intersectPlane(new THREE.Plane(UP, -up(LEVELS[L.lvl ?? levelOf(u.alt!)])), new THREE.Vector3()); if (!hit) return null;
      const k = (v: number) => Math.max(500, Math.min(size * 1000 - 500, (v + size / 2) * 1000));
      return [k(hit.x), k(hit.z)];
    };
    const onDown = (e: PointerEvent) => { down = [e.clientX, e.clientY]; };
    const onMove = (e: PointerEvent) => { if (!hands && e.buttons && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) take(true); };
    const onWheel = () => { if (!hands) take(true); };
    dom.addEventListener('pointermove', onMove); dom.addEventListener('wheel', onWheel, { passive: true });
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) { down = null; return; }
      down = null; const L = live.current, id = under(e.clientX, e.clientY, L.mode === 'fly' ? 14 : e.pointerType === 'mouse' ? 32 : 44);
      if (pb.playing) return;
      if (L.canOrder && L.sel.length && !id && (L.mode === 'fly' || e.button === 2)) { const p = skyPoint(e.clientX, e.clientY); if (p) acts.current.flyTo(p); return; }
      if (id && L.mode === 'fly' && L.w.units.find((u) => u.id === id)!.side === L.mySide) { const p = skyPoint(e.clientX, e.clientY); if (p) acts.current.flyTo(p); return; }
      if (id && e.shiftKey && L.w.units.find((u) => u.id === id)!.side === L.mySide) { setSel((v) => (v.includes(id) ? v.filter((q) => q !== id) : [...v, id])); return; }
      if (id) acts.current.onUnit(id); else if (!L.mode) setSel([]);
    };
    const noMenu = (e: Event) => e.preventDefault();
    dom.addEventListener('pointerdown', onDown); dom.addEventListener('pointerup', onUp); dom.addEventListener('contextmenu', noMenu);
    ctl.current = {
      replay: startPlayback,
      skip: () => { if (pb.playing) { pb.next = live.current.w.events.length; pb.t = STEPS; pb.playing = false; endShots(); } },
      follow: () => take(false),
      focus: (id) => { take(true); const u = live.current.w.units.find((q) => q.id === id); if (u) { const p = aloft(u.x, u.y, u.alt!), d = camera.position.clone().sub(controls.target); controls.target.copy(p); camera.position.copy(p).add(d.setLength(Math.min(d.length(), 4))); } },
    };
    if (live.current.w.round > 1) startPlayback();   // joined right after a round: show it
    return () => { trails.dispose(); guns.mesh.dispose(); dom.removeEventListener('pointerdown', onDown); dom.removeEventListener('pointermove', onMove); dom.removeEventListener('wheel', onWheel); dom.removeEventListener('pointerup', onUp); dom.removeEventListener('contextmenu', noMenu); vapour.dispose(); fs.dispose(); ctl.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.id, b.tile, gen]);

  useEffect(() => {
    if (!mode) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setMode(null); } };
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true);
  }, [mode]);

  const mine = w.units.filter((u) => u.side === mySide), chosen = sel.map((id) => w.units.find((u) => u.id === id)!).filter((u) => u && active(u));
  const fr = (u: WUnit) => frameOf(w, u, pbUi.step, pbUi.playing), aliveNow = (u: WUnit) => { const f = fr(u); return f.state === 'ok' || f.state === 'pinned'; };
  const strength = (side: WSide) => w.units.filter((u) => u.side === side && aliveNow(u)).reduce((a, u) => a + fr(u).str, 0);
  const bombers = w.units.filter((u) => u.type === 'bomber' && u.side === 'A'), flying = bombers.filter(aliveNow).length, hit = pbUi.playing ? w.events.filter((e) => e.k === 'bombs' && e.s <= pbUi.step).length + bombers.filter((u) => u.through && w.before?.[u.id]?.[1] === 'gone').length : bombers.filter((u) => u.through).length;
  const winner = w.result ? (w.result.winner === 'A' ? b.attacker : b.defender) : b.result?.winner ?? '';
  const shownOver = over && !pbUi.playing, logShown = pbUi.playing ? w.log.filter((l) => !l.startsWith(`R${w.round - 1}:`) && !l.startsWith('Battle over')) : w.log;
  const waitingFor = [b.attacker, b.defender].filter((o) => !b.wegoReady?.includes(o)).map(name), roundShown = over || film ? w.round - 1 : Math.min(w.round, MAX_ROUNDS);
  const orderOf = (u: WUnit) => planned[u.id] ?? u.order, orderName = (u: WUnit) => { const o = orderOf(u); return say(T[o.k as 'fly'] ?? T.hold); };
  const state = (u: WUnit) => { const f = fr(u); return f.state === 'dead' ? say(T.down) : f.state === 'gone' ? say(u.through ? T.through : T.left) : null; };
  const fighters = chosen.some((u) => u.type === 'fighter'), heavies = chosen.some((u) => u.type === 'bomber');
  const canLevel = mode === 'fly' || chosen.some((u) => hasLevel(orderOf(u))), first = chosen[0], fo = first && orderOf(first);
  const levelNow: Level | null = !first ? null : lvl ?? (fo && hasLevel(fo) && fo.alt !== undefined ? fo.alt : levelOf(first.alt!));
  const setLevel = (l: Level) => { setLvl(l); if (mode !== 'fly') setDraft((d) => ({ ...d, ...Object.fromEntries(chosen.map((u) => [u.id, d[u.id] ?? orderOf(u)] as const).filter(([, o]) => hasLevel(o)).map(([id, o]) => [id, { ...o, alt: l } as Order])) })); };
  const send = () => { act({ t: 'wegoOrders', battleId: b.id, orders: draft, tasks: tasks.said, ready: true }).then((ok) => { if (ok) { setDraft({}); setMode(null); } }); };
  const hh = `${String(Math.floor(cond.hour)).padStart(2, '0')}:${String(Math.floor((cond.hour % 1) * 60)).padStart(2, '0')}`;
  const Btn = ({ m, tip, on, go }: { m: M; tip: M; on?: boolean; go: () => void }) => <button className={on ? 'on' : ''} aria-pressed={on} data-tip={say(tip)} onClick={go}>{say(m)}</button>;

  return (
    <div className="wego sky">
      <div className={'bfield wego-field' + (mode ? ' aiming' : '')}>
        <div ref={host} className="bfield-gl" />
        <div className="wego-top">
          <b data-tip={HELP.round}>{shownOver ? `Ended after round ${roundShown}` : `Round ${roundShown} / ${MAX_ROUNDS}`}</b>
          {!over && left !== null && <span className={'wego-clock' + (left <= 10 ? ' warn' : '')} data-tip={HELP.clock}>⏱ {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}
          <span className="muted">{hh} · {SKY_LABEL[cond.sky]} · <span data-notr data-tip={say(T.reachTip)}>{say(T.reach, { n: (missileRange(w.vis) / 1000).toFixed(1) })}</span></span>
          <span className="wego-str" data-tip={HELP.strength} style={{ color: `color-mix(in srgb, ${color(b.attacker)} 42%, #fff)` }}>{name(b.attacker)} {strength('A')}</span>
          <span className="wego-str" data-tip={HELP.strength} style={{ color: `color-mix(in srgb, ${color(b.defender)} 42%, #fff)` }}>{name(b.defender)} {strength('D')}</span>
          {mode && <span className="wego-hint" data-notr>{say(HINT[mode])}</span>}
        </div>
        {free && <button className="small sky-follow" data-notr onClick={() => ctl.current?.follow()}>🎥 {say(T.follow)}</button>}
        {pbUi.playing && <div className="wego-play">
          <span>▶ {`Round ${w.round - 1} / ${MAX_ROUNDS}`}</span>
          <div className="wego-bar"><i style={{ width: `${(pbUi.step / STEPS) * 100}%` }} /></div>
          {[1, 2, 4].map((v) => <button key={v} className={'small' + (speed === v ? ' on' : '')} onClick={() => setSpeed(v)}>{v}×</button>)}
          <button className="small" aria-label="Skip" data-tip="Skip" onClick={() => ctl.current?.skip()}>⏭</button>
        </div>}
        {shownOver && (w.result || b.result) && <Outcome won={me === b.attacker || me === b.defender ? winner === me : null} by={name(winner)} reason={w.result?.reason ?? b.result?.reason} />}
      </div>
      <aside className="wego-side col">
        {film && <FilmBar f={film} again={() => ctl.current?.replay()} />}
        {myOwner && !over && <ReadyBox b={b} owner={myOwner} playing={pbUi.playing} waitingFor={waitingFor} clock={clock} send={send} />}
        {!command && !over && !film && <span className="muted" data-notr>{lent ? say(WATCH.lent, { a: name(lent === 'A' ? b.attacker : b.defender) }) : say(WATCH.on)} {waitingFor.length > 0 && say(WATCH.wait, { a: waitingFor.join(', ') })}</span>}
        {canOrder && !pbUi.playing && (
          <TaskBar units={mine} sel={sel} setSel={setSel} plan={tasks} sky>
            <div className="wego-btns">
              {heavies && mySide === 'A' && <Btn m={T.bomb} tip={T.bombTip} on={fo?.k === 'bomb'} go={() => give((u) => (u.type === 'bomber' ? { k: 'bomb', alt: at(u) } : null))} />}
              {fighters && <Btn m={T.target} tip={T.targetTip} on={mode === 'target' || (!mode && fo?.k === 'target')} go={() => setMode('target')} />}
              {fighters && <Btn m={T.escort} tip={T.escortTip} on={mode === 'escort' || (!mode && fo?.k === 'escort')} go={() => setMode('escort')} />}
              <Btn m={T.evade} tip={T.evadeTip} on={!mode && fo?.k === 'evade'} go={() => give(() => ({ k: 'evade' }))} />
              <Btn m={T.fly} tip={T.flyTip} on={mode === 'fly' || (!mode && fo?.k === 'fly')} go={() => setMode('fly')} />
              <Btn m={T.hold} tip={T.holdTip} on={!mode && fo?.k === 'hold'} go={() => give((u) => ({ k: 'hold', alt: at(u) }))} />
              <button className="danger" data-tip={say(T.retreatTip)} onClick={() => give(() => ({ k: 'retreat' }))}>{say(T.retreat)}</button>
            </div>
            <div className="sky-level" role="group" aria-label={say(T.height)} data-tip={say(canLevel ? T.heightTip : T.heightNo)}><small>{say(T.height)}</small>
              {([0, 1, 2] as Level[]).map((l) => <button key={l} className={'small' + (canLevel && levelNow === l ? ' on' : '')} disabled={!canLevel} aria-pressed={canLevel && levelNow === l} onClick={() => setLevel(l)}>{say(LEVEL_NAME[l])}</button>)}</div>
          </TaskBar>
        )}
        {bombers.length > 0 && !over && <div className="sky-goal" data-notr><b>{say(mySide === 'A' ? T.goalA : mySide === 'D' ? T.goalD : T.goalN)}</b><small>{say(T.bombers, { n: flying, t: hit })}</small></div>}
        {sel.length > 0 && <div className="ug-lines">{[...new Set(mine.filter((u) => sel.includes(u.id)).map((u) => u.type))].slice(0, 3).map((t) => <UnitLine key={t} u={t} own color={s.players.find((x) => x.id === me)?.color} />)}</div>}
        {mySide && (
          <div className="wego-units" data-notr>
            {mine.map((u) => { const f = fr(u), gone = state(u); return (
              <div key={u.id} className={'wego-unit' + (sel.includes(u.id) ? ' sel' : '') + (gone ? ' out' : '')}
                onClick={() => { if (gone) return; setLvl(null); if (mode === 'escort' && canOrder && !sel.includes(u.id)) { onUnit(u.id); return; } setMode(null); setSel((v) => (v.includes(u.id) ? v.filter((q) => q !== u.id) : [...v, u.id])); }} onDoubleClick={() => ctl.current?.focus(u.id)}>
                <span className="hpbar" title={`HP ${hpOf(f.str)}`}><i style={{ width: `${hpOf(f.str)}%`, background: hpOf(f.str) > 60 ? '#1f7f42' : hpOf(f.str) > 30 ? '#8f6206' : '#c0281c' }} /><small>{hpOf(f.str)}</small></span>
                <UnitIcon type={u.type} size={24} color={color(u.owner)} />
                <b>{tr(UNITS[u.type].name)}</b>
                <small className="muted">{gone ?? <>{orderName(u)}{draft[u.id] ? ' •' : ''}{u.msl !== undefined && !pbUi.playing && <> · {say(T.msl, { n: u.msl })}</>}</>}</small>
              </div>); })}
          </div>
        )}
        {!command && !over && !film && <SupportPanel s={s} b={b} me={me} name={name} />}
        {command && !over && <ReinforcePanel s={s} b={b} me={me} />}
        {w.round > 1 && !pbUi.playing && !film && <button className="small" onClick={() => ctl.current?.replay()}>⟲ Replay round {w.round - 1}</button>}
        <div className="wego-events">{logShown.slice(-8).map((l, i) => <div key={i}>{l}</div>)}</div>
      </aside>
    </div>
  );
}
