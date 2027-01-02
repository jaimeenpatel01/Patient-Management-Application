import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Modal, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { Typography, Spacing, BorderRadius, makeStyles } from '@/constants/theme';
import { formatShortDate, formatTime12Hour } from '@/lib/formatters';
import { useLayout } from '@/hooks/useLayout';
import { FORM_MAX_WIDTH } from '@/lib/responsive';

interface CustomDateTimePickerProps {
  label?: string;
  value: string; // YYYY-MM-DD or HH:MM
  onChange: (val: string) => void;
  mode?: 'date' | 'time';
  error?: string;
  /** One line — icon and value side by side — for a tile that sits in a row of pills. */
  compact?: boolean;
}

export function AppDateTimePicker({
  label,
  value,
  onChange,
  mode = 'date',
  error,
  compact = false,
}: CustomDateTimePickerProps) {
  const { Colors, isDark, styles } = useStyles();
  const { isTablet } = useLayout();
  const [show, setShow] = useState(false);

  // Convert string to Date
  const parseDate = () => {
    if (!value) return new Date();
    if (mode === 'date') {
      const [y, m, d] = value.split('-');
      if (y && m && d) {
        return new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
      }
    } else {
      const [h, min] = value.split(':');
      if (h && min) {
        const d = new Date();
        d.setHours(parseInt(h, 10));
        d.setMinutes(parseInt(min, 10));
        return d;
      }
    }
    return new Date();
  };

  const formatDate = (date: Date) => {
    if (mode === 'date') {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const d = String(date.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    } else {
      const h = String(date.getHours()).padStart(2, '0');
      const min = String(date.getMinutes()).padStart(2, '0');
      return `${h}:${min}`;
    }
  };

  const handleChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShow(false);
    }
    if (selectedDate) {
      onChange(formatDate(selectedDate));
    }
  };

  const displayValue = value
    ? mode === 'date'
      ? formatShortDate(value)
      : formatTime12Hour(value)
    : mode === 'date'
      ? 'Pick a date'
      : 'Pick a time';

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      <TouchableOpacity
        style={[styles.tile, compact && styles.tileCompact, error ? styles.tileError : null]}
        onPress={() => setShow(true)}
        activeOpacity={0.7}
      >
        <Ionicons
          name={mode === 'date' ? 'calendar-outline' : 'time-outline'}
          size={18}
          color={Colors.primary}
        />
        {label && <Text style={[styles.label, compact && styles.labelCompact]}>{label}</Text>}
        <Text
          style={[styles.valueText, compact && styles.valueTextCompact, !value && styles.placeholderText]}
          numberOfLines={1}
        >
          {displayValue}
        </Text>
      </TouchableOpacity>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      {/* Android uses a native dialog implicitly when rendered */}
      {Platform.OS === 'android' && show && (
        <DateTimePicker
          value={parseDate()}
          mode={mode}
          display="default"
          onChange={handleChange}
        />
      )}

      {/* iOS typically needs a modal + done button for the spinner */}
      {Platform.OS === 'ios' && (
        <Modal visible={show} animationType="slide" transparent={true}>
          <View style={[styles.modalOverlay, isTablet ? styles.modalOverlayCentered : null]}>
            <View style={[styles.pickerContainer, isTablet ? styles.pickerDialog : null]}>
              {/* Drag handle — a centred dialog isn't dragged, so only the sheet gets one. */}
              {isTablet ? null : (
                <View style={styles.dragHandleContainer}>
                  <View style={styles.dragHandle} />
                </View>
              )}

              <View style={styles.pickerHeader}>
                <Text style={styles.pickerTitle}>
                  {mode === 'date' ? 'Select Date' : 'Select Time'}
                </Text>
                <TouchableOpacity onPress={() => setShow(false)} style={styles.doneButton}>
                  <Text style={styles.doneText}>Done</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={parseDate()}
                mode={mode}
                display="spinner"
                themeVariant={isDark ? 'dark' : 'light'}
                textColor={Colors.text}
                accentColor={Colors.primary}
                onChange={handleChange}
                style={styles.iosPicker}
              />
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ Colors }) => ({
  container: {
    marginBottom: Spacing.md,
  },
  containerCompact: {
    flex: 1,
    marginBottom: 0,
  },
  // Icon, then label, then value — stacked, so two of these sit side by side in
  // a row without the value ever being squeezed onto a second line.
  tile: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
  },
  tileCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  tileError: {
    borderColor: Colors.error,
  },
  label: {
    fontSize: Typography.xs,
    fontWeight: Typography.medium,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    color: Colors.textTertiary,
    marginTop: Spacing.sm + 2,
  },
  labelCompact: {
    marginTop: 0,
  },
  valueText: {
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.text,
    marginTop: Spacing.xs / 2,
  },
  valueTextCompact: {
    flexShrink: 1,
    fontSize: Typography.sm,
    marginTop: 0,
  },
  placeholderText: {
    color: Colors.textTertiary,
  },
  errorText: {
    fontSize: Typography.xs,
    color: Colors.error,
    marginTop: Spacing.xs,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: Colors.overlayLight,
  },
  modalOverlayCentered: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  pickerContainer: {
    width: '100%',
    backgroundColor: Colors.surface,
    paddingBottom: Spacing.xl,
    borderTopLeftRadius: BorderRadius['2xl'],
    borderTopRightRadius: BorderRadius['2xl'],
  },
  pickerDialog: {
    maxWidth: FORM_MAX_WIDTH,
    alignSelf: 'center',
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.md,
    borderRadius: BorderRadius['2xl'],
    overflow: 'hidden',
  },
  dragHandleContainer: {
    alignItems: 'center',
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.disabled,
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  pickerTitle: {
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  doneButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  doneText: {
    color: Colors.primary,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
  },
  iosPicker: {
    height: 200,
    width: '100%',
  },
}));
