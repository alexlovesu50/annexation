/** AI nations and treaties: they offer peace when a war goes badly, ally with friends and against common enemies,
 *  sign cooperation and non-aggression pacts by temperament, and sign drafts by hand (or electronically). */
import type { Action, GameState, Player, SignatureInput, Treaty, TreatyKind } from '../types';
import { alliesOf, bound, relationOf } from '../engine/worldrules';
import { memoryOf, strength, styleOf } from './personality';
import { nearWin } from './comeback';

const alive = (s: GameState) => s.players.filter((x) => x.alive && !x.isIndependent);
const atWar = (s: GameState, a: string, b: string) =>
  s.battles.some((x) => (x.attacker === a && x.defender === b) || (x.attacker === b && x.defender === a))
  || (s.players.find((x) => x.id === a)?.botMemory?.grudges[b] ?? -99) >= s.turn - 3;
/** Nations someone is clearly at odds with: fighting now, or relations at -40 or worse. */
const enemiesOf = (s: GameState, id: string) => alive(s).filter((o) => o.id !== id && (atWar(s, id, o.id) || relationOf(s, id, o.id) <= -40)).map((o) => o.id);
const commonEnemy = (s: GameState, a: string, b: string) => enemiesOf(s, a).some((e) => e !== b && enemiesOf(s, b).includes(e));

/** A pseudo-handwritten signature, the same for the same name: a slanted cursive line whose letter shapes
 *  (humps, small loops, tall loops, descenders) follow the name's letters, with a capital and an underline flourish. */
export function handSignature(name: string): number[][] {
  let h = 2166136261;
  for (const ch of name) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  const chars = [...name.replace(/^AI\s+/, '').replace(/[^\p{L}]/gu, '')].slice(0, 9);
  while (chars.length < 4) chars.push(chars[chars.length - 1] ?? 'a');
  const TALL = 'bdfhklt', DESC = 'gjpqyz', ROUND = 'aceo';
  const base = 600, xh = 120 + rnd() * 50, slant = 0.25 + rnd() * 0.2;
  const widths = chars.map((ch, i) => (i === 0 ? 1.7 : 1) * (0.8 + rnd() * 0.5));
  const scale = 780 / widths.reduce((x, y) => x + y, 0);
  const clamp = (v: number) => Math.round(Math.max(0, Math.min(1000, v)));
  const main: number[] = [];
  let x0 = 60;
  chars.forEach((ch, i) => {
    const w = widths[i] * scale, lc = ch.toLowerCase();
    const shape = i === 0 ? 'cap' : TALL.includes(lc) ? 'tall' : DESC.includes(lc) ? 'desc' : ROUND.includes(lc) ? 'loop' : 'hump';
    const steps = shape === 'hump' ? 8 : 12;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, c2 = (1 - Math.cos(2 * Math.PI * t)) / 2;
      let x = x0 + w * t, y = base;
      if (shape === 'hump') y = base - xh * Math.sin(Math.PI * t) * (0.8 + 0.2 * rnd());
      else if (shape === 'loop') { x -= 0.35 * w * Math.sin(2 * Math.PI * t); y = base - xh * c2; }
      else if (shape === 'tall') { x -= 0.4 * w * Math.sin(2 * Math.PI * t); y = base - xh * 2.6 * c2; }
      else if (shape === 'desc') { x -= 0.4 * w * Math.sin(2 * Math.PI * t); y = base + xh * 1.9 * c2; }
      else { x -= 0.45 * w * Math.sin(2 * Math.PI * t); y = base - xh * 3.4 * c2 + 40 * Math.sin(3 * Math.PI * t); }
      x += (base - y) * slant + (rnd() - 0.5) * 8;
      y += (rnd() - 0.5) * 8;
      main.push(clamp(x), clamp(y));
    }
    x0 += w;
  });
  // the flourish: back under the name and out to the right
  const flourish: number[] = [];
  const fy = base + 120 + rnd() * 60, fx1 = 120 + rnd() * 120, fx2 = Math.min(960, x0 + 40);
  for (let k = 0; k <= 14; k++) {
    const t = k / 14;
    flourish.push(clamp(fx1 + (fx2 - fx1) * t), clamp(fy - 50 * Math.sin(Math.PI * t) * (1 - t) + 30 * t * t));
  }
  return rnd() < 0.7 ? [main, flourish] : [main];
}

export function aiSignature(p: Player): SignatureInput {
  const st = styleOf(p);
  return st === 'merchant' || st === 'opportunist' ? { method: 'typed', text: p.name } : { method: 'drawn', strokes: handSignature(p.name) };
}

