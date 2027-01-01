export interface ChessComProfile {
  username: string;
  name?: string;
  title?: string;
  avatar?: string;
  url: string;
  followers?: number;
  country?: string;
  is_streamer?: boolean;
  league?: string;
  last_online?: number;
}

export interface ChessComRatingBlock {
  last?: { rating: number; date: number; rd: number };
  best?: { rating: number; date: number; game?: string };
  record?: { win: number; loss: number; draw: number };
}

export interface ChessComStats {
  chess_blitz?: ChessComRatingBlock;
  chess_rapid?: ChessComRatingBlock;
  chess_bullet?: ChessComRatingBlock;
  chess_daily?: ChessComRatingBlock;
  fide?: number;
  tactics?: { highest?: { rating: number } };
}

export interface ChessComGamePlayer {
  rating: number;
  result: string;
  username: string;
  uuid?: string;
}

export interface ChessComGame {
  url: string;
  pgn?: string;
  time_control?: string;
  end_time: number;
  rated?: boolean;
  time_class: string;
  rules: string;
  fen?: string;
  eco?: string;
  accuracies?: { white?: number; black?: number };
  white: ChessComGamePlayer;
  black: ChessComGamePlayer;
}

export interface FeaturedGMProfile {
  username: string;
  label: string;
  title: string;
}

export const FEATURED_GM_PROFILES: FeaturedGMProfile[] = [
  { username: 'hikaru', label: 'Hikaru', title: 'GM' },
  { username: 'magnuscarlsen', label: 'MagnusCarlsen', title: 'GM' },
  { username: 'fabianocaruana', label: 'FabianoCaruana', title: 'GM' },
  { username: 'firouzja2003', label: 'Firouzja2003', title: 'GM' },
  { username: 'nihalsarin', label: 'NihalSarin', title: 'GM' },
];

const USERNAME_RE = /^[a-z0-9_-]{1,50}$/;
const CACHE_STORAGE_KEY = 'chesspatterns:chesscom-cache:v1';
const MAX_CACHE_ENTRIES = 60;

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();
let storageHydrated = false;
let cooldownUntilMs = 0;

export class ChessComRateLimitError extends Error {
  readonly retryAfterSeconds: number;
  readonly cooldownUntil: number;

  constructor(retryAfterSeconds: number, cooldownUntil: number) {
    super(`Chess.com API rate limit reached — cooling down for ${retryAfterSeconds}s.`);
    this.name = 'ChessComRateLimitError';
    this.retryAfterSeconds = retryAfterSeconds;
    this.cooldownUntil = cooldownUntil;
  }
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return USERNAME_RE.test(normalizeUsername(username));
}

export function getChessComCooldownRemaining(): number {
  const remaining = cooldownUntilMs - Date.now();
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}

function hydrateCache() {
  if (storageHydrated || typeof window === 'undefined') return;
  storageHydrated = true;
  try {
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CacheEntry<unknown>>;
    const now = Date.now();
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.expiresAt === 'number' && v.expiresAt > now) {
        memoryCache.set(k, v);
      }
    }
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

function persistCache() {
  if (typeof window === 'undefined') return;
  try {
    const now = Date.now();
    const valid = Array.from(memoryCache.entries()).filter(([, v]) => v.expiresAt > now);
    const trimmed =
      valid.length > MAX_CACHE_ENTRIES ? valid.slice(valid.length - MAX_CACHE_ENTRIES) : valid;
    const obj: Record<string, CacheEntry<unknown>> = {};
    for (const [k, v] of trimmed) {
      obj[k] = v;
    }
    window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore quota exceeded errors
  }
}

async function fetchJsonCached<T>(
  url: string,
  ttlMs: number,
  signal?: AbortSignal,
  notFoundMessage = 'Player not found on Chess.com.',
  persist = true
): Promise<T> {
  hydrateCache();

  const cached = memoryCache.get(url);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data as T;
  }

  const cooldownLeft = getChessComCooldownRemaining();
  if (cooldownLeft > 0) {
    throw new ChessComRateLimitError(cooldownLeft, cooldownUntilMs);
  }

  const existing = inFlight.get(url);
  if (existing) {
    return existing as Promise<T>;
  }

  const promise = (async () => {
    try {
      // Plain GET without custom headers avoids unnecessary CORS preflights
      const res = await fetch(url, { method: 'GET', signal });

      if (!res.ok) {
        if (res.status === 404) {
          throw new Error(notFoundMessage);
        }
        if (res.status === 429) {
          const retryHeader = res.headers.get('Retry-After');
          const parsed = retryHeader ? Number(retryHeader) : NaN;
          const retrySeconds =
            Number.isFinite(parsed) && parsed > 0
              ? Math.max(5, Math.min(60, Math.ceil(parsed)))
              : 20;
          cooldownUntilMs = Date.now() + retrySeconds * 1000;
          throw new ChessComRateLimitError(retrySeconds, cooldownUntilMs);
        }
        throw new Error(`Chess.com API error (HTTP ${res.status}).`);
      }

      const data = (await res.json()) as T;
      memoryCache.set(url, { data, expiresAt: Date.now() + ttlMs });
      if (persist) {
        persistCache();
      }
      return data;
    } finally {
      inFlight.delete(url);
    }
  })();

  inFlight.set(url, promise);
  return promise;
}

