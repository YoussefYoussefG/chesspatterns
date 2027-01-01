'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bug, Cloud, Crown, Flame, Grid2x2, Radar, Trophy, Zap } from 'lucide-react';
import { AuthModal } from '@/components/AuthModal';
import { EndgameLab } from '@/components/EndgameLab';
import { GameScanner } from '@/components/GameScanner';
import { PawnExplorer } from '@/components/PawnExplorer';
import { TrainingArena } from '@/components/TrainingArena';
import { useTraining } from '@/context/TrainingContext';
import { ENDGAMES } from '@/data/endgames';
import { PAWN_STRUCTURES } from '@/data/pawnStructures';
import type { CustomEndgamePayload } from '@/types/chess';
import type { ActiveModule, TrainingModule } from '@/types/training';

interface ChessPatternsAppProps {
  initialModule?: ActiveModule;
  initialSlug?: string;
}

export function ChessPatternsApp({
  initialModule = 'pawns',
  initialSlug,
}: ChessPatternsAppProps) {
  const { stats, dueCount, user, syncStatus, firebaseEnabled, setAuthModalOpen } = useTraining();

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
  const [drillFocus, setDrillFocus] = useState<{ module: TrainingModule; slug: string } | null>(
    null
  );
  const [customEndgame, setCustomEndgame] = useState<CustomEndgamePayload | null>(null);

  const syncUrl = useCallback((module: ActiveModule, slug?: string) => {
    if (typeof window === 'undefined') return;
    const nextPath =
      module === 'drills'
        ? '/drills'
        : module === 'scanner'
          ? '/scanner'
          : module === 'pawns'
            ? `/structures/${slug}`
            : `/endgames/${slug}`;
    if (window.location.pathname !== nextPath) {
      window.history.replaceState(null, '', nextPath);
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (activeModule === 'drills') {
      document.title = 'Daily Drills — Spaced-Repetition Training Arena | ChessPatterns';
      return;
    }
    if (activeModule === 'scanner') {
      document.title = 'Chess.com Game Scanner — Pawn Structure DNA | ChessPatterns';
      return;
    }
    const slug = activeModule === 'pawns' ? activeStructureSlug : activeEndgameSlug;
    if (activeModule === 'pawns') {
      const s = PAWN_STRUCTURES.find((item) => item.id === slug);
      if (s) document.title = `${s.name} — Pawn Skeleton Explorer | ChessPatterns`;
    } else {
      const e = ENDGAMES.find((item) => item.id === slug);
      if (e) document.title = `${e.name} — Endgame Mastery Lab | ChessPatterns`;
    }
  }, [activeModule, activeStructureSlug, activeEndgameSlug]);

  const handleSelectModule = useCallback(
    (mod: ActiveModule) => {
      setActiveModule(mod);
      syncUrl(
        mod,
        mod === 'pawns' ? activeStructureSlug : mod === 'endgames' ? activeEndgameSlug : undefined
      );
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

  const handleStartDrill = useCallback(
    (module: TrainingModule, slug: string) => {
      setDrillFocus({ module, slug });
      setActiveModule('drills');
      syncUrl('drills');
    },
    [syncUrl]
  );

  const handleOpenStudyItem = useCallback(
    (module: TrainingModule, slug: string) => {
      if (module === 'pawns') {
        setActiveStructureSlug(slug);
        setActiveModule('pawns');
        syncUrl('pawns', slug);
      } else {
        setActiveEndgameSlug(slug);
        setActiveModule('endgames');
        syncUrl('endgames', slug);
      }
    },
    [syncUrl]
  );

  const handlePracticeEndgame = useCallback(
    (payload: CustomEndgamePayload) => {
      setCustomEndgame(payload);
      setActiveModule('endgames');
      syncUrl('endgames', activeEndgameSlug);
    },
    [activeEndgameSlug, syncUrl]
  );

  const currentSlug =
    activeModule === 'pawns'
      ? activeStructureSlug
      : activeModule === 'endgames'
        ? customEndgame
          ? 'custom-chesscom-endgame'
          : activeEndgameSlug
        : activeModule === 'scanner'
          ? 'game-scanner'
          : 'daily-drills';
  const currentPath =
    activeModule === 'pawns'
      ? `/structures/${currentSlug}`
      : activeModule === 'endgames'
        ? `/endgames/${activeEndgameSlug}`
        : activeModule === 'scanner'
          ? '/scanner'
          : '/drills';
  const reportIssueUrl = `https://github.com/YoussefYoussefG/chesspatterns/issues/new?title=${encodeURIComponent(
    `[Chess/UI Error] ${activeModule}: ${currentSlug}`
  )}&body=${encodeURIComponent(
    `**Module:** ${activeModule}\n**Item slug:** ${currentSlug}\n**URL:** https://chesspatterns.vercel.app${currentPath}\n\n**What went wrong?**\n- Describe the chess inaccuracy or UI issue here.`
  )}`;

  const syncDotClass =
    firebaseEnabled && user && syncStatus === 'synced'
      ? 'bg-emerald-400'
      : syncStatus === 'error'
        ? 'bg-rose-400'
        : 'bg-slate-400';

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#0f1115] text-[#e6edf3] flex flex-col">
      {/* Top Navigation Header (mobile-safe at 375px) */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0f1115]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-1.5 sm:gap-3 px-2.5 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
              <Crown className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
            <div className="hidden sm:block leading-none">
              <div className="text-sm font-bold tracking-tight text-white whitespace-nowrap">
                ChessPatterns
              </div>
              <div className="hidden lg:block text-[10px] font-medium text-slate-500 mt-0.5 whitespace-nowrap">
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
              className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-md px-2 sm:px-2.5 md:px-3 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeModule === 'pawns'
                  ? 'bg-emerald-500/20 text-emerald-200 shadow-sm border border-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Grid2x2 className="hidden sm:inline-block h-3.5 w-3.5 shrink-0" />
              <span className="md:hidden">Pawns</span>
              <span className="hidden md:inline">Pawn Skeletons</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectModule('endgames')}
              className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-md px-2 sm:px-2.5 md:px-3 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeModule === 'endgames'
                  ? 'bg-sky-500/20 text-sky-200 shadow-sm border border-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Trophy className="hidden sm:inline-block h-3.5 w-3.5 shrink-0" />
              <span className="md:hidden">Endgames</span>
              <span className="hidden md:inline">Endgame Lab</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectModule('scanner')}
              className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-md px-2 sm:px-2.5 md:px-3 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeModule === 'scanner'
                  ? 'bg-violet-500/20 text-violet-200 shadow-sm border border-violet-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Radar className="hidden sm:inline-block h-3.5 w-3.5 shrink-0" />
              <span className="md:hidden">Scan</span>
              <span className="hidden md:inline">Game Scanner</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectModule('drills')}
              className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-md px-2 sm:px-2.5 md:px-3 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeModule === 'drills'
                  ? 'bg-amber-500/20 text-amber-200 shadow-sm border border-amber-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Zap className="hidden sm:inline-block h-3.5 w-3.5 shrink-0" />
              <span className="md:hidden">Drills</span>
              <span className="hidden md:inline">Daily Drills</span>
              {dueCount > 0 && (
                <span className="hidden sm:inline rounded-full bg-amber-500/30 px-1.5 py-0.2 text-[10px] font-mono font-bold text-amber-200">
                  {dueCount}
                </span>
              )}
            </button>
          </nav>

          {/* Streak + Cloud Sync Button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectModule('drills')}
              title={`Daily streak: ${stats.currentStreak} (Best: ${stats.bestStreak}) · ${stats.xp} XP`}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-1.5 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-mono font-bold text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer"
            >
              <Flame className="h-3.5 w-3.5 shrink-0" />
              <span>{stats.currentStreak}</span>
            </button>

            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              aria-label="Sync progress and account"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#151821] px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium text-slate-200 hover:border-white/25 hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${syncDotClass}`} />
              <Cloud className="h-3.5 w-3.5 shrink-0 text-sky-300" />
              <span className="hidden sm:inline whitespace-nowrap">
                {user ? (user.isAnonymous ? 'Guest Cloud' : 'Synced') : 'Sync'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 sm:px-6 py-4 sm:py-5 min-w-0">
        {activeModule === 'pawns' ? (
          <PawnExplorer
            initialSlug={activeStructureSlug}
            onSelectSlug={handleSelectStructureSlug}
            onStartDrill={handleStartDrill}
          />
        ) : activeModule === 'endgames' ? (
          <EndgameLab
            initialSlug={activeEndgameSlug}
            onSelectSlug={handleSelectEndgameSlug}
            onStartDrill={handleStartDrill}
            customEndgame={customEndgame}
            onClearCustomEndgame={() => setCustomEndgame(null)}
          />
        ) : activeModule === 'scanner' ? (
          <GameScanner
            onOpenStructure={(slug) => handleOpenStudyItem('pawns', slug)}
            onStartDrill={handleStartDrill}
            onPracticeEndgame={handlePracticeEndgame}
          />
        ) : (
          <TrainingArena
            initialFocus={drillFocus}
            onClearFocus={() => setDrillFocus(null)}
            onOpenStudyItem={handleOpenStudyItem}
          />
        )}
      </main>

      {/* Subtle Footer with Error Report Link */}
      <footer className="border-t border-white/5 bg-[#0f1115]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 sm:px-6 py-3 text-[11px] text-slate-500">
          <span>
            ChessPatterns · Powered by <span className="text-slate-400">chess.js</span>,{' '}
            <span className="text-slate-400">Chessground</span>,{' '}
            <span className="text-slate-400">Lichess Tablebase</span> &amp;{' '}
            <span className="text-slate-400">Chess.com Public API</span>
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="https://buymeacoffee.com/focuswithyoussef"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/90 px-3 py-1 text-[11px] font-bold text-slate-950 shadow-xs transition-colors hover:bg-amber-300"
            >
              <span aria-hidden="true">☕</span>
              <span>Buy Me a Coffee</span>
            </a>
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
        </div>
      </footer>

      <AuthModal />
    </div>
  );
}
