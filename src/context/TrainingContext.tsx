'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getRedirectResult,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  linkWithRedirect,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { collection, doc, getDoc, getDocs, onSnapshot, setDoc } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb, isFirebaseConfigured } from '@/lib/firebase';
import {
  countDueItems,
  createEmptyStats,
  getMasteryTier,
  gradeAttempt,
  LOCAL_GUEST_UID,
  makeItemKey,
  mergeProgressMaps,
  mergeUserStats,
  updateDailyStreak,
} from '@/lib/spacedRepetition';
import type {
  DrillQuality,
  ItemProgress,
  LocalTrainingSnapshot,
  MasteryTier,
  SyncStatus,
  TrainingModule,
  UserTrainingStats,
} from '@/types/training';

const STORAGE_KEY = 'chesspatterns:training:v1';

interface TrainingContextValue {
  stats: UserTrainingStats;
  progressMap: Record<string, ItemProgress>;
  dueCount: number;
  masteredCount: number;
  pawnMasteredCount: number;
  endgameMasteredCount: number;
  user: User | null;
  authLoading: boolean;
  syncStatus: SyncStatus;
  firebaseEnabled: boolean;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  recordAttempt: (module: TrainingModule, itemId: string, quality: DrillQuality) => ItemProgress;
  getItemProgress: (module: TrainingModule, itemId: string) => ItemProgress | undefined;
  getItemMastery: (module: TrainingModule, itemId: string) => MasteryTier;
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleRedirect: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  signInAsCloudGuest: () => Promise<void>;
  signOutUser: () => Promise<void>;
  resetLocalProgress: () => void;
}

const TrainingContext = createContext<TrainingContextValue | null>(null);

function readLocalSnapshot(): LocalTrainingSnapshot {
  if (typeof window === 'undefined') {
    return {
      version: 1,
      stats: createEmptyStats(LOCAL_GUEST_UID),
      progress: {},
    };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        version: 1,
        stats: createEmptyStats(LOCAL_GUEST_UID),
        progress: {},
      };
    }
    const parsed = JSON.parse(raw) as Partial<LocalTrainingSnapshot>;
    if (parsed && typeof parsed === 'object' && parsed.stats && parsed.progress) {
      return {
        version: 1,
        stats: parsed.stats,
        progress: parsed.progress,
      };
    }
  } catch {
    // Ignore malformed localStorage
  }
  return {
    version: 1,
    stats: createEmptyStats(LOCAL_GUEST_UID),
    progress: {},
  };
}

