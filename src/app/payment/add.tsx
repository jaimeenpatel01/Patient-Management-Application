import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Keyboard, ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { ActionMenu } from '@/components/ui/ActionMenu';
import { AmountKeypad } from '@/components/ui/AmountKeypad';
import { Button } from '@/components/ui/Button';
import { ChipSelector } from '@/components/ui/ChipSelector';
import { AppDateTimePicker } from '@/components/ui/DateTimePicker';
import { WizardFieldLabel } from '@/components/ui/FormWizard';
import { Input } from '@/components/ui/Input';
import { PatientSearchPicker } from '@/components/ui/PatientSearchPicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SuccessModal } from '@/components/ui/SuccessModal';
import { PAYMENT_METHODS, PAYMENT_STATUSES, PAYMENT_TYPES } from '@/constants/options';
import { BorderRadius, Spacing, Typography, makeStyles, makeThemed } from '@/constants/theme';
import { useAlert } from '@/contexts/AlertContext';
import { FALLBACK_QUICK_AMOUNTS, formatAmountDisplay, suggestQuickAmounts } from '@/lib/amountInput';
import { toLocalDateString } from '@/lib/formatters';
import { supabase } from '@/lib/supabase';
import { getPatients } from '@/services/offline/patientService.offline';
import { createPayment, getPayments, updatePayment } from '@/services/offline/paymentService.offline';
import type { Patient, PaymentMethod, PaymentStatus, PaymentType } from '@/types';
import { formColumn } from '@/lib/responsive';

/** How far back to look for the fees this doctor actually charges. */
const HISTORY_SAMPLE = 50;

const useStatusTints = makeThemed(({ Colors }) => ({
  STATUS_TINTS: {
    paid: Colors.paid,
    pending: Colors.pending,
    partially_paid: Colors.info,
  } as Record<string, string>,
}));

const STATUS_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  paid: 'checkmark-circle',
  pending: 'time',
  partially_paid: 'pie-chart',
};

/**
 * Record Payment, amount first.
 *
 * The amount is the screen, and it is typed on the app's own keypad
 * (`AmountKeypad`) rather than the OS one — the system keyboard used to cover
 * the patient, the method and the Record button while the field it served sat
 * at the top. Everything below the amount is a pre-filled tap: the method,
 * the date and the status read back the usual answer, and the two fields that
 * are usually left alone — payment type and notes — wait behind More details.
 */
