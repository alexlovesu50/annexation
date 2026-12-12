// Realism v2 M4: 3D view of the real-geography battlefield with both armies at their starting positions.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { COVER_NAME, Cover, type Battlefield, cellOfPos, generateBattlefield } from '../shared/battlefield';
import { UNITS } from '../shared/data';
import { TILES } from '../shared/map';
const TILES_NAME = (t: number) => TILES[t].name;
import type { Battle, GameState, Unit } from '../shared/types';
import { buildUnit } from './globe/models';

const COLORS: Record<string, [number, number, number]> = {
  water: [0.12, 0.3, 0.45], open: [0.55, 0.6, 0.38], farm: [0.62, 0.62, 0.32], forest: [0.16, 0.3, 0.14], urban: [0.5, 0.48, 0.45],
  desert: [0.83, 0.71, 0.5], wetland: [0.33, 0.42, 0.3], snow: [0.93, 0.95, 0.98], rock: [0.48, 0.45, 0.42], road: [0.36, 0.33, 0.3],
};
const KM = 1;                 // world units per km (12 km field)
const VZ = 1.6 / 1000;        // vertical exaggeration: world units per metre

/** Where the attack came from: the tile most attacking units entered from. */
export function attackOrigin(s: GameState, b: Battle) {
  const c = new Map<number, number>();
  for (const id of b.force[b.attacker] ?? []) { const f = s.units[id]?.enteredFrom; if (f !== undefined && f !== b.tile) c.set(f, (c.get(f) ?? 0) + 1); }
  return [...c.entries()].sort((x, y) => y[1] - x[1])[0]?.[0];
}

export function BattlefieldView({ s, b }: { s: GameState; b: Battle }) {
  const host = useRef<HTMLDivElement>(null);
  const cities = Object.values(s.tiles[b.tile].cities).reduce((a, x) => a + x, 0);
  const from = attackOrigin(s, b);
  const unitKey = [...(b.force[b.attacker] ?? []), ...(b.force[b.defender] ?? [])].filter((id) => s.units[id]).join(',');

  useEffect(() => {
    const el = host.current!;
    const field = generateBattlefield(b.tile, { from, cities });
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9fb8d0);
    scene.fog = new THREE.Fog(0x9fb8d0, 14, 40);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 200);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.maxPolarAngle = 1.35; controls.minDistance = 1.5; controls.maxDistance = 26;
    scene.add(new THREE.HemisphereLight(0xdfefff, 0x4a3f30, 0.9));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sun.position.set(-8, 12, 6); sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
    sun.shadow.mapSize.set(2048, 2048);
    scene.add(sun);

    const { terrain, heightAt, base } = buildTerrain(field);
    scene.add(terrain);
    scene.add(buildWater(field, base));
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

    const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(el);
    let raf = 0;
    const loop = () => { raf = requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); };
    loop();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); renderer.dispose(); el.removeChild(renderer.domElement); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.tile, from, cities, unitKey]);

  const field = generateBattlefield(b.tile, { from, cities });
  const shares = COVER_NAME.map((c, i) => [c, field.cover.filter((x) => x === i).length / field.cover.length] as const).filter(([, v]) => v > 0.02).sort((x, y) => y[1] - x[1]);
  const relief = Math.round(Math.max(...field.height) - Math.min(...field.height));
  return (
    <div className="bfield">
      <div ref={host} className="bfield-gl" />
      <div className="bfield-info">
        <b>12 × 12 km battlefield</b>
        <span>{shares.map(([c, v]) => `${c} ${Math.round(v * 100)}%`).join(' · ')}</span>
        <span>Relief {relief} m{field.entry ? ` · attack from the ${({ N: 'north', E: 'east', S: 'south', W: 'west' })[field.entry.side]}` : ''}{field.profile === 'estimated' ? ' · estimated terrain' : ''}</span>
      </div>
    </div>
  );
}

