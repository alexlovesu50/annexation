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

describe('what a notice is about', () => {
  it('gives each its kind', () => {
    const kinds: Record<string, string> = {
      '⚔ Bob attacked you in Seoul.': 'war', '🚀 Bob fired an MRBM at Seoul (Alice).': 'war', '🚀 Bob has mastered low orbit.': 'science', "☠ Pirates hit Bob's shipping in Yellow Sea. Escort your sea lanes.": 'trade',
      '☢ Bob fired a nuclear ICBM at Seoul!': 'nuclear', '☢ Bob acquired Enrichment Technology.': 'science', 'Bob declined your trade.': 'trade', 'Upkeep due: 9 money, you have 3.': 'economy', '⚖ Bob defied the International Court.': 'assembly',
      '📜 Signed: Non-Aggression Pact between Alice, Bob, in force until turn 9.': 'diplomacy', 'Negotiation time is over.': 'diplomacy', '⚠ Bob: Economic victory — 2 turns to stop it.': 'victory', 'Bob joined.': 'nation',
    };
    for (const [t, k] of Object.entries(kinds)) expect([t, read(t).kind]).toEqual([t, k]);
  });
});
