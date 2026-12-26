import React from 'react';
import {
  TouchableOpacity,
  Text,
  ActivityIndicator,
  type ViewStyle,
  type TextStyle,
} from 'react-native';
import { Typography, Spacing, BorderRadius, makeStyles, makeThemed } from '@/constants/theme';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: ViewStyle;
  textStyle?: TextStyle;
  fullWidth?: boolean;
}

export const Button = React.memo(function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  style,
  textStyle,
  fullWidth = true,
}: ButtonProps) {
  const { Colors, styles } = useStyles();
  const {
    themed: { variantStyles, variantShadows, variantTextStyles },
  } = useVariants();
  const isDisabled = disabled || loading;

  return (
    <TouchableOpacity
      style={[
        styles.base,
        sizeStyles[size],
        variantStyles[variant],
        variantShadows[variant],
        fullWidth && styles.fullWidth,
        isDisabled && styles.disabled,
        style,
      ]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.7}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'outline' || variant === 'ghost' ? Colors.primary : Colors.textInverse}
        />
      ) : (
        <>
          {icon}
          <Text
            style={[
              styles.text,
              sizeTextStyles[size],
              variantTextStyles[variant],
              icon ? { marginLeft: Spacing.sm } : undefined,
              textStyle,
            ]}
          >
            {title}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
});

const useStyles = makeStyles(() => ({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.5,
  },
  text: {
    fontWeight: Typography.semibold,
  },
}));

const sizeStyles: Record<ButtonSize, ViewStyle> = {
  sm: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.base,
    minHeight: 38,
  },
  md: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    minHeight: 52,
  },
  lg: {
    paddingVertical: Spacing.base,
    paddingHorizontal: Spacing.xl,
    minHeight: 60,
  },
};

const sizeTextStyles: Record<ButtonSize, TextStyle> = {
  sm: { fontSize: Typography.sm },
  md: { fontSize: Typography.base },
  lg: { fontSize: Typography.lg },
};

interface ButtonVariantStyles {
  variantStyles: Record<ButtonVariant, ViewStyle>;
  variantShadows: Record<ButtonVariant, ViewStyle>;
  variantTextStyles: Record<ButtonVariant, TextStyle>;
}

const useVariants = makeThemed<ButtonVariantStyles>(({ Colors }) => ({
  variantStyles: {
    primary: {
      backgroundColor: Colors.primaryFill,
      borderColor: Colors.primaryFill,
    },
    secondary: {
      backgroundColor: Colors.primaryFaded,
      borderColor: Colors.primaryFaded,
    },
    outline: {
      backgroundColor: 'transparent',
      borderColor: Colors.primaryLight,
    },
    danger: {
      backgroundColor: Colors.errorFill,
      borderColor: Colors.errorFill,
    },
    ghost: {
      backgroundColor: 'transparent',
      borderColor: 'transparent',
    },
  },
  variantShadows: {
    primary: {
      shadowColor: Colors.shadowPrimary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 1,
      shadowRadius: 12,
      elevation: 4,
    },
    secondary: {},
    outline: {},
    danger: {
      shadowColor: Colors.shadowDanger,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 1,
      shadowRadius: 12,
      elevation: 4,
    },
    ghost: {},
  },
  variantTextStyles: {
    primary: { color: Colors.textInverse },
    secondary: { color: Colors.primary },
    outline: { color: Colors.primary },
    danger: { color: Colors.textInverse },
    ghost: { color: Colors.primary },
  },
}));
