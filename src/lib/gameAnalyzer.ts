import { Chess } from 'chess.js';
import type { ChessComGame } from '@/lib/chesscom';
import { countPieces } from '@/lib/fenUtils';
import { detectPawnStructure } from '@/lib/pawnDetector';
import type { PieceColor } from '@/types/chess';

export type GameResultOutcome = 'win' | 'draw' | 'loss';

export interface DetectedGameStructure {
  structureId: string;
  structureName: string;
  shortName: string;
  displayName: string;
  confidence: number;
  reversed: boolean;
  ply: number; // 1-based ply index
  fen: string;
}

export interface DetectedGameEndgame {
  fen: string;
  ply: number; // 1-based ply index
  pieceCount: number;
  label: string;
  userColor: PieceColor;
}

export interface AnalyzedGame {
  id: string;
  url: string;
  endTime: number;
  date: string; // YYYY-MM-DD
  timeClass: string;
  rated: boolean;
  eco: string;
  openingName: string;
  white: { username: string; rating: number; result: string };
  black: { username: string; rating: number; result: string };
  userColor: PieceColor;
  opponent: string;
  opponentRating: number;
  outcome: GameResultOutcome;
  moves: string[];
  accuracies?: { white: number; black: number };
  structure: DetectedGameStructure | null;
  endgame: DetectedGameEndgame | null;
}

export interface StructureDNAStat {
  structureId: string;
  name: string;
  shortName: string;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number; // 0..100
  scoreRate: number; // (W + 0.5*D) / N * 100
  avgConfidence: number;
}

export interface StructureDNAReport {
  stats: StructureDNAStat[];
  strongest: StructureDNAStat | null;
  weakest: StructureDNAStat | null;
  totalWithStructure: number;
  totalWithEndgame: number;
}

const DRAW_RESULTS = new Set([
  'agreed',
  'repetition',
  'stalemate',
  'insufficient',
  '50move',
  'timevsinsufficient',
]);

export function normalizeChessComResult(result: string): GameResultOutcome {
  const key = result.trim().toLowerCase();
  if (key === 'win') return 'win';
  if (DRAW_RESULTS.has(key)) return 'draw';
  return 'loss';
}

export function parseOpeningName(
  ecoUrl?: string,
  pgn?: string
): { eco: string; openingName: string } {
  const eco = pgn?.match(/\[ECO "([^"]+)"\]/)?.[1] ?? '—';
  const rawUrl = ecoUrl ?? pgn?.match(/\[ECOUrl "([^"]+)"\]/)?.[1] ?? '';
  let openingName = '';
  if (rawUrl && rawUrl.includes('/openings/')) {
    const slug = rawUrl.split('/openings/')[1] ?? '';
    openingName = decodeURIComponent(slug)
      .replace(/\.\.\..*$/, '')
      .replace(/-\d+\..*$/, '')
      .replace(/-/g, ' ')
      .trim();
  }
  return { eco, openingName: openingName || 'Standard Game' };
}

function parseMovesFromPgn(pgn: string): string[] | null {
  try {
    const c = new Chess();
    c.loadPgn(pgn, { strict: false });
    const history = c.history();
    return history.length >= 12 ? history : null;
  } catch {
    // Strip headers, clock comments, variations, and move numbers for fallback replay
    const body = pgn
      .replace(/^\[.*\]$/gm, ' ')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\d+\.(\.\.)?/g, ' ')
      .replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/g, ' ')
      .trim();
    const tokens = body.split(/\s+/).filter(Boolean);
    if (tokens.length < 12) return null;
    try {
      const c = new Chess();
      for (const tok of tokens) {
        const res = c.move(tok, { strict: false });
        if (!res) return null;
      }
      return c.history();
    } catch {
      return null;
    }
  }
}

