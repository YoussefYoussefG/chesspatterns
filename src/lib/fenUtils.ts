import { Chess } from 'chess.js';
import type { Key } from '@lichess-org/chessground/types';
import type { EndgameOverlayLayer, SquareKey } from '@/types/chess';

/**
 * Strips all non-pawn pieces from a FEN string and returns ONLY the piece-placement
 * string containing White ('P') and Black ('p') pawns. Chessground renders pawn-only
 * placements natively with no Kings required.
 */
export function toPawnSkeletonFen(fen: string): string {
  const placement = fen.trim().split(/\s+/)[0] ?? '';
  const ranks = placement.split('/');
  if (ranks.length !== 8) return placement;

  return ranks
    .map((rank) => {
      let out = '';
      let empty = 0;
      for (const ch of rank) {
        if (ch === 'P' || ch === 'p') {
          if (empty > 0) {
            out += String(empty);
            empty = 0;
          }
          out += ch;
        } else if (/[1-8]/.test(ch)) {
          empty += Number(ch);
        } else if (/[kqrnbKQRNB]/.test(ch)) {
          empty += 1;
        }
      }
      if (empty > 0) {
        out += String(empty);
      }
      return out;
    })
    .join('/');
}

/**
 * Counts all pieces (including kings and pawns) on the board from a FEN string.
 */
