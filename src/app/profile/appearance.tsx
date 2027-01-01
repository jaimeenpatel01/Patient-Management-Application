import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/contexts/ThemeContext';
import { type ThemeMode } from '@/lib/themePreference';
import { Typography, Spacing, BorderRadius, makeStyles } from '@/constants/theme';

interface AppearanceOption {
  mode: ThemeMode;
  label: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const APPEARANCE_OPTIONS: AppearanceOption[] = [
  {
    mode: 'light',
    label: 'Light',
    description: 'Always use the light theme',
    icon: 'sunny-outline',
  },
  {
    mode: 'dark',
    label: 'Dark',
    description: 'Always use the dark theme',
    icon: 'moon-outline',
  },
  {
    mode: 'system',
    label: 'System',
    description: "Match your device's setting",
    icon: 'phone-portrait-outline',
  },
];

export default function AppearanceScreen() {
  const { Colors, Shadows, styles } = useStyles();
  const { mode, setMode } = useTheme();

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.subtitle}>Choose how PhysioDesk looks</Text>

        <View style={[styles.optionsCard, Shadows.sm]}>
          {APPEARANCE_OPTIONS.map((option, index) => {
            const isSelected = mode === option.mode;
            return (
              <React.Fragment key={option.mode}>
                {index > 0 && <View style={styles.divider} />}
                <TouchableOpacity
                  style={styles.optionRow}
                  onPress={() => setMode(option.mode)}
                  activeOpacity={0.6}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                >
                  <View style={styles.optionIcon}>
                    <Ionicons name={option.icon} size={20} color={Colors.primary} />
                  </View>
                  <View style={styles.optionLabels}>
                    <Text style={styles.optionLabel}>{option.label}</Text>
                    <Text style={styles.optionDescription}>{option.description}</Text>
                  </View>
                  {isSelected ? (
                    <Ionicons name="checkmark-circle" size={22} color={Colors.primary} />
                  ) : (
                    <Ionicons name="ellipse-outline" size={22} color={Colors.border} />
                  )}
                </TouchableOpacity>
              </React.Fragment>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ Colors }) => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: Spacing.base,
  },
  subtitle: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.base,
    marginLeft: Spacing.xs,
  },
  optionsCard: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md + 2,
    paddingHorizontal: Spacing.base,
    gap: Spacing.md,
  },
  optionIcon: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primaryFaded,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabels: {
    flex: 1,
  },
  optionLabel: {
    fontSize: Typography.base,
    fontWeight: Typography.medium,
    color: Colors.text,
  },
  optionDescription: {
    fontSize: Typography.xs,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderLight,
    marginLeft: Spacing.base,
  },
}));
