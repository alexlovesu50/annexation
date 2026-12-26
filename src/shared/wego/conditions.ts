// Local time and weather of a battle (realism v2 §3): drives the 3D lighting and the WEGO visibility factor.
import { Cover, generateBattlefield, hasProfile } from '../battlefield';
import { TILES } from '../map';
import type { GameState } from '../types';

export type Sky2 = 'clear' | 'haze' | 'overcast' | 'rain' | 'storm' | 'fog' | 'snow';
export interface Conditions { hour: number; sky: Sky2; lat: number }
export const SKY_LABEL: Record<Sky2, string> = { clear: 'Clear sky', haze: 'Hazy', overcast: 'Overcast', rain: 'Rain', storm: 'Thunderstorm', fog: 'Fog', snow: 'Snow' };

/**
 * The game's weather for the tile refined by geography, and the hour from a turn clock shifted by the territory's longitude.
 */
export function battleConditions(s: Pick<GameState, 'turn' | 'weather'>, tile: number): Conditions {
  const t = TILES[tile], lat = 78 - t.y / 6, lon = -169 + t.x / 6;
  const hash = ((tile * 2654435761) ^ (s.turn * 40503)) >>> 0;
  const utc = (s.turn * 7 + 10) % 24;
  const hour = (((utc + lon / 15) % 24) + 24) % 24;
  const f = generateBattlefield(tile);
  const cold = Math.abs(lat) > 55 || f.cover.filter((c) => c === Cover.Snow).length > 2000;
  const dry = f.cover.filter((c) => c === Cover.Desert).length > 3000;
  const w = s.weather?.[tile];
  let sky: Sky2 = 'clear';
  if (w === 'storm') sky = cold ? 'snow' : 'storm';
  else if (w === 'cloudy') sky = cold ? (hash % 2 ? 'snow' : 'overcast') : dry ? 'haze' : hash % 3 === 0 ? 'rain' : 'overcast';
  else if (dry) sky = 'haze';
  else if (hour > 4 && hour < 9 && hash % 4 === 0 && hasProfile(tile)) sky = 'fog';
  return { hour, sky, lat };
}

/** The sky over a territory in the next military phase, from the weather already decided for it (known where one's satellites
 *  look): what a battle there would be fought under. A desert's everyday haze is no news. */
export function forecastSky(s: Pick<GameState, 'turn' | 'phase' | 'weatherNext'>, tile: number): Exclude<Sky2, 'clear'> | null {
  const turn = s.phase.startsWith('econ') ? s.turn : s.turn + 1, w = s.weatherNext?.[tile];
  const { sky } = battleConditions({ turn, weather: s.weatherNext }, tile);
  return sky === 'clear' || (sky === 'haze' && !w) ? null : sky;
}

const SKY_VIS: Record<Sky2, number> = { clear: 1, haze: 0.85, overcast: 0.9, rain: 0.7, storm: 0.55, fog: 0.4, snow: 0.6 };
/** How far units can see, relative to a clear day (night, dusk and weather shorten it). With satellite weather data the weather costs half as much. */
export function visibility(c: Conditions, satData = false) {
  const h = c.hour, light = h >= 6.5 && h <= 18 ? 1 : (h >= 5.5 && h < 6.5) || (h > 18 && h <= 19) ? 0.7 : 0.4;
  const sky = satData ? 1 - (1 - SKY_VIS[c.sky]) / 2 : SKY_VIS[c.sky];
  return Math.round(light * sky * 100) / 100;
}
