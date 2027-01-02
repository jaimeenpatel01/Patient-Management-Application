import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { useRouter, Stack, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { createAttendance, updateAttendance, getAttendanceById } from '@/services/offline/attendanceService.offline';
import { Spacing, makeStyles } from '@/constants/theme';
import { Input } from '@/components/ui/Input';
import { PatientSearchPicker } from '@/components/ui/PatientSearchPicker';
import { AppDateTimePicker } from '@/components/ui/DateTimePicker';
import { WizardFieldLabel, WizardFooter, WizardHeading } from '@/components/ui/FormWizard';
import { SuccessModal } from '@/components/ui/SuccessModal';
import type { Patient } from '@/types';
import { getPatients } from '@/services/offline/patientService.offline';
import { useAlert } from '@/contexts/AlertContext';
import { toLocalDateString } from '@/lib/formatters';
import { formColumn } from '@/lib/responsive';

export default function MarkAttendanceScreen() {
  const { Colors, styles } = useStyles();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { showAlert } = useAlert();

  const [patients, setPatients] = useState<Patient[]>([]);
  const [isLoadingPatients, setIsLoadingPatients] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFetchingRecord, setIsFetchingRecord] = useState(!!id);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [attendanceDate, setAttendanceDate] = useState(toLocalDateString(new Date()));

  const now = new Date();
  const currentHours = String(now.getHours()).padStart(2, '0');
  const currentMins = String(now.getMinutes()).padStart(2, '0');
  const [attendanceTime, setAttendanceTime] = useState(`${currentHours}:${currentMins}`);

  const [notes, setNotes] = useState('');

  useFocusEffect(
    React.useCallback(() => {
      getPatients().then((result) => {
        if (result.data) {
          setPatients(result.data);
        }
        setIsLoadingPatients(false);
      });
    }, [])
  );

  useEffect(() => {
    if (id) {
      const fetchRecord = async () => {
        const { data } = await getAttendanceById(id);
        if (data) {
          setSelectedPatientId(data.patient_id);
          setAttendanceDate(data.attendance_date);
          setAttendanceTime(data.attendance_time.substring(0, 5));
          setNotes(data.notes || '');
        }
        setIsFetchingRecord(false);
      };
      fetchRecord();
    }
  }, [id]);

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!selectedPatientId) e.patient = 'Select a patient';
    if (!attendanceDate) e.date = 'Date is required';
    if (!attendanceTime) e.time = 'Time is required';

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate() || !selectedPatientId) return;

    setIsSubmitting(true);
    let error: string | null = null;

    if (id) {
      const res = await updateAttendance(id, {
        patient_id: selectedPatientId,
        attendance_date: attendanceDate,
        attendance_time: attendanceTime,
        notes: notes.trim() || null,
      });
      error = res.error;
    } else {
      const res = await createAttendance({
        patient_id: selectedPatientId,
        attendance_date: attendanceDate,
        attendance_time: attendanceTime,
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

  return (
    <>
      <Stack.Screen options={{ title: id ? 'Edit Attendance' : 'Mark Attendance' }} />
      <View style={styles.container}>
        <KeyboardAwareScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          enableOnAndroid={true}
          extraScrollHeight={50}
        >
          <WizardHeading
            title={id ? 'Update this visit' : 'Who did you see?'}
            subtitle={
              id ? 'Change the patient, time or notes.' : "Today's date and time are filled in already."
            }
          />

          <WizardFieldLabel>Patient</WizardFieldLabel>
          <PatientSearchPicker
            patients={patients}
            loading={isLoadingPatients}
            value={selectedPatientId}
            onSelect={(patient) => setSelectedPatientId(patient.id)}
            error={errors.patient}
            placeholder="Select patient"
          />

          <View style={styles.row}>
            <View style={styles.rowItem}>
              <AppDateTimePicker
                label="Date"
                value={attendanceDate}
                onChange={setAttendanceDate}
                mode="date"
                error={errors.date}
              />
            </View>
            <View style={styles.rowItem}>
              <AppDateTimePicker
                label="Time"
                value={attendanceTime}
                onChange={setAttendanceTime}
                mode="time"
                error={errors.time}
              />
            </View>
          </View>

          <Input
            label="Notes (optional)"
            placeholder="Optional notes..."
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={3}
          />
        </KeyboardAwareScrollView>

        <WizardFooter
          onNext={handleSubmit}
          nextLabel={id ? 'Save Changes' : 'Mark Attendance'}
          loading={isSubmitting}
          nextIcon={
            <Ionicons name={id ? 'save' : 'checkmark-circle'} size={20} color={Colors.textInverse} />
          }
        />
      </View>

      <SuccessModal
        visible={showSuccessModal}
        message={id ? 'Attendance updated successfully.' : 'Attendance marked successfully.'}
      />
    </>
  );
}

const useStyles = makeStyles(({ Colors }) => ({
  container: { flex: 1, backgroundColor: Colors.background },
  centered: { justifyContent: 'center', alignItems: 'center' },
  content: { ...formColumn, padding: Spacing.base, paddingBottom: Spacing.xl },
  row: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.base,
  },
  rowItem: {
    flex: 1,
  },
}));
