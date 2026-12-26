import { countPieces } from '@/lib/fenUtils';

export type TablebaseCategory =
  | 'win'
  | 'maybe-win'
  | 'cursed-win'
  | 'draw'
  | 'blessed-loss'
  | 'maybe-loss'
  | 'loss'
  | 'unknown';

export interface TablebaseMove {
  uci: string;
  san: string;
  zeroing: boolean;
  conversion: boolean;
  checkmate: boolean;
  stalemate: boolean;
  category: TablebaseCategory;
  dtz: number | null;
  dtm: number | null;
}

export interface TablebaseResponse {
  checkmate: boolean;
  stalemate: boolean;
  insufficient_material: boolean;
  category: TablebaseCategory;
  dtz: number | null;
  dtm: number | null;
  moves: TablebaseMove[];
}

export type NormalizedWDL = 'win' | 'draw' | 'loss';

export interface MoveFeedback {
  severity: 'good' | 'blunder' | 'neutral';
  beforeWDL: NormalizedWDL;
  afterWDL: NormalizedWDL;
  title: string;
  detail: string;
  playedUci: string;
  bestMoveSan?: string;
  bestMoveUci?: string;
}

export function normalizeCategory(cat: TablebaseCategory): NormalizedWDL {
  switch (cat) {
    case 'win':
    case 'maybe-win':
      return 'win';
    case 'loss':
    case 'maybe-loss':
      return 'loss';
    default:
      return 'draw';
  }
}

export function invertWDL(wdl: NormalizedWDL): NormalizedWDL {
  if (wdl === 'win') return 'loss';
  if (wdl === 'loss') return 'win';
  return 'draw';
}

export function formatWDL(wdl: NormalizedWDL): string {
  if (wdl === 'win') return 'Win';
  if (wdl === 'loss') return 'Loss';
  return 'Draw';
}

/**
 * Fetches optimal Tablebase evaluation from Lichess public API for positions with <= 7 pieces.
 * Returns null if the position has more than 7 pieces.
 */
export async function fetchTablebase(
  fen: string,
  signal?: AbortSignal
): Promise<TablebaseResponse | null> {
  if (countPieces(fen) > 7) {
    return null;
  }

  const url = `https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!res.ok) {
    if (res.status === 429) {
      throw new Error('Tablebase rate limit reached. Please pause briefly and retry.');
    }
    throw new Error(`Tablebase API error (${res.status})`);
  }

  return (await res.json()) as TablebaseResponse;
}

/**
 * Compares the user's pre-move WDL against the inverted post-move opponent WDL
 * to generate instant accuracy/blunder feedback.
 */
export function evaluateUserMove(
  prevEval: TablebaseResponse,
  postEval: TablebaseResponse,
  playedUci: string
): MoveFeedback {
  const beforeWDL = normalizeCategory(prevEval.category);
  const afterWDL = invertWDL(normalizeCategory(postEval.category));
  const bestMove = prevEval.moves[0];

  const dtzNote =
    postEval.dtz !== null ? ` (DTZ ${Math.abs(postEval.dtz)})` : '';

  if (beforeWDL === 'win' && afterWDL === 'draw') {
    return {
      severity: 'blunder',
      beforeWDL,
      afterWDL,
      title: 'Blunder: Turned a Win into a Draw!',
      detail: bestMove
        ? `Tablebase best was ${bestMove.san} to preserve the win.`
        : 'Another move preserved the win.',
      playedUci,
      bestMoveSan: bestMove?.san,
      bestMoveUci: bestMove?.uci,
    };
  }

  if (beforeWDL === 'win' && afterWDL === 'loss') {
    return {
      severity: 'blunder',
      beforeWDL,
      afterWDL,
      title: 'Blunder: Turned a Win into a Loss!',
      detail: bestMove
        ? `Tablebase best was ${bestMove.san} to stay winning.`
        : 'This move loses the game immediately.',
      playedUci,
      bestMoveSan: bestMove?.san,
      bestMoveUci: bestMove?.uci,
    };
  }

  if (beforeWDL === 'draw' && afterWDL === 'loss') {
    return {
      severity: 'blunder',
      beforeWDL,
      afterWDL,
      title: 'Blunder: Turned a Draw into a Loss!',
      detail: bestMove
        ? `Tablebase best was ${bestMove.san} to hold the draw.`
        : 'That move allows the opponent to win.',
      playedUci,
      bestMoveSan: bestMove?.san,
      bestMoveUci: bestMove?.uci,
    };
  }

  if (beforeWDL === 'win' && afterWDL === 'win') {
    return {
      severity: 'good',
      beforeWDL,
      afterWDL,
      title: `Accurate! Maintaining a Winning Position${dtzNote}`,
      detail:
        bestMove && bestMove.uci === playedUci
          ? 'Exact Tablebase top choice!'
          : bestMove
            ? `Still winning. Fastest conversion was ${bestMove.san}.`
            : 'Keep converting accurately.',
      playedUci,
      bestMoveSan: bestMove?.san,
      bestMoveUci: bestMove?.uci,
    };
  }

  if (beforeWDL === 'draw' && afterWDL === 'draw') {
    return {
      severity: 'good',
      beforeWDL,
      afterWDL,
      title: 'Accurate! Holding the Draw',
      detail:
        bestMove && bestMove.uci === playedUci
          ? 'Exact Tablebase top defensive move!'
          : 'You kept the theoretical draw intact.',
      playedUci,
      bestMoveSan: bestMove?.san,
      bestMoveUci: bestMove?.uci,
    };
  }

  if (beforeWDL === 'loss' && afterWDL === 'draw') {
    return {
      severity: 'good',
      beforeWDL,
      afterWDL,
      title: 'Resourceful! Saved a Draw',
      detail: 'Nice practical resistance.',
      playedUci,
      bestMoveSan: bestMove?.san,
      bestMoveUci: bestMove?.uci,
    };
  }

  return {
    severity: 'neutral',
    beforeWDL,
    afterWDL,
    title: `Position remains ${formatWDL(afterWDL).toLowerCase()}${dtzNote}`,
    detail: bestMove
      ? `Most stubborn move was ${bestMove.san}.`
      : 'Keep fighting to test the defense.',
    playedUci,
    bestMoveSan: bestMove?.san,
    bestMoveUci: bestMove?.uci,
  };
}
