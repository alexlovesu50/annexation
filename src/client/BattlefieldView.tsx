// Realism v2 M4: 3D view of the real-geography battlefield with both armies at their starting positions.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { COVER_NAME, Cover, type Battlefield, cellOfPos, generateBattlefield } from '../shared/battlefield';
import { UNITS } from '../shared/data';
import { TILES } from '../shared/map';
const TILES_NAME = (t: number) => TILES[t].name;
import type { Battle, GameState, Unit } from '../shared/types';
import { buildUnit } from './globe/models';
import { buildScatter, buildTerrain, buildWater } from './battlefield3d';
import { Atmosphere, SKY_LABEL, type Conditions, type Sky2 } from './atmosphere';
import { hasProfile } from '../shared/battlefield';

const KM = 1;                 // world units per km (12 km field)

/** Where the attack came from: the tile most attacking units entered from. */
export function attackOrigin(s: GameState, b: Battle) {
  const c = new Map<number, number>();
  for (const id of b.force[b.attacker] ?? []) { const f = s.units[id]?.enteredFrom; if (f !== undefined && f !== b.tile) c.set(f, (c.get(f) ?? 0) + 1); }
  return [...c.entries()].sort((x, y) => y[1] - x[1])[0]?.[0];
}

/**
 * Local time and weather for a battle: the game's weather for the tile (realism v2 §2) refined by geography,
 * and the hour from a turn clock shifted by the territory's longitude.
 */
export function battleConditions(s: GameState, tile: number): Conditions {
  const t = TILES[tile], lat = 78 - t.y / 6, lon = -169 + t.x / 6;
  const hash = ((tile * 2654435761) ^ (s.turn * 40503)) >>> 0;
  const utc = (s.turn * 7 + 10) % 24;
  const hour = (((utc + lon / 15) % 24) + 24) % 24;
  const cold = Math.abs(lat) > 55 || (generateBattlefield(tile).cover.filter((c) => c === Cover.Snow).length > 2000);
  const dry = generateBattlefield(tile).cover.filter((c) => c === Cover.Desert).length > 3000;
  const w = s.weather?.[tile];
  let sky: Sky2 = 'clear';
  if (w === 'storm') sky = cold ? 'snow' : 'storm';
  else if (w === 'cloudy') sky = cold ? (hash % 2 ? 'snow' : 'overcast') : dry ? 'haze' : hash % 3 === 0 ? 'rain' : 'overcast';
  else if (dry) sky = 'haze';
  else if (hour > 4 && hour < 9 && hash % 4 === 0 && hasProfile(tile)) sky = 'fog';
  return { hour, sky, lat };
}

