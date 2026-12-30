import { describe, expect, it } from 'vitest';
import { noticesOf, readNotice, waitingNotices } from '../src/client/notices';
import type { ChatMsg } from '../src/shared/types';

const me = { id: 'p1', name: 'Alice' };
let id = 0;
const msg = (text: string, to: string[] | null = null): ChatMsg => ({ id: ++id, from: 'system', to, text, at: 0, turn: 3 });
const read = (text: string, to: string[] | null = null) => readNotice(msg(text, to), me);

describe('notices', () => {
  it('only what matters pops up', () => {
    const urgent = ['⚔ Bob attacked you in Seoul.', '🔌 Energy shortage: 30% of demand went unmet and factories stand still.', '🌾 Food shortage: 4 grain short of the 9 your people eat.'];
    for (const t of urgent) expect([t, read(t, ['p1']).urgent]).toEqual([t, true]);
    for (const t of ['Bob sent you a trade offer.', 'Bob declined your trade.', '🗳 A referendum opens.', '🔬 Rocketry is complete.', '📜 Bob proposes a treaty.']) expect([t, read(t, ['p1']).urgent]).toEqual([t, false]);
  });

  it('waits on its tab until the tab or the notice centre has been opened', () => {
    const chat = [msg('Bob declined your trade.', ['p1']), msg('🔬 Rocketry is complete.', ['p1']), msg('🔬 Bob finished something.'), msg('Bob declined your trade.', ['p2'])];
    const list = noticesOf(chat, me);
    expect(list).toHaveLength(3);                                     // not what was written to somebody else
    expect(waitingNotices(list, { chat: 0, note: 0, tabs: {} })).toEqual({ trade: 1, science: 1 });
    expect(waitingNotices(list, { chat: 0, note: 0, tabs: { trade: chat[0].id } })).toEqual({ science: 1 });
    expect(waitingNotices(list, { chat: 0, note: chat[3].id, tabs: {} })).toEqual({});
  });
});
