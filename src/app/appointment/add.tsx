import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

import { Button } from '@/components/ui/Button';
import { ChipSelector } from '@/components/ui/ChipSelector';
import { AppDateTimePicker } from '@/components/ui/DateTimePicker';
import { WizardFieldLabel } from '@/components/ui/FormWizard';
import { Input } from '@/components/ui/Input';
import { PatientSearchPicker } from '@/components/ui/PatientSearchPicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Stepper } from '@/components/ui/Stepper';
import { SuccessModal } from '@/components/ui/SuccessModal';
import { BorderRadius, Spacing, Typography, makeStyles } from '@/constants/theme';
import { useAlert } from '@/contexts/AlertContext';
import { buildAppointmentPlan, type AppointmentPlan } from '@/lib/appointmentPlan';
import { withAlpha } from '@/lib/colorUtils';
import { toLocalDateString } from '@/lib/formatters';
import { validateAppointmentForm } from '@/lib/validators';
import {
  createAppointmentSeries,
  getAppointmentById,
  updateAppointment,
} from '@/services/offline/appointmentService.offline';
import { getPatients } from '@/services/offline/patientService.offline';
import type { Patient, RecurrenceEndType, RecurrenceFrequency } from '@/types';
import { formColumn } from '@/lib/responsive';

const FREQUENCY_OPTIONS: { label: string; value: RecurrenceFrequency }[] = [
  { label: 'One-time', value: 'one_off' },
  { label: 'Daily', value: 'daily' },
  { label: 'Weekly', value: 'weekly' },
  { label: 'Biweekly', value: 'biweekly' },
  { label: 'Monthly', value: 'monthly' },
];

const END_TYPE_OPTIONS: { label: string; value: RecurrenceEndType }[] = [
  { label: 'Sessions', value: 'occurrences' },
  { label: 'On a date', value: 'end_date' },
  { label: 'Ongoing', value: 'ongoing' },
];

const DURATION_OPTIONS: { label: string; value: string }[] = [
  { label: '15 min', value: '15' },
  { label: '30 min', value: '30' },
  { label: '45 min', value: '45' },
  { label: '60 min', value: '60' },
];

// One letter each, because seven circles have to fit a phone width. `name` is
// what a screen reader says, since S/T appear twice.
const WEEKDAYS = [
  { label: 'S', name: 'Sunday', value: 0 },
  { label: 'M', name: 'Monday', value: 1 },
  { label: 'T', name: 'Tuesday', value: 2 },
  { label: 'W', name: 'Wednesday', value: 3 },
  { label: 'T', name: 'Thursday', value: 4 },
  { label: 'F', name: 'Friday', value: 5 },
  { label: 'S', name: 'Saturday', value: 6 },
];

/** Sessions suggested the first time someone picks a session count. */
const DEFAULT_OCCURRENCES = '8';

/** Local weekday of a YYYY-MM-DD string, without the UTC round-trip. */
function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

/**
 * The schedule, read back in plain English. It is pinned above the form rather
 * than scrolling with it: it is the only place that says what "weekly, Mon &
 * Wed, 12 sessions" will actually create, so it has to stay in view while the
 * fields below it change.
 *
 * Its height is deliberately fixed. Shrinking it on scroll makes the scroll
 * view below it taller, which lowers the maximum scroll offset, which clamps
 * the offset back — and with content only a little taller than the viewport
 * that loop re-fires every frame and the list judders up and down.
 */
