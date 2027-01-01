export type ActiveModule = 'pawns' | 'endgames' | 'drills' | 'scanner';

export type TrainingModule = 'pawns' | 'endgames';

export type MasteryTier = 'unseen' | 'learning' | 'practiced' | 'mastered';

/**
 * 3 = Clean 1st-try solve
 * 2 = Solved with hint / overlay / retry
 * 1 = Partial / weak recall (resets Leitner box)
 * 0 = Blunder / incorrect answer (resets Leitner box)
 */
export type DrillQuality = 0 | 1 | 2 | 3;

export type DrillQueueFilter = 'smart' | 'pawns' | 'endgames' | 'random';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';

/**
 * Stored at Firestore path: `users/{userId}/progress/{itemKey}`
 * Intentionally contains zero PII.
 */
export interface ItemProgress {
  itemKey: string; // `${module}_${itemId}`
  itemId: string;
  module: TrainingModule;
  box: number; // Leitner box 0..4
  easeFactor: number; // 1.3..3.0
  intervalDays: number; // 0..365
  nextReviewAt: number; // epoch ms
  lastReviewedAt: number; // epoch ms
  attempts: number;
  successes: number;
  correctStreak: number;
  masteryTier: Exclude<MasteryTier, 'unseen'>;
  updatedAt: number; // epoch ms
}

/**
 * Stored at Firestore path: `users/{userId}`
 * Intentionally contains zero PII (no email/photoURL stored in Firestore).
 */
export interface UserTrainingStats {
  uid: string;
  currentStreak: number;
  bestStreak: number;
  lastPracticeDate: string; // '' or 'YYYY-MM-DD'
  totalAttempts: number;
  totalSolved: number;
  xp: number;
  updatedAt: number; // epoch ms
}

export interface LocalTrainingSnapshot {
  version: 1;
  stats: UserTrainingStats;
  progress: Record<string, ItemProgress>;
}

export interface DrillQueueEntry {
  itemKey: string;
  module: TrainingModule;
  itemId: string;
  title: string;
  subtitle: string;
  difficulty: string;
  masteryTier: MasteryTier;
  isDue: boolean;
  priority: number;
}