const TEN_MIN = 10 * 60 * 1000;
const FIVE_MIN = 5 * 60 * 1000;
const TWELVE_HOURS = 12 * 60 * 60 * 1000;

function requireValidUsername(raw: string): string {
  const username = normalizeUsername(raw);
  if (!USERNAME_RE.test(username)) {
    throw new Error('Enter a valid Chess.com username (letters, digits, hyphens, or underscores).');
  }
  return username;
}

export async function fetchPlayerProfile(
  rawUsername: string,
  signal?: AbortSignal
): Promise<ChessComProfile> {
  const username = requireValidUsername(rawUsername);
  return fetchJsonCached<ChessComProfile>(
    `https://api.chess.com/pub/player/${username}`,
    TEN_MIN,
    signal,
    `Player "${username}" was not found on Chess.com.`
  );
}

export async function fetchPlayerStats(
  rawUsername: string,
  signal?: AbortSignal
): Promise<ChessComStats> {
  const username = requireValidUsername(rawUsername);
  return fetchJsonCached<ChessComStats>(
    `https://api.chess.com/pub/player/${username}/stats`,
    TEN_MIN,
    signal,
    `Stats not found for "${username}".`
  );
}

export async function fetchPlayerArchives(
  rawUsername: string,
  signal?: AbortSignal
): Promise<string[]> {
  const username = requireValidUsername(rawUsername);
  const res = await fetchJsonCached<{ archives?: string[] }>(
    `https://api.chess.com/pub/player/${username}/games/archives`,
    TEN_MIN,
    signal,
    `No game archives found for "${username}".`
  );
  return Array.isArray(res.archives) ? res.archives : [];
}

export async function fetchPlayerGamesByMonth(
  rawUsername: string,
  year: number,
  month: number,
  signal?: AbortSignal
): Promise<ChessComGame[]> {
  const username = requireValidUsername(rawUsername);
  const mm = String(month).padStart(2, '0');
  const now = new Date();
  const isCurrentMonth = now.getUTCFullYear() === year && now.getUTCMonth() + 1 === month;
  const ttl = isCurrentMonth ? FIVE_MIN : TWELVE_HOURS;

  const res = await fetchJsonCached<{ games?: ChessComGame[] }>(
    `https://api.chess.com/pub/player/${username}/games/${year}/${mm}`,
    ttl,
    signal,
    `No games found for ${year}-${mm}.`,
    false
  );
  return Array.isArray(res.games) ? res.games : [];
}

export async function fetchArchivesBatch(
  rawUsername: string,
  archiveUrls: string[],
  options?: {
    concurrency?: number;
    signal?: AbortSignal;
    onProgress?: (completed: number, total: number, gamesSoFar: number) => void;
  }
): Promise<{
  games: ChessComGame[];
  fetchedMonths: number;
  rateLimited: boolean;
  retryAfterSeconds: number;
}> {
  const username = requireValidUsername(rawUsername);
  const concurrency = Math.max(1, Math.min(6, options?.concurrency ?? 3));
  const signal = options?.signal;
  const total = archiveUrls.length;
  const byUrl = new Map<string, ChessComGame>();
  let completed = 0;
  let rateLimited = false;
  let retryAfterSeconds = 0;

  for (let i = 0; i < total; i += concurrency) {
    if (signal?.aborted) break;
    const wave = archiveUrls.slice(i, i + concurrency);
    const results = await Promise.allSettled(
      wave.map(async (url) => {
        const parsed = parseArchiveYearMonth(url);
        if (!parsed) return [];
        return fetchPlayerGamesByMonth(username, parsed.year, parsed.month, signal);
      })
    );

    for (const r of results) {
      if (r.status === 'fulfilled') {
        completed += 1;
        for (const g of r.value) {
          if (g.url && !byUrl.has(g.url)) {
            byUrl.set(g.url, g);
          }
        }
      } else if (r.reason instanceof ChessComRateLimitError) {
        rateLimited = true;
        retryAfterSeconds = Math.max(retryAfterSeconds, r.reason.retryAfterSeconds);
      } else {
        completed += 1;
      }
    }

    options?.onProgress?.(completed, total, byUrl.size);
    if (rateLimited) break;
  }

  return {
    games: Array.from(byUrl.values()),
    fetchedMonths: completed,
    rateLimited,
    retryAfterSeconds,
  };
}

export function parseArchiveYearMonth(archiveUrl: string): { year: number; month: number; label: string } | null {
  const m = archiveUrl.match(/\/games\/(\d{4})\/(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return null;
  const monthName = new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en-US', {
    month: 'short',
    timeZone: 'UTC',
  });
  return { year, month, label: `${monthName} ${year}` };
}
