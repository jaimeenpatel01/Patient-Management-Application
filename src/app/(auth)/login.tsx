import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  Dimensions,
  Platform,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/contexts/ToastContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Typography, Spacing, BorderRadius, makeStyles } from '@/constants/theme';
import { DebugSupabase } from '@/components/DebugSupabase'; // TEMPORARY — remove with the panel below

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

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
  const { Colors, styles } = useStyles();
  const { t } = useTranslation();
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
      setError(t('login.errorEmailRequired'));
      return false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setError(t('login.errorEmailInvalid'));
      return false;
    }

    if (!password) {
      setError(t('login.errorPasswordRequired'));
      return false;
    }

    if (password.length < 6) {
      setError(t('login.errorPasswordLength'));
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
      <View style={styles.waveOuter} pointerEvents="none">
        <View style={styles.waveInner} />
      </View>

      {/* Scattered "+" cross marks */}
      <CrossMark style={{ top: SCREEN_HEIGHT * 0.08,  left: SCREEN_WIDTH * 0.08 }} />
      <CrossMark style={{ top: SCREEN_HEIGHT * 0.14,  right: SCREEN_WIDTH * 0.1 }} />
      <CrossMark style={{ top: SCREEN_HEIGHT * 0.55,  left: SCREEN_WIDTH * 0.06 }} />
      <CrossMark style={{ top: SCREEN_HEIGHT * 0.62,  right: SCREEN_WIDTH * 0.07 }} />
      <CrossMark style={{ bottom: SCREEN_HEIGHT * 0.22, left: SCREEN_WIDTH * 0.14 }} />
      <CrossMark style={{ bottom: SCREEN_HEIGHT * 0.18, right: SCREEN_WIDTH * 0.12 }} />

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
          <Text style={styles.appName}>{t('login.appName')}</Text>
          <Text style={styles.appTagline}>{t('login.appTagline')}</Text>
        </View>

        {/* TEMPORARY diagnostic — remove once the TestFlight apikey issue is resolved */}
        <DebugSupabase />

        {/* Login Form */}
        <View style={styles.formCard}>
          <Text style={styles.formTitle}>{t('login.signIn')}</Text>

          {error ? (
            <View style={styles.errorContainer}>
              <Ionicons name="alert-circle" size={18} color={Colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {showEmailForm ? (
            <>
              <Input
                label={t('login.emailLabel')}
                placeholder={t('login.emailPlaceholder')}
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
                label={t('login.passwordLabel')}
                placeholder={t('login.passwordPlaceholder')}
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
                title={t('login.signIn')}
                onPress={handleLogin}
                loading={isLoading}
                size="lg"
              />

              <TouchableOpacity
                style={styles.forgotButton}
                onPress={() => router.push('/(auth)/forgot-password')}
              >
                <Text style={styles.forgotText}>{t('login.forgotPassword')}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity
              style={styles.emailOptionButton}
              onPress={() => setShowEmailForm(true)}
              activeOpacity={0.7}
            >
              <Ionicons name="mail" size={24} color={Colors.text} />
              <Text style={styles.emailOptionText}>{t('login.emailAndPassword')}</Text>
            </TouchableOpacity>
          )}

          {(GOOGLE_SIGN_IN_ENABLED || APPLE_SIGN_IN_ENABLED) && (
            <>
              {/* Divider */}
              <View style={styles.dividerContainer}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>{t('login.orContinueWith')}</Text>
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
                    <Text style={styles.googleButtonText}>{t('login.signingIn')}</Text>
                  ) : (
                    <>
                      <Image
                        source={require('@/assets/images/google-icon.png')}
                        style={styles.googleIconImage}
                        resizeMode="contain"
                      />
                      <Text style={styles.googleButtonText}>{t('login.signInWithGoogle')}</Text>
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
                    <Text style={styles.googleButtonText}>{t('login.signingIn')}</Text>
                  ) : (
                    <>
                      <Ionicons name="logo-apple" size={22} color={Colors.text} />
                      <Text style={styles.googleButtonText}>{t('login.signInWithApple')}</Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </>
          )}

          <View style={styles.signupContainer}>
            <Text style={styles.signupText}>{t('login.noAccount')}</Text>
            <TouchableOpacity onPress={() => router.push('/(auth)/register' as any)}>
              <Text style={styles.signupLink}>{t('login.signUp')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const useStyles = makeStyles(({ Colors, Shadows }) => ({
  container: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  scrollContent: {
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
  waveOuter: {
    position: 'absolute',
    bottom: -SCREEN_HEIGHT * 0.29,
    left: -SCREEN_WIDTH * 0.25,
    width: SCREEN_WIDTH * 1.5,
    height: SCREEN_HEIGHT * 0.42,
    borderRadius: SCREEN_WIDTH * 0.75,
    backgroundColor: 'rgba(21,159,143,0.18)',
    overflow: 'hidden',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  waveInner: {
    width: SCREEN_WIDTH * 1.3,
    height: SCREEN_HEIGHT * 0.36,
    borderRadius: SCREEN_WIDTH * 0.65,
    backgroundColor: 'rgba(21,159,143,0.32)',
    marginBottom: -SCREEN_HEIGHT * 0.02,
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
