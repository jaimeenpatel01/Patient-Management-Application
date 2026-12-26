import React from 'react';
import { Modal, View, Text } from 'react-native';
import { SuccessCheckmark } from './SuccessCheckmark';
import { Typography, Spacing, BorderRadius, makeStyles } from '@/constants/theme';

interface SuccessModalProps {
  visible: boolean;
  title?: string;
  message: string;
}

export function SuccessModal({ visible, title = 'Success!', message }: SuccessModalProps) {
  const { styles } = useStyles();
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.content}>
          <SuccessCheckmark />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.text}>{message}</Text>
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
    paddingVertical: Spacing['2xl'],
    paddingHorizontal: Spacing.xl,
    alignItems: 'center',
    width: 260,
    ...Shadows.xl,
    // After the spread — `Shadows` declares the border props in both themes.
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  title: {
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  text: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
}));
