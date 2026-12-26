import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';

import { BorderRadius, Spacing, Typography, makeStyles } from '@/constants/theme';

interface StepperProps {
  /** Kept as a string so it drops straight into form state and the validators. */
  value: string;
  onChange: (next: string) => void;
  min?: number;
  max?: number;
  /** Sits under the number: "sessions · ends Wed, 4 Feb" */
  caption?: string;
  error?: string;
  accessibilityLabel?: string;
}

/**
 * A count that is usually nudged and occasionally typed. The middle stays a
 * real input, because stepping from 1 to 24 one tap at a time is not a thing
 * anyone should have to do.
 */
export function Stepper({
  value,
  onChange,
  min = 1,
  max = 99,
  caption,
  error,
  accessibilityLabel,
}: StepperProps) {
  const { Colors, styles } = useStyles();

  const current = parseInt(value, 10);
  const atMin = !isNaN(current) && current <= min;
  const atMax = !isNaN(current) && current >= max;

  const step = (delta: number) => {
    const base = isNaN(current) ? min : current;
    const next = Math.min(max, Math.max(min, base + delta));
    onChange(String(next));
  };

  return (
    <View>
      <View style={[styles.row, error ? styles.rowError : null]}>
        <TouchableOpacity
          style={[styles.button, atMin && styles.buttonDisabled]}
          onPress={() => step(-1)}
          disabled={atMin}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Decrease"
        >
          <Ionicons name="remove" size={22} color={Colors.textSecondary} />
        </TouchableOpacity>

        <View style={styles.center}>
          <TextInput
            style={styles.input}
            value={value}
            onChangeText={(text) => onChange(text.replace(/[^0-9]/g, '').slice(0, 3))}
            keyboardType="number-pad"
            placeholder={String(min)}
            placeholderTextColor={Colors.textTertiary}
            textAlign="center"
            accessibilityLabel={accessibilityLabel}
          />
          {caption ? (
            <Text style={styles.caption} numberOfLines={1}>
              {caption}
            </Text>
          ) : null}
        </View>

        <TouchableOpacity
          style={[styles.button, styles.buttonAdd, atMax && styles.buttonDisabled]}
          onPress={() => step(1)}
          disabled={atMax}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Increase"
        >
          <Ionicons name="add" size={22} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const useStyles = makeStyles(({ Colors }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.sm + 2,
  },
  rowError: {
    borderColor: Colors.error,
  },
  button: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonAdd: {
    backgroundColor: Colors.primaryFaded,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  center: {
    flex: 1,
    alignItems: 'center',
  },
  input: {
    // The surrounding row sets the height; RN's own inner padding would add to it.
    padding: 0,
    minWidth: 60,
    fontSize: Typography['2xl'] - 2,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  caption: {
    fontSize: Typography.xs,
    color: Colors.textTertiary,
    marginTop: 1,
  },
  error: {
    fontSize: Typography.xs,
    color: Colors.error,
    marginTop: Spacing.xs,
    marginLeft: Spacing.xs,
  },
}));
