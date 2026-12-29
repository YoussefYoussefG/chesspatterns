import { ENDGAMES } from '@/data/endgames';
import { PAWN_STRUCTURES } from '@/data/pawnStructures';
import type {
  DrillQuality,
  DrillQueueEntry,
  DrillQueueFilter,
  ItemProgress,
  MasteryTier,
  TrainingModule,
  UserTrainingStats,
} from '@/types/training';

const DAY_MS = 24 * 60 * 60 * 1000;
const LEITNER_INTERVAL_DAYS = [0, 1, 3, 7, 21] as const;

export const LOCAL_GUEST_UID = 'local-guest';

export function makeItemKey(module: TrainingModule, itemId: string): string {
  return `${module}_${itemId}`;
}

export function formatLocalDateKey(timestamp: number = Date.now()): string {
  const d = new Date(timestamp);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() - 1);
  return formatLocalDateKey(dt.getTime());
}

export function createEmptyStats(uid: string = LOCAL_GUEST_UID, now: number = Date.now()): UserTrainingStats {
  return {
    uid,
    currentStreak: 0,
    bestStreak: 0,
    lastPracticeDate: '',
    totalAttempts: 0,
    totalSolved: 0,
    xp: 0,
    updatedAt: now,
  };
}

export function computeMasteryTier(
  box: number,
  successes: number,
  correctStreak: number
): Exclude<MasteryTier, 'unseen'> {
  if (box >= 2 && correctStreak >= 2) return 'mastered';
  if (box >= 1 && successes >= 1) return 'practiced';
  return 'learning';
}

export function gradeAttempt(
  existing: ItemProgress | undefined,
  params: {
    module: TrainingModule;
    itemId: string;
    quality: DrillQuality;
    now?: number;
  }
): ItemProgress {
  const now = params.now ?? Date.now();
  const itemKey = makeItemKey(params.module, params.itemId);
  const prevBox = existing?.box ?? 0;
  const prevEase = existing?.easeFactor ?? 2.5;
  const prevAttempts = existing?.attempts ?? 0;
  const prevSuccesses = existing?.successes ?? 0;
  const prevStreak = existing?.correctStreak ?? 0;

  let box = prevBox;
  let easeFactor = prevEase;
  let intervalDays = 0;
  let nextReviewAt = now;
  let successes = prevSuccesses;
  let correctStreak = prevStreak;

  if (params.quality === 3) {
    box = Math.min(4, prevBox + 1);
    correctStreak = prevStreak + 1;
    successes = prevSuccesses + 1;
    easeFactor = Math.min(3.0, Math.round((prevEase + 0.1) * 100) / 100);
    const baseInterval = LEITNER_INTERVAL_DAYS[box] ?? 21;
    intervalDays = box === 4 ? Math.min(365, Math.round(baseInterval * (easeFactor / 2.5))) : baseInterval;
    nextReviewAt = now + intervalDays * DAY_MS;
  } else if (params.quality === 2) {
    box = Math.max(1, prevBox);
    correctStreak = Math.max(1, prevStreak);
    successes = prevSuccesses + 1;
    easeFactor = Math.max(1.3, Math.round((prevEase - 0.05) * 100) / 100);
    intervalDays = 1;
    nextReviewAt = now + DAY_MS;
  } else {
    box = 0;
    correctStreak = 0;
    easeFactor = Math.max(1.3, Math.round((prevEase - 0.2) * 100) / 100);
    intervalDays = 0;
    nextReviewAt = now + 10 * 60 * 1000;
  }

  const attempts = Math.min(100000, prevAttempts + 1);
  const clampedSuccesses = Math.min(100000, successes);
  const clampedStreak = Math.min(100000, correctStreak);

  return {
    itemKey,
    itemId: params.itemId,
    module: params.module,
    box,
    easeFactor,
    intervalDays,
    nextReviewAt,
    lastReviewedAt: now,
    attempts,
    successes: clampedSuccesses,
    correctStreak: clampedStreak,
    masteryTier: computeMasteryTier(box, clampedSuccesses, clampedStreak),
    updatedAt: now,
  };
}

