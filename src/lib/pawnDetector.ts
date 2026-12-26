import { validateFen } from 'chess.js';
import { PAWN_STRUCTURES } from '@/data/pawnStructures';
import { normalizeFenInput, toPawnSkeletonFen } from '@/lib/fenUtils';
import type { PawnStructure, SquareKey } from '@/types/chess';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const CENTER_FILES = new Set(['c', 'd', 'e', 'f']);

interface PawnSet {
  white: SquareKey[];
  black: SquareKey[];
}

export interface StructureMatch {
  structure: PawnStructure;
  confidence: number;
  centerMatches: {
    white: SquareKey[];
    black: SquareKey[];
  };
}

export interface DetectionResult {
  valid: boolean;
  error?: string;
  normalizedFen?: string;
  skeletonFen?: string;
  isPawnOnlyInput?: boolean;
  bestMatch?: StructureMatch;
  allMatches: StructureMatch[];
}

function isValidPlacementOnly(placement: string): boolean {
  const ranks = placement.split('/');
  if (ranks.length !== 8) return false;
  for (const rank of ranks) {
    let count = 0;
    for (const ch of rank) {
      if (/[1-8]/.test(ch)) {
        count += Number(ch);
      } else if (/[pnbrqkPNBRQK]/.test(ch)) {
        count += 1;
      } else {
        return false;
      }
    }
    if (count !== 8) return false;
  }
  return true;
}

function extractPawns(fen: string): PawnSet {
  const placement = fen.trim().split(/\s+/)[0] ?? '';
  const ranks = placement.split('/');
  const white: SquareKey[] = [];
  const black: SquareKey[] = [];

  for (let r = 0; r < 8; r += 1) {
    const rankStr = ranks[r] ?? '';
    const rankNum = 8 - r;
    let fileIdx = 0;
    for (const ch of rankStr) {
      if (/[1-8]/.test(ch)) {
        fileIdx += Number(ch);
      } else {
        const sq = `${FILES[fileIdx]}${rankNum}` as SquareKey;
        if (ch === 'P') white.push(sq);
        if (ch === 'p') black.push(sq);
        fileIdx += 1;
      }
    }
  }

  return { white, black };
}

function pawnWeight(sq: SquareKey): number {
  return CENTER_FILES.has(sq[0]) ? 3.0 : 1.0;
}

function totalWeight(squares: SquareKey[]): number {
  return squares.reduce((sum, sq) => sum + pawnWeight(sq), 0);
}

function scoreSide(
  input: SquareKey[],
  target: SquareKey[]
): { matchedWeight: number; centerMatches: SquareKey[] } {
  const targetSet = new Set(target);
  const inputSet = new Set(input);
  const matchedInput = new Set<SquareKey>();
  const matchedTarget = new Set<SquareKey>();
  const centerMatches: SquareKey[] = [];

  let matchedWeight = 0;

  // 1. Exact square matches
  for (const sq of input) {
    if (targetSet.has(sq)) {
      matchedWeight += pawnWeight(sq);
      matchedInput.add(sq);
      matchedTarget.add(sq);
      if (CENTER_FILES.has(sq[0])) {
        centerMatches.push(sq);
      }
    }
  }

  // 2. Partial credit for same-file pawns off by 1 rank (unmatched by exact)
  for (const sq of input) {
    if (matchedInput.has(sq)) continue;
    const file = sq[0];
    const rank = Number(sq[1]);
    for (const tSq of target) {
      if (matchedTarget.has(tSq) || inputSet.has(tSq)) continue;
      if (tSq[0] === file && Math.abs(Number(tSq[1]) - rank) === 1) {
        matchedWeight += 0.4 * pawnWeight(sq);
        matchedInput.add(sq);
        matchedTarget.add(tSq);
        break;
      }
    }
  }

  return { matchedWeight, centerMatches: centerMatches.sort() };
}

/**
 * Strips non-pawn pieces from any FEN and scores its pawn skeleton against
 * the local PAWN_STRUCTURES dataset, weighting center files (c–f) 3x higher.
 */
export function detectPawnStructure(rawFen: string): DetectionResult {
  const normalized = normalizeFenInput(rawFen);
  if (!normalized) {
    return {
      valid: false,
      error: 'Paste a FEN string to detect the closest pawn structure.',
      allMatches: [],
    };
  }

  const check = validateFen(normalized);
  const placementOnly = normalized.split(/\s+/)[0] ?? '';
  let isPawnOnlyInput = false;

  if (!check.ok) {
    // Allow valid 8-rank pawn-only skeletons without Kings
    if (isValidPlacementOnly(placementOnly)) {
      isPawnOnlyInput = true;
    } else {
      return {
        valid: false,
        error: check.error || 'Invalid FEN string.',
        allMatches: [],
      };
    }
  }

  const inputPawns = extractPawns(normalized);
  if (inputPawns.white.length === 0 && inputPawns.black.length === 0) {
    return {
      valid: false,
      error: 'This position has no pawns to compare against pawn structures.',
      allMatches: [],
    };
  }

  const inputTotal = totalWeight(inputPawns.white) + totalWeight(inputPawns.black);

  const allMatches: StructureMatch[] = PAWN_STRUCTURES.map((structure) => {
    const targetPawns = extractPawns(structure.fen);
    const whiteScore = scoreSide(inputPawns.white, targetPawns.white);
    const blackScore = scoreSide(inputPawns.black, targetPawns.black);
    const targetTotal = totalWeight(targetPawns.white) + totalWeight(targetPawns.black);

    const matchedSum = whiteScore.matchedWeight + blackScore.matchedWeight;
    const rawScore =
      inputTotal + targetTotal > 0 ? (2 * matchedSum) / (inputTotal + targetTotal) : 0;
    const confidence = Math.max(0, Math.min(100, Math.round(rawScore * 100)));

    return {
      structure,
      confidence,
      centerMatches: {
        white: whiteScore.centerMatches,
        black: blackScore.centerMatches,
      },
    };
  }).sort((a, b) => b.confidence - a.confidence);

  return {
    valid: true,
    normalizedFen: normalized,
    skeletonFen: toPawnSkeletonFen(normalized),
    isPawnOnlyInput,
    bestMatch: allMatches[0],
    allMatches,
  };
}
