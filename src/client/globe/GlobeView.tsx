import { useEffect, useMemo, useRef, useState } from 'react';
import { padOf } from '../../shared/engine/space';
import type { Unit } from '../../shared/types';
import { plantSites } from '../plantSites';
import type { MapProps } from '../MapView';
import { siteOf, siteTime } from '../sites';
import { GlobeScene, type Move } from './scene';
import { frontiers, paintBase, paintMap } from './paint';
import { forecastSky } from '../../shared/wego/conditions';
import { coveredBy, observedTiles, orbitClock } from '../../shared/engine/space';
import { hotTurns } from '../../shared/engine/blast';
import { scarOf } from '../../shared/engine/scars';
import { CAPITAL, say } from '../guide/say';
import { landmarkMap, landmarksOf } from '../../shared/landmarks';
import { loadEarth, loadStructure, loadUnitModels } from './assets';
import { had, useWarm } from './warm';
import { gearOf } from './gear';
import { UNITS } from '../../shared/data';
import { folkOf } from '../../shared/people';
import { relationOf } from '../../shared/engine/worldrules';
import { JOINTS } from './limbs';
import { TILES } from '../../shared/map';
import { ISLETS } from '../../shared/islets';
import { placeParts } from '../i18n';
import { useFresh } from '../strikes';
import { holdCount, holdName, holdingsAt, matches, type Hit } from '../holdings';

const key = (s?: Set<number>) => (s ? [...s].sort((a, b) => a - b).join(',') : '');

/** The globe. If the browser takes its 3D context away for good it is built again, looking at the same place. */
/** `stage`: whoever films it takes the camera, once the first picture is ready. */
export function GlobeView(props: MapProps & { stage?: (g: GlobeScene) => void }) {
  const [gen, setGen] = useState(0);
  const eye = useRef<[number, number, number] | null>(null);
  if (!useWarm()) return <Opening />;
  return <Globe key={gen} {...props} eye={eye} tries={gen} rebuild={() => setGen((n) => n + 1)} />;
}

const Opening = () => <div className="gameload onmap"><span className="spin" /> {'Loading the map…'}</div>;