export function updateDailyStreak(
  prevStats: UserTrainingStats | null | undefined,
  uid: string,
  quality: DrillQuality,
  now: number = Date.now()
): UserTrainingStats {
  const base = prevStats ?? createEmptyStats(uid, now);
  const today = formatLocalDateKey(now);
  const yesterday = getPreviousDateKey(today);

  let currentStreak = base.currentStreak;
  if (!base.lastPracticeDate) {
    currentStreak = 1;
  } else if (base.lastPracticeDate === today) {
    currentStreak = Math.max(1, base.currentStreak);
  } else if (base.lastPracticeDate === yesterday) {
    currentStreak = base.currentStreak + 1;
  } else {
    currentStreak = 1;
  }

  const xpDelta = quality === 3 ? 25 : quality === 2 ? 15 : 5;
  const solvedDelta = quality >= 2 ? 1 : 0;

  return {
    uid,
    currentStreak: Math.min(10000, currentStreak),
    bestStreak: Math.min(10000, Math.max(base.bestStreak, currentStreak)),
    lastPracticeDate: today,
    totalAttempts: Math.min(1000000, base.totalAttempts + 1),
    totalSolved: Math.min(1000000, base.totalSolved + solvedDelta),
    xp: Math.min(10000000, base.xp + xpDelta),
    updatedAt: now,
  };
}

export function isItemDue(progress: ItemProgress | undefined, now: number = Date.now()): boolean {
  if (!progress) return false;
  return progress.box === 0 || progress.nextReviewAt <= now;
}

export function getMasteryTier(progress: ItemProgress | undefined): MasteryTier {
  return progress ? progress.masteryTier : 'unseen';
}

export function countDueItems(
  progressMap: Record<string, ItemProgress>,
  now: number = Date.now()
): number {
  let count = 0;
  for (const item of Object.values(progressMap)) {
    if (isItemDue(item, now)) count += 1;
  }
  return count;
}

const DIFFICULTY_RANK: Record<string, number> = {
  Fundamental: 0,
  Intermediate: 1,
  'Essential Technique': 2,
};

