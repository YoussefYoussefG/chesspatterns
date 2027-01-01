'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { Key } from '@lichess-org/chessground/types';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Compass,
  Eye,
  Flame,
  Info,
  Lightbulb,
  Loader2,
  Repeat,
  RotateCcw,
  Shuffle,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { ChessBoard } from '@/components/ChessBoard';
import { useTraining } from '@/context/TrainingContext';
import { ENDGAMES } from '@/data/endgames';
import { PAWN_STRUCTURES } from '@/data/pawnStructures';
import {
  applyFlexibleMove,
  countPieces,
  getBothSidesLegalDests,
  getLegalDests,
  mirrorFen,
  mirrorOverlays,
  mirrorSquare,
  toPawnSkeletonFen,
} from '@/lib/fenUtils';
import { buildSmartDrillQueue } from '@/lib/spacedRepetition';
import {
  evaluateUserMove,
  fetchTablebase,
  formatWDL,
  getTablebaseCooldownRemaining,
  normalizeCategory,
  TablebaseRateLimitError,
  type MoveFeedback,
  type TablebaseResponse,
} from '@/lib/tablebase';
import type {
  BoardArrow,
  BoardOrientation,
  EndgamePosition,
  PawnStructure,
  PieceColor,
  SquareHighlight,
} from '@/types/chess';
import type {
  DrillQueueEntry,
  DrillQueueFilter,
  MasteryTier,
  TrainingModule,
} from '@/types/training';

type DrillKind = 'pawn-identify' | 'pawn-break' | 'endgame-play';
type DrillPhase = 'active' | 'passed' | 'failed';

const HOLD_PLIES_TARGET = 3;

interface ActiveDrill {
  key: string;
  entry: DrillQueueEntry;
  kind: DrillKind;
  mirrored: boolean;
  structure?: PawnStructure;
  endgame?: EndgamePosition;
  breakSide?: 'white' | 'black';
  choices?: Array<{ id: string; label: string; isCorrect: boolean }>;
}

interface TrainingArenaProps {
  initialFocus?: { module: TrainingModule; slug: string } | null;
  onClearFocus?: () => void;
  onOpenStudyItem?: (module: TrainingModule, slug: string) => void;
}

function deterministicBool(seed: string): boolean {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) {
    h = (h * 31 + seed.charCodeAt(i)) | 0;
  }
  return (Math.abs(h) & 1) === 1;
}

