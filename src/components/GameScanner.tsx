'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { Key } from '@lichess-org/chessground/types';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
  Eye,
  EyeOff,
  FlipVertical2,
  Loader2,
  Radar,
  Search,
  Sparkles,
  Swords,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { ChessBoard } from '@/components/ChessBoard';
import { ChessAiCoachPanel } from '@/components/ChessAiCoachPanel';
import { EvalBar } from '@/components/EvalBar';
import { PAWN_STRUCTURES } from '@/data/pawnStructures';
import {
  ChessComRateLimitError,
  FEATURED_GM_PROFILES,
  fetchArchivesBatch,
  fetchPlayerArchives,
  fetchPlayerGamesByMonth,
  fetchPlayerProfile,
  fetchPlayerStats,
  getChessComCooldownRemaining,
  normalizeUsername,
  parseArchiveYearMonth,
  type ChessComGame,
  type ChessComProfile,
  type ChessComStats,
} from '@/lib/chesscom';
import {
  aggregateStructureDNA,
  analyzeGamesBatchAsync,
  type AnalyzedGame,
  type StructureDNAStat,
} from '@/lib/gameAnalyzer';
import type { BoardArrow, BoardOrientation, CustomEndgamePayload } from '@/types/chess';
import type { TrainingModule } from '@/types/training';

const SF_STORAGE_KEY = 'chesspatterns:sf-bar';
const SCANNER_USER_KEY = 'chesspatterns:scanner-last-user';
const ALL_ARCHIVES = '__all__';
const BATCH_MONTHS = 36;
const AUTO_ALL_THRESHOLD = 24;
const MAX_ANALYZED_PER_VIEW = 200;

interface ReplayFrame {
  fen: string;
  lastMove?: [Key, Key];
  san?: string;
}

function buildReplayFrames(moves: string[]): ReplayFrame[] {
  const c = new Chess();
  const list: ReplayFrame[] = [{ fen: c.fen() }];
  for (const san of moves) {
    try {
      const m = c.move(san);
      if (!m) break;
      list.push({
        fen: c.fen(),
        lastMove: [m.from as Key, m.to as Key],
        san: m.san,
      });
    } catch {
      break;
    }
  }
  return list;
}

interface GameScannerProps {
  onOpenStructure: (slug: string) => void;
  onStartDrill: (module: TrainingModule, slug: string) => void;
  onPracticeEndgame: (payload: CustomEndgamePayload) => void;
}

