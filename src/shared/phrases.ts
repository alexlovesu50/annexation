// Whole-sentence translation. English is the source: a sentence is looked up as it stands, or matched against
// a template. In the English template {A} is any words, {#n} a number, {K=a|b} one of the words listed and
// [s] a letter that may be there; the translation puts them where it needs them. {#n ход|хода|ходов} writes
// the number with the right Russian plural.
export type Row = readonly [en: string, out: string];
export interface Extra {
  /** Another way to translate a word or a name (places, unit codes). */
  word?: (x: string) => string | undefined;
  /** What stands between the parts of a list. */
  list?: string;
}
interface Rule { re: RegExp; keys: string[]; out: string; weight: number }

const NUM = '[+−-]?\\d[\\d.,]*';
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isRule = (en: string) => /\{[A-Z#]/.test(en);

function compile([en, out]: Row): Rule {
  const keys: string[] = [];
  let src = '', weight = 0;
  for (const m of en.matchAll(/\{([^{}]+)\}|\[([a-z]+)\]|[^{}[]+/g)) {
    if (m[1]) { const [k, list] = m[1].split('='); keys.push(k); src += list ? `(${list.split('|').map(esc).join('|')})` : k[0] === '#' ? `(${NUM})` : '(.+?)'; weight += list ? 3 : 0; }
    else if (m[2]) src += `(?:${m[2]})?`;
    else { src += esc(m[0]); weight += m[0].length; }
  }
  return { re: new RegExp(`^${src}$`), keys, out, weight };
}

/** The Russian form for a number: 1 ход, 2 хода, 5 ходов. */
export function plural(n: string, one: string, few: string, many: string) {
  const x = Math.abs(Number(n.replace(/,/g, '').replace('−', '-')));
  if (!Number.isInteger(x)) return few;
  const d = x % 10, h = x % 100;
  return d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
}

/** Builds the translator for one language. Text it does not know comes back as it was. */
export function translator(words: Record<string, string>, rows: readonly Row[], extra: Extra = {}) {
  const dict = new Map<string, string>(Object.entries(words));
  for (const [en, out] of rows) if (!isRule(en)) dict.set(en, out);
  const rules = rows.filter(([en]) => isRule(en)).map(compile).sort((a, b) => b.weight - a.weight);   // the most specific first
  const lower = new Map([...dict].map(([en, out]) => [en.toLowerCase(), out]));
  const memo = new Map<string, string>();

  /** A word or a name inside a sentence; lists are translated piece by piece. */
  const word = (x: string): string => {
    const hit = dict.get(x) ?? extra.word?.(x) ?? lower.get(x);
    if (hit !== undefined) return hit;
    const phrase = byRule(x, 6);   // a phrase of its own: "radar in {P}"
    if (phrase !== undefined) return phrase;
    for (const sep of [', ', ' and ']) if (x.includes(sep)) return x.split(sep).map(word).join(extra.list ?? ', ');
    const m = x.match(/^([\d.]+) (.+?)(\.?)$/);
    if (m && word(m[2]) !== m[2]) return `${word(m[2])} ${m[1]}${m[3]}`;
    return x;
  };
  /** The sentence by the first template it fits. */
  const byRule = (text: string, min = 0): string | undefined => {
    for (const r of rules) {
      if (r.weight < min) return undefined;
      const m = text.match(r.re);
      if (!m) continue;
      const got = new Map(r.keys.map((k, i) => [k, m[i + 1]]));
      return r.out.replace(/\{(#?\w+)(?: ([^{}|]+)\|([^{}|]+)\|([^{}|]+))?\}/g, (all, k: string, a?: string, b?: string, c?: string) => {
        const v = got.get(k);
        if (v === undefined) return all;
        return a ? `${v} ${plural(v, a, b!, c!)}` : k[0] === '#' ? v : word(v);
      });
    }
    return undefined;
  };
  const run = (text: string): string => {
    const whole = dict.get(text);
    if (whole !== undefined) return whole;
    if (text.includes('\n')) return text.split('\n').map(tr).join('\n');
    const stamp = text.match(/^(\[T\d+\]) (.+)$/);
    if (stamp) return `${stamp[1]} ${tr(stamp[2])}`;
    const said = byRule(text);
    if (said !== undefined) return said;
    const name = extra.word?.(text);
    if (name !== undefined) return name;
    const pair = text.match(/^([A-Z][^:\n]*): (-?[\d.,]+%?(?: \(\d+%\))?)$/);   // chart tips: "label: value"
    if (pair && dict.has(pair[1])) return `${dict.get(pair[1])}: ${pair[2]}`;
    const tip = text.match(/^([A-Z][^:\n]{0,30}): (.+)$/);   // tooltips: "Label: what it means"
    if (tip && dict.has(tip[1]) && tr(tip[2]) !== tip[2]) return `${dict.get(tip[1])}: ${tr(tip[2])}`;
    const count = text.match(/^([A-Z][a-z]+) (-?[\d.,]+)$/);
    if (count && dict.has(count[1])) return `${dict.get(count[1])} ${count[2]}`;
    // several sentences in a row, when each of them is known
    const parts = text.split(/(?<=[.!?]) (?=[A-Z])/);
    if (parts.length > 1 && parts.length < 9) { const said = parts.map(tr); if (said.every((x, i) => x !== parts[i])) return said.join(extra.list === '、' ? '' : ' '); }
    return text;
  };
  function tr(text: string): string {
    let out = memo.get(text);
    if (out === undefined) { if (memo.size > 5000) memo.clear(); memo.set(text, out = run(text)); }
    return out;
  }
  return tr;
}
