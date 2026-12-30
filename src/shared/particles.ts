/** The final consonant a Latin word is likely to end in when read in Korean: 0 none, 8 ㄹ, 1 any other. */
function latinEnd(w: string) {
  if (/[A-Z]$/.test(w)) return /[LR]$/.test(w) ? 8 : /[MN]$/.test(w) ? 1 : 0;   // spelled out: SRBM
  if (/(l|le)$/.test(w)) return 8;
  return /(m|n|ng|ck|c|p|b)$/.test(w) || /[aeiou][kt]$/.test(w) ? 1 : 0;
}

/** Picks the right particle after a Korean word or a number: 유정을(를) -> 유정을. Latin names go by how they are said: Donghun이, Minseo가. */
export const particles = (x: string) => x.replace(/([가-힣\d]|[A-Za-z]+)(이\(가\)|을\(를\)|은\(는\)|와\(과\)|\(으\)로)/g, (_, c: string, p: string) => {
  const end = /\d/.test(c) ? [21, 8, 0, 16, 0, 0, 1, 8, 8, 0][+c] : /[A-Za-z]/.test(c) ? latinEnd(c) : (c.charCodeAt(0) - 0xac00) % 28;   // the final consonant, 0 for none, 8 for ㄹ
  return c + (p === '이(가)' ? (end ? '이' : '가') : p === '을(를)' ? (end ? '을' : '를') : p === '은(는)' ? (end ? '은' : '는') : p === '와(과)' ? (end ? '과' : '와') : end && end !== 8 ? '으로' : '로');
});
