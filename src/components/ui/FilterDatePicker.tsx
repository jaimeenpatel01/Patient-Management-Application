import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Modal, Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Typography, Spacing, BorderRadius, makeStyles } from '@/constants/theme';
import { useLayout } from '@/hooks/useLayout';
import { FORM_MAX_WIDTH } from '@/lib/responsive';

interface FilterDatePickerProps {
  visible: boolean;
  /** The day currently filtered on, or null for "no filter" (opens on today). */
  value: Date | null;
  onSelect: (date: Date) => void;
  onClose: () => void;
}

/**
 * The day filter behind the calendar button in the Attendance, Appointments and
 * Payments headers.
 *
 * On Android the community picker is a native dialog, so rendering it is enough.
 * On iOS it is an ordinary *view*: `display="default"` lays a compact field out
 * wherever it is mounted, which put a stray date chip under the header instead
 * of a picker. iOS therefore gets a bottom sheet holding the wheel picker,
 * matching the in-form `AppDateTimePicker`.
 *
 * On a tablet an edge-to-edge sheet strands Cancel and Done at opposite corners
 * of a 1000 dp window, so it becomes a centred dialog capped at `FORM_MAX_WIDTH`
 * — the same cap the forms use.
 */
export function FilterDatePicker({ visible, value, onSelect, onClose }: FilterDatePickerProps) {
  const { Colors, isDark, styles } = useStyles();
  const { isTablet } = useLayout();
  const [draft, setDraft] = useState<Date | null>(null);

  if (!visible) return null;

  const current = value || new Date();

  if (Platform.OS === 'android') {
    return (
      <DateTimePicker
        value={current}
        mode="date"
        display="default"
        onChange={(event, selectedDate) => {
          onClose();
          if (event.type === 'set' && selectedDate) {
            onSelect(selectedDate);
          }
        }}
      />
    );
  }

  const dismiss = () => {
    setDraft(null);
    onClose();
  };

  const confirm = () => {
    const picked = draft;
    setDraft(null);
    onClose();
    onSelect(picked || current);
  };

  return (
    <Modal visible animationType="slide" transparent onRequestClose={dismiss}>
      <TouchableOpacity
        style={[styles.overlay, isTablet ? styles.overlayCentered : null]}
        activeOpacity={1}
        onPress={dismiss}
      >
        <TouchableOpacity style={[styles.sheet, isTablet ? styles.sheetDialog : null]} activeOpacity={1}>
          {/* The handle says "drag me down"; a centred dialog doesn't. */}
          {isTablet ? null : (
            <View style={styles.dragHandleContainer}>
              <View style={styles.dragHandle} />
            </View>
          )}

          <View style={styles.header}>
            <TouchableOpacity onPress={dismiss} style={styles.headerButton}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.title}>Select Date</Text>
            <TouchableOpacity onPress={confirm} style={styles.headerButton}>
              <Text style={styles.doneText}>Done</Text>
            </TouchableOpacity>
          </View>

          <DateTimePicker
            value={draft || current}
            mode="date"
            display="spinner"
            themeVariant={isDark ? 'dark' : 'light'}
            textColor={Colors.text}
            onChange={(_event, selectedDate) => {
              if (selectedDate) setDraft(selectedDate);
            }}
            style={styles.picker}
          />
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const useStyles = makeStyles(({ Colors }) => ({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: Colors.overlayLight,
  },
  overlayCentered: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  sheet: {
    width: '100%',
    backgroundColor: Colors.surface,
    paddingBottom: Spacing.xl,
    borderTopLeftRadius: BorderRadius['2xl'],
    borderTopRightRadius: BorderRadius['2xl'],
  },
  sheetDialog: {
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  headerButton: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    minWidth: 64,
  },
  title: {
    fontSize: Typography.base,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
  cancelText: {
    color: Colors.textSecondary,
    fontSize: Typography.base,
    fontWeight: Typography.medium,
  },
  doneText: {
    color: Colors.primary,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    textAlign: 'right',
  },
  picker: {
    height: 200,
    width: '100%',
  },
}));
