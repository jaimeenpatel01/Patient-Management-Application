import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { getUserId } from '@/lib/networkState';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase environment variables. ' +
    'Please set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in your .env file.'
  );
}

/**
 * Configure Google Sign-In lazily — only when actually needed.
 * This avoids crashing in Expo Go where the native module isn't available.
 * Returns true if configuration succeeded, false if the native module is missing.
 */
let googleSigninConfigured = false;

export function ensureGoogleSigninConfigured(): boolean {
  if (googleSigninConfigured) return true;
  try {
    const { GoogleSignin } = require('@react-native-google-signin/google-signin');
    GoogleSignin.configure({
      webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
      iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    });
    googleSigninConfigured = true;
    return true;
  } catch {
    return false;
  }
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

/**
 * The signed-in user, for the `doctor_id` predicate every service query needs.
 *
 * **Not** `supabase.auth.getUser()`, which always issues a `GET /auth/v1/user`
 * round trip to validate the JWT server-side — it is never served from cache.
 * Every service call opened with one, so each read or write cost two requests
 * instead of one.
 *
 * The id is already in memory: `AuthContext` pushes it into `networkState` on
 * session restore and on every `onAuthStateChange`, which is what the offline
 * modules have always read. The fallback to `getSession()` covers the window
 * before that lands (and anything running outside the React tree); it reads
 * AsyncStorage rather than the network, refreshing the token only if expired.
 *
 * RLS is what actually enforces isolation — the server derives `auth.uid()`
 * from the JWT on every query regardless of what the client believes. This id
 * only shapes the request, so trusting the cached copy cannot widen access.
 */
export async function getCurrentUser(): Promise<{ id: string } | null> {
  const cachedId = getUserId();
  if (cachedId) return { id: cachedId };

  const { data } = await supabase.auth.getSession();
  const sessionId = data.session?.user?.id;
  return sessionId ? { id: sessionId } : null;
}