export function countPieces(fen: string): number {
  const placement = fen.trim().split(/\s+/)[0] ?? '';
  let count = 0;
  for (const ch of placement) {
    if (/[pnbrqkPNBRQK]/.test(ch)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Mirrors a square vertically across the horizontal midline (rank -> 9 - rank).
 * File stays identical (e.g. e4 -> e5, h4 -> h5, c1 -> c8).
 */
export function mirrorSquare(sq: SquareKey): SquareKey {
  if (sq.length !== 2) return sq;
  const file = sq[0];
  const rank = Number(sq[1]);
  if (Number.isNaN(rank) || rank < 1 || rank > 8) return sq;
  return `${file}${9 - rank}` as SquareKey;
}

function swapCase(ch: string): string {
  if (ch >= 'a' && ch <= 'z') return ch.toUpperCase();
  if (ch >= 'A' && ch <= 'Z') return ch.toLowerCase();
  return ch;
}

/**
 * Mirrors a full FEN vertically and swaps White <-> Black colors so an endgame
 * can be played from the mirrored side to test principle understanding.
 */
export function mirrorFen(fen: string): string {
  const parts = normalizeFenInput(fen).split(/\s+/);
  const placement = parts[0] ?? '';
  const activeColor = parts[1] ?? 'w';
  const castling = parts[2] ?? '-';
  const enPassant = parts[3] ?? '-';
  const halfmove = parts[4] ?? '0';
  const fullmove = parts[5] ?? '1';

  const mirroredPlacement = placement
    .split('/')
    .reverse()
    .map((rank) =>
      rank
        .split('')
        .map((ch) => (/[pnbrqkPNBRQK]/.test(ch) ? swapCase(ch) : ch))
        .join('')
    )
    .join('/');

  const mirroredColor = activeColor === 'w' ? 'b' : 'w';

  let mirroredCastling = '-';
  if (castling !== '-') {
    const swapped = new Set(castling.split('').map(swapCase));
    const ordered = ['K', 'Q', 'k', 'q'].filter((c) => swapped.has(c)).join('');
    mirroredCastling = ordered || '-';
  }

  const mirroredEP =
    enPassant !== '-' && enPassant.length === 2
      ? mirrorSquare(enPassant as SquareKey)
      : '-';

  return `${mirroredPlacement} ${mirroredColor} ${mirroredCastling} ${mirroredEP} ${halfmove} ${fullmove}`;
}

/**
 * Mirrors all square highlights and arrow coordinates in endgame overlays.
 */
export function mirrorOverlays(overlays: EndgameOverlayLayer[]): EndgameOverlayLayer[] {
  return overlays.map((overlay) => ({
    ...overlay,
    squares: overlay.squares?.map((s) => ({
      ...s,
      square: mirrorSquare(s.square),
    })),
    arrows: overlay.arrows?.map((a) => ({
      ...a,
      orig: mirrorSquare(a.orig),
      dest: mirrorSquare(a.dest),
    })),
  }));
}

/**
 * Converts chess.js legal moves into the Chessground `movable.dests` map.
 */
export function getLegalDests(chess: Chess): Map<Key, Key[]> {
  const dests = new Map<Key, Key[]>();
  const moves = chess.moves({ verbose: true });
  for (const m of moves) {
    const from = m.from as Key;
    const to = m.to as Key;
    const existing = dests.get(from);
    if (existing) {
      if (!existing.includes(to)) {
        existing.push(to);
      }
    } else {
      dests.set(from, [to]);
    }
  }
  return dests;
}

/**
 * Trims user FEN input and appends default metadata fields if only the
 * piece-placement field (8 slash-separated ranks) was pasted.
 */
export function normalizeFenInput(input: string): string {
  const trimmed = input.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  const parts = trimmed.split(' ');
  if (parts.length === 1 && parts[0].split('/').length === 8) {
    return `${parts[0]} w - - 0 1`;
  }
  return trimmed;
}

const BOARD_FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

function parsePawnBoard(skeletonFen: string): Map<Key, 'w' | 'b'> {
  const placement = skeletonFen.trim().split(/\s+/)[0] ?? '';
  const ranks = placement.split('/');
  const board = new Map<Key, 'w' | 'b'>();
  if (ranks.length !== 8) return board;

  for (let r = 0; r < 8; r += 1) {
    const rankNum = 8 - r;
    const rankStr = ranks[r] ?? '';
    let fileIdx = 0;
    for (const ch of rankStr) {
      if (/[1-8]/.test(ch)) {
        fileIdx += Number(ch);
      } else if (ch === 'P' || ch === 'p') {
        const file = BOARD_FILES[fileIdx];
        if (file) {
          board.set(`${file}${rankNum}` as Key, ch === 'P' ? 'w' : 'b');
        }
        fileIdx += 1;
      } else if (/[kqrnbKQRNB]/.test(ch)) {
        fileIdx += 1;
      }
    }
  }
  return board;
}

function serializePawnBoard(board: Map<Key, 'w' | 'b'>): string {
  const ranks: string[] = [];
  for (let rankNum = 8; rankNum >= 1; rankNum -= 1) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f += 1) {
      const sq = `${BOARD_FILES[f]}${rankNum}` as Key;
      const color = board.get(sq);
      if (!color) {
        empty += 1;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        row += color === 'w' ? 'P' : 'p';
      }
    }
    if (empty > 0) row += String(empty);
    ranks.push(row || '8');
  }
  return ranks.join('/');
}

/**
 * Generates legal pawn moves (1-square push, 2-square push from home rank,
 * and diagonal captures) for BOTH White and Black pawns in Skeleton Mode.
 */
export function getPawnSkeletonDests(skeletonFen: string): Map<Key, Key[]> {
  const board = parsePawnBoard(skeletonFen);
  const dests = new Map<Key, Key[]>();

  for (const [sq, color] of board.entries()) {
    const fileIdx = BOARD_FILES.indexOf(sq[0] as (typeof BOARD_FILES)[number]);
    const rank = Number(sq[1]);
    if (fileIdx === -1 || Number.isNaN(rank)) continue;

    const dir = color === 'w' ? 1 : -1;
    const homeRank = color === 'w' ? 2 : 7;
    const enemy = color === 'w' ? 'b' : 'w';
    const nextRank = rank + dir;
    if (nextRank < 1 || nextRank > 8) continue;

    const targets: Key[] = [];
    const oneAhead = `${BOARD_FILES[fileIdx]}${nextRank}` as Key;
    if (!board.has(oneAhead)) {
      targets.push(oneAhead);
      if (rank === homeRank) {
        const twoAhead = `${BOARD_FILES[fileIdx]}${rank + 2 * dir}` as Key;
        if (!board.has(twoAhead)) {
          targets.push(twoAhead);
        }
      }
    }

    for (const df of [-1, 1]) {
      const cf = fileIdx + df;
      if (cf < 0 || cf > 7) continue;
      const capSq = `${BOARD_FILES[cf]}${nextRank}` as Key;
      if (board.get(capSq) === enemy) {
        targets.push(capSq);
      }
    }

    if (targets.length > 0) {
      dests.set(sq, targets);
    }
  }

  return dests;
}

/**
 * Applies a pawn push or capture directly on a pawn-only skeleton placement string.
 */
export function applyPawnSkeletonMove(
  skeletonFen: string,
  orig: Key,
  dest: Key
): { fen: string; notation: string; captured: boolean } | null {
  const dests = getPawnSkeletonDests(skeletonFen);
  const legal = dests.get(orig);
  if (!legal || !legal.includes(dest)) return null;

  const board = parsePawnBoard(skeletonFen);
  const mover = board.get(orig);
  if (!mover) return null;

  const captured = board.has(dest);
  board.delete(orig);
  board.set(dest, mover);

  return {
    fen: serializePawnBoard(board),
    captured,
    notation: captured ? `${orig[0]}x${dest}` : dest,
  };
}

function swapFenActiveTurn(fen: string): string {
  const parts = normalizeFenInput(fen).split(' ');
  if (parts.length < 2) return fen;
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  if (parts.length >= 4) parts[3] = '-';
  return parts.join(' ');
}

/**
 * Builds legal move destinations for BOTH White and Black so users can freely
 * experiment with either side's pawn breaks and plans without waiting for turns.
 */
export function getBothSidesLegalDests(fen: string): Map<Key, Key[]> {
  const dests = new Map<Key, Key[]>();
  try {
    const active = new Chess(fen);
    const activeDests = getLegalDests(active);
    for (const [k, v] of activeDests.entries()) {
      dests.set(k, [...v]);
    }
    if (active.inCheck()) {
      return dests;
    }

    const otherFen = swapFenActiveTurn(fen);
    const other = new Chess(otherFen);
    if (!other.inCheck()) {
      const otherDests = getLegalDests(other);
      for (const [k, v] of otherDests.entries()) {
        if (!dests.has(k)) {
          dests.set(k, [...v]);
        }
      }
    }
  } catch {
    return dests;
  }
  return dests;
}

/**
 * Applies a legal move for either side in Free Try mode by switching the active
 * turn token if the user drags/clicks a piece belonging to the waiting side.
 */
export function applyFlexibleMove(
  fen: string,
  orig: Key,
  dest: Key
): { fen: string; san: string } | null {
  try {
    const active = new Chess(fen);
    const piece = active.get(orig as Parameters<Chess['get']>[0]);
    if (!piece) return null;

    const chess = piece.color === active.turn() ? active : new Chess(swapFenActiveTurn(fen));
    const isPromotion =
      piece.type === 'p' &&
      ((piece.color === 'w' && dest[1] === '8') ||
        (piece.color === 'b' && dest[1] === '1'));

    const move = chess.move({
      from: orig,
      to: dest,
      ...(isPromotion ? { promotion: 'q' } : {}),
    });
    if (!move) return null;
    return { fen: chess.fen(), san: move.san };
  } catch {
    return null;
  }
}
