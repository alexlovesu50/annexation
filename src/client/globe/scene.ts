// Three.js globe scene: textured earth, atmosphere, 3D unit models, animated moves and battle effects.
import * as THREE from 'three';
import { KEPT, watchContext } from '../revive';
import { clearPart } from '../clear';
import { Frost } from './frost';
import { mapFrozen, onTouch, SHARP, Sharpness, skipFrame, watchPanels } from './pace';
import { discsOf, heart, place, roomOf, type Disc, type Room } from './layout';
import { pool, RIM, type Site } from './pools';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MAP, TILES } from '../../shared/map';
import { UNITS, UNIT_ORDER } from '../../shared/data';
import { facesOf, folkOf, type Folk } from '../../shared/people';
import type { AirEvent, Nuke, RadarSite, Satellite, TileState, Unit, UnitType, PlantKind } from '../../shared/types';
import { groundPoint, satCoverage } from '../../shared/engine/space';
import { built } from './ready';
import { breathe, steps } from './steps';
import { skins } from './skins';
import { arcPoint, frameAt, lonLatToVec, mapToVec, outlinePoints, pickTile, tileGeoms, tilePoint, tileVec, vecToMap } from './geo';
import { badge, flagBadge, buildUnit, markBadge, UNIT_LENGTH, type Mark } from './models';
import { realStructure, spinParts } from './assets';
import type { Gear } from './gear';
import { buildLandmark, landmarkPlot } from './landmarks';
import { culturalQuarter } from './culture';
import { hallsAt } from '../culture';
import { orbitLine, SKY } from './orbitLine';
import { pathOf, Volley } from './volley';
import { missile } from './missiles';
import type { Strike } from '../strikes';
import { Borders, fatLine } from './borders';
import { groundMaterial } from './ground';
import { followed, mapGone, mapMoved } from '../mapSpots';
import { SeaMirror } from './seaMirror';
import { breath, Glow, shine, shining } from './glow';
import { poolOfLight } from './marks';
import { GLOBE, gradeTo } from './grade';
import { Air, Mist } from './air';
import { Woods } from './woods';
import { farthest, Space } from './space';
import { loadRelief, rise, Terrain } from './terrain';
import { layOn, onFoot, slopeUnder } from '../lie';
import { Rig, room as reachOf } from './rig';
import { JOINTS } from './limbs';
import { Garrison } from '../soldiers/garrison';
import { ease, rolled, Steer } from '../steer';
import { C, piece, plot, roomUnder, groundUnder } from './look';
import { park } from './park';
import { daylight, skyOver } from './finish';
import { circuit, pose, type Flight } from './flight';
import type { LandmarkId } from '../../shared/landmarks';
import type { TownScar } from '../../shared/engine/scars';
import { animateRadars, rigRadar, type RadarRig } from './radar';
import { Fx } from './fx';
import { airbase, bunker, emptyAnim, enrichment, farm, fishery, launchPad, mine, nuclearPlant, pumpjack, radar, renewablePlant, rig, thermalPlant, type Animated } from './facilities';
import type { EarthImages } from './assets';
import type { Hit } from '../holdings';
import { cityModel, cityRoom, forgetScars, styleOf } from './cities';
import { Life, livesOf, type Haunt } from './life';
import { PALE, SMOKE } from './vapour';
import { TEX_H, TEX_W } from './paint';
import { look } from '../land';
import { overGlobe } from './hearing';

const markerScale = (t: number) => Math.max(0.6, Math.min(1.35, 0.55 + Math.sqrt(TILES[t].area) * 0.45));
/** Ships are drawn to one scale on every sea, so that a kind is known by its size. */
const AT_SEA = 1.1, SEA_SIZES = [1, 0.9, 0.8, 0.7, 0.6];
/** Half the beam of a ship against half its length, with some water around it. */
const beam = (type: UnitType) => (type === 'carrier' ? 0.3 : 0.18);
const ORDER = new Map(UNIT_ORDER.map((t, i) => [t, i]));
const UNIT_SIZE = 0.015;
/** Plots rest just above the frontiers drawn on the ground. */
const LIFT = 1.0009, POOL = 0.0003;
/** Sizes to try, so that everything keeps inside its territory. */
const SIZES = [1, 0.9, 0.8, 0.72, 0.64, 0.56, 0.5, 0.44];
/** Units are drawn this much larger than the layout grid unit, so they can be told apart from orbit. */
const MODEL = UNIT_SIZE * 1.8;
/** Height of a soldier. */
const TALL = MODEL * 0.58;

export interface Move { ids: string[]; from: number; to: number; owner: string; type: UnitType; count: number }
interface Mover { obj: THREE.Object3D; a: THREE.Vector3; b: THREE.Vector3; lift: number; t: number; dur: number; ids: string[]; trail: THREE.Line; air: boolean; to: number; type: UnitType; ground: boolean; owner: string; joints?: Rig | null; squad?: string; under?: boolean }
const EAST = new THREE.Vector3(1, 0, 0);
interface Shot { a: THREE.Vector3; b: THREE.Vector3; lift: number; t: number; dur: number; head: THREE.Object3D; glow: THREE.SpriteMaterial; color: number; done: () => void }
interface Flyer extends Flight { obj: THREE.Object3D; tile: number; puff: number }

interface Stack { owner: string; type: UnitType; n: number; half: number; r: number; bow?: { x: number; y: number }; x: number; y: number; fx: number; fy: number; /** a vehicle: where its enemy is, and how far its model stands off the middle so that the gun keeps inside the frontier */ way?: { x: number; y: number }; off?: { x: number; z: number } }
/** A vehicle on the globe whose turret is still on its way round. */
interface Laid { joints: Rig; key: string; type: UnitType; obj: THREE.Object3D; way: THREE.Vector3 | null }
/** A territory laid flat round its centre: its room, and the way from there back to the globe. */
interface Ground { room: Room; at: (x: number, y: number, r?: number) => THREE.Vector3; flat: (v: THREE.Vector3) => { x: number; y: number }; east: THREE.Vector3; north: THREE.Vector3; peaks: Disc[] }
const grounds = new Map<number, Ground>();
export function groundOf(t: number): Ground {
  let g = grounds.get(t);
  if (g) return g;
  const c = tileVec(t), { east, north } = frameAt(c);
  const flat = (v: THREE.Vector3) => { const l = v.length(); return { x: v.dot(east) / l, y: v.dot(north) / l }; };
  const at = (x: number, y: number) => east.clone().multiplyScalar(x).addScaledVector(north, y).addScaledVector(c, Math.sqrt(Math.max(0, 1 - x * x - y * y))), up = (x: number, y: number, r = 1) => { const v = at(x, y); return v.multiplyScalar(r + rise(v)); };   // on the ground, mountains and all
  const room = roomOf(tileGeoms()[t].main.map((r) => r.map(([x, y]): [number, number] => { const p = flat(mapToVec(x, y)); return [p.x, p.y]; })));
  const peaks = MAP.mountainMarks.map((m) => mapToVec(m.x, m.y)).filter((v) => v.dot(c) > 0.9).map((v) => ({ ...flat(v), r: MODEL * 0.28 }));
  g = { room, at: up, flat, east, north, peaks }; grounds.set(t, g); return g;
}

/** The highest ground (from the middle of the earth) under a round site. */
function highest(g: Ground, p: Disc | { x: number; y: number }, r: number) {
  let top = g.at(p.x, p.y).length();
  for (const [q, n] of [[0.5, 6], [0.92, 12]]) for (let i = 0; i < n; i++) { const a = (i * 2 * Math.PI) / n; top = Math.max(top, g.at(p.x + Math.sin(a) * r * q, p.y + Math.cos(a) * r * q).length()); }
  return top;
}
/** The ground of a nation's sites: level under each of them, with a bank down to the land around. */
function levelled(g: Ground, sites: Site[], x: number, y: number, h: number) {
  const v = g.at(x, y), low = v.length(); let top = low;
  for (const s of sites) if (s.level) {
    let u = Math.max(0, Math.min(1, (1.13 - Math.hypot(x - s.x, y - s.y) / s.r) / 0.17)); if (!u) continue;
    for (const o of sites) if (o !== s) u *= Math.max(0, Math.min(1, (Math.hypot(x - o.x, y - o.y) - o.r) / (s.r * 0.09)));   // not onto its neighbours
    top = Math.max(top, low + (s.level - low) * u * u * (3 - 2 * u));
  }
  return v.multiplyScalar((top / low) * h);
}

/** Night (0 to 1), the lights of cities (1: as usual), ash in the air (0 to 1). */
export interface Mood { night: number; lamps: number; ash: number }
export const DAY: Mood = { night: 0, lamps: 1, ash: 0 };
const strip = (o: THREE.Object3D) => o.traverse((m) => (m as THREE.Mesh).geometry?.dispose());
export class GlobeScene {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  baseCanvas: HTMLCanvasElement;
  baseTex: THREE.CanvasTexture;
  private globe: THREE.Mesh;
  private clouds: THREE.Mesh;
  private units = new THREE.Group();
  private facilities = new THREE.Group();
  /** Cars, people and small things in the towns, near by only. */
  private overhead = new THREE.Group();   // weather, pirates, radiation
  private marked: Mark[] = [];
  private put = new Map<number, Disc[]>();   // where the units of a territory stand
  private facAnim: Animated = emptyAnim();
  private radarRigs: RadarRig[] = [];
  private facKey = '';
  private movers: Mover[] = [];
  /** The infantry: every man on his own. */
  readonly garrison = new Garrison(rise); private marches = 0;
  private alert: Record<string, number> = {};
  private foes: Record<string, number> = {};
  private guns: Laid[] = []; private turning: Laid[] = []; private looks = new Map<string, THREE.Vector3>();
  private flyers: Flyer[] = [];
  private shots: Shot[] = [];
  private bobbers: { obj: THREE.Object3D; base: THREE.Vector3; up: THREE.Vector3; ph: number }[] = [];
  private fx = new Fx(() => this.daylight());
  private volley = new Volley(this.scene, this.fx, glowTexture);
  private hoverLine?: THREE.Object3D;
  private selLine?: THREE.Object3D;
  private borders = new Borders();
  private ground: ReturnType<typeof groundMaterial>;
  private terrain: Terrain;
  private mirror = new SeaMirror();
  private life = new Life(this.mirror.uniforms);
  private woods: Woods;
  /** Mist near the ground; phones go without. */
  private mist = onTouch() ? null : new Mist();
  private glow = new Glow(true);
  private haze = new Air();
  private space = new Space();
  private sunward = new THREE.Vector3(0, 0, 1);
  private afloat: THREE.Object3D[] = [];   // ships on the sea
  private key = new THREE.DirectionalLight(0xfff1dc, 2.5);
  private sky = new THREE.HemisphereLight(0xcfe2ff, 0x9a8a6c, 1.05);
  private rim = new THREE.DirectionalLight(0x7fb0ff, 0.7);
  private battleRings = new Map<number, THREE.Mesh>();
  private sats = new THREE.Group();
  private satSpin: THREE.Object3D[] = [];
  private battleTimer = 0;
  private moving = new Set<string>();
  /** Ground the facilities and city skylines take up on each tile (world positions and radii), kept clear of units. */
  private occupied = new Map<number, Disc[]>();
  private fits = new Map<number, { same: string; fit: ReturnType<typeof place> }>();
  private pools = new Map<string, THREE.Object3D>();
  private stands = new Map<number, { same: string; list: Stack[]; fit: ReturnType<typeof place> }>();
  private lastUnits: Record<string, Unit> = {};
  private colors: Record<string, string> = {};
  private unitsDirty = false;
  private fly?: { from: THREE.Vector3; to: THREE.Vector3; dist0: number; dist1: number; t: number; dur: number; soft?: boolean; lean?: [number, number]; turn?: [number, number] };
  /** How far the camera leans back from straight down at the least, and the way it looks, in radians from north: a film sets them. */
  private lean = 0; private turned = 0;
  private raf = 0;
  private clock = new THREE.Clock();
  private time = 0;        // seconds of animation shown (stands still while the map is held)
  private drawn = 0;       // when the last frame was drawn
  private frost = new Frost();
  private lively = 0;      // the camera is moving or a finger is on the map until then
  private unwatch = () => {};
  private unwatchContext = () => {};
  /** The painted map may be gone (back from another app): paint it again. */
  onRepaint?: () => void;
  /** The browser did not give the 3D context back: a new scene is needed. */
  onDead?: () => void;
  private ro: ResizeObserver;
  private ray = new THREE.Raycaster();
  // place names: crisp HTML text placed over the globe each frame, more appear as you zoom in
  private labelHost = document.createElement('div');
  private under = new Map<number, THREE.Vector3>();   // names stand below the buildings of their territory
  private labels: { tile: number; el: HTMLSpanElement; at: THREE.Vector3; w0: THREE.Vector3; w1: THREE.Vector3; area: number; wide: number; on: boolean; cap?: boolean; site?: number; solo?: boolean }[] = [];
  private labelKey = '';
  setLabels(items: { tile: number; text: string; sub?: string; at?: [number, number]; span?: number }[]) {
    this.labelHost.textContent = '';
    this.labels = items.map(({ tile, text, sub, at, span = 0 }) => {
      // an islet has a name of its own (tile -1): it shows from about as near as a territory `span` wide
      const t = at ? { x: at[0], y: at[1], area: 0 } : TILES[tile], [x0, , x1] = at ? [at[0] - span / 2, 0, at[0] + span / 2] : tileGeoms()[tile].core;
      const el = document.createElement('span');
      el.className = 'glabel';
      const name = document.createElement('span'); name.textContent = text; el.appendChild(name);
      if (sub) { const s = document.createElement('small'); s.textContent = sub; el.appendChild(s); }
      el.style.display = 'none';
      this.labelHost.appendChild(el);
      return { tile, el, at: mapToVec(t.x, t.y, 1.004), w0: mapToVec(x0, t.y, 1.004), w1: mapToVec(x1, t.y, 1.004), area: t.area, wide: [...text].reduce((s, ch) => s + (ch > '\u1100' ? 11.5 : 6.4), 10), on: false };
    });
    this.labelKey = '';
  }
  /** What free territories offer while cities are being placed: little signs under the names, `wide` pixels across. */
  setSites(sites: Map<number, { html: string; wide: number }>) {
    for (const L of this.labels) {
      const x = sites.get(L.tile);
      if (!x && L.site === undefined) continue;
      L.el.querySelector('.gsite')?.remove(); L.site = x?.wide; L.solo = false;
      L.el.classList.remove('solo');
      if (x) { const e = document.createElement('span'); e.className = 'gsite'; e.innerHTML = x.html; L.el.appendChild(e); }
    }
    this.labelKey = '';
  }
  /** The capitals' names: gold, marked, and the first to find room. */
  setCapitals(tiles: number[], word: string, founders: number[] = []) {
    for (const L of this.labels) {
      const cap = tiles.includes(L.tile), gold = founders.includes(L.tile), motes = L.el.querySelector('.gmotes');
      // a founding member's: a gilded sign, and specks of gold drifting up from it
      if (gold !== !!motes) { L.el.classList.toggle('founder', gold); motes?.remove(); if (gold) { const m = document.createElement('span'); m.className = 'gmotes'; m.innerHTML = '<i></i><i></i><i></i><i></i><i></i>'; L.el.append(m); } }
      const tag = L.el.querySelector('em');
      if (cap === !!L.cap && (!cap || tag?.textContent === word)) continue;
      L.cap = cap; tag?.remove(); L.el.classList.toggle('cap', cap);
      if (cap) { const e = document.createElement('em'); e.textContent = word; L.el.prepend(e); }
    }
    this.labelKey = '';
  }
  // little signs over buildings: the one just tapped, and the kind being looked up in the list of buildings
  private pins: { el: HTMLElement; at: THREE.Vector3; tag?: number }[] = [];
  private built = new Map<string, THREE.Vector3>();
  private pin(text: string, at: THREE.Vector3, tag?: number) {
    const el = document.createElement('span');
    el.className = 'gpin' + (tag === undefined ? '' : ' tag'); el.textContent = text; el.style.visibility = 'hidden';
    this.labelHost.appendChild(el); this.pins.push({ el, at, tag });
  }
  private spot(tile: number, h: Hit) { const at = this.built.get(`${tile}:${h.kind}:${h.design ?? ''}`) ?? tileVec(tile); return at.clone().multiplyScalar(1.012); }

