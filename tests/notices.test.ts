import { describe, expect, it } from 'vitest';
import { lookedAt, noticesOf, readNotice, waitingNotices } from '../src/client/notices';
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

  it('waits on its tab until it has been looked at, or two turns have passed', () => {
    const chat = [msg('Bob declined your trade.', ['p1']), msg('🔬 Rocketry is complete.', ['p1']), msg('🔬 Bob finished something.'), msg('Bob declined your trade.', ['p2'])];
    const list = noticesOf(chat, me);
    expect(list).toHaveLength(3);                                     // not what was written to somebody else
    const on = (r: Parameters<typeof waitingNotices>[1], turn = 3) => waitingNotices(list, r, turn).map((x) => x.tab), none = { chat: 0, note: 0, from: 0 };
    expect(on(none)).toEqual(['trade', 'science']);
    expect(on({ ...none, note: chat[3].id })).toEqual(['trade', 'science']);      // reading the notice centre leaves them
    expect(on(lookedAt(none, [chat[0].id]))).toEqual(['science']);
    expect(on(none, 4)).toHaveLength(2);
    expect(on(none, 5)).toEqual([]);
    expect(on({ chat: 0, note: 0, tabs: { trade: chat[0].id } })).toEqual(['science']);   // as kept by earlier versions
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
