// Tactical battle engine (chess-board combat), Manual 6.4.0 §IV B.
import { UNITS } from '../data';
import type { Battle, Side, TMove, TPiece, UnitType } from '../types';

export const N = 8;
const ORTH: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG: [number, number][] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ALL8 = [...ORTH, ...DIAG];
const KNIGHT: [number, number][] = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];

export type Board = (TPiece | undefined)[];
const inside = (r: number, c: number) => r >= 0 && r < N && c >= 0 && c < N;
const sq = (r: number, c: number) => r * N + c;

export function boardOf(pieces: TPiece[]): Board {
  const b: Board = new Array(N * N).fill(undefined);
  for (const p of pieces) b[sq(p.r, p.c)] = p;
  return b;
}

export const sideRows = (side: Side) => (side === 'A' ? [0, 1, 2, 3] : [4, 5, 6, 7]);

/** Squares a piece threatens (could capture on if an enemy stood there), ignoring armor. */
export function attackSquares(b: Board, p: TPiece): Set<number> {
  const out = new Set<number>();
  const ray = (dirs: [number, number][], max = N) => {
    for (const [dr, dc] of dirs) {
      for (let k = 1; k <= max; k++) {
        const r = p.r + dr * k, c = p.c + dc * k;
        if (!inside(r, c)) break;
        out.add(sq(r, c));
        if (b[sq(r, c)]) break;
      }
    }
  };
  const steps = (dirs: [number, number][]) => {
    for (const [dr, dc] of dirs) { const r = p.r + dr, c = p.c + dc; if (inside(r, c)) out.add(sq(r, c)); }
  };
  switch (p.type) {
    case 'infantry': steps(DIAG); break;
    case 'mech': case 'destroyer': ray(DIAG); break;
    case 'general': steps(ALL8); break;
    case 'tank': case 'cruiser': ray(ORTH); break;
    case 'artillery': case 'battleship': steps(KNIGHT); break;
    case 'submarine': ray(ORTH, 2); break;
    case 'fighter': ray(ALL8); break;
    case 'bomber': steps(ALL8); break;
    default: break; // carrier, transport: no attack
  }
  return out;
}

/** Is `target` armored against `attacker`'s unit type? */
export function armoredAgainst(b: Board, target: TPiece, attackerType: UnitType): boolean {
  if (attackerType === 'submarine') return false; // armour piercing
  if (target.type === 'battleship') return true;
  if (target.type === 'tank' && attackerType === 'infantry') return true;
  // cruiser support: diagonal neighbour of a friendly cruiser gains armor (if not already armored)
  for (const [dr, dc] of DIAG) {
    const r = target.r + dr, c = target.c + dc;
    if (!inside(r, c)) continue;
    const q = b[sq(r, c)];
    if (q && q.type === 'cruiser' && q.side === target.side && q.id !== target.id) return true;
  }
  return false;
}

/** Another friendly piece (not `attacker`) threatens `square`. */
export function supported(b: Board, attacker: TPiece, square: number): boolean {
  for (const q of b) {
    if (!q || q.side !== attacker.side || q.id === attacker.id) continue;
    if (attackSquares(b, q).has(square)) return true;
  }
  return false;
}

/** Units able to destroy aircraft on the tactical board (realism v2: rifles and tank guns can't). */
export const ANTI_AIR = new Set<UnitType>(['fighter', 'sam', 'aaa', 'cruiser', 'destroyer']);
const AA_ONLY = new Set<UnitType>(['sam', 'aaa']);

export function canKill(b: Board, attacker: TPiece, target: TPiece): boolean {
  if (target.side === attacker.side) return false;
  if (UNITS[target.type].domain === 'air' && !ANTI_AIR.has(attacker.type)) return false;
  if (AA_ONLY.has(attacker.type) && UNITS[target.type].domain !== 'air') return false;
  if (!armoredAgainst(b, target, attacker.type)) return true;
  return supported(b, attacker, sq(target.r, target.c));
}

