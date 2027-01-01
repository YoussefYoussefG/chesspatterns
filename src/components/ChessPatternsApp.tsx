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
      ? 'bg-[#68a87c]'
      : syncStatus === 'error'
        ? 'bg-[#c95a5a]'
        : 'bg-[#766d64]';

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#11100f] text-[#f2ece4] flex flex-col">
      {/* Editorial Top Header (Split Studio aesthetic, mobile-safe at 375px) */}
      <header className="sticky top-0 z-40 border-b border-[#2a2622] bg-[#11100f]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <Crown className="h-4 w-4 shrink-0 text-[#d96b38]" strokeWidth={1.75} />
            <div className="hidden sm:flex items-baseline gap-2 leading-none">
              <span className="font-serif text-lg font-medium tracking-tight text-[#f2ece4] whitespace-nowrap">
                ChessPatterns
              </span>
              <span className="hidden lg:inline text-[11px] font-medium text-[#766d64] whitespace-nowrap">
                Study Studio
              </span>
            </div>
          </div>

          {/* Underline Module Navigation (no neon pill boxes) */}
          <nav
            aria-label="Primary modules"
            className="flex h-full items-stretch shrink-0 gap-2.5 sm:gap-5 md:gap-6"
          >
            <button
              type="button"
              onClick={() => handleSelectModule('pawns')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-0.5 text-[11px] sm:text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeModule === 'pawns'
                  ? 'border-[#d96b38] text-[#f2ece4]'
                  : 'border-transparent text-[#a39a90] hover:text-[#f2ece4]'
              }`}
            >
              <Grid2x2 className="hidden sm:inline-block h-3.5 w-3.5 shrink-0 opacity-75" />
              <span className="md:hidden">Pawns</span>
              <span className="hidden md:inline">Pawn Skeletons</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectModule('endgames')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-0.5 text-[11px] sm:text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeModule === 'endgames'
                  ? 'border-[#d96b38] text-[#f2ece4]'
                  : 'border-transparent text-[#a39a90] hover:text-[#f2ece4]'
              }`}
            >
              <Trophy className="hidden sm:inline-block h-3.5 w-3.5 shrink-0 opacity-75" />
              <span className="md:hidden">Endgames</span>
              <span className="hidden md:inline">Endgame Lab</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectModule('scanner')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-0.5 text-[11px] sm:text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeModule === 'scanner'
                  ? 'border-[#d96b38] text-[#f2ece4]'
                  : 'border-transparent text-[#a39a90] hover:text-[#f2ece4]'
              }`}
            >
              <Radar className="hidden sm:inline-block h-3.5 w-3.5 shrink-0 opacity-75" />
              <span className="md:hidden">Scan</span>
              <span className="hidden md:inline">Game Scanner</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectModule('drills')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-0.5 text-[11px] sm:text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeModule === 'drills'
                  ? 'border-[#d96b38] text-[#f2ece4]'
                  : 'border-transparent text-[#a39a90] hover:text-[#f2ece4]'
              }`}
            >
              <Zap className="hidden sm:inline-block h-3.5 w-3.5 shrink-0 opacity-75" />
              <span className="md:hidden">Drills</span>
              <span className="hidden md:inline">Daily Drills</span>
              {dueCount > 0 && (
                <span className="hidden sm:inline font-mono text-[10px] font-semibold text-[#d96b38]">
                  {dueCount}
                </span>
              )}
            </button>
          </nav>

          {/* Quiet Monochrome Streak + Cloud Sync Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectModule('drills')}
              title={`Daily streak: ${stats.currentStreak} (Best: ${stats.bestStreak}) · ${stats.xp} XP`}
              className="inline-flex items-center gap-1 rounded-md border border-[#2a2622] bg-[#181614] px-2 py-1 text-[11px] font-mono font-medium text-[#d5baa3] hover:border-[#3b352f] hover:text-[#f2ece4] transition-colors cursor-pointer"
            >
              <Flame className="h-3 w-3 shrink-0 text-[#d96b38]" />
              <span>{stats.currentStreak}</span>
            </button>

            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              aria-label="Sync progress and account"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2a2622] bg-[#181614] px-2 sm:px-2.5 py-1 text-[11px] font-medium text-[#a39a90] hover:border-[#3b352f] hover:text-[#f2ece4] transition-colors cursor-pointer"
            >
              <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${syncDotClass}`} />
              <Cloud className="h-3 w-3 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">
                {user ? (user.isAnonymous ? 'Guest' : 'Synced') : 'Sync'}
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

      {/* Editorial Footer */}
      <footer className="border-t border-[#2a2622] bg-[#11100f]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-3 sm:px-6 py-4 text-[11px] text-[#766d64]">
          <span>
            ChessPatterns · <span className="text-[#a39a90]">chess.js</span>,{' '}
            <span className="text-[#a39a90]">Chessground</span>,{' '}
            <span className="text-[#a39a90]">Lichess Tablebase</span> &amp;{' '}
            <span className="text-[#a39a90]">Chess.com API</span>
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="https://buymeacoffee.com/focuswithyoussef"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#3b352f] bg-[#181614] px-2.5 py-1 text-[11px] font-medium text-[#d5baa3] hover:border-[#d96b38] hover:text-[#f2ece4] transition-colors"
            >
              <span aria-hidden="true">☕</span>
              <span>Buy Me a Coffee</span>
            </a>
            <a
              href={reportIssueUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[#a39a90] hover:text-[#f2ece4] transition-colors"
            >
              <Bug className="h-3 w-3" />
              Report error
            </a>
          </div>
        </div>
      </footer>

      <AuthModal />
    </div>
  );
}
