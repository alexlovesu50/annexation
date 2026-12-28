// What the globe needs before it can open, made in small steps while the title or the home screen shows, so that no
// single step holds up the page: imagery, models, frontiers, the shelf of the sea.
import { useEffect, useState } from 'react';
import { TILES } from '../../shared/map';
import { banding } from './borders';
import { loadEarth, loadStructure, loadUnitModels, type EarthImages } from './assets';
import { tileGeoms } from './geo';
import { noise } from './ground';
import { shelving } from './paint';
import { groundOf } from './scene';
import { skinned, skins } from './skins';
import { breathe, gently, steps } from './steps';

const STRUCTURES = ['satellite', 'mrbm_launcher', 'museum', 'opera'];
const PATIENCE = 12000;   // on a poor line the globe opens without its models, which are added when they come
/** What was there when the globe opened. */
export const had: { earth: EarthImages; units: boolean; structures: boolean } = { earth: {}, units: false, structures: false };
let ready = false, going: Promise<void> | null = null;

export function warmUp() {
  return going ??= (async () => {
    const loads = Promise.all([
      loadEarth().then((e) => { had.earth = e; }),
      loadUnitModels().then((n) => { had.units = n > 0; }),
      Promise.all(STRUCTURES.map(loadStructure)).then(() => { had.structures = true; }),
      skinned,
    ]);
    skins();
    await breathe(); tileGeoms();
    await breathe(); noise().dispose();
    await gently(banding());
    await gently(shelving());
    await steps((function* () { for (const t of TILES) { groundOf(t.id); yield; } })());
    await Promise.race([loads, new Promise((r) => setTimeout(r, PATIENCE))]);
    ready = true;
  })().catch((e) => { console.warn('[globe] warm-up', e); ready = true; });
}
/** Whether the globe can open now; starts the preparations if nobody has. */
export function useWarm() {
  const [on, set] = useState(ready);
  useEffect(() => { let live = true; if (!on) warmUp().then(() => { if (live) set(true); }); return () => { live = false; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return on;
}