export interface MoveContext { mountain: boolean }

function mountainOk(ctx: MoveContext, p: TPiece, toR: number) {
  if (!ctx.mountain || p.side !== 'A' || UNITS[p.type].domain !== 'land') return true;
  if (p.r <= 3 && toR >= 4) return toR === 4;
  return true;
}

export function legalMovesFor(b: Board, p: TPiece, ctx: MoveContext): TMove[] {
  const moves: TMove[] = [];
  const add = (r: number, c: number, kind: TMove['kind'], kills: string[], stay?: boolean) => {
    if (!mountainOk(ctx, p, stay ? p.r : r)) return;
    moves.push({ pieceId: p.id, to: [r, c], kind, kills, ...(stay ? { stay } : {}) });
  };
  const at = (r: number, c: number) => b[sq(r, c)];
  const enemy = (q?: TPiece) => !!q && q.side !== p.side;

  const slide = (dirs: [number, number][], capture: boolean, max = N) => {
    for (const [dr, dc] of dirs) {
      for (let k = 1; k <= max; k++) {
        const r = p.r + dr * k, c = p.c + dc * k;
        if (!inside(r, c)) break;
        const q = at(r, c);
        if (!q) { add(r, c, 'move', []); continue; }
        if (capture && enemy(q) && canKill(b, p, q)) add(r, c, 'capture', [q.id]);
        break;
      }
    }
  };
  const stepMove = (dirs: [number, number][]) => {
    for (const [dr, dc] of dirs) {
      const r = p.r + dr, c = p.c + dc;
      if (inside(r, c) && !at(r, c)) add(r, c, 'move', []);
    }
  };
  const stepCapture = (dirs: [number, number][], kind: TMove['kind'] = 'capture') => {
    for (const [dr, dc] of dirs) {
      const r = p.r + dr, c = p.c + dc;
      if (!inside(r, c)) continue;
      const q = at(r, c);
      if (enemy(q) && canKill(b, p, q!)) add(r, c, kind, [q!.id]);
    }
  };

  switch (p.type) {
    case 'infantry': {
      stepMove(ORTH);
      stepCapture(DIAG);
      // supported jump: any distance along a clear diagonal, ending on a square another infantry threatens
      for (const [dr, dc] of DIAG) {
        for (let k = 2; k < N; k++) {
          const r = p.r + dr * k, c = p.c + dc * k;
          if (!inside(r, c)) break;
          let clear = true;
          for (let j = 1; j < k; j++) if (at(p.r + dr * j, p.c + dc * j)) { clear = false; break; }
          if (!clear) break;
          const s2 = sq(r, c);
          const infSupport = b.some((q) => q && q.side === p.side && q.id !== p.id && q.type === 'infantry' && attackSquares(b, q).has(s2));
          if (!infSupport) continue;
          const q = at(r, c);
          if (!q) add(r, c, 'jump', []);
          else if (enemy(q) && canKill(b, p, q)) add(r, c, 'jump', [q.id]);
        }
      }
      break;
    }
    case 'mech': slide(DIAG, true); break;
    case 'general': slide(ALL8, false); stepCapture(ALL8); break;
    case 'tank': {
      slide(ORTH, true);
      // tank blitz: straight line through enemies, ending next to another friendly tank
      for (const [dr, dc] of ORTH) {
        const kills: string[] = [];
        for (let k = 1; k < N; k++) {
          const r = p.r + dr * k, c = p.c + dc * k;
          if (!inside(r, c)) break;
          const q = at(r, c);
          if (q && q.side === p.side) break;
          if (q) {
            if (!canKill(b, p, q)) break;
            kills.push(q.id);
          }
          if (kills.length >= 1 && (kills.length > 1 || q === undefined) && nextToFriendlyTank(b, p, r, c)) {
            add(r, c, 'blitz', [...kills]);
          }
        }
      }
      break;
    }
    case 'artillery':
      for (const [dr, dc] of KNIGHT) {
        const r = p.r + dr, c = p.c + dc;
        if (!inside(r, c)) continue;
        const q = at(r, c);
        if (!q) add(r, c, 'move', []);
        else if (enemy(q) && canKill(b, p, q)) {
          add(r, c, 'capture', [q.id]);
          add(r, c, 'ranged', [q.id], true);
        }
      }
      break;
    case 'battleship':
      for (const [dr, dc] of KNIGHT) {
        const r = p.r + dr, c = p.c + dc;
        if (!inside(r, c)) continue;
        const q = at(r, c);
        if (!q) add(r, c, 'move', []);
        else if (enemy(q) && canKill(b, p, q)) add(r, c, 'capture', [q.id]);
      }
      break;
    case 'cruiser': slide(ORTH, true); break;
    case 'destroyer': slide(DIAG, true); stepMove(ORTH); break;
    case 'carrier': stepMove(ALL8); break;
    case 'submarine':
      for (const [dr, dc] of ORTH) {
        const kills: string[] = [];
        for (let k = 1; k <= 2; k++) {
          const r = p.r + dr * k, c = p.c + dc * k;
          if (!inside(r, c)) break;
          const q = at(r, c);
          if (q && q.side === p.side) break;
          if (q) kills.push(q.id);
          add(r, c, kills.length ? 'blitz' : 'move', [...kills]);
        }
      }
      break;
    case 'fighter':
      for (const [dr, dc] of ALL8) {
        for (let k = 1; k < N; k++) {
          const r = p.r + dr * k, c = p.c + dc * k;
          if (!inside(r, c)) break;
          const q = at(r, c);
          if (!q) { add(r, c, 'move', []); continue; }
          if (enemy(q) && canKill(b, p, q)) {
            add(r, c, 'capture', [q.id]);
            // flyby: continue past along the same line over empty squares
            for (let j = k + 1; j < N; j++) {
              const r2 = p.r + dr * j, c2 = p.c + dc * j;
              if (!inside(r2, c2) || at(r2, c2)) break;
              add(r2, c2, 'flyby', [q.id]);
            }
          }
          break;
        }
      }
      break;
    case 'bomber':
      for (const [dr, dc] of ORTH) {
        const r = p.r + dr, c = p.c + dc;
        if (!inside(r, c) || at(r, c)) continue;
        // zone of death: one attack against every enemy in the 3x3 around the new square
        const moved: TPiece = { ...p, r, c };
        const b2 = b.slice();
        b2[sq(p.r, p.c)] = undefined;
        b2[sq(r, c)] = moved;
        const kills: string[] = [];
        for (const [er, ec] of ALL8) {
          const rr = r + er, cc = c + ec;
          if (!inside(rr, cc)) continue;
          const q = b2[sq(rr, cc)];
          if (q && q.side !== p.side && canKill(b2, moved, q)) kills.push(q.id);
        }
        add(r, c, kills.length ? 'bomb' : 'move', kills);
      }
      break;
    case 'aaa':
      stepMove(ALL8);
      stepCapture(ALL8);
      break;
    case 'sam':
      stepMove(ALL8);
      // fires without moving at aircraft up to 2 squares away
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
        if (!dr && !dc) continue;
        const r = p.r + dr, c = p.c + dc;
        if (!inside(r, c)) continue;
        const q = at(r, c);
        if (enemy(q) && canKill(b, p, q!)) add(r, c, 'ranged', [q!.id], true);
      }
      break;
    default: break;
  }
  return moves;
}

