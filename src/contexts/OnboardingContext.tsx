import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/hooks/useAuth';

interface OnboardingContextValue {
  /** False while the tour is still owed. Undefined until auth has settled. */
  hasSeen: boolean | undefined;
  /** Auth has settled, so the gate can act. */
  isReady: boolean;
  /** Skip and Get started both land here. */
  complete: () => void;
  /** Puts the tour back in front of the user. */
  replay: () => void;
}

const OnboardingContext = createContext<OnboardingContextValue | undefined>(undefined);

interface TourState {
  /** Auth has reported once, so we know a restored session from a sign-in. */
  settled: boolean;
  /** The account that is done with the tour for this session. */
  doneFor: string | null;
}

/**
 * Decides when the walkthrough is owed. Nothing is persisted — the tour runs on
 * every sign-in, so there is no stored flag to go stale, and none to scope to a
 * device or an account.
 *
 * The one thing it has to tell apart is a *sign-in* from a session restored at
 * launch: both arrive as "there is now a user". Auth's first settled report is
 * the restore, and anything after it is a sign-in. So a doctor reopening the
 * app goes straight to their patients; one who signs in, registers, or
 * completes a Google profile gets the tour.
 *
 * It still has to be shared rather than held in the screen: the redirect gate
 * in the root layout decides whether to push `(onboarding)`, and the screen
 * itself decides when it's finished.
 */
export function OnboardingProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const userId = user?.id ?? null;
  const [state, setState] = useState<TourState>({ settled: false, doneFor: null });

  useEffect(() => {
    if (isLoading) return;

    setState((prev) => {
      // First report wins: whoever is already signed in did not just sign in.
      if (!prev.settled) return { settled: true, doneFor: userId };
      // Signing out arms the tour again for whoever signs in next, including
      // the same doctor.
      if (userId === null && prev.doneFor !== null) return { settled: true, doneFor: null };
      return prev;
    });
  }, [isLoading, userId]);

  const hasSeen = !state.settled ? undefined : userId === null || state.doneFor === userId;

  // Mark it done first so the gate moves on this render.
  const complete = useCallback(() => {
    setState({ settled: true, doneFor: userId });
  }, [userId]);

  const replay = useCallback(() => {
    setState({ settled: true, doneFor: null });
  }, []);

  const value = useMemo(
    () => ({ hasSeen, isReady: hasSeen !== undefined, complete, replay }),
    [hasSeen, complete, replay]
  );

  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
}

export function useOnboarding(): OnboardingContextValue {
  const context = useContext(OnboardingContext);
  if (!context) {
    throw new Error('useOnboarding must be used within an OnboardingProvider');
  }
  return context;
}
