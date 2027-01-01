'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { Key } from '@lichess-org/chessground/types';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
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
  Zap,
} from 'lucide-react';
import { ChessBoard } from '@/components/ChessBoard';
import { ChessAiCoachPanel } from '@/components/ChessAiCoachPanel';
import { EvalBar } from '@/components/EvalBar';
import { useTraining } from '@/context/TrainingContext';
import { ENDGAMES } from '@/data/endgames';
import { isItemDue } from '@/lib/spacedRepetition';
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
  CustomEndgamePayload,
  EndgamePosition,
  PieceColor,
  SquareHighlight,
} from '@/types/chess';

const SF_STORAGE_KEY = 'chesspatterns:sf-bar';

interface EndgameFrame {
  fen: string;
  lastMove?: [Key, Key];
  san?: string;
  by?: 'user' | 'engine';
  severity?: 'good' | 'blunder' | 'neutral';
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
  onStartDrill?: (module: 'pawns' | 'endgames', slug: string) => void;
  customEndgame?: CustomEndgamePayload | null;
  onClearCustomEndgame?: () => void;
}

export function EndgameLab({
  initialSlug,
  onSelectSlug,
  onStartDrill,
  customEndgame = null,
  onClearCustomEndgame,
}: EndgameLabProps = {}) {
  const {
    endgameMasteredCount,
    getItemMastery,
    getItemProgress,
    recordAttempt,
  } = useTraining();
  const [usedHintThisRun, setUsedHintThisRun] = useState(false);
  const [hadBlunderThisRun, setHadBlunderThisRun] = useState(false);
  const [loggedPracticeFlash, setLoggedPracticeFlash] = useState(false);
  const autoLoggedRef = useRef(false);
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

  const baseUserColor: PieceColor = customEndgame
    ? customEndgame.userColor
    : activeEndgame.userColor;
  const baseFen = customEndgame ? customEndgame.fen : activeEndgame.fen;

  const activeUserColor: PieceColor = useMemo(() => {
    if (!mirrored) return baseUserColor;
    return baseUserColor === 'w' ? 'b' : 'w';
  }, [baseUserColor, mirrored]);

  const startFen = useMemo(
    () => (mirrored ? mirrorFen(baseFen) : baseFen),
    [baseFen, mirrored]
  );

  const activeOverlays = useMemo(() => {
    if (customEndgame) return [];
    return mirrored ? mirrorOverlays(activeEndgame.overlays) : activeEndgame.overlays;
  }, [activeEndgame.overlays, customEndgame, mirrored]);

  const [frames, setFrames] = useState<EndgameFrame[]>(() => [
    { fen: initialEndgame.fen, feedback: null },
  ]);
  const [cursor, setCursor] = useState(0);
  const [orientation, setOrientation] = useState<BoardOrientation>(
    initialEndgame.userColor === 'w' ? 'white' : 'black'
  );
  const [enabledOverlays, setEnabledOverlays] = useState<Record<string, boolean>>(() =>
    makeDefaultEnabledMap(initialEndgame)
  );
  const [linkCopied, setLinkCopied] = useState(false);
  const [showKeyMove, setShowKeyMove] = useState(false);

  // Stockfish Evaluation Bar toggle (persisted)
  const [showEvalBar, setShowEvalBar] = useState(true);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SF_STORAGE_KEY);
      if (saved === '0') setShowEvalBar(false);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleToggleEvalBar = useCallback(() => {
    setShowEvalBar((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SF_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Tablebase state
  const [tbEval, setTbEval] = useState<TablebaseResponse | null>(null);
  const [tbLoading, setTbLoading] = useState(false);
  const [tbError, setTbError] = useState<string | null>(null);
  const [tbFromCache, setTbFromCache] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [engineThinking, setEngineThinking] = useState(false);
  const [hintArrow, setHintArrow] = useState<BoardArrow | null>(null);
  const [coachPreviewArrow, setCoachPreviewArrow] = useState<[Key, Key] | null>(null);
  const [rightTab, setRightTab] = useState<'lab' | 'coach'>('lab');

  const abortRef = useRef<AbortController | null>(null);
  const replyTimerRef = useRef<number | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const reqSeqRef = useRef(0);

  const activeFrame = frames[cursor] ?? frames[0];
  const currentFen = activeFrame.fen;
  const lastMove = activeFrame.lastMove;
  const feedback = activeFrame.feedback;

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

  // Reset board whenever selected endgame, customEndgame, or mirror mode changes
  useEffect(() => {
    cancelPendingAsync();
    const initialFen = mirrored ? mirrorFen(baseFen) : baseFen;
    const initialColor = mirrored
      ? baseUserColor === 'w'
        ? 'b'
        : 'w'
      : baseUserColor;

    setFrames([{ fen: initialFen, feedback: null }]);
    setCursor(0);
    setOrientation(initialColor === 'w' ? 'white' : 'black');
    setHintArrow(null);
    setShowKeyMove(false);
    setUsedHintThisRun(false);
    setHadBlunderThisRun(false);
    autoLoggedRef.current = false;
    setEnabledOverlays(customEndgame ? {} : makeDefaultEnabledMap(activeEndgame));
    void loadPositionTablebase(initialFen);

    return () => {
      cancelPendingAsync();
    };
  }, [activeEndgame, baseFen, baseUserColor, customEndgame, mirrored, cancelPendingAsync, loadPositionTablebase]);

  const jumpToFrame = useCallback(
    (targetIdx: number) => {
      const clamped = Math.max(0, Math.min(frames.length - 1, targetIdx));
      if (clamped === cursor) return;
      cancelPendingAsync();
      setCursor(clamped);
      setHintArrow(null);
      const targetFrame = frames[clamped];
      if (targetFrame) {
        void loadPositionTablebase(targetFrame.fen);
      }
    },
    [frames, cursor, cancelPendingAsync, loadPositionTablebase]
  );

  const canStepBack = cursor > 0;
  const canStepForward = cursor < frames.length - 1;
  const goStart = useCallback(() => jumpToFrame(0), [jumpToFrame]);
  const goBack = useCallback(() => jumpToFrame(cursor - 1), [jumpToFrame, cursor]);
  const goForward = useCallback(() => jumpToFrame(cursor + 1), [jumpToFrame, cursor]);
  const goEnd = useCallback(
    () => jumpToFrame(frames.length - 1),
    [jumpToFrame, frames.length]
  );

  // Keyboard arrow navigation (Left/Right/Home/End) ignoring text inputs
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
      onClearCustomEndgame?.();
      setMirrored(false);
      setSelectedId(endgame.id);
      onSelectSlug?.(endgame.id);
    },
    [onClearCustomEndgame, onSelectSlug]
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
    setFrames([{ fen: startFen, feedback: null }]);
    setCursor(0);
    setHintArrow(null);
    setUsedHintThisRun(false);
    setHadBlunderThisRun(false);
    autoLoggedRef.current = false;
    void loadPositionTablebase(startFen);
  }, [cancelPendingAsync, startFen, loadPositionTablebase]);

  const handleHint = useCallback(() => {
    const best = tbEval?.moves?.[0];
    if (!best || best.uci.length < 4) return;
    const orig = best.uci.slice(0, 2) as Key;
    const dest = best.uci.slice(2, 4) as Key;
    setUsedHintThisRun(true);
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

      const userFrame: EndgameFrame = {
        fen: fenAfterUser,
        lastMove: [orig, dest],
        san: moveResult.san,
        by: 'user',
        feedback: null,
      };
      const baseFrames = frames.slice(0, cursor + 1);
      const userFrameIdx = baseFrames.length;
      const framesWithUser = [...baseFrames, userFrame];
      setFrames(framesWithUser);
      setCursor(userFrameIdx);

      // Check immediate game over after user's move
      const afterUserChess = new Chess(fenAfterUser);
      if (afterUserChess.isGameOver()) {
        const overFeedback: MoveFeedback = {
          severity: 'good',
          beforeWDL: prevEval
            ? normalizeCategory(prevEval.category)
            : activeEndgame.expectedOutcome,
          afterWDL: afterUserChess.isCheckmate() ? 'win' : 'draw',
          title: afterUserChess.isCheckmate() ? 'Checkmate! Victory!' : 'Game Drawn!',
          detail: 'Reset or click "Flip Colors" to test your understanding.',
          playedUci,
        };
        setFrames(
          framesWithUser.map((f, idx) =>
            idx === userFrameIdx
              ? { ...f, severity: 'good', feedback: overFeedback }
              : f
          )
        );
        setTbEval(null);
        if (!autoLoggedRef.current && !customEndgame) {
          autoLoggedRef.current = true;
          const achievedExpected =
            activeEndgame.expectedOutcome === 'win'
              ? afterUserChess.isCheckmate()
              : !afterUserChess.isCheckmate();
          recordAttempt(
            'endgames',
            activeEndgame.id,
            !achievedExpected || hadBlunderThisRun ? 0 : usedHintThisRun ? 2 : 3
          );
        }
        return;
      }

      if (countPieces(fenAfterUser) > 7) {
        setTbEval(null);
        if (!autoLoggedRef.current && !customEndgame) {
          autoLoggedRef.current = true;
          const achievedExpected =
            activeEndgame.expectedOutcome === 'win'
              ? afterUserChess.isCheckmate()
              : !afterUserChess.isCheckmate();
          recordAttempt(
            'endgames',
            activeEndgame.id,
            !achievedExpected || hadBlunderThisRun ? 0 : usedHintThisRun ? 2 : 3
          );
        }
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
        let evalFeedback: MoveFeedback | null = null;
        if (prevEval) {
          evalFeedback = evaluateUserMove(prevEval, postEval, playedUci);
          moveSeverity = evalFeedback.severity;
          if (moveSeverity === 'blunder') {
            setHadBlunderThisRun(true);
          }
          setFrames((prev) =>
            prev.map((f, idx) =>
              idx === userFrameIdx
                ? { ...f, severity: moveSeverity, feedback: evalFeedback }
                : f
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
            const engineFrame: EndgameFrame = {
              fen: fenAfterEngine,
              lastMove: [from, to],
              san: engineMove.san,
              by: 'engine',
              feedback: evalFeedback,
            };
            setFrames((prev) => {
              const sliced = prev.slice(0, userFrameIdx + 1);
              return [...sliced, engineFrame];
            });
            setCursor(userFrameIdx + 1);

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
      frames,
      cursor,
      tbEval,
      activeEndgame.expectedOutcome,
      activeEndgame.id,
      customEndgame,
      recordAttempt,
      hadBlunderThisRun,
      usedHintThisRun,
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
    if (coachPreviewArrow) {
      list.push({
        orig: coachPreviewArrow[0],
        dest: coachPreviewArrow[1],
        brush: 'keyLine',
      });
    }
    return list;
  }, [activeOverlays, enabledOverlays, hintArrow, coachPreviewArrow]);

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
  const userGoalLabel = customEndgame
    ? `${activeUserColor === 'w' ? 'White' : 'Black'} to Play`
    : `${activeUserColor === 'w' ? 'White' : 'Black'} to ${
        activeEndgame.expectedOutcome === 'win' ? 'Win' : 'Draw'
      }`;

  const canMoveNow =
    !engineThinking &&
    !tbLoading &&
    !chessState.isOver &&
    chessState.turnShort === activeUserColor;

  const moveChips = frames.slice(1);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[248px_minmax(0,1fr)_360px] gap-5 items-start">
      {/* LEFT SIDEBAR: Classic Theoretical Endgames */}
      <aside className="min-w-0 rounded-lg border border-[#2a2622] bg-[#181614] p-3 lg:col-span-2 xl:col-span-1 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
        <div className="mb-2 flex items-center justify-between px-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#a39a90]">
            Endgame Library
          </h2>
          <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-medium text-[#a39a90]">
            {endgameMasteredCount}/{ENDGAMES.length}
          </span>
        </div>
        <div className="mb-3 px-2">
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-sky-400 transition-all duration-300"
              style={{ width: `${Math.round((endgameMasteredCount / ENDGAMES.length) * 100)}%` }}
            />
          </div>
        </div>

        <div className="space-y-4">
          {grouped.map(([category, items]) => (
            <div key={category}>
              <div className="mb-1.5 px-2 text-[11px] font-medium text-[#766d64]">
                {category}
              </div>
              <div className="space-y-1">
                {items.map((item) => {
                  const active = !customEndgame && item.id === activeEndgame.id;
                  const tier = getItemMastery('endgames', item.id);
                  const prog = getItemProgress('endgames', item.id);
                  const due = isItemDue(prog);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectEndgame(item)}
                      className={`w-full rounded-lg border px-3 py-2.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[#d96b38] bg-[#211e1b] text-[#f2ece4] shadow-sm'
                          : 'border-transparent bg-transparent text-[#c8bfb4] hover:border-[#2a2622] hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium leading-tight">
                          {item.name}
                        </span>
                        {tier === 'mastered' ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : due ? (
                          <span
                            title="Due for review"
                            className="h-2 w-2 shrink-0 rounded-full bg-amber-400 animate-pulse"
                          />
                        ) : tier === 'practiced' ? (
                          <span
                            title="Practiced"
                            className="h-2 w-2 shrink-0 rounded-full bg-sky-400"
                          />
                        ) : null}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-[10px] font-medium text-[#766d64]">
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

      {/* CENTER: Board, EvalBar, Mirror Button, WDL Feedback */}
      <section className="min-w-0 flex flex-col items-center gap-3">
        <div className="w-full max-w-[540px] min-h-[68px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-lg border border-[#2a2622] bg-[#181614] px-3.5 py-2.5">
          <div className="min-w-0 flex-1">
            <h1 className="font-serif text-lg font-medium text-[#f2ece4] truncate">
              {customEndgame ? customEndgame.title : activeEndgame.name}
            </h1>
            <div className="mt-0.5 h-[20px] flex items-center gap-2 min-w-0 overflow-hidden">
              <span className="text-xs text-[#a39a90] truncate">
                {customEndgame ? customEndgame.subtitle : activeEndgame.category}
              </span>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  customEndgame
                    ? 'bg-amber-500/15 text-amber-300'
                    : activeEndgame.expectedOutcome === 'win'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-sky-500/15 text-sky-300'
                }`}
              >
                {userGoalLabel}
              </span>
              {customEndgame && (
                <button
                  type="button"
                  onClick={() => onClearCustomEndgame?.()}
                  className="shrink-0 rounded-full border border-[#3b352f] bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-[#c8bfb4] hover:bg-white/10 hover:text-[#f2ece4] cursor-pointer"
                >
                  Library
                </button>
              )}
              {mirrored && (
                <span className="shrink-0 rounded-full border border-[#d96b38]/50 bg-[#d96b38]/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#f2ece4]">
                  Mirrored
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleEvalBar}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                showEvalBar
                  ? 'border-sky-400/60 bg-sky-500/20 text-sky-200'
                  : 'border-[#3b352f] bg-white/5 text-[#c8bfb4] hover:bg-white/10'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              Stockfish
            </button>

            <button
              type="button"
              onClick={() => setMirrored((m) => !m)}
              title="Flip Colors / Test Understanding"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                mirrored
                  ? 'border-[#d96b38] bg-[#d96b38]/15 text-[#f2ece4]'
                  : 'border-[#3b352f] bg-white/5 text-[#e5ddd2] hover:bg-white/10'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
              Flip Colors
            </button>
          </div>
        </div>

        {/* Instant WDL / Move Feedback Banner (fixed height to prevent board shifts) */}
        <div
          className={`w-full max-w-[540px] h-[56px] rounded-lg border px-3.5 text-xs flex items-center gap-2.5 overflow-hidden transition-colors ${
            chessState.gameOverText
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
              : tbError
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : feedback?.severity === 'blunder'
                  ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                  : feedback?.severity === 'good'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-[#2a2622] bg-[#181614] text-[#c8bfb4]'
          }`}
        >
          {tbLoading || engineThinking ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-400" />
          ) : chessState.gameOverText ? (
            <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
          ) : tbError || feedback?.severity === 'blunder' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          ) : feedback?.severity === 'good' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-sky-400" />
          )}

          <div className="min-w-0 flex-1 leading-tight">
            {chessState.gameOverText ? (
              <div className="font-semibold truncate">{chessState.gameOverText}</div>
            ) : cooldownSeconds > 0 ? (
              <div className="truncate">
                <span className="font-semibold">Rate limit cooldown ({cooldownSeconds}s): </span>
                Cached positions still work instantly.
              </div>
            ) : tbError ? (
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="truncate">
                  <span className="font-semibold">Tablebase notice: </span>
                  {tbError}
                </div>
                <button
                  type="button"
                  onClick={() => void loadPositionTablebase(currentFen)}
                  className="shrink-0 rounded border border-rose-400/40 bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : engineThinking ? (
              <div className="font-medium text-sky-200 truncate">
                Tablebase computing best reply...
              </div>
            ) : feedback ? (
              <>
                <div className="font-semibold truncate">{feedback.title}</div>
                <div className="text-[11px] opacity-85 mt-0.5 truncate">{feedback.detail}</div>
              </>
            ) : tbLoading ? (
              <div className="text-[#a39a90] truncate">Querying Lichess Tablebase...</div>
            ) : currentWDL ? (
              <div className="flex items-center gap-2 min-w-0 overflow-hidden">
                <span className="font-medium truncate">
                  Tablebase verdict ({chessState.turnShort === 'w' ? 'White' : 'Black'} to move):
                </span>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${WDL_BADGE_CLASS[currentWDL]}`}
                >
                  {formatWDL(currentWDL)}
                </span>
                {tbEval?.dtz !== null && tbEval?.dtz !== undefined && tbEval.dtz !== 0 && (
                  <span className="shrink-0 font-mono text-[11px] text-[#a39a90]">
                    DTZ {Math.abs(tbEval.dtz)}
                  </span>
                )}
              </div>
            ) : (
              <div className="truncate">
                Make a move as {activeUserColor === 'w' ? 'White' : 'Black'} to begin.
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-[#2a2622] flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                recordAttempt('endgames', activeEndgame.id, usedHintThisRun ? 2 : 3);
                setLoggedPracticeFlash(true);
                window.setTimeout(() => setLoggedPracticeFlash(false), 1400);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 transition-colors cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              {loggedPracticeFlash ? 'Logged (+XP)!' : 'Log Practice'}
            </button>
            {onStartDrill && (
              <button
                type="button"
                onClick={() => onStartDrill('endgames', activeEndgame.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5" />
                Drill Mode
              </button>
            )}
          </div>
        </div>

        {/* EvalBar + Board Row (stable board width on desktop regardless of bar toggle) */}
        <div className="w-full max-w-[540px] flex items-stretch justify-center gap-2">
          <EvalBar
            fen={currentFen}
            enabled={showEvalBar}
            orientation={orientation}
          />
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
            className="flex-1 min-w-0 max-w-[504px]"
          />
        </div>

        {/* Board Controls & Navigation */}
        <div className="w-full max-w-[540px] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Back / Forward Navigation Group */}
            <div className="inline-flex items-center rounded-lg border border-[#2a2622] bg-[#181614] p-0.5">
              <button
                type="button"
                onClick={goStart}
                disabled={!canStepBack}
                title="Start (Home)"
                aria-label="Go to start"
                className="rounded-md p-1.5 text-[#c8bfb4] hover:bg-white/10 hover:text-[#f2ece4] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={goBack}
                disabled={!canStepBack}
                title="Back (←)"
                aria-label="Previous move"
                className="rounded-md p-1.5 text-[#c8bfb4] hover:bg-white/10 hover:text-[#f2ece4] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={goForward}
                disabled={!canStepForward}
                title="Forward (→)"
                aria-label="Next move"
                className="rounded-md p-1.5 text-[#c8bfb4] hover:bg-white/10 hover:text-[#f2ece4] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={goEnd}
                disabled={!canStepForward}
                title="Latest (End)"
                aria-label="Go to latest move"
                className="rounded-md p-1.5 text-[#c8bfb4] hover:bg-white/10 hover:text-[#f2ece4] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronsRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleHint}
              disabled={!tbEval?.moves?.length || engineThinking || chessState.isOver}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              Hint
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2622] bg-[#181614] px-2.5 py-1.5 text-xs font-medium text-[#c8bfb4] hover:border-[#3b352f] hover:text-[#f2ece4] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2622] bg-[#181614] px-2.5 py-1.5 text-xs font-medium text-[#c8bfb4] hover:border-[#3b352f] hover:text-[#f2ece4] transition-colors cursor-pointer"
            >
              <FlipVertical2 className="h-3.5 w-3.5" />
              Flip
            </button>
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2622] bg-[#181614] px-2.5 py-1.5 text-xs font-medium text-[#c8bfb4] hover:border-[#3b352f] hover:text-[#f2ece4] transition-colors cursor-pointer"
            >
              {linkCopied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Link2 className="h-3.5 w-3.5" />
              )}
              {linkCopied ? 'Copied' : 'Share'}
            </button>
          </div>
          <span className="font-mono text-[11px] text-[#766d64]">
            {piecesOnBoard} / 7 pieces
          </span>
        </div>
      </section>

      {/* RIGHT PANEL: Tabbed Studio Inspector */}
      <aside className="min-w-0 space-y-3">
        <div
          role="tablist"
          aria-label="Endgame inspector panels"
          className="flex border-b border-[#2a2622]"
        >
          {(
            [
              { id: 'lab', label: 'Lab & Tablebase' },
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

        <div className={rightTab === 'lab' ? 'space-y-3' : 'hidden'}>
        {customEndgame ? (
          <div className="rounded-xl border border-amber-500/30 bg-[#181614] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                From Chess.com Game
              </div>
              <button
                type="button"
                onClick={() => onClearCustomEndgame?.()}
                className="rounded-md border border-[#2a2622] bg-white/5 px-2 py-1 text-[11px] font-medium text-[#c8bfb4] hover:bg-white/10 hover:text-[#f2ece4] cursor-pointer"
              >
                Return to Library
              </button>
            </div>
            <p className="text-xs text-[#c8bfb4] leading-relaxed">
              {customEndgame.subtitle}. Play every move against the live 7-piece Lichess
              Tablebase or click <span className="text-[#f2ece4] font-medium">Flip Colors</span> to
              test the reversed side.
            </p>
            {customEndgame.gameUrl && (
              <a
                href={customEndgame.gameUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-300 hover:text-sky-200"
              >
                Open original game on Chess.com ↗
              </a>
            )}
          </div>
        ) : (
        <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-4">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#a39a90]">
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
                      ? 'border-[#3b352f] bg-white/[0.06] text-[#f2ece4]'
                      : 'border-[#2a2622] bg-white/[0.02] text-[#a39a90] hover:border-[#3b352f]'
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
                  <p className="mt-1 pl-4 text-[11px] leading-snug text-[#a39a90]">
                    {ov.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
        )}
        </div>

        <div className={rightTab === 'coach' ? 'space-y-3' : 'hidden'}>
        <ChessAiCoachPanel
          fen={currentFen}
          moduleLabel="Endgame Mastery Lab"
          title={customEndgame ? customEndgame.title : activeEndgame.name}
          lastMoveSan={activeFrame.san}
          endgameContext={{
            name: customEndgame ? customEndgame.title : activeEndgame.name,
            goalText: userGoalLabel,
            principles: customEndgame ? [] : activeEndgame.keyPrinciples,
            tablebaseSummary: tbEval
              ? `${formatWDL(normalizeCategory(tbEval.category))}${
                  tbEval.dtz !== null ? ` (DTZ ${Math.abs(tbEval.dtz)})` : ''
                }${tbEval.moves?.[0]?.san ? ` · Best: ${tbEval.moves[0].san}` : ''}`
              : undefined,
          }}
          onPreviewMoveArrow={setCoachPreviewArrow}
        />
        </div>

        <div className={rightTab === 'lab' ? 'space-y-3' : 'hidden'}>
        <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#a39a90]">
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
            <div className="rounded-lg border border-[#2a2622] bg-[#11100f] px-2 py-2">
              <div className="text-[10px] uppercase text-[#766d64]">Outcome</div>
              <div className="mt-0.5 text-xs font-semibold text-[#f2ece4]">
                {currentWDL ? formatWDL(currentWDL) : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-[#2a2622] bg-[#11100f] px-2 py-2">
              <div className="text-[10px] uppercase text-[#766d64]">DTZ</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-[#f2ece4]">
                {tbEval?.dtz !== null && tbEval?.dtz !== undefined ? Math.abs(tbEval.dtz) : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-[#2a2622] bg-[#11100f] px-2 py-2">
              <div className="text-[10px] uppercase text-[#766d64]">DTM</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-[#f2ece4]">
                {tbEval?.dtm !== null && tbEval?.dtm !== undefined ? Math.abs(tbEval.dtm) : '—'}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#766d64]">
              <span>Move Log</span>
              {moveChips.length > 0 && <span>Use ← / → or click</span>}
            </div>
            {moveChips.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#2a2622] bg-[#11100f] px-3 py-3 text-center text-xs text-[#766d64]">
                Play a move on the board to challenge the perfect Tablebase.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto rounded-lg border border-[#2a2622] bg-[#11100f] p-2">
                <button
                  type="button"
                  onClick={goStart}
                  className={`rounded px-2 py-0.5 font-mono text-[11px] cursor-pointer transition-colors ${
                    cursor === 0
                      ? 'bg-sky-500/25 text-sky-200 border border-sky-400/50'
                      : 'bg-white/[0.04] text-[#a39a90] hover:text-[#f2ece4]'
                  }`}
                >
                  Start
                </button>
                {moveChips.map((m, idx) => {
                  const frameIdx = idx + 1;
                  const isCurrent = frameIdx === cursor;
                  const isFuture = frameIdx > cursor;
                  return (
                    <button
                      key={`${m.san}-${frameIdx}`}
                      type="button"
                      onClick={() => jumpToFrame(frameIdx)}
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-xs cursor-pointer transition-all ${
                        isCurrent ? 'ring-1 ring-white/70 ' : ''
                      }${isFuture ? 'opacity-45 ' : ''}${
                        m.by === 'user'
                          ? m.severity === 'blunder'
                            ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                            : m.severity === 'good'
                              ? 'bg-[#211e1b] text-[#f2ece4] border border-emerald-500/40'
                              : 'bg-white/10 text-[#f2ece4]'
                          : 'bg-white/[0.04] text-[#a39a90]'
                      }`}
                    >
                      <span className="text-[10px] opacity-60">
                        {m.by === 'user' ? 'You' : 'TB'}
                      </span>
                      {m.san}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-[#2a2622] flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                recordAttempt('endgames', activeEndgame.id, usedHintThisRun ? 2 : 3);
                setLoggedPracticeFlash(true);
                window.setTimeout(() => setLoggedPracticeFlash(false), 1400);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 transition-colors cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              {loggedPracticeFlash ? 'Logged (+XP)!' : 'Log Practice'}
            </button>
            {onStartDrill && (
              <button
                type="button"
                onClick={() => onStartDrill('endgames', activeEndgame.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5" />
                Drill Mode
              </button>
            )}
          </div>
        </div>

        {/* Key Principles */}
        <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#a39a90]">
              Key Principles
            </h3>
            {activeEndgame.keyMove && (
              <button
                type="button"
                onClick={() => setShowKeyMove((v) => !v)}
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                  showKeyMove
                    ? 'border-emerald-400/50 bg-[#211e1b] text-[#f2ece4] font-mono'
                    : 'border-[#3b352f] bg-white/5 text-[#c8bfb4] hover:bg-white/10'
                }`}
              >
                {showKeyMove
                  ? `${activeEndgame.keyMove}${mirrored ? ' (orig.)' : ''}`
                  : 'Reveal Key Move'}
              </button>
            )}
          </div>
          {mirrored && (
            <div className="rounded-md border border-violet-400/30 bg-[#d96b38]/10 px-2.5 py-1.5 text-[11px] text-[#f2ece4]">
              Board, overlays, and Tablebase are mirrored for your test. Notes below use the original orientation.
            </div>
          )}
          <p className="text-xs leading-relaxed text-[#c8bfb4]">{activeEndgame.summary}</p>
          <ul className="space-y-1.5 text-xs text-[#c8bfb4] list-disc pl-4">
            {activeEndgame.keyPrinciples.map((p, idx) => (
              <li key={idx} className="leading-relaxed">
                {p}
              </li>
            ))}
          </ul>
        </div>
        </div>
      </aside>
    </div>
  );
}
