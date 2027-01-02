import React, { useState } from 'react';
import {
  View,
  Text,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { useAlert } from '@/contexts/AlertContext';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Ionicons } from '@expo/vector-icons';
import { Typography, Spacing, BorderRadius, makeStyles } from '@/constants/theme';
import { formColumn } from '@/lib/responsive';

export default function ChangePasswordScreen() {
  const { Colors, Shadows, styles } = useStyles();
  const { updatePassword } = useAuth();
  const { showAlert } = useAlert();
  const router = useRouter();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  const handleUpdatePassword = async () => {
    if (!newPassword || newPassword.length < 6) {
      showAlert('Error', 'Password must be at least 6 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      showAlert('Error', 'Passwords do not match.');
      return;
    }

    setIsUpdating(true);
    const { error } = await updatePassword(newPassword);
    setIsUpdating(false);

    if (error) {
      showAlert('Update Failed', error);
    } else {
      showAlert('Success', 'Password updated successfully.');
      router.back();
    }
  };

  return (
    <KeyboardAwareScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      extraScrollHeight={50}
      showsVerticalScrollIndicator={false}
    >
        {/* Header Illustration */}
        <View style={styles.headerSection}>
          <View style={styles.iconCircle}>
            <Ionicons name="shield-checkmark" size={36} color={Colors.primary} />
          </View>
          <Text style={styles.headerTitle}>Update Your Password</Text>
          <Text style={styles.headerSubtitle}>
            Choose a strong password with at least 6 characters to keep your account secure.
          </Text>
        </View>

        {/* Form */}
        <View style={[styles.formCard, Shadows.sm]}>
          <Input
            label="New Password"
            leftIcon="lock-closed-outline"
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="Enter new password"
            secureTextEntry
          />
          <Input
            label="Confirm Password"
            leftIcon="lock-closed-outline"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Re-enter new password"
            secureTextEntry
            containerStyle={{ marginBottom: 0 }}
          />
        </View>

        {/* Actions */}
        <Button
          title="Update Password"
          onPress={handleUpdatePassword}
          loading={isUpdating}
          disabled={newPassword.length < 6 || confirmPassword.length < 6}
          style={{ marginTop: Spacing.xl }}
        />
    </KeyboardAwareScrollView>
  );
}

const useStyles = makeStyles(({ Colors }) => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    ...formColumn,
    padding: Spacing.base,
    paddingBottom: Spacing['3xl'],
  },
  // Header
  headerSection: {
    alignItems: 'center',
    paddingVertical: Spacing['2xl'],
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.primaryFaded,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.base,
  },
  headerTitle: {
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  headerSubtitle: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: Typography.sm * Typography.relaxed,
    paddingHorizontal: Spacing.xl,
  },
  // Form
  formCard: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: BorderRadius.xl,
    padding: Spacing.base,
    paddingTop: Spacing.lg,
  },
}));