function nextToFriendlyTank(b: Board, p: TPiece, r: number, c: number) {
  for (const [dr, dc] of ALL8) {
    const rr = r + dr, cc = c + dc;
    if (!inside(rr, cc)) continue;
    const q = b[sq(rr, cc)];
    if (q && q.id !== p.id && q.side === p.side && q.type === 'tank') return true;
  }
  return false;
}

export function allLegalMoves(battle: Battle, side: Side): TMove[] {
  const b = boardOf(battle.pieces);
  const ctx = { mountain: battle.mountain };
  const out: TMove[] = [];
  let pieces = battle.pieces.filter((p) => p.side === side);
  if (battle.generalFollowUp && battle.generalFollowUp.side === side) {
    const allowed = new Set(battle.generalFollowUp.allowed);
    pieces = pieces.filter((p) => allowed.has(p.id));
  }
  for (const p of pieces) out.push(...legalMovesFor(b, p, ctx));
  return out;
}

export function sameMove(a: TMove, b: TMove) {
  return a.pieceId === b.pieceId && a.to[0] === b.to[0] && a.to[1] === b.to[1] && a.kind === b.kind && !!a.stay === !!b.stay;
}

/** Applies a validated move to the battle's pieces. Returns killed piece ids. */
export function applyTMove(battle: Battle, mv: TMove): string[] {
  const legal = allLegalMoves(battle, battle.turn).find((m) => sameMove(m, mv));
  if (!legal) throw new Error('Illegal tactical move');
  // dug-in pieces lose their positions instead of dying; the attacker cannot take their square
  const held = battle.pieces.filter((p) => p.shield && legal.kills.includes(p.id));
  for (const p of held) p.shield = false;
  const killed = legal.kills.filter((id) => !held.some((p) => p.id === id));
  const kills = new Set(killed);
  battle.pieces = battle.pieces.filter((p) => !kills.has(p.id));
  const piece = battle.pieces.find((p) => p.id === legal.pieceId)!;
  const blocked = held.some((p) => p.r === legal.to[0] && p.c === legal.to[1]);
  if (!legal.stay && !blocked) { piece.r = legal.to[0]; piece.c = legal.to[1]; }
  battle.lastShieldHit = held.length > 0;
  return killed;
}