export function BattlefieldView({ s, b }: { s: GameState; b: Battle }) {
  const game = battleConditions(s, b.tile);
  const [override, setOverride] = useState<Partial<Conditions>>({});
  const cond: Conditions = { ...game, ...override };
  const atmoRef = useRef<{ set: (c: Conditions) => void } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const cities = Object.values(s.tiles[b.tile].cities).reduce((a, x) => a + x, 0);
  const from = attackOrigin(s, b);
  const unitKey = [...(b.force[b.attacker] ?? []), ...(b.force[b.defender] ?? [])].filter((id) => s.units[id]).join(',');

  useEffect(() => {
    const el = host.current!;
    const field = generateBattlefield(b.tile, { from, cities });
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 1000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.maxPolarAngle = 1.35; controls.minDistance = 1.5; controls.maxDistance = 26;
    const atmo = new Atmosphere(scene, renderer, camera, (field.n * field.cell) / 1000);
    const { terrain, heightAt, base, minH } = buildTerrain(field);
    scene.add(terrain);
    // lit windows and street lamps: invisible by day, glowing at night
    const lampPos: number[] = [];
    for (let k = 0; k < field.cover.length; k++) if (field.cover[k] === Cover.Urban || (field.cover[k] === Cover.Road && k % 5 === 0)) {
      const i = k % field.n, j = Math.floor(k / field.n), sz = (field.n * field.cell) / 1000;
      for (let q = 0; q < (field.cover[k] === Cover.Urban ? 4 : 1); q++) {
        const x = (i / (field.n - 1) - 0.5) * sz + (((k * 7 + q * 13) % 11) / 11 - 0.5) * 0.1, z = (j / (field.n - 1) - 0.5) * sz + (((k * 5 + q * 17) % 13) / 13 - 0.5) * 0.1;
        lampPos.push(x, heightAt(x, z) + 0.02, z);
      }
    }
    const lampGeo = new THREE.BufferGeometry(); lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPos, 3));
    const lampMat = new THREE.PointsMaterial({ color: new THREE.Color(0xffc879).multiplyScalar(3), size: 0.05, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    scene.add(new THREE.Points(lampGeo, lampMat));
    const terrainMat = terrain.material as THREE.MeshStandardMaterial;
    const apply = (c: Conditions) => {
      atmo.set(c);
      lampMat.opacity = Math.min(1, atmo.night * 1.4);
      terrainMat.roughness = 0.93 - atmo.wet * 0.45;
      terrainMat.color.setScalar(1 - atmo.wet * 0.18);
    };
    apply(cond);
    atmoRef.current = { set: apply };
    if (import.meta.env.DEV) (window as unknown as { __bf: unknown }).__bf = { atmo, scene, renderer, camera };
    const water = buildWater(field, minH);
    scene.add(water.mesh);
    scene.add(buildScatter(field, heightAt));
    if (field.entry) scene.add(entryStrip(field, heightAt));

    // armies: defenders where they were deployed (§1), attackers spread along the entry edge
    const color = (o: string) => s.players.find((p) => p.id === o)?.color ?? '#888';
    const size = (field.n * field.cell) / 1000;
    const place = (u: Unit, i: number, side: 'A' | 'D') => {
      let ci: number, cj: number;
      if (side === 'D') {
        [ci, cj] = cellOfPos(u.pos, field.n);
        ci = Math.round(field.n / 2 + (ci - field.n / 2) * 0.6); cj = Math.round(field.n / 2 + (cj - field.n / 2) * 0.6);
      } else {
        const along = 0.25 + ((i * 0.618) % 1) * 0.5, depth = 4 + (i % 3) * 3;
        const sideE = field.entry?.side ?? 'S';
        ci = Math.round(sideE === 'E' ? field.n - 1 - depth : sideE === 'W' ? depth : along * field.n);
        cj = Math.round(sideE === 'S' ? field.n - 1 - depth : sideE === 'N' ? depth : along * field.n);
      }
      ci += (i % 4) - 1.5; cj += Math.floor(i / 4) % 3 - 1;
      while (field.cover[Math.round(cj) * field.n + Math.round(ci)] === Cover.Water && ci > 1) ci -= 2;
      const x = (ci / (field.n - 1) - 0.5) * size, z = (cj / (field.n - 1) - 0.5) * size;
      const m = buildUnit(u.type, color(u.owner));
      const air = UNITS[u.type].domain === 'air';
      m.scale.setScalar(air ? 0.5 : 0.32);
      m.position.set(x, heightAt(x, z) + (air ? 1.4 : 0.02), z);
      const face = side === 'D' ? u.facing ?? 0 : ((field.entry?.bearing ?? 180) + 180) % 360;
      m.rotation.y = Math.PI / 2 - (face * Math.PI) / 180;
      m.traverse((o) => { o.castShadow = true; });
      scene.add(m);
    };
    (b.force[b.defender] ?? []).map((id) => s.units[id]).filter(Boolean).forEach((u, i) => place(u, i, 'D'));
    (b.force[b.attacker] ?? []).map((id) => s.units[id]).filter(Boolean).forEach((u, i) => place(u, i, 'A'));

    const eb = field.entry?.bearing ?? 180;
    const a = (eb * Math.PI) / 180; // camera behind the attackers, looking at the defence
    camera.position.set(Math.sin(a) * 9, 7, -Math.cos(a) * 9);
    controls.target.set(0, base, 0);

    const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); atmo.setSize(w, h); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(el);
    let raf = 0;
    const t0 = performance.now();
    let last = t0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      water.tick((now - t0) / 1000); controls.update(); atmo.render(dt);
    };
    loop();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); atmo.dispose(); renderer.dispose(); el.removeChild(renderer.domElement); atmoRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.tile, from, cities, unitKey]);

  useEffect(() => { atmoRef.current?.set(cond); }, [cond.hour, cond.sky]); // eslint-disable-line react-hooks/exhaustive-deps

  const field = generateBattlefield(b.tile, { from, cities });
  const shares = COVER_NAME.map((c, i) => [c, field.cover.filter((x) => x === i).length / field.cover.length] as const).filter(([, v]) => v > 0.02).sort((x, y) => y[1] - x[1]);
  const relief = Math.round(Math.max(...field.height) - Math.min(...field.height));
  return (
    <div className="bfield">
      <div ref={host} className="bfield-gl" />
      <div className="bfield-sky">
        <label>🕐 <input type="range" min={0} max={23.75} step={0.25} value={cond.hour} onChange={(e) => setOverride((o) => ({ ...o, hour: Number(e.target.value) }))} />
          <b>{String(Math.floor(cond.hour)).padStart(2, '0')}:{String(Math.round((cond.hour % 1) * 60)).padStart(2, '0')}</b></label>
        <select value={cond.sky} onChange={(e) => setOverride((o) => ({ ...o, sky: e.target.value as Sky2 }))}>
          {(Object.keys(SKY_LABEL) as Sky2[]).map((k) => <option key={k} value={k}>{SKY_LABEL[k]}</option>)}
        </select>
        {(override.hour !== undefined || override.sky) && <button className="small" onClick={() => setOverride({})} title="Back to the battle's actual time and weather">↺ Actual</button>}
      </div>
      <div className="bfield-info">
        <b>12 × 12 km battlefield</b>
        <span>{shares.map(([c, v]) => `${c} ${Math.round(v * 100)}%`).join(' · ')}</span>
        <span>Relief {relief} m{field.entry ? ` · attack from the ${({ N: 'north', E: 'east', S: 'south', W: 'west' })[field.entry.side]}` : ''}{field.profile === 'estimated' ? ' · estimated terrain' : ''}</span>
      </div>
    </div>
  );
}