  /** Name what was tapped, for a few seconds. */
  setTag(tile: number | null, text = '', hit?: Hit) {
    if (tile !== null && !hit) return;
    if (tile === null || this.pins.length) { for (const p of this.pins) p.el.remove(); this.pins = []; }
    if (tile === null || !hit) return;
    this.pin(text, this.spot(tile, hit), tile);
    const el = this.pins.at(-1)!.el; el.addEventListener('animationend', () => { this.pins = this.pins.filter((p) => p.el !== el); el.remove(); });
  }
  get tagged() { return this.pins.find((p) => p.tag !== undefined)?.tag ?? null; }
  private placePins() {
    if (!this.pins.length) return;
    const w = this.host.clientWidth, h = this.host.clientHeight, p = new THREE.Vector3();
    for (const { el, at } of this.pins) {
      const near = at.dot(p.copy(this.view.position).sub(at)) > 0;
      p.copy(at).project(this.view);
      el.style.visibility = near && p.z < 1 ? '' : 'hidden';
      if (near) el.style.transform = `translate(${((p.x + 1) / 2 * w).toFixed(1)}px, ${((1 - p.y) / 2 * h).toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
  /** The flag of an army gives way to those of its parts as soon as they can be read, which is earlier where the units are large. */
  private placeFlags(h: number) {
    const eye = this.view.position, c = (this.view.projectionMatrix.elements[5] * h) / 2;
    let turned = false;
    for (const [t, [at, unit]] of this.parts) {
      const was = this.closeUp.has(t), now = (unit * c) / at.distanceTo(eye) > (was ? FLAG_PX * 0.88 : FLAG_PX);
      if (was !== now) { turned = true; if (now) this.closeUp.add(t); else this.closeUp.delete(t); }
    }
    for (const { b, size, obj, tile } of this.flags) {
      if (!(b.visible = tile === undefined || this.closeUp.has(tile))) continue;
      const s = Math.max(size, (FLAG_MIN * obj.position.distanceTo(eye)) / c);   // never too small to read; it grows upwards
      b.scale.setScalar(s); b.center.y = size / 2 / s;
    }
    if (turned) this.labelKey = '';
  }
  private placeLabels() {
    const v = this.view, w = this.host.clientWidth, h = this.host.clientHeight;
    this.placePins();
    if (followed()) mapMoved((t) => {
      const at = tileVec(t, 1.004), p = at.clone();
      if (at.dot(p.copy(v.position).sub(at)) <= 0.03 || p.copy(at).project(v).z >= 1) return null;
      return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h];
    });
    this.placeFlags(h);
    const key = v.matrixWorld.elements.map((x) => x.toFixed(4)).join() + w + 'x' + h + this.labels.length + '/' + v.projectionMatrix.elements[0].toFixed(3) + v.projectionMatrix.elements[5].toFixed(3);   // the lens changes when the screen is turned or resized
    if (key === this.labelKey) return;
    this.labelKey = key;
    // what stands behind the horizon is not drawn at all
    for (const o of [...this.facilities.children, ...this.units.children, ...this.overhead.children]) {
      const flat = o.userData.flat as number | undefined;
      if (flat === undefined) { o.visible = o.position.dot(v.position) > 0.97; continue; }
      // round signs face the viewer and are never cut by the ground: towards the edge of the globe they draw in, then go
      const r = o.position.length(), away = tmp.copy(v.position).sub(o.position), f = away.dot(o.position) / (r * away.length());
      o.visible = f > 0.03 && !(o.userData.muster && this.closeUp.has(o.userData.tile));
      o.scale.setScalar(flat * (0.5 + 0.5 * Math.min(1, Math.max(0, f - 0.03) / 0.22)));
    }
    const eye = v.position, p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    type Rect = [number, number, number, number];
    const taken: Rect[] = [], meets = (r: Rect, q: Rect) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1];
    const signs = this.overhead.children.filter((o) => o.visible).map((o): Rect => {
      p.copy(o.position).project(v); const x = (p.x + 1) / 2 * w, y = (1 - p.y) / 2 * h, r = o.scale.x * v.projectionMatrix.elements[5] * h / 4 * 0.82;
      return [x - r, y - r, x + r, y + r];
    });
    const order = this.labels.map((_, i) => i).sort((i, j) => Number(!!this.labels[j].cap) - Number(!!this.labels[i].cap) || this.labels[j].area - this.labels[i].area);
    for (const i of order) {
      const L = this.labels[i], at = this.under.get(L.tile) ?? L.at;
      let show = at.dot(p.copy(eye).sub(at)) > 0.02; // facing us
      let x = 0, y = 0, bw = 0, bh = 0;
      if (show) {
        p.copy(at).project(v); a.copy(L.w0).project(v); b.copy(L.w1).project(v);
        x = (p.x + 1) / 2 * w; y = (1 - p.y) / 2 * h;
        const span = Math.abs(b.x - a.x) / 2 * w;               // how wide the territory looks on screen
        show = p.z < 1 && x > -40 && x < w + 40 && y > -20 && y < h + 20 && span > (L.cap ? 12 : L.site !== undefined ? 15 : 46);
        if (show && L.site !== undefined) {
          // the sign alone where the name finds no room
          const free = (bw: number, bh: number, up: number) => { const q: Rect = [x - bw / 2, y - bh / 2 + up, x + bw / 2, y + bh / 2 + up]; if (taken.some((t) => meets(q, t)) || signs.some((t) => meets(q, t))) return false; taken.push(q); return true; };
          const full = span > 46 && free(Math.max(L.wide, L.site), (L.el.querySelector('small') ? 26 : 15) + 19, 13), low = this.under.has(L.tile) ? 9 : 0;
          show = full || free(L.site, 18, low);
          if (show && L.solo !== !full) { L.solo = !full; L.el.classList.toggle('solo', !full); }
          if (!full) y += low - 13;
        } else if (show) {
          bw = L.wide; bh = (L.el.querySelector('small') ? 26 : 15) + (L.cap ? 16 : 0); if (L.cap) { bw = Math.max(bw, 46); y += 8; }
          const r: Rect = [x - bw / 2, y - bh / 2 + 13, x + bw / 2, y + bh / 2 + 13], moved = (dx: number, dy: number): Rect => [r[0] + dx, r[1] + dy, r[2] + dx, r[3] + dy];
          // a name steps aside for a sign: the shortest way that is free (never up into its own town)
          const s = signs.find((q) => meets(r, q));
          const ways = s ? [[0, s[3] - r[1] + 1], [s[2] - r[0] + 2, 0], [s[0] - r[2] - 2, 0], ...(this.under.has(L.tile) ? [] : [[0, s[1] - r[3] - 1]])].filter(([dx, dy]) => Math.abs(dx + dy) < 40).sort((m, n) => Math.abs(m[0] + m[1]) - Math.abs(n[0] + n[1])) : [[0, 0]];
          const way = ways.find(([dx, dy]) => { const q = moved(dx, dy); return !taken.some((t) => meets(q, t)) && !signs.some((t) => meets(q, t)); }) ?? (L.cap && !taken.some((t) => meets(r, t)) ? [0, 0] : null);
          show = !!way;
          if (way) { x += way[0]; y += way[1]; taken.push(moved(way[0], way[1])); }
        }
      }
      if (show !== L.on) { L.on = show; L.el.style.display = show ? '' : 'none'; }
      if (show) L.el.style.transform = `translate(${x.toFixed(1)}px, ${(y + 13).toFixed(1)}px) translate(-50%, -50%)`;
    }
  }
  private sharp = new Sharpness();
  onTile?: (t: number, hit?: Hit) => void;
  onHover?: (t: number | null) => void;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;   // asking for errors waits for each shader in turn
    this.sharp.level = Math.max(0, Math.min(SHARP.length - 1, Number(localStorage.getItem('annex.sharp') ?? 0) - 1));
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.sharp.ratio));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setSize(host.clientWidth || 1, host.clientHeight || 1);   // before anything is drawn: resizing later waits for all of it
    host.appendChild(this.renderer.domElement);
    this.labelHost.className = 'glabels';
    host.appendChild(this.labelHost);
    this.renderer.domElement.style.display = 'block';

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.005, 200);
    this.camera.position.set(0, 0.6, 2.9);
    this.scene.add(this.camera);
    this.scene.background = new THREE.Color(0x02040a);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 1.05;
    this.controls.maxDistance = 4.5;
    this.controls.zoomSpeed = 0.9;
    this.controls.addEventListener('change', () => { this.lively = performance.now() + 300; });
    this.renderer.domElement.addEventListener('pointerdown', () => { this.lively = performance.now() + 1000; });
    this.unwatch = watchPanels(host);

    // lights: the sun stands over the shoulder of whoever looks (follow, below), so the visible side is always lit
    this.scene.add(this.key, this.key.target, this.sky, this.rim);
    this.light();
    if (!onTouch()) {   // real shadows once close to the ground; phones make do with the painted ones
      this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.radius = 2.5;
      this.key.castShadow = true;   // always: switching it makes the card build every program anew, and the picture stands still for a second. From afar the shadows are only idle (follow)
    }

    // earth
    // two textures: the ground (painted once per map mode) and, over it, ownership, fog and markers
    // (repainted as the game changes; clearing and redrawing only this layer keeps late-game updates cheap)
    const canvasTex = (transparent: boolean) => {
      const cv = document.createElement('canvas');
      cv.width = TEX_W; cv.height = TEX_H;
      const t = new THREE.CanvasTexture(cv);
      t.anisotropy = Math.min(onTouch() ? 4 : 16, this.renderer.capabilities.getMaxAnisotropy());
      t.premultiplyAlpha = transparent;   // as the canvas has it (see groundMaterial)
      return { cv, t };
    };
    const ground = canvasTex(false), over = canvasTex(true);
    this.baseCanvas = ground.cv; this.baseTex = ground.t;
    this.canvas = over.cv; this.tex = over.t;
    this.unwatchContext = watchContext(this.renderer, [this.baseCanvas, this.canvas], () => { this.drawn = 0; this.light(); this.space.paint(this.renderer); this.onRepaint?.(); }, () => this.onDead?.());
    const sphere = onTouch() ? new THREE.SphereGeometry(1, 128, 88) : new THREE.SphereGeometry(1, 192, 128);
    this.ground = groundMaterial(this.baseTex, this.tex, onTouch(), this.mirror);
    this.globe = new THREE.Mesh(sphere, this.ground.m);
    this.globe.receiveShadow = true; this.globe.renderOrder = 1;
    this.scene.add(this.globe, this.borders.group, (this.terrain = new Terrain(this.ground.near)).group);
    void loadRelief().then((ok) => { if (ok && !this.gone) this.structuresChanged(); });   // everything finds its height
    // the air round the earth, lit by the sun
    this.scene.add(this.haze.mesh);
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(1.018, 96, 64), new THREE.MeshLambertMaterial({ map: cloudTexture(), transparent: true, opacity: 0.35, depthWrite: false }));
    this.scene.add(this.clouds);
    this.scene.add(this.space.group);
    this.woods = new Woods(this.tex, groundOf, (t) => [...(this.occupied.get(t) ?? []), ...(this.put.get(t) ?? [])]);
    this.scene.add(this.units, this.garrison.bodies.group, this.facilities, this.life.group, this.woods.group, this.overhead, this.fx.group);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.bindPointer();
    if (import.meta.env.DEV) (window as unknown as { __globe: unknown }).__globe = this;
  }

  /** What is drawn: the orbit camera, tilted toward the horizon when close to the ground so units and
   *  buildings stand up in 3D. The spot under the orbit camera stays in the middle of the screen. */
  private view = new THREE.PerspectiveCamera();
  private updateView(dist: number) {
    const v = this.view, cam = this.camera;
    v.fov = cam.fov; v.aspect = cam.aspect; v.near = cam.near; v.far = cam.far;
    v.updateProjectionMatrix();
    const tilt = Math.max(0, Math.min(1, (1.6 - dist) / 0.5));
    const ang = Math.max(tilt * tilt * 0.95, this.lean);
    const s = cam.position.clone().normalize();          // ground point we look at
    if (ang < 1e-3) { v.position.copy(cam.position); v.quaternion.copy(cam.quaternion); v.updateMatrixWorld(); return; }
    const north = new THREE.Vector3(0, 1, 0).addScaledVector(s, -s.y);
    if (north.lengthSq() < 1e-6) north.set(0, 0, 1);
    north.normalize(); if (this.turned) north.applyAxisAngle(s, this.turned);
    const h = dist - 1;
    v.position.copy(s).addScaledVector(s, h * Math.cos(ang)).addScaledVector(north, -h * Math.sin(ang) * 1.0);
    v.up.copy(s);
    v.lookAt(s);
    v.updateMatrixWorld();
  }

  private air?: THREE.WebGLRenderTarget;
  /** The sky that metal and glass mirror; it lives on the graphics card and is made again when that was lost. */
  private light() { this.air?.dispose(); this.air = daylight(this.renderer); this.scene.environment = this.air.texture; this.scene.environmentIntensity = 0.75; }

  /** Sun and sky follow the spot looked at: light from the south-west, so fronts are lit and shadows fall behind. */
  private turnOf = false;
  private follow(dist: number) {
    const up = this.camera.position.clone().normalize(), east = new THREE.Vector3(0, 1, 0).cross(up);
    if (east.lengthSq() < 1e-6) east.set(1, 0, 0); east.normalize();
    const north = up.clone().cross(east), d = Math.max(0, Math.min(1, (dist - 1.2) / 0.8));
    const dir = up.clone().multiplyScalar(0.8 + d * 0.5).addScaledVector(east, -0.62).addScaledVector(north, -0.42 + d * 0.75).normalize();
    this.space.light(this.camera, (dist - 2.2) / 1.5, dir);
    this.sunward.copy(dir);
    skyOver(this.scene, east, up, east.clone().cross(up));
    this.key.target.position.copy(up); this.key.position.copy(up).addScaledVector(dir, 0.6);
    this.sky.position.copy(up); this.rim.position.copy(up).multiplyScalar(-0.3).addScaledVector(east, 2).addScaledVector(north, 0.8);
    if (!this.renderer.shadowMap.enabled) return;
    const near = dist < 1.5, shadow = this.key.shadow;
    shadow.autoUpdate = false; if (near && (this.turnOf = !this.turnOf)) shadow.needsUpdate = true;   // every other picture: nothing down there is so fast that one could tell shadow.intensity = 0.72 * Math.max(0, Math.min(1, (1.5 - dist) / 0.14));
    if (!near) { shadow.matrix.set(0, 0, 0, 5, 0, 0, 0, 5, 0, 0, 0, 5, 0, 0, 0, 1); return; }   // everything lies outside the shadow's picture
    const cam = this.key.shadow.camera, half = Math.max(0.05, Math.min(0.42, (dist - 1) * 0.95));
    if (Math.abs(cam.right - half) > half * 0.02) { Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, near: 0.1, far: 1.2 }); cam.updateProjectionMatrix(); this.key.shadow.normalBias = half * 0.0022; this.key.shadow.bias = -0.00012; }
  }

  private size = new THREE.Vector2(); private had = new THREE.Vector2();
  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    if (!this.size.set(w, h).equals(this.renderer.getSize(this.had))) this.renderer.setSize(w, h);
    else if (this.camera.aspect === w / h) return;
    this.drawn = 0;   // resizing cleared the canvas: draw at once
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.controls.maxDistance = farthest(this.camera);
  }

  private bindPointer() {
    const el = this.renderer.domElement;
    let down: { x: number; y: number } | null = null;
    let hoverQueued = false, lastEv: PointerEvent | null = null;
    el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; this.fly = undefined; });
    // the wheel, taken before the controls see it: they would jump from notch to notch
    this.host.addEventListener('wheel', (e) => {
      e.preventDefault(); e.stopPropagation(); this.fly = undefined;
      const near = this.controls.minDistance - 1, far = this.controls.maxDistance - 1, r = el.getBoundingClientRect();
      this.goal = Math.max(near, Math.min(far, (this.goal ?? this.camera.position.length() - 1) * rolled(e)));
      const x = ((e.clientX - r.left) / r.width) * 2 - 1, y = 1 - ((e.clientY - r.top) / r.height) * 2;
      if (!this.held || Math.hypot(this.held.x - x, this.held.y - y) > 0.01) { const on = this.under2(x, y); this.held = on && { x, y, on }; }
    }, { capture: true, passive: false });
    el.addEventListener('pointerup', (e) => {
      if (down && Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) < 6) {
        const b = this.pickBuilding(e.clientX, e.clientY), t = b?.tile ?? this.pick(e.clientX, e.clientY);
        if (t !== null) this.onTile?.(t, b?.hit);
      }
      down = null;
    });
    el.addEventListener('pointermove', (e) => {
      lastEv = e;
      if (hoverQueued) return;
      hoverQueued = true;
      requestAnimationFrame(() => {
        hoverQueued = false;
        if (!lastEv || (down && lastEv.buttons)) return;
        const t = this.pick(lastEv.clientX, lastEv.clientY);
        this.setHover(t);
        this.onHover?.(t);
      });
    });
    el.addEventListener('pointerleave', () => { this.setHover(null); this.onHover?.(null); });
  }

  private steer = new Steer(() => this.host);
  private goal: number | null = null;   // how high the wheel wants to be
  private held: { x: number; y: number; on: THREE.Vector3 } | null = null;   // the spot of the ground that stays under the pointer meanwhile
  /** The spot of the globe at a place on the screen (-1 to 1). */
  private under2(x: number, y: number) {
    this.ray.setFromCamera(new THREE.Vector2(x, y), this.view);
    return this.ray.ray.intersectSphere(new THREE.Sphere(new THREE.Vector3(), 1), new THREE.Vector3());
  }
  /** Keys and wheel, before each frame. */
  private drive(dt: number) {
    const cam = this.camera, at = cam.position, [x, y] = this.steer.step(dt);
    if (x || y) {
      this.fly = undefined; this.held = null; this.lively = performance.now() + 300;
      const s = new THREE.Spherical().setFromVector3(at), v = Math.min(0.95, 0.03 + (s.radius - 1) * 0.95) * dt;
      s.phi = Math.max(0.06, Math.min(Math.PI - 0.06, s.phi - y * v)); s.theta += (x * v) / Math.max(0.3, Math.sin(s.phi));
      at.setFromSpherical(s); cam.lookAt(0, 0, 0);
    }
    if (this.fly) this.goal = this.held = null;
    if (this.goal === null) return;
    const high = at.length() - 1, gap = Math.log(this.goal / high), to = Math.abs(gap) < 0.002 ? this.goal : high * Math.exp(gap * ease(dt));
    this.lively = performance.now() + 300;
    at.setLength(1 + to); cam.lookAt(0, 0, 0);
    if (this.held && (to < high || to < 0.8)) {   // going back out to the whole globe leaves it as it is turned
      this.updateView(1 + to);
      const now = this.under2(this.held.x, this.held.y);
      if (now) {
        const turn = new THREE.Quaternion().setFromUnitVectors(now, this.held.on), most = 0.02 + to * 0.12, angle = now.angleTo(this.held.on);
        if (angle > most) turn.slerp(new THREE.Quaternion(), 1 - most / angle);
        const s = new THREE.Spherical().setFromVector3(at.clone().applyQuaternion(turn)); s.phi = Math.max(0.06, Math.min(Math.PI - 0.06, s.phi));
        at.setFromSpherical(s); cam.lookAt(0, 0, 0);
      }
    }
    if (to === this.goal) this.goal = this.held = null;
  }

  /** The building under the pointer (a finger may miss by a little), with the territory it stands in. */
  private pickBuilding(cx: number, cy: number): { tile: number; hit: Hit } | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), this.view);
    const ground = this.ray.intersectObject(this.globe)[0]?.distance ?? Infinity, all = this.facilities.children.filter((o) => o.visible && o.userData.hit);
    const first = this.ray.intersectObjects(all, true).find((h) => h.distance < ground + 0.002);
    let o: THREE.Object3D | null = first?.object ?? null;
    while (o && !o.userData.hit) o = o.parent;
    if (!o) {
      let best = 1; const at = new THREE.Vector3();
      for (const x of all) { const near = this.ray.ray.closestPointToPoint(x.position, at); const q = near.distanceTo(x.position) / (x.userData.reach ?? 0.004); if (q < best && near.distanceTo(this.ray.ray.origin) < ground + 0.02) { best = q; o = x; } }
    }
    return o ? { tile: o.userData.tile, hit: o.userData.hit } : null;
  }

  pick(cx: number, cy: number): number | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), this.view);
    const hit = this.ray.intersectObject(this.globe)[0];
    if (!hit?.uv) return null;
    // the finger points at a mountainside, not at the sea level behind it
    const p = hit.point.clone(), ball = new THREE.Sphere(new THREE.Vector3(), 1);
    for (let i = 0; i < 4; i++) { ball.radius = 1 + rise(p); if (!this.ray.ray.intersectSphere(ball, p)) break; }
    return pickTile(...vecToMap(p));
  }

  textureChanged() { this.tex.needsUpdate = true; if (mapFrozen()) this.drawn = 0; }   // a colour picked in the settings shows at once
  baseChanged() { this.baseTex.needsUpdate = true; }

  /** Real relief and city lights once the optional earth textures are available. */
  setEarth(e: EarthImages) {
    for (const m of [this.ground.m, this.ground.near]) {
      if (e.night) { m.emissiveMap = e.night; m.emissive = new THREE.Color(0xffc477); m.emissiveIntensity = 0.3; }
      m.needsUpdate = true;
    }
  }

  /** Real unit models finished loading: rebuild the stacks with them. */
  modelsChanged() { this.unitsDirty = true; }

  private outline(t: number | null, prev: THREE.Object3D | undefined, color: number, width: number) {
    if (prev) { this.scene.remove(prev); (prev as THREE.Mesh).geometry.dispose(); ((prev as THREE.Mesh).material as THREE.Material).dispose(); }
    if (t === null) return undefined;
    const l = fatLine(outlinePoints(t, 1.0009 + width * 0.0001).flatMap((p) => [p.x, p.y, p.z]), color, width, 0.95);
    l.renderOrder = 4; this.scene.add(l);
    return l;
  }
  /** The colour of each territory's frontier (null: none). */
  setBorders(colors: (string | null)[]) { this.frontier = colors; this.borders.paint(this.relics ?? colors); }
  private frontier: (string | null)[] = []; private relics: (string | null)[] | null = null;
  // ---------- for a film: the old world, its last night and the long winter ----------
  /** Frontiers of a world that is no more, drawn in place of today's (null: today's again). */
  setRelics(colors: (string | null)[] | null) { this.relics = colors; this.borders.paint(colors ?? this.frontier); }
  private sky3: { now: Mood; from: Mood; to: Mood; t: number; dur: number } | null = null; private pall?: THREE.Mesh; private due: number[] = [];
  /** How dark it is, how strong the lights of the old cities are and how thick the ash lies, reached in `secs`. */
  mood(to: Mood, secs: number) {
    const now = this.sky3?.now ?? { ...DAY }; this.sky3 = { now: secs > 0 ? now : { ...to }, from: { ...now }, to, t: 0, dur: Math.max(0.001, secs) };
  }
  private weather(dt: number, dist: number) {
    const s = this.sky3; if (!s) return;
    s.t = Math.min(1, s.t + dt / s.dur); const e = s.t * s.t * (3 - 2 * s.t), m = s.now;
    for (const k of ['night', 'lamps', 'ash'] as const) m[k] = s.from[k] + (s.to[k] - s.from[k]) * e;
    const d = 1 - m.night; this.key.intensity = 2.5 * d; this.sky.intensity = 1.05 * d; this.rim.intensity = 0.7 * (0.35 + 0.65 * d); this.scene.environmentIntensity = 0.75 * d;
    for (const g of [this.ground.m, this.ground.near]) g.emissiveIntensity = 0.3 * m.lamps;
    const c = this.clouds.material as THREE.MeshLambertMaterial; c.color.setScalar(1 + 1.1 * Math.min(1, m.ash)); this.borders.fade(1 - Math.min(1, m.ash * 1.3));
    if (m.ash > 0) { this.clouds.visible = true; c.opacity = Math.max(c.opacity, 0.95 * m.ash); }
    if (!this.pall) { this.pall = new THREE.Mesh(new THREE.SphereGeometry(1.012, 64, 40), new THREE.MeshLambertMaterial({ map: ashTexture(), transparent: true, depthWrite: false })); this.pall.raycast = () => {}; this.scene.add(this.pall); }
    this.pall.rotation.y += dt * 0.02; this.pall.visible = m.ash > 0.01 && dist > 1.05; (this.pall.material as THREE.MeshLambertMaterial).opacity = 0.93 * m.ash;
    if (s.t >= 1 && s.to === DAY) this.sky3 = null;
  }
  /** Missiles that belong to no one in the game, each with its own fireball. */
  salvo(list: { from: number; to: number; wait: number; dur: number }[]) {
    this.volley.add(list.map((x, i) => ({ ...x, key: -1 - i, owner: '', victim: '', kind: 'ICBM' as const, turn: 0, result: 'city', nuclear: true, stop: 1, end: x.dur, tries: [] })), { '': '#ffd9b0' });
    list.forEach((x, i) => this.due.push(window.setTimeout(() => { if (i < (onTouch() ? 4 : 8)) this.nuke(x.to); else { const p = tileVec(x.to, 1.001); this.fx.flash(p, 9, 0xfff0d0); this.fx.explode(p, 2.4); this.fx.shockwave(p, 0.4, 2, 0xe8dcc6, 0.5); } }, (x.wait + x.dur) * 1000)));
  }
  /** Back to the world as it is. */
  calm() { this.due.forEach(clearTimeout); this.due = []; if (this.sky3) { this.volley.dispose(); this.fx.clear(); } if (this.relics) this.setRelics(null); if (this.sky3 && this.sky3.to !== DAY) this.mood(DAY, 0.4); }
  private hoverT: number | null = null;
  setHover(t: number | null) { if (t === this.hoverT) return; this.hoverT = t; this.hoverLine = this.outline(t, this.hoverLine, 0xffffff, 2); }
  private selT: number | null = null;
  setSelected(t: number | null) { if (t === this.selT) return; this.selT = t; this.selLine = this.outline(t, this.selLine, 0xffc83d, 3.5); }

  /** Smoothly rotate the camera to look at a tile. */
  flyTo(t: number, dist?: number) {
    const to = tileVec(t);
    const d0 = this.camera.position.length();
    this.fly = { from: this.camera.position.clone().normalize(), to, dist0: d0, dist1: dist ?? Math.min(d0, 2.1), t: 0, dur: 1.4 };
  }

  /** For a film: over to a tile without haste, gently off and gently to rest. */
  glide(t: number, dist: number, secs: number, o: { lean?: number; turn?: number; town?: string; to?: number[] } = {}) {
    const town = o.town && this.towns.get(t + '|' + o.town), to = town ? town.at.clone().normalize() : tileVec(t); if (o.to) { o.to.forEach((x) => to.add(tileVec(x))); to.normalize(); }
    const high = this.camera.aspect < 1 ? 1.3 : 1;   // a phone held upright sees less to the sides
    if (secs <= 0) { this.fly = undefined; this.camera.position.copy(to).setLength(1 + (dist - 1) * high); this.camera.lookAt(0, 0, 0); this.lean = o.lean ?? 0; this.turned = o.turn ?? 0; return; }   // a cut: there at once, whatever is being drawn
    this.fly = { from: this.camera.position.clone().normalize(), to, dist0: this.camera.position.length(), dist1: 1 + (dist - 1) * high, t: 0, dur: secs, soft: true, lean: [this.lean, o.lean ?? 0], turn: [this.turned, o.turn ?? 0] };
  }

  zoom(f: number) {
    const d = this.camera.position.length();
    const alt = Math.min(this.controls.maxDistance - 1, Math.max(this.controls.minDistance - 1, (d - 1) * f));
    const dir = this.camera.position.clone().normalize();
    this.fly = { from: dir, to: dir.clone(), dist0: d, dist1: 1 + alt, t: 0, dur: 0.4 };
  }

  /** Wells, mines, farmland, airbases, radars, enrichment plants and bunkers as little 3D models. */
  /** Structure models arrived: rebuild the facilities with them. */
  structuresChanged() { this.facKey = ''; this.unitsDirty = true; }

  private marks: Record<number, { owner: string; design: LandmarkId }[]> = {};
  /** The landmarks standing on the map (great works of architecture). Call before setFacilities. */
  setLandmarks(m: Record<number, { owner: string; design: LandmarkId }[]>) { this.marks = m; }

  setFacilities(tiles: TileState[], colors: Record<string, string>, nukes: (Nuke & { nuclear?: boolean })[] = [], plants: Record<number, { kind: PlantKind; owner: string }[]> = {}, view: { me: string | null; radarTier: number; laurels?: string[]; /** towns the war has reached, by territory */ scars?: Record<number, TownScar> } = { me: null, radarTier: 0 }, capitals: Record<number, string> = {}, pads: Record<number, string> = {}) {
    const key = JSON.stringify([this.marks, tiles.map((t) => [t.cultural, t.marine, t.sources, t.enrichment, t.airbases, (t.radars ?? []).map((r) => [r.owner, r.emitting, r.mode, r.facing]), t.bunkers, t.cities]), nukes.map((n) => [n.id, n.tile, n.onSub, n.launched]), plants, view, capitals, colors, pads]);
    if (key === this.facKey) return;
    this.facKey = key;
    const job = this.layOut(tiles, colors, nukes, plants, view, capitals, pads);
    this.job?.return(undefined); this.job = job;   // see loop: a little in every frame
  }
  private job: Generator | null = null;
  /** Puts everything up, in steps. What stands stays as it is until all of the new is made, and then they change places at once: no frame has to wait for it. */
  private *layOut(...[tiles, colors, nukes, plants, view, capitals, pads]: Required<Parameters<GlobeScene['setFacilities']>>) {
    const up: THREE.Object3D[] = [], pools: GlobeScene['pools'] = new Map(), occupied: GlobeScene['occupied'] = new Map(), towns: GlobeScene['towns'] = new Map(), built: GlobeScene['built'] = new Map(), under: GlobeScene['under'] = new Map();
    const a = emptyAnim(), rigs: RadarRig[] = [], haunts: Haunt[] = []; let done = false;
    try {
    const radarOf = new Map<THREE.Object3D, { site: RadarSite; dish: THREE.Object3D | null }>();
    for (const [t, ts] of tiles.entries()) {
      yield;
      const owners = Object.entries(ts.cities).filter(([, n]) => n > 0);
      const accent = colors[owners[0]?.[0]] ?? '#9aa3b2';
      const items: THREE.Object3D[] = [];
      const put = (hit: Hit, m: THREE.Object3D) => { m.userData.hit = hit; items.push(m); };
      const k = markerScale(t), todo: { obj: THREE.Object3D; hit: Hit; owner: string; r: number; n?: number }[] = [];
      const set = (m: THREE.Object3D, on: THREE.Object3D) => { const g = new THREE.Group(); m.position.y += 0.008; g.add(on, m); return g; };
      const many = (hit: Hit, n: number, make: (i: number) => THREE.Object3D) => { for (let i = 0; i < Math.min(n, 3); i++) put(hit, make(i)); };
      (ts.marine ?? []).forEach((m) => { const o = m.kind === 'rig' ? rig(colors[m.owner] ?? accent, a) : fishery(colors[m.owner] ?? accent); put({ kind: m.kind, owner: m.owner }, o); });
      // one site per resource, which grows with every well, shaft or field
      if (ts.sources.oil > 0) put({ kind: 'oil' }, pumpjack(accent, a, ts.sources.oil, t));
      if (ts.sources.iron > 0) put({ kind: 'iron' }, mine(accent, a, ts.sources.iron));
      if (ts.sources.grain > 0) put({ kind: 'grain' }, farm(accent, a, ts.sources.grain));
      if (ts.enrichment > 0) put({ kind: 'enrichment' }, enrichment(accent, a, ts.enrichment));
      if (pads[t]) { const m = launchPad(colors[pads[t]] ?? accent, a); m.scale.setScalar(1.5); put({ kind: 'pad', owner: pads[t] }, m); }
      for (const [o, n] of Object.entries(ts.airbases ?? {})) many({ kind: 'airbase', owner: o }, n, () => airbase(colors[o] ?? accent));
      for (const r of ts.radars ?? []) {
        // dish and beam are aimed (or kept turning) once the station is placed, below
        const m = radar(colors[r.owner] ?? accent);
        radarOf.set(m, { site: r, dish: spinParts(m)[0]?.obj ?? null });
        put({ kind: 'radar', owner: r.owner }, m);
      }
      // missiles deployed here (not at sea, not in flight) stand on their launch trucks: one site for each nation, with a truck more for every missile
      const ready = nukes.filter((n) => n.tile === t && !n.onSub && !n.launched);
      for (const o of new Set(ready.map((n) => n.owner))) {
        const col = colors[o] ?? accent, l = ready.filter((n) => n.owner === o), { at, size, room } = park(l.length), on = new THREE.Group(); let some = false;
        l.slice(0, at.length).forEach((n, i) => {
          const m = realStructure('mrbm_launcher', col, (n.kind === 'ICBM' ? 1.15 : 1) * size); if (!m) return; some = true;
          m.position.set(at[i][0], 0.008, at[i][1]); m.userData = { ...m.userData, tile: t, hit: { kind: n.nuclear ? 'warhead' : 'missile', owner: o } satisfies Hit }; on.add(m);
        });
        if (some) { on.add(piece('plot:launcher' + room, col, (q) => { plot(q, room, 0x8a8468); })); on.userData.arms = { lone: l.length === 1, kinds: [...new Set(l.map((n) => (n.nuclear ? 'warhead' : 'missile')))] }; put({ kind: l[0].nuclear ? 'warhead' : 'missile', owner: o }, on); }
      }
      // the nation's power plants, spread over its city territories (one of each kind per territory at most)
      for (const pl of plants[t] ?? []) {
        const col = colors[pl.owner] ?? accent;
        const at = { kind: pl.kind, owner: pl.owner };
        if (pl.kind === 'thermal') put(at, thermalPlant(col, a));
        else if (pl.kind === 'nuclear') put(at, nuclearPlant(col, a));
        else put(at, renewablePlant(col, a));
      }
      // cities as skylines, the count floating above
      for (const [i, [o, n]] of owners.entries()) {
        yield;
        const sky = yield* cityModel(styleOf(TILES[t].name), n, colors[o] ?? '#888', capitals[t] === o, t * 7 + i, view.scars?.[t] ?? null, a);
        sky.scale.multiplyScalar(UNIT_SIZE * 2.3 * k);
        todo.push({ obj: sky, hit: { kind: 'city', owner: o }, owner: o, r: UNIT_SIZE * 2.3 * k * cityRoom(n), n });
        yield;
      }
      for (const [o, n] of Object.entries(ts.bunkers)) if (n > 0) put({ kind: 'bunker', owner: o }, bunker(colors[o] ?? accent));
      // cultural centres: one site, a different building for each
      for (const [o, n] of Object.entries(ts.cultural ?? {})) if (n > 0 && ts.cities[o]) put({ kind: 'museum', owner: o }, culturalQuarter(hallsAt(t, n), colors[o] ?? accent));
      (this.marks[t] ?? []).slice(0, 3).forEach((l) => {
        const col = colors[l.owner] ?? accent;
        const real = l.design === 'opera' ? realStructure('opera', col, 1.05) : null, m = real ? set(real, landmarkPlot('opera', 0.62, col)) : buildLandmark(l.design, col);
        const wrap = new THREE.Group(); wrap.add(m);
        m.scale.multiplyScalar(1.3);
        put({ kind: 'landmark', owner: l.owner, design: l.design }, wrap);
      });
      for (const obj of items) {
        const hit = obj.userData.hit as Hit;
        obj.scale.multiplyScalar(UNIT_SIZE * 1.6 * k);
        todo.push({ obj, hit, owner: hit.owner ?? owners[0]?.[0] ?? '', r: roomUnder(obj) });
      }
      if (!todo.length) continue;
      // the biggest first after the cities, each as near its owner's city as the frontier and the others allow
      todo.sort((p, q) => Number(q.n !== undefined) - Number(p.n !== undefined) || q.r - p.r);
      const g = groundOf(t), centre = heart(g.room), home = g.room.edge(0, 0) > 0 ? { x: 0, y: 0 } : centre;
      const same = todo.map((d) => d.owner + d.r.toFixed(6)).join('|'), before = this.fits.get(t);   // most places are as they were
      const fit = before?.same === same ? before.fit : place(g.room, todo.map((d) => ({ ...home, r: d.r, rim: d.r * RIM * 1.4, team: d.owner })), [], { sizes: SIZES, gap: UNIT_SIZE * 0.15, shy: g.peaks, fill: 0.5 });
      // a speck of an island: its city takes what room there is
      if (!fit.at[0]) { fit.at.fill(null); fit.at[0] = centre; fit.size = Math.min(SIZES.at(-1)!, centre.r / (todo[0].r * (1 + RIM * 1.4))); }
      const size = fit.size;
      this.fits.set(t, { same, fit });
      const stood = new Map<string, Site[]>(), left = new Map<string, typeof todo>();
      todo.forEach((d, i) => {
        const p = fit.at[i];
        if (!p) { const l = left.get(d.owner); if (l) l.push(d); else left.set(d.owner, [d]); return; }
        const pos = g.at(p.x, p.y), { east } = frameAt(pos), { obj, hit, owner } = d, r = d.r * size;
        obj.scale.multiplyScalar(size);
        // on a slope a building site is made level, at the height of its highest ground (the ground under it follows, below)
        const arms = obj.userData.arms as { lone: boolean; kinds: string[] } | undefined, truck = !!arms?.lone, low = pos.length(), top = truck || TILES[t].kind === 'sea' ? low : highest(g, p, r);
        orient(obj, pos.setLength(top).multiplyScalar(LIFT + POOL), east);
        for (const [o, l] of livesOf(obj)) haunts.push({ at: o, life: l, faces: this.faces(owner, t) });
        if (truck) {   // a single launch truck is no building: it tips with the ground
          const whole = new THREE.Group(), base = obj.quaternion.clone(), up = pos.clone().normalize(), o = obj.clone(false); o.clear(); o.add(whole); settle(o, 'sam', r);
          obj.position.addScaledVector(up, whole.position.y); obj.quaternion.copy(base).multiply(whole.quaternion);
        }
        const l = stood.get(owner), disc: Site = { x: p.x, y: p.y, r, level: top > low ? top : undefined, rim: r * RIM * 1.4, ground: TILES[t].kind === 'sea' ? undefined : groundUnder(obj) ?? obj.userData.ground ?? C.meadow }; if (l) l.push(disc); else stood.set(owner, [disc]);
        obj.userData = { hit, tile: t, reach: r, n: d.n };
        for (const kind of arms?.kinds ?? [hit.kind]) { const id = `${t}:${kind}:${hit.design ?? ''}`; if (!built.has(id)) built.set(id, obj.position); }
        up.push(obj);
        if (d.n !== undefined) towns.set(t + '|' + owner, { at: g.at(p.x + r * 0.3, p.y + r * 0.3, LIFT + 0.002 + top - low), capital: capitals[t] === owner });
        if (d.n !== undefined) this.sign(up, badge(d.n, colors[owner] ?? '#888', capitals[t] === owner, view.laurels?.includes(owner)), g.at(p.x + r * 0.3, p.y + r * 0.3, LIFT + top - low + UNIT_SIZE * 2.3 * k * size * (0.2 + d.n * 0.02)), t, hit, capitals[t] === owner, view.laurels?.includes(owner));
        const rd = radarOf.get(obj);
        if (rd) {
          const [mx, my] = vecToMap(pos), { rig, beam } = rigRadar(obj, rd.dish, mx, my, rd.site, view.radarTier, rd.site.owner === view.me);
          rigs.push(rig);
          if (beam) up.push(beam);
        }
      });
      // what found no room is counted beside the city: "+3"
      for (const [o, l] of left) {
        const by = stood.get(o)?.[0] ?? [...stood.values()][0]?.[0]; if (!by) continue;
        for (const d of l) for (const kind of (d.obj.userData.arms?.kinds as string[] | undefined) ?? [d.hit.kind]) { const id = `${t}:${kind}:${d.hit.design ?? ''}`; if (!built.has(id)) built.set(id, g.at(by.x, by.y, LIFT)); }
        this.sign(up, badge('+' + l.length, colors[o] ?? '#888'), g.at(by.x + by.r * 0.8, by.y - by.r * 0.8, LIFT + 0.002), t, l[0].hit);
      }
      const every = [...stood.values()].flat(), sloping = every.some((s) => s.level);
      for (const [o, l] of stood) {
        const col = colors[o] ?? accent, id = t + col + JSON.stringify(sloping ? [l, every] : l), p = this.pools.get(id) ?? pool(l, col, (x, y, h) => levelled(g, every, x, y, LIFT + h), POOL, sloping ? (x, y) => Math.min(1, (levelled(g, every, x, y, 1).length() - g.at(x, y).length()) / 0.0003) : undefined);
        pools.set(id, p); up.push(p);
      }
      const l = every;
      occupied.set(t, l); under.set(t, g.at(l[0].x, Math.min(...l.map((d) => d.y - d.r * 1.1)), LIFT));
    }
    yield;
    const gone = this.pools; done = true;
    this.facilities.clear(); if (up.length) this.facilities.add(...up);
    this.pools = pools; this.occupied = occupied; this.towns = towns; this.built = built; this.under = under; this.facAnim = a; this.radarRigs = rigs;
    this.labelKey = ''; this.unitsDirty = true;
    for (const [id, p] of gone) if (!pools.has(id)) strip(p);
    this.facilities.updateMatrixWorld(true); this.life.settle(haunts); this.mirror.shore([]); this.woods.settle(); forgetScars();
    } finally { if (!done) for (const [id, p] of pools) if (!this.pools.has(id)) strip(p); }   // given up for something newer
  }
  /** A count that keeps a readable size on screen at any zoom. */
  private sign(up: THREE.Object3D[], b: THREE.Sprite, at: THREE.Vector3, tile: number, hit: Hit, capital = false, laurel = false) {
    b.material = cityBadgeMat(b.material); b.scale.setScalar(capital ? (laurel ? 0.049 : 0.037) : 0.029); if (capital) b.renderOrder = 11; b.position.copy(at);
    b.userData = { hit, tile, reach: 0.001, flat: b.scale.x }; up.push(b);
  }

  /** Small round signs of a steady size, each where its territory has room beside the buildings and units. */
  setMarks(list: Mark[]) { if (JSON.stringify(list) === JSON.stringify(this.marked)) return; this.marked = list; this.hang(); }
  private hang() {
    this.overhead.clear();
    const seen = new Map<number, Disc[]>();
    for (const m of this.marked) {
      const g = groundOf(m.tile), extra = seen.get(m.tile) ?? [], h = heart(g.room, [...(this.occupied.get(m.tile) ?? []), ...(this.put.get(m.tile) ?? []), ...extra]);
      seen.set(m.tile, [...extra, { x: h.x, y: h.y, r: 0.012 }]);
      const b = markBadge(m); b.material = cityBadgeMat(b.material); b.scale.setScalar(0.034); b.position.copy(g.at(h.x, h.y, 1.004)); b.raycast = () => {}; b.renderOrder = 12; b.userData.flat = b.scale.x;
      this.overhead.add(b);
    }
    this.labelKey = '';
  }

  private flags: { b: THREE.Sprite; size: number; obj: THREE.Object3D; tile?: number }[] = [];   // the counts of single kinds of unit; without a tile: on the move
  private parts = new Map<number, [THREE.Vector3, number]>();   // territories with units: where, and how large a flag of one kind is there
  private closeUp = new Set<number>();                // those seen from near enough for the flags of single kinds
  private towns = new Map<string, { at: THREE.Vector3; capital: boolean }>();   // "tile|owner": where the plate of its cities stands
  private unitsKey = '';
  private gear: Record<string, Gear | undefined> = {};
  private folk: Record<string, Folk> = {};
  /** `alert`: "tile|owner" of aircraft that must stay in the air, and the hostile territory they watch. `gear`: "type|owner" of units that research has refitted. `folk`: the people of each nation. `foes`: "tile|owner" of land units, and the hostile territory nearest to them. */
  setUnits(units: Record<string, Unit>, colors: Record<string, string>, alert: Record<string, number> = {}, gear: Record<string, Gear | undefined> = {}, folk: Record<string, Folk> = {}, foes: Record<string, number> = {}) {
    this.foes = foes; this.gear = gear; this.folk = folk; this.lastUnits = units; this.colors = colors; this.alert = alert;
    // rebuild the 3D stacks only when what they show changed
    let k = JSON.stringify([colors, alert, gear, folk, foes]);
    for (const u of Object.values(units)) k += `|${u.id},${u.tile},${u.owner},${u.type},${u.carriedBy ?? ''},${u.pos ? Math.round(u.pos.u * 50) + ',' + Math.round(u.pos.v * 50) : ''},${u.facing ?? ''}`;
    if (k !== this.unitsKey) { this.unitsKey = k; this.unitsDirty = true; }
  }

  private rebuildUnits() {
    this.unitsDirty = false;
    for (const l of this.guns) this.looks.set(l.key, l.joints.facing(new THREE.Vector3())); this.guns = [];
    for (const c of [...this.units.children]) this.units.remove(c);
    for (const m of this.movers) this.units.add(m.obj);   // still on their way
    this.flags = this.flags.filter((f) => f.tile === undefined && this.movers.some((m) => m.obj === f.obj)); this.parts.clear(); this.flyers = []; this.bobbers = []; this.afloat = []; this.put.clear(); this.garrison.resettle();
    const byTile = new Map<number, Map<string, number>>();
    const where = new Map<string, { u: number; v: number; fx: number; fy: number; n: number }>();
    for (const u of Object.values(this.lastUnits)) {
      if (u.carriedBy || this.moving.has(u.id)) continue;
      if (!byTile.has(u.tile)) byTile.set(u.tile, new Map());
      const m = byTile.get(u.tile)!;
      const k = `${u.owner}|${u.type}`;
      m.set(k, (m.get(k) ?? 0) + 1);
      // realism v2 §1: stacks stand where their units were deployed, facing their average heading
      if (u.pos && UNITS[u.type].domain !== 'air') {
        const w = where.get(u.tile + '|' + k) ?? { u: 0, v: 0, fx: 0, fy: 0, n: 0 };
        const f = ((u.facing ?? 90) * Math.PI) / 180;
        w.u += u.pos.u; w.v += u.pos.v; w.fx += Math.sin(f); w.fy += Math.cos(f); w.n++;
        where.set(u.tile + '|' + k, w);
      }
    }
    for (const [t, m] of byTile) {
      const entries = [...m.entries()].sort(([a], [b]) => {
        const [oa, ta] = a.split('|'), [ob, tb] = b.split('|');
        return oa === ob ? ORDER.get(ta as UnitType)! - ORDER.get(tb as UnitType)! : oa < ob ? -1 : 1;
      });
      const sea = TILES[t].kind === 'sea', k = sea ? AT_SEA : markerScale(t), g = groundOf(t), taken = this.occupied.get(t) ?? [];
      const middle = g.room.edge(0, 0) > 0 ? { x: 0, y: 0 } : heart(g.room, taken);
      const all = entries.map(([key, n]) => {
        const [owner, type] = key.split('|') as [string, UnitType], w = where.get(t + '|' + key);
        // where its units were deployed, or round the middle; facing their average heading
        const half = MODEL * k * UNIT_LENGTH[type] * 0.52, ship = UNITS[type].domain === 'sea', r = ship ? half * beam(type) : half, way = Math.hypot(w?.fx ?? 1, w?.fy ?? 0);
        const bow = ship ? (way > 1e-3 ? { x: ((w?.fx ?? 1) / way) * (half - r), y: ((w?.fy ?? 0) / way) * (half - r) } : { x: half - r, y: 0 }) : undefined;
        const spot = w ? g.flat(mapToVec(...tilePoint(t, { u: w.u / w.n, v: w.v / w.n }))) : middle, fx = w?.fx ?? 1, fy = w?.fy ?? 0;
        let to: { x: number; y: number } | undefined, off: { x: number; z: number } | undefined, r2 = r;
        if (JOINTS[type]) {
          const foe = this.battleRings.has(t) ? t : this.foes[t + '|' + owner];
          if (foe !== undefined && foe !== t) { const f = g.flat(tileVec(foe)); to = { x: f.x - spot.x, y: f.y - spot.y }; }
          else if (foe === t) { const l = [...where].filter(([q]) => q.startsWith(t + '|') && q.split('|')[1] !== owner).map(([, v]) => g.flat(mapToVec(...tilePoint(t, { u: v.u / v.n, v: v.v / v.n })))); if (l.length) to = { x: l.reduce((a, p) => a + p.x, 0) / l.length - spot.x, y: l.reduce((a, p) => a + p.y, 0) / l.length - spot.y }; }
          if (to && Math.hypot(to.x, to.y) < 1e-5) to = undefined;
          if (to) { const yaw = Math.atan2(fx * to.y - fy * to.x, fx * to.x + fy * to.y), c = reachOf(type, UNIT_LENGTH[type], yaw, type === 'artillery' ? HIGH : 0); off = { x: c.x, z: c.z }; r2 = Math.max(r, c.r * MODEL * k * 1.02); }
        }
        return { owner, type, n, half, r: r2, bow, ...spot, fx, fy, way: to, off };
      }).sort((p, q) => q.half - p.half);
      const o = { sizes: sea ? SEA_SIZES : SIZES, gap: UNIT_SIZE * 0.12 * k, shy: g.peaks };
      const same = JSON.stringify([all, taken]), before = this.stands.get(t);
      let list = before?.same === same ? before.list : all, fit = before?.same === same ? before.fit : place(g.room, list, taken, o);
      if (list === all && fit.at.includes(null)) {
        // too narrow for every kind: each nation shows one of its units with the count of all of them
        list = [...new Set(all.map((u) => u.owner))].map((own) => { const l = all.filter((u) => u.owner === own), lead = l.reduce((a, b) => (UNIT_LENGTH[b.type] < UNIT_LENGTH[a.type] ? b : a)); return { ...lead, n: l.reduce((a, u) => a + u.n, 0) }; });
        fit = place(g.room, list, taken, o);
      }
      this.stands.set(t, { same, list, fit });
      const put: Disc[] = []; this.put.set(t, put); this.parts.set(t, [tileVec(t), UNIT_SIZE * 0.95 * k * fit.size]);
      list.forEach((u, i) => {
        let p = fit.at[i], size = fit.size;
        if (!p) { const h = heart(g.room, [...taken, ...put]); p = h; size = Math.max(0.12, Math.min(size, h.r / u.half)); }
        const bow = p.bow ?? (u.bow && { x: u.bow.x * size, y: u.bow.y * size });
        put.push(...discsOf({ x: p.x, y: p.y, r: u.r * size, bow }));
        const pos = g.at(p.x, p.y), { up, east, north } = frameAt(pos), fwd = bow ? east.clone().multiplyScalar(bow.x).addScaledVector(north, bow.y).normalize() : Math.hypot(u.fx, u.fy) > 1e-3 ? east.clone().multiplyScalar(u.fx).addScaledVector(north, u.fy).normalize() : east;
        const obj = this.makeUnit(u.type, u.owner, u.n, k * size, t, true), domain = UNITS[u.type].domain;
        if (domain === 'air') {
          const big = u.type === 'bomber', span = u.r * size * 0.6, fight = this.battleRings.has(t), foe = this.alert[t + '|' + u.owner], ph = ((t * 7 + i * 3) % 10) / 10;
          const mid = fight ? heart(g.room) : null, way = foe === undefined || foe === t ? undefined : g.flat(tileVec(foe));
          const c = mid ? { cx: mid.x, cy: mid.y, r: Math.max(0.008, Math.min(0.05, mid.r * 0.9)) } : circuit(g.room, p.x, p.y, (big ? 0.036 : 0.026) * Math.max(0.6, k), span, way && { x: way.x - p.x, y: way.y - p.y });
          orient(obj, pos.multiplyScalar(1.0003), fwd);
          // too narrow to turn in: it stays on the ground
          if (c.r > 0.004) this.flyers.push({ obj, tile: t, puff: 0, duty: fight ? 'attack' : foe === undefined ? 'home' : 'patrol', big, ph, alt: (big ? 0.0105 : 0.0085) * Math.max(0.6, k), x: p.x, y: p.y, ...c, turn: i % 2 ? 1 : -1, from: Math.atan2(p.y - c.cy, p.x - c.cx) });
        }
        else {
          orient(obj, pos.multiplyScalar(domain === 'sea' ? 1.0007 : 1.0003), fwd);
          if (domain === 'land') {
            const joints = JOINTS[u.type] ? Rig.of(obj.children[0].children[0]) : null;
            settle(obj, u.type, u.half * size, joints, u.off);
            if (joints) {
              const way = u.way ? east.clone().multiplyScalar(u.way.x).addScaledVector(north, u.way.y).normalize() : null, key = `${t}|${u.owner}|${u.type}`, l: Laid = { joints, key, type: u.type, obj, way };
              obj.updateMatrixWorld(true); this.lay(l, 1e3, this.looks.get(key)); this.guns.push(l);
            }
          }
          if (u.type === 'infantry') this.garrison.post(t + '|' + u.owner, obj, this.colors[u.owner] ?? '#888', this.faces(u.owner, t), TALL * k * size, this.battleRings.has(t) ? 'fight' : 'rest');
          if (domain === 'sea' && u.type !== 'submarine') this.afloat.push(obj);
          if (domain === 'sea') this.bobbers.push({ obj, base: obj.position.clone(), up, ph: Math.random() * 6.28 });
        }
        obj.userData = { tile: t, reach: u.half * size };
        this.units.add(obj);
      });
      this.muster(t, list, g.at(put[0].x, put[0].y, 1.004));
    }
    for (const m of this.movers) if (UNITS[m.type].domain === 'sea' && m.type !== 'submarine') this.afloat.push(m.obj);
    this.looks.clear(); this.turning = [...this.guns]; this.garrison.settled(); this.reflect(); this.woods.settle();
    this.hang();
  }

  /** Turns a turret on: to the enemy, or as `was` it stood before the units were set up anew. */
  private lay(l: Laid, dt: number, was?: THREE.Vector3) {
    const up = l.obj.position.clone().normalize(), rises = l.way ? (l.type === 'artillery' ? HIGH : l.type === 'aaa' ? 0.4 : 0.02) : l.joints.rest;
    return l.joints.aim(was ?? l.way, rises, up, dt, overLand);
  }

  /** What the sea mirrors: its ships, rigs and fisheries. */
  private reflect() { this.mirror.set([...this.afloat, ...this.facilities.children.filter((o) => o.userData.hit && TILES[o.userData.tile as number]?.kind === 'sea' && !(o as THREE.Sprite).isSprite)]); }

  private faces(owner: string, tile: number) { return facesOf(this.folk[owner] ?? folkOf({ color: this.colors[owner] ?? '' }), owner + tile); }
  private makeUnit(type: UnitType, owner: string, n: number, k: number, tile: number, stays = false) {
    const g = new THREE.Group(), lie = new THREE.Group(); g.add(lie);   // what tips with the ground (see settle)
    const m = type === 'infantry' ? new THREE.Group() : buildUnit(type, this.colors[owner] ?? '#888', this.gear[type + '|' + owner], this.faces(owner, tile), true);   // infantry: see garrison
    m.scale.setScalar(MODEL * k);
    lie.add(m);
    if (UNITS[type].domain === 'land') { const l = poolOfLight(this.colors[owner] ?? '#888', MODEL * k * UNIT_LENGTH[type] * 0.8); l.position.y = MODEL * 0.01; lie.add(l); }
    if (UNITS[type].domain === 'sea') m.position.y = MODEL * k * (type === 'submarine' ? -0.16 : -0.025);   // in the water, not on it
    if (n > 1) {
      const b = flagBadge(n, this.colors[owner] ?? '#888');
      b.scale.setScalar(UNIT_SIZE * 0.95 * k);
      b.position.set(MODEL * (type === 'infantry' ? 0.5 : 0.3) * k * UNIT_LENGTH[type], MODEL * 0.7 * k, 0);
      g.add(b); this.flags.push({ b, size: b.scale.x, obj: g, tile: stays ? tile : undefined });
    }
    return g;
  }

  /** Seen from far off: every army as one flag with the number of its units, beside the plate of its city or where it stands. */
  private muster(t: number, list: { owner: string; n: number }[], at: THREE.Vector3) {
    [...new Set(list.map((u) => u.owner))].forEach((owner, i) => {
      const town = this.towns.get(t + '|' + owner), b = flagBadge(list.reduce((n, u) => n + (u.owner === owner ? u.n : 0), 0), this.colors[owner] ?? '#888');
      b.material = cityBadgeMat(b.material); b.scale.setScalar(0.024); b.position.copy(town?.at ?? at); b.renderOrder = 11;
      if (town) b.center.set(town.capital ? -0.72 : -0.5, 0.72); else { b.center.set(0.5 - i * 0.9, 0.5); b.renderOrder = 9; }   // an army in the field never hides a city
      b.userData = { tile: t, reach: 0.001, flat: b.scale.x, muster: true }; this.units.add(b);
    });
  }

  /** Animate groups of units travelling between tiles. */
  animateMoves(moves: Move[]) {
    for (const mv of moves) {
      const air = UNITS[mv.type].domain === 'air';
      const a = tileVec(mv.from), b = tileVec(mv.to);
      const ang = a.angleTo(b);
      const lift = air ? 0.02 + ang * 0.35 : UNITS[mv.type].domain === 'sea' ? 0.0004 : 0.002 + ang * 0.05;
      const dur = mv.type === 'infantry' ? Math.min(4.5, 1.4 + ang * 13) : Math.min(3.2, 1.1 + ang * 9);
      // over land it drives along the ground; only a way across water is taken in an arc
      const ground = UNITS[mv.type].domain === 'land' && Array.from({ length: 9 }, (_, i) => pickTile(...vecToMap(arcPoint(a, b, (i + 0.5) / 9, 0)))).every((x) => x !== null && TILES[x].kind === 'land');
      const obj = this.makeUnit(mv.type, mv.owner, mv.count, UNITS[mv.type].domain === 'sea' ? AT_SEA : 1, mv.to);
      this.units.add(obj);
      // glowing trail along the path
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 48; i++) { const q = arcPoint(a, b, i / 48, ground ? 0 : lift + 0.002); pts.push(ground ? q.setLength(1.0018 + rise(q)) : q); }
      const trail = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineDashedMaterial({ color: this.colors[mv.owner] ?? '#fff', dashSize: 0.006, gapSize: 0.004, transparent: true, opacity: 0.9 }));
      trail.computeLineDistances();
      this.scene.add(trail);
      for (const id of mv.ids) this.moving.add(id);
      this.movers.push({ obj, a, b, lift, t: 0, dur, ids: mv.ids, trail, air, to: mv.to, type: mv.type, ground, squad: mv.type === 'infantry' ? '>' + ++this.marches : undefined, owner: mv.owner, joints: JOINTS[mv.type] ? Rig.of(obj.children[0].children[0]) : null });
    }
    if (moves.length) this.unitsDirty = true;
  }

  /** Missiles away. `watch`: turn the globe so that the whole flight is in view (not while the map is being used). */
  strike(list: Strike[], colors: Record<string, string>, watch?: { e: Strike; now: boolean }) {
    this.volley.add(list, colors);
    if (!watch || (!watch.now && performance.now() < this.lively)) return;
    const { e } = watch, a = tileVec(e.from >= 0 ? e.from : e.to), b = tileVec(e.to), dir = a.clone().add(b);
    if (dir.lengthSq() < 0.05) dir.copy(b);
    dir.normalize();
    // from the side (the one nearer the equator), so that the arc is seen rising and coming down
    const side = a.clone().cross(b), way = pathOf(e);
    if (side.lengthSq() > 1e-6) { side.normalize(); if ((side.y > 0) === (dir.y > 0)) side.negate(); dir.addScaledVector(side, 0.16 + a.angleTo(b) * 0.12).normalize(); }
    // one that comes out of nowhere: only its last stretch, so that the land under attack stays near
    const start = e.from >= 0 && e.leg !== 'down' ? 0 : 0.5;
    this.frame(dir, Array.from({ length: 13 }, (_, i) => way(start + ((1 - start) * i) / 12)));
  }
  /** Flies to where all these points are seen in the part of the map that no panel covers, looking from about `dir`. */
  private frame(dir: THREE.Vector3, points: THREE.Vector3[]) {
    const { box, clear, pad } = clearPart(this.host);
    const cam = this.camera.clone(), most = 4.4, v = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
    let to = dir.clone(), dist = 1.7;
    for (; dist <= most; dist += 0.12) {
      to = dir.clone(); let fits = false;
      const px = box.height / 2 / Math.tan((cam.fov * Math.PI) / 360) / (dist - 1);
      for (let k = 0; k < 7; k++) {
        cam.position.copy(to).multiplyScalar(dist); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
        let l = 1e9, r = -1e9, t = 1e9, b = -1e9;
        for (const p of points) { v.copy(p).project(cam); const x = ((v.x + 1) / 2) * box.width, y = ((1 - v.y) / 2) * box.height; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
        fits = l >= clear.l + pad && r <= clear.r - pad && t >= clear.t + pad && b <= clear.b - pad && [points[0], points[points.length - 1]].every((p) => p.dot(cam.position) > Math.min(1.08, 1 + (cam.position.length() - 1) * 0.85));
        if (fits) break;
        right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1);
        const cap = (x: number) => Math.max(-0.35, Math.min(0.35, x));
        to.addScaledVector(right, cap(((l + r) / 2 - (clear.l + clear.r) / 2) / px)).addScaledVector(up, cap(-((t + b) / 2 - (clear.t + clear.b) / 2) / px)).normalize();
      }
      if (fits) break;
    }
    const d = this.camera.position.length();
    this.fly = { from: this.camera.position.clone().normalize(), to, dist0: d, dist1: Math.min(dist, most), t: 0, dur: 1.2 };
  }
  private lit = { to: new THREE.Vector3(), sun: new THREE.Color(), sky: new THREE.Color() };
  private daylight() { const o = this.lit; o.to.copy(this.sunward); o.sun.copy(this.key.color).multiplyScalar(this.key.intensity / Math.PI); o.sky.copy(this.sky.color).multiplyScalar(this.sky.intensity / Math.PI + 0.1); return o; }
  /** Units destroyed on a tile. */
  boom(t: number, k = 1) { this.garrison.shock(tileVec(t, 1.001), 0.03); this.fx.explode(tileVec(t, 1.001), k, TILES[t].kind === 'sea'); }
  /** A nuclear explosion: fireball after fireball, and a pale ring for the pulse. */
  nuke(t: number) {
    const p = tileVec(t, 1.001);
    this.fx.nuke(p);
    this.fx.shockwave(p, 0.5, 2.4, 0xe8dcc6, 0.6);
    setTimeout(() => this.fx.shockwave(p, 0.7, 3.2, 0xb9c4d0, 0.35), 350);
  }
  /** Tile changed hands. */
  capture(t: number, color: string) {
    const p = tileVec(t, 1.001);
    this.fx.shockwave(p, 0.12, 1.4, new THREE.Color(color).getHex());
    this.fx.flash(p.clone().multiplyScalar(1.004), 3, new THREE.Color(color).getHex());
  }

  /** Visualise one air-defense event: radar lock, scramble, missile, flak, dogfight. */
  airEvent(e: AirEvent) {
    const at = tileVec(e.tile, 1.002);
    const from = e.from !== undefined ? tileVec(e.from, 1.002) : at;
    const lift = (k: number) => 0.02 + from.angleTo(at) * k;
    switch (e.kind) {
      case 'detect':
        this.fx.shockwave(at, 0.1, 1.2, 0xffd54f);
        if (e.from !== undefined && e.from !== e.tile) this.shoot(from, at, 0.01, 0.6, 0x6effbe, () => this.fx.shockwave(at, 0.05, 0.6, 0xffd54f));
        break;
      case 'scramble':
        this.shoot(from, at, lift(0.3), 1.2, 0x7fb2ff, () => this.fx.flash(at.clone().multiplyScalar(1.01), 1.5, 0x9cc8ff));
        break;
      case 'sam':
        this.shoot(from.clone().multiplyScalar(1.001), at.clone().multiplyScalar(1.012), lift(0.25), 0.9, 0xffffff, () => {
          const p = at.clone().multiplyScalar(1.012);
          if (e.hit) { this.fx.burst(p, 0.6); } else this.fx.flash(p, 1, 0xfff3c4);
        }, this.colors[e.defender] ?? '#ffffff');
        break;
      case 'aaa':
        for (let i = 0; i < 6; i++) setTimeout(() => this.fx.flash(jitter(at.clone().multiplyScalar(1.008), 0.012), 0.6, 0xffe082), i * 70);
        if (e.hit) setTimeout(() => this.fx.burst(at.clone().multiplyScalar(1.01), 0.5), 450);
        break;
      case 'dogfight':
        for (let i = 0; i < 4; i++) setTimeout(() => this.fx.flash(jitter(at.clone().multiplyScalar(1.015), 0.015), 0.7, 0xffffff), i * 90);
        if (e.hit) setTimeout(() => this.fx.burst(at.clone().multiplyScalar(1.015), 0.5), 380);
        break;
      case 'ground':
        this.fx.flash(at.clone().multiplyScalar(1.006), 0.6);
        if (e.hit) setTimeout(() => this.fx.burst(at.clone().multiplyScalar(1.008), 0.45), 200);
        break;
    }
  }

  private shoot(a: THREE.Vector3, b: THREE.Vector3, lift: number, dur: number, color: number, done: () => void, rocket?: string) {
    const glow = new THREE.SpriteMaterial({ map: glowTexture(), color: rocket ? 0xffb060 : color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), light = new THREE.Sprite(glow);
    light.scale.setScalar(rocket ? 0.6 : 0.012); light.userData.glows = true;
    let head: THREE.Object3D = light;
    // an interceptor in the colour of its nation, on its flame
    if (rocket) { head = new THREE.Group(); light.position.x = -0.62; head.add(missile('guard', rocket), light); head.scale.setScalar(0.03); head.userData.smoky = true; }
    this.scene.add(head);
    this.shots.push({ a: a.clone().normalize(), b: b.clone().normalize(), lift: lift + (b.length() - 1), t: 0, dur, head, glow, color, done });
  }

/** Satellites in orbit (§8): geostationary high above their territory with a beam down, low-orbit close in with the path ahead bright and the path behind faint. */
  setSatellites(sats: Satellite[], colors: Record<string, string>, clock: number, phase: { turn: number; phase: string }) {
    this.space.turn = phase.turn;
    if (!this.sats.parent) this.scene.add(this.sats);
    for (const c of [...this.sats.children]) { this.sats.remove(c); c.traverse((o) => { if (o.userData.shared) return; const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); }); }
    this.satSpin = [];
    for (const sat of sats) {
      const col = new THREE.Color(colors[sat.owner] ?? '#ffffff');
      const body = new THREE.Group();
      const model = realStructure('satellite', colors[sat.owner] ?? '#ffffff', 0.06);
      if (model) { model.traverse((o) => { o.userData.shared = true; }); body.add(model); } else {
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.022), new THREE.MeshStandardMaterial({ color: 0xd8dde6, metalness: 0.7, roughness: 0.35, emissive: col, emissiveIntensity: 0.35 }));
      const panelMat = new THREE.MeshStandardMaterial({ color: 0x1d3f8a, metalness: 0.4, roughness: 0.3, emissive: 0x0a1a40, emissiveIntensity: 0.6, side: THREE.DoubleSide });
      for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.012), panelMat); p.position.x = sx * 0.024; body.add(p); }
      body.add(core);
      }
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: col, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.setScalar(0.03); glow.renderOrder = SKY; body.add(glow);
      let pos: THREE.Vector3;
      const cover = satCoverage(phase as never, sat);
      if (sat.kind === 'geo') {
        const up = tileVec(sat.tile ?? 0);
        pos = up.clone().multiplyScalar(1.62);
        // a faint beam to the territory it watches
        const beam = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.6, 24, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        beam.position.copy(up.clone().multiplyScalar(1.31));
        beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up.clone().normalize()); // apex at the satellite
        this.sats.add(beam);
      } else {
        const g = groundPoint(sat, clock), alt = sat.kind === 'meo' ? 1.38 : 1.13;
        pos = lonLatToVec(g.lon, g.lat, alt);
        // bright where it will pass over the coming phases, faint where it came from (not before its launch)
        const path = (span: number, width: number, strength: number) => orbitLine((f) => { const q = groundPoint(sat, clock + f * span); return lonLatToVec(q.lon, q.lat, alt); }, Math.ceil(Math.abs(span) * (sat.kind === 'meo' ? 40 : 120)), col, width, strength);
        const past = Math.min(1.5, clock - sat.launched);
        for (const l of [...(past > 0 ? [path(-past, 1.6, 0.34)] : []), path(3, 2.6, 1)]) { l.userData.way = true; l.renderOrder = SKY; this.sats.add(l); }
      }
      body.position.copy(pos);
      body.lookAt(0, 0, 0);
      this.sats.add(body);
      this.satSpin.push(body);
      // footprint on the ground
      for (const t of cover.slice(0, 1)) {
        const up = tileVec(t);
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), new THREE.MeshBasicMaterial({ color: 0x5adcff, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
        ring.position.copy(up).multiplyScalar(1.002); ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), up);
        ring.scale.setScalar(sat.kind === 'geo' ? 0.12 : 0.09);
        this.sats.add(ring);
      }
    }
  }

  setBattles(tiles: Set<number>) {
    for (const [t, m] of this.battleRings) if (!tiles.has(t)) { this.scene.remove(m); this.battleRings.delete(t); this.unitsDirty = true; }
    for (const t of tiles) {
      if (this.battleRings.has(t)) continue;
      const k = markerScale(t);
      const m = new THREE.Mesh(new THREE.RingGeometry(0.95, 1, 64), new THREE.MeshBasicMaterial({ color: 0xe02020, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      const up = tileVec(t);
      m.position.copy(up).multiplyScalar(1.0012);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), up);
      m.userData.k = 0.035 * k;
      this.scene.add(m);
      this.battleRings.set(t, m); this.unitsDirty = true;   // aircraft there go over to the attack
      this.fx.shockwave(up, 0.12 * k, 1, 0xff4040);
    }
  }

  /** Nothing is drawn until everything that stands on the globe is made and the graphics card has its programs. */
  private opening = true;
  private gone = false;
  async open() {
    const stop = () => this.gone;   // asked anew after every wait
    // the map is painted in the frame after this one
    await new Promise<void>((r) => { const t = setTimeout(r, 250); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });
    while (this.job && !stop()) { const job = this.job; await steps((function* () { yield* job; })(), 8, () => this.gone || this.job !== job); if (this.job === job) this.job = null; }
    if (stop()) return;
    await this.garrison.bodies.loaded; if (stop()) return;
    this.rebuildUnits(); this.garrison.bodies.prepare(Object.values(this.colors)[0] ?? '#888'); await breathe(); if (stop()) return;
    const r = this.renderer, dist = this.camera.position.length();
    this.updateView(dist); this.follow(dist);
    this.space.ready(r); await breathe(); if (stop()) return;
    await built(r, this.scene, this.view, false, stop);
    // what is needed later on, too: the light alone (glow), ships in the sea's mirror. Made at the moment they first show, they would hold up the picture
    if (!stop()) await built(r, shining(this.scene), this.view, true, stop, this.scene);
    this.mirror.shore(this.life.ports.slice(0, 1).map((h) => h.at));
    if (!stop()) await this.mirror.ready(r, this.view, this.scene, stop);
    // the big pictures one at a time, or the first frame would wait for all of them
    for (const t of [this.baseTex, this.tex, this.ground.m.emissiveMap, (this.clouds.material as THREE.MeshLambertMaterial).map, skins()]) { if (stop()) return; if (t) r.initTexture(t); await breathe(); }
    if (stop()) return;
    this.opening = false; this.clock.getDelta();
    this.rehearse();
    this.loop();
  }

  /** One picture from near by that nobody sees (the next is drawn over it at once): the first time the card draws mountains,
   *  shadows and mirrored ships takes it long, and that should not happen on the way down. */
  private rehearse() {
    if (onTouch()) return;
    const at = this.camera.position.clone(), near = 1.3;
    this.camera.position.setLength(near); this.camera.lookAt(0, 0, 0);
    this.updateView(near); this.follow(near); this.ground.tick(0, near); this.ground.sink(this.terrain.update(this.view, near));
    this.mirror.draw(this.renderer, this.view, near, { key: this.key, sky: this.sky, scene: this.scene }, true);
    this.renderer.render(this.scene, this.view); this.glow.draw(this.renderer, this.scene, this.view, 0.55, (depth) => this.mist?.draw(this.renderer, this.view, depth, near, this.key, this.sky, this.sunward, 0));
    this.camera.position.copy(at); this.camera.lookAt(0, 0, 0);
  }

  private listened = 0; private aim = new THREE.Vector3(); private puff = new THREE.Vector3(); private size3 = new THREE.Vector3();
  private loop = () => {
    if (this.opening) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    if (this.job) { const job = this.job; while (performance.now() - now < 5) if (job.next().done) { if (this.job === job) this.job = null; break; } }
    const moving = now < this.lively || !!this.fly || this.movers.length > 0 || this.shots.length > 0 || this.volley.busy;
    if (this.drawn && (mapFrozen() || skipFrame(now, this.drawn, moving))) return;
    if (this.sharp.frame(now - this.drawn, moving)) { this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.sharp.ratio)); try { localStorage.setItem('annex.sharp', String(this.sharp.level)); } catch { /* private mode */ } }
    this.drawn = now;
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;
    for (const b of this.satSpin) b.rotateZ(dt * 0.4);
    const time = this.time;
    let dist = this.camera.position.length();
    this.controls.rotateSpeed = Math.max(0.05, (dist - 1) * 0.55);
    this.controls.zoomSpeed = Math.max(0.3, (dist - 1) * 0.8);

    if (this.fly) {
      const f = this.fly;
      f.t += dt / f.dur;
      const e = f.t >= 1 ? 1 : f.soft ? f.t * f.t * (3 - 2 * f.t) : 1 - Math.pow(1 - f.t, 3);
      const p = arcPoint(f.from, f.to, e, 0).setLength(f.dist0 + (f.dist1 - f.dist0) * e);
      this.camera.position.copy(p);
      if (f.lean && f.turn) { this.lean = f.lean[0] + (f.lean[1] - f.lean[0]) * e; this.turned = f.turn[0] + (f.turn[1] - f.turn[0]) * e; }
      if (f.t >= 1) this.fly = undefined;
    }
    this.drive(dt);
    this.controls.update(); dist = this.camera.position.length();
    this.updateView(dist);
    this.follow(dist);
    this.ground.tick(time, dist); this.ground.sink(this.terrain.update(this.view, dist));
    if (now > this.listened + 220) { this.listened = now; look(overGlobe(dist, this.view, this.host, this.facilities.children)); }

    for (let i = this.movers.length - 1; i >= 0; i--) {
      const m = this.movers[i];
      m.t += dt / m.dur;
      const e = m.t >= 1 ? 1 : m.t < 0.5 ? 2 * m.t * m.t : 1 - Math.pow(-2 * m.t + 2, 2) / 2;
      const p = arcPoint(m.a, m.b, e, m.ground ? 0 : m.lift).multiplyScalar(1.0004);
      const ahead = m.ground ? m.b.clone() : arcPoint(m.a, m.b, Math.min(1, e + 0.01), m.lift).multiplyScalar(1.0004);
      if (m.ground) p.setLength(1.0004 + rise(p));
      orient(m.obj, p, e > 0.995 && m.ground ? m.b.clone().sub(m.a) : ahead.sub(p));
      if (m.ground) settle(m.obj, m.type, MODEL * UNIT_LENGTH[m.type] * 0.52, m.joints);
      if (m.joints) {   // it keeps its gun on the enemy while it drives
        const foe = this.foes[m.to + '|' + m.owner], way = foe === undefined ? null : tileVec(foe).sub(p); m.obj.updateMatrixWorld(true);
        m.joints.aim(way && way.length() > 0.008 ? way : null, m.type === 'artillery' ? 0.2 : m.joints.rest, p.clone().normalize(), dt, m.ground ? overLand : undefined);
      }
      if (m.squad && !m.under) { m.under = true; this.garrison.post(m.squad, m.obj, this.colors[m.owner] ?? '#888', this.faces(m.owner, m.to), TALL, m.ground ? 'run' : 'lifted'); }
      (m.trail.material as THREE.LineDashedMaterial).opacity = 0.9 * (1 - Math.max(0, m.t - 0.6) / 0.4);
      if (Math.random() < dt * 8) this.fx.smoke(p, 0.25);
      if (m.t >= 1) {
        this.units.remove(m.obj);
        this.scene.remove(m.trail); m.trail.geometry.dispose();
        if (m.joints) this.looks.set(`${m.to}|${m.owner}|${m.type}`, m.joints.facing(new THREE.Vector3()));
        if (m.squad) this.garrison.arrive(m.squad, m.to + '|' + m.owner);
        for (const id of m.ids) this.moving.delete(id);
        this.movers.splice(i, 1);
        this.fx.shockwave(m.b, 0.04, 0.6, 0xaad4ff);
        this.unitsDirty = true;
      }
    }
    if (this.unitsDirty) this.rebuildUnits();
    for (let i = this.turning.length - 1; i >= 0; i--) if (this.lay(this.turning[i], dt)) this.turning.splice(i, 1);
    this.garrison.update(dt, this.view, this.renderer.domElement.height);

    for (let i = this.shots.length - 1; i >= 0; i--) {
      const sh = this.shots[i];
      sh.t += dt / sh.dur;
      const p = arcPoint(sh.a, sh.b, Math.min(1, sh.t), sh.lift);
      if (sh.t >= 1) p.setLength(1 + (sh.lift > 0 ? 0.012 : 0.002));
      if (sh.head.userData.smoky) { const on = arcPoint(sh.a, sh.b, Math.min(1, sh.t + 0.01), sh.lift).sub(arcPoint(sh.a, sh.b, Math.min(0.99, sh.t), sh.lift)); if (on.lengthSq() > 0) sh.head.quaternion.setFromUnitVectors(EAST, on.normalize()); }
      sh.head.position.copy(p);
      if (sh.head.userData.smoky) this.fx.smoke(p, 0.18);
      else if (Math.random() < 0.5) this.fx.flash(p, 0.35, sh.color);
      if (sh.t >= 1) {
        this.scene.remove(sh.head); sh.glow.dispose();
        this.shots.splice(i, 1);
        sh.done();
      }
    }
    for (const f of this.flyers) {
      const g = groundOf(f.tile), q = pose(f, time), p = g.at(q.x, q.y, 1.0003 + q.h), on = g.at(q.x + q.hx * 0.001, q.y + q.hy * 0.001, 1.0003 + q.h);
      orient(f.obj, p, on.sub(p)); f.obj.rotateX(-q.bank);
      if (f.duty !== 'attack') continue;
      f.puff -= dt;
      if (q.run && f.puff <= 0) { const at = jitter(g.at(q.x, q.y, 1.0008), 0.003); if (f.big) { this.fx.explode(at, 0.22); f.puff = 0.3; } else { this.fx.flash(at, 0.3); f.puff = 0.1; } }
    }
    // what turns, smokes and moves about is worked out only where it can be seen
    if (dist < 1.9) {
      for (const r of this.facAnim.rock) r.obj.rotation.z = Math.sin(time * r.speed + r.ph) * r.amp;
      for (const c of this.facAnim.swing) { const u = Math.sin(time * 0.16 + c.ph); c.obj.rotation.y = c.from + 1.5 * (u - Math.sin(u * Math.PI * 2) / (Math.PI * 2)); }
      this.facAnim.spin.forEach((sp, i) => { sp.obj.rotation[sp.axis] += dt * sp.speed * (sp.wind ? 0.85 + 0.3 * Math.sin(time * 0.23 + i * 1.9) + 0.14 * Math.sin(time * 0.71 + i) : 1); });
    }
    animateRadars(this.radarRigs, dt);
    this.life.update(time, dist, this.aim.copy(this.camera.position).normalize());
    this.mirror.shore(this.life.waters.map((h) => h.at));
    this.woods.share = this.sharp.level > 1 ? 0.55 : 1; this.woods.update(this.view, dist);
    const low = this.life.live > 0.05;
    if (low || dist < 1.9) for (const v of this.facAnim.smoke) {
      if (!low && !v.far) continue;
      if ((v.due -= dt) > 0) continue;
      v.due = (onTouch() ? 2 : 1) / v.rate * (0.7 + Math.random() * 0.6);
      const p = this.puff.setFromMatrixPosition(v.obj.matrixWorld); if (p.distanceTo(this.aim) > Math.max(0.05, (dist - 1) * 0.9)) continue;
      this.fx.vapour.smoke(p, p.clone().normalize(), v.size * this.size3.setFromMatrixColumn(v.obj.matrixWorld, 0).length(), v.steam ? PALE : SMOKE, 5, v.thick * (v.far ? Math.max(0.7, this.life.live) : this.life.live));
    }
    for (const b of this.bobbers) b.obj.position.copy(b.base).addScaledVector(b.up, Math.sin(time * 2 + b.ph) * 0.0003);

    // battles: pulsing rings, gunfire and the odd explosion
    this.battleTimer += dt;
    for (const [t, m] of this.battleRings) {
      const s = m.userData.k * (1 + 0.15 * Math.sin(time * 5));
      m.scale.setScalar(s);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.35 * Math.sin(time * 5);
      const c = tileVec(t, 1.002);
      if (Math.random() < dt * 6) this.fx.flash(jitter(c, m.userData.k * 0.8), 0.8);
      if (Math.random() < dt * 1.2) this.fx.explode(jitter(c, m.userData.k * 0.7), 0.3, TILES[t].kind === 'sea');
      if (Math.random() < dt * 3) this.fx.smoke(jitter(c, m.userData.k * 0.5), 0.6);
    }

    this.clouds.rotation.y += dt * 0.004;
    const haze = Math.min(0.35, Math.max(0, (dist - 1.35) * 0.4));
    this.clouds.visible = haze > 0; (this.clouds.material as THREE.MeshLambertMaterial).opacity = haze;
    this.weather(dt, dist);
    this.volley.update(this.view.position);
    // the paths of satellites step back while missiles draw theirs
    const clear = !this.volley.busy;
    for (const c of this.sats.children) if (c.userData.way) c.visible = clear;
    this.fx.update(dt, this.view.position);
    this.view.updateMatrixWorld(); this.placeLabels();   // before the picture is drawn: what has just been set up anew must not flash up
    this.mirror.draw(this.renderer, this.view, dist, { key: this.key, sky: this.sky, scene: this.scene });
    shine.lamps.value = 0.7; shine.marks.value = 0.85 * breath(time); gradeTo(GLOBE);
    this.haze.light(this.view.position, this.sunward);
    this.space.draw(this.view, this.host, (dist - 2.2) / 1.5, dt, this.renderer.getPixelRatio());
    this.renderer.render(this.scene, this.view);
    this.glow.draw(this.renderer, this.scene, this.view, 0.55, this.mist && Mist.near(dist) ? (depth) => this.mist!.draw(this.renderer, this.view, depth, dist, this.key, this.sky, this.sunward, time) : undefined);
    this.frost.draw(this.renderer, now);
  };

  dispose() {
    this.gone = true; look(null); mapGone();
    cancelAnimationFrame(this.raf);
    this.unwatch();
    this.unwatchContext();
    this.ro.disconnect();
    this.controls.dispose(); this.steer.dispose();
    this.due.forEach(clearTimeout); this.volley.dispose(); this.garrison.dispose(); this.life.dispose(); this.woods.dispose(); this.mist?.dispose();
    this.mirror.dispose(); this.glow.dispose(); this.space.dispose(); this.frost.dispose(); this.fx.dispose();
    this.renderer.dispose();
    // phones allow few 3D contexts and little canvas memory: hand both back now rather than whenever
    this.renderer.forceContextLoss();
    this.baseCanvas.width = this.canvas.width = 0;
    this.renderer.domElement.remove();
    this.labelHost.remove();
  }
}

/** Place obj at surface point p with its +X axis pointing along `fwd` (tangent). */
const tmp = new THREE.Vector3();
const cityBadgeMats = new Map<THREE.SpriteMaterial, THREE.SpriteMaterial>();
/** The number of a city shows in front of its buildings, but behind what flies high above it: it counts as this much nearer than it is. */
const BADGE_LIFT = 0.1;
function cityBadgeMat(m: THREE.SpriteMaterial) {
  let c = cityBadgeMats.get(m);
  if (!c) { c = m.clone(); c.sizeAttenuation = false; cityBadgeMats.set(m, c);
    c.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', `#include <logdepthbuf_vertex>\nfloat nearest = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0), away = max(gl_Position.w - ${BADGE_LIFT}, nearest * 1.01);\ngl_Position.z = (projectionMatrix[3][2] / away - projectionMatrix[2][2]) * gl_Position.w;`); }; }
  return c;
}

/** The flags of single kinds of unit show from this size on the screen, and are never drawn smaller than that. */
const FLAG_PX = 18, FLAG_MIN = 21;
/** How high a howitzer that has an enemy holds its barrel. */
const HIGH = 0.6;
const overLand = (p: THREE.Vector3) => p.length() - 1 - rise(p);
/** A land unit that has been set down on the globe tips with the ground under it. `half`: half its length. `off`: how far off the middle its model stands, in its own measure. */
function settle(obj: THREE.Object3D, type: UnitType, half: number, joints?: Rig | null, off?: { x: number; z: number }) {
  const at = obj.position, base = at.length(), x = new THREE.Vector3(1, 0, 0).applyQuaternion(obj.quaternion), z = new THREE.Vector3(0, 0, 1).applyQuaternion(obj.quaternion), up = at.clone().normalize(), p = new THREE.Vector3(), lift = base - 1 - rise(up);
  const lie = obj.children[0], m = lie.children[0], ox = off ? -off.x * m.scale.x : 0, oz = off ? -off.z * m.scale.x : 0, over = joints?.sprung ? lift * 0.3 : lift;
  const under = (a: number, b: number) => { p.copy(at).addScaledVector(x, a + ox).addScaledVector(z, b + oz).normalize(); return p.multiplyScalar(1 + rise(p) + over).dot(up) - base; };
  const s = joints?.sprung ? joints.lie(under) : slopeUnder(under, half * 0.85, half * (onFoot(type) ? 0.7 : 0.42));
  if (off) { for (const c of lie.children) { c.position.x = ox; c.position.z = oz; } s.y -= s.x * ox + s.z * oz; }
  layOn(lie, s, onFoot(type));
}
function orient(obj: THREE.Object3D, p: THREE.Vector3, fwd: THREE.Vector3) {
  const up = p.clone().normalize();
  const x = fwd.clone().addScaledVector(up, -fwd.dot(up));
  if (x.lengthSq() < 1e-12) x.set(1, 0, 0).addScaledVector(up, -up.x);
  x.normalize();
  const z = x.clone().cross(up);
  obj.position.copy(p);
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, z));
}