function PlanCard({ plan }: { plan: AppointmentPlan }) {
  const { Colors, styles } = useStyles();

  return (
    <LinearGradient
      colors={[Colors.primaryFill, Colors.primaryDeep]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.planCard}
    >
      <View style={styles.planRow}>
        <View style={styles.planIcon}>
          <Ionicons name="calendar" size={20} color={Colors.textInverse} />
        </View>
        <View style={styles.planText}>
          <Text style={styles.planHeadline} numberOfLines={1}>
            {plan.headline}
          </Text>
          <Text style={styles.planDetail} numberOfLines={1}>
            {plan.detail}
          </Text>
        </View>
        {plan.countBadge ? (
          <View style={styles.planBadge}>
            <Text style={styles.planBadgeText}>{plan.countBadge}</Text>
          </View>
        ) : null}
      </View>

      {plan.chips.length > 0 && (
        <View>
          <View style={styles.planDivider} />
          <View style={styles.planChips}>
            {plan.chips.map((chip) => (
              <View key={chip} style={styles.planChip}>
                <Text style={styles.planChipText}>{chip}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </LinearGradient>
  );
}

function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (days: number[]) => void }) {
  const { styles } = useStyles();
  const toggle = (day: number) => {
    onChange(value.includes(day) ? value.filter((d) => d !== day) : [...value, day].sort());
  };

  return (
    <View style={styles.weekdayRow}>
      {WEEKDAYS.map((day) => {
        const isActive = value.includes(day.value);
        return (
          <TouchableOpacity
            key={day.value}
            style={[styles.weekdayChip, isActive && styles.weekdayChipActive]}
            onPress={() => toggle(day.value)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={day.name}
            accessibilityState={{ selected: isActive }}
          >
            <Text style={[styles.weekdayChipText, isActive && styles.weekdayChipTextActive]}>
              {day.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function AppointmentFormScreen() {
  const { Colors, styles } = useStyles();
  const router = useRouter();
  const { id, patientId: initialPatientId } = useLocalSearchParams<{ id?: string; patientId?: string }>();
  const { showAlert } = useAlert();
  const isEditMode = !!id;

  const [patients, setPatients] = useState<Patient[]>([]);
  const [isLoadingPatients, setIsLoadingPatients] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFetchingRecord, setIsFetchingRecord] = useState(isEditMode);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(initialPatientId ?? null);
  const [date, setDate] = useState(toLocalDateString(new Date()));

  const now = new Date();
  const [time, setTime] = useState(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
  const [duration, setDuration] = useState('30');
  const [notes, setNotes] = useState('');

  const [frequency, setFrequency] = useState<RecurrenceFrequency>('one_off');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([]);
  const [endType, setEndType] = useState<RecurrenceEndType | null>(null);
  const [endDate, setEndDate] = useState('');
  const [occurrencesCount, setOccurrencesCount] = useState('');

  useFocusEffect(
    React.useCallback(() => {
      getPatients().then((result) => {
        if (result.data) setPatients(result.data);
        setIsLoadingPatients(false);
      });
    }, [])
  );

  useEffect(() => {
    if (id) {
      const fetchRecord = async () => {
        const { data } = await getAppointmentById(id);
        if (data) {
          setSelectedPatientId(data.patient_id);
          setDate(data.appointment_date);
          setTime(data.appointment_time.substring(0, 5));
          setDuration(String(data.duration_minutes));
          setNotes(data.notes || '');
        }
        setIsFetchingRecord(false);
      };
      fetchRecord();
    }
  }, [id]);

  const patientName = useMemo(
    () => patients.find((p) => p.id === selectedPatientId)?.full_name ?? null,
    [patients, selectedPatientId]
  );

  const plan = useMemo(
    () =>
      buildAppointmentPlan({
        patientName,
        date,
        time,
        durationMinutes: Number(duration),
        frequency,
        daysOfWeek,
        endType,
        endDate,
        occurrencesCount,
        isEditMode,
      }),
    [patientName, date, time, duration, frequency, daysOfWeek, endType, endDate, occurrencesCount, isEditMode]
  );

  /**
   * Switching to a weekly rhythm with no day picked would otherwise read as
   * "Every week" and silently fall back to the start date's weekday on save.
   * Pre-selecting that same day makes the plan card tell the truth right away.
   */
  const handleFrequencyChange = (next: RecurrenceFrequency) => {
    setFrequency(next);
    if ((next === 'weekly' || next === 'biweekly') && daysOfWeek.length === 0 && date) {
      setDaysOfWeek([weekdayOf(date)]);
    }
  };

  const handleEndTypeChange = (next: RecurrenceEndType) => {
    setEndType(next);
    if (next === 'occurrences' && !occurrencesCount.trim()) {
      setOccurrencesCount(DEFAULT_OCCURRENCES);
    }
  };

  const handleSubmit = async () => {
    if (id) {
      const e: Record<string, string> = {};
      if (!selectedPatientId) e.patient = 'Select a patient';
      if (!date) e.date = 'Date is required';
      if (!time) e.time = 'Time is required';
      setErrors(e);
      if (Object.keys(e).length > 0) return;

      setIsSubmitting(true);
      const { error } = await updateAppointment(id, {
        patient_id: selectedPatientId!,
        appointment_date: date,
        appointment_time: time,
        duration_minutes: Number(duration),
        notes: notes.trim() || null,
      });
      setIsSubmitting(false);

      if (error) {
        showAlert('Error', error);
        return;
      }
      setShowSuccessModal(true);
      setTimeout(() => {
        setShowSuccessModal(false);
        router.back();
      }, 1500);
      return;
    }

    const validationErrors = validateAppointmentForm({
      patientId: selectedPatientId,
      date,
      time,
      frequency,
      daysOfWeek,
      endType,
      endDate,
      occurrencesCount,
    });
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setIsSubmitting(true);
    const { error } = await createAppointmentSeries({
      patient_id: selectedPatientId!,
      start_date: date,
      start_time: time,
      duration_minutes: Number(duration),
      frequency,
      days_of_week: frequency === 'weekly' || frequency === 'biweekly' ? daysOfWeek : null,
      end_type: frequency === 'one_off' ? 'occurrences' : endType!,
      end_date: frequency !== 'one_off' && endType === 'end_date' ? endDate : null,
      occurrences_count: frequency === 'one_off' ? 1 : endType === 'occurrences' ? Number(occurrencesCount) : null,
      notes: notes.trim() || null,
    });
    setIsSubmitting(false);

    if (error) {
      showAlert('Error', error);
    } else {
      setShowSuccessModal(true);
      setTimeout(() => {
        setShowSuccessModal(false);
        router.back();
      }, 1500);
    }
  };

  if (isFetchingRecord) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  const isRecurring = !isEditMode && frequency !== 'one_off';
  const picksWeekdays = frequency === 'weekly' || frequency === 'biweekly';

  return (
    <>
      <Stack.Screen options={{ title: isEditMode ? 'Edit Appointment' : 'New Appointment' }} />

      <View style={styles.container}>
        <View style={styles.planWrap}>
          <PlanCard plan={plan} />
        </View>

        <KeyboardAwareScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          enableOnAndroid={true}
          extraScrollHeight={50}
          extraHeight={150}
        >
          <WizardFieldLabel>Patient</WizardFieldLabel>
          <PatientSearchPicker
            patients={patients}
            loading={isLoadingPatients}
            value={selectedPatientId}
            onSelect={(patient) => setSelectedPatientId(patient.id)}
            error={errors.patient}
            placeholder="Select a patient"
          />

          <View style={styles.afterCard}>
            <View style={styles.row}>
              <View style={styles.rowItem}>
                <AppDateTimePicker
                  label={isEditMode ? 'Date' : 'Starts'}
                  value={date}
                  onChange={setDate}
                  mode="date"
                  error={errors.date}
                />
              </View>
              <View style={styles.rowItem}>
                <AppDateTimePicker label="At" value={time} onChange={setTime} mode="time" error={errors.time} />
              </View>
            </View>
          </View>

          <WizardFieldLabel>Session length</WizardFieldLabel>
          <ChipSelector options={DURATION_OPTIONS} value={duration} onChange={setDuration} />

          {isEditMode ? (
            <View style={styles.editHint}>
              <Ionicons name="information-circle-outline" size={16} color={Colors.textSecondary} />
              <Text style={styles.editHintText}>
                This only changes this appointment. To cancel the whole recurring schedule, use the list
                screen&apos;s menu instead.
              </Text>
            </View>
          ) : (
            <>
              <WizardFieldLabel>Repeats</WizardFieldLabel>
              <ChipSelector options={FREQUENCY_OPTIONS} value={frequency} onChange={handleFrequencyChange} />
              {errors.frequency && <Text style={styles.errorText}>{errors.frequency}</Text>}

              {picksWeekdays && (
                <>
                  <WizardFieldLabel>On these days</WizardFieldLabel>
                  <WeekdayPicker value={daysOfWeek} onChange={setDaysOfWeek} />
                  {errors.daysOfWeek && <Text style={styles.errorText}>{errors.daysOfWeek}</Text>}
                </>
              )}

              {isRecurring && (
                <>
                  <WizardFieldLabel>Ends</WizardFieldLabel>
                  <SegmentedControl options={END_TYPE_OPTIONS} value={endType} onChange={handleEndTypeChange} />
                  {errors.endType && <Text style={styles.errorTextTight}>{errors.endType}</Text>}

                  {endType === 'occurrences' && (
                    <View style={styles.afterSegments}>
                      <Stepper
                        value={occurrencesCount}
                        onChange={setOccurrencesCount}
                        min={1}
                        max={99}
                        caption="sessions"
                        error={errors.occurrencesCount}
                        accessibilityLabel="Number of sessions"
                      />
                    </View>
                  )}

                  {endType === 'end_date' && (
                    <View style={styles.afterSegments}>
                      <AppDateTimePicker
                        label="Last session on"
                        value={endDate}
                        onChange={setEndDate}
                        mode="date"
                        error={errors.endDate}
                      />
                    </View>
                  )}
                </>
              )}
            </>
          )}

          <View style={styles.notesLabel}>
            <WizardFieldLabel>Notes</WizardFieldLabel>
          </View>
          <Input
            placeholder="Optional notes..."
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={3}
            containerStyle={{ marginBottom: 0 }}
          />
        </KeyboardAwareScrollView>

        <View style={styles.footer}>
          <Button
            title={plan.actionLabel}
            onPress={handleSubmit}
            loading={isSubmitting}
            icon={
              <Ionicons
                name={isEditMode ? 'save' : 'calendar'}
                size={20}
                color={Colors.textInverse}
              />
            }
          />
        </View>
      </View>

      <SuccessModal
        visible={showSuccessModal}
        message={isEditMode ? 'Appointment updated successfully.' : 'Appointment scheduled successfully.'}
      />
    </>
  );
}

const useStyles = makeStyles(({ Colors, Shadows }) => ({
  container: { flex: 1, backgroundColor: Colors.background },
  centered: { justifyContent: 'center', alignItems: 'center' },

  planWrap: {
    ...formColumn,
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.base,
    paddingBottom: Spacing.sm,
  },
  planCard: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.base,
    ...Shadows.md,
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  planIcon: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    backgroundColor: withAlpha(Colors.textInverse, 0.16),
    alignItems: 'center',
    justifyContent: 'center',
  },
  planText: { flex: 1 },
  planHeadline: {
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.textInverse,
    letterSpacing: -0.2,
  },
  planDetail: {
    fontSize: Typography.xs + 1,
    color: Colors.textInverseMuted,
    marginTop: 2,
  },
  planBadge: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 2,
    borderRadius: BorderRadius.full,
    backgroundColor: withAlpha(Colors.textInverse, 0.18),
  },
  planBadgeText: {
    fontSize: Typography.xs + 1,
    fontWeight: Typography.bold,
    color: Colors.textInverse,
  },
  planDivider: {
    height: 1,
    backgroundColor: Colors.dividerOnDark,
    marginTop: Spacing.md + 2,
    marginBottom: Spacing.md,
  },
  planChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  planChip: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 1,
    borderRadius: BorderRadius.full,
    backgroundColor: withAlpha(Colors.textInverse, 0.14),
  },
  planChipText: {
    fontSize: Typography.xs,
    fontWeight: Typography.medium,
    color: Colors.textInverse,
  },

  content: {

    ...formColumn,
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xl,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  rowItem: { flex: 1 },
  afterCard: { marginTop: Spacing.md },
  afterSegments: { marginTop: Spacing.md },
  notesLabel: { marginTop: Spacing.lg },
  /** Sits under a control that already carries a bottom margin of its own. */
  errorText: {
    fontSize: Typography.xs,
    color: Colors.error,
    marginTop: -Spacing.sm,
    marginBottom: Spacing.sm,
  },
  errorTextTight: {
    fontSize: Typography.xs,
    color: Colors.error,
    marginTop: Spacing.xs,
    marginLeft: Spacing.xs,
  },

  weekdayRow: {
    flexDirection: 'row',
    gap: Spacing.sm - 1,
    marginBottom: Spacing.base,
  },
  weekdayChip: {
    flex: 1,
    height: 44,
    borderRadius: BorderRadius.full,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  weekdayChipActive: {
    backgroundColor: Colors.primaryFaded,
    borderColor: Colors.primary,
  },
  weekdayChipText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    fontWeight: Typography.medium,
  },
  weekdayChipTextActive: {
    color: Colors.primary,
    fontWeight: Typography.semibold,
  },

  editHint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    gap: Spacing.xs,
  },
  editHintText: {
    flex: 1,
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },

  footer: {

    ...formColumn,
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.base,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    backgroundColor: Colors.background,
  },
}));
