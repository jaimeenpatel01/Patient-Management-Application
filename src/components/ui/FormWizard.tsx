import React from 'react';
import { Text, View } from 'react-native';

import { Typography, Spacing, makeStyles } from '@/constants/theme';
import { Button } from './Button';

/**
 * The three pieces a stepped form screen is built from: the progress strip, the
 * step's question, and the footer that moves between steps. Short forms use the
 * heading and footer without the progress strip.
 */

export function WizardProgress({
  step,
  total,
  label,
}: {
  step: number;
  total: number;
  label: string;
}) {
  const { styles } = useStyles();

  return (
    <View style={styles.progress}>
      <View style={styles.bars}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[styles.bar, i <= step && styles.barDone]} />
        ))}
      </View>
      <View style={styles.progressMeta}>
        <Text style={styles.progressText}>
          Step {step + 1} of {total}
        </Text>
        <Text style={styles.progressText}>{label}</Text>
      </View>
    </View>
  );
}

export function WizardHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  const { styles } = useStyles();

  return (
    <View style={styles.heading}>
      <Text style={styles.title}>{title}</Text>
      {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
    </View>
  );
}

export function WizardFooter({
  onBack,
  onNext,
  nextLabel,
  nextIcon,
  loading,
}: {
  onBack?: () => void;
  onNext: () => void;
  nextLabel: string;
  nextIcon?: React.ReactNode;
  loading?: boolean;
}) {
  const { styles } = useStyles();

  return (
    <View style={styles.footer}>
      {onBack && (
        <Button title="Back" variant="outline" onPress={onBack} style={styles.back} />
      )}
      <Button
        title={nextLabel}
        onPress={onNext}
        loading={loading}
        icon={nextIcon}
        style={styles.next}
      />
    </View>
  );
}

export function WizardFieldLabel({ children }: { children: string }) {
  const { styles } = useStyles();
  return <Text style={styles.fieldLabel}>{children}</Text>;
}

const useStyles = makeStyles(({ Colors }) => ({
  progress: {
    marginBottom: Spacing.lg,
  },
  bars: {
    flexDirection: 'row',
    gap: Spacing.xs + 2,
  },
  bar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderLight,
  },
  barDone: {
    backgroundColor: Colors.primary,
  },
  progressMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
  },
  progressText: {
    fontSize: Typography.xs,
    color: Colors.textTertiary,
  },
  heading: {
    marginBottom: Spacing.lg,
  },
  title: {
    fontSize: Typography.xl,
    fontWeight: Typography.semibold,
    letterSpacing: -0.3,
    color: Colors.text,
  },
  subtitle: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  fieldLabel: {
    fontSize: Typography.xs,
    fontWeight: Typography.medium,
    letterSpacing: 0.3,
    color: Colors.textTertiary,
    marginBottom: Spacing.sm,
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.sm + 2,
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.base,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    backgroundColor: Colors.background,
  },
  back: {
    width: 96,
  },
  next: {
    flex: 1,
  },
}));
