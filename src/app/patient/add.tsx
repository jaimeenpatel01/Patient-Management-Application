import { ChipSelector } from '@/components/ui/ChipSelector';
import {
  WizardFieldLabel,
  WizardFooter,
  WizardHeading,
  WizardProgress,
} from '@/components/ui/FormWizard';
import { Input } from '@/components/ui/Input';
import { SuccessModal } from '@/components/ui/SuccessModal';
import { GENDER_OPTIONS, VISIT_TYPE_OPTIONS } from '@/constants/options';
import { Spacing, Typography, makeStyles } from '@/constants/theme';
import { useAlert } from '@/contexts/AlertContext';
import { validatePatientForm } from '@/lib/validators';
import { createPatient } from '@/services/offline/patientService.offline';
import type { Gender, VisitType } from '@/types';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { formColumn } from '@/lib/responsive';

/**
 * One question per step. `fields` is what the step is allowed to complain
 * about, so the shared validator can run whole and still report only what the
 * person can see right now.
 */
const STEPS = [
  {
    label: 'Basics',
    title: 'Who is the patient?',
    subtitle: 'Name, phone and age. Visit details come next.',
    fields: ['fullName', 'phone', 'age', 'gender'],
  },
  {
    label: 'Visit',
    title: 'Where do you see them?',
    subtitle: 'Visit type and address.',
    fields: ['visitType', 'address'],
  },
];

export default function AddPatientScreen() {
  const { Colors, styles } = useStyles();
  const router = useRouter();
  const { showAlert } = useAlert();
  const [step, setStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  // Form state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender | null>(null);
  const [visitType, setVisitType] = useState<VisitType | null>(null);
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const validateStep = (index: number): boolean => {
    const all = validatePatientForm({ fullName, phone, age, gender, visitType, address });
    const stepErrors = Object.fromEntries(
      Object.entries(all).filter(([field]) => STEPS[index].fields.includes(field))
    );
    setErrors(stepErrors);
    return Object.keys(stepErrors).length === 0;
  };

  const handleContinue = () => {
    if (!validateStep(step)) return;
    setErrors({});
    setStep(step + 1);
  };

  const handleBack = () => {
    setErrors({});
    setStep(step - 1);
  };

  const handleSubmit = async () => {
    if (!validateStep(step)) return;

    setIsSubmitting(true);
    const { error } = await createPatient({
      full_name: fullName.trim(),
      phone: phone.trim() || null,
      age: age.trim() ? parseInt(age.trim(), 10) : null,
      gender: gender,
      visit_type: visitType,
      address: address.trim() || null,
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

  const isLastStep = step === STEPS.length - 1;

  return (
    <>
      <Stack.Screen options={{ title: 'Add Patient' }} />
      <View style={styles.container}>
        <KeyboardAwareScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          enableOnAndroid={true}
          extraScrollHeight={50}
          extraHeight={150}
        >
          <WizardProgress step={step} total={STEPS.length} label={STEPS[step].label} />
          <WizardHeading title={STEPS[step].title} subtitle={STEPS[step].subtitle} />

          {step === 0 ? (
            <>
              <Input
                label="Full name"
                placeholder="Enter patient full name"
                value={fullName}
                onChangeText={setFullName}
                error={errors.fullName}
                autoCapitalize="words"
              />

              <Input
                label="Phone number"
                placeholder="9876543210"
                value={phone}
                onChangeText={(text) => setPhone(text.replace(/[^0-9]/g, '').slice(0, 10))}
                error={errors.phone}
                keyboardType="phone-pad"
                maxLength={10}
              />

              <Input
                label="Age"
                placeholder="e.g. 35"
                value={age}
                onChangeText={(text) => setAge(text.replace(/[^0-9]/g, '').slice(0, 3))}
                error={errors.age}
                keyboardType="number-pad"
                maxLength={3}
              />

              <WizardFieldLabel>Gender</WizardFieldLabel>
              <ChipSelector options={GENDER_OPTIONS} value={gender} onChange={setGender} allowDeselect />
              {errors.gender && <Text style={styles.errorText}>{errors.gender}</Text>}
            </>
          ) : (
            <>
              <WizardFieldLabel>Visit type</WizardFieldLabel>
              <ChipSelector
                options={VISIT_TYPE_OPTIONS}
                value={visitType}
                onChange={setVisitType}
                allowDeselect
              />
              {errors.visitType && <Text style={styles.errorText}>{errors.visitType}</Text>}

              <View style={styles.afterChips}>
                <Input
                  label="Full address"
                  placeholder="Enter patient's full address"
                  value={address}
                  onChangeText={setAddress}
                  error={errors.address}
                  multiline
                  numberOfLines={2}
                />

                <Input
                  label="Notes (optional)"
                  placeholder="Any additional notes..."
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  numberOfLines={3}
                />
              </View>
            </>
          )}
        </KeyboardAwareScrollView>

        <WizardFooter
          onBack={step > 0 ? handleBack : undefined}
          onNext={isLastStep ? handleSubmit : handleContinue}
          nextLabel={isLastStep ? 'Add Patient' : 'Continue'}
          loading={isSubmitting}
          nextIcon={
            <Ionicons
              name={isLastStep ? 'checkmark-circle' : 'arrow-forward'}
              size={20}
              color={Colors.textInverse}
            />
          }
        />
      </View>

      <SuccessModal visible={showSuccessModal} message="Patient added successfully." />
    </>
  );
}

const useStyles = makeStyles(({ Colors }) => ({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { ...formColumn, padding: Spacing.base, paddingBottom: Spacing.xl },
  errorText: {
    color: Colors.error,
    fontSize: Typography.xs,
    marginTop: Spacing.sm,
    marginLeft: Spacing.xs,
  },
  afterChips: {
    marginTop: Spacing.lg,
  },
}));
