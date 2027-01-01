'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Flame,
  Loader2,
  LogOut,
  Mail,
  ShieldCheck,
  Sparkles,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useTraining } from '@/context/TrainingContext';

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup.';
    case 'auth/cancelled-popup-request':
      return 'Sign-in popup was cancelled.';
    case 'auth/unauthorized-domain':
      return 'This domain is not yet authorized in Firebase Auth settings.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not enabled yet in Firebase Console.';
    default:
      return err instanceof Error ? err.message : 'Unable to complete authentication.';
  }
}

export function AuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    user,
    syncStatus,
    firebaseEnabled,
    stats,
    masteredCount,
    dueCount,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signInWithEmail,
    signUpWithEmail,
    signInAsCloudGuest,
    signOutUser,
  } = useTraining();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [popupIssue, setPopupIssue] = useState(false);

  useEffect(() => {
    if (!authModalOpen) {
      setError(null);
      setBusy(null);
      setPopupIssue(false);
    }
  }, [authModalOpen]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authModalOpen, setAuthModalOpen]);

  if (!authModalOpen) return null;

  const handleGoogle = async () => {
    setError(null);
    setPopupIssue(false);
    setBusy('google');
    try {
      await signInWithGoogle();
      setAuthModalOpen(false);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/popup-blocked' ||
        code === 'auth/cancelled-popup-request'
      ) {
        setPopupIssue(true);
      }
      setError(friendlyAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleGoogleRedirect = async () => {
    setError(null);
    setPopupIssue(false);
    setBusy('google');
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      setError(friendlyAuthError(err));
      setBusy(null);
    }
  };

  const handleGuest = async () => {
    setError(null);
    setBusy('guest');
    try {
      await signInAsCloudGuest();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setError(null);
    setBusy('email');
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(email, password);
      }
      setEmail('');
      setPassword('');
      setAuthModalOpen(false);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleSignOut = async () => {
    setError(null);
    setBusy('signout');
    try {
      await signOutUser();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account and Cloud Sync"
      onClick={(e) => {
        if (e.target === e.currentTarget) setAuthModalOpen(false);
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#2a2622] bg-[#181614] shadow-2xl shadow-black/80 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2a2622] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-300">
              {firebaseEnabled && user ? (
                <Cloud className="h-4 w-4" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#f2ece4]">Progress &amp; Cloud Sync</h2>
              <p className="text-[11px] text-[#a39a90]">
                {firebaseEnabled
                  ? user
                    ? 'Synced with Firebase Cloud Firestore'
                    : 'Sign in to sync across devices'
                  : 'Local-first storage active'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#a39a90] hover:bg-white/10 hover:text-[#f2ece4] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Live Stats Strip */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-[#2a2622] bg-[#11100f] px-2.5 py-2.5">
              <div className="flex items-center justify-center gap-1 text-amber-400">
                <Flame className="h-3.5 w-3.5" />
                <span className="font-mono text-sm font-bold">{stats.currentStreak}</span>
              </div>
              <div className="mt-0.5 text-[10px] uppercase tracking-wider text-[#766d64]">
                Streak
              </div>
            </div>
            <div className="rounded-xl border border-[#2a2622] bg-[#11100f] px-2.5 py-2.5">
              <div className="flex items-center justify-center gap-1 text-emerald-400">
                <Trophy className="h-3.5 w-3.5" />
                <span className="font-mono text-sm font-bold">{masteredCount}/44</span>
              </div>
              <div className="mt-0.5 text-[10px] uppercase tracking-wider text-[#766d64]">
                Mastered
              </div>
            </div>
            <div className="rounded-xl border border-[#2a2622] bg-[#11100f] px-2.5 py-2.5">
              <div className="font-mono text-sm font-bold text-sky-300">{stats.xp}</div>
              <div className="mt-0.5 text-[10px] uppercase tracking-wider text-[#766d64]">
                Total XP
              </div>
            </div>
          </div>

          {!firebaseEnabled ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-100 space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-amber-200">
                <CloudOff className="h-4 w-4 shrink-0" />
                Cloud Sync awaiting Firebase keys
              </div>
              <p className="leading-relaxed text-amber-100/85">
                All streaks, XP, mastery badges, and spaced-repetition reviews ({dueCount} due)
                are saved automatically in your browser. Once Firebase project keys are added to
                the environment, your local progress will merge directly to Cloud Firestore with
                zero data loss.
              </p>
            </div>
          ) : user ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-emerald-400/40 bg-[#211e1b] text-[#f2ece4]">
                    <UserIcon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#f2ece4] truncate">
                      {user.isAnonymous ? 'Cloud Guest Session' : user.email ?? 'Signed-In User'}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 mt-0.5">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span className="capitalize">
                        {syncStatus === 'syncing' ? 'Syncing...' : syncStatus}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={busy !== null}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#3b352f] bg-white/5 px-2.5 py-1.5 text-xs font-medium text-[#e5ddd2] hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                >
                  {busy === 'signout' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <LogOut className="h-3.5 w-3.5" />
                  )}
                  Sign out
                </button>
              </div>

              {user.isAnonymous && (
                <div className="space-y-2.5 rounded-xl border border-[#2a2622] bg-[#11100f] p-3.5">
                  <p className="text-[11px] text-[#c8bfb4] leading-relaxed">
                    Link an email or Google account to keep this guest progress permanently across
                    all your devices:
                  </p>
                  <button
                    type="button"
                    onClick={handleGoogle}
                    disabled={busy !== null}
                    className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#3b352f] bg-white/10 px-3 py-2 text-xs font-semibold text-[#f2ece4] hover:bg-white/15 disabled:opacity-50 cursor-pointer"
                  >
                    {busy === 'google' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                    )}
                    Upgrade with Google
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy !== null}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#3b352f] bg-white text-slate-900 px-4 py-2.5 text-xs font-semibold hover:bg-slate-100 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busy === 'google' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                )}
                Continue with Google
              </button>

              <button
                type="button"
                onClick={handleGuest}
                disabled={busy !== null}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busy === 'guest' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Cloud className="h-3.5 w-3.5" />
                )}
                1-Click Cloud Guest Sync
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#2a2622]" />
                <span className="mx-3 shrink-0 text-[10px] uppercase tracking-wider text-[#766d64]">
                  or email
                </span>
                <div className="flex-grow border-t border-[#2a2622]" />
              </div>

              <div className="inline-flex w-full rounded-lg border border-[#2a2622] bg-[#11100f] p-0.5">
                <button
                  type="button"
                  onClick={() => setMode('signin')}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-white/10 text-[#f2ece4]'
                      : 'text-[#a39a90] hover:text-[#e5ddd2]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setMode('signup')}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-white/10 text-[#f2ece4]'
                      : 'text-[#a39a90] hover:text-[#e5ddd2]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-2.5">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[#2a2622] bg-[#11100f] px-3 py-2 text-xs text-[#f2ece4] placeholder:text-[#766d64] focus:border-sky-500/60 focus:outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min. 6 characters)"
                  className="w-full rounded-lg border border-[#2a2622] bg-[#11100f] px-3 py-2 text-xs text-[#f2ece4] placeholder:text-[#766d64] focus:border-sky-500/60 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-500/90 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {busy === 'email' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mail className="h-3.5 w-3.5" />
                  )}
                  {mode === 'signin' ? 'Sign In with Email' : 'Create Free Account'}
                </button>
              </form>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200 space-y-2">
              <div>{error}</div>
              {popupIssue && (
                <button
                  type="button"
                  onClick={handleGoogleRedirect}
                  disabled={busy !== null}
                  className="w-full rounded-md border border-[#3b352f] bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-[#f2ece4] hover:bg-white/20 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  Use Full-Page Google Sign-In (No Popup)
                </button>
              )}
            </div>
          )}

          <p className="text-[10px] leading-relaxed text-[#766d64] text-center">
            Only anonymous spaced-repetition progress &amp; streak counters are stored in
            Firestore. Zero email addresses or personal info are written to database documents.
          </p>
        </div>
      </div>
    </div>
  );
}
