'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import type { Key } from '@lichess-org/chessground/types';
import {
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  FlipVertical2,
  Layers,
  Link2,
  Move,
  RotateCcw,
  ScanSearch,
  Sparkles,
  Target,
  Undo2,
  X,
} from 'lucide-react';
import { ChessBoard } from '@/components/ChessBoard';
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

function groupByCategory(structures: PawnStructure[]) {
  const map = new Map<string, PawnStructure[]>();
  for (const s of structures) {
    const list = map.get(s.category);
    if (list) list.push(s);
    else map.set(s.category, [s]);
  }
  return Array.from(map.entries());
}

interface MoveSnapshot {
  san: string;
  fenBefore: string;
  skeletonFenBefore: string;
  lastMoveBefore?: [Key, Key];
  inSkeleton: boolean;
}

interface PawnExplorerProps {
  initialSlug?: string;
  onSelectSlug?: (slug: string) => void;
}

export function PawnExplorer({ initialSlug, onSelectSlug }: PawnExplorerProps = {}) {
  const grouped = useMemo(() => groupByCategory(PAWN_STRUCTURES), []);
  const initialStructure = useMemo(
    () => PAWN_STRUCTURES.find((s) => s.id === initialSlug) ?? PAWN_STRUCTURES[0],
    [initialSlug]
  );
  const [selectedId, setSelectedId] = useState<string>(initialStructure.id);
  const [currentFen, setCurrentFen] = useState<string>(initialStructure.fen);
  const [skeletonFen, setSkeletonFen] = useState<string>(() =>
    toPawnSkeletonFen(initialStructure.fen)
  );
  const [customLabel, setCustomLabel] = useState<string | null>(null);
  const [isCustomPawnOnly, setIsCustomPawnOnly] = useState(false);
  const [orientation, setOrientation] = useState<BoardOrientation>('white');
  const [skeletonMode, setSkeletonMode] = useState(false);
  const [tryMode, setTryMode] = useState<'free' | 'turns'>('free');
  const [lastMove, setLastMove] = useState<[Key, Key] | undefined>(undefined);
  const [moveHistory, setMoveHistory] = useState<MoveSnapshot[]>([]);
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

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

  const boardFen = skeletonMode || isCustomPawnOnly ? skeletonFen : currentFen;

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
      setCurrentFen(structure.fen);
      setSkeletonFen(toPawnSkeletonFen(structure.fen));
      setCustomLabel(null);
      setIsCustomPawnOnly(false);
      setLastMove(undefined);
      setMoveHistory([]);
      onSelectSlug?.(structure.id);
    },
    [onSelectSlug]
  );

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

  const handleReset = useCallback(() => {
    setCurrentFen(activeStructure.fen);
    setSkeletonFen(toPawnSkeletonFen(activeStructure.fen));
    setCustomLabel(null);
    setIsCustomPawnOnly(false);
    setLastMove(undefined);
    setMoveHistory([]);
  }, [activeStructure.fen]);

  const handleToggleSkeletonMode = useCallback(() => {
    setSkeletonMode((prev) => {
      const next = !prev;
      if (next && !isCustomPawnOnly) {
        setSkeletonFen(toPawnSkeletonFen(currentFen));
      }
      return next;
    });
  }, [currentFen, isCustomPawnOnly]);

  const handleUndo = useCallback(() => {
    setMoveHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setCurrentFen(last.fenBefore);
      setSkeletonFen(last.skeletonFenBefore);
      setLastMove(last.lastMoveBefore);
      return prev.slice(0, -1);
    });
  }, []);

  const handleMove = useCallback(
    (orig: Key, dest: Key) => {
      if (skeletonMode || isCustomPawnOnly) {
        const result = applyPawnSkeletonMove(skeletonFen, orig, dest);
        if (!result) return;
        setMoveHistory((prev) => [
          ...prev,
          {
            san: result.notation,
            fenBefore: currentFen,
            skeletonFenBefore: skeletonFen,
            lastMoveBefore: lastMove,
            inSkeleton: true,
          },
        ]);
        setSkeletonFen(result.fen);
        setLastMove([orig, dest]);
        return;
      }

      if (tryMode === 'free') {
        const result = applyFlexibleMove(currentFen, orig, dest);
        if (!result) return;
        setMoveHistory((prev) => [
          ...prev,
          {
            san: result.san,
            fenBefore: currentFen,
            skeletonFenBefore: skeletonFen,
            lastMoveBefore: lastMove,
            inSkeleton: false,
          },
        ]);
        setCurrentFen(result.fen);
        setSkeletonFen(toPawnSkeletonFen(result.fen));
        setLastMove([orig, dest]);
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
          setMoveHistory((prev) => [
            ...prev,
            {
              san: move.san,
              fenBefore: currentFen,
              skeletonFenBefore: skeletonFen,
              lastMoveBefore: lastMove,
              inSkeleton: false,
            },
          ]);
          setCurrentFen(nextFen);
          setSkeletonFen(toPawnSkeletonFen(nextFen));
          setLastMove([orig, dest]);
        }
      } catch {
        // Ignore illegal move attempts gracefully
      }
    },
    [currentFen, skeletonFen, skeletonMode, isCustomPawnOnly, tryMode, lastMove]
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
    setCurrentFen(nextFull);
    setSkeletonFen(nextSkel);
    setIsCustomPawnOnly(Boolean(detection.isPawnOnlyInput));
    setSkeletonMode(true);
    setCustomLabel(`Detected FEN (${detection.bestMatch.confidence}% match)`);
    setLastMove(undefined);
    setMoveHistory([]);
  }, [detection]);

  const handleOpenCanonical = useCallback(() => {
    if (!detection?.bestMatch) return;
    handleSelectStructure(detection.bestMatch.structure);
  }, [detection, handleSelectStructure]);

  const arrows: BoardArrow[] = useMemo(() => {
    if (!showBreaks) return [];
    return [...activeStructure.pawnBreaks.white, ...activeStructure.pawnBreaks.black];
  }, [activeStructure, showBreaks]);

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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[248px_minmax(0,1fr)_360px] gap-5 items-start">
      {/* LEFT SIDEBAR: Categorized Pawn Structures */}
      <aside className="min-w-0 rounded-xl border border-white/10 bg-[#151821] p-3 lg:col-span-2 xl:col-span-1 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
        <div className="mb-3 flex items-center justify-between px-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Pawn Structures
          </h2>
          <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-medium text-slate-400">
            {PAWN_STRUCTURES.length}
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
                  const active = item.id === activeStructure.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectStructure(item)}
                      className={`w-full rounded-lg border px-3 py-2.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-emerald-500/50 bg-emerald-500/10 text-white shadow-sm'
                          : 'border-transparent bg-transparent text-slate-300 hover:border-white/10 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium leading-tight">
                          {item.shortName}
                        </span>
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            active ? 'bg-emerald-400' : 'bg-slate-600'
                          }`}
                        />
                      </div>
                      <div className="mt-0.5 text-[11px] font-mono text-slate-500">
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

      {/* CENTER: Board & Quick Toolbar */}
      <section className="min-w-0 flex flex-col items-center gap-3">
        <div className="w-full max-w-[540px] flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#151821] px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-semibold text-white truncate">
                {activeStructure.name}
              </h1>
              {customLabel && (
                <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                  {customLabel}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">{activeStructure.category}</p>
          </div>

          <button
            type="button"
            onClick={handleToggleSkeletonMode}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              skeletonMode
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 shadow-sm shadow-emerald-950/50'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            {skeletonMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            Skeleton Mode
          </button>
        </div>

        {/* Interactive Move Sandbox Banner */}
        <div className="w-full max-w-[540px] flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#151821] px-3 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Move className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            {moveHistory.length === 0 ? (
              <span className="text-slate-300 truncate">
                {skeletonMode || isCustomPawnOnly
                  ? 'Skeleton Sandbox — drag or click any White or Black pawn to test breaks'
                  : tryMode === 'free'
                    ? 'Free Try — drag or click any White or Black pawn/piece'
                    : `Turn Mode — ${chessState.turn === 'white' ? 'White' : 'Black'} to move`}
              </span>
            ) : (
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                <span className="text-[11px] text-slate-500 mr-1 shrink-0">Moves:</span>
                {moveHistory.slice(-8).map((m, idx) => (
                  <span
                    key={`${m.san}-${idx}`}
                    className={`rounded px-1.5 py-0.5 font-mono text-[11px] shrink-0 ${
                      m.inSkeleton
                        ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/30'
                        : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {m.san}
                  </span>
                ))}
              </div>
            )}
          </div>

          {!skeletonMode && !isCustomPawnOnly && (
            <div className="inline-flex shrink-0 rounded-md border border-white/10 bg-[#0f1115] p-0.5">
              <button
                type="button"
                onClick={() => setTryMode('free')}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  tryMode === 'free'
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'text-slate-400 hover:text-slate-200'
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
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Turns
              </button>
            </div>
          )}
        </div>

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
        />

        {/* Board Actions & Legend */}
        <div className="w-full max-w-[540px] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={moveHistory.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#151821] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-white/20 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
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
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#151821] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-white/20 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={handleCopyFen}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#151821] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-white/20 hover:text-white transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? 'Copied' : 'Copy FEN'}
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

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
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

      {/* RIGHT PANEL: Layers, FEN Detector, Strategic Plans */}
      <aside className="min-w-0 space-y-4">
        {/* Visual Layers */}
        <div className="rounded-xl border border-white/10 bg-[#151821] p-4">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Layers className="h-3.5 w-3.5 text-emerald-400" />
            Visual Layers
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowBreaks((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                showBreaks
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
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
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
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
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              Key Plans
            </button>
          </div>
        </div>

        {/* FEN Structure Detector */}
        <div className="rounded-xl border border-white/10 bg-[#151821] p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <ScanSearch className="h-3.5 w-3.5 text-sky-400" />
            FEN Structure Detector
          </div>
          <p className="mb-2.5 text-xs text-slate-400">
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
              className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0f1115] px-2.5 py-2 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:border-sky-500/50 focus:outline-none"
            />
            {fenInput && (
              <button
                type="button"
                onClick={() => {
                  setFenInput('');
                  setDetection(null);
                }}
                aria-label="Clear FEN input"
                className="rounded-lg border border-white/10 bg-white/5 px-2 text-slate-400 hover:text-white cursor-pointer"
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
            <span className="text-[11px] text-slate-500">Examples:</span>
            {EXAMPLE_DETECTOR_FENS.map((ex) => (
              <button
                key={ex.label}
                type="button"
                onClick={() => runDetection(ex.fen)}
                className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] text-slate-300 hover:border-sky-400/40 hover:text-sky-200 transition-colors cursor-pointer"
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
            <div className="mt-3 rounded-lg border border-emerald-500/30 bg-[#0f1115] p-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
                    Closest Match
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-white">
                      {detection.bestMatch.displayName}
                    </span>
                    {detection.bestMatch.reversed && (
                      <span className="rounded-full border border-violet-400/40 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-200">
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
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
                  style={{ width: `${detection.bestMatch.confidence}%` }}
                />
              </div>

              {(detection.bestMatch.centerMatches.white.length > 0 ||
                detection.bestMatch.centerMatches.black.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-500">Center (c–f) matches:</span>
                  {detection.bestMatch.centerMatches.white.map((sq) => (
                    <span
                      key={`w-${sq}`}
                      className="rounded bg-slate-200/15 px-1.5 py-0.5 font-mono text-slate-200"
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
                  className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Open Canonical Structure
                </button>
              </div>

              <div className="border-t border-white/5 pt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                {detection.allMatches.slice(1, 4).map((m) => (
                  <span key={`${m.structure.id}-${m.reversed ? 'rev' : 'norm'}`}>
                    {m.reversed ? `Rev. ${m.structure.shortName}` : m.structure.shortName}:{' '}
                    <span className="font-mono text-slate-400">{m.confidence}%</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Strategic Breakdown */}
        {showPlans && (
          <div className="rounded-xl border border-white/10 bg-[#151821] p-4 space-y-3.5">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Strategic Breakdown
              </h3>
              <p className="text-xs leading-relaxed text-slate-300">
                {activeStructure.summary}
              </p>
              {activeStructure.keyOpenings && activeStructure.keyOpenings.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                    Openings:
                  </span>
                  {activeStructure.keyOpenings.map((opening) => (
                    <span
                      key={opening}
                      className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] text-slate-300"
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
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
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
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                {activeStructure.keyPlans.black.map((plan, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {plan}
                  </li>
                ))}
              </ul>
            </div>

            {(showBreaks || showOutposts) && (
              <div className="border-t border-white/5 pt-2.5 space-y-1.5 text-[11px] text-slate-400">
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
      </aside>
    </div>
  );
}
