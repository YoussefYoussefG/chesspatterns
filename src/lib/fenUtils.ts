import type { Chess } from 'chess.js';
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
