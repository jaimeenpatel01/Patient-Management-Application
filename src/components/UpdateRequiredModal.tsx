import React from 'react';
import { Modal, View, Text, Linking, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Typography, Spacing, BorderRadius, makeStyles } from '@/constants/theme';
import { Button } from '@/components/ui/Button';
import { storeListing } from '@/lib/storeLink';

interface UpdateRequiredModalProps {
  visible: boolean;
  message?: string | null;
  /** Hard = no way to dismiss, blocks the app. Soft = can dismiss and keep using the app for this session. */
  forceUpdate: boolean;
  currentVersion?: string | null;
  minVersion?: string | null;
  onDismiss: () => void;
}

export function UpdateRequiredModal({
  visible,
  message,
  forceUpdate,
  currentVersion,
  minVersion,
  onDismiss,
}: UpdateRequiredModalProps) {
  const { Colors, styles } = useStyles();
  const handleUpdate = () => {
    // Try the native store scheme first, fall back to https. The fallback is
    // not decoration: `openURL` rejects when no app has registered the scheme,
    // which is every simulator and any Android device without Play Store.
    const { appUrl, webUrl } = storeListing(Platform.OS);
    Linking.openURL(appUrl).catch(() => {
      Linking.openURL(webUrl).catch(() => {});
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={forceUpdate ? () => {} : onDismiss}
    >
      <View style={styles.overlay}>
        <View style={styles.content}>
          <View style={styles.header}>
            <View style={styles.iconBg}>
              <Ionicons name="arrow-up-circle" size={30} color={Colors.textInverse} />
            </View>
            {!!currentVersion && !!minVersion && (
              <View style={styles.versionRow}>
                <View style={styles.versionPillOld}>
                  <Text style={styles.versionPillOldText}>v{currentVersion}</Text>
                </View>
                <Ionicons name="arrow-forward" size={16} color={Colors.textInverse} />
                <View style={styles.versionPillNew}>
                  <Text style={styles.versionPillNewText}>v{minVersion}</Text>
                </View>
              </View>
            )}
          </View>

          <View style={styles.body}>
            <Text style={styles.title}>
              {forceUpdate ? 'Update Required' : 'A New Version Is Ready'}
            </Text>
            <Text style={styles.text}>
              {message ||
                (forceUpdate
                  ? 'A new version of PhysioDesk is available. Please update to continue using the app.'
                  : 'Update to get the latest fixes and improvements.')}
            </Text>
            <Button title="Update Now" onPress={handleUpdate} style={styles.button} />
            {!forceUpdate && (
              <Button title="Remind Me Later" onPress={onDismiss} variant="ghost" style={styles.laterButton} />
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles(({ Colors, Shadows }) => ({
  overlay: {
    flex: 1,
    backgroundColor: Colors.overlayLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius['2xl'],
    width: 300,
    overflow: 'hidden',
    ...Shadows.xl,
  },
  header: {
    backgroundColor: Colors.primaryDeep,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.xl,
    alignItems: 'center',
  },
  iconBg: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  versionPillOld: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  versionPillOldText: {
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.textInverseMuted,
    textDecorationLine: 'line-through',
  },
  versionPillNew: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
  },
  versionPillNewText: {
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.primaryDeep,
  },
  body: {
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.xl,
    alignItems: 'center',
  },
  title: {
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: Spacing.xs,
    textAlign: 'center',
  },
  text: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  button: {
    width: '100%',
  },
  laterButton: {
    width: '100%',
    marginTop: Spacing.xs,
  },
}));
