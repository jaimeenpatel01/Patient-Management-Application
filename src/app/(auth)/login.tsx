import React, { useState } from 'react';
import {
  View,
  useWindowDimensions,
  Text,
  TouchableOpacity,
  Image,
  Platform,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/contexts/ToastContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Typography, Spacing, BorderRadius, makeStyles } from '@/constants/theme';
import { authColumn } from '@/lib/responsive';

const GOOGLE_SIGN_IN_ENABLED = true;
// App Store guideline 4.8: Sign in with Apple only where Apple's own native
// module exists, i.e. iOS — and it must appear wherever Google's does.
const APPLE_SIGN_IN_ENABLED = Platform.OS === 'ios';

/** Decorative "+" cross element */
function CrossMark({ style }: { style?: object }) {
  const { styles } = useStyles();
  return (
    <View style={[styles.cross, style]} pointerEvents="none">
      <View style={styles.crossH} />
      <View style={styles.crossV} />
    </View>
  );
}

export default function LoginScreen() {
  // Read live, not once at module load: an Android tablet can resize the app
  // (split-screen, foldable), and a decoration sized for the launch window
  // stays that size for the rest of the process.
  const { width: winW, height: winH } = useWindowDimensions();
  const { Colors, styles } = useStyles();
  const { signIn, signInWithGoogle, signInWithApple } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isAppleLoading, setIsAppleLoading] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(!GOOGLE_SIGN_IN_ENABLED);

  const validateForm = (): boolean => {
    if (!email.trim()) {
      setError('Please enter your email address.');
      return false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setError('Please enter a valid email address.');
      return false;
    }

    if (!password) {
      setError('Please enter your password.');
      return false;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return false;
    }

    return true;
  };

  const handleLogin = async () => {
    setError('');
    if (!validateForm()) return;
    setIsLoading(true);
    const result = await signIn(email.trim(), password);
    setIsLoading(false);
    if (result.error) showToast(result.error, 'error');
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setIsGoogleLoading(true);
    const result = await signInWithGoogle();
    setIsGoogleLoading(false);
    if (result.error) showToast(result.error, 'error');
  };

  const handleAppleSignIn = async () => {
    setError('');
    setIsAppleLoading(true);
    const result = await signInWithApple();
    setIsAppleLoading(false);
    if (result.error) showToast(result.error, 'error');
  };

  return (
    <View style={styles.container}>
      {/* ── Background decoration ── */}

      {/* Bottom teal wave blob — outer ring */}
      <View
        style={[
          styles.waveOuter,
          {
            bottom: -winH * 0.29,
            left: -winW * 0.25,
            width: winW * 1.5,
            height: winH * 0.42,
            borderRadius: winW * 0.75,
          },
        ]}
        pointerEvents="none"
      >
        <View
          style={[
            styles.waveInner,
            {
              width: winW * 1.3,
              height: winH * 0.36,
              borderRadius: winW * 0.65,
              marginBottom: -winH * 0.02,
            },
          ]}
        />
      </View>

      {/* Scattered "+" cross marks */}
      <CrossMark style={{ top: winH * 0.08, left: winW * 0.08 }} />
      <CrossMark style={{ top: winH * 0.14, right: winW * 0.1 }} />
      <CrossMark style={{ top: winH * 0.55, left: winW * 0.06 }} />
      <CrossMark style={{ top: winH * 0.62, right: winW * 0.07 }} />
      <CrossMark style={{ bottom: winH * 0.22, left: winW * 0.14 }} />
      <CrossMark style={{ bottom: winH * 0.18, right: winW * 0.12 }} />

      {/* ── Scrollable content ── */}
      <KeyboardAwareScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        enableOnAndroid={true}
        extraScrollHeight={50}
      >
        {/* Branding */}
        <View style={styles.branding}>
          <Image
            source={require('@/assets/images/icon.png')}
            style={styles.appIcon}
          />
          <Text style={styles.appName}>PhysioDesk</Text>
          <Text style={styles.appTagline}>Manage your clinic efficiently</Text>
        </View>

        {/* Login Form */}
        <View style={styles.formCard}>
          <Text style={styles.formTitle}>Sign In</Text>

          {error ? (
            <View style={styles.errorContainer}>
              <Ionicons name="alert-circle" size={18} color={Colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {showEmailForm ? (
            <>
              <Input
                label="Email"
                placeholder="doctor@clinic.com"
                leftIcon="mail-outline"
                keyboardType="email-address"
                autoComplete="email"
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (error) setError('');
                }}
              />

              <Input
                label="Password"
                placeholder="Enter your password"
                leftIcon="lock-closed-outline"
                secureTextEntry
                autoComplete="password"
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (error) setError('');
                }}
                onSubmitEditing={handleLogin}
                returnKeyType="go"
              />

              <Button
                title="Sign In"
                onPress={handleLogin}
                loading={isLoading}
                size="lg"
              />

              <TouchableOpacity
                style={styles.forgotButton}
                onPress={() => router.push('/(auth)/forgot-password')}
              >
                <Text style={styles.forgotText}>Forgot Password?</Text>
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity
              style={styles.emailOptionButton}
              onPress={() => setShowEmailForm(true)}
              activeOpacity={0.7}
            >
              <Ionicons name="mail" size={24} color={Colors.text} />
              <Text style={styles.emailOptionText}>Email and Password</Text>
            </TouchableOpacity>
          )}

          {(GOOGLE_SIGN_IN_ENABLED || APPLE_SIGN_IN_ENABLED) && (
            <>
              {/* Divider */}
              <View style={styles.dividerContainer}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or continue with</Text>
                <View style={styles.dividerLine} />
              </View>

              {GOOGLE_SIGN_IN_ENABLED && (
                <TouchableOpacity
                  style={[styles.googleButton, isGoogleLoading && styles.googleButtonDisabled]}
                  onPress={handleGoogleSignIn}
                  disabled={isGoogleLoading || isLoading || isAppleLoading}
                  activeOpacity={0.7}
                >
                  {isGoogleLoading ? (
                    <Text style={styles.googleButtonText}>Signing in...</Text>
                  ) : (
                    <>
                      <Image
                        source={require('@/assets/images/google-icon.png')}
                        style={styles.googleIconImage}
                        resizeMode="contain"
                      />
                      <Text style={styles.googleButtonText}>Sign in with Google</Text>
                    </>
                  )}
                </TouchableOpacity>
              )}

              {APPLE_SIGN_IN_ENABLED && (
                <TouchableOpacity
                  style={[
                    styles.googleButton,
                    GOOGLE_SIGN_IN_ENABLED && styles.secondSignInButton,
                    isAppleLoading && styles.googleButtonDisabled,
                  ]}
                  onPress={handleAppleSignIn}
                  disabled={isAppleLoading || isLoading || isGoogleLoading}
                  activeOpacity={0.7}
                >
                  {isAppleLoading ? (
                    <Text style={styles.googleButtonText}>Signing in...</Text>
                  ) : (
                    <>
                      <Ionicons name="logo-apple" size={22} color={Colors.text} />
                      <Text style={styles.googleButtonText}>Sign in with Apple</Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </>
          )}

          <View style={styles.signupContainer}>
            <Text style={styles.signupText}>{"Don't have an account? "}</Text>
            <TouchableOpacity onPress={() => router.push('/(auth)/register' as any)}>
              <Text style={styles.signupLink}>Sign Up</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles(({ Colors }) => ({
  container: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  scrollContent: {
    ...authColumn,
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing['3xl'],
  },

  // ── Background decoration ──────────────────────────────────
  scrollView: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  // Sized inline from the live window — see LoginScreen.
  waveOuter: {
    position: 'absolute',
    backgroundColor: 'rgba(21,159,143,0.18)',
    overflow: 'hidden',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  waveInner: {
    backgroundColor: 'rgba(21,159,143,0.32)',
  },
  cross: {
    position: 'absolute',
    width: 14,
    height: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  crossH: {
    position: 'absolute',
    width: 16,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(21,159,143,0.55)',
  },
  crossV: {
    position: 'absolute',
    width: 3,
    height: 16,
    borderRadius: 2,
    backgroundColor: 'rgba(21,159,143,0.55)',
  },

  // ── Branding ───────────────────────────────────────────────
  branding: {
    alignItems: 'center',
    marginBottom: Spacing['2xl'],
  },
  appIcon: {
    width: 80,
    height: 80,
    borderRadius: BorderRadius.xl,
    marginBottom: Spacing.base,
  },
  appName: {
    fontSize: Typography['2xl'],
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  appTagline: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },

  // ── Form card ─────────────────────────────────────────────
  formCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  formTitle: {
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
    color: Colors.text,
    textAlign: 'center',
    marginBottom: Spacing.xl,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.errorLight,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.base,
  },
  errorText: {
    fontSize: Typography.sm,
    color: Colors.error,
    marginLeft: Spacing.sm,
    flex: 1,
  },
  forgotButton: {
    alignItems: 'center',
    marginTop: Spacing.base,
    paddingVertical: Spacing.sm,
  },
  forgotText: {
    fontSize: Typography.sm,
    color: Colors.primary,
    fontWeight: Typography.medium,
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: Spacing.lg,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  dividerText: {
    fontSize: Typography.xs,
    color: Colors.textTertiary,
    marginHorizontal: Spacing.md,
    fontWeight: Typography.medium,
  },
  emailOptionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.base,
    gap: Spacing.md,
  },
  emailOptionText: {
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.base,
    gap: Spacing.md,
  },
  googleButtonDisabled: {
    opacity: 0.6,
  },
  secondSignInButton: {
    marginTop: Spacing.md,
  },
  googleIconImage: {
    width: 24,
    height: 24,
  },
  googleButtonText: {
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  signupContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: Spacing.xl,
  },
  signupText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  signupLink: {
    fontSize: Typography.sm,
    color: Colors.primary,
    fontWeight: Typography.bold,
  },
}));
