// How the AI nations understand what people write to them. A small model (softmax regression over pieces of words) learns
// the sentences of lessons.ts the first time somebody speaks. It needs no service and no download, and nothing anyone
// writes leaves the game. Pieces of words forgive typos, endings and word order better than a list of keywords.
import { HINTS, LESSONS, type Intent } from './lessons';

const SIZE = 1 << 15, NAMES = Object.keys(LESSONS) as Intent[], N = NAMES.length, HINT_WEIGHT = 9;

/** Hangul is taken apart into letters, so that endings and typos change only a part of a word. */
const normal = (t: string) => t.toLowerCase().replace(/ё/g, 'е').replace(/([ㅋㅎㅠㅜ!?~.])\1{2,}/g, '$1$1$1').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}?]+/gu, ' ').trim();
const hash = (x: string) => { let h = 2166136261; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % SIZE; };

/** The pieces of a sentence: whole words, pairs of words and runs of letters. `hints`: the telling words among them. */
function pieces(text: string) {
  const out = new Set<number>(), hints: number[] = [], words = normal(text).split(' ').filter(Boolean), low = text.toLowerCase();
  words.forEach((w, i) => {
    out.add(hash('w' + w));
    if (i) out.add(hash('p' + words[i - 1] + ' ' + w));
    const han = /\p{Script=Han}/u.test(w), ko = /[\u1100-\u11ff\u3130-\u318f]/.test(w), x = han ? w : `<${w}>`;
    for (const n of han ? [1, 2, 3] : ko ? [3, 5, 7] : [3, 4, 5]) for (let k = 0; k + n <= x.length; k++) out.add(hash('g' + x.slice(k, k + n)));
  });
  for (const [k, re] of Object.entries(HINTS)) if (re.test(low)) hints.push(hash('k' + k));
  return { all: [...out], hints };
}
interface Bag { at: Int32Array; v: Float32Array }
interface Model { w: Float32Array; rare: Float32Array }
/** Rare pieces say more than common ones; the whole is scaled to length 1. */
function bag(text: string, rare: Float32Array): Bag {
  const { all, hints } = pieces(text), at = Int32Array.from([...all, ...hints]);
  const v = Float32Array.from(at, (x, i) => (i < all.length ? rare[x] : HINT_WEIGHT));
  const len = Math.hypot(...v) || 1;
  return { at, v: v.map((x) => x / len) };
}

let model: Model | null = null;
export function learn(lessons = LESSONS): Model {
  const said = NAMES.flatMap((k, y) => (lessons[k] ?? []).flatMap((l) => l.split('|').map((t) => ({ t, y }))));
  const df = new Float32Array(SIZE);
  for (const { t } of said) for (const x of pieces(t).all) df[x]++;
  const rare = df.map((n) => Math.log((said.length + 1) / (n + 1)));
  const m: Model = { w: new Float32Array(SIZE * N), rare }, p = new Float32Array(N);
  const set = said.map(({ t, y }) => ({ x: bag(t, rare), y }));
  let r = 12345;
  for (let round = 0; round < 20; round++) {
    const rate = 1.5 / (1 + round * 0.15);
    for (let i = set.length - 1; i > 0; i--) { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; const j = r % (i + 1); [set[i], set[j]] = [set[j], set[i]]; }
    for (const { x, y } of set) {
      weigh(x, m, p);
      for (let c = 0; c < N; c++) {
        const g = ((c === y ? 1 : 0) - p[c]) * rate;
        if (Math.abs(g) < 1e-3) continue;
        for (let i = 0; i < x.at.length; i++) m.w[x.at[i] * N + c] += g * x.v[i];
      }
    }
  }
  return m;
}
function weigh(x: Bag, m: Model, p: Float32Array) {
  let top = -Infinity, sum = 0;
  for (let c = 0; c < N; c++) { let v = 0; for (let i = 0; i < x.at.length; i++) v += m.w[x.at[i] * N + c] * x.v[i]; p[c] = v; if (v > top) top = v; }
  for (let c = 0; c < N; c++) sum += p[c] = Math.exp(p[c] - top);
  for (let c = 0; c < N; c++) p[c] /= sum;
}

/** What a sentence most likely means, and how sure that is (0–1). Without a single telling word it is never sure. */
export function guess(text: string, m: Model = (model ??= learn())): { intent: Intent; sure: number } {
  const x = bag(text, m.rare), p = new Float32Array(N);
  if (!x.at.length) return { intent: 'other', sure: 0 };
  weigh(x, m, p);
  let at = 0;
  for (let c = 1; c < N; c++) if (p[c] > p[at]) at = c;
  return { intent: NAMES[at], sure: p[at] };
}
