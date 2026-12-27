import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KO } from '../src/client/i18n-ko';
import { particles } from '../src/client/i18n';
import { ROWS } from '../src/client/i18n-ko-rows';
import * as ru from '../src/client/i18n-ru';
import * as zh from '../src/client/i18n-zh';
import { CHAT } from '../src/shared/bot/chat-lang';
import { tongueOf } from '../src/shared/bot/chat';
import { plural, translator, type Row } from '../src/shared/phrases';

const packs = { ru, zh };
const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8').replace(/\r/g, '');
/** What could stand in a sentence's slots. */
const FILL = ['7', 'Zork', '7%', 'left', 'sabotage', 'Drought', 'alliance', 'over espionage', 'oil', 'centrist'];
const SLOT = /\$\{((?:[^{}]|\{[^{}]*\})*)\}/g;
/** True when some filling of the ${…} slots is translated. */
function covered(tr: (x: string) => string, raw: string) {
  const text = raw.trim(), parts = text.split(/\$\{(?:[^{}]|\{[^{}]*\})*\}/);
  const fills = [...text.matchAll(SLOT)].map((m) => { const c = m[1].match(/\? '([^']*)' : '([^']*)'/); return c ? [c[1], c[2]] : FILL; });
  const total = fills.reduce((n, x) => n * x.length, 1);
  for (let i = 0; i < Math.min(total, 60000); i++) {
    let k = i, out = parts[0];
    fills.forEach((x, j) => { out += x[k % x.length] + parts[j + 1]; k = Math.floor(k / x.length); });
    if (tr(out) !== out) return true;
  }
  return false;
}
const unq = (x: string) => x.slice(1, -1).replace(/\\(['`\\])/g, '$1').replace(/\\n/g, '\n');
const Q = String.raw`'(?:[^'\\\n]|\\.)*'|\`[^\`]*\``;

describe('languages', () => {
  it('writes Russian numbers with the right word', () => {
    const f = (n: string) => plural(n, 'ход', 'хода', 'ходов');
    expect(['1', '2', '5', '11', '12', '21', '22', '112'].map(f)).toEqual(['ход', 'хода', 'ходов', 'ходов', 'ходов', 'ход', 'хода', 'ходов']);
  });
  it('knows the language it is written to', () => {
    expect(['hello', '안녕', 'Привет', '你好', 'こんにちは、平和'].map(tongueOf)).toEqual(['en', 'ko', 'ru', 'zh', 'en']);
  });
  for (const [lang, pack] of Object.entries(packs)) {
    const tr = translator(pack.WORDS, pack.ROWS);
    it(`${lang}: has every word the Korean has`, () => {
      expect(Object.keys(KO).filter((k) => !pack.WORDS[k])).toEqual([]);
    });
    it(`${lang}: covers the sentences written beside their Korean`, () => {
      const missing: string[] = [];
      for (const f of readdirSync(new URL('../src/client', import.meta.url)).filter((x) => /\.tsx?$/.test(x) && !x.startsWith('i18n'))) {
        const text = src(`client/${f}`);
        const found = [...text.matchAll(new RegExp(String.raw`\b(?:L|say)\((${Q}), `, 'g')), ...(f === 'Newspaper.tsx' ? text.matchAll(new RegExp(String.raw`\b[hd]: (${Q})`, 'g')) : [])]
          .map((m) => unq(m[1])).filter((x) => /[a-z]{2}/i.test(x.replace(/\$\{[^}]*\}/g, '')) && !/[가-힣]/.test(x));
        for (const x of found) if (!covered(tr, x)) missing.push(`${f}: ${x}`);
      }
      expect(missing).toEqual([]);
    });
    it(`${lang}: covers what AI nations say of their own accord`, () => {
      const text = src('shared/bot/personality.ts');
      const lines = [...text.matchAll(/(?:says\.push\(|say: |pitch = [^`]*|: )(`[^`]+`)/g)].map((m) => unq(m[1])).filter((x) => /[a-z]{4}.*[.!]$/.test(x));
      expect(lines.length).toBeGreaterThan(10);
      expect(lines.filter((x) => !covered(tr, x))).toEqual([]);
    });
    it(`${lang}: covers what the AI nations say`, () => {
      const rows: Row[] = CHAT.map(([en, r, z]) => [en, lang === 'ru' ? r : z]), say = translator({}, rows), text = src('shared/bot/chat.ts');
      const lines = [...text.matchAll(new RegExp(String.raw`\bT\((?:${Q}),\s*(${Q})\)`, 'g'))].map((m) => unq(m[1]));
      for (const q of text.slice(text.indexOf('\n  en: {'), text.indexOf('\n  ko: {')).matchAll(new RegExp(Q, 'g'))) lines.push(unq(q[0]));
      expect(lines.length).toBeGreaterThan(80);
      expect(lines.filter((x) => /[a-z]{2}/.test(x) && !covered(say, x))).toEqual([]);
    });
  }
});

describe('alerts', () => {
  const place = (x: string) => (x === 'Germany — North' ? 'Германия, север' : undefined);
  const tr = translator(ru.WORDS, ru.ROWS, { word: place });
  it('puts names, places and phrases inside a sentence', () => {
    expect(tr("Atlas's radar in Germany — North detected Host's aircraft over Germany — North at low altitude (chance 40%)."))
      .toBe('Atlas, радар (Германия, север): обнаружены самолёты страны Host. Германия, север, малая высота (шанс 40%).');
    expect(tr('Next session: turn 8. The Assembly meets every 2 turns (twice a year).')).toBe('Следующая сессия: ход 8. Ассамблея собирается каждые 2 хода (дважды в год).');
  });
  it('leaves names it does not know alone', () => {
    expect(tr('Alex')).toBe('Alex');
    expect(tr('hello there, friend')).toBe('hello there, friend');
  });
  it('has the extra Korean in all three languages', () => {
    expect(ROWS.filter(([en]) => !/\{/.test(en) && (translator(zh.WORDS, zh.ROWS)(en) === en) && !/^SM-|^MRBM$/.test(en))).toEqual([]);
  });
});

describe('Korean particles', () => {
  it('fit the word before them, foreign names by their sound', () => {
    expect(particles('캐나다이(가) 유정을(를) 벙커와(과) 서울(으)로 부산(으)로 3을(를) Atlas이(가) Donghun이(가) Minseo을(를) Brazil(으)로 SRBM을(를) ICBM은(는)')).toBe('캐나다가 유정을 벙커와 서울로 부산으로 3을 Atlas가 Donghun이 Minseo를 Brazil로 SRBM을 ICBM은');
  });
});