export default function AddPaymentScreen() {
  const { Colors, styles } = useStyles();
  const {
    themed: { STATUS_TINTS },
  } = useStatusTints();
  const router = useRouter();
  const { id, patientId: initialPatientId } = useLocalSearchParams<{ id?: string; patientId?: string }>();
  const { showAlert } = useAlert();

  const [patients, setPatients] = useState<Patient[]>([]);
  const [loadingPatients, setLoadingPatients] = useState(true);
  const [isFetchingRecord, setIsFetchingRecord] = useState(!!id);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  const [quickAmounts, setQuickAmounts] = useState<number[]>(FALLBACK_QUICK_AMOUNTS);
  const [showMore, setShowMore] = useState(false);
  const [statusMenuVisible, setStatusMenuVisible] = useState(false);
  /**
   * How much of `amount` was actually collected. Only ever typed for a
   * partially-paid record; 'paid' and 'pending' derive it from the amount, so
   * the field stays out of the way in the two common cases.
   */
  const [amountPaid, setAmountPaid] = useState('');
  // The notes field needs the real keyboard; the keypad steps aside for it.
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  // Form state
  const [patientId, setPatientId] = useState<string>(initialPatientId ?? '');
  const [amount, setAmount] = useState<string>('');
  const [paymentType, setPaymentType] = useState<PaymentType>('consultation');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [status, setStatus] = useState<PaymentStatus>('paid');
  const [paymentDate, setPaymentDate] = useState<string>(toLocalDateString(new Date()));
  const [notes, setNotes] = useState<string>('');

  // useState's lazy initialiser rather than `useRef(...).current`: reading a
  // ref during render makes the React Compiler skip optimising this component,
  // and the useRef form also built a throwaway Animated.Value on every render.
  const [caretOpacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const blink = Animated.loop(
      Animated.sequence([
        Animated.timing(caretOpacity, { toValue: 0, duration: 120, delay: 480, useNativeDriver: true }),
        Animated.timing(caretOpacity, { toValue: 1, duration: 120, delay: 380, useNativeDriver: true }),
      ])
    );
    blink.start();
    return () => blink.stop();
  }, [caretOpacity]);

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setIsKeyboardOpen(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setIsKeyboardOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;

      getPatients().then((result) => {
        if (cancelled) return;
        if (result.error) {
          showAlert('Error', 'Failed to load patients.');
        } else {
          setPatients(result.data);
        }
        setLoadingPatients(false);
      });

      getPayments(0, HISTORY_SAMPLE).then((result) => {
        if (cancelled || result.error) return;
        setQuickAmounts(suggestQuickAmounts(result.data.map((payment) => payment.amount)));
      });

      return () => {
        cancelled = true;
      };
    }, [showAlert])
  );

  useEffect(() => {
    if (id) {
      const fetchRecord = async () => {
        const { data } = await supabase.from('payments').select('*').eq('id', id).single();
        if (data) {
          setPatientId(data.patient_id);
          setAmount(data.amount.toString());
          setPaymentType(data.payment_type as PaymentType);
          setPaymentMethod((data.payment_method || 'upi') as PaymentMethod);
          setStatus(data.status as PaymentStatus);
          setAmountPaid(data.amount_paid != null ? data.amount_paid.toString() : '');
          setPaymentDate(data.payment_date || toLocalDateString(new Date()));
          setNotes(data.notes || '');
        }
        setIsFetchingRecord(false);
      };
      fetchRecord();
    }
  }, [id]);

  const handleStatusChange = (next: PaymentStatus) => {
    setStatus(next);
    if (next !== 'partially_paid') setAmountPaid('');
    if (errors.amountPaid) setErrors((prev) => ({ ...prev, amountPaid: '' }));
  };

  /** What reaches `payments.amount_paid`. See migration 020. */
  const collectedAmount = (): number => {
    if (status === 'paid') return Number(amount);
    if (status === 'partially_paid') return Number(amountPaid);
    return 0;
  };

  const handleAmountChange = (next: string) => {
    setAmount(next);
    if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!patientId) newErrors.patientId = 'Please select a patient';
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      newErrors.amount = 'Enter an amount';
    }
    if (status === 'partially_paid') {
      const paid = Number(amountPaid);
      if (!amountPaid || isNaN(paid) || paid <= 0) {
        newErrors.amountPaid = 'Enter how much was received';
      } else if (paid >= Number(amount)) {
        newErrors.amountPaid = 'Must be less than the total — mark it Paid instead';
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    setIsSubmitting(true);
    let error;
    if (id) {
      const res = await updatePayment(id, {
        patient_id: patientId,
        amount: Number(amount),
        amount_paid: collectedAmount(),
        payment_type: paymentType,
        payment_method: paymentMethod,
        status: status,
        payment_date: paymentDate,
        notes: notes.trim() || null,
      });
      error = res.error;
    } else {
      const res = await createPayment({
        patient_id: patientId,
        attendance_id: null,
        amount: Number(amount),
        amount_paid: collectedAmount(),
        payment_type: paymentType,
        payment_method: paymentMethod,
        status: status,
        payment_date: paymentDate,
        notes: notes.trim() || null,
      });
      error = res.error;
    }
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

  const statusLabel = PAYMENT_STATUSES.find((option) => option.value === status)?.label ?? status;
  const statusTint = STATUS_TINTS[status] ?? Colors.textSecondary;
  const typedAmount = formatAmountDisplay(amount);

  return (
    <>
      <Stack.Screen options={{ title: id ? 'Edit Payment' : 'Record Payment' }} />

      <View style={styles.container}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.amountBlock}>
            <Text style={styles.amountLabel}>
              {status === 'paid' ? 'AMOUNT RECEIVED' : 'TOTAL AMOUNT'}
            </Text>
            <View style={styles.amountRow}>
              <Text style={styles.rupee}>₹</Text>
              <Text style={[styles.amount, !typedAmount && styles.amountEmpty]} numberOfLines={1}>
                {typedAmount || '0'}
              </Text>
              <Animated.View style={[styles.caret, { opacity: caretOpacity }]} />
            </View>
            {errors.amount ? <Text style={styles.amountError}>{errors.amount}</Text> : null}
          </View>

          <View style={styles.quickRow}>
            {quickAmounts.map((quick) => {
              const isActive = Number(amount) === quick;
              return (
                <TouchableOpacity
                  key={quick}
                  style={[styles.quickChip, isActive && styles.quickChipActive]}
                  onPress={() => handleAmountChange(String(quick))}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                >
                  <Text style={[styles.quickChipText, isActive && styles.quickChipTextActive]}>
                    ₹{formatAmountDisplay(String(quick))}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <PatientSearchPicker
            patients={patients}
            loading={loadingPatients}
            value={patientId || null}
            onSelect={(patient) => {
              setPatientId(patient.id);
              if (errors.patientId) setErrors((prev) => ({ ...prev, patientId: '' }));
            }}
            error={errors.patientId}
            placeholder="Select patient"
          />

          <View style={styles.methodBlock}>
            <SegmentedControl options={PAYMENT_METHODS} value={paymentMethod} onChange={setPaymentMethod} />
          </View>

          <View style={styles.pillRow}>
            <AppDateTimePicker value={paymentDate} onChange={setPaymentDate} mode="date" compact />

            <TouchableOpacity
              style={styles.statusPill}
              onPress={() => setStatusMenuVisible(true)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Payment status: ${statusLabel}`}
            >
              <View style={[styles.statusDot, { backgroundColor: statusTint }]} />
              <Text style={styles.statusText} numberOfLines={1}>
                {statusLabel}
              </Text>
              <Ionicons name="chevron-down" size={16} color={Colors.textTertiary} />
            </TouchableOpacity>
          </View>

          {status === 'partially_paid' && (
            <Input
              label="Amount received"
              value={amountPaid}
              onChangeText={(next) => {
                setAmountPaid(next);
                if (errors.amountPaid) setErrors((prev) => ({ ...prev, amountPaid: '' }));
              }}
              keyboardType="numeric"
              placeholder="0"
              leftIcon="cash-outline"
              error={errors.amountPaid}
              hint={
                amountPaid && Number(amountPaid) > 0 && Number(amountPaid) < Number(amount)
                  ? `₹${(Number(amount) - Number(amountPaid)).toLocaleString()} still due`
                  : 'How much the patient has paid so far'
              }
            />
          )}

          <TouchableOpacity
            style={styles.moreToggle}
            onPress={() => setShowMore((open) => !open)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityState={{ expanded: showMore }}
          >
            <Text style={styles.moreText}>{showMore ? 'Fewer details' : 'More details'}</Text>
            <Ionicons name={showMore ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.primary} />
          </TouchableOpacity>

          {showMore && (
            <View>
              <WizardFieldLabel>Payment type</WizardFieldLabel>
              <ChipSelector options={PAYMENT_TYPES} value={paymentType} onChange={setPaymentType} />

              <Input
                label="Notes (optional)"
                placeholder="Add any extra details..."
                value={notes}
                onChangeText={setNotes}
                multiline
                numberOfLines={3}
                containerStyle={styles.notes}
              />
            </View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          {!isKeyboardOpen && <AmountKeypad value={amount} onChange={handleAmountChange} />}
          <Button
            title={id ? 'Save Changes' : 'Record Payment'}
            onPress={handleSubmit}
            loading={isSubmitting}
            icon={<Ionicons name={id ? 'save' : 'checkmark-circle'} size={20} color={Colors.textInverse} />}
          />
        </View>
      </View>

      <ActionMenu
        visible={statusMenuVisible}
        onClose={() => setStatusMenuVisible(false)}
        title="Payment status"
        options={PAYMENT_STATUSES.map((option) => ({
          label: option.label,
          icon: STATUS_ICONS[option.value] ?? 'ellipse',
          color: STATUS_TINTS[option.value],
          onPress: () => {
            handleStatusChange(option.value);
            setStatusMenuVisible(false);
          },
        }))}
      />

      <SuccessModal
        visible={showSuccessModal}
        message={id ? 'Payment updated successfully.' : 'Payment recorded successfully.'}
      />
    </>
  );
}

const useStyles = makeStyles(({ Colors }) => ({
  container: { flex: 1, backgroundColor: Colors.background },
  centered: { justifyContent: 'center', alignItems: 'center' },
  scroll: { flex: 1 },
  content: {
    ...formColumn,
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.base,
  },

  amountBlock: { alignItems: 'center' },
  amountLabel: {
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    letterSpacing: 0.6,
    color: Colors.textTertiary,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  rupee: {
    fontSize: Typography['2xl'],
    fontWeight: Typography.semibold,
    color: Colors.textTertiary,
    marginRight: 2,
  },
  amount: {
    fontSize: 48,
    fontWeight: Typography.bold,
    letterSpacing: -1.5,
    color: Colors.text,
  },
  amountEmpty: { color: Colors.textTertiary },
  caret: {
    width: 2,
    height: 38,
    borderRadius: 1,
    backgroundColor: Colors.primary,
    marginLeft: 3,
  },
  amountError: {
    fontSize: Typography.xs,
    color: Colors.error,
    marginTop: Spacing.sm,
  },

  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.base,
    marginBottom: Spacing.lg,
  },
  quickChip: {
    paddingHorizontal: Spacing.md + 2,
    paddingVertical: Spacing.sm - 1,
    borderRadius: BorderRadius.full,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  quickChipActive: {
    backgroundColor: Colors.primaryFaded,
    borderColor: Colors.primary,
  },
  quickChipText: {
    fontSize: Typography.xs,
    fontWeight: Typography.medium,
    color: Colors.textSecondary,
  },
  quickChipTextActive: {
    color: Colors.primary,
    fontWeight: Typography.semibold,
  },

  methodBlock: { marginTop: Spacing.md },
  pillRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
  statusPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: {
    flex: 1,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },

  moreToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.base,
  },
  moreText: {
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.primary,
  },
  notes: { marginBottom: 0 },

  footer: {

    ...formColumn,
    gap: Spacing.md,
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.base,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    backgroundColor: Colors.background,
  },
}));
