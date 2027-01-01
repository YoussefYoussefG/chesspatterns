'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import type { Key } from '@lichess-org/chessground/types';
import {
  Activity,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FlipVertical2,
  Layers,
  Link2,
  Move,
  Play,
  RotateCcw,
  ScanSearch,
  Sparkles,
  Target,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { ChessBoard } from '@/components/ChessBoard';
import { ChessAiCoachPanel } from '@/components/ChessAiCoachPanel';
import { EvalBar } from '@/components/EvalBar';
import { useTraining } from '@/context/TrainingContext';
import { GM_MODEL_GAMES } from '@/data/gmGames';
import { isItemDue } from '@/lib/spacedRepetition';
import { EXAMPLE_DETECTOR_FENS, PAWN_STRUCTURES } from '@/data/pawnStructures';
import {
  applyFlexibleMove,
  applyPawnSkeletonMove,
  getBothSidesLegalDests,
  getLegalDests,
  getPawnSkeletonDests,
  toPawnSkeletonFen,
} from '@/lib/fenUtils';
import { detectPawnStructure, type DetectionResult } from '@/lib/pawnDetector';
import type {
  BoardArrow,
  BoardOrientation,
  PawnStructure,
  SquareHighlight,
} from '@/types/chess';

const SF_STORAGE_KEY = 'chesspatterns:sf-bar';

function groupByCategory(structures: PawnStructure[]) {
  const map = new Map<string, PawnStructure[]>();
  for (const s of structures) {
    const list = map.get(s.category);
    if (list) list.push(s);
    else map.set(s.category, [s]);
  }
  return Array.from(map.entries());
}

interface ExplorerFrame {
  fen: string;
  skeletonFen: string;
  lastMove?: [Key, Key];
  san?: string;
  inSkeleton: boolean;
}

interface PawnExplorerProps {
  initialSlug?: string;
  onSelectSlug?: (slug: string) => void;
  onStartDrill?: (module: 'pawns' | 'endgames', slug: string) => void;
}

export function PawnExplorer({
  initialSlug,
  onSelectSlug,
  onStartDrill,
}: PawnExplorerProps = {}) {
  const {
    pawnMasteredCount,
    getItemMastery,
    getItemProgress,
    recordAttempt,
  } = useTraining();
  const [studiedFlash, setStudiedFlash] = useState(false);
  const grouped = useMemo(() => groupByCategory(PAWN_STRUCTURES), []);
  const initialStructure = useMemo(
    () => PAWN_STRUCTURES.find((s) => s.id === initialSlug) ?? PAWN_STRUCTURES[0],
    [initialSlug]
  );

  const [selectedId, setSelectedId] = useState<string>(initialStructure.id);
  const [frames, setFrames] = useState<ExplorerFrame[]>(() => [
    {
      fen: initialStructure.fen,
      skeletonFen: toPawnSkeletonFen(initialStructure.fen),
      inSkeleton: false,
    },
  ]);
  const [cursor, setCursor] = useState(0);
  const [customLabel, setCustomLabel] = useState<string | null>(null);
  const [isCustomPawnOnly, setIsCustomPawnOnly] = useState(false);
  const [orientation, setOrientation] = useState<BoardOrientation>('white');
  const [skeletonMode, setSkeletonMode] = useState(false);
  const [tryMode, setTryMode] = useState<'free' | 'turns'>('free');
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [gmReplayActive, setGmReplayActive] = useState(false);
  const [coachPreviewArrow, setCoachPreviewArrow] = useState<[Key, Key] | null>(null);
  const [rightTab, setRightTab] = useState<'study' | 'coach' | 'detect'>('study');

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

  // Layer toggles
  const [showBreaks, setShowBreaks] = useState(true);
  const [showOutposts, setShowOutposts] = useState(true);
  const [showPlans, setShowPlans] = useState(true);

  // FEN Detector state
  const [fenInput, setFenInput] = useState('');
  const [detection, setDetection] = useState<DetectionResult | null>(null);

  const activeStructure = useMemo(
    () => PAWN_STRUCTURES.find((s) => s.id === selectedId) ?? PAWN_STRUCTURES[0],
    [selectedId]
  );

  const modelGame = GM_MODEL_GAMES[activeStructure.id] ?? null;

  const activeFrame = frames[cursor] ?? frames[0];
  const currentFen = activeFrame.fen;
  const skeletonFen = activeFrame.skeletonFen;
  const lastMove = activeFrame.lastMove;
  const boardFen = skeletonMode || isCustomPawnOnly ? skeletonFen : currentFen;

  const canStepBack = cursor > 0;
  const canStepForward = cursor < frames.length - 1;

  const goStart = useCallback(() => setCursor(0), []);
  const goBack = useCallback(() => setCursor((c) => Math.max(0, c - 1)), []);
  const goForward = useCallback(
    () => setCursor((c) => Math.min(frames.length - 1, c + 1)),
    [frames.length]
  );
  const goEnd = useCallback(() => setCursor(frames.length - 1), [frames.length]);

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

  const evalDisabledReason =
    isCustomPawnOnly || activeFrame.inSkeleton
      ? 'Pawn-only sandbox (no Kings)'
      : undefined;

  const chessState = useMemo(() => {
    if (skeletonMode || isCustomPawnOnly) {
      return {
        dests: getPawnSkeletonDests(skeletonFen),
        turn: 'white' as const,
        check: false,
      };
    }
    try {
      const c = new Chess(currentFen);
      return {
        dests: tryMode === 'free' ? getBothSidesLegalDests(currentFen) : getLegalDests(c),
        turn: c.turn() === 'w' ? ('white' as const) : ('black' as const),
        check: c.inCheck(),
      };
    } catch {
      return {
        dests: new Map<Key, Key[]>(),
        turn: 'white' as const,
        check: false,
      };
    }
  }, [currentFen, skeletonFen, skeletonMode, isCustomPawnOnly, tryMode]);

  const handleSelectStructure = useCallback(
    (structure: PawnStructure) => {
      setSelectedId(structure.id);
      setFrames([
        {
          fen: structure.fen,
          skeletonFen: toPawnSkeletonFen(structure.fen),
          inSkeleton: false,
        },
      ]);
      setCursor(0);
      setCustomLabel(null);
      setIsCustomPawnOnly(false);
      setGmReplayActive(false);
      onSelectSlug?.(structure.id);
    },
    [onSelectSlug]
  );

  const handleReset = useCallback(() => {
    setFrames([
      {
        fen: activeStructure.fen,
        skeletonFen: toPawnSkeletonFen(activeStructure.fen),
        inSkeleton: false,
      },
    ]);
    setCursor(0);
    setCustomLabel(null);
    setIsCustomPawnOnly(false);
    setGmReplayActive(false);
  }, [activeStructure.fen]);

  const handleToggleGmReplay = useCallback(() => {
    if (gmReplayActive) {
      handleReset();
      return;
    }
    if (!modelGame) return;
    const c = new Chess();
    const gmFrames: ExplorerFrame[] = [
      {
        fen: c.fen(),
        skeletonFen: toPawnSkeletonFen(c.fen()),
        inSkeleton: false,
      },
    ];
    for (const san of modelGame.moves) {
      try {
        const m = c.move(san);
        if (!m) break;
        const nextFen = c.fen();
        gmFrames.push({
          fen: nextFen,
          skeletonFen: toPawnSkeletonFen(nextFen),
          lastMove: [m.from as Key, m.to as Key],
          san: m.san,
          inSkeleton: false,
        });
      } catch {
        break;
      }
    }
    const targetCursor = Math.min(modelGame.structurePly, gmFrames.length - 1);
    setFrames(gmFrames);
    setCursor(targetCursor);
    setIsCustomPawnOnly(false);
    setSkeletonMode(false);
    setGmReplayActive(true);
    setCustomLabel(`GM Game · Move ${Math.ceil(targetCursor / 2)}`);
  }, [gmReplayActive, handleReset, modelGame]);

  const handleToggleSkeletonMode = useCallback(() => {
    setSkeletonMode((prev) => !prev);
  }, []);

  const handleMove = useCallback(
    (orig: Key, dest: Key) => {
      if (skeletonMode || isCustomPawnOnly) {
        const result = applyPawnSkeletonMove(skeletonFen, orig, dest);
        if (!result) return;
        const nextFrames = [
          ...frames.slice(0, cursor + 1),
          {
            fen: currentFen,
            skeletonFen: result.fen,
            lastMove: [orig, dest] as [Key, Key],
            san: result.notation,
            inSkeleton: true,
          },
        ];
        setFrames(nextFrames);
        setCursor(nextFrames.length - 1);
        return;
      }

      if (tryMode === 'free') {
        const result = applyFlexibleMove(currentFen, orig, dest);
        if (!result) return;
        const nextFrames = [
          ...frames.slice(0, cursor + 1),
          {
            fen: result.fen,
            skeletonFen: toPawnSkeletonFen(result.fen),
            lastMove: [orig, dest] as [Key, Key],
            san: result.san,
            inSkeleton: false,
          },
        ];
        setFrames(nextFrames);
        setCursor(nextFrames.length - 1);
        return;
      }

      try {
        const c = new Chess(currentFen);
        const piece = c.get(orig as Parameters<Chess['get']>[0]);
        const isPromotion =
          piece?.type === 'p' &&
          ((piece.color === 'w' && dest[1] === '8') ||
            (piece.color === 'b' && dest[1] === '1'));
        const move = c.move({
          from: orig,
          to: dest,
          ...(isPromotion ? { promotion: 'q' } : {}),
        });
        if (move) {
          const nextFen = c.fen();
          const nextFrames = [
            ...frames.slice(0, cursor + 1),
            {
              fen: nextFen,
              skeletonFen: toPawnSkeletonFen(nextFen),
              lastMove: [orig, dest] as [Key, Key],
              san: move.san,
              inSkeleton: false,
            },
          ];
          setFrames(nextFrames);
          setCursor(nextFrames.length - 1);
        }
      } catch {
        // Ignore illegal move attempts gracefully
      }
    },
    [frames, cursor, currentFen, skeletonFen, skeletonMode, isCustomPawnOnly, tryMode]
  );

  const handleCopyFen = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(boardFen);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API may be blocked in some contexts
    }
  }, [boardFen]);

  const handleCopyShareLink = useCallback(async () => {
    try {
      const url = `${window.location.origin}/structures/${activeStructure.id}`;
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1500);
    } catch {
      // Clipboard API may be blocked in some contexts
    }
  }, [activeStructure.id]);

  const runDetection = useCallback((input: string) => {
    setFenInput(input);
    const result = detectPawnStructure(input);
    setDetection(result);
  }, []);

  const handleViewDetectedOnBoard = useCallback(() => {
    if (!detection?.valid || !detection.bestMatch || !detection.normalizedFen) return;
    const nextFull =
      detection.isPawnOnlyInput && detection.skeletonFen
        ? detection.skeletonFen
        : detection.normalizedFen;
    const nextSkel = detection.skeletonFen ?? toPawnSkeletonFen(nextFull);
    setSelectedId(detection.bestMatch.structure.id);
    setFrames([
      {
        fen: nextFull,
        skeletonFen: nextSkel,
        inSkeleton: Boolean(detection.isPawnOnlyInput),
      },
    ]);
    setCursor(0);
    setIsCustomPawnOnly(Boolean(detection.isPawnOnlyInput));
    setSkeletonMode(true);
    setCustomLabel(`Detected FEN (${detection.bestMatch.confidence}% match)`);
  }, [detection]);

  const handleOpenCanonical = useCallback(() => {
    if (!detection?.bestMatch) return;
    handleSelectStructure(detection.bestMatch.structure);
  }, [detection, handleSelectStructure]);

  const arrows: BoardArrow[] = useMemo(() => {
    const list: BoardArrow[] = showBreaks
      ? [...activeStructure.pawnBreaks.white, ...activeStructure.pawnBreaks.black]
      : [];
    if (coachPreviewArrow) {
      list.push({
        orig: coachPreviewArrow[0],
        dest: coachPreviewArrow[1],
        brush: 'keyLine',
      });
    }
    return list;
  }, [activeStructure, showBreaks, coachPreviewArrow]);

  const highlights: SquareHighlight[] = useMemo(() => {
    if (!showOutposts) return [];
    return [
      ...activeStructure.outposts.white.map((square) => ({
        square,
        tone: 'outpost-white' as const,
      })),
      ...activeStructure.outposts.black.map((square) => ({
        square,
        tone: 'outpost-black' as const,
      })),
    ];
  }, [activeStructure, showOutposts]);

  const moveChips = frames.slice(1);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[248px_minmax(0,1fr)_360px] gap-5 items-start">
      {/* LEFT SIDEBAR: Categorized Pawn Structures */}
      <aside className="min-w-0 rounded-lg border border-[#2a2622] bg-[#181614] p-3 lg:col-span-2 xl:col-span-1 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
        <div className="mb-2 flex items-center justify-between px-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#a39a90]">
            Pawn Structures
          </h2>
          <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-medium text-[#a39a90]">
            {pawnMasteredCount}/{PAWN_STRUCTURES.length}
          </span>
        </div>
        <div className="mb-3 px-2">
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${Math.round((pawnMasteredCount / PAWN_STRUCTURES.length) * 100)}%` }}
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
                  const active = item.id === activeStructure.id;
                  const tier = getItemMastery('pawns', item.id);
                  const prog = getItemProgress('pawns', item.id);
                  const due = isItemDue(prog);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectStructure(item)}
                      className={`w-full rounded-lg border px-3 py-2.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-[#d96b38] bg-[#211e1b] text-[#f2ece4] shadow-sm'
                          : 'border-transparent bg-transparent text-[#c8bfb4] hover:border-[#2a2622] hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium leading-tight">
                          {item.shortName}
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
                        ) : (
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              active ? 'bg-emerald-400' : 'bg-slate-600'
                            }`}
                          />
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] font-mono text-[#766d64]">
                        {item.ecoHint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* CENTER: Board, EvalBar & Quick Toolbar */}
      <section className="min-w-0 flex flex-col items-center gap-3">
        <div className="w-full max-w-[540px] min-h-[64px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-lg border border-[#2a2622] bg-[#181614] px-3.5 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="font-serif text-lg font-medium text-[#f2ece4] truncate">
                {activeStructure.name}
              </h1>
              {customLabel && (
                <span className="shrink-0 rounded-full border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                  {customLabel}
                </span>
              )}
            </div>
            <p className="text-xs text-[#a39a90] truncate">{activeStructure.category}</p>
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
              onClick={handleToggleSkeletonMode}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                skeletonMode
                  ? 'border-emerald-400/60 bg-[#211e1b] text-[#f2ece4] shadow-sm shadow-emerald-950/50'
                  : 'border-[#3b352f] bg-white/5 text-[#e5ddd2] hover:bg-white/10'
              }`}
            >
              {skeletonMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              Skeleton Mode
            </button>
          </div>
        </div>

        {/* Interactive Move Sandbox Banner (fixed height to prevent board shifts) */}
        <div className="w-full max-w-[540px] h-[40px] flex items-center justify-between gap-2 rounded-lg border border-[#2a2622] bg-[#181614] px-3 text-xs overflow-hidden">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Move className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            {moveChips.length === 0 ? (
              <span className="text-[#c8bfb4] truncate">
                {skeletonMode || isCustomPawnOnly
                  ? 'Skeleton Sandbox — move any pawn (← / → to step)'
                  : tryMode === 'free'
                    ? 'Free Try — drag any piece (← / → to step)'
                    : `Turn Mode — ${chessState.turn === 'white' ? 'White' : 'Black'} to move`}
              </span>
            ) : (
              <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
                <button
                  type="button"
                  onClick={goStart}
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] shrink-0 cursor-pointer transition-colors ${
                    cursor === 0
                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                      : 'bg-white/5 text-[#a39a90] hover:text-[#f2ece4]'
                  }`}
                >
                  Start
                </button>
                {moveChips.map((frame, idx) => {
                  const frameIdx = idx + 1;
                  const isCurrent = frameIdx === cursor;
                  const isFuture = frameIdx > cursor;
                  return (
                    <button
                      key={`${frame.san}-${frameIdx}`}
                      type="button"
                      onClick={() => setCursor(frameIdx)}
                      className={`rounded px-1.5 py-0.5 font-mono text-[11px] shrink-0 cursor-pointer transition-colors ${
                        isCurrent
                          ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                          : isFuture
                            ? 'bg-white/[0.03] text-[#766d64] hover:text-[#c8bfb4]'
                            : 'bg-white/10 text-[#e5ddd2] hover:bg-white/15'
                      }`}
                    >
                      {frame.san}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {!skeletonMode && !isCustomPawnOnly && (
            <div className="inline-flex shrink-0 rounded-md border border-[#2a2622] bg-[#11100f] p-0.5">
              <button
                type="button"
                onClick={() => setTryMode('free')}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  tryMode === 'free'
                    ? 'bg-[#211e1b] text-[#f2ece4]'
                    : 'text-[#a39a90] hover:text-[#e5ddd2]'
                }`}
              >
                Free Try
              </button>
              <button
                type="button"
                onClick={() => setTryMode('turns')}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  tryMode === 'turns'
                    ? 'bg-sky-500/20 text-sky-200'
                    : 'text-[#a39a90] hover:text-[#e5ddd2]'
                }`}
              >
                Turns
              </button>
            </div>
          )}
        </div>

        {/* EvalBar + Board Row (stable board width on desktop regardless of bar toggle) */}
        <div className="w-full max-w-[540px] flex items-stretch justify-center gap-2">
          <EvalBar
            fen={currentFen}
            enabled={showEvalBar}
            orientation={orientation}
            disabledReason={evalDisabledReason}
          />
          <ChessBoard
            fen={boardFen}
            skeletonMode={skeletonMode}
            orientation={orientation}
            turnColor={chessState.turn}
            dests={chessState.dests}
            movableColor={
              skeletonMode || isCustomPawnOnly || tryMode === 'free'
                ? 'both'
                : chessState.turn
            }
            lastMove={lastMove}
            inCheck={chessState.check}
            arrows={arrows}
            highlights={highlights}
            viewOnly={false}
            onMove={handleMove}
            className="flex-1 min-w-0 max-w-[504px]"
          />
        </div>

        {/* Board Actions & Navigation */}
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
              onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2622] bg-[#181614] px-2.5 py-1.5 text-xs font-medium text-[#c8bfb4] hover:border-[#3b352f] hover:text-[#f2ece4] transition-colors cursor-pointer"
            >
              <FlipVertical2 className="h-3.5 w-3.5" />
              Flip
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2622] bg-[#181614] px-2.5 py-1.5 text-xs font-medium text-[#c8bfb4] hover:border-[#3b352f] hover:text-[#f2ece4] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            {gmReplayActive && modelGame && (
              <button
                type="button"
                onClick={() =>
                  setCursor(Math.min(modelGame.structurePly, frames.length - 1))
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#d96b38]/50 bg-[#d96b38]/15 px-2.5 py-1.5 text-xs font-semibold text-[#f2ece4] hover:bg-[#d96b38]/20 transition-colors cursor-pointer"
              >
                <Target className="h-3.5 w-3.5" />
                Structure (M{Math.ceil(modelGame.structurePly / 2)})
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyFen}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2622] bg-[#181614] px-2.5 py-1.5 text-xs font-medium text-[#c8bfb4] hover:border-[#3b352f] hover:text-[#f2ece4] transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? 'Copied' : 'FEN'}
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

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#a39a90]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              White Break / Outpost
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
              Black Break
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
              Black Outpost
            </span>
          </div>
        </div>
      </section>

      {/* RIGHT PANEL: Tabbed Studio Inspector */}
      <aside className="min-w-0 space-y-3">
        <div
          role="tablist"
          aria-label="Inspector panels"
          className="flex border-b border-[#2a2622]"
        >
          {(
            [
              { id: 'study', label: 'Study' },
              { id: 'coach', label: 'AI Coach' },
              { id: 'detect', label: 'Detect FEN' },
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

        <div className={rightTab === 'study' ? 'space-y-3' : 'hidden'}>
        {/* Visual Layers */}
        <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-4">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#a39a90]">
            <Layers className="h-3.5 w-3.5 text-emerald-400" />
            Visual Layers
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowBreaks((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                showBreaks
                  ? 'border-[#d96b38] bg-emerald-500/15 text-emerald-200'
                  : 'border-[#2a2622] bg-white/[0.03] text-[#a39a90] hover:text-[#e5ddd2]'
              }`}
            >
              <ArrowRight className="h-3 w-3" />
              Pawn Breaks
            </button>
            <button
              type="button"
              onClick={() => setShowOutposts((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                showOutposts
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                  : 'border-[#2a2622] bg-white/[0.03] text-[#a39a90] hover:text-[#e5ddd2]'
              }`}
            >
              <Target className="h-3 w-3" />
              Outposts
            </button>
            <button
              type="button"
              onClick={() => setShowPlans((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                showPlans
                  ? 'border-[#d96b38] bg-sky-500/15 text-sky-200'
                  : 'border-[#2a2622] bg-white/[0.03] text-[#a39a90] hover:text-[#e5ddd2]'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              Key Plans
            </button>
          </div>
          <div className="mt-3 pt-3 border-t border-[#2a2622] flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                recordAttempt('pawns', activeStructure.id, 3);
                setStudiedFlash(true);
                window.setTimeout(() => setStudiedFlash(false), 1400);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 transition-colors cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              {studiedFlash ? 'Logged (+25 XP)!' : 'Mark Studied'}
            </button>
            {onStartDrill && (
              <button
                type="button"
                onClick={() => onStartDrill('pawns', activeStructure.id)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5" />
                Drill This
              </button>
            )}
          </div>
        </div>

        {/* MCP-Curated Grandmaster Model Game */}
        {modelGame && (
          <div className="rounded-xl border border-[#3b352f] bg-[#181614] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#e59268]">
                <Trophy className="h-3.5 w-3.5 text-[#d96b38]" />
                Grandmaster Model Game
              </div>
              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                {modelGame.confidence}% match
              </span>
            </div>

            <div className="rounded-lg border border-[#2a2622] bg-[#11100f] p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#f2ece4] truncate">
                  {modelGame.white}{' '}
                  <span className="font-mono font-normal text-[#a39a90]">
                    ({modelGame.whiteRating})
                  </span>
                  <span className="text-[#766d64] mx-1">vs</span>
                  {modelGame.black}{' '}
                  <span className="font-mono font-normal text-[#a39a90]">
                    ({modelGame.blackRating})
                  </span>
                </div>
                <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#e5ddd2]">
                  {modelGame.result}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#a39a90]">
                <span>{modelGame.date}</span>
                <span>·</span>
                <span className="font-mono text-[#c8bfb4]">{modelGame.eco}</span>
                <span className="capitalize">{modelGame.timeClass}</span>
                <span>·</span>
                <span className="text-[#e59268]">
                  Move {Math.ceil(modelGame.structurePly / 2)}
                </span>
              </div>
              <div className="text-[11px] text-[#c8bfb4] truncate">{modelGame.openingName}</div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleGmReplay}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  gmReplayActive
                    ? 'border-[#3b352f] bg-white/10 text-[#f2ece4] hover:bg-white/15'
                    : 'border-[#d96b38]/70 bg-[#d96b38]/15 text-[#f2ece4] hover:bg-[#d96b38]/25'
                }`}
              >
                {gmReplayActive ? (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Back to Canonical Structure
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Replay GM Game on Board
                  </>
                )}
              </button>
              <a
                href={modelGame.chessComUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="View on Chess.com"
                className="inline-flex items-center justify-center rounded-lg border border-[#2a2622] bg-white/5 px-2.5 py-1.5 text-xs text-[#c8bfb4] hover:text-[#f2ece4] hover:border-[#4b433b] transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        )}

        </div>

        <div className={rightTab === 'coach' ? 'space-y-3' : 'hidden'}>
        <ChessAiCoachPanel
          fen={currentFen}
          moduleLabel="Pawn Skeleton Explorer"
          title={activeStructure.name}
          openingName={activeStructure.keyOpenings?.[0]}
          lastMoveSan={activeFrame.san}
          disabledReason={evalDisabledReason}
          structureContext={{
            name: activeStructure.name,
            summary: activeStructure.summary,
            whitePlans: activeStructure.keyPlans.white,
            blackPlans: activeStructure.keyPlans.black,
            breakNotes: activeStructure.pawnBreaks.notes,
          }}
          onPreviewMoveArrow={setCoachPreviewArrow}
        />
        </div>

        <div className={rightTab === 'detect' ? 'space-y-3' : 'hidden'}>
        <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#a39a90]">
            <ScanSearch className="h-3.5 w-3.5 text-sky-400" />
            FEN Structure Detector
          </div>
          <p className="mb-2.5 text-xs text-[#a39a90]">
            Paste any FEN (or pawn-only skeleton) to compare center files (c–f) against the library.
          </p>

          <div className="flex gap-2">
            <input
              type="text"
              value={fenInput}
              onChange={(e) => setFenInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') runDetection(fenInput);
              }}
              placeholder="Paste FEN here..."
              className="flex-1 min-w-0 rounded-lg border border-[#2a2622] bg-[#11100f] px-2.5 py-2 font-mono text-xs text-[#e5ddd2] placeholder:text-[#5c544d] focus:border-[#d96b38] focus:outline-none"
            />
            {fenInput && (
              <button
                type="button"
                onClick={() => {
                  setFenInput('');
                  setDetection(null);
                }}
                aria-label="Clear FEN input"
                className="rounded-lg border border-[#2a2622] bg-white/5 px-2 text-[#a39a90] hover:text-[#f2ece4] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => runDetection(fenInput)}
              className="rounded-lg bg-sky-500/90 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors cursor-pointer"
            >
              Detect
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#766d64]">Examples:</span>
            {EXAMPLE_DETECTOR_FENS.map((ex) => (
              <button
                key={ex.label}
                type="button"
                onClick={() => runDetection(ex.fen)}
                className="rounded-md border border-[#2a2622] bg-white/[0.03] px-2 py-0.5 text-[11px] text-[#c8bfb4] hover:border-sky-400/40 hover:text-sky-200 transition-colors cursor-pointer"
              >
                {ex.label}
              </button>
            ))}
          </div>

          {detection && !detection.valid && (
            <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {detection.error}
            </div>
          )}

          {detection?.valid && detection.bestMatch && (
            <div className="mt-3 rounded-lg border border-emerald-500/30 bg-[#11100f] p-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
                    Closest Match
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-[#f2ece4]">
                      {detection.bestMatch.displayName}
                    </span>
                    {detection.bestMatch.reversed && (
                      <span className="rounded-full border border-[#d96b38]/50 bg-[#d96b38]/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#f2ece4]">
                        Reversed
                      </span>
                    )}
                  </div>
                </div>
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
                  {detection.bestMatch.confidence}%
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#d96b38] to-[#68a87c] transition-all duration-300"
                  style={{ width: `${detection.bestMatch.confidence}%` }}
                />
              </div>

              {(detection.bestMatch.centerMatches.white.length > 0 ||
                detection.bestMatch.centerMatches.black.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-[#766d64]">Center (c–f) matches:</span>
                  {detection.bestMatch.centerMatches.white.map((sq) => (
                    <span
                      key={`w-${sq}`}
                      className="rounded bg-slate-200/15 px-1.5 py-0.5 font-mono text-[#e5ddd2]"
                    >
                      W:{sq}
                    </span>
                  ))}
                  {detection.bestMatch.centerMatches.black.map((sq) => (
                    <span
                      key={`b-${sq}`}
                      className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-amber-200"
                    >
                      B:{sq}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleViewDetectedOnBoard}
                  className="rounded-md bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/30 transition-colors cursor-pointer"
                >
                  View Pasted FEN on Board
                </button>
                <button
                  type="button"
                  onClick={handleOpenCanonical}
                  className="rounded-md border border-[#2a2622] bg-white/5 px-2.5 py-1 text-[11px] font-medium text-[#c8bfb4] hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Open Canonical Structure
                </button>
              </div>

              <div className="border-t border-[#2a2622] pt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#766d64]">
                {detection.allMatches.slice(1, 4).map((m) => (
                  <span key={`${m.structure.id}-${m.reversed ? 'rev' : 'norm'}`}>
                    {m.reversed ? `Rev. ${m.structure.shortName}` : m.structure.shortName}:{' '}
                    <span className="font-mono text-[#a39a90]">{m.confidence}%</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
        </div>

        <div className={rightTab === 'study' ? 'space-y-3' : 'hidden'}>
        {/* Strategic Breakdown */}
        {showPlans && (
          <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-4 space-y-3.5">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#a39a90] mb-1.5">
                Strategic Breakdown
              </h3>
              <p className="text-xs leading-relaxed text-[#c8bfb4]">
                {activeStructure.summary}
              </p>
              {activeStructure.keyOpenings && activeStructure.keyOpenings.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-[#766d64]">
                    Openings:
                  </span>
                  {activeStructure.keyOpenings.map((opening) => (
                    <span
                      key={opening}
                      className="rounded-md border border-[#2a2622] bg-white/[0.03] px-2 py-0.5 text-[10px] text-[#c8bfb4]"
                    >
                      {opening}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] p-3">
              <div className="mb-1.5 text-xs font-semibold text-emerald-300">
                White&apos;s Key Plans
              </div>
              <ul className="space-y-1.5 text-xs text-[#c8bfb4] list-disc pl-4">
                {activeStructure.keyPlans.white.map((plan, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {plan}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.04] p-3">
              <div className="mb-1.5 text-xs font-semibold text-amber-300">
                Black&apos;s Key Plans
              </div>
              <ul className="space-y-1.5 text-xs text-[#c8bfb4] list-disc pl-4">
                {activeStructure.keyPlans.black.map((plan, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {plan}
                  </li>
                ))}
              </ul>
            </div>

            {(showBreaks || showOutposts) && (
              <div className="border-t border-[#2a2622] pt-2.5 space-y-1.5 text-[11px] text-[#a39a90]">
                {showBreaks &&
                  activeStructure.pawnBreaks.notes.map((n, i) => (
                    <p key={`bn-${i}`} className="leading-relaxed">
                      • {n}
                    </p>
                  ))}
                {showOutposts &&
                  activeStructure.outposts.notes.map((n, i) => (
                    <p key={`on-${i}`} className="leading-relaxed">
                      • {n}
                    </p>
                  ))}
              </div>
            )}
          </div>
        )}
        </div>
      </aside>
    </div>
  );
}