function seededOrder(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export function buildSmartDrillQueue(
  progressMap: Record<string, ItemProgress>,
  filter: DrillQueueFilter = 'smart',
  now: number = Date.now(),
  randomSeed?: number
): DrillQueueEntry[] {
  const pawnEntries: DrillQueueEntry[] = PAWN_STRUCTURES.map((s, idx) => {
    const itemKey = makeItemKey('pawns', s.id);
    const prog = progressMap[itemKey];
    const masteryTier = getMasteryTier(prog);
    const due = isItemDue(prog, now);
    const priority = due
      ? prog?.box === 0
        ? 0
        : 10
      : masteryTier === 'unseen'
        ? 20 + (idx % 10)
        : masteryTier === 'learning'
          ? 15
          : masteryTier === 'practiced'
            ? 40
            : 60;
    return {
      itemKey,
      module: 'pawns',
      itemId: s.id,
      title: s.shortName,
      subtitle: s.category,
      difficulty: 'Structure',
      masteryTier,
      isDue: due,
      priority,
    };
  });

  const endgameEntries: DrillQueueEntry[] = ENDGAMES.map((e, idx) => {
    const itemKey = makeItemKey('endgames', e.id);
    const prog = progressMap[itemKey];
    const masteryTier = getMasteryTier(prog);
    const due = isItemDue(prog, now);
    const diffScore = DIFFICULTY_RANK[e.difficulty] ?? 1;
    const priority = due
      ? prog?.box === 0
        ? 0
        : 10
      : masteryTier === 'unseen'
        ? 20 + diffScore * 4 + (idx % 4)
        : masteryTier === 'learning'
          ? 15
          : masteryTier === 'practiced'
            ? 40 + diffScore
            : 60 + diffScore;
    return {
      itemKey,
      module: 'endgames',
      itemId: e.id,
      title: e.name,
      subtitle: e.category,
      difficulty: e.difficulty,
      masteryTier,
      isDue: due,
      priority,
    };
  });

  if (filter === 'pawns') {
    return pawnEntries.sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title));
  }

  if (filter === 'endgames') {
    return endgameEntries.sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title));
  }

  if (filter === 'random') {
    const all = [...pawnEntries, ...endgameEntries];
    const salt = String(randomSeed ?? Math.floor(now / 60000));
    return all.sort((a, b) => seededOrder(salt + a.itemKey) - seededOrder(salt + b.itemKey));
  }

  // Smart Review: interleave due, unseen, practiced, and mastered across both modules
  const sortedPawns = [...pawnEntries].sort((a, b) => a.priority - b.priority);
  const sortedEndgames = [...endgameEntries].sort((a, b) => a.priority - b.priority);
  const interleaved: DrillQueueEntry[] = [];
  const maxLen = Math.max(sortedPawns.length, sortedEndgames.length);

  for (let i = 0; i < maxLen; i += 1) {
    const p = sortedPawns[i];
    const e = sortedEndgames[i];
    if (p && e) {
      if (p.priority <= e.priority) {
        interleaved.push(p, e);
      } else {
        interleaved.push(e, p);
      }
    } else if (p) {
      interleaved.push(p);
    } else if (e) {
      interleaved.push(e);
    }
  }

  return interleaved.sort((a, b) => {
    // Keep strictly due items pinned at the very front
    if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
    // Keep unseen before practiced/mastered
    const aUnseen = a.masteryTier === 'unseen' ? 0 : 1;
    const bUnseen = b.masteryTier === 'unseen' ? 0 : 1;
    if (!a.isDue && !b.isDue && aUnseen !== bUnseen) return aUnseen - bUnseen;
    return 0;
  });
}

export function mergeProgressMaps(
  local: Record<string, ItemProgress>,
  remote: Record<string, ItemProgress>
): Record<string, ItemProgress> {
  const merged: Record<string, ItemProgress> = { ...remote };
  for (const [key, localItem] of Object.entries(local)) {
    const remoteItem = merged[key];
    if (!remoteItem) {
      merged[key] = localItem;
      continue;
    }
    if (localItem.updatedAt > remoteItem.updatedAt) {
      merged[key] = {
        ...localItem,
        attempts: Math.max(localItem.attempts, remoteItem.attempts),
        successes: Math.max(localItem.successes, remoteItem.successes),
      };
    } else if (localItem.attempts > remoteItem.attempts || localItem.successes > remoteItem.successes) {
      merged[key] = {
        ...remoteItem,
        attempts: Math.max(localItem.attempts, remoteItem.attempts),
        successes: Math.max(localItem.successes, remoteItem.successes),
      };
    }
  }
  return merged;
}

export function mergeUserStats(
  local: UserTrainingStats | null | undefined,
  remote: UserTrainingStats | null | undefined,
  uid: string
): UserTrainingStats {
  if (!local && !remote) return createEmptyStats(uid);
  if (!local) return { ...remote!, uid };
  if (!remote) return { ...local, uid };

  const lastPracticeDate =
    local.lastPracticeDate >= remote.lastPracticeDate
      ? local.lastPracticeDate
      : remote.lastPracticeDate;

  return {
    uid,
    currentStreak: Math.max(local.currentStreak, remote.currentStreak),
    bestStreak: Math.max(local.bestStreak, remote.bestStreak),
    lastPracticeDate,
    totalAttempts: Math.max(local.totalAttempts, remote.totalAttempts),
    totalSolved: Math.max(local.totalSolved, remote.totalSolved),
    xp: Math.max(local.xp, remote.xp),
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
  };
}