export function GameScanner({
  onOpenStructure,
  onStartDrill,
  onPracticeEndgame,
}: GameScannerProps) {
  const [usernameInput, setUsernameInput] = useState('');
  const [activeUsername, setActiveUsername] = useState('');
  const [profile, setProfile] = useState<ChessComProfile | null>(null);
  const [stats, setStats] = useState<ChessComStats | null>(null);
  const [archives, setArchives] = useState<string[]>([]);
  const [selectedArchive, setSelectedArchive] = useState('');
  const [rawGamesState, setRawGamesState] = useState<ChessComGame[]>([]);
  const [scannedMonthsCount, setScannedMonthsCount] = useState(0);
  const [totalMatchingRaw, setTotalMatchingRaw] = useState(0);
  const [scanProgress, setScanProgress] = useState('');
  const [analyzedGames, setAnalyzedGames] = useState<AnalyzedGame[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingGames, setLoadingGames] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  // Filters
  const [timeClassFilter, setTimeClassFilter] = useState<'all' | 'blitz' | 'rapid' | 'bullet' | 'daily'>('all');
  const [gameTagFilter, setGameTagFilter] = useState<'all' | 'structure' | 'endgame'>('all');
  const [structureFilterId, setStructureFilterId] = useState<string | null>(null);

  // Selected game & replay state
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [cursor, setCursor] = useState(0);
  const [orientation, setOrientation] = useState<BoardOrientation>('white');
  const [skeletonMode, setSkeletonMode] = useState(false);
  const [showBreaksOverlay, setShowBreaksOverlay] = useState(true);
  const [coachPreviewArrow, setCoachPreviewArrow] = useState<[Key, Key] | null>(null);
  const [rightTab, setRightTab] = useState<'dna' | 'coach'>('dna');

  // Stockfish Evaluation Bar toggle (persisted)
  const [showEvalBar, setShowEvalBar] = useState(true);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SF_STORAGE_KEY);
      if (saved === '0') setShowEvalBar(false);
    } catch {
      // ignore
    }
  }, []);

  const handleToggleEvalBar = useCallback(() => {
    setShowEvalBar((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SF_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Cooldown countdown
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      const rem = getChessComCooldownRemaining();
      setCooldownSeconds(rem);
      if (rem <= 0) setError(null);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const abortRef = useRef<AbortController | null>(null);

  const analyzeAbortRef = useRef<AbortController | null>(null);

  const runAnalysis = useCallback(
    async (
      username: string,
      games: ChessComGame[],
      tc: 'all' | 'blitz' | 'rapid' | 'bullet' | 'daily',
      externalSignal?: AbortSignal
    ): Promise<number> => {
      if (analyzeAbortRef.current) analyzeAbortRef.current.abort();
      const localCtrl = new AbortController();
      analyzeAbortRef.current = localCtrl;
      const signal = externalSignal ?? localCtrl.signal;

      setLoadingGames(true);
      try {
        const { analyzed, totalMatchingRaw: rawCount } = await analyzeGamesBatchAsync(
          games,
          username,
          {
            maxGames: MAX_ANALYZED_PER_VIEW,
            timeClass: tc,
            signal,
            onProgress: (processed, total) => {
              if (!signal.aborted && total > 20) {
                setScanProgress(`Analyzing ${processed}/${total} games...`);
              }
            },
          }
        );
        if (signal.aborted) return 0;

        setTotalMatchingRaw(rawCount);
        setAnalyzedGames(analyzed);
        setStructureFilterId(null);
        setGameTagFilter('all');
        if (analyzed.length > 0) {
          const first = analyzed.find((g) => g.structure) ?? analyzed[0];
          setSelectedGameId(first.id);
          setOrientation(first.userColor === 'w' ? 'white' : 'black');
          setCursor(first.structure?.ply ?? Math.min(20, first.moves.length));
        } else {
          setSelectedGameId(null);
          setCursor(0);
        }
        return analyzed.length;
      } finally {
        if (!signal.aborted) {
          setLoadingGames(false);
          setScanProgress('');
        }
      }
    },
    []
  );

  const loadMonthGames = useCallback(
    async (
      username: string,
      archiveUrl: string,
      tc: 'all' | 'blitz' | 'rapid' | 'bullet' | 'daily',
      signal?: AbortSignal
    ): Promise<number> => {
      const parsed = parseArchiveYearMonth(archiveUrl);
      if (!parsed) return 0;
      setLoadingGames(true);
      setError(null);
      setScanProgress(`Loading ${parsed.label}...`);
      try {
        const rawGames = await fetchPlayerGamesByMonth(username, parsed.year, parsed.month, signal);
        if (signal?.aborted) return 0;
        const standardGames = rawGames.filter((g) => g.rules === 'chess' && Boolean(g.pgn));
        setRawGamesState(standardGames);
        setScannedMonthsCount(1);
        return await runAnalysis(username, standardGames, tc, signal);
      } catch (err) {
        if (signal?.aborted) return 0;
        if (err instanceof ChessComRateLimitError) {
          setCooldownSeconds(err.retryAfterSeconds);
        }
        setError(err instanceof Error ? err.message : 'Unable to load games.');
        setRawGamesState([]);
        setAnalyzedGames([]);
        setTotalMatchingRaw(0);
        setLoadingGames(false);
        setScanProgress('');
        return 0;
      }
    },
    [runAnalysis]
  );

  const loadAllTimeBatch = useCallback(
    async (
      username: string,
      allArchiveUrls: string[],
      startIdx: number,
      existingGames: ChessComGame[],
      tc: 'all' | 'blitz' | 'rapid' | 'bullet' | 'daily',
      signal?: AbortSignal
    ) => {
      const slice = allArchiveUrls.slice(startIdx, startIdx + BATCH_MONTHS);
      if (slice.length === 0) return;
      setLoadingGames(true);
      setError(null);
      setScanProgress(
        startIdx === 0
          ? `Scanning ${slice.length} archive months...`
          : `Loading ${slice.length} older months...`
      );
      try {
        const batch = await fetchArchivesBatch(username, slice, {
          concurrency: 3,
          signal,
          onProgress: (completed, total, gamesSoFar) => {
            if (!signal?.aborted) {
              setScanProgress(
                `Scanning archive ${startIdx + completed}/${allArchiveUrls.length} (${existingGames.length + gamesSoFar} games)...`
              );
            }
          },
        });
        if (signal?.aborted) return;

        // Deduplicate merged games by URL
        const byUrl = new Map<string, ChessComGame>();
        for (const g of existingGames) {
          if (g.url && g.rules === 'chess' && g.pgn) byUrl.set(g.url, g);
        }
        for (const g of batch.games) {
          if (g.url && g.rules === 'chess' && g.pgn) byUrl.set(g.url, g);
        }
        const merged = Array.from(byUrl.values());
        setRawGamesState(merged);
        setScannedMonthsCount(Math.min(allArchiveUrls.length, startIdx + batch.fetchedMonths));

        if (batch.rateLimited) {
          setCooldownSeconds(batch.retryAfterSeconds);
          setError(
            `Chess.com rate limit reached after ${startIdx + batch.fetchedMonths} months — showing ${merged.length} games loaded so far.`
          );
        }

        await runAnalysis(username, merged, tc, signal);
      } catch (err) {
        if (signal?.aborted) return;
        if (err instanceof ChessComRateLimitError) {
          setCooldownSeconds(err.retryAfterSeconds);
        }
        setError(err instanceof Error ? err.message : 'Unable to scan archive history.');
        setLoadingGames(false);
        setScanProgress('');
      }
    },
    [runAnalysis]
  );

  const scanPlayer = useCallback(
    async (rawUsername: string) => {
      const clean = normalizeUsername(rawUsername);
      if (!clean) {
        setError('Enter a Chess.com username or pick a featured Grandmaster.');
        return;
      }

      if (abortRef.current) abortRef.current.abort();
      if (analyzeAbortRef.current) analyzeAbortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setUsernameInput(rawUsername.trim());
      setActiveUsername(clean);
      setLoading(true);
      setError(null);
      setProfile(null);
      setStats(null);
      setArchives([]);
      setSelectedArchive('');
      setRawGamesState([]);
      setScannedMonthsCount(0);
      setTotalMatchingRaw(0);
      setScanProgress('');
      setTimeClassFilter('all');
      setAnalyzedGames([]);
      setSelectedGameId(null);

      try {
        window.sessionStorage.setItem(SCANNER_USER_KEY, clean);
        const nextUrl = `/scanner?user=${encodeURIComponent(clean)}`;
        if (window.location.pathname + window.location.search !== nextUrl) {
          window.history.replaceState(null, '', nextUrl);
        }
      } catch {
        // ignore
      }

      try {
        const [prof, st, arch] = await Promise.all([
          fetchPlayerProfile(clean, controller.signal),
          fetchPlayerStats(clean, controller.signal).catch(() => null),
          fetchPlayerArchives(clean, controller.signal),
        ]);
        if (controller.signal.aborted) return;

        setProfile(prof);
        setStats(st);
        const allArchives = [...arch].reverse();
        setArchives(allArchives);
        setLoading(false);

        if (allArchives.length === 0) {
          setError('No game archives found for this player.');
        } else if (allArchives.length <= AUTO_ALL_THRESHOLD) {
          // Small/medium account: automatically scan ALL archives so older Blitz/Rapid games show up immediately
          setSelectedArchive(ALL_ARCHIVES);
          await loadAllTimeBatch(clean, allArchives, 0, [], 'all', controller.signal);
        } else {
          // Veteran/GM account: load newest active month immediately; user can click All Time anytime
          setSelectedArchive(allArchives[0]);
          const count = await loadMonthGames(clean, allArchives[0], 'all', controller.signal);
          if (count === 0 && allArchives.length > 1 && !controller.signal.aborted) {
            setSelectedArchive(allArchives[1]);
            await loadMonthGames(clean, allArchives[1], 'all', controller.signal);
          }
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof ChessComRateLimitError) {
          setCooldownSeconds(err.retryAfterSeconds);
        }
        setError(err instanceof Error ? err.message : 'Unable to scan Chess.com profile.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [loadAllTimeBatch, loadMonthGames]
  );

  // Auto-load from ?user= query param or last scanned username in sessionStorage
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const qUser = params.get('user');
      const saved = window.sessionStorage.getItem(SCANNER_USER_KEY);
      const target = qUser || saved;
      if (target) {
        void scanPlayer(target);
      }
    } catch {
      // ignore
    }
    return () => {
      if (abortRef.current) abortRef.current.abort();
      if (analyzeAbortRef.current) analyzeAbortRef.current.abort();
    };
  }, [scanPlayer]);

  const rawTimeClassCounts = useMemo(() => {
    const counts = { all: 0, blitz: 0, rapid: 0, bullet: 0, daily: 0 };
    for (const g of rawGamesState) {
      if (g.rules !== 'chess' || !g.pgn) continue;
      counts.all += 1;
      if (g.time_class === 'blitz') counts.blitz += 1;
      else if (g.time_class === 'rapid') counts.rapid += 1;
      else if (g.time_class === 'bullet') counts.bullet += 1;
      else if (g.time_class === 'daily') counts.daily += 1;
    }
    return counts;
  }, [rawGamesState]);

  const timeFilteredGames = analyzedGames;

  const dna = useMemo(() => aggregateStructureDNA(timeFilteredGames), [timeFilteredGames]);

  const visibleGames = useMemo(() => {
    return timeFilteredGames.filter((g) => {
      if (structureFilterId && g.structure?.structureId !== structureFilterId) return false;
      if (gameTagFilter === 'structure' && !g.structure) return false;
      if (gameTagFilter === 'endgame' && !g.endgame) return false;
      return true;
    });
  }, [timeFilteredGames, structureFilterId, gameTagFilter]);

  const activeGame = useMemo(
    () =>
      analyzedGames.find((g) => g.id === selectedGameId) ??
      visibleGames[0] ??
      null,
    [analyzedGames, visibleGames, selectedGameId]
  );

  const replayFrames = useMemo(
    () => (activeGame ? buildReplayFrames(activeGame.moves) : [{ fen: new Chess().fen() }]),
    [activeGame]
  );

  const clampedCursor = Math.max(0, Math.min(replayFrames.length - 1, cursor));
  const currentFrame = replayFrames[clampedCursor] ?? replayFrames[0];

  const activeStructureDef = useMemo(() => {
    if (!activeGame?.structure) return null;
    return PAWN_STRUCTURES.find((s) => s.id === activeGame.structure?.structureId) ?? null;
  }, [activeGame]);

  const breakArrows: BoardArrow[] = useMemo(() => {
    const list: BoardArrow[] = [];
    if (
      showBreaksOverlay &&
      activeStructureDef &&
      activeGame?.structure &&
      (skeletonMode || Math.abs(clampedCursor - activeGame.structure.ply) <= 4)
    ) {
      list.push(...activeStructureDef.pawnBreaks.white, ...activeStructureDef.pawnBreaks.black);
    }
    if (coachPreviewArrow) {
      list.push({
        orig: coachPreviewArrow[0],
        dest: coachPreviewArrow[1],
        brush: 'keyLine',
      });
    }
    return list;
  }, [showBreaksOverlay, activeStructureDef, activeGame, skeletonMode, clampedCursor, coachPreviewArrow]);

  const canStepBack = clampedCursor > 0;
  const canStepForward = clampedCursor < replayFrames.length - 1;

  const goStart = useCallback(() => setCursor(0), []);
  const goBack = useCallback(() => setCursor((c) => Math.max(0, c - 1)), []);
  const goForward = useCallback(
    () => setCursor((c) => Math.min(replayFrames.length - 1, c + 1)),
    [replayFrames.length]
  );
  const goEnd = useCallback(
    () => setCursor(replayFrames.length - 1),
    [replayFrames.length]
  );

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goBack();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goForward();
      } else if (e.key === 'Home') {
        e.preventDefault();
        goStart();
      } else if (e.key === 'End') {
        e.preventDefault();
        goEnd();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goBack, goForward, goStart, goEnd]);

  const handleSelectGame = useCallback((game: AnalyzedGame) => {
    setSelectedGameId(game.id);
    setOrientation(game.userColor === 'w' ? 'white' : 'black');
    setCursor(game.structure?.ply ?? Math.min(20, game.moves.length));
  }, []);

  const handlePracticeCurrentEndgame = useCallback(() => {
    if (!activeGame?.endgame) return;
    const eg = activeGame.endgame;
    const turnInFen = eg.fen.split(/\s+/)[1] === 'b' ? 'b' : 'w';
    onPracticeEndgame({
      fen: eg.fen,
      userColor: turnInFen,
      title: `vs ${activeGame.opponent} (${activeGame.opponentRating})`,
      subtitle: `${eg.label} · Move ${Math.ceil(eg.ply / 2)} · ${eg.pieceCount} pcs`,
      gameUrl: activeGame.url,
    });
  }, [activeGame, onPracticeEndgame]);

  const handleArchiveChange = useCallback(
    (nextUrl: string) => {
      setSelectedArchive(nextUrl);
      if (!activeUsername) return;
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (nextUrl === ALL_ARCHIVES) {
        void loadAllTimeBatch(activeUsername, archives, 0, [], timeClassFilter, controller.signal);
      } else {
        void loadMonthGames(activeUsername, nextUrl, timeClassFilter, controller.signal);
      }
    },
    [activeUsername, archives, loadAllTimeBatch, loadMonthGames, timeClassFilter]
  );

  const handleLoadOlderMonths = useCallback(() => {
    if (!activeUsername || scannedMonthsCount >= archives.length) return;
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setSelectedArchive(ALL_ARCHIVES);
    void loadAllTimeBatch(
      activeUsername,
      archives,
      scannedMonthsCount,
      rawGamesState,
      timeClassFilter,
      controller.signal
    );
  }, [activeUsername, archives, loadAllTimeBatch, rawGamesState, scannedMonthsCount, timeClassFilter]);

  const handleTimeClassChange = useCallback(
    (tc: 'all' | 'blitz' | 'rapid' | 'bullet' | 'daily') => {
      setTimeClassFilter(tc);
      if (!activeUsername || rawGamesState.length === 0) return;
      void runAnalysis(activeUsername, rawGamesState, tc);
    },
    [activeUsername, rawGamesState, runAnalysis]
  );

  const remainingMonthsCount = Math.max(0, archives.length - scannedMonthsCount);

  const initials = (profile?.username ?? activeUsername ?? 'CP').slice(0, 2).toUpperCase();

  return (
    <div className="space-y-4">
      {/* Top Scanner Search Bar */}
      <section className="rounded-lg border border-[#2a2622] bg-[#181614] p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#d96b38]/50 bg-[#d96b38]/15 text-[#e59268]">
              <Radar className="h-4 w-4" />
            </div>
            <div>
              <h1 className="font-serif text-lg font-medium text-[#f2ece4]">Chess.com Game Scanner</h1>
              <p className="text-xs text-[#a39a90]">
                Scan any public archive for Pawn Structure DNA &amp; extract real ≤7-piece endgames
                for Tablebase practice.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void scanPlayer(usernameInput);
            }}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto"
          >
            <div className="relative flex-1 sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#766d64]" />
              <input
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="Chess.com username..."
                className="w-full rounded-lg border border-[#2a2622] bg-[#11100f] pl-8 pr-3 py-2 text-xs text-[#f2ece4] placeholder:text-[#766d64] focus:border-[#d96b38] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading || loadingGames}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#d96b38] px-3.5 py-2 text-xs font-semibold text-[#f2ece4] hover:bg-[#e07949] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {loading || loadingGames ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Radar className="h-3.5 w-3.5" />
              )}
              Scan Games
            </button>
          </form>
        </div>

        {/* Featured GM Quick Pills + Archive/Time Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#2a2622] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#766d64] mr-1">Featured GMs:</span>
            {FEATURED_GM_PROFILES.map((gm) => {
              const isSelected = activeUsername === gm.username;
              return (
                <button
                  key={gm.username}
                  type="button"
                  onClick={() => void scanPlayer(gm.username)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#d96b38] bg-[#d96b38]/15 text-[#f2ece4]'
                      : 'border-[#2a2622] bg-white/[0.03] text-[#c8bfb4] hover:border-[#d96b38]/50 hover:text-[#f2ece4]'
                  }`}
                >
                  <span className="rounded bg-rose-500/20 px-1 text-[9px] font-bold text-rose-300">
                    {gm.title}
                  </span>
                  {gm.label}
                </button>
              );
            })}
          </div>

          {archives.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleArchiveChange(ALL_ARCHIVES)}
                disabled={loadingGames}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                  selectedArchive === ALL_ARCHIVES
                    ? 'border-[#d96b38] bg-[#d96b38]/20 text-[#f2ece4]'
                    : 'border-[#2a2622] bg-[#11100f] text-[#c8bfb4] hover:border-[#d96b38]/50 hover:text-[#f2ece4]'
                }`}
              >
                All Time
              </button>

              <select
                value={selectedArchive}
                onChange={(e) => handleArchiveChange(e.target.value)}
                aria-label="Select archive month"
                className="rounded-lg border border-[#2a2622] bg-[#11100f] px-2.5 py-1.5 text-[11px] font-medium text-[#e5ddd2] focus:border-[#d96b38] focus:outline-none cursor-pointer"
              >
                <option value={ALL_ARCHIVES}>
                  All Time ({archives.length} months)
                </option>
                {archives.map((url) => {
                  const p = parseArchiveYearMonth(url);
                  if (!p) return null;
                  return (
                    <option key={url} value={url}>
                      {p.label}
                    </option>
                  );
                })}
              </select>

              {selectedArchive === ALL_ARCHIVES && remainingMonthsCount > 0 && (
                <button
                  type="button"
                  onClick={handleLoadOlderMonths}
                  disabled={loadingGames}
                  className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  Load Older ({remainingMonthsCount} left)
                </button>
              )}

              <div className="inline-flex flex-wrap rounded-lg border border-[#2a2622] bg-[#11100f] p-0.5">
                {(['all', 'blitz', 'rapid', 'bullet', 'daily'] as const).map((tc) => {
                  const count = rawTimeClassCounts[tc];
                  return (
                    <button
                      key={tc}
                      type="button"
                      onClick={() => handleTimeClassChange(tc)}
                      className={`rounded px-2 py-1 text-[10px] font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                        timeClassFilter === tc
                          ? 'bg-[#d96b38]/20 text-[#f2ece4]'
                          : 'text-[#a39a90] hover:text-[#e5ddd2]'
                      }`}
                    >
                      {tc}
                      {rawGamesState.length > 0 ? ` (${count})` : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
            <span>
              {error}
              {cooldownSeconds > 0 ? ` (${cooldownSeconds}s left)` : ''}
            </span>
          </div>
        )}
      </section>

      {/* Empty Hero State (before first scan) */}
      {!profile && !loading && (
        <section className="rounded-lg border border-[#2a2622] bg-[#181614] p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#3b352f] bg-[#d96b38]/10 text-[#e59268]">
            <Sparkles className="h-6 w-6" />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h2 className="text-lg font-semibold text-[#f2ece4]">
              Turn Your Real Chess.com Games Into Targeted Study
            </h2>
            <p className="text-xs leading-relaxed text-[#a39a90]">
              Enter any Chess.com username above — or click a featured Grandmaster like{' '}
              <span className="text-[#e5ddd2] font-medium">Hikaru</span> or{' '}
              <span className="text-[#e5ddd2] font-medium">MagnusCarlsen</span> — to classify your
              pawn structures, spot your weakest formations, and launch extracted ≤7-piece endgames
              directly into the Lichess Tablebase Lab.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void scanPlayer('hikaru')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d96b38]/70 bg-[#d96b38]/15 px-4 py-2 text-xs font-semibold text-[#f2ece4] hover:bg-[#d96b38]/25 cursor-pointer"
            >
              Scan Hikaru&apos;s Recent Games
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void scanPlayer('magnuscarlsen')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3b352f] bg-white/5 px-4 py-2 text-xs font-semibold text-[#e5ddd2] hover:bg-white/10 cursor-pointer"
            >
              Scan MagnusCarlsen
            </button>
          </div>
        </section>
      )}

      {/* Loading Skeleton */}
      {(loading || (loadingGames && analyzedGames.length === 0)) && (
        <section className="rounded-lg border border-[#2a2622] bg-[#181614] p-10 flex flex-col items-center justify-center gap-3 text-[#c8bfb4]">
          <Loader2 className="h-6 w-6 animate-spin text-[#d96b38]" />
          <div className="text-xs font-medium">
            {loading
              ? `Fetching profile & archives for ${activeUsername}...`
              : scanProgress ||
                `Analyzing recent games for pawn structures & ≤7-piece endgames...`}
          </div>
        </section>
      )}

      {/* Scanned Dashboard */}
      {profile && !loading && (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[276px_minmax(0,1fr)_360px] gap-5 items-start">
          {/* LEFT: Player Profile + Analyzed Games List */}
          <aside className="min-w-0 space-y-4 lg:col-span-2 xl:col-span-1 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
            {/* Player Profile Card */}
            <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-3.5 space-y-3">
              <div className="flex items-center gap-3">
                {profile.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.avatar}
                    alt={profile.username}
                    className="h-11 w-11 rounded-lg object-cover border border-[#2a2622] shrink-0 bg-[#11100f]"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#3b352f] bg-[#d96b38]/15 font-mono text-sm font-bold text-[#f2ece4]">
                    {initials}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {profile.title && (
                      <span className="shrink-0 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                        {profile.title}
                      </span>
                    )}
                    <h2 className="text-sm font-semibold text-[#f2ece4] truncate">
                      {profile.username}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-[#a39a90]">
                    <span className="truncate">{profile.name || 'Chess.com Player'}</span>
                    <a
                      href={profile.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 text-sky-400 hover:text-sky-300"
                      aria-label="Open Chess.com profile"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-lg border border-[#2a2622] bg-[#11100f] p-1.5">
                  <div className="text-[10px] text-[#766d64]">Blitz</div>
                  <div className="font-mono text-xs font-bold text-amber-300">
                    {stats?.chess_blitz?.last?.rating ?? '—'}
                  </div>
                </div>
                <div className="rounded-lg border border-[#2a2622] bg-[#11100f] p-1.5">
                  <div className="text-[10px] text-[#766d64]">Rapid</div>
                  <div className="font-mono text-xs font-bold text-emerald-300">
                    {stats?.chess_rapid?.last?.rating ?? '—'}
                  </div>
                </div>
                <div className="rounded-lg border border-[#2a2622] bg-[#11100f] p-1.5">
                  <div className="text-[10px] text-[#766d64]">Bullet</div>
                  <div className="font-mono text-xs font-bold text-sky-300">
                    {stats?.chess_bullet?.last?.rating ?? '—'}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-[#a39a90] border-t border-[#2a2622] pt-2">
                <span>
                  {totalMatchingRaw > timeFilteredGames.length
                    ? `Latest ${timeFilteredGames.length} of ${totalMatchingRaw} games`
                    : `${timeFilteredGames.length} games analyzed`}
                </span>
                <span className="font-mono text-emerald-300">
                  {dna.totalWithEndgame} ≤7pc endgames
                </span>
              </div>
              {scanProgress && (
                <div className="flex items-center gap-1.5 text-[10px] text-[#e59268] font-medium">
                  <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                  <span className="truncate">{scanProgress}</span>
                </div>
              )}
            </div>

            {/* Games Feed */}
            <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#a39a90]">
                  Analyzed Games
                </h3>
                {structureFilterId && (
                  <button
                    type="button"
                    onClick={() => setStructureFilterId(null)}
                    className="text-[10px] font-medium text-[#e59268] hover:text-[#f2ece4] cursor-pointer"
                  >
                    Clear filter
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1 px-1">
                {(
                  [
                    { id: 'all', label: `All (${timeFilteredGames.length})` },
                    { id: 'structure', label: `Structures (${dna.totalWithStructure})` },
                    { id: 'endgame', label: `≤7pc (${dna.totalWithEndgame})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setGameTagFilter(tab.id)}
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                      gameTagFilter === tab.id
                        ? 'border-[#d96b38]/70 bg-[#d96b38]/15 text-[#f2ece4]'
                        : 'border-[#2a2622] bg-white/[0.02] text-[#a39a90] hover:text-[#e5ddd2]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1 max-h-[420px] xl:max-h-none overflow-y-auto pr-0.5">
                {visibleGames.length === 0 ? (
                  <div className="rounded-lg border border-[#2a2622] bg-[#11100f] p-4 text-center text-[11px] text-[#a39a90] space-y-2.5">
                    <div>
                      {loadingGames
                        ? scanProgress || 'Loading games...'
                        : timeClassFilter !== 'all'
                          ? selectedArchive !== ALL_ARCHIVES
                            ? `No ${timeClassFilter} games in this month.`
                            : remainingMonthsCount > 0
                              ? `No ${timeClassFilter} games in the ${scannedMonthsCount} scanned months.`
                              : `No ${timeClassFilter} games found in your history.`
                          : 'No games match the current filter.'}
                    </div>
                    {!loadingGames &&
                      timeClassFilter !== 'all' &&
                      (selectedArchive !== ALL_ARCHIVES ? (
                        <button
                          type="button"
                          onClick={() => handleArchiveChange(ALL_ARCHIVES)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#d96b38]/70 bg-[#d96b38]/15 px-2.5 py-1 text-[11px] font-semibold text-[#f2ece4] hover:bg-[#d96b38]/25 cursor-pointer"
                        >
                          Scan All Time History
                        </button>
                      ) : remainingMonthsCount > 0 ? (
                        <button
                          type="button"
                          onClick={handleLoadOlderMonths}
                          className="inline-flex items-center gap-1 rounded-md border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                        >
                          Load Older Months ({remainingMonthsCount} left)
                        </button>
                      ) : null)}
                  </div>
                ) : (
                  visibleGames.map((g) => {
                    const isSelected = activeGame?.id === g.id;
                    const outcomeColor =
                      g.outcome === 'win'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        : g.outcome === 'draw'
                          ? 'bg-sky-500/20 text-sky-300 border-sky-500/30'
                          : 'bg-rose-500/20 text-rose-300 border-rose-500/30';
                    const outcomeLabel = g.outcome === 'win' ? 'W' : g.outcome === 'draw' ? 'D' : 'L';
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => handleSelectGame(g)}
                        className={`w-full rounded-lg border px-2.5 py-2 text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#d96b38]/70 bg-[#d96b38]/10 text-[#f2ece4]'
                            : 'border-transparent bg-transparent text-[#c8bfb4] hover:border-[#2a2622] hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`h-2 w-2 rounded-full shrink-0 border ${
                                g.userColor === 'w'
                                  ? 'bg-slate-100 border-slate-300'
                                  : 'bg-slate-800 border-slate-500'
                              }`}
                              title={g.userColor === 'w' ? 'Played White' : 'Played Black'}
                            />
                            <span className="text-xs font-medium truncate">
                              vs {g.opponent}
                            </span>
                            <span className="text-[10px] font-mono text-[#766d64] shrink-0">
                              {g.opponentRating}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.2 text-[10px] font-mono font-bold ${outcomeColor}`}
                          >
                            {outcomeLabel}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                          <span className="text-[#766d64] capitalize">{g.timeClass}</span>
                          {g.structure && (
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.2 text-emerald-300 font-medium">
                              {g.structure.shortName} {g.structure.confidence}%
                            </span>
                          )}
                          {g.endgame && (
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.2 text-amber-300 font-medium">
                              {g.endgame.pieceCount}pc
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </aside>

          {/* CENTER: Interactive Replay Board */}
          <section className="min-w-0 flex flex-col items-center gap-3">
            <div className="w-full max-w-[540px] min-h-[68px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-lg border border-[#2a2622] bg-[#181614] px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                {activeGame ? (
                  <>
                    <div className="flex items-center gap-2 min-w-0">
                      <h2 className="text-sm sm:text-base font-semibold text-[#f2ece4] truncate">
                        {activeGame.white.username} ({activeGame.white.rating}) vs{' '}
                        {activeGame.black.username} ({activeGame.black.rating})
                      </h2>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#a39a90] truncate">
                      <span>{activeGame.date}</span>
                      <span>·</span>
                      <span className="font-mono text-[#c8bfb4]">{activeGame.eco}</span>
                      <span className="truncate">{activeGame.openingName}</span>
                    </div>
                  </>
                ) : (
                  <div className="text-sm text-[#a39a90]">Select a game to replay</div>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleEvalBar}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    showEvalBar
                      ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                      : 'border-[#3b352f] bg-white/5 text-[#c8bfb4] hover:bg-white/10'
                  }`}
                >
                  <Activity className="h-3.5 w-3.5" />
                  SF
                </button>
                <button
                  type="button"
                  onClick={() => setSkeletonMode((s) => !s)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    skeletonMode
                      ? 'border-emerald-400/60 bg-[#211e1b] text-[#f2ece4]'
                      : 'border-[#3b352f] bg-white/5 text-[#c8bfb4] hover:bg-white/10'
                  }`}
                >
                  {skeletonMode ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                  Skeleton
                </button>
              </div>
            </div>

            {/* Fixed-height Move / Jump Banner */}
            <div className="w-full max-w-[540px] h-[40px] flex items-center justify-between gap-2 rounded-lg border border-[#2a2622] bg-[#181614] px-3 text-xs overflow-hidden">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="font-mono text-[11px] font-semibold text-[#e59268] shrink-0">
                  {clampedCursor === 0
                    ? 'Start'
                    : `Move ${Math.ceil(clampedCursor / 2)}${clampedCursor % 2 === 1 ? '.' : '...'} ${currentFrame.san ?? ''}`}
                </span>
                {activeGame?.structure && (
                  <button
                    type="button"
                    onClick={() => setCursor(activeGame.structure!.ply)}
                    className="shrink-0 rounded border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                  >
                    Structure (M{Math.ceil(activeGame.structure.ply / 2)})
                  </button>
                )}
                {activeGame?.endgame && (
                  <button
                    type="button"
                    onClick={() => setCursor(activeGame.endgame!.ply)}
                    className="shrink-0 rounded border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                  >
                    Endgame (M{Math.ceil(activeGame.endgame.ply / 2)})
                  </button>
                )}
              </div>

              {activeGame?.url && (
                <a
                  href={activeGame.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
                >
                  Chess.com
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            {/* EvalBar + ChessBoard (exact zero-shift row) */}
            <div className="w-full max-w-[540px] flex items-stretch justify-center gap-2">
              <EvalBar
                fen={currentFrame.fen}
                enabled={showEvalBar}
                orientation={orientation}
              />
              <ChessBoard
                fen={currentFrame.fen}
                skeletonMode={skeletonMode}
                orientation={orientation}
                turnColor={clampedCursor % 2 === 0 ? 'white' : 'black'}
                lastMove={currentFrame.lastMove}
                arrows={breakArrows}
                viewOnly
                className="flex-1 min-w-0 max-w-[504px]"
              />
            </div>

            {/* Controls Row */}
            <div className="w-full max-w-[540px] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center rounded-lg border border-[#2a2622] bg-[#181614] p-0.5">
                  <button
                    type="button"
                    onClick={goStart}
                    disabled={!canStepBack}
                    aria-label="Go to start"
                    className="rounded-md p-1.5 text-[#c8bfb4] hover:bg-white/10 hover:text-[#f2ece4] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronsLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={goBack}
                    disabled={!canStepBack}
                    aria-label="Previous move"
                    className="rounded-md p-1.5 text-[#c8bfb4] hover:bg-white/10 hover:text-[#f2ece4] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={goForward}
                    disabled={!canStepForward}
                    aria-label="Next move"
                    className="rounded-md p-1.5 text-[#c8bfb4] hover:bg-white/10 hover:text-[#f2ece4] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={goEnd}
                    disabled={!canStepForward}
                    aria-label="Go to end"
                    className="rounded-md p-1.5 text-[#c8bfb4] hover:bg-white/10 hover:text-[#f2ece4] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronsRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2622] bg-[#181614] px-2.5 py-1.5 text-xs font-medium text-[#c8bfb4] hover:text-[#f2ece4] cursor-pointer"
                >
                  <FlipVertical2 className="h-3.5 w-3.5" />
                  Flip
                </button>

                {activeGame?.structure && (
                  <button
                    type="button"
                    onClick={() => setShowBreaksOverlay((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                      showBreaksOverlay
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-[#2a2622] bg-[#181614] text-[#a39a90] hover:text-[#f2ece4]'
                    }`}
                  >
                    <Target className="h-3.5 w-3.5" />
                    Breaks
                  </button>
                )}
              </div>

              <span className="font-mono text-[11px] text-[#766d64]">
                {clampedCursor}/{replayFrames.length - 1} plies
              </span>
            </div>

            {/* Action Launchers for Current Game */}
            {activeGame && (activeGame.endgame || activeGame.structure) && (
              <div className="w-full max-w-[540px] flex flex-wrap gap-2">
                {activeGame.endgame && (
                  <button
                    type="button"
                    onClick={handlePracticeCurrentEndgame}
                    className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/30 transition-colors cursor-pointer"
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    Practice This Endgame vs Tablebase ({activeGame.endgame.pieceCount} pcs)
                  </button>
                )}
                {activeGame.structure && (
                  <button
                    type="button"
                    onClick={() => onOpenStructure(activeGame.structure!.structureId)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 transition-colors cursor-pointer"
                  >
                    Study {activeGame.structure.shortName}
                  </button>
                )}
                {activeGame.structure && (
                  <button
                    type="button"
                    onClick={() => onStartDrill('pawns', activeGame.structure!.structureId)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors cursor-pointer"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Drill
                  </button>
                )}
              </div>
            )}
          </section>

          {/* RIGHT: Tabbed Studio Inspector */}
          <aside className="min-w-0 space-y-3">
            <div
              role="tablist"
              aria-label="Scanner inspector panels"
              className="flex border-b border-[#2a2622]"
            >
              {(
                [
                  { id: 'dna', label: 'DNA & Insights' },
                  { id: 'coach', label: 'AI Coach' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={rightTab === t.id}
                  onClick={() => setRightTab(t.id)}
                  className={`flex-1 border-b-2 px-2 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    rightTab === t.id
                      ? 'border-[#d96b38] text-[#f2ece4]'
                      : 'border-transparent text-[#a39a90] hover:text-[#f2ece4]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className={rightTab === 'coach' ? 'space-y-3' : 'hidden'}>
            {activeGame && (
              <ChessAiCoachPanel
                fen={currentFrame.fen}
                moduleLabel="Chess.com Game Scanner"
                title={`${activeGame.white.username} vs ${activeGame.black.username}`}
                openingName={activeGame.openingName}
                lastMoveSan={currentFrame.san}
                disabledReason={skeletonMode ? 'Skeleton Mode active' : undefined}
                structureContext={
                  activeStructureDef
                    ? {
                        name: activeStructureDef.name,
                        summary: activeStructureDef.summary,
                        whitePlans: activeStructureDef.keyPlans.white,
                        blackPlans: activeStructureDef.keyPlans.black,
                        breakNotes: activeStructureDef.pawnBreaks.notes,
                      }
                    : undefined
                }
                onPreviewMoveArrow={setCoachPreviewArrow}
              />
            )}
            </div>

            <div className={rightTab === 'dna' ? 'space-y-3' : 'hidden'}>
            {/* Coach Highlights */}
            {(dna.strongest || dna.weakest) && (
              <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#a39a90]">
                  <Swords className="h-3.5 w-3.5 text-amber-400" />
                  Coach Takeaways
                </div>

                {dna.strongest && (
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                        <TrendingUp className="h-3.5 w-3.5" />
                        Strongest Structure
                      </span>
                      <span className="font-mono font-bold text-emerald-200">
                        {dna.strongest.scoreRate}% score
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-[#f2ece4]">{dna.strongest.name}</div>
                    <div className="text-[11px] text-[#a39a90]">
                      {dna.strongest.games}g · {dna.strongest.wins}W / {dna.strongest.draws}D /{' '}
                      {dna.strongest.losses}L
                    </div>
                  </div>
                )}

                {dna.weakest && (
                  <div className="rounded-lg border border-rose-500/25 bg-rose-500/[0.06] p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1 font-semibold text-rose-300">
                        <TrendingDown className="h-3.5 w-3.5" />
                        Study Next (Biggest Leak)
                      </span>
                      <span className="font-mono font-bold text-rose-200">
                        {dna.weakest.scoreRate}% score
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-[#f2ece4]">{dna.weakest.name}</div>
                    <div className="text-[11px] text-[#a39a90]">
                      {dna.weakest.games}g · {dna.weakest.wins}W / {dna.weakest.draws}D /{' '}
                      {dna.weakest.losses}L
                    </div>
                    <div className="flex gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenStructure(dna.weakest!.structureId)}
                        className="flex-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                      >
                        Study in Explorer
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartDrill('pawns', dna.weakest!.structureId)}
                        className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                      >
                        Drill Now
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Full Pawn Structure DNA Breakdown */}
            <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#a39a90]">
                  <BarChart3 className="h-3.5 w-3.5 text-[#d96b38]" />
                  Pawn Structure DNA
                </div>
                <span className="text-[11px] text-[#766d64] font-mono">
                  {dna.totalWithStructure}/{timeFilteredGames.length} matched
                </span>
              </div>

              {dna.stats.length === 0 ? (
                <p className="text-xs text-[#766d64]">
                  No pawn structures matched the current filter yet. Try switching to All time
                  classes or scanning another month.
                </p>
              ) : (
                <div className="space-y-2">
                  {dna.stats.map((st: StructureDNAStat) => {
                    const active = structureFilterId === st.structureId;
                    const wPct = (st.wins / st.games) * 100;
                    const dPct = (st.draws / st.games) * 100;
                    const lPct = (st.losses / st.games) * 100;
                    return (
                      <button
                        key={st.structureId}
                        type="button"
                        onClick={() =>
                          setStructureFilterId((prev) =>
                            prev === st.structureId ? null : st.structureId
                          )
                        }
                        className={`w-full rounded-lg border p-2.5 text-left transition-all cursor-pointer ${
                          active
                            ? 'border-[#d96b38] bg-[#d96b38]/10'
                            : 'border-[#2a2622] bg-[#11100f] hover:border-[#3b352f]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#f2ece4] truncate">{st.shortName}</span>
                          <span className="shrink-0 font-mono text-[11px] text-[#c8bfb4]">
                            {st.scoreRate}% · {st.games}g
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/5 flex">
                          {st.wins > 0 && (
                            <div className="h-full bg-emerald-400" style={{ width: `${wPct}%` }} />
                          )}
                          {st.draws > 0 && (
                            <div className="h-full bg-sky-400" style={{ width: `${dPct}%` }} />
                          )}
                          {st.losses > 0 && (
                            <div className="h-full bg-rose-400" style={{ width: `${lPct}%` }} />
                          )}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-[#766d64] font-mono">
                          <span>
                            {st.wins}W / {st.draws}D / {st.losses}L
                          </span>
                          <span>avg {st.avgConfidence}% match</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
