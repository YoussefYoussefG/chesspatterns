'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bug, Crown, Grid2x2, Trophy } from 'lucide-react';
import { PawnExplorer } from '@/components/PawnExplorer';
import { EndgameLab } from '@/components/EndgameLab';
import { PAWN_STRUCTURES } from '@/data/pawnStructures';
import { ENDGAMES } from '@/data/endgames';

type ActiveModule = 'pawns' | 'endgames';

interface ChessPatternsAppProps {
  initialModule?: ActiveModule;
  initialSlug?: string;
}

export function ChessPatternsApp({
  initialModule = 'pawns',
  initialSlug,
}: ChessPatternsAppProps) {
  const [activeModule, setActiveModule] = useState<ActiveModule>(initialModule);
  const [activeStructureSlug, setActiveStructureSlug] = useState<string>(() => {
    if (initialModule === 'pawns' && initialSlug) {
      return PAWN_STRUCTURES.some((s) => s.id === initialSlug)
        ? initialSlug
        : PAWN_STRUCTURES[0].id;
    }
    return PAWN_STRUCTURES[0].id;
  });
  const [activeEndgameSlug, setActiveEndgameSlug] = useState<string>(() => {
    if (initialModule === 'endgames' && initialSlug) {
      return ENDGAMES.some((e) => e.id === initialSlug) ? initialSlug : ENDGAMES[0].id;
    }
    return ENDGAMES[0].id;
  });

  const syncUrl = useCallback((module: ActiveModule, slug: string) => {
    if (typeof window === 'undefined') return;
    const nextPath = module === 'pawns' ? `/structures/${slug}` : `/endgames/${slug}`;
    if (window.location.pathname !== nextPath) {
      window.history.replaceState(null, '', nextPath);
    }
  }, []);

  useEffect(() => {
    const slug = activeModule === 'pawns' ? activeStructureSlug : activeEndgameSlug;
    // Update title on client-side tab/item switches so browser tabs stay informative
    if (typeof document !== 'undefined') {
      if (activeModule === 'pawns') {
        const s = PAWN_STRUCTURES.find((item) => item.id === slug);
        if (s) document.title = `${s.name} — Pawn Skeleton Explorer | ChessPatterns`;
      } else {
        const e = ENDGAMES.find((item) => item.id === slug);
        if (e) document.title = `${e.name} — Endgame Mastery Lab | ChessPatterns`;
      }
    }
  }, [activeModule, activeStructureSlug, activeEndgameSlug]);

  const handleSelectModule = useCallback(
    (mod: ActiveModule) => {
      setActiveModule(mod);
      syncUrl(mod, mod === 'pawns' ? activeStructureSlug : activeEndgameSlug);
    },
    [activeStructureSlug, activeEndgameSlug, syncUrl]
  );

  const handleSelectStructureSlug = useCallback(
    (slug: string) => {
      setActiveStructureSlug(slug);
      syncUrl('pawns', slug);
    },
    [syncUrl]
  );

  const handleSelectEndgameSlug = useCallback(
    (slug: string) => {
      setActiveEndgameSlug(slug);
      syncUrl('endgames', slug);
    },
    [syncUrl]
  );

  const currentSlug = activeModule === 'pawns' ? activeStructureSlug : activeEndgameSlug;
  const currentPath =
    activeModule === 'pawns' ? `/structures/${currentSlug}` : `/endgames/${currentSlug}`;
  const reportIssueUrl = `https://github.com/YoussefYoussefG/chesspatterns/issues/new?title=${encodeURIComponent(
    `[Chess/UI Error] ${activeModule}: ${currentSlug}`
  )}&body=${encodeURIComponent(
    `**Module:** ${activeModule}\n**Item slug:** ${currentSlug}\n**URL:** https://chesspatterns.vercel.app${currentPath}\n\n**What went wrong?**\n- Describe the chess inaccuracy or UI issue here.`
  )}`;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#0f1115] text-[#e6edf3] flex flex-col">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0f1115]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6">
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
              <Crown className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
            <div className="leading-none">
              <div className="text-xs sm:text-sm font-bold tracking-tight text-white whitespace-nowrap">
                ChessPatterns
              </div>
              <div className="hidden sm:block text-[10px] font-medium text-slate-500 mt-0.5 whitespace-nowrap">
                Visual Pawn Structures &amp; Endgame Lab
              </div>
            </div>
          </div>

          {/* Segmented Module Switcher */}
          <nav
            aria-label="Primary modules"
            className="inline-flex shrink-0 rounded-lg border border-white/10 bg-[#151821] p-0.5 sm:p-1"
          >
            <button
              type="button"
              onClick={() => handleSelectModule('pawns')}
              className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-md px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeModule === 'pawns'
                  ? 'bg-emerald-500/20 text-emerald-200 shadow-sm border border-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Grid2x2 className="h-3.5 w-3.5 shrink-0" />
              <span>Pawn Skeletons</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectModule('endgames')}
              className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-md px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeModule === 'endgames'
                  ? 'bg-sky-500/20 text-sky-200 shadow-sm border border-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Trophy className="h-3.5 w-3.5 shrink-0" />
              <span>Endgame Lab</span>
            </button>
          </nav>

          <div className="hidden md:flex items-center gap-2 text-[11px] text-slate-500 whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Tablebase Ready
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 sm:px-6 py-4 sm:py-5 min-w-0">
        {activeModule === 'pawns' ? (
          <PawnExplorer
            initialSlug={activeStructureSlug}
            onSelectSlug={handleSelectStructureSlug}
          />
        ) : (
          <EndgameLab
            initialSlug={activeEndgameSlug}
            onSelectSlug={handleSelectEndgameSlug}
          />
        )}
      </main>

      {/* Subtle Footer with Error Report Link */}
      <footer className="border-t border-white/5 bg-[#0f1115]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 sm:px-6 py-3 text-[11px] text-slate-500">
          <span>
            ChessPatterns · Powered by <span className="text-slate-400">chess.js</span>,{' '}
            <span className="text-slate-400">Chessground</span> &amp;{' '}
            <span className="text-slate-400">Lichess Tablebase</span>
          </span>
          <a
            href={reportIssueUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-slate-400 hover:text-emerald-300 transition-colors"
          >
            <Bug className="h-3 w-3" />
            Report chess/UI error
          </a>
        </div>
      </footer>
    </div>
  );
}