function Globe({ s, me, selected, highlight, attackable, boosted, mode, onTile, onHover, eye, tries, rebuild, stage }: MapProps & { stage?: (g: GlobeScene) => void; eye: { current: [number, number, number] | null }; tries: number; rebuild: () => void }) {
  const [open, setOpen] = useState(false);   // the first picture is ready
  const [satModel, setSatModel] = useState(had.structures);
  const [structModels, setStructModels] = useState(had.structures);   // rebuild facilities once their models have loaded   // redraw satellites once their model has loaded
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<GlobeScene | null>(null);
  const flown = useRef(false);
  const [paint, setPaint] = useState(0);   // counts the times the painted map had to be done over
  const [earthImg, setEarthImg] = useState<HTMLImageElement | undefined>(had.earth.color);
  const prev = useRef<{ units: Record<string, Unit>; cities: Record<number, string>; battles: Set<string> } | null>(null);

  useEffect(() => {
    let g: GlobeScene;
    try { g = new GlobeScene(host.current!); } catch (err) {
      // right after a loss the browser may refuse a new context for a moment
      console.warn('[globe] no 3D context', err);
      const again = tries < 8 ? setTimeout(rebuild, 2000) : 0;
      return () => clearTimeout(again);
    }
    scene.current = g;
    if (eye.current) { g.camera.position.set(...eye.current); flown.current = true; }
    g.onRepaint = () => setPaint((n) => n + 1);
    g.onDead = rebuild;
    g.setEarth(had.earth);
    g.open().then(() => { if (scene.current === g) { setOpen(true); stage?.(g); } });
    if (import.meta.env.DEV) (window as unknown as { __globe: GlobeScene }).__globe = g; // debugging hook
    return () => { eye.current = g.camera.position.toArray(); g.dispose(); scene.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (scene.current) { scene.current.onTile = (t, hit) => { const g = scene.current, h = hit && holdingsAt(s, t).find((x) => matches(x, hit)); g?.setTag(null); if (h) g?.setTag(t, [holdName(h), holdCount(h)].filter(Boolean).join(' '), hit); onTile(t, hit); }; scene.current.onHover = onHover; } });

  // repaint the texture only when something drawn on it changed
  const hk = key(highlight), ak = key(attackable), bk = key(boosted);
  const sets = useMemo(() => ({ highlight, attackable, boosted }), [hk, ak, bk]); // eslint-disable-line react-hooks/exhaustive-deps
  // The 4096×2048 texture is expensive to redraw and upload (worst on phones), so it is redrawn only when
  // something it shows changed — ownership, fog, satellites, capitals — at most once a frame.
  const paintKey = useMemo(() => {
    const live = s.phase !== 'lobby' && !!me && s.players.some((p) => p.id === me);
    return JSON.stringify([
      s.tiles.map((t) => t.cities), s.tiles.map((t, i) => (t.fallout ? [i, t.fallout, s.turn] : 0)).filter(Boolean),
      live ? [...observedTiles(s, me!)].sort((a, b) => a - b) : null,
      me ? [...coveredBy(s, me)] : null,
      s.players.map((p) => [p.color, p.capitalTile, p.capitalGeneral ? s.units[p.capitalGeneral]?.tile : null]),
      s.phase === 'lobby',
      s.tiles.map((t) => t.marine?.length ? t.marine : 0), me ? s.players.find((p) => p.id === me)?.lanes : null,
      mode === 'diplomacy' ? [s.relations, (s.treaties ?? []).filter((t) => t.status === 'in_force').map((t) => t.id), s.battles.map((b) => b.attacker + b.defender)] : null,
    ]);
  }, [s.tiles, s.players, s.units, s.phase, s.satellites, me, mode, s.relations, s.treaties, s.battles]); // eslint-disable-line react-hooks/exhaustive-deps
  // the ground under the overlay changes only with the map mode and the imagery
  useEffect(() => {
    const g = scene.current;
    if (!g) return;
    paintBase(g.baseCanvas, mode, earthImg);
    g.baseChanged();
  }, [mode, earthImg, paint]);
  const latest = useRef(s); latest.current = s;
  const paintRaf = useRef(0);
  useEffect(() => {
    cancelAnimationFrame(paintRaf.current);
    paintRaf.current = requestAnimationFrame(() => {
      const g = scene.current;
      if (!g) return;
      paintMap(g.canvas, { s: latest.current, mode, me, ...sets, earth: earthImg });
      g.setBorders(frontiers(latest.current, mode, me));
      g.textureChanged();
    });
    return () => cancelAnimationFrame(paintRaf.current);
  }, [paintKey, mode, sets, me, earthImg, paint]);

  // optional high-fidelity assets (realism v2 M3)
  useEffect(() => {
    let live = true;
    // what came too late for the opening
    if (!had.earth.color || !had.earth.night) loadEarth().then((e) => { had.earth = e; if (!live) return; scene.current?.setEarth(e); if (e.color) setEarthImg(e.color); });
    if (!had.units) loadUnitModels().then((n) => { had.units = n > 0; if (live && n) scene.current?.modelsChanged(); });
    if (had.structures) return () => { live = false; };
    loadStructure('satellite').then((m) => { if (live && m) setSatModel(true); });
    Promise.all(['mrbm_launcher', 'museum', 'opera'].map(loadStructure)).then((ms) => { if (live && ms.some(Boolean)) { scene.current?.structuresChanged(); setStructModels(true); } });
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const g = scene.current; g?.setSelected(selected); if (g && g.tagged !== null && g.tagged !== selected) g.setTag(null); }, [selected]);
  // the kind of building looked up in the Nation tab
  // place names, sharp at any zoom (land only; more show up as you zoom in)
  useEffect(() => {
    scene.current?.setLabels(TILES.filter((t) => t.kind === 'land').map((t) => { const p = placeParts(t.name); return { tile: t.id, text: p.main, sub: p.sub } as Parameters<GlobeScene['setLabels']>[0][number]; }).concat(ISLETS.map((i) => ({ tile: -1, text: say(i.name), at: i.at, span: i.span }))));
  }, []);
  const seats = s.players.flatMap((p) => (p.capitalTile != null && !p.capitalGeneral ? [p.capitalTile + (p.founder ? 'f' : '')] : [])).sort().join();
  useEffect(() => { const l = seats ? seats.split(',') : []; scene.current?.setCapitals(l.map((x) => parseInt(x, 10)), say(CAPITAL), l.filter((x) => x.endsWith('f')).map((x) => parseInt(x, 10))); }, [seats]);
  // while cities are being placed: how many a free territory holds and what it yields
  const siteKey = siteTime(s) ? s.tiles.map((t) => Object.values(t.cities).reduce((a, b) => a + b, 0)).join('') + JSON.stringify(s.tiles.map((t) => t.sources)) : '';
  useEffect(() => {
    const sign = (k: string) => `<svg class="ico" viewBox="0 0 16 16" width="12" height="12"><use href="#i-${k}"/></svg>`, out = new Map<number, { html: string; wide: number }>();
    if (siteKey) for (const t of TILES) {
      const x = siteOf(s, t.id);
      if (x) out.set(t.id, { html: `${sign('city')}<b>${x.cap}</b>${x.out.map(([k, n]) => `${sign(k)}<b class="r">+${n}</b>`).join('')}`, wide: 36 + x.out.length * 32 });
    }
    scene.current?.setSites(out);
  }, [siteKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // over the map: the forecast my satellites bring, pirate waters, and land still too hot to rebuild
  useEffect(() => {
    scene.current?.setMarks(s.phase === 'lobby' ? [] : [
      ...[...coveredBy(s, me)].sort((a, b) => a - b).flatMap((t) => { const kind = s.weatherNext && forecastSky(s, t); return kind ? [{ tile: t, kind }] : []; }),
      ...Object.entries(s.piracy ?? {}).flatMap(([t, n]) => (n > 0.12 && TILES[+t].kind === 'sea' ? [{ tile: +t, kind: 'pirates' as const }] : [])),
      ...s.tiles.flatMap((t, i) => { const n = t.fallout ? hotTurns(s, i) : 0; return n ? [{ tile: i, kind: 'fallout' as const, n }] : []; }),
    ]);
  }, [s.weatherNext, s.satellites, s.piracy, s.tiles, s.turn, s.phase]);

  // air war: animate events that arrived since the last state (never replay old ones on load)
  const seenAir = useRef<number | null>(null);
  useEffect(() => {
    const evs = s.airEvents ?? [];
    const last = evs.at(-1)?.id ?? 0;
    if (seenAir.current === null) { seenAir.current = last; return; }
    const fresh = evs.filter((e) => e.id > seenAir.current!);
    seenAir.current = last;
    fresh.forEach((e, i) => setTimeout(() => scene.current?.airEvent(e), i * 260));
  }, [s.airEvents]);

  // missiles: fly the ones launched since the last state
  const launched = useFresh(s.missileEvents);
  useEffect(() => {
    if (!launched.length) return;
    const mine = launched.find((e) => e.owner === me && e.leg !== 'up'), at = mine ?? launched.find((e) => e.victim === me);
    scene.current?.strike(launched, Object.fromEntries(s.players.map((p) => [p.id, p.color])), at && { e: at, now: !!mine });
  }, [launched]); // eslint-disable-line react-hooks/exhaustive-deps

  // your new landmark: go and look at it
  const unveiled = useRef<number | null>(null);
  useEffect(() => {
    const pl = s.players.find((p) => p.id === me), own = pl ? landmarksOf(pl) : [];
    if (unveiled.current !== null && own.length > unveiled.current) { const t = own.at(-1)!.tile ?? pl!.capitalTile; if (t != null) scene.current?.flyTo(t, 1.5); }
    unveiled.current = own.length;
  }, [s.players, me]);

  // a nuclear test flashes where the shaft was dug
  const shaken = useRef<string | null>(null);
  useEffect(() => {
    const tests = s.players.filter((p) => p.warhead?.tests && p.warhead.site !== undefined), now = tests.map((p) => p.id + p.warhead!.tests);
    if (shaken.current !== null) tests.forEach((p, i) => { if (!shaken.current!.split(' ').includes(now[i])) scene.current?.boom(p.warhead!.site!, 1.8); });
    shaken.current = now.join(' ');
  }, [s.players]);
  // a nuclear weapon in anger: a great fireball, and the pulse running outwards
  const zeros = useRef<Map<number, number> | null>(null);
  useEffect(() => {
    const now = new Map(s.tiles.flatMap((t, i) => (t.fallout?.zero ? [[i, t.fallout.zero] as const] : [])));
    if (zeros.current) for (const [t, n] of now) if (n > (zeros.current.get(t) ?? 0)) { scene.current?.flyTo(t, 1.9); scene.current?.nuke(t); }
    zeros.current = now;
  }, [s.tiles]);

  useEffect(() => { const h = (e: Event) => { const t = (e as CustomEvent<number>).detail; if (TILES[t]) scene.current?.flyTo(t, 1.8); }; window.addEventListener('annex:flyto', h); return () => window.removeEventListener('annex:flyto', h); }, []);
  // first view: my capital
  const self = s.players.find((p) => p.id === me), capital = self?.capitalTile ?? self?.exile?.home.find((t) => (s.tiles[t].cities[me] ?? 0) > 0) ?? self?.exile?.home[0] ?? null;
  useEffect(() => {
    if (capital === null || flown.current || !scene.current) return;
    flown.current = true;
    scene.current.flyTo(capital, 2.2);
  }, [capital]);

  // units, moves, deaths, captures, battles
  useEffect(() => {
    const g = scene.current;
    if (!g) return;
    const colors = Object.fromEntries(s.players.map((p) => [p.id, p.color]));
    const cities: Record<number, string> = {};
    s.tiles.forEach((t, i) => {
      const o = Object.entries(t.cities).filter(([, n]) => n > 0);
      if (o.length === 1) cities[i] = o[0][0];
    });
    const live = s.battles.filter((b) => b.stage !== 'done');
    const battleIds = new Set(live.map((b) => b.id));
    const p = prev.current;
    if (p) {
      const groups = new Map<string, Move>();
      const deaths = new Map<number, number>();
      for (const u of Object.values(s.units)) {
        const o = p.units[u.id];
        if (!o || o.tile === u.tile || u.carriedBy) continue;
        const k = `${o.tile}|${u.tile}|${u.owner}|${u.type}`;
        const m = groups.get(k) ?? { ids: [], from: o.tile, to: u.tile, owner: u.owner, type: u.type, count: 0 };
        m.ids.push(u.id); m.count++;
        groups.set(k, m);
      }
      if (s.phase.startsWith('mil')) {
        const seen = me ? observedTiles(s, me) : null; // a unit that slipped into the fog did not die
        for (const o of Object.values(p.units)) if (!s.units[o.id] && !o.carriedBy && (!seen || seen.has(o.tile))) deaths.set(o.tile, (deaths.get(o.tile) ?? 0) + 1);
      }
      g.animateMoves([...groups.values()]);
      for (const [t, n] of deaths) g.boom(t, Math.min(1.6, 0.6 + n * 0.25));
      for (const [t, o] of Object.entries(cities)) if (p.cities[+t] && p.cities[+t] !== o) g.capture(+t, colors[o] ?? '#fff');
      const mine = live.find((b) => !p.battles.has(b.id) && (b.attacker === me || b.defender === me));
      if (mine) g.flyTo(mine.tile, 1.6);
    }
    // aircraft keep watch where a hostile nation is next door, and over land that is not their own
    const alert: Record<string, number> = {};
    for (const u of Object.values(s.units)) {
      if (UNITS[u.type].domain !== 'air' || u.carriedBy || alert[u.tile + '|' + u.owner] !== undefined) continue;
      const holds = (t: number) => Object.entries(s.tiles[t].cities).filter(([, n]) => n > 0).map(([o]) => o), foe = (t: number) => holds(t).some((o) => o !== u.owner && relationOf(s, u.owner, o) <= -25);
      const next = foe(u.tile) ? u.tile : TILES[u.tile].neighbors.find(foe) ?? (holds(u.tile).includes(u.owner) ? undefined : u.tile);
      if (next !== undefined) alert[u.tile + '|' + u.owner] = next;
    }
    // vehicles keep their guns on the nearest hostile territory, up to two away
    const foes: Record<string, number> = {}, looked = new Set<string>();
    for (const u of Object.values(s.units)) {
      const k = u.tile + '|' + u.owner; if (!JOINTS[u.type] || u.carriedBy || looked.has(k)) continue; looked.add(k);
      const foe = (t: number) => Object.entries(s.tiles[t].cities).some(([o, n]) => n > 0 && o !== u.owner && relationOf(s, u.owner, o) <= -25), next = TILES[u.tile].neighbors;
      const at = foe(u.tile) ? u.tile : next.find(foe) ?? next.flatMap((t) => TILES[t].neighbors).find(foe); if (at !== undefined) foes[k] = at;
    }
    const gear = Object.fromEntries(s.players.flatMap((p) => (['sam', 'destroyer', 'cruiser'] as const).map((t) => [t + '|' + p.id, gearOf(p, t)])));
    g.setUnits(s.units, colors, alert, gear, Object.fromEntries(s.players.map((p) => [p.id, folkOf(p)])), foes);
    g.setLandmarks(landmarkMap(s));
    g.setFacilities(s.tiles, colors, [...Object.values(s.nukes ?? {}).map((n) => ({ ...n, nuclear: true })), ...Object.values(s.missiles ?? {}).map((m) => ({ id: m.id, owner: m.owner, tile: m.tile, kind: (m.kind === 'ICBM' ? 'ICBM' : 'MRBM') as 'ICBM' | 'MRBM' }))],
      plantSites(s),
      { me: me ?? null, radarTier: s.players.find((pl) => pl.id === me)?.tech?.radar ?? 0, laurels: s.players.filter((pl) => pl.founder).map((pl) => pl.id), scars: Object.fromEntries(s.tiles.flatMap((ts, t) => { const c = ts.scar ? scarOf(s, t) : null; return c ? [[t, c]] : []; })) },
      Object.fromEntries(s.players.filter((pl) => pl.capitalTile != null).map((pl) => [pl.capitalTile, pl.id])),
      Object.fromEntries(s.players.flatMap((pl) => { const t = padOf(s, pl); return t === null ? [] : [[t, pl.id]]; })));
    g.setBattles(new Set(live.map((b) => b.tile)));
    prev.current = { units: s.units, cities, battles: battleIds };
  }, [s.units, s.players, s.tiles, s.battles, s.phase, s.turn, me, s.nukes, s.missiles, structModels]);

  // satellites
  useEffect(() => {
    scene.current?.setSatellites(s.satellites ?? [], Object.fromEntries(s.players.map((p) => [p.id, p.color])), orbitClock(s), { turn: s.turn, phase: s.phase });
  }, [s.satellites, s.turn, s.phase, s.players, satModel]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      {!open && <Opening />}
      <div className="zoomctl">
        <button className="small zbtn" onClick={() => scene.current?.zoom(0.75)}>＋</button>
        <button className="small zbtn" onClick={() => scene.current?.zoom(1.33)}>－</button>
        <button className="small" title="Center on capital" onClick={() => capital !== null && scene.current?.flyTo(capital, 2.2)}>⌂</button>
      </div>
    </>
  );
}
