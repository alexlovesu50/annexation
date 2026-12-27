// Keeps every room in one file without stopping the game to do it: only the rooms that changed are written out anew,
// one at a time, and the file itself is written in the background.
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { open, rename } from 'node:fs/promises';
import { dirname } from 'node:path';

const bytes = (s: string) => new TextEncoder().encode(s);

export function createStore<T>(file: string, rooms: Map<string, T>, gap = 3000) {
  const text = new Map<string, Uint8Array<ArrayBuffer>>(), changed = new Set<string>(rooms.keys());
  let timer: NodeJS.Timeout | null = null, busy = false, again = false;

  const write = (id: string) => {
    const r = rooms.get(id);
    if (r === undefined) text.delete(id); else text.set(id, bytes(`${JSON.stringify(id)}:${JSON.stringify(r)}`));
    changed.delete(id);
  };
  const parts = () => {
    const out = [bytes('{')];
    for (const [id, b] of text) if (rooms.has(id)) { if (out.length > 1) out.push(bytes(',')); out.push(b); }
    out.push(bytes('}'));
    return out;
  };
  const ready = () => { const d = dirname(file); if (!existsSync(d)) mkdirSync(d, { recursive: true }); };

  async function flush() {
    for (const id of [...changed]) { write(id); await new Promise((r) => setImmediate(r)); }
    ready();
    // written beside and swapped in, so a crash halfway never leaves a broken file
    const f = await open(file + '.tmp', 'w', 0o600);
    try { for (const b of parts()) await f.writeFile(b); await f.sync(); } finally { await f.close(); }
    await rename(file + '.tmp', file);
  }
  function save() {
    if (busy) { again = true; return; }
    if (timer) return;
    timer = setTimeout(async () => {
      timer = null; busy = true;
      try { await flush(); } catch (e) { console.error('Could not save the rooms', e); again = true; }
      busy = false;
      if (again) { again = false; save(); }
    }, gap);
  }
  return {
    /** This room is not what it was when it was last written. */
    touch: (id: string) => { changed.add(id); },
    save,
    flush,
    /** Before the server goes down: everything, at once. */
    flushNow() {
      for (const id of [...changed]) write(id);
      ready();
      writeFileSync(file + '.last', Buffer.concat(parts()), { mode: 0o600 });
      renameSync(file + '.last', file);
    },
  };
}