function buildTerrain(f: Battlefield) {
  const size = (f.n * f.cell) / 1000 * KM;
  const g = new THREE.PlaneGeometry(size, size, f.n - 1, f.n - 1);
  g.rotateX(-Math.PI / 2);
  const minH = Math.min(...f.height);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  for (let k = 0; k < pos.count; k++) {
    const h = (f.height[k] - minH) * VZ;
    pos.setY(k, h);
    const c = COLORS[COVER_NAME[f.cover[k]]];
    const jitter = 0.9 + ((k * 2654435761) % 1000) / 5000;
    const shade = 0.85 + Math.min(0.3, h * 0.25);
    col[k * 3] = c[0] * jitter * shade; col[k * 3 + 1] = c[1] * jitter * shade; col[k * 3 + 2] = c[2] * jitter * shade;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const terrain = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: false }));
  terrain.receiveShadow = true;
  const heightAt = (x: number, z: number) => {
    const i = Math.max(0, Math.min(f.n - 1, Math.round((x / size + 0.5) * (f.n - 1))));
    const j = Math.max(0, Math.min(f.n - 1, Math.round((z / size + 0.5) * (f.n - 1))));
    return (f.height[j * f.n + i] - minH) * VZ;
  };
  const dry = [...f.height].filter((_, k) => f.cover[k] !== Cover.Water);
  const base = dry.length ? (dry.reduce((a, x) => a + x, 0) / dry.length - minH) * VZ : 0;
  return { terrain, heightAt, base };
}

function buildWater(f: Battlefield, _base: number) {
  const size = (f.n * f.cell) / 1000 * KM;
  const minH = Math.min(...f.height);
  // sea surface: just under the lowest dry ground (rivers are painted into the terrain colours)
  const dry = [...f.height].filter((_, k) => f.cover[k] !== Cover.Water);
  const lowDry = dry.length ? Math.min(...dry) : minH;
  const sea = f.height.some((h, k) => f.cover[k] === Cover.Water && h < lowDry - 3);
  const water = sea ? [1] : [];
  const level = (lowDry - minH - 2) * VZ;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ color: 0x2a5d80, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.82 }));
  m.rotation.x = -Math.PI / 2; m.position.y = level;
  m.visible = water.length > 0;
  return m;
}

function buildScatter(f: Battlefield, heightAt: (x: number, z: number) => number) {
  const size = (f.n * f.cell) / 1000 * KM, g = new THREE.Group();
  const trees: THREE.Matrix4[] = [], houses: THREE.Matrix4[] = [];
  const q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let r = f.tile * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let j = 0; j < f.n; j++) for (let i = 0; i < f.n; i++) {
    const c = f.cover[j * f.n + i];
    const x = (i / (f.n - 1) - 0.5) * size, z = (j / (f.n - 1) - 0.5) * size;
    if (c === Cover.Forest) for (let t = 0; t < 2; t++) {
      const tx = x + (rnd() - 0.5) * 0.12, tz = z + (rnd() - 0.5) * 0.12, h = 0.06 + rnd() * 0.05;
      trees.push(new THREE.Matrix4().compose(p.set(tx, heightAt(tx, tz) + h / 2, tz), q.identity(), s.set(h * 0.45, h, h * 0.45)));
    }
    if (c === Cover.Urban) for (let t = 0; t < 3; t++) {
      const hx = x + (rnd() - 0.5) * 0.11, hz = z + (rnd() - 0.5) * 0.11, h = 0.025 + rnd() * rnd() * 0.12;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 0.4);
      houses.push(new THREE.Matrix4().compose(p.set(hx, heightAt(hx, hz) + h / 2, hz), q.clone(), s.set(0.035 + rnd() * 0.03, h, 0.035 + rnd() * 0.03)));
    }
  }
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[]) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((x, i) => m.setMatrixAt(i, x));
    m.count = list.length; m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  g.add(inst(new THREE.ConeGeometry(0.5, 1, 6), new THREE.MeshStandardMaterial({ color: 0x1f3d1c, roughness: 0.9 }), trees));
  g.add(inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xb8b0a4, roughness: 0.8 }), houses));
  return g;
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
