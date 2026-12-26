import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { BorderRadius, Spacing, Typography, makeStyles } from '@/constants/theme';

interface SegmentedControlProps<T extends string> {
  options: { label: string; value: T }[];
  value: T | null;
  onChange: (value: T) => void;
}

/**
 * Three-or-so mutually exclusive choices on one line, for a question whose
 * options are short and always the same — a `ChipSelector` reads as a filter,
 * this reads as a switch between modes.
 */
function SegmentedControlInner<T extends string>({ options, value, onChange }: SegmentedControlProps<T>) {
  const { styles } = useStyles();

  return (
    <View style={styles.track}>
      {options.map((opt) => {
        const isActive = value === opt.value;
        return (
          <TouchableOpacity
            key={opt.value}
            style={[styles.segment, isActive && styles.segmentActive]}
            onPress={() => onChange(opt.value)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
          >
            <Text style={[styles.label, isActive && styles.labelActive]} numberOfLines={1}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export const SegmentedControl = React.memo(SegmentedControlInner) as typeof SegmentedControlInner;

const useStyles = makeStyles(({ Colors, Shadows }) => ({
  track: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    padding: 3,
  },
  segment: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.sm + 2,
  },
  segmentActive: {
    backgroundColor: Colors.surface,
    ...Shadows.sm,
  },
  label: {
    fontSize: Typography.sm,
    fontWeight: Typography.medium,
    color: Colors.textSecondary,
  },
  labelActive: {
    color: Colors.primary,
    fontWeight: Typography.semibold,
  },
}));