function describeEndgameMaterial(fen: string): string {
  const placement = fen.split(/\s+/)[0] ?? '';
  const count = (ch: string) => (placement.match(new RegExp(ch, 'g')) ?? []).length;

  const describeSide = (upper: boolean) => {
    const q = count(upper ? 'Q' : 'q');
    const r = count(upper ? 'R' : 'r');
    const b = count(upper ? 'B' : 'b');
    const n = count(upper ? 'N' : 'n');
    const p = count(upper ? 'P' : 'p');
    const parts: string[] = [];
    if (q) parts.push(q > 1 ? `${q}Q` : 'Q');
    if (r) parts.push(r > 1 ? `${r}R` : 'R');
    if (b) parts.push(b > 1 ? `${b}B` : 'B');
    if (n) parts.push(n > 1 ? `${n}N` : 'N');
    if (p) parts.push(p > 1 ? `${p}P` : 'P');
    return parts.length > 0 ? `K+${parts.join('')}` : 'K';
  };

  return `${describeSide(true)} vs ${describeSide(false)}`;
}

export function extractMovesAndAnalyzeGame(
  game: ChessComGame,
  targetUsername: string
): AnalyzedGame | null {
  if (game.rules !== 'chess' || !game.pgn) return null;
  if (game.pgn.includes('[SetUp "1"]')) return null;

  const moves = parseMovesFromPgn(game.pgn);
  if (!moves) return null;

  const targetLower = targetUsername.trim().toLowerCase();
  const isWhite = game.white.username.trim().toLowerCase() === targetLower;
  const userColor: PieceColor = isWhite ? 'w' : 'b';
  const userSide = isWhite ? game.white : game.black;
  const oppSide = isWhite ? game.black : game.white;
  const outcome = normalizeChessComResult(userSide.result);
  const { eco, openingName } = parseOpeningName(game.eco, game.pgn);
  const date = new Date(game.end_time * 1000).toISOString().slice(0, 10);

  const replay = new Chess();
  let bestStructure: DetectedGameStructure | null = null;
  let firstEndgame: DetectedGameEndgame | null = null;

  for (let i = 0; i < moves.length; i += 1) {
    replay.move(moves[i]);
    const ply = i + 1;
    const fen = replay.fen();

    // Sample plies 16..34 (step 2) for pawn skeleton matching
    if (ply >= 16 && ply <= 34 && ply % 2 === 0) {
      const det = detectPawnStructure(fen);
      if (det.valid && det.bestMatch && det.bestMatch.confidence >= 68) {
        const m = det.bestMatch;
        if (
          !bestStructure ||
          m.confidence > bestStructure.confidence ||
          (m.confidence === bestStructure.confidence && bestStructure.reversed && !m.reversed)
        ) {
          bestStructure = {
            structureId: m.structure.id,
            structureName: m.structure.name,
            shortName: m.structure.shortName,
            displayName: m.displayName,
            confidence: m.confidence,
            reversed: m.reversed,
            ply,
            fen,
          };
        }
      }
    }

    // Find first critical <= 7 piece endgame position (ply >= 20)
    if (!firstEndgame && ply >= 20) {
      const pieceCount = countPieces(fen);
      if (pieceCount >= 3 && pieceCount <= 7) {
        if (
          !replay.isCheckmate() &&
          !replay.isStalemate() &&
          !replay.isInsufficientMaterial() &&
          replay.moves().length > 0
        ) {
          firstEndgame = {
            fen,
            ply,
            pieceCount,
            label: describeEndgameMaterial(fen),
            userColor,
          };
        }
      }
    }
  }

  const gameId = game.url.split('/').pop() ?? `${game.end_time}-${oppSide.username}`;

  return {
    id: gameId,
    url: game.url,
    endTime: game.end_time,
    date,
    timeClass: game.time_class || 'blitz',
    rated: Boolean(game.rated),
    eco,
    openingName,
    white: {
      username: game.white.username,
      rating: game.white.rating,
      result: game.white.result,
    },
    black: {
      username: game.black.username,
      rating: game.black.rating,
      result: game.black.result,
    },
    userColor,
    opponent: oppSide.username,
    opponentRating: oppSide.rating,
    outcome,
    moves,
    ...(typeof game.accuracies?.white === 'number' && typeof game.accuracies?.black === 'number'
      ? { accuracies: { white: game.accuracies.white, black: game.accuracies.black } }
      : {}),
    structure: bestStructure,
    endgame: firstEndgame,
  };
}

export function analyzeGamesBatch(
  games: ChessComGame[],
  targetUsername: string,
  maxGames = 50
): AnalyzedGame[] {
  const sorted = [...games]
    .filter((g) => g.rules === 'chess' && Boolean(g.pgn))
    .sort((a, b) => (b.end_time ?? 0) - (a.end_time ?? 0))
    .slice(0, maxGames);

  const analyzed: AnalyzedGame[] = [];
  for (const g of sorted) {
    const res = extractMovesAndAnalyzeGame(g, targetUsername);
    if (res) analyzed.push(res);
  }
  return analyzed;
}

