import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as parser from 'socket.io-parser';
import { createStore } from '../src/server/store';
import { plainParser, sendLatest } from '../src/server/wire';

const read = (f: string) => JSON.parse(readFileSync(f, 'utf8'));

describe('keeping the rooms', () => {
  it('writes the same file as before, with rooms changed, added and dropped', async () => {
    const f = join(mkdtempSync(join(tmpdir(), 'store-')), 'deep', 'rooms.json');
    const rooms = new Map<string, unknown>([['A', { n: 1, t: '동훈 "x"' }], ['B', { n: 2 }]]);
    const s = createStore(f, rooms, 5);
    await s.flush();
    expect(read(f)).toEqual({ A: { n: 1, t: '동훈 "x"' }, B: { n: 2 } });
    rooms.set('A', { n: 3 }); s.touch('A'); rooms.delete('B'); s.touch('B'); rooms.set('C', {}); s.touch('C');
    await s.flush();
    expect(read(f)).toEqual({ A: { n: 3 }, C: {} });
    rooms.set('C', { late: true }); s.touch('C');
    s.flushNow();
    expect(read(f)).toEqual({ A: { n: 3 }, C: { late: true } });
    rooms.clear(); s.touch('A'); s.touch('C');
    await s.flush();
    expect(read(f)).toEqual({});
  });
  it('saves again when something changed while it was writing', async () => {
    const f = join(mkdtempSync(join(tmpdir(), 'store-')), 'rooms.json');
    const rooms = new Map<string, unknown>([['A', { n: 0 }]]);
    const s = createStore(f, rooms, 1);
    for (let n = 1; n <= 40; n++) { rooms.set('A', { n }); s.touch('A'); s.save(); await new Promise((r) => setTimeout(r, 1)); }
    await new Promise((r) => setTimeout(r, 300));
    expect(existsSync(f) && read(f)).toEqual({ A: { n: 40 } });
  });
});

describe('sending', () => {
  it('writes messages exactly as socket.io does', () => {
    for (const p of [{ type: 2, nsp: '/', data: ['state', { a: [1, 'ㄱ'], b: undefined }] }, { type: 3, nsp: '/', id: 7, data: [{ ok: true }] }, { type: 0, nsp: '/', data: { sid: 'x' } }] as parser.Packet[])
      expect(new plainParser.Encoder().encode(p)).toEqual(new parser.Encoder().encode(p));
  });
  it('gives a slow connection the newest state once, not every state', () => {
    let drain: (() => void)[] = [], sent = 0;
    const conn = { writeBuffer: [1] as unknown[], once: (_: string, f: () => void) => { drain.push(f); } };
    const sock = { conn, data: {}, connected: true } as never;
    for (let i = 0; i < 5; i++) sendLatest(sock, () => { sent++; });
    expect([sent, drain.length]).toEqual([0, 1]);
    conn.writeBuffer = []; const d = drain; drain = []; d.forEach((f) => f());
    expect(sent).toBe(1);
    sendLatest(sock, () => { sent++; });
    expect(sent).toBe(2);
  });
});
