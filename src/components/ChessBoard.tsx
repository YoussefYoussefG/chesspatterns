'use client';

import React, { useEffect, useRef } from 'react';
import { Chessground } from '@lichess-org/chessground';
import '@lichess-org/chessground/assets/chessground.base.css';
import '@lichess-org/chessground/assets/chessground.cburnett.css';
import type { Api } from '@lichess-org/chessground/api';
import type { DrawBrushes, DrawShape } from '@lichess-org/chessground/draw';
import type { Key, SquareClasses } from '@lichess-org/chessground/types';
import { toPawnSkeletonFen } from '@/lib/fenUtils';
import type { BoardArrow, BoardOrientation, SquareHighlight } from '@/types/chess';

const CUSTOM_BRUSHES: DrawBrushes = {
  green: { key: 'green', color: '#22c55e', opacity: 0.9, lineWidth: 10 },
  red: { key: 'red', color: '#ef4444', opacity: 0.9, lineWidth: 10 },
  blue: { key: 'blue', color: '#3b82f6', opacity: 0.9, lineWidth: 10 },
  yellow: { key: 'yellow', color: '#eab308', opacity: 0.92, lineWidth: 10 },
  whiteBreak: { key: 'whiteBreak', color: '#10b981', opacity: 0.94, lineWidth: 10 },
  blackBreak: { key: 'blackBreak', color: '#f43f5e', opacity: 0.94, lineWidth: 10 },
  keyLine: { key: 'keyLine', color: '#38bdf8', opacity: 0.94, lineWidth: 10 },
  cutoff: { key: 'cutoff', color: '#f59e0b', opacity: 0.9, lineWidth: 9 },
  hint: { key: 'hint', color: '#eab308', opacity: 0.96, lineWidth: 12 },
};

export interface ChessBoardProps {
  fen: string;
  skeletonMode?: boolean;
  orientation?: BoardOrientation;
  turnColor?: 'white' | 'black';
  dests?: Map<Key, Key[]>;
  movableColor?: 'white' | 'black' | 'both' | undefined;
  lastMove?: [Key, Key];
  inCheck?: boolean;
  arrows?: BoardArrow[];
  highlights?: SquareHighlight[];
  viewOnly?: boolean;
  onMove?: (orig: Key, dest: Key) => void;
  className?: string;
}

function buildCustomSquareMap(highlights?: SquareHighlight[]): SquareClasses {
  const map = new Map<Key, string>();
  if (!highlights) return map;
  for (const h of highlights) {
    const existing = map.get(h.square);
    if (existing) {
      if (!existing.split(' ').includes(h.tone)) {
        map.set(h.square, `${existing} ${h.tone}`);
      }
    } else {
      map.set(h.square, h.tone);
    }
  }
  return map;
}

function buildAutoShapes(arrows?: BoardArrow[]): DrawShape[] {
  if (!arrows || arrows.length === 0) return [];
  return arrows.map((arrow) => ({
    orig: arrow.orig,
    dest: arrow.dest,
    brush: arrow.brush,
    ...(arrow.label ? { label: { text: arrow.label, fill: '#0f172a' } } : {}),
  }));
}

export const ChessBoard = React.memo(function ChessBoard({
  fen,
  skeletonMode = false,
  orientation = 'white',
  turnColor = 'white',
  dests,
  movableColor,
  lastMove,
  inCheck = false,
  arrows,
  highlights,
  viewOnly = false,
  onMove,
  className = '',
}: ChessBoardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<Api | null>(null);
  const prevFenRef = useRef<string | null>(null);
  const onMoveRef = useRef<ChessBoardProps['onMove']>(onMove);

  useEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);

  const effectiveFen = skeletonMode ? toPawnSkeletonFen(fen) : fen;
  const interactive = !viewOnly && Boolean(movableColor);

  // Initialize Chessground once on mount with viewOnly: false permanently so
  // DOM drag/click handlers never get dropped across mode transitions.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const api = Chessground(el, {
      fen: effectiveFen,
      orientation,
      turnColor,
      lastMove,
      check: skeletonMode ? false : inCheck,
      viewOnly: false,
      coordinates: true,
      animation: {
        enabled: true,
        duration: 180,
      },
      highlight: {
        lastMove: true,
        check: true,
        custom: buildCustomSquareMap(highlights),
      },
      movable: {
        free: false,
        color: interactive ? movableColor : undefined,
        dests: interactive ? dests : new Map(),
        showDests: true,
        events: {
          after: (orig: Key, dest: Key) => {
            onMoveRef.current?.(orig, dest);
          },
        },
      },
      draggable: {
        enabled: interactive,
        showGhost: true,
      },
      selectable: {
        enabled: interactive,
      },
      drawable: {
        enabled: true,
        visible: true,
        eraseOnMovablePieceClick: false,
        brushes: CUSTOM_BRUSHES,
        autoShapes: buildAutoShapes(arrows),
      },
    });

    apiRef.current = api;
    prevFenRef.current = effectiveFen;

    return () => {
      api.destroy();
      apiRef.current = null;
      prevFenRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync position, orientation, highlights, and movability on prop updates
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;

    const fenChanged = prevFenRef.current !== effectiveFen;
    prevFenRef.current = effectiveFen;

    api.set({
      ...(fenChanged ? { fen: effectiveFen } : {}),
      orientation,
      turnColor,
      lastMove,
      check: skeletonMode ? false : inCheck,
      highlight: {
        lastMove: true,
        check: true,
        custom: buildCustomSquareMap(highlights),
      },
      movable: {
        free: false,
        color: interactive ? movableColor : undefined,
        dests: interactive ? dests : new Map(),
        showDests: true,
        events: {
          after: (orig: Key, dest: Key) => {
            onMoveRef.current?.(orig, dest);
          },
        },
      },
      draggable: {
        enabled: interactive,
        showGhost: true,
      },
      selectable: {
        enabled: interactive,
      },
    });

    api.setAutoShapes(buildAutoShapes(arrows));
  }, [
    effectiveFen,
    orientation,
    turnColor,
    lastMove,
    inCheck,
    interactive,
    movableColor,
    dests,
    highlights,
    arrows,
    skeletonMode,
  ]);

  return (
    <div
      className={`cg-host box-border touch-none select-none relative aspect-square w-full rounded-xl overflow-hidden border border-white/10 bg-[#151821] shadow-2xl shadow-black/60 ${
        className || 'max-w-[504px]'
      }`}
    >
      <div ref={containerRef} className="w-full h-full" />
      {skeletonMode && (
        <div className="pointer-events-none absolute top-2.5 right-2.5 z-30 flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-[#0f1115]/85 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-emerald-300 backdrop-blur-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          SKELETON MODE
        </div>
      )}
    </div>
  );
});
