'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { Key } from '@lichess-org/chessground/types';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cpu,
  FlipVertical2,
  Info,
  Layers,
  Lightbulb,
  Link2,
  Loader2,
  Repeat,
  RotateCcw,
  Trophy,
  Undo2,
} from 'lucide-react';
import { ChessBoard } from '@/components/ChessBoard';
import { ENDGAMES } from '@/data/endgames';
import {
  countPieces,
  getLegalDests,
  mirrorFen,
  mirrorOverlays,
} from '@/lib/fenUtils';
import {
  evaluateUserMove,
  fetchTablebase,
  formatWDL,
  getCachedTablebase,
  getTablebaseCooldownRemaining,
  normalizeCategory,
  TablebaseRateLimitError,
  type MoveFeedback,
  type NormalizedWDL,
  type TablebaseResponse,
} from '@/lib/tablebase';
import type {
  BoardArrow,
  BoardOrientation,
  EndgamePosition,
  PieceColor,
  SquareHighlight,
} from '@/types/chess';

interface MoveLogEntry {
  san: string;
  by: 'user' | 'engine';
  severity?: 'good' | 'blunder' | 'neutral';
  fenAfter: string;
  lastMove: [Key, Key];
}

interface Snapshot {
  fen: string;
  lastMove?: [Key, Key];
  log: MoveLogEntry[];
  feedback: MoveFeedback | null;
}

function groupEndgames(items: EndgamePosition[]) {
  const map = new Map<string, EndgamePosition[]>();
  for (const item of items) {
    const list = map.get(item.category);
    if (list) list.push(item);
    else map.set(item.category, [item]);
  }
  return Array.from(map.entries());
}

const OVERLAY_DOT_CLASS: Record<string, string> = {
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
  sky: 'bg-sky-400',
  violet: 'bg-violet-400',
};

const WDL_BADGE_CLASS: Record<NormalizedWDL, string> = {
  win: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  draw: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  loss: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
};

function makeDefaultEnabledMap(endgame: EndgamePosition): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const ov of endgame.overlays) {
    map[ov.id] = ov.defaultEnabled;
  }
  return map;
}

interface EndgameLabProps {
  initialSlug?: string;
  onSelectSlug?: (slug: string) => void;
}