/** Would this AI put its name to the draft? */
export function judgeTreaty(s: GameState, p: Player, t: Treaty): boolean {
  const st = styleOf(p);
  const me = p.id;
  const others = t.parties.filter((x) => x !== me);
  const mem = memoryOf(p);
  if (t.kind !== 'peace' && others.some((o) => (mem.grudges[o] ?? -99) >= s.turn - 3)) return false;
  const rel = Math.min(...others.map((o) => relationOf(s, me, o)));
  const mine = strength(s, me), theirs = Math.max(...others.map((o) => strength(s, o)));
  switch (t.kind) {
    case 'peace':
      if (!others.some((o) => atWar(s, me, o))) return rel >= -20;
      if (st === 'dictator') return theirs > mine * 1.1 || mem.mood === 'cordial';
      if (st === 'expansionist') return theirs >= mine;
      return st === 'neutral' || st === 'merchant' || theirs >= mine * 0.8;
    case 'non_aggression':
      if (st === 'expansionist') return rel >= 30 || theirs > mine * 1.3;
      if (st === 'dictator') return rel >= 20 && mem.enemy !== t.by;
      return rel >= -5;
    case 'cooperation':
      return rel >= (st === 'merchant' ? -10 : st === 'dictator' ? 25 : 5);
    case 'alliance': {
      if (alliesOf(s, me).length >= 3) return false;
      const common = others.some((o) => commonEnemy(s, me, o)) || others.every((o) => against(s, me, o));
      if (st === 'dictator') return common && rel >= 0;
      return rel >= 35 || (rel >= 10 && common);
    }
  }
}

/** Two nations that could together outweigh one whose armed forces are about to win it the world. */
const against = (s: GameState, me: string, o: string) => { const n = nearWin(s, me); return !!n && (n.road === 'military' || n.road === 'sphere') && n.id !== o; };
const recently = (s: GameState, me: string, o: string, kind: TreatyKind) => (s.treaties ?? []).some((t) => t.kind === kind
  && t.parties.includes(me) && t.parties.includes(o) && (t.status !== 'ended' || s.turn - (t.ended?.turn ?? 0) <= 4));

/** What this AI does with treaties now: sign or decline drafts, renounce, or (in the purchasing step) offer one. */
export function treatyAction(s: GameState, p: Player): Action | null {
  if (s.phase === 'lobby' || s.phase === 'gameover' || s.phase.startsWith('setup')) return null;
  const me = p.id;
  // drafts waiting for our signature
  const draft = (s.treaties ?? []).find((t) => t.status === 'draft' && t.parties.includes(me) && !t.signatures.some((x) => x.by === me));
  if (draft) return judgeTreaty(s, p, draft) ? { t: 'signTreaty', treatyId: draft.id, signature: aiSignature(p) } : { t: 'declineTreaty', treatyId: draft.id };
  // renounce what no longer serves us
  const mem = memoryOf(p);
  for (const t of s.treaties ?? []) {
    if (t.status !== 'in_force' || !t.parties.includes(me)) continue;
    const others = t.parties.filter((x) => x !== me);
    if (styleOf(p) === 'dictator' && mem.enemy && others.includes(mem.enemy) && t.kind !== 'peace') return { t: 'renounceTreaty', treatyId: t.id };
    if ((t.kind === 'alliance' || t.kind === 'cooperation') && others.some((o) => relationOf(s, me, o) <= -40)) return { t: 'renounceTreaty', treatyId: t.id };
  }
  if (s.phase !== 'econ_purchase' || p.ready) return null;
  if ((s.treaties ?? []).some((t) => t.by === me && t.turn === s.turn)) return null;   // one offer a turn
  const st = styleOf(p);
  const offer = (kind: TreatyKind, o: string): Action => ({ t: 'proposeTreaty', kind, with: [o], signature: aiSignature(p) });
  const others = alive(s).filter((o) => o.id !== me);
  // 1. peace when a war goes badly (or for the peace-loving, always)
  for (const o of others) {
    if (!atWar(s, me, o.id) || bound(s, me, o.id) || recently(s, me, o.id, 'peace')) continue;
    const losing = strength(s, o.id) > strength(s, me) * (st === 'dictator' ? 1.2 : 1);
    if (losing || st === 'neutral' || st === 'merchant') return offer('peace', o.id);
  }
  // 2. alliances with friends, or against a common enemy
  if (alliesOf(s, me).length < 2) {
    const ally = others.filter((o) => !alliesOf(s, me).includes(o.id) && !recently(s, me, o.id, 'alliance'))
        .find((o) => { const r = relationOf(s, me, o.id), c = commonEnemy(s, me, o.id) || against(s, me, o.id); return st === 'dictator' ? c && r >= 0 : r >= 40 || (r >= 15 && c); });
    if (ally) return offer('alliance', ally.id);
  }
  // 3. cooperation among friends
  if (st !== 'expansionist' && st !== 'dictator') {
    const partner = others.find((o) => relationOf(s, me, o.id) >= 20 && !recently(s, me, o.id, 'cooperation'));
    if (partner) return offer('cooperation', partner.id);
  }
  // 4. the cautious seek non-aggression with stronger nations
  if (st === 'neutral' || st === 'merchant') {
    const big = others.find((o) => strength(s, o.id) > strength(s, me) && relationOf(s, me, o.id) >= 0 && !bound(s, me, o.id) && !recently(s, me, o.id, 'non_aggression'));
    if (big) return offer('non_aggression', big.id);
  }
  return null;
}

