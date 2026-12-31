// Realism v2 M4: 3D view of the real-geography battlefield with both armies at their starting positions.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { COVER_NAME, Cover, type Battlefield, cellOfPos, generateBattlefield } from '../shared/battlefield';
import { UNITS } from '../shared/data';
import { TILES } from '../shared/map';
import { facesOf, folkOf } from '../shared/people';
const TILES_NAME = (t: number) => TILES[t].name;
import type { Battle, GameState, Unit } from '../shared/types';
import { buildUnit, UNIT_LENGTH } from './globe/models';
import { Rig } from './globe/rig';
import { setDown } from './lie';
import { loft } from './laying';
import { gearOf } from './globe/gear';
import { KIND } from './TerrainKey';
import { say, type M } from './guide/say';
import { createFieldScene } from './fieldScene';
import { Crew } from './soldiers/crew';
import { driveOf } from './soldiers/field';
import { createWego, stat } from '../shared/wego/sim';
import { wegoInput } from '../shared/wego/ai';
import { SKY_LABEL, type Conditions, type Sky2 } from './atmosphere';

const RELIEF: M = ['Relief {n} m', '높낮이 {n}m', 'Перепад высот {n} м', '高差 {n} 米'], GUESS: M = ['estimated terrain', '추정 지형', 'примерный рельеф', '推测地形'];
const FROM: Record<'N' | 'E' | 'S' | 'W', M> = { N: ['attack from the north', '북쪽에서 공격', 'атака с севера', '从北面进攻'], E: ['attack from the east', '동쪽에서 공격', 'атака с востока', '从东面进攻'], S: ['attack from the south', '남쪽에서 공격', 'атака с юга', '从南面进攻'], W: ['attack from the west', '서쪽에서 공격', 'атака с запада', '从西面进攻'] };
const KM = 1;                 // world units per km (12 km field)

export { attackOrigin } from '../shared/wego/ai';
import { attackOrigin } from '../shared/wego/ai';

export { battleConditions } from '../shared/wego/conditions';
import { battleConditions } from '../shared/wego/conditions';

export function BattlefieldView({ s, b }: { s: GameState; b: Battle }) {
  const game = battleConditions(s, b.tile);
  const [override, setOverride] = useState<Partial<Conditions>>({});
  const cond: Conditions = { ...game, ...override };
  const atmoRef = useRef<{ set: (c: Conditions) => void } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const [gen, setGen] = useState(0);   // built again if the 3D context is lost for good
  const cities = Object.values(s.tiles[b.tile].cities).reduce((a, x) => a + x, 0);
  const from = attackOrigin(s, b);
  const unitKey = [...(b.force[b.attacker] ?? []), ...(b.force[b.defender] ?? [])].filter((id) => s.units[id]).join(',');

  useEffect(() => {
    const el = host.current!;
    const field = generateBattlefield(b.tile, { from, cities, shore: true });
    const fsn = createFieldScene(el, field, cond, () => setGen((n) => n + 1));
    atmoRef.current = { set: fsn.setConditions };
    // same opening positions the WEGO battle uses
    const w = createWego(wegoInput(s, b, 1));
    const owner = (o: string) => s.players.find((p) => p.id === o), color = (o: string) => owner(o)?.color ?? '#888';
    const crew = new Crew((x, z) => Math.max(fsn.heightAt(x, z), fsn.sea ?? -Infinity), 0.2); fsn.scene.add(crew.group); crew.bend(fsn.atmo.normals);
    for (const u of w.units) {
      if (u.type === 'infantry') { const at = fsn.toWorld(u.x, u.y); crew.add(u.id, color(u.owner), facesOf(folkOf(owner(u.owner)), u.id), driveOf(w, field, u, 0, false, { x: at.x, z: at.z, facing: u.facing })); continue; }
      const m = buildUnit(u.type, color(u.owner), gearOf(owner(u.owner), u.type), facesOf(folkOf(owner(u.owner)), u.id));
      m.scale.setScalar(0.32);
      m.traverse((o) => { o.castShadow = true; });
      const turn = (m.rotation.y = Math.PI / 2 - (u.facing * Math.PI) / 180), g = new THREE.Group(), lie = new THREE.Group(), p = g.position.copy(fsn.toWorld(u.x, u.y, UNITS[u.type].domain === 'land' ? 0 : 0.02)); lie.add(m); g.add(lie); fsn.scene.add(g);
      if (UNITS[u.type].domain !== 'land') continue;
      const rig = u.type === 'general' ? null : Rig.of(m), ground = (x: number, z: number) => Math.max(fsn.heightAt(x, z), fsn.sea ?? -Infinity);
      setDown(lie, u.type, (x, z) => ground(p.x + x, p.z + z) - p.y, turn, 0.16 * UNIT_LENGTH[u.type], rig);
      const foe = rig && w.units.filter((e) => e.side !== u.side).sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))[0];
      if (foe) { const way = fsn.toWorld(foe.x, foe.y, 0.05).sub(p); g.updateMatrixWorld(true); rig.face(way, stat(u).indirect ? loft(Math.hypot(way.x, way.z) * 1000) : rig.rest, new THREE.Vector3(0, 1, 0), (q) => q.y - ground(q.x, q.z)); }
    }
    w.air.forEach((a, i) => {
      const own = w.units.filter((u) => u.side === a.side);
      const cx = own.length ? own.reduce((q, u) => q + u.x, 0) / own.length : 6000, cy = own.length ? own.reduce((q, u) => q + u.y, 0) / own.length : 6000;
      const m = buildUnit(a.type, color(a.owner));
      m.scale.setScalar(0.5);
      m.position.copy(fsn.toWorld(cx + (i - w.air.length / 2) * 400, cy, 1.4));
      fsn.scene.add(m);
    });
    fsn.onFrame((dt) => crew.update(dt, fsn.camera, fsn.renderer.domElement.height));
    return () => { crew.dispose(); fsn.dispose(); atmoRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.tile, from, cities, unitKey, gen]);

  useEffect(() => { atmoRef.current?.set(cond); }, [cond.hour, cond.sky]); // eslint-disable-line react-hooks/exhaustive-deps

  const field = generateBattlefield(b.tile, { from, cities, shore: true });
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
        <span data-notr>{shares.map(([c, v]) => `${say(KIND[c])} ${Math.round(v * 100)}%`).join(' · ')}</span>
        <span data-notr>{[say(RELIEF, { n: relief }), field.entry && say(FROM[field.entry.side]), field.profile === 'estimated' && say(GUESS)].filter(Boolean).join(' · ')}</span>
      </div>
    </div>
  );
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