export function EndgameLab({ initialSlug, onSelectSlug }: EndgameLabProps = {}) {
  const grouped = useMemo(() => groupEndgames(ENDGAMES), []);

  const initialEndgame = useMemo(
    () => ENDGAMES.find((e) => e.id === initialSlug) ?? ENDGAMES[0],
    [initialSlug]
  );

  const [selectedId, setSelectedId] = useState<string>(initialEndgame.id);
  const [mirrored, setMirrored] = useState(false);

  const activeEndgame = useMemo(
    () => ENDGAMES.find((e) => e.id === selectedId) ?? ENDGAMES[0],
    [selectedId]
  );

  const activeUserColor: PieceColor = useMemo(() => {
    if (!mirrored) return activeEndgame.userColor;
    return activeEndgame.userColor === 'w' ? 'b' : 'w';
  }, [activeEndgame.userColor, mirrored]);

  const startFen = useMemo(
    () => (mirrored ? mirrorFen(activeEndgame.fen) : activeEndgame.fen),
    [activeEndgame.fen, mirrored]
  );

  const activeOverlays = useMemo(
    () => (mirrored ? mirrorOverlays(activeEndgame.overlays) : activeEndgame.overlays),
    [activeEndgame.overlays, mirrored]
  );

  const [currentFen, setCurrentFen] = useState<string>(initialEndgame.fen);
  const [orientation, setOrientation] = useState<BoardOrientation>(
    initialEndgame.userColor === 'w' ? 'white' : 'black'
  );
  const [lastMove, setLastMove] = useState<[Key, Key] | undefined>(undefined);
  const [enabledOverlays, setEnabledOverlays] = useState<Record<string, boolean>>(() =>
    makeDefaultEnabledMap(initialEndgame)
  );
  const [moveLog, setMoveLog] = useState<MoveLogEntry[]>([]);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [linkCopied, setLinkCopied] = useState(false);
  const [showKeyMove, setShowKeyMove] = useState(false);

  // Tablebase state
  const [tbEval, setTbEval] = useState<TablebaseResponse | null>(null);
  const [tbLoading, setTbLoading] = useState(false);
  const [tbError, setTbError] = useState<string | null>(null);
  const [tbFromCache, setTbFromCache] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [engineThinking, setEngineThinking] = useState(false);
  const [feedback, setFeedback] = useState<MoveFeedback | null>(null);
  const [hintArrow, setHintArrow] = useState<BoardArrow | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const replyTimerRef = useRef<number | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const reqSeqRef = useRef(0);

  // Live 1s countdown for HTTP 429 cooldown
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      const remaining = getTablebaseCooldownRemaining();
      setCooldownSeconds(remaining);
      if (remaining <= 0) {
        setTbError(null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const cancelPendingAsync = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    setEngineThinking(false);
  }, []);

  const loadPositionTablebase = useCallback(async (fen: string) => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
    }

    const seq = (reqSeqRef.current += 1);

    // Serve cached positions immediately with zero debounce/spinner flicker
    const cached = getCachedTablebase(fen);
    if (cached) {
      setTbEval(cached);
      setTbFromCache(true);
      setTbError(null);
      setTbLoading(false);
      return;
    }

    setTbFromCache(false);
    setTbLoading(true);
    setTbError(null);

    debounceTimerRef.current = window.setTimeout(async () => {
      debounceTimerRef.current = null;
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const data = await fetchTablebase(fen, controller.signal);
        if (!controller.signal.aborted && reqSeqRef.current === seq) {
          setTbEval(data);
          setTbLoading(false);
        }
      } catch (err) {
        if (controller.signal.aborted || reqSeqRef.current !== seq) return;
        setTbLoading(false);
        setTbEval(null);
        if (err instanceof TablebaseRateLimitError) {
          setCooldownSeconds(err.retryAfterSeconds);
          setTbError(err.message);
        } else {
          setTbError(
            err instanceof Error ? err.message : 'Unable to reach Lichess Tablebase API.'
          );
        }
      }
    }, 150);
  }, []);

  // Reset board whenever selected endgame or mirror mode changes
  useEffect(() => {
    cancelPendingAsync();
    const initialFen = mirrored ? mirrorFen(activeEndgame.fen) : activeEndgame.fen;
    const initialColor = mirrored
      ? activeEndgame.userColor === 'w'
        ? 'b'
        : 'w'
      : activeEndgame.userColor;

    setCurrentFen(initialFen);
    setOrientation(initialColor === 'w' ? 'white' : 'black');
    setLastMove(undefined);
    setMoveLog([]);
    setHistory([]);
    setFeedback(null);
    setHintArrow(null);
    setShowKeyMove(false);
    setEnabledOverlays(makeDefaultEnabledMap(activeEndgame));
    void loadPositionTablebase(initialFen);

    return () => {
      cancelPendingAsync();
    };
  }, [activeEndgame, mirrored, cancelPendingAsync, loadPositionTablebase]);

  const chessState = useMemo(() => {
    try {
      const c = new Chess(currentFen);
      const isOver = c.isGameOver();
      let gameOverText: string | null = null;
      if (c.isCheckmate()) {
        const winner = c.turn() === 'w' ? 'Black' : 'White';
        gameOverText = `Checkmate — ${winner} wins!`;
      } else if (c.isStalemate()) {
        gameOverText = 'Stalemate — Draw!';
      } else if (c.isInsufficientMaterial()) {
        gameOverText = 'Draw by insufficient material.';
      } else if (c.isDrawByFiftyMoves()) {
        gameOverText = 'Draw by 50-move rule.';
      } else if (c.isThreefoldRepetition()) {
        gameOverText = 'Draw by repetition.';
      }
      return {
        turnColor: c.turn() === 'w' ? ('white' as const) : ('black' as const),
        turnShort: c.turn(),
        dests: getLegalDests(c),
        inCheck: c.inCheck(),
        isOver,
        gameOverText,
      };
    } catch {
      return {
        turnColor: 'white' as const,
        turnShort: 'w' as PieceColor,
        dests: new Map<Key, Key[]>(),
        inCheck: false,
        isOver: false,
        gameOverText: null,
      };
    }
  }, [currentFen]);

  const handleSelectEndgame = useCallback(
    (endgame: EndgamePosition) => {
      setMirrored(false);
      setSelectedId(endgame.id);
      onSelectSlug?.(endgame.id);
    },
    [onSelectSlug]
  );

  const handleCopyShareLink = useCallback(async () => {
    try {
      const url = `${window.location.origin}/endgames/${activeEndgame.id}`;
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1500);
    } catch {
      // Clipboard API may be blocked in some contexts
    }
  }, [activeEndgame.id]);

  const handleReset = useCallback(() => {
    cancelPendingAsync();
    setCurrentFen(startFen);
    setLastMove(undefined);
    setMoveLog([]);
    setHistory([]);
    setFeedback(null);
    setHintArrow(null);
    void loadPositionTablebase(startFen);
  }, [cancelPendingAsync, startFen, loadPositionTablebase]);

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    cancelPendingAsync();
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setCurrentFen(prev.fen);
    setLastMove(prev.lastMove);
    setMoveLog(prev.log);
    setFeedback(prev.feedback);
    setHintArrow(null);
    void loadPositionTablebase(prev.fen);
  }, [history, cancelPendingAsync, loadPositionTablebase]);

  const handleHint = useCallback(() => {
    const best = tbEval?.moves?.[0];
    if (!best || best.uci.length < 4) return;
    const orig = best.uci.slice(0, 2) as Key;
    const dest = best.uci.slice(2, 4) as Key;
    setHintArrow({
      orig,
      dest,
      brush: 'hint',
      label: best.san,
    });
  }, [tbEval]);

  const handleUserMove = useCallback(
    async (orig: Key, dest: Key) => {
      if (engineThinking || tbLoading || chessState.isOver) return;
      if (chessState.turnShort !== activeUserColor) return;

      const snapshot: Snapshot = {
        fen: currentFen,
        lastMove,
        log: moveLog,
        feedback,
      };

      const prevEval = tbEval;
      let moveResult;
      let fenAfterUser = '';
      let playedUci = '';

      try {
        const c = new Chess(currentFen);
        const piece = c.get(orig as Parameters<Chess['get']>[0]);
        const isPromotion =
          piece?.type === 'p' &&
          ((piece.color === 'w' && dest[1] === '8') ||
            (piece.color === 'b' && dest[1] === '1'));
        moveResult = c.move({
          from: orig,
          to: dest,
          ...(isPromotion ? { promotion: 'q' } : {}),
        });
        if (!moveResult) return;
        fenAfterUser = c.fen();
        playedUci = `${moveResult.from}${moveResult.to}${moveResult.promotion ?? ''}`;
      } catch {
        return;
      }

      setHintArrow(null);
      setHistory((h) => [...h, snapshot]);
      setCurrentFen(fenAfterUser);
      setLastMove([orig, dest]);

      const provisionalEntry: MoveLogEntry = {
        san: moveResult.san,
        by: 'user',
        fenAfter: fenAfterUser,
        lastMove: [orig, dest],
      };
      const logWithUser = [...moveLog, provisionalEntry];
      setMoveLog(logWithUser);

      // Check immediate game over after user's move
      const afterUserChess = new Chess(fenAfterUser);
      if (afterUserChess.isGameOver()) {
        setFeedback({
          severity: 'good',
          beforeWDL: prevEval ? normalizeCategory(prevEval.category) : activeEndgame.expectedOutcome,
          afterWDL: afterUserChess.isCheckmate() ? 'win' : 'draw',
          title: afterUserChess.isCheckmate() ? 'Checkmate! Victory!' : 'Game Drawn!',
          detail: 'Reset or click "Flip Colors" to test your understanding.',
          playedUci,
        });
        setTbEval(null);
        return;
      }

      // Query Lichess Tablebase for evaluation & computer reply
      if (countPieces(fenAfterUser) > 7) {
        setTbEval(null);
        return;
      }

      setEngineThinking(true);
      setTbError(null);
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const postEval = await fetchTablebase(fenAfterUser, controller.signal);
        if (controller.signal.aborted || !postEval) {
          setEngineThinking(false);
          return;
        }

        let moveSeverity: 'good' | 'blunder' | 'neutral' = 'neutral';
        if (prevEval) {
          const evalFeedback = evaluateUserMove(prevEval, postEval, playedUci);
          moveSeverity = evalFeedback.severity;
          setFeedback(evalFeedback);
          setMoveLog(
            logWithUser.map((entry, idx) =>
              idx === logWithUser.length - 1 ? { ...entry, severity: moveSeverity } : entry
            )
          );
        }

        const reply = postEval.moves[0];
        if (!reply || reply.uci.length < 4) {
          setTbEval(postEval);
          setEngineThinking(false);
          return;
        }

        replyTimerRef.current = window.setTimeout(async () => {
          replyTimerRef.current = null;
          if (controller.signal.aborted) return;

          const c2 = new Chess(fenAfterUser);
          const from = reply.uci.slice(0, 2) as Key;
          const to = reply.uci.slice(2, 4) as Key;
          const promo = reply.uci.length === 5 ? reply.uci[4] : undefined;

          try {
            const engineMove = c2.move({
              from,
              to,
              ...(promo ? { promotion: promo } : {}),
            });
            if (!engineMove) {
              setEngineThinking(false);
              return;
            }
            const fenAfterEngine = c2.fen();
            setCurrentFen(fenAfterEngine);
            setLastMove([from, to]);
            setMoveLog((prev) => [
              ...prev,
              {
                san: engineMove.san,
                by: 'engine',
                fenAfter: fenAfterEngine,
                lastMove: [from, to],
              },
            ]);

            if (!c2.isGameOver()) {
              const nextEval = await fetchTablebase(fenAfterEngine, controller.signal);
              if (!controller.signal.aborted) {
                setTbEval(nextEval);
              }
            } else {
              setTbEval(null);
            }
          } catch {
            // Ignore unexpected engine reply errors
          } finally {
            if (!controller.signal.aborted) {
              setEngineThinking(false);
            }
          }
        }, 280);
      } catch (err) {
        if (controller.signal.aborted) return;
        setEngineThinking(false);
        if (err instanceof TablebaseRateLimitError) {
          setCooldownSeconds(err.retryAfterSeconds);
          setTbError(err.message);
        } else {
          setTbError(
            err instanceof Error ? err.message : 'Unable to reach Lichess Tablebase API.'
          );
        }
      }
    },
    [
      engineThinking,
      tbLoading,
      chessState.isOver,
      chessState.turnShort,
      activeUserColor,
      currentFen,
      lastMove,
      moveLog,
      feedback,
      tbEval,
      activeEndgame.expectedOutcome,
    ]
  );

  const combinedArrows: BoardArrow[] = useMemo(() => {
    const list: BoardArrow[] = [];
    for (const ov of activeOverlays) {
      if (enabledOverlays[ov.id] && ov.arrows) {
        list.push(...ov.arrows);
      }
    }
    if (hintArrow) {
      list.push(hintArrow);
    }
    return list;
  }, [activeOverlays, enabledOverlays, hintArrow]);

  const combinedHighlights: SquareHighlight[] = useMemo(() => {
    const list: SquareHighlight[] = [];
    for (const ov of activeOverlays) {
      if (enabledOverlays[ov.id] && ov.squares) {
        list.push(...ov.squares);
      }
    }
    return list;
  }, [activeOverlays, enabledOverlays]);

  const piecesOnBoard = countPieces(currentFen);
  const currentWDL: NormalizedWDL | null = tbEval
    ? normalizeCategory(tbEval.category)
    : null;
  const userGoalLabel = `${activeUserColor === 'w' ? 'White' : 'Black'} to ${
    activeEndgame.expectedOutcome === 'win' ? 'Win' : 'Draw'
  }`;

  const canMoveNow =
    !engineThinking &&
    !tbLoading &&
    !chessState.isOver &&
    chessState.turnShort === activeUserColor;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[248px_minmax(0,1fr)_360px] gap-5 items-start">
      {/* LEFT SIDEBAR: Classic Theoretical Endgames */}
      <aside className="min-w-0 rounded-xl border border-white/10 bg-[#151821] p-3 lg:col-span-2 xl:col-span-1 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
        <div className="mb-3 flex items-center justify-between px-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Endgame Library
          </h2>
          <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-medium text-slate-400">
            {ENDGAMES.length}
          </span>
        </div>

        <div className="space-y-4">
          {grouped.map(([category, items]) => (
            <div key={category}>
              <div className="mb-1.5 px-2 text-[11px] font-medium text-slate-500">
                {category}
              </div>
              <div className="space-y-1">
                {items.map((item) => {
                  const active = item.id === activeEndgame.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectEndgame(item)}
                      className={`w-full rounded-lg border px-3 py-2.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-sky-500/50 bg-sky-500/10 text-white shadow-sm'
                          : 'border-transparent bg-transparent text-slate-300 hover:border-white/10 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium leading-tight">
                          {item.name}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-[10px] font-medium text-slate-500">
                          {item.difficulty}
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            item.expectedOutcome === 'win'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-sky-500/15 text-sky-300'
                          }`}
                        >
                          {item.expectedOutcome}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* CENTER: Board, Mirror Button, WDL Feedback */}
      <section className="min-w-0 flex flex-col items-center gap-3">
        <div className="w-full max-w-[540px] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#151821] px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-semibold text-white truncate">
                {activeEndgame.name}
              </h1>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  activeEndgame.expectedOutcome === 'win'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-sky-500/15 text-sky-300'
                }`}
              >
                {userGoalLabel}
              </span>
              {mirrored && (
                <span className="rounded-full border border-violet-400/40 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-violet-200">
                  Mirrored
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">{activeEndgame.category}</p>
          </div>

          <button
            type="button"
            onClick={() => setMirrored((m) => !m)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              mirrored
                ? 'border-violet-400/60 bg-violet-500/20 text-violet-200'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
            Flip Colors / Test Understanding
          </button>
        </div>

        {/* Instant WDL / Move Feedback Banner */}
        <div
          className={`w-full max-w-[540px] rounded-lg border px-3.5 py-2.5 text-xs flex items-start gap-2.5 transition-colors ${
            chessState.gameOverText
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
              : tbError
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : feedback?.severity === 'blunder'
                  ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                  : feedback?.severity === 'good'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/10 bg-[#151821] text-slate-300'
          }`}
        >
          {tbLoading || engineThinking ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-400 mt-0.5" />
          ) : chessState.gameOverText ? (
            <Trophy className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          ) : tbError || feedback?.severity === 'blunder' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
          ) : feedback?.severity === 'good' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-sky-400 mt-0.5" />
          )}

          <div className="min-w-0 flex-1">
            {chessState.gameOverText ? (
              <div className="font-semibold">{chessState.gameOverText}</div>
            ) : cooldownSeconds > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-semibold">Rate limit cooldown ({cooldownSeconds}s): </span>
                  Cached positions still work instantly.
                </span>
              </div>
            ) : tbError ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">Tablebase notice: </span>
                  {tbError}
                </div>
                <button
                  type="button"
                  onClick={() => void loadPositionTablebase(currentFen)}
                  className="rounded border border-rose-400/40 bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : engineThinking ? (
              <div className="font-medium text-sky-200">
                Tablebase computing best reply...
              </div>
            ) : feedback ? (
              <>
                <div className="font-semibold">{feedback.title}</div>
                <div className="text-[11px] opacity-85 mt-0.5">{feedback.detail}</div>
              </>
            ) : tbLoading ? (
              <div className="text-slate-400">Querying Lichess Tablebase...</div>
            ) : currentWDL ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">
                  Tablebase verdict ({chessState.turnShort === 'w' ? 'White' : 'Black'} to move):
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${WDL_BADGE_CLASS[currentWDL]}`}
                >
                  {formatWDL(currentWDL)}
                </span>
                {tbEval?.dtz !== null && tbEval?.dtz !== undefined && tbEval.dtz !== 0 && (
                  <span className="font-mono text-[11px] text-slate-400">
                    DTZ {Math.abs(tbEval.dtz)}
                  </span>
                )}
              </div>
            ) : (
              <div>Make a move as {activeUserColor === 'w' ? 'White' : 'Black'} to begin.</div>
            )}
          </div>
        </div>

        <ChessBoard
          fen={currentFen}
          orientation={orientation}
          turnColor={chessState.turnColor}
          dests={chessState.dests}
          movableColor={canMoveNow ? (activeUserColor === 'w' ? 'white' : 'black') : undefined}
          lastMove={lastMove}
          inCheck={chessState.inCheck}
          arrows={combinedArrows}
          highlights={combinedHighlights}
          viewOnly={!canMoveNow}
          onMove={handleUserMove}
        />

        {/* Board Controls */}
        <div className="w-full max-w-[540px] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleHint}
              disabled={!tbEval?.moves?.length || engineThinking || chessState.isOver}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              Hint
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#151821] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-white/20 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#151821] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-white/20 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#151821] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-white/20 hover:text-white transition-colors cursor-pointer"
            >
              <FlipVertical2 className="h-3.5 w-3.5" />
              Flip
            </button>
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#151821] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-white/20 hover:text-white transition-colors cursor-pointer"
            >
              {linkCopied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Link2 className="h-3.5 w-3.5" />
              )}
              {linkCopied ? 'Link Copied' : 'Share'}
            </button>
          </div>
          <span className="font-mono text-[11px] text-slate-500">
            {piecesOnBoard} / 7 pieces
          </span>
        </div>
      </section>

      {/* RIGHT PANEL: Visual Overlays, Tablebase Status & Move Log, Principles */}
      <aside className="min-w-0 space-y-4">
        {/* Visual Overlays */}
        <div className="rounded-xl border border-white/10 bg-[#151821] p-4">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Layers className="h-3.5 w-3.5 text-emerald-400" />
            Visual Overlays
          </div>
          <div className="space-y-2">
            {activeOverlays.map((ov) => {
              const checked = Boolean(enabledOverlays[ov.id]);
              return (
                <button
                  key={ov.id}
                  type="button"
                  onClick={() =>
                    setEnabledOverlays((prev) => ({
                      ...prev,
                      [ov.id]: !prev[ov.id],
                    }))
                  }
                  className={`w-full rounded-lg border p-2.5 text-left transition-all cursor-pointer ${
                    checked
                      ? 'border-white/20 bg-white/[0.06] text-white'
                      : 'border-white/5 bg-white/[0.02] text-slate-400 hover:border-white/15'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          OVERLAY_DOT_CLASS[ov.colorClass] ?? 'bg-emerald-400'
                        } ${checked ? 'opacity-100' : 'opacity-35'}`}
                      />
                      {ov.label}
                    </span>
                    <span
                      className={`h-4 w-7 rounded-full p-0.5 transition-colors flex items-center ${
                        checked ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'
                      }`}
                    >
                      <span className="h-3 w-3 rounded-full bg-white shadow" />
                    </span>
                  </div>
                  <p className="mt-1 pl-4 text-[11px] leading-snug text-slate-400">
                    {ov.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tablebase Status & Move Log */}
        <div className="rounded-xl border border-white/10 bg-[#151821] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Cpu className="h-3.5 w-3.5 text-sky-400" />
              Lichess Tablebase
            </div>
            <div className="flex items-center gap-1.5">
              {tbFromCache && piecesOnBoard <= 7 && !tbError && (
                <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                  Cached
                </span>
              )}
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  piecesOnBoard <= 7 && !tbError
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : cooldownSeconds > 0
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                {piecesOnBoard <= 7
                  ? cooldownSeconds > 0
                    ? `Cooldown ${cooldownSeconds}s`
                    : tbError
                      ? 'Offline'
                      : 'Active'
                  : '> 7 Pieces'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-white/5 bg-[#0f1115] px-2 py-2">
              <div className="text-[10px] uppercase text-slate-500">Outcome</div>
              <div className="mt-0.5 text-xs font-semibold text-white">
                {currentWDL ? formatWDL(currentWDL) : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-white/5 bg-[#0f1115] px-2 py-2">
              <div className="text-[10px] uppercase text-slate-500">DTZ</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-white">
                {tbEval?.dtz !== null && tbEval?.dtz !== undefined ? Math.abs(tbEval.dtz) : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-white/5 bg-[#0f1115] px-2 py-2">
              <div className="text-[10px] uppercase text-slate-500">DTM</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-white">
                {tbEval?.dtm !== null && tbEval?.dtm !== undefined ? Math.abs(tbEval.dtm) : '—'}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-medium text-slate-500">Move Log</div>
            {moveLog.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/10 bg-[#0f1115] px-3 py-3 text-center text-xs text-slate-500">
                Play a move on the board to challenge the perfect Tablebase.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto rounded-lg border border-white/5 bg-[#0f1115] p-2">
                {moveLog.map((m, idx) => (
                  <span
                    key={`${m.san}-${idx}`}
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-xs ${
                      m.by === 'user'
                        ? m.severity === 'blunder'
                          ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                          : m.severity === 'good'
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                            : 'bg-white/10 text-white'
                        : 'bg-white/[0.04] text-slate-400'
                    }`}
                  >
                    <span className="text-[10px] opacity-60">
                      {m.by === 'user' ? 'You' : 'TB'}
                    </span>
                    {m.san}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Key Principles */}
        <div className="rounded-xl border border-white/10 bg-[#151821] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Key Principles
            </h3>
            {activeEndgame.keyMove && (
              <button
                type="button"
                onClick={() => setShowKeyMove((v) => !v)}
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                  showKeyMove
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 font-mono'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {showKeyMove
                  ? `${activeEndgame.keyMove}${mirrored ? ' (orig.)' : ''}`
                  : 'Reveal Key Move'}
              </button>
            )}
          </div>
          {mirrored && (
            <div className="rounded-md border border-violet-400/30 bg-violet-500/10 px-2.5 py-1.5 text-[11px] text-violet-200">
              Board, overlays, and Tablebase are mirrored for your test. Notes below use the original orientation.
            </div>
          )}
          <p className="text-xs leading-relaxed text-slate-300">{activeEndgame.summary}</p>
          <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
            {activeEndgame.keyPrinciples.map((p, idx) => (
              <li key={idx} className="leading-relaxed">
                {p}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