function writeLocalSnapshot(stats: UserTrainingStats, progress: Record<string, ItemProgress>) {
  if (typeof window === 'undefined') return;
  try {
    const payload: LocalTrainingSnapshot = {
      version: 1,
      stats,
      progress,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function TrainingProvider({ children }: { children: React.ReactNode }) {
  const [stats, setStats] = useState<UserTrainingStats>(() => createEmptyStats(LOCAL_GUEST_UID));
  const [progressMap, setProgressMap] = useState<Record<string, ItemProgress>>({});
  const [hydrated, setHydrated] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const statsRef = useRef<UserTrainingStats>(stats);
  const progressRef = useRef<Record<string, ItemProgress>>(progressMap);

  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  useEffect(() => {
    progressRef.current = progressMap;
  }, [progressMap]);

  // Initial local-first hydration on mount
  useEffect(() => {
    const snapshot = readLocalSnapshot();
    setStats(snapshot.stats);
    setProgressMap(snapshot.progress);
    statsRef.current = snapshot.stats;
    progressRef.current = snapshot.progress;
    setHydrated(true);
  }, []);

  // Persist locally whenever state updates after hydration
  useEffect(() => {
    if (!hydrated) return;
    writeLocalSnapshot(stats, progressMap);
  }, [hydrated, stats, progressMap]);

  // Subscribe to Firebase Auth + Cloud Firestore real-time sync when configured
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthLoading(false);
      setSyncStatus('local');
      return;
    }

    const auth = getFirebaseAuth();
    const db = getFirebaseDb();
    if (!auth || !db) {
      setAuthLoading(false);
      setSyncStatus('local');
      return;
    }

    // Complete pending full-page Google OAuth redirect sign-in if returning from one
    void getRedirectResult(auth).catch(() => {});

    let unsubStats: (() => void) | null = null;
    let unsubProgress: (() => void) | null = null;

    const cleanupFirestoreSubs = () => {
      if (unsubStats) {
        unsubStats();
        unsubStats = null;
      }
      if (unsubProgress) {
        unsubProgress();
        unsubProgress = null;
      }
    };

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      cleanupFirestoreSubs();
      setUser(nextUser);
      setAuthLoading(false);

      if (!nextUser) {
        setSyncStatus('local');
        return;
      }

      setSyncStatus('syncing');
      const uid = nextUser.uid;
      const userDocRef = doc(db, 'users', uid);
      const progressColRef = collection(db, 'users', uid, 'progress');

      try {
        // Merge existing local guest progress into Firestore on sign-in
        const [remoteStatsSnap, remoteProgressSnap] = await Promise.all([
          getDoc(userDocRef),
          getDocs(progressColRef),
        ]);

        const remoteStats = remoteStatsSnap.exists()
          ? (remoteStatsSnap.data() as UserTrainingStats)
          : null;

        const remoteProgress: Record<string, ItemProgress> = {};
        remoteProgressSnap.forEach((d) => {
          remoteProgress[d.id] = d.data() as ItemProgress;
        });

        const mergedStats = mergeUserStats(statsRef.current, remoteStats, uid);
        const mergedProgress = mergeProgressMaps(progressRef.current, remoteProgress);

        setStats(mergedStats);
        setProgressMap(mergedProgress);
        statsRef.current = mergedStats;
        progressRef.current = mergedProgress;

        await setDoc(userDocRef, mergedStats);

        // Only write progress items that are newer or missing remotely
        const writes: Promise<void>[] = [];
        for (const [key, item] of Object.entries(mergedProgress)) {
          const remoteItem = remoteProgress[key];
          if (
            !remoteItem ||
            item.updatedAt > remoteItem.updatedAt ||
            item.attempts > remoteItem.attempts ||
            item.successes > remoteItem.successes
          ) {
            writes.push(setDoc(doc(db, 'users', uid, 'progress', key), item));
          }
        }
        if (writes.length > 0) {
          await Promise.all(writes);
        }

        // Attach real-time listeners
        unsubStats = onSnapshot(
          userDocRef,
          (snap) => {
            if (!snap.exists()) return;
            const data = snap.data() as UserTrainingStats;
            setStats((prev) => (data.updatedAt >= prev.updatedAt ? data : prev));
          },
          () => setSyncStatus('error')
        );

        unsubProgress = onSnapshot(
          progressColRef,
          (snapshot) => {
            setProgressMap((prev) => {
              let changed = false;
              const next = { ...prev };
              snapshot.docChanges().forEach((change) => {
                if (change.type === 'added' || change.type === 'modified') {
                  const data = change.doc.data() as ItemProgress;
                  const existing = next[change.doc.id];
                  if (!existing || data.updatedAt >= existing.updatedAt) {
                    next[change.doc.id] = data;
                    changed = true;
                  }
                } else if (change.type === 'removed') {
                  if (change.doc.id in next) {
                    delete next[change.doc.id];
                    changed = true;
                  }
                }
              });
              return changed ? next : prev;
            });
            setSyncStatus('synced');
          },
          () => setSyncStatus('error')
        );

        setSyncStatus('synced');
      } catch {
        setSyncStatus('error');
      }
    });

    return () => {
      cleanupFirestoreSubs();
      unsubAuth();
    };
  }, []);

  const recordAttempt = useCallback(
    (module: TrainingModule, itemId: string, quality: DrillQuality): ItemProgress => {
      const now = Date.now();
      const key = makeItemKey(module, itemId);
      const nextProgress = gradeAttempt(progressRef.current[key], {
        module,
        itemId,
        quality,
        now,
      });

      const uid = user?.uid ?? LOCAL_GUEST_UID;
      const nextStats = updateDailyStreak(statsRef.current, uid, quality, now);

      progressRef.current = { ...progressRef.current, [key]: nextProgress };
      statsRef.current = nextStats;
      setProgressMap(progressRef.current);
      setStats(nextStats);

      // Push optimistically to Cloud Firestore if signed in
      if (user && isFirebaseConfigured) {
        const db = getFirebaseDb();
        if (db) {
          setSyncStatus('syncing');
          Promise.all([
            setDoc(doc(db, 'users', user.uid), nextStats),
            setDoc(doc(db, 'users', user.uid, 'progress', key), nextProgress),
          ])
            .then(() => setSyncStatus('synced'))
            .catch(() => setSyncStatus('error'));
        }
      }

      return nextProgress;
    },
    [user]
  );

  const getItemProgress = useCallback(
    (module: TrainingModule, itemId: string): ItemProgress | undefined => {
      return progressMap[makeItemKey(module, itemId)];
    },
    [progressMap]
  );

  const getItemMastery = useCallback(
    (module: TrainingModule, itemId: string): MasteryTier => {
      return getMasteryTier(progressMap[makeItemKey(module, itemId)]);
    },
    [progressMap]
  );

  const signInWithGoogleRedirect = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase Cloud Sync is not configured yet.');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    if (auth.currentUser?.isAnonymous) {
      await linkWithRedirect(auth.currentUser, provider);
      return;
    }
    await signInWithRedirect(auth, provider);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase Cloud Sync is not configured yet.');
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    if (auth.currentUser?.isAnonymous) {
      try {
        await linkWithPopup(auth.currentUser, provider);
        return;
      } catch (err) {
        const code = (err as { code?: string }).code;
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
          await linkWithRedirect(auth.currentUser, provider);
          return;
        }
        if (code !== 'auth/credential-already-in-use') {
          throw err;
        }
      }
    }
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(auth, provider);
        return;
      }
      throw err;
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase Cloud Sync is not configured yet.');
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string) => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase Cloud Sync is not configured yet.');
    if (auth.currentUser?.isAnonymous) {
      const cred = EmailAuthProvider.credential(email.trim(), password);
      await linkWithCredential(auth.currentUser, cred);
      return;
    }
    await createUserWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signInAsCloudGuest = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase Cloud Sync is not configured yet.');
    await signInAnonymously(auth);
  }, []);

  const signOutUser = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    await signOut(auth);
  }, []);

  const resetLocalProgress = useCallback(() => {
    const emptyStats = createEmptyStats(user?.uid ?? LOCAL_GUEST_UID);
    statsRef.current = emptyStats;
    progressRef.current = {};
    setStats(emptyStats);
    setProgressMap({});
    writeLocalSnapshot(emptyStats, {});
  }, [user]);

  const counts = useMemo(() => {
    let masteredCount = 0;
    let pawnMasteredCount = 0;
    let endgameMasteredCount = 0;
    for (const item of Object.values(progressMap)) {
      if (item.masteryTier === 'mastered') {
        masteredCount += 1;
        if (item.module === 'pawns') pawnMasteredCount += 1;
        else endgameMasteredCount += 1;
      }
    }
    return {
      dueCount: countDueItems(progressMap),
      masteredCount,
      pawnMasteredCount,
      endgameMasteredCount,
    };
  }, [progressMap]);

  const value = useMemo<TrainingContextValue>(
    () => ({
      stats,
      progressMap,
      ...counts,
      user,
      authLoading,
      syncStatus,
      firebaseEnabled: isFirebaseConfigured,
      authModalOpen,
      setAuthModalOpen,
      recordAttempt,
      getItemProgress,
      getItemMastery,
      signInWithGoogle,
      signInWithGoogleRedirect,
      signInWithEmail,
      signUpWithEmail,
      signInAsCloudGuest,
      signOutUser,
      resetLocalProgress,
    }),
    [
      stats,
      progressMap,
      counts,
      user,
      authLoading,
      syncStatus,
      authModalOpen,
      recordAttempt,
      getItemProgress,
      getItemMastery,
      signInWithGoogle,
      signInWithGoogleRedirect,
      signInWithEmail,
      signUpWithEmail,
      signInAsCloudGuest,
      signOutUser,
      resetLocalProgress,
    ]
  );

  return <TrainingContext.Provider value={value}>{children}</TrainingContext.Provider>;
}

export function useTraining(): TrainingContextValue {
  const ctx = useContext(TrainingContext);
  if (!ctx) {
    throw new Error('useTraining must be used within a TrainingProvider');
  }
  return ctx;
}
