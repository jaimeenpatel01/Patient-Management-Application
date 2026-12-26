import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { BorderRadius, Spacing, Typography, makeStyles } from '@/constants/theme';
import { applyAmountKey } from '@/lib/amountInput';

interface AmountKeypadProps {
  /** The amount as typed so far, digits only (see `src/lib/amountInput.ts`). */
  value: string;
  onChange: (next: string) => void;
}

/**
 * The keypad the Record Payment screen types its amount on.
 *
 * It exists because the OS numeric keyboard covers the lower half of the
 * screen — the half holding the patient, the method and the Record button —
 * while the one field it serves sits at the top. This keypad is part of the
 * layout instead, so nothing is ever hidden behind it.
 *
 * '00' takes the place of the decimal point: payments here are whole rupees,
 * and a four-figure fee is two taps rather than four.
 */
const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['00', '0', 'delete'],
];

function AmountKeypadInner({ value, onChange }: AmountKeypadProps) {
  const { Colors, styles } = useStyles();

  return (
    <View style={styles.pad}>
      {ROWS.map((row) => (
        <View key={row.join('')} style={styles.row}>
          {row.map((key) => {
            const isDelete = key === 'delete';
            const isSecondary = isDelete || key === '00';

            return (
              <TouchableOpacity
                key={key}
                style={[styles.key, isSecondary && styles.keySecondary]}
                onPress={() => onChange(applyAmountKey(value, key))}
                // Clearing one digit at a time is how a wrong keystroke is
                // fixed; clearing the lot is how a wrong amount is.
                onLongPress={isDelete ? () => onChange('') : undefined}
                activeOpacity={0.6}
                accessibilityRole="button"
                accessibilityLabel={isDelete ? 'Delete last digit' : key}
              >
                {isDelete ? (
                  <Ionicons name="backspace-outline" size={24} color={Colors.textSecondary} />
                ) : (
                  <Text style={[styles.keyText, isSecondary && styles.keyTextSecondary]}>{key}</Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export const AmountKeypad = React.memo(AmountKeypadInner);

const useStyles = makeStyles(({ Colors }) => ({
  pad: {
    gap: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  key: {
    flex: 1,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
  },
  keySecondary: {
    backgroundColor: Colors.surfaceSecondary,
  },
  keyText: {
    fontSize: Typography.xl,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  keyTextSecondary: {
    fontSize: Typography.lg,
    color: Colors.textSecondary,
  },
}));
