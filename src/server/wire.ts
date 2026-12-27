// How messages leave the server. Same wire format as socket.io's own, minus two costs that grow with the number of games:
// looking through every message for binary data (there never is any), and piling up states for a slow connection.
import * as parser from 'socket.io-parser';
import type { Socket } from 'socket.io';

class PlainEncoder extends parser.Encoder {
  encode(obj: parser.Packet) { return [(this as unknown as { encodeAsString(o: parser.Packet): string }).encodeAsString(obj)]; }
}
export const plainParser = { ...parser, Encoder: PlainEncoder };

/** Sends `make()` now, or, while an earlier message is still waiting to go out, once it has: always the newest state, never a queue. */
export function sendLatest(sock: Socket, make: () => void) {
  const c = sock.conn as unknown as { writeBuffer: unknown[]; once(e: 'drain', f: () => void): void };
  if (!c.writeBuffer.length) { make(); return; }
  if (sock.data.late) return;
  sock.data.late = true;
  c.once('drain', () => { sock.data.late = false; if (sock.connected) sendLatest(sock, make); });
}
