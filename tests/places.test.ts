import { describe, expect, it, vi } from 'vitest';
import { TILES } from '../src/shared/map';
import { marineOf, PIRATE_WATERS } from '../src/shared/engine/maritime';

describe('place names', () => {
  it('has no numbered or compass-point territories, and no name twice', () => {
    expect(new Set(TILES.map((t) => t.name)).size).toBe(TILES.length);
    for (const t of TILES) expect(t.name).not.toMatch(/ \d+$| [IVX]{2,}$| — (North|South|East|West|Central)(east|west)?$/);
  });
  it('names every place in every language', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
    const { placeParts, placeName, loadLang } = await import('../src/client/i18n');
    for (const lang of ['ko', 'ru', 'zh'] as const) {
      vi.stubGlobal('localStorage', { getItem: () => lang, setItem() {} });
      await loadLang();
      for (const t of TILES) {
        const { main, sub } = placeParts(t.name, lang);
        expect(main + (sub ?? ''), `${lang} ${t.name}`).not.toMatch(/[A-Za-z]/);
        expect(!!sub, t.name).toBe(t.name.includes(' — '));
      }
      expect(new Set(TILES.map((t) => placeName(t.name, lang))).size, lang).toBe(TILES.length);
    }
    expect(placeName('USA — New York', 'ko')).toBe('미국 뉴욕');
    expect(placeName('North Pacific — off Hawaii', 'ko')).toBe('북태평양 하와이 앞바다');
    expect(placeName('USA — West 2', 'ko')).toBe('미국 서부 2');   // old saved news
    expect(placeName('Indian Ocean VII', 'ko')).toBe('인도양 VII');
  });
  it('has frontiers that agree on both sides, and groups whole states', () => {
    const at = (n: string) => TILES.find((t) => t.name === n)!, meets = (a: string, b: string) => at(a).neighbors.includes(at(b).id);
    for (const t of TILES) {
      expect(t.neighbors.length, t.name).toBeGreaterThan(0);
      for (const n of t.neighbors) expect(TILES[n].neighbors, `${t.name} / ${TILES[n].name}`).toContain(t.id);
      for (const n of t.mountains) expect(t.neighbors, t.name).toContain(n);
    }
    expect(meets('USA — California', 'Canada — British Columbia')).toBe(true);     // Washington
    expect(meets('USA — Alaska', 'Canada — British Columbia')).toBe(true);         // the panhandle
    expect(TILES[at('USA — Colorado').id].neighbors.every((n) => TILES[n].kind === 'land')).toBe(true);
    expect(meets('China — Tibet', 'India — Delhi')).toBe(true);
  });
  it('keeps what the seas hold', () => {
    const sea = TILES.filter((t) => t.kind === 'sea').map((t) => marineOf(t.id));
    expect([sea.reduce((n, m) => n + m.fish, 0), sea.reduce((n, m) => n + m.oil, 0)]).toEqual([309, 79]);
    expect(Object.keys(PIRATE_WATERS).length).toBe(13);
  });
});