/** Pieces within two king moves of the side's general (including the general). */
export function generalCircle(battle: Battle, side: Side, exclude: string): string[] {
  const g = battle.pieces.find((p) => p.side === side && p.type === 'general');
  if (!g) return [];
  return battle.pieces
    .filter((p) => p.side === side && p.id !== exclude && Math.max(Math.abs(p.r - g.r), Math.abs(p.c - g.c)) <= 2)
    .map((p) => p.id);
}

export function inGeneralCircle(battle: Battle, side: Side, pieceId: string): boolean {
  const g = battle.pieces.find((p) => p.side === side && p.type === 'general');
  const p = battle.pieces.find((x) => x.id === pieceId);
  if (!g || !p) return false;
  return Math.max(Math.abs(p.r - g.r), Math.abs(p.c - g.c)) <= 2;
}

export function autoPlacement(units: { id: string; type: UnitType }[], side: Side): Record<string, [number, number]> {
  // front line: infantry/destroyers; middle: tanks, mech, cruisers, fighters; back: artillery, general, carriers, bombers
  const rank: Record<UnitType, number> = {
    infantry: 0, destroyer: 0, submarine: 0, tank: 1, mech: 1, cruiser: 1, fighter: 1, battleship: 1,
    artillery: 2, bomber: 2, general: 3, carrier: 3, transport: 3, aaa: 1, sam: 2,
  };
  const rows = sideRows(side);
  const ordered = side === 'A' ? [...rows].reverse() : rows; // front row first (closest to midline)
  const sorted = [...units].sort((a, b) => rank[a.type] - rank[b.type]);
  const out: Record<string, [number, number]> = {};
  const free: [number, number][] = [];
  for (const r of ordered) for (const c of [3, 4, 2, 5, 1, 6, 0, 7]) free.push([r, c]);
  sorted.slice(0, free.length).forEach((u, i) => { out[u.id] = free[i]; });
  return out;
}