export async function analyzeGamesBatchAsync(
  games: ChessComGame[],
  targetUsername: string,
  options?: {
    maxGames?: number;
    timeClass?: 'all' | 'blitz' | 'rapid' | 'bullet' | 'daily';
    signal?: AbortSignal;
    onProgress?: (processed: number, total: number) => void;
  }
): Promise<{ analyzed: AnalyzedGame[]; totalMatchingRaw: number }> {
  const maxGames = options?.maxGames ?? 200;
  const timeClass = options?.timeClass ?? 'all';
  const signal = options?.signal;

  const matching = games
    .filter((g) => {
      if (g.rules !== 'chess' || !g.pgn) return false;
      if (timeClass !== 'all' && g.time_class !== timeClass) return false;
      return true;
    })
    .sort((a, b) => (b.end_time ?? 0) - (a.end_time ?? 0));

  const totalMatchingRaw = matching.length;
  const slice = matching.slice(0, maxGames);
  const analyzed: AnalyzedGame[] = [];
  const CHUNK_SIZE = 10;

  for (let i = 0; i < slice.length; i += CHUNK_SIZE) {
    if (signal?.aborted) break;
    const chunk = slice.slice(i, i + CHUNK_SIZE);
    for (const g of chunk) {
      const res = extractMovesAndAnalyzeGame(g, targetUsername);
      if (res) analyzed.push(res);
    }
    options?.onProgress?.(Math.min(i + chunk.length, slice.length), slice.length);
    if (i + CHUNK_SIZE < slice.length) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  return { analyzed, totalMatchingRaw };
}

export function aggregateStructureDNA(games: AnalyzedGame[]): StructureDNAReport {
  const buckets = new Map<
    string,
    {
      structureId: string;
      name: string;
      shortName: string;
      games: number;
      wins: number;
      draws: number;
      losses: number;
      confidenceSum: number;
    }
  >();

  let totalWithStructure = 0;
  let totalWithEndgame = 0;

  for (const g of games) {
    if (g.endgame) totalWithEndgame += 1;
    if (!g.structure) continue;
    totalWithStructure += 1;

    const id = g.structure.structureId;
    const existing = buckets.get(id);
    if (existing) {
      existing.games += 1;
      existing.confidenceSum += g.structure.confidence;
      if (g.outcome === 'win') existing.wins += 1;
      else if (g.outcome === 'draw') existing.draws += 1;
      else existing.losses += 1;
    } else {
      buckets.set(id, {
        structureId: id,
        name: g.structure.structureName,
        shortName: g.structure.shortName,
        games: 1,
        wins: g.outcome === 'win' ? 1 : 0,
        draws: g.outcome === 'draw' ? 1 : 0,
        losses: g.outcome === 'loss' ? 1 : 0,
        confidenceSum: g.structure.confidence,
      });
    }
  }

  const stats: StructureDNAStat[] = Array.from(buckets.values())
    .map((b) => ({
      structureId: b.structureId,
      name: b.name,
      shortName: b.shortName,
      games: b.games,
      wins: b.wins,
      draws: b.draws,
      losses: b.losses,
      winRate: Math.round((b.wins / b.games) * 100),
      scoreRate: Math.round(((b.wins + b.draws * 0.5) / b.games) * 100),
      avgConfidence: Math.round(b.confidenceSum / b.games),
    }))
    .sort((a, b) => b.games - a.games || b.scoreRate - a.scoreRate);

  const qualified = stats.filter((s) => s.games >= 2);
  const pool = qualified.length >= 2 ? qualified : stats;

  let strongest: StructureDNAStat | null = null;
  let weakest: StructureDNAStat | null = null;

  if (pool.length > 0) {
    const byScoreDesc = [...pool].sort((a, b) => b.scoreRate - a.scoreRate || b.games - a.games);
    strongest = byScoreDesc[0];
    if (pool.length > 1) {
      weakest = byScoreDesc[byScoreDesc.length - 1];
    }
  }

  return { stats, strongest, weakest, totalWithStructure, totalWithEndgame };
}
