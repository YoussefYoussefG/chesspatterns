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

const STORAGE_KEY = 'chesspatterns:tb-cache:v1';
const MAX_CACHE_ENTRIES = 200;

const memoryCache = new Map<string, TablebaseResponse>();
const inFlight = new Map<string, Promise<TablebaseResponse | null>>();
let storageLoaded = false;
let cooldownUntilMs = 0;

export class TablebaseRateLimitError extends Error {
  readonly retryAfterSeconds: number;
  readonly cooldownUntil: number;

  constructor(retryAfterSeconds: number, cooldownUntil: number) {
    super(
      `Lichess Tablebase rate limit reached — cooling down for ${retryAfterSeconds}s.`
    );
    this.name = 'TablebaseRateLimitError';
    this.retryAfterSeconds = retryAfterSeconds;
    this.cooldownUntil = cooldownUntil;
  }
}

/**
 * Uses the first 4 FEN fields (placement, active color, castling, en passant)
 * so repeated positions with different move counters hit the cache reliably.
 */
export function getPositionCacheKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

function hydrateFromStorage() {
  if (storageLoaded || typeof window === 'undefined') return;
  storageLoaded = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, TablebaseResponse>;
    for (const [key, value] of Object.entries(parsed)) {
      if (value && typeof value.category === 'string') {
        memoryCache.set(key, value);
      }
    }
  } catch {
    // Ignore corrupted storage or private-mode access errors
  }
}

function persistToStorage() {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(memoryCache.entries());
    const trimmed =
      entries.length > MAX_CACHE_ENTRIES
        ? entries.slice(entries.length - MAX_CACHE_ENTRIES)
        : entries;
    const obj: Record<string, TablebaseResponse> = {};
    for (const [k, v] of trimmed) {
      obj[k] = v;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore quota exceeded / private-mode storage failures
  }
}

export function getTablebaseCooldownRemaining(): number {
  const remainingMs = cooldownUntilMs - Date.now();
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

/**
 * Synchronously checks in-memory and localStorage cache for a position.
 */
export function getCachedTablebase(fen: string): TablebaseResponse | null {
  hydrateFromStorage();
  const key = getPositionCacheKey(fen);
  const hit = memoryCache.get(key);
  if (!hit) return null;
  // Refresh insertion order for lightweight LRU behavior
  memoryCache.delete(key);
  memoryCache.set(key, hit);
  return hit;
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
 * Fetches optimal Tablebase evaluation STRICTLY client-side from the Lichess
 * public API for positions with <= 7 pieces. Uses two-tier cache (in-memory +
 * localStorage), in-flight request deduplication, and HTTP 429 cooldown safety.
 */
export async function fetchTablebase(
  fen: string,
  signal?: AbortSignal
): Promise<TablebaseResponse | null> {
  if (countPieces(fen) > 7) {
    return null;
  }

  const cached = getCachedTablebase(fen);
  if (cached) {
    return cached;
  }

  const cooldownLeft = getTablebaseCooldownRemaining();
  if (cooldownLeft > 0) {
    throw new TablebaseRateLimitError(cooldownLeft, cooldownUntilMs);
  }

  const key = getPositionCacheKey(fen);
  const existing = inFlight.get(key);
  if (existing) {
    return existing;
  }

  const url = `https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen)}`;

  const request = (async () => {
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      });

      if (!res.ok) {
        if (res.status === 429) {
          const retryHeader = res.headers.get('Retry-After');
          const parsedRetry = retryHeader ? Number(retryHeader) : NaN;
          const retrySeconds =
            Number.isFinite(parsedRetry) && parsedRetry > 0
              ? Math.max(5, Math.min(60, Math.ceil(parsedRetry)))
              : 15;
          cooldownUntilMs = Date.now() + retrySeconds * 1000;
          throw new TablebaseRateLimitError(retrySeconds, cooldownUntilMs);
        }
        throw new Error(`Tablebase API error (${res.status})`);
      }

      const data = (await res.json()) as TablebaseResponse;
      memoryCache.set(key, data);
      if (memoryCache.size > MAX_CACHE_ENTRIES) {
        const oldestKey = memoryCache.keys().next().value;
        if (oldestKey) memoryCache.delete(oldestKey);
      }
      persistToStorage();
      return data;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, request);
  return request;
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
