import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  LayoutAnimation,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { getPatients, updatePatient } from '@/services/offline/patientService.offline';
import { Typography, Spacing, BorderRadius, makeStyles } from '@/constants/theme';
import { useTabBarMetrics } from '@/hooks/useTabBarMetrics';
import { EmptyState } from '@/components/ui/EmptyState';
import { PatientSearchPicker } from '@/components/ui/PatientSearchPicker';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/contexts/ToastContext';
import { getReadableError } from '@/lib/errorMessages';
import { getInitials } from '@/lib/formatters';
import type { Patient } from '@/types';

// Lets the toggle's thumb animation finish before the row leaves the current tab.
const STATUS_CHANGE_DELAY_MS = 250;

export default function PatientsScreen() {
  const { Colors, Shadows, styles } = useStyles();
  const { overlayHeight } = useTabBarMetrics();
  const { t } = useTranslation();
  const router = useRouter();
  const { showToast } = useToast();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'active' | 'inactive'>('active');

  const loadPatients = useCallback(async () => {
    setError(null);
    const result = await getPatients('all');

    if (result.error) {
      setError(result.error);
    }
    setPatients(result.data);
  }, []);

  useFocusEffect(
    useCallback(() => {
      setIsLoading(true);
      loadPatients().finally(() => setIsLoading(false));
    }, [loadPatients])
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadPatients();
    setIsRefreshing(false);
  };

  const filteredPatients = React.useMemo(() => {
    return patients.filter(p => 
      filterStatus === 'active' ? p.is_active !== false : p.is_active === false
    );
  }, [patients, filterStatus]);

  const setPatientActive = useCallback((id: string, isActive: boolean) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setPatients(prev => prev.map(p => (p.id === id ? { ...p, is_active: isActive } : p)));
  }, []);

  const changePatientStatus = useCallback(
    async (patient: Patient, isActive: boolean) => {
      await new Promise(resolve => setTimeout(resolve, STATUS_CHANGE_DELAY_MS));
      setPatientActive(patient.id, isActive);

      const { error: updateError } = await updatePatient(patient.id, { is_active: isActive });
      if (updateError) {
        setPatientActive(patient.id, !isActive);
        showToast(getReadableError(updateError), 'error');
      }
    },
    [setPatientActive, showToast],
  );

  const renderPatientCard = useCallback(({ item }: { item: Patient }) => (
    <TouchableOpacity
      style={[styles.patientCard, Shadows.md]}
      onPress={() => router.push(`/patient/${item.id}` as any)}
      activeOpacity={0.7}
    >
      <View style={[styles.avatarContainer, item.is_active === false && { backgroundColor: Colors.surfaceSecondary, borderColor: Colors.border }]}>
        <Text style={[styles.avatarText, item.is_active === false && { color: Colors.textSecondary }]}>{getInitials(item.full_name)}</Text>
      </View>
      <View style={styles.patientInfo}>
        <Text style={[styles.patientName, item.is_active === false && { color: Colors.textSecondary }]} numberOfLines={1}>{item.full_name}</Text>
        <View style={styles.patientMeta}>
          <Ionicons name="call-outline" size={14} color={Colors.textTertiary} />
          <Text style={styles.patientMetaText}>{item.phone || t('patients.noPhone')}</Text>
        </View>
      </View>
      <StatusToggle
        value={item.is_active !== false}
        onToggle={(next) => changePatientStatus(item, next)}
        activeLabel={t('patients.active')}
        inactiveLabel={t('patients.inactive')}
        accessibilityLabel={t('patients.statusToggleLabel', { name: item.full_name })}
      />
    </TouchableOpacity>
  ), [router, t, changePatientStatus, styles, Colors, Shadows]);

  if (isLoading && patients.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Search bar & Filter */}
      <View style={styles.headerContainer}>
        <PatientSearchPicker
          patients={patients} // pass all patients so user can search globally if needed
          loading={isLoading}
          value={null}
          placeholder={t('patients.searchPlaceholder')}
          onSelect={(patient) => router.push(`/patient/${patient.id}` as any)}
          style={{ 
            backgroundColor: Colors.surface, 
            borderWidth: 1, 
            borderColor: Colors.border,
            borderRadius: BorderRadius.lg
          }}
        />
        
        <View style={styles.filterTabs}>
          <TouchableOpacity
            style={[styles.filterTab, filterStatus === 'active' && styles.filterTabActiveSelected]}
            onPress={() => setFilterStatus('active')}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterTabText, filterStatus === 'active' && styles.filterTabActiveSelectedText]}>{t('patients.active')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterTab, filterStatus === 'inactive' && styles.filterTabActive]}
            onPress={() => setFilterStatus('inactive')}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterTabText, filterStatus === 'inactive' && styles.filterTabTextActive]}>{t('patients.inactive')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {error && (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={16} color={Colors.error} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {/* Patient count */}
      {filteredPatients.length > 0 && (
        <View style={styles.countContainer}>
          <Text style={styles.countText}>
            {filteredPatients.length} {filterStatus === 'active' ? t('patients.active') : t('patients.inactive')}{' '}
            {filteredPatients.length !== 1 ? t('patients.patientCountSuffixPlural') : t('patients.patientCountSuffix')}
          </Text>
        </View>
      )}

      {/* Patient list or empty state */}
      {filteredPatients.length === 0 && !isLoading ? (
        <EmptyState
          icon={filterStatus === 'active' ? "people-outline" : "archive-outline"}
          title={filterStatus === 'active' ? t('patients.noActiveTitle') : t('patients.noInactiveTitle')}
          subtitle={filterStatus === 'active'
            ? t('patients.noActiveSubtitle')
            : t('patients.noInactiveSubtitle')}
          actionLabel={filterStatus === 'active' ? t('patients.addPatient') : undefined}
          onAction={filterStatus === 'active' ? () => router.push('/patient/add' as any) : undefined}
        />
      ) : (
        <FlatList
          data={filteredPatients}
          keyExtractor={(item) => item.id}
          renderItem={renderPatientCard}
          contentContainerStyle={[styles.listContent, { paddingBottom: overlayHeight }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl progressBackgroundColor={Colors.surface}
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
        />
      )}

      {/* Floating Action Button */}
      <TouchableOpacity
        style={[styles.fab, { bottom: overlayHeight }]}
        onPress={() => router.push('/patient/add' as any)}
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={28} color={Colors.textInverse} />
      </TouchableOpacity>
    </View>
  );
}

const useStyles = makeStyles(({ Colors, Shadows }) => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  headerContainer: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  filterTabs: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.full,
    padding: 3,
    marginTop: Spacing.sm,
  },
  filterTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  filterTabActive: {
    backgroundColor: Colors.surface,
    ...Shadows.sm,
  },
  // The selected 'Active' tab gets its own green treatment (distinct from
  // filterTabActive, which the selected 'Inactive' tab still uses).
  filterTabActiveSelected: {
    backgroundColor: Colors.successSurface,
    ...Shadows.sm,
  },
  filterTabText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    fontWeight: Typography.medium,
  },
  filterTabTextActive: {
    color: Colors.primary,
    fontWeight: Typography.bold,
  },
  filterTabActiveSelectedText: {
    color: Colors.success,
    fontWeight: Typography.bold,
  },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.errorLight,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  errorText: {
    fontSize: Typography.sm,
    color: Colors.error,
    flex: 1,
  },
  countContainer: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
  },
  countText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    fontWeight: Typography.medium,
  },
  listContent: {
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing['6xl'],
  },
  patientCard: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: BorderRadius.xl,
    marginBottom: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: Spacing.base,
  },
  avatarContainer: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.primaryFaded,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.primaryFaded,
  },
  avatarText: {
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.primary,
  },
  patientInfo: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  patientName: {
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: 4,
  },
  patientMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  patientMetaText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  fab: {
    position: 'absolute',
    right: Spacing.lg,
    bottom: Spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primaryFill,
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadows.xl,
  },
}));