function deterministicShuffle<T>(arr: T[], seed: string): T[] {
  const out = [...arr];
  let s = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    s ^= seed.charCodeAt(i);
    s = Math.imul(s, 16777619);
  }
  for (let i = out.length - 1; i > 0; i -= 1) {
    s = Math.imul(s ^ (s >>> 13), 1597334677);
    const j = Math.abs(s) % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function createDrillForEntry(
  entry: DrillQueueEntry,
  attemptNonce: number,
  alreadyPracticed: boolean
): ActiveDrill {
  const seed = `${entry.itemKey}:${attemptNonce}`;
  const mirrored = alreadyPracticed ? deterministicBool(seed) : false;

  if (entry.module === 'pawns') {
    const structure = PAWN_STRUCTURES.find((s) => s.id === entry.itemId) ?? PAWN_STRUCTURES[0];
    const hasBreaks =
      structure.pawnBreaks.white.length > 0 || structure.pawnBreaks.black.length > 0;
    const pickBreak = hasBreaks && (attemptNonce % 2 === 1 || deterministicBool(seed + ':b'));

    if (pickBreak) {
      const side: 'white' | 'black' =
        structure.pawnBreaks.white.length > 0 && structure.pawnBreaks.black.length > 0
          ? deterministicBool(seed + ':s')
            ? 'white'
            : 'black'
          : structure.pawnBreaks.white.length > 0
            ? 'white'
            : 'black';
      return {
        key: `${entry.itemKey}:${attemptNonce}`,
        entry,
        kind: 'pawn-break',
        mirrored,
        structure,
        breakSide: side,
      };
    }

    const distractors = deterministicShuffle(
      PAWN_STRUCTURES.filter((s) => s.id !== structure.id),
      seed + ':d'
    ).slice(0, 3);

    const choices = deterministicShuffle(
      [
        {
          id: structure.id,
          label: mirrored ? `Reversed ${structure.name}` : structure.name,
          isCorrect: true,
        },
        ...distractors.map((d) => ({
          id: d.id,
          label: mirrored ? `Reversed ${d.name}` : d.name,
          isCorrect: false,
        })),
      ],
      seed + ':c'
    );

    return {
      key: `${entry.itemKey}:${attemptNonce}`,
      entry,
      kind: 'pawn-identify',
      mirrored,
      structure,
      choices,
    };
  }

  const endgame = ENDGAMES.find((e) => e.id === entry.itemId) ?? ENDGAMES[0];
  return {
    key: `${entry.itemKey}:${attemptNonce}`,
    entry,
    kind: 'endgame-play',
    mirrored,
    endgame,
  };
}

function getMasteryPill(tier: MasteryTier) {
  switch (tier) {
    case 'mastered':
      return { label: 'Mastered', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' };
    case 'practiced':
      return { label: 'Practiced', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' };
    case 'learning':
      return { label: 'Review', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
    default:
      return { label: 'New', cls: 'bg-white/5 text-[#a39a90] border-[#2a2622]' };
  }
}

export function TrainingArena({
  initialFocus,
  onClearFocus,
  onOpenStudyItem,
}: TrainingArenaProps) {
  const {
    stats,
    progressMap,
    dueCount,
    masteredCount,
    pawnMasteredCount,
    endgameMasteredCount,
    recordAttempt,
    getItemMastery,
  } = useTraining();

  const [filter, setFilter] = useState<DrillQueueFilter>('smart');
  const [queueSeed, setQueueSeed] = useState(1);
  const [attemptNonce, setAttemptNonce] = useState(1);
  const [sessionSolved, setSessionSolved] = useState(0);

  // Snapshot queue order only when filter/seed changes so items don't jump mid-drill
  const queue = useMemo(
    () => buildSmartDrillQueue(progressMap, filter, Date.now(), queueSeed),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filter, queueSeed]
  );

  const [activeDrill, setActiveDrill] = useState<ActiveDrill>(() => {
    if (initialFocus) {
      const target = queue.find(
        (q) => q.module === initialFocus.module && q.itemId === initialFocus.slug
      );
      if (target) {
        return createDrillForEntry(target, 1, getItemMastery(target.module, target.itemId) !== 'unseen');
      }
    }
    const first = queue[0];
    return createDrillForEntry(first, 1, getItemMastery(first.module, first.itemId) !== 'unseen');
  });

  // Handle explicit focus requests from Explorer / Endgame Lab
  useEffect(() => {
    if (!initialFocus) return;
    const match =
      queue.find((q) => q.module === initialFocus.module && q.itemId === initialFocus.slug) ??
      buildSmartDrillQueue(progressMap, initialFocus.module).find(
        (q) => q.itemId === initialFocus.slug
      );
    if (match) {
      const nextNonce = attemptNonce + 1;
      setAttemptNonce(nextNonce);
      setActiveDrill(
        createDrillForEntry(match, nextNonce, getItemMastery(match.module, match.itemId) !== 'unseen')
      );
      onClearFocus?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFocus]);

  // Shared drill interaction state
  const [phase, setPhase] = useState<DrillPhase>('active');
  const [usedHint, setUsedHint] = useState(false);
  const [revealOverlays, setRevealOverlays] = useState(false);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [lastXpAwarded, setLastXpAwarded] = useState<number | null>(null);

  // Board state
  const [currentFen, setCurrentFen] = useState<string>('');
  const [lastMove, setLastMove] = useState<[Key, Key] | undefined>(undefined);
  const [orientation, setOrientation] = useState<BoardOrientation>('white');
  const [wrongArrow, setWrongArrow] = useState<BoardArrow | null>(null);
  const [hintArrow, setHintArrow] = useState<BoardArrow | null>(null);

  // Endgame Tablebase drill state
  const [tbEval, setTbEval] = useState<TablebaseResponse | null>(null);
  const [tbLoading, setTbLoading] = useState(false);
  const [tbError, setTbError] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [engineThinking, setEngineThinking] = useState(false);
  const [holdPlies, setHoldPlies] = useState(0);
  const [lastFeedback, setLastFeedback] = useState<MoveFeedback | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const replyTimerRef = useRef<number | null>(null);
  const gradedRef = useRef(false);

  const cancelAsync = useCallback(() => {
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

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const t = window.setInterval(() => {
      const rem = getTablebaseCooldownRemaining();
      setCooldownSeconds(rem);
      if (rem <= 0) setTbError(null);
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldownSeconds]);

  const effectiveBreakSide: 'white' | 'black' = useMemo(() => {
    const base = activeDrill.breakSide ?? 'white';
    if (!activeDrill.mirrored) return base;
    return base === 'white' ? 'black' : 'white';
  }, [activeDrill.breakSide, activeDrill.mirrored]);

  const effectiveEndgameUserColor: PieceColor = useMemo(() => {
    const base = activeDrill.endgame?.userColor ?? 'w';
    if (!activeDrill.mirrored) return base;
    return base === 'w' ? 'b' : 'w';
  }, [activeDrill.endgame, activeDrill.mirrored]);

  const targetBreaks: BoardArrow[] = useMemo(() => {
    if (!activeDrill.structure || activeDrill.kind !== 'pawn-break') return [];
    const baseSide = activeDrill.breakSide ?? 'white';
    const raw = activeDrill.structure.pawnBreaks[baseSide] ?? [];
    if (!activeDrill.mirrored) return raw;
    return raw.map((a) => ({
      ...a,
      orig: mirrorSquare(a.orig),
      dest: mirrorSquare(a.dest),
      brush: effectiveBreakSide === 'white' ? 'whiteBreak' : 'blackBreak',
    }));
  }, [activeDrill.structure, activeDrill.kind, activeDrill.breakSide, activeDrill.mirrored, effectiveBreakSide]);

  const finishDrill = useCallback(
    (result: 'passed' | 'failed', withHint: boolean, message: string) => {
      if (gradedRef.current) return;
      gradedRef.current = true;
      const quality = result === 'passed' ? (withHint ? 2 : 3) : 0;
      const xp = quality === 3 ? 25 : quality === 2 ? 15 : 5;
      recordAttempt(activeDrill.entry.module, activeDrill.entry.itemId, quality);
      setPhase(result);
      setRevealOverlays(true);
      setStatusMessage(message);
      setLastXpAwarded(xp);
      if (result === 'passed') {
        setSessionSolved((s) => s + 1);
      }
    },
    [activeDrill.entry.module, activeDrill.entry.itemId, recordAttempt]
  );

  // Initialize board state whenever activeDrill changes
  useEffect(() => {
    cancelAsync();
    gradedRef.current = false;
    setPhase('active');
    setUsedHint(false);
    setRevealOverlays(false);
    setSelectedChoiceId(null);
    setLastMove(undefined);
    setWrongArrow(null);
    setHintArrow(null);
    setLastXpAwarded(null);
    setHoldPlies(0);
    setLastFeedback(null);
    setTbEval(null);
    setTbError(null);

    if (activeDrill.kind === 'pawn-identify' && activeDrill.structure) {
      const baseFen = activeDrill.mirrored
        ? mirrorFen(activeDrill.structure.fen)
        : activeDrill.structure.fen;
      setCurrentFen(toPawnSkeletonFen(baseFen));
      setOrientation(activeDrill.mirrored ? 'black' : 'white');
      setStatusMessage('Identify this pawn skeleton from the 4 options on the right.');
    } else if (activeDrill.kind === 'pawn-break' && activeDrill.structure) {
      const baseFen = activeDrill.mirrored
        ? mirrorFen(activeDrill.structure.fen)
        : activeDrill.structure.fen;
      setCurrentFen(baseFen);
      setOrientation(effectiveBreakSide);
      setStatusMessage(
        `Play a thematic ${effectiveBreakSide === 'white' ? 'White' : 'Black'} pawn break on the board.`
      );
    } else if (activeDrill.kind === 'endgame-play' && activeDrill.endgame) {
      const startFen = activeDrill.mirrored
        ? mirrorFen(activeDrill.endgame.fen)
        : activeDrill.endgame.fen;
      const side = activeDrill.mirrored
        ? activeDrill.endgame.userColor === 'w'
          ? 'b'
          : 'w'
        : activeDrill.endgame.userColor;
      setCurrentFen(startFen);
      setOrientation(side === 'w' ? 'white' : 'black');
      setStatusMessage(
        `Hold ${HOLD_PLIES_TARGET} consecutive optimal moves to ${
          activeDrill.endgame.expectedOutcome === 'win' ? 'win' : 'draw'
        }.`
      );

      if (countPieces(startFen) <= 7) {
        setTbLoading(true);
        const controller = new AbortController();
        abortRef.current = controller;
        fetchTablebase(startFen, controller.signal)
          .then((res) => {
            if (!controller.signal.aborted) {
              setTbEval(res);
              setTbLoading(false);
            }
          })
          .catch((err) => {
            if (controller.signal.aborted) return;
            setTbLoading(false);
            if (err instanceof TablebaseRateLimitError) {
              setCooldownSeconds(err.retryAfterSeconds);
              setTbError(err.message);
            } else {
              setTbError(
                err instanceof Error ? err.message : 'Unable to reach Lichess Tablebase.'
              );
            }
          });
      }
    }

    return () => {
      cancelAsync();
    };
  }, [activeDrill, cancelAsync, effectiveBreakSide]);

  const handleSelectFilter = useCallback(
    (next: DrillQueueFilter) => {
      setFilter(next);
      const nextSeed = next === 'random' ? queueSeed + 1 : queueSeed;
      setQueueSeed(nextSeed);
      const nextQueue = buildSmartDrillQueue(progressMap, next, Date.now(), nextSeed);
      const first = nextQueue[0];
      if (first) {
        const nextNonce = attemptNonce + 1;
        setAttemptNonce(nextNonce);
        setActiveDrill(
          createDrillForEntry(first, nextNonce, getItemMastery(first.module, first.itemId) !== 'unseen')
        );
      }
    },
    [queueSeed, progressMap, attemptNonce, getItemMastery]
  );

  const handleSelectQueueEntry = useCallback(
    (entry: DrillQueueEntry) => {
      const nextNonce = attemptNonce + 1;
      setAttemptNonce(nextNonce);
      setActiveDrill(
        createDrillForEntry(entry, nextNonce, getItemMastery(entry.module, entry.itemId) !== 'unseen')
      );
    },
    [attemptNonce, getItemMastery]
  );

  const handleNextDrill = useCallback(() => {
    const freshQueue = buildSmartDrillQueue(progressMap, filter, Date.now(), queueSeed);
    const nextEntry =
      freshQueue.find((q) => q.itemKey !== activeDrill.entry.itemKey) ?? freshQueue[0];
    if (!nextEntry) return;
    const nextNonce = attemptNonce + 1;
    setAttemptNonce(nextNonce);
    setActiveDrill(
      createDrillForEntry(
        nextEntry,
        nextNonce,
        getItemMastery(nextEntry.module, nextEntry.itemId) !== 'unseen'
      )
    );
  }, [progressMap, filter, queueSeed, activeDrill.entry.itemKey, attemptNonce, getItemMastery]);

  const handleRetryDrill = useCallback(() => {
    const nextNonce = attemptNonce + 1;
    setAttemptNonce(nextNonce);
    setActiveDrill(createDrillForEntry(activeDrill.entry, nextNonce, activeDrill.mirrored));
  }, [attemptNonce, activeDrill.entry, activeDrill.mirrored]);

  const handleAnswerChoice = useCallback(
    (choice: { id: string; label: string; isCorrect: boolean }) => {
      if (phase !== 'active') return;
      setSelectedChoiceId(choice.id);
      if (choice.isCorrect) {
        finishDrill('passed', usedHint, `Correct! That skeleton is ${choice.label}.`);
      } else {
        const correctLabel =
          activeDrill.choices?.find((c) => c.isCorrect)?.label ??
          activeDrill.structure?.name ??
          'this structure';
        finishDrill('failed', usedHint, `Not quite — that skeleton is ${correctLabel}.`);
      }
    },
    [phase, usedHint, finishDrill, activeDrill.choices, activeDrill.structure]
  );

  const handleHint = useCallback(() => {
    setUsedHint(true);
    if (activeDrill.kind === 'pawn-identify' && activeDrill.structure) {
      setStatusMessage(`Hint: Common category — ${activeDrill.structure.category} (${activeDrill.structure.ecoHint}).`);
    } else if (activeDrill.kind === 'pawn-break' && targetBreaks[0]) {
      setHintArrow({
        orig: targetBreaks[0].orig,
        dest: targetBreaks[0].dest,
        brush: 'hint',
        label: 'Break',
      });
      setStatusMessage(
        `Hint: Highlighted a key ${effectiveBreakSide === 'white' ? 'White' : 'Black'} pawn break.`
      );
    } else if (activeDrill.kind === 'endgame-play' && tbEval?.moves?.[0]) {
      const best = tbEval.moves[0];
      if (best.uci.length >= 4) {
        setHintArrow({
          orig: best.uci.slice(0, 2) as Key,
          dest: best.uci.slice(2, 4) as Key,
          brush: 'hint',
          label: best.san,
        });
        setStatusMessage(`Hint: Consider ${best.san} (${formatWDL(normalizeCategory(tbEval.category))}).`);
      }
    }
  }, [activeDrill.kind, activeDrill.structure, targetBreaks, effectiveBreakSide, tbEval]);

  const handleBoardMove = useCallback(
    async (orig: Key, dest: Key) => {
      if (phase !== 'active') return;

      if (activeDrill.kind === 'pawn-break' && activeDrill.structure) {
        const moved = applyFlexibleMove(currentFen, orig, dest);
        if (!moved) return;

        const isMatch = targetBreaks.some((b) => b.orig === orig && b.dest === dest);
        setLastMove([orig, dest]);

        if (isMatch) {
          setCurrentFen(moved.fen);
          setWrongArrow(null);
          setHintArrow(null);
          finishDrill(
            'passed',
            usedHint,
            `Great find! ${moved.san} is a signature ${
              effectiveBreakSide === 'white' ? 'White' : 'Black'
            } pawn break.`
          );
        } else {
          setWrongArrow({ orig, dest, brush: 'red', label: 'Try again' });
          setStatusMessage(
            `${moved.san} isn't the thematic break here — look for a pawn push challenging the center or chain.`
          );
          if (!usedHint) {
            setUsedHint(true);
          }
        }
        return;
      }

      if (activeDrill.kind === 'endgame-play' && activeDrill.endgame) {
        if (engineThinking || tbLoading) return;
        let moveRes;
        let fenAfterUser = '';
        let playedUci = '';

        try {
          const c = new Chess(currentFen);
          if (c.turn() !== effectiveEndgameUserColor) return;
          const piece = c.get(orig as Parameters<Chess['get']>[0]);
          const isPromo =
            piece?.type === 'p' &&
            ((piece.color === 'w' && dest[1] === '8') || (piece.color === 'b' && dest[1] === '1'));
          moveRes = c.move({
            from: orig,
            to: dest,
            ...(isPromo ? { promotion: 'q' } : {}),
          });
          if (!moveRes) return;
          fenAfterUser = c.fen();
          playedUci = `${moveRes.from}${moveRes.to}${moveRes.promotion ?? ''}`;
        } catch {
          return;
        }

        const prevEval = tbEval;
        setCurrentFen(fenAfterUser);
        setLastMove([orig, dest]);
        setHintArrow(null);

        const afterChess = new Chess(fenAfterUser);
        if (afterChess.isGameOver()) {
          const achievedWin = afterChess.isCheckmate();
          const ok =
            activeDrill.endgame.expectedOutcome === 'win' ? achievedWin : !achievedWin;
          finishDrill(
            ok ? 'passed' : 'failed',
            usedHint,
            achievedWin
              ? 'Checkmate! Drill mastered.'
              : ok
                ? 'Game drawn — target outcome achieved!'
                : 'Ended in a draw instead of the theoretical win.'
          );
          return;
        }

        if (countPieces(fenAfterUser) > 7) return;

        setEngineThinking(true);
        const controller = new AbortController();
        abortRef.current = controller;

        try {
          const postEval = await fetchTablebase(fenAfterUser, controller.signal);
          if (controller.signal.aborted || !postEval) {
            setEngineThinking(false);
            return;
          }

          let feedback: MoveFeedback | null = null;
          if (prevEval) {
            feedback = evaluateUserMove(prevEval, postEval, playedUci);
            setLastFeedback(feedback);
          }

          if (feedback?.severity === 'blunder') {
            setTbEval(postEval);
            setEngineThinking(false);
            finishDrill(
              'failed',
              usedHint,
              `${feedback.title} — overlays revealed below so you can review the technique.`
            );
            return;
          }

          const nextHold = holdPlies + 1;
          setHoldPlies(nextHold);

          if (nextHold >= HOLD_PLIES_TARGET) {
            setTbEval(postEval);
            setEngineThinking(false);
            finishDrill(
              'passed',
              usedHint,
              `Passed! ${HOLD_PLIES_TARGET} consecutive Tablebase-accurate moves held the ${
                activeDrill.endgame.expectedOutcome === 'win' ? 'win' : 'draw'
              }.`
            );
            return;
          }

          const reply = postEval.moves[0];
          if (!reply || reply.uci.length < 4) {
            setTbEval(postEval);
            setEngineThinking(false);
            finishDrill('passed', usedHint, 'Position cleanly converted!');
            return;
          }

          setStatusMessage(
            `${moveRes.san} held the ${activeDrill.endgame.expectedOutcome}! (${nextHold}/${HOLD_PLIES_TARGET})`
          );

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
              if (engineMove) {
                const fenAfterEngine = c2.fen();
                setCurrentFen(fenAfterEngine);
                setLastMove([from, to]);
                if (!c2.isGameOver()) {
                  const nextEval = await fetchTablebase(fenAfterEngine, controller.signal);
                  if (!controller.signal.aborted) setTbEval(nextEval);
                } else {
                  const isDraw = !c2.isCheckmate();
                  finishDrill(
                    activeDrill.endgame?.expectedOutcome === 'draw' && isDraw
                      ? 'passed'
                      : 'failed',
                    usedHint,
                    c2.isCheckmate() ? 'Checkmated by Tablebase.' : 'Game drawn!'
                  );
                }
              }
            } catch {
              // Ignore unexpected engine reply failure
            } finally {
              if (!controller.signal.aborted) setEngineThinking(false);
            }
          }, 260);
        } catch (err) {
          if (controller.signal.aborted) return;
          setEngineThinking(false);
          if (err instanceof TablebaseRateLimitError) {
            setCooldownSeconds(err.retryAfterSeconds);
            setTbError(err.message);
          } else {
            setTbError(
              err instanceof Error ? err.message : 'Unable to reach Lichess Tablebase.'
            );
          }
        }
      }
    },
    [
      phase,
      activeDrill.kind,
      activeDrill.structure,
      activeDrill.endgame,
      currentFen,
      targetBreaks,
      effectiveBreakSide,
      effectiveEndgameUserColor,
      usedHint,
      finishDrill,
      engineThinking,
      tbLoading,
      tbEval,
      holdPlies,
    ]
  );

  const chessState = useMemo(() => {
    if (!currentFen || activeDrill.kind === 'pawn-identify') {
      return {
        dests: new Map<Key, Key[]>(),
        turn: 'white' as const,
        inCheck: false,
      };
    }
    if (activeDrill.kind === 'pawn-break') {
      return {
        dests: getBothSidesLegalDests(currentFen),
        turn: effectiveBreakSide,
        inCheck: false,
      };
    }
    try {
      const c = new Chess(currentFen);
      return {
        dests: getLegalDests(c),
        turn: c.turn() === 'w' ? ('white' as const) : ('black' as const),
        inCheck: c.inCheck(),
      };
    } catch {
      return {
        dests: new Map<Key, Key[]>(),
        turn: 'white' as const,
        inCheck: false,
      };
    }
  }, [currentFen, activeDrill.kind, effectiveBreakSide]);

  const arrows: BoardArrow[] = useMemo(() => {
    const out: BoardArrow[] = [];
    if (activeDrill.kind === 'pawn-break' && revealOverlays) {
      out.push(...targetBreaks);
    }
    if (activeDrill.kind === 'pawn-identify' && revealOverlays && activeDrill.structure) {
      const base = [
        ...activeDrill.structure.pawnBreaks.white,
        ...activeDrill.structure.pawnBreaks.black,
      ];
      out.push(
        ...(activeDrill.mirrored
          ? base.map((a) => ({
              ...a,
              orig: mirrorSquare(a.orig),
              dest: mirrorSquare(a.dest),
            }))
          : base)
      );
    }
    if (activeDrill.kind === 'endgame-play' && revealOverlays && activeDrill.endgame) {
      const ovs = activeDrill.mirrored
        ? mirrorOverlays(activeDrill.endgame.overlays)
        : activeDrill.endgame.overlays;
      for (const ov of ovs) {
        if (ov.arrows) out.push(...ov.arrows);
      }
    }
    if (hintArrow) out.push(hintArrow);
    if (wrongArrow && phase === 'active') out.push(wrongArrow);
    return out;
  }, [activeDrill, revealOverlays, targetBreaks, hintArrow, wrongArrow, phase]);

  const highlights: SquareHighlight[] = useMemo(() => {
    if (!revealOverlays) return [];
    if (activeDrill.structure) {
      const w = activeDrill.structure.outposts.white.map((sq) => ({
        square: activeDrill.mirrored ? mirrorSquare(sq) : sq,
        tone: 'outpost-white' as const,
      }));
      const b = activeDrill.structure.outposts.black.map((sq) => ({
        square: activeDrill.mirrored ? mirrorSquare(sq) : sq,
        tone: 'outpost-black' as const,
      }));
      return [...w, ...b];
    }
    if (activeDrill.endgame) {
      const ovs = activeDrill.mirrored
        ? mirrorOverlays(activeDrill.endgame.overlays)
        : activeDrill.endgame.overlays;
      const list: SquareHighlight[] = [];
      for (const ov of ovs) {
        if (ov.squares) list.push(...ov.squares);
      }
      return list;
    }
    return [];
  }, [activeDrill, revealOverlays]);

  const canMoveNow =
    phase === 'active' &&
    (activeDrill.kind === 'pawn-break' ||
      (activeDrill.kind === 'endgame-play' &&
        !engineThinking &&
        !tbLoading &&
        chessState.turn === (effectiveEndgameUserColor === 'w' ? 'white' : 'black')));

  const totalItems = PAWN_STRUCTURES.length + ENDGAMES.length;
  const overallPct = Math.round((masteredCount / totalItems) * 100);
  const pawnPct = Math.round((pawnMasteredCount / PAWN_STRUCTURES.length) * 100);
  const endgamePct = Math.round((endgameMasteredCount / ENDGAMES.length) * 100);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[260px_minmax(0,1fr)_360px] gap-5 items-start">
      {/* LEFT SIDEBAR: Mastery Dashboard & Queue */}
      <aside className="min-w-0 space-y-4 lg:col-span-2 xl:col-span-1 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
        <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#a39a90]">
              Mastery Dashboard
            </h2>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
              {overallPct}%
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-[#2a2622] bg-[#11100f] px-1.5 py-2">
              <div className="flex items-center justify-center gap-0.5 text-amber-400 font-mono text-sm font-bold">
                <Flame className="h-3.5 w-3.5" />
                {stats.currentStreak}
              </div>
              <div className="text-[10px] text-[#766d64]">Streak</div>
            </div>
            <div className="rounded-lg border border-[#2a2622] bg-[#11100f] px-1.5 py-2">
              <div className="font-mono text-sm font-bold text-amber-300">{dueCount}</div>
              <div className="text-[10px] text-[#766d64]">Due</div>
            </div>
            <div className="rounded-lg border border-[#2a2622] bg-[#11100f] px-1.5 py-2">
              <div className="font-mono text-sm font-bold text-sky-300">{stats.xp}</div>
              <div className="text-[10px] text-[#766d64]">XP</div>
            </div>
          </div>

          <div className="space-y-2.5 text-[11px]">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[#a39a90]">Pawn Structures</span>
                <span className="font-mono text-[#c8bfb4]">
                  {pawnMasteredCount}/{PAWN_STRUCTURES.length}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                  style={{ width: `${pawnPct}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[#a39a90]">Endgames</span>
                <span className="font-mono text-[#c8bfb4]">
                  {endgameMasteredCount}/{ENDGAMES.length}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-400 transition-all duration-300"
                  style={{ width: `${endgamePct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[#2a2622] pt-2.5 text-[11px] text-[#766d64]">
            <span>Session solved</span>
            <span className="font-mono font-semibold text-emerald-300">{sessionSolved}</span>
          </div>
        </div>

        {/* Queue Mode Selector */}
        <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-3 space-y-2.5">
          <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#a39a90]">
            Drill Queue
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'smart', label: 'Smart Review', icon: Sparkles },
                { id: 'pawns', label: 'Pawns Only', icon: Target },
                { id: 'endgames', label: 'Endgames', icon: Trophy },
                { id: 'random', label: 'Random Mix', icon: Shuffle },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectFilter(opt.id)}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-all cursor-pointer ${
                    active
                      ? 'border-[#d96b38] bg-emerald-500/15 text-emerald-200'
                      : 'border-[#2a2622] bg-white/[0.03] text-[#a39a90] hover:text-[#e5ddd2]'
                  }`}
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="max-h-56 overflow-y-auto space-y-1 pt-1">
            {queue.slice(0, 12).map((q) => {
              const active = q.itemKey === activeDrill.entry.itemKey;
              const tier = getItemMastery(q.module, q.itemId);
              const pill = getMasteryPill(tier);
              return (
                <button
                  key={q.itemKey}
                  type="button"
                  onClick={() => handleSelectQueueEntry(q)}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#d96b38] bg-[#211e1b] text-[#f2ece4]'
                      : 'border-transparent hover:border-[#2a2622] hover:bg-white/[0.04] text-[#c8bfb4]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium truncate">{q.title}</span>
                    <span
                      className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase ${pill.cls}`}
                    >
                      {q.isDue ? 'Due' : pill.label}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#766d64] truncate">
                    {q.module === 'pawns' ? 'Pawn Structure' : q.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* CENTER: Fixed-height drill header/banner + Interactive ChessBoard */}
      <section className="min-w-0 flex flex-col items-center gap-3">
        <div className="w-full max-w-[540px] min-h-[68px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-lg border border-[#2a2622] bg-[#181614] px-3.5 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  activeDrill.kind === 'endgame-play'
                    ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                    : activeDrill.kind === 'pawn-break'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                      : 'border-[#d96b38]/50 bg-[#d96b38]/15 text-[#f2ece4]'
                }`}
              >
                {activeDrill.kind === 'pawn-identify'
                  ? 'Identify'
                  : activeDrill.kind === 'pawn-break'
                    ? 'Find Break'
                    : 'Endgame Drill'}
              </span>
              {activeDrill.mirrored && (
                <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-[#d96b38]/50 bg-[#d96b38]/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#f2ece4]">
                  <Repeat className="h-2.5 w-2.5" />
                  Reversed
                </span>
              )}
            </div>
            <h1 className="mt-1 text-base font-semibold text-[#f2ece4] truncate">
              {activeDrill.kind === 'pawn-identify' && phase === 'active'
                ? 'Which Pawn Skeleton Is This?'
                : activeDrill.entry.title}
            </h1>
          </div>

          <button
            type="button"
            onClick={handleNextDrill}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#3b352f] bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#e5ddd2] hover:bg-white/10 transition-colors cursor-pointer"
          >
            Skip
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Fixed-height Feedback Banner (h-[56px] keeps .cg-host locked at 0px shift) */}
        <div
          className={`w-full max-w-[540px] h-[56px] rounded-lg border px-3.5 text-xs flex items-center gap-2.5 overflow-hidden transition-colors ${
            phase === 'passed'
              ? 'border-[#d96b38] bg-emerald-500/15 text-emerald-100'
              : phase === 'failed'
                ? 'border-rose-500/50 bg-rose-500/15 text-rose-100'
                : tbError
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-100'
                  : 'border-[#2a2622] bg-[#181614] text-[#c8bfb4]'
          }`}
        >
          {tbLoading || engineThinking ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-400" />
          ) : phase === 'passed' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : phase === 'failed' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-sky-400" />
          )}
          <div className="min-w-0 flex-1 leading-tight">
            <div className="font-medium truncate">
              {cooldownSeconds > 0
                ? `Tablebase cooldown (${cooldownSeconds}s)...`
                : tbError
                  ? tbError
                  : engineThinking
                    ? 'Tablebase computing reply...'
                    : statusMessage}
            </div>
            <div className="text-[11px] opacity-80 truncate mt-0.5">
              {phase !== 'active' && lastXpAwarded !== null
                ? `+${lastXpAwarded} XP earned · Streak: ${stats.currentStreak} day${
                    stats.currentStreak === 1 ? '' : 's'
                  }`
                : activeDrill.kind === 'endgame-play' && lastFeedback
                  ? lastFeedback.title
                  : activeDrill.kind === 'pawn-break'
                    ? `Drag a ${effectiveBreakSide === 'white' ? 'White' : 'Black'} pawn to play the key break`
                    : activeDrill.kind === 'pawn-identify'
                      ? 'Analyze the center pawn tension (files c–f)'
                      : 'Optimal moves hold the theoretical WDL verdict'}
            </div>
          </div>
        </div>

        <ChessBoard
          fen={currentFen}
          skeletonMode={activeDrill.kind === 'pawn-identify'}
          orientation={orientation}
          turnColor={chessState.turn}
          dests={chessState.dests}
          movableColor={
            canMoveNow
              ? activeDrill.kind === 'pawn-break'
                ? 'both'
                : effectiveEndgameUserColor === 'w'
                  ? 'white'
                  : 'black'
              : undefined
          }
          lastMove={lastMove}
          inCheck={chessState.inCheck}
          arrows={arrows}
          highlights={highlights}
          viewOnly={!canMoveNow}
          onMove={handleBoardMove}
          className="max-w-[504px]"
        />

        {/* Controls Bar */}
        <div className="w-full max-w-[540px] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleHint}
              disabled={phase !== 'active'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 cursor-pointer"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              Hint
            </button>
            <button
              type="button"
              onClick={() => {
                setUsedHint(true);
                setRevealOverlays((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2622] bg-[#181614] px-2.5 py-1.5 text-xs font-medium text-[#c8bfb4] hover:border-[#3b352f] hover:text-[#f2ece4] cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              {revealOverlays ? 'Hide Overlays' : 'Overlays'}
            </button>
            <button
              type="button"
              onClick={handleRetryDrill}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2622] bg-[#181614] px-2.5 py-1.5 text-xs font-medium text-[#c8bfb4] hover:border-[#3b352f] hover:text-[#f2ece4] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
          {phase !== 'active' && (
            <button
              type="button"
              onClick={handleNextDrill}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
            >
              Next Drill
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </section>

      {/* RIGHT PANEL: Prompt, Multiple Choice / Progress, Review Summary */}
      <aside className="min-w-0 space-y-4">
        <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-4 space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#a39a90]">
            <Zap className="h-3.5 w-3.5 text-amber-400" />
            Active Challenge
          </div>

          {activeDrill.kind === 'pawn-identify' && activeDrill.choices && (
            <div className="space-y-2">
              <p className="text-xs text-[#c8bfb4] leading-relaxed">
                Study the pawn chain (non-pawn pieces are hidden). Which classic structure matches
                this skeleton?
              </p>
              <div className="space-y-2 pt-1">
                {activeDrill.choices.map((choice) => {
                  const chosen = selectedChoiceId === choice.id;
                  let cls =
                    'border-[#2a2622] bg-[#11100f] text-[#e5ddd2] hover:border-sky-400/50 hover:bg-white/[0.04]';
                  if (phase !== 'active') {
                    if (choice.isCorrect) {
                      cls = 'border-emerald-500/60 bg-emerald-500/20 text-emerald-100';
                    } else if (chosen) {
                      cls = 'border-rose-500/60 bg-rose-500/20 text-rose-100';
                    } else {
                      cls = 'border-[#2a2622] bg-[#11100f] text-[#766d64]';
                    }
                  }
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      disabled={phase !== 'active'}
                      onClick={() => handleAnswerChoice(choice)}
                      className={`w-full rounded-lg border px-3.5 py-2.5 text-left text-xs font-semibold transition-all cursor-pointer disabled:cursor-default ${cls}`}
                    >
                      {choice.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeDrill.kind === 'pawn-break' && (
            <div className="space-y-2.5">
              <p className="text-xs text-[#c8bfb4] leading-relaxed">
                In the <span className="font-semibold text-[#f2ece4]">{activeDrill.entry.title}</span>,
                find and play a key thematic pawn break for{' '}
                <span
                  className={`font-semibold ${
                    effectiveBreakSide === 'white' ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {effectiveBreakSide === 'white' ? 'White' : 'Black'}
                </span>{' '}
                directly on the board.
              </p>
              <div className="rounded-lg border border-[#2a2622] bg-[#11100f] p-3 text-[11px] text-[#a39a90]">
                Tip: Using <span className="text-amber-300">Hint</span> or playing a wrong push
                still awards credit when solved, with reduced XP.
              </div>
            </div>
          )}

          {activeDrill.kind === 'endgame-play' && activeDrill.endgame && (
            <div className="space-y-3">
              <p className="text-xs text-[#c8bfb4] leading-relaxed">
                Play as{' '}
                <span className="font-semibold text-[#f2ece4]">
                  {effectiveEndgameUserColor === 'w' ? 'White' : 'Black'}
                </span>{' '}
                and{' '}
                <span className="font-semibold text-emerald-300">
                  {activeDrill.endgame.expectedOutcome === 'win'
                    ? 'convert the win'
                    : 'hold the draw'}
                </span>{' '}
                against the perfect Lichess Tablebase. Overlays stay hidden until you finish or
                request a hint.
              </p>

              <div className="rounded-lg border border-[#2a2622] bg-[#11100f] p-3">
                <div className="flex items-center justify-between text-[11px] text-[#a39a90] mb-2">
                  <span>Accuracy Streak</span>
                  <span className="font-mono font-semibold text-[#f2ece4]">
                    {holdPlies} / {HOLD_PLIES_TARGET}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {Array.from({ length: HOLD_PLIES_TARGET }).map((_, i) => (
                    <div
                      key={i}
                      className={`h-2 rounded-full transition-colors ${
                        i < holdPlies
                          ? 'bg-emerald-400'
                          : phase === 'failed'
                            ? 'bg-rose-500/40'
                            : 'bg-white/10'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Post-Drill Review Card */}
        {phase !== 'active' && (
          <div className="rounded-lg border border-[#2a2622] bg-[#181614] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#a39a90]">
                Takeaway &amp; Next Step
              </h3>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                  phase === 'passed'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {phase === 'passed' ? 'Passed' : 'Needs Review'}
              </span>
            </div>

            {activeDrill.structure && (
              <>
                <p className="text-xs text-[#c8bfb4] leading-relaxed">
                  {activeDrill.structure.summary}
                </p>
                {activeDrill.structure.pawnBreaks.notes[0] && (
                  <p className="text-[11px] text-emerald-200/90 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-2.5">
                    • {activeDrill.structure.pawnBreaks.notes[0]}
                  </p>
                )}
              </>
            )}

            {activeDrill.endgame && (
              <>
                <p className="text-xs text-[#c8bfb4] leading-relaxed">
                  {activeDrill.endgame.summary}
                </p>
                <ul className="space-y-1 text-[11px] text-[#c8bfb4] list-disc pl-4">
                  {activeDrill.endgame.keyPrinciples.slice(0, 2).map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleNextDrill}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
              >
                Next Drill
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              {onOpenStudyItem && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenStudyItem(activeDrill.entry.module, activeDrill.entry.itemId)
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3b352f] bg-white/5 px-3 py-2 text-xs font-semibold text-[#e5ddd2] hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Compass className="h-3.5 w-3.5" />
                  Study
                </button>
              )}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