function entryStrip(f: Battlefield, heightAt: (x: number, z: number) => number) {
  const size = (f.n * f.cell) / 1000 * KM, half = size / 2, d = 1.2;
  const side = f.entry!.side;
  const w = side === 'N' || side === 'S' ? size : d, h = side === 'N' || side === 'S' ? d : size;
  const x = side === 'E' ? half - d / 2 : side === 'W' ? -half + d / 2 : 0, z = side === 'S' ? half - d / 2 : side === 'N' ? -half + d / 2 : 0;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.18, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, heightAt(x, z) + 0.4, z);
  return m;
}

/** Peacetime look at the ground a territory would be defended on (opened from the tile panel). */
export function TerrainPreview({ s, tile, onClose }: { s: GameState; tile: number; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const units = Object.values(s.units).filter((u) => u.tile === tile && !u.carriedBy);
  const owners = new Map<string, number>();
  for (const u of units) owners.set(u.owner, (owners.get(u.owner) ?? 0) + 1);
  for (const [o, c] of Object.entries(s.tiles[tile].cities)) if (c) owners.set(o, (owners.get(o) ?? 0) + c);
  const def = [...owners.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  const b = { id: 'preview', tile, domain: 'land', attacker: '', defender: def, force: { [def]: units.filter((u) => u.owner === def).map((u) => u.id) } } as unknown as Battle;
  return (
    <div className="bscreen dom-land" onClick={onClose}>
      <div className="bscenery" />
      <header className="bhead" onClick={(e) => e.stopPropagation()}>
        <button className="small" onClick={onClose}>← Back to map</button>
        <div className="bplace"><b>🗺 {TILES_NAME(tile)}</b><small>terrain a battle here would be fought on</small></div>
      </header>
      <div className="bbody" onClick={(e) => e.stopPropagation()}><main className="bcenter"><BattlefieldView s={s} b={b} /></main></div>
    </div>
  );
}
