// The films of battles, one small packed file each, beside the saved games. They are written when a round has been
// fought and read when somebody wants to watch.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { FilmCard, FilmFrame } from '../shared/types';

export function createFilms(dir: string, rooms: { has(id: string): boolean }) {
  const clean = (x: string) => x.replace(/[^\w-]/g, '');
  const file = (room: string, id: string) => join(dir, `${clean(room)}.${clean(id)}.gz`);
  const read = (room: string, id: string): FilmFrame[] => {
    try { return existsSync(file(room, id)) ? JSON.parse(gunzipSync(readFileSync(file(room, id))).toString()) : []; } catch (e) { console.error('Could not read the film', room, id, e); return []; }
  };
  const drop = (room: string, id: string) => rmSync(file(room, id), { force: true });
  const list = () => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.gz')) : []);
  const dropRoom = (room: string) => { for (const f of list()) if (f.startsWith(`${clean(room)}.`)) rmSync(join(dir, f), { force: true }); };
  // films of games that are gone
  for (const f of list()) if (!rooms.has(f.split('.')[0])) rmSync(join(dir, f), { force: true });
  return {
    read, drop, dropRoom,
    shoot(room: string, film: FilmCard, frame: FilmFrame) {
      // a film that cannot be kept must never stop the battle
      try {
        // after a crash the saved game may be a round behind the film: that round is fought, and filmed, again
        const all = film.rounds > 1 ? read(room, film.id).slice(0, film.rounds - 1) : [];
        all.push(frame);
        if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
        writeFileSync(file(room, film.id) + '.tmp', gzipSync(JSON.stringify(all), { level: 4 }), { mode: 0o600 });
        renameSync(file(room, film.id) + '.tmp', file(room, film.id));
      } catch (e) { console.error('Could not keep the film', room, film.id, e); }
    },
  };
}
