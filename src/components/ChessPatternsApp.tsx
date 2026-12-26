'use client';

import React, { useState } from 'react';
import { Crown, Grid2x2, Trophy } from 'lucide-react';
import { PawnExplorer } from '@/components/PawnExplorer';
import { EndgameLab } from '@/components/EndgameLab';

type ActiveModule = 'pawns' | 'endgames';

export function ChessPatternsApp() {
  const [activeModule, setActiveModule] = useState<ActiveModule>('pawns');

  return (
    <div className="min-h-screen bg-[#0f1115] text-[#e6edf3] flex flex-col">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0f1115]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
              <Crown className="h-4 w-4" />
            </div>
            <div className="leading-none">
              <div className="text-sm font-bold tracking-tight text-white">
                ChessPatterns
              </div>
              <div className="hidden sm:block text-[10px] font-medium text-slate-500 mt-0.5">
                Visual Pawn Structures &amp; Endgame Lab
              </div>
            </div>
          </div>

          {/* Segmented Module Switcher */}
          <nav
            aria-label="Primary modules"
            className="inline-flex rounded-lg border border-white/10 bg-[#151821] p-1"
          >
            <button
              type="button"
              onClick={() => setActiveModule('pawns')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                activeModule === 'pawns'
                  ? 'bg-emerald-500/20 text-emerald-200 shadow-sm border border-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Grid2x2 className="h-3.5 w-3.5" />
              <span>Pawn Skeletons</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('endgames')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                activeModule === 'endgames'
                  ? 'bg-sky-500/20 text-sky-200 shadow-sm border border-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>Endgame Lab</span>
            </button>
          </nav>

          <div className="hidden md:flex items-center gap-2 text-[11px] text-slate-500">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Tablebase Ready
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 py-5">
        {activeModule === 'pawns' ? <PawnExplorer /> : <EndgameLab />}
      </main>
    </div>
  );
}
