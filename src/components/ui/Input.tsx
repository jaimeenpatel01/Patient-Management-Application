import React, { useState, useRef } from 'react';
import {
  View,
  TextInput,
  Text,
  TouchableOpacity,
  Pressable,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Typography, Spacing, BorderRadius, makeStyles } from '@/constants/theme';

interface InputProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  containerStyle?: ViewStyle;
}

/**
 * One tall field with its label sitting inside, above the value. The whole box
 * is the tap target, so the label never competes with the text for the touch.
 */
export function Input({
  label,
  error,
  hint,
  leftIcon,
  secureTextEntry,
  containerStyle,
  ...props
}: InputProps) {
  const { Colors, styles } = useStyles();
  const [isFocused, setIsFocused] = useState(false);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const inputRef = useRef<TextInput>(null);

  const isPassword = secureTextEntry !== undefined;
  const isMultiline = props.multiline;

  return (
    <View style={[styles.container, containerStyle]}>
      <Pressable
        style={[
          styles.field,
          isMultiline ? styles.fieldMultiline : undefined,
          isFocused && styles.fieldFocused,
          error ? styles.fieldError : undefined,
        ]}
        onPress={() => inputRef.current?.focus()}
      >
        {leftIcon && (
          <Ionicons
            name={leftIcon}
            size={20}
            color={isFocused ? Colors.primary : Colors.textTertiary}
            style={styles.leftIcon}
          />
        )}

        <View style={styles.stack}>
          {label && (
            <Text style={[styles.label, isFocused && styles.labelFocused]} numberOfLines={1}>
              {label}
            </Text>
          )}
          <TextInput
            ref={inputRef}
            style={[styles.input, isMultiline ? styles.inputMultiline : undefined]}
            placeholderTextColor={Colors.textTertiary}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            secureTextEntry={isPassword && !isPasswordVisible}
            autoCapitalize="none"
            {...props}
          />
        </View>

        {isPassword && (
          <TouchableOpacity
            onPress={() => setIsPasswordVisible(!isPasswordVisible)}
            style={styles.eyeButton}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons
              name={isPasswordVisible ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={Colors.textTertiary}
            />
          </TouchableOpacity>
        )}
      </Pressable>

      {error && <Text style={styles.error}>{error}</Text>}
      {hint && !error && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

const useStyles = makeStyles(({ Colors }) => ({
  container: {
    marginBottom: Spacing.md,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 58,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.surface,
  },
  fieldMultiline: {
    alignItems: 'flex-start',
  },
  fieldFocused: {
    borderColor: Colors.borderFocused,
  },
  fieldError: {
    borderColor: Colors.error,
  },
  leftIcon: {
    marginRight: Spacing.md,
  },
  stack: {
    flex: 1,
  },
  label: {
    fontSize: Typography.xs,
    fontWeight: Typography.medium,
    letterSpacing: 0.3,
    color: Colors.textTertiary,
  },
  labelFocused: {
    color: Colors.primary,
  },
  input: {
    fontSize: Typography.base,
    color: Colors.text,
    // The field's own padding sets the height; RN's default inner padding would
    // stack on top of it and push the box past 58.
    padding: 0,
    marginTop: Spacing.xs / 2,
  },
  inputMultiline: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  eyeButton: {
    marginLeft: Spacing.sm,
  },
  error: {
    fontSize: Typography.xs,
    color: Colors.error,
    marginTop: Spacing.xs,
    marginLeft: Spacing.xs,
  },
  hint: {
    fontSize: Typography.xs,
    color: Colors.textTertiary,
    marginTop: Spacing.xs,
    marginLeft: Spacing.xs,
  },
}));