function jitter(c: THREE.Vector3, r: number) {
  return c.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2 * r, (Math.random() - 0.5) * 2 * r, (Math.random() - 0.5) * 2 * r)).setLength(c.length());
}

let glow: THREE.Texture | null = null;
function glowTexture() {
  if (glow) return glow;
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const c = cv.getContext('2d', KEPT)!;
  const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 32, 32);
  glow = new THREE.CanvasTexture(cv);
  return glow;
}

/** The sky of the long winter: dirty snow clouds from pole to pole, drawn out along the wind. */
function ashTexture() {
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d', KEPT)!; c.fillStyle = '#6f7276'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 1500; i++) {
    const y = Math.random() * H, r = 8 + Math.random() * 34, wide = 2.4 / Math.max(0.3, Math.sin((Math.PI * y) / H)), v = Math.random() < 0.5 ? '44,45,49' : '176,180,186', x0 = Math.random() * W;
    for (const x of [x0 - W, x0, x0 + W]) {
      c.save(); c.translate(x, y); c.scale(wide, 1); c.rotate((Math.random() - 0.5) * 0.3);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(${v},0.2)`); g.addColorStop(1, `rgba(${v},0)`); c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); c.restore();
    }
  }
  // plain round the poles, where everything runs together
  for (const [y, to] of [[0, H * 0.17], [H, H * 0.83]]) { const g = c.createLinearGradient(0, y, 0, to); g.addColorStop(0, '#6f7276'); g.addColorStop(0.45, '#6f7276'); g.addColorStop(1, 'rgba(111,114,118,0)'); c.fillStyle = g; c.fillRect(0, Math.min(y, to), W, Math.abs(to - y)); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
function cloudTexture() {
  const W = 1024, H = 512;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d', KEPT)!;
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * W, y = H * (0.1 + 0.8 * Math.random());
    const r = 6 + Math.random() * 28;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${0.05 + Math.random() * 0.12})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(x, y, r * 2.2, r, 0, 0, Math.PI * 2); c.fill();
    if (x < 60) { c.beginPath(); c.ellipse(x + W, y, r * 2.2, r, 0, 0, Math.PI * 2); c.fill(); }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

