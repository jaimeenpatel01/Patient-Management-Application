import React, { createContext, useEffect, useState, useCallback } from 'react';
import { Platform } from 'react-native';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, ensureGoogleSigninConfigured } from '@/lib/supabase';
import { updateProfile } from '@/services/profileService';
import { getReadableError } from '@/lib/errorMessages';
import type { AuthContextType, Profile, UserRole } from '@/types';
import { clearAll as clearOfflineCache, getRecord, setRecord } from '@/lib/offlineCache';
import { clear as clearSyncQueue } from '@/lib/syncQueue';
import { setUserId } from '@/lib/networkState';

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isFirstTimeGoogleSignIn, setIsFirstTimeGoogleSignIn] = useState(false);

  const fetchProfile = useCallback(async (userId: string) => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (!error && data) {
      setProfile(data);
      // Cache profile for offline startup
      await setRecord('profiles', data);
    } else {
      // Fallback to cached profile when offline / network error
      const cached = await getRecord<Profile>('profiles', userId);
      setProfile(cached);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) {
      await fetchProfile(user.id);
    }
  }, [user, fetchProfile]);

  useEffect(() => {
    // Resolve with a fallback after `ms` milliseconds so offline network
    // calls can never block the loading screen forever.
    function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
      return Promise.race([
        promise,
        new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
      ]);
    }

    // Get the initial session (offline-safe: Supabase reads from AsyncStorage)
    withTimeout(
      supabase.auth.getSession(),
      10000,
      { data: { session: null }, error: null } as any,
    ).then(async ({ data: { session: initialSession } }) => {
      setSession(initialSession);
      setUser(initialSession?.user ?? null);
      if (initialSession?.user) {
        setUserId(initialSession.user.id);
        // fetchProfile requires network — time-box it so offline start never hangs
        await withTimeout(fetchProfile(initialSession.user.id), 10000, undefined);
      }
      setIsLoading(false);
    });

    // Listen for auth state changes (login, logout, token refresh, password recovery)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        if (newSession?.user) {
          await fetchProfile(newSession.user.id);
          setUserId(newSession.user.id);
        } else {
          setProfile(null);
          setUserId(null);
        }
        setSession(newSession);
        setUser(newSession?.user ?? null);
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      return { error: getReadableError(error.message) };
    }
    return { error: null };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    try {
      // Lazily configure and load Google Sign-In (avoids crash in Expo Go)
      if (!ensureGoogleSigninConfigured()) {
        return {
          error: getReadableError('Google Sign-In requires a development build'),
        };
      }

      const { GoogleSignin } = require('@react-native-google-signin/google-signin');

      // Check if Google Play Services are available
      await GoogleSignin.hasPlayServices();

      // Sign out from any previous Google session so the account picker
      // is always shown instead of auto-selecting the last account
      try {
        await GoogleSignin.signOut();
      } catch {
        // Ignore – signOut may throw if no previous session exists
      }

      // Sign in with Google and get the idToken
      const signInResult = await GoogleSignin.signIn();

      // Since SDK v13, a user-cancelled flow *resolves* as { type: 'cancelled' }
      // rather than throwing — the SIGN_IN_CANCELLED catch below is a leftover
      // from the older throwing contract and no longer fires on iOS or Android.
      if (signInResult.type === 'cancelled') {
        return { error: null };
      }

      const idToken = signInResult.data?.idToken;
      if (!idToken) {
        return { error: 'Failed to get Google ID token. Please try again.' };
      }

      // Use the idToken to sign in with Supabase
      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: idToken,
      });

      if (error) {
        return { error: getReadableError(error.message) };
      }

      // On first-time sign-in: set Google profile photo as avatar if profile has none.
      // The DB trigger creates the profile row, but may not always populate avatar_url
      // from Google metadata. We handle it here as a reliable fallback.
      if (data.user) {
        // Small delay to allow the DB trigger to create the profile row
        await new Promise(resolve => setTimeout(resolve, 500));

        const { data: profileData } = await supabase
          .from('profiles')
          .select('avatar_url')
          .eq('id', data.user.id)
          .single();

        // Only set avatar on first sign-in (avatar_url is null = never set before)
        if (profileData && !profileData.avatar_url) {
          setIsFirstTimeGoogleSignIn(true);
          const googlePhotoUrl =
            data.user.user_metadata?.avatar_url ||
            data.user.user_metadata?.picture ||
            null;

          if (googlePhotoUrl) {
            await updateProfile(data.user.id, { avatar_url: googlePhotoUrl });
          }
        }
      }

      return { error: null };
    } catch (err: any) {
      // Handle specific Google Sign-In errors
      if (err.code === 'SIGN_IN_CANCELLED') {
        return { error: null }; // User cancelled, not an error
      }
      console.error('Google Sign-In error:', err);
      return { error: getReadableError(err.message) };
    }
  }, []);

  const signInWithApple = useCallback(async () => {
    if (Platform.OS !== 'ios') {
      return { error: getReadableError('Sign in with Apple is only available on iOS') };
    }

    try {
      const AppleAuthentication = require('expo-apple-authentication');

      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      if (!credential.identityToken) {
        return { error: 'Failed to get Apple identity token. Please try again.' };
      }

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: credential.identityToken,
      });

      if (error) {
        return { error: getReadableError(error.message) };
      }

      // Apple only returns the name on the user's *first* authorization ever,
      // not on every sign-in, and the `handle_new_user` trigger has no name to
      // read from the Apple ID token (unlike Google, it carries no `name`
      // claim). Backfill it here the one time it's available.
      if (data.user && credential.fullName) {
        const fullName = [credential.fullName.givenName, credential.fullName.familyName]
          .filter(Boolean)
          .join(' ')
          .trim();

        if (fullName) {
          await new Promise(resolve => setTimeout(resolve, 500));

          const { data: profileData } = await supabase
            .from('profiles')
            .select('full_name')
            .eq('id', data.user.id)
            .single();

          if (profileData && !profileData.full_name) {
            await updateProfile(data.user.id, { full_name: fullName });
          }
        }
      }

      return { error: null };
    } catch (err: any) {
      if (err.code === 'ERR_REQUEST_CANCELED') {
        return { error: null }; // User cancelled, not an error
      }
      console.error('Apple Sign-In error:', err);
      return { error: getReadableError(err.message) };
    }
  }, []);

  const signUp = useCallback(async (email: string, password: string, fullName: string, role: UserRole = 'doctor') => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          role,
        },
      },
    });
    if (error) {
      return { error: getReadableError(error.message) };
    }
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    // Sign out from Google SDK only when the native module is actually present.
    // In Expo Go the TurboModule isn't linked, so we skip it entirely.
    try {
      const { NativeModules } = require('react-native');
      if (NativeModules.RNGoogleSignin) {
        const { GoogleSignin } = require('@react-native-google-signin/google-signin');
        await GoogleSignin.signOut();
      }
    } catch {
      // Ignore – no Google session or module unavailable
    }
    // Clear offline cache and mutation queue before signing out
    await Promise.allSettled([clearOfflineCache(), clearSyncQueue()]);
    await supabase.auth.signOut();
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) {
      return { error: getReadableError(error.message) };
    }
    return { error: null };
  }, []);

  const verifyRecoveryOtp = useCallback(async (email: string, token: string) => {
    const { error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: 'recovery',
    });
    if (error) {
      return { error: getReadableError(error.message) };
    }
    return { error: null };
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      return { error: getReadableError(error.message) };
    }
    return { error: null };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        isLoading,
        signIn,
        signInWithGoogle,
        signInWithApple,
        signUp,
        signOut,
        resetPassword,
        verifyRecoveryOtp,
        updatePassword,
        refreshProfile,
        isFirstTimeGoogleSignIn,
        setIsFirstTimeGoogleSignIn,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
