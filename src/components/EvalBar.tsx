'use client';

import React from 'react';
import {
  evalToWhitePercent,
  formatEvalScore,
  useStockfishEval,
} from '@/lib/stockfish';
import type { BoardOrientation } from '@/types/chess';

interface EvalBarProps {
  fen: string | null;
  enabled: boolean;
  orientation?: BoardOrientation;
  disabledReason?: string;
}

export function EvalBar({
  fen,
  enabled,
  orientation = 'white',
  disabledReason,
}: EvalBarProps) {
  const isDisabled = Boolean(disabledReason);
  // Always invoke the hook so toggling OFF stops the Stockfish worker immediately
  const { evaluation } = useStockfishEval(
    isDisabled ? null : fen,
    enabled && !isDisabled
  );

  // Reserve the exact same slot width even when disabled so toggling Stockfish
  // causes literally 0px shift in board x, y, width, and height on all viewports.
  if (!enabled) {
    return (
      <div
        aria-hidden="true"
        className="relative w-6 sm:w-7 min-w-6 sm:min-w-7 max-w-6 sm:max-w-7 shrink-0 self-stretch rounded-lg border border-transparent bg-transparent opacity-0 pointer-events-none select-none transition-opacity duration-200"
      />
    );
  }

  const whitePct = isDisabled ? 50 : evalToWhitePercent(evaluation);
  const scoreLabel = isDisabled ? '—' : formatEvalScore(evaluation);
  const whiteAhead = whitePct >= 50;

  const tooltip = isDisabled
    ? disabledReason
    : evaluation && evaluation.depth > 0
      ? `Stockfish depth ${evaluation.depth}${
          evaluation.bestMove ? ` · Best: ${evaluation.bestMove}` : ''
        }`
      : 'Stockfish analyzing...';

  // Position score label on the winning side's end of the bar
  const labelAtTop =
    (orientation === 'white' && !whiteAhead) ||
    (orientation === 'black' && whiteAhead);

  const labelOnLightBg = whiteAhead;

  return (
    <div
      title={tooltip}
      aria-label={tooltip}
      className="relative w-6 sm:w-7 min-w-6 sm:min-w-7 max-w-6 sm:max-w-7 shrink-0 self-stretch overflow-hidden rounded-lg border border-white/15 bg-[#1b202c] shadow-lg shadow-black/40 opacity-100 select-none transition-opacity duration-200"
    >
      {/* White advantage fill */}
      <div
        className={`absolute inset-x-0 bg-[#e6ecf2] transition-[height] duration-300 ease-out ${
          orientation === 'white' ? 'bottom-0' : 'top-0'
        }`}
        style={{ height: `${whitePct}%` }}
      />

      {/* Midline tick */}
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-slate-500/40" />

      {/* Score readout */}
      <div
        className={`pointer-events-none absolute inset-x-0 flex justify-center px-0.5 text-[8px] sm:text-[9px] tracking-tighter font-mono font-bold leading-none ${
          labelAtTop ? 'top-1.5' : 'bottom-1.5'
        } ${
          isDisabled
            ? 'text-slate-400'
            : labelOnLightBg
              ? 'text-[#0f1115]'
              : 'text-[#e6ecf2]'
        }`}
      >
        {scoreLabel}
      </div>

      {/* Subtle pulse while deepening */}
      {!isDisabled && evaluation?.loading && (
        <span
          className={`pointer-events-none absolute left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-emerald-400 animate-pulse ${
            labelAtTop ? 'top-5' : 'bottom-5'
          }`}
        />
      )}
    </div>
  );
}
