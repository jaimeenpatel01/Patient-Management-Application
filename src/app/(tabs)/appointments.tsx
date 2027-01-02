import React, { useState, useCallback, useMemo, useRef } from 'react';
import { View, Text, SectionList, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { useRouter, useFocusEffect, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAlert } from '@/contexts/AlertContext';
import { useToast } from '@/contexts/ToastContext';
import {
  getAppointments,
  updateAppointment,
  deleteAppointment,
  cancelAppointmentSeries,
  topUpSeriesIfNeeded,
} from '@/services/offline/appointmentService.offline';
import { createAttendance, getAttendances, deleteAttendance } from '@/services/offline/attendanceService.offline';
import { Typography, Spacing, BorderRadius, makeStyles } from '@/constants/theme';
import { useTabBarMetrics } from '@/hooks/useTabBarMetrics';
import { EmptyState } from '@/components/ui/EmptyState';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ActionMenu, ActionMenuOption } from '@/components/ui/ActionMenu';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CancelSeriesDialog } from '@/components/ui/CancelSeriesDialog';
import { formatTime12Hour, formatRecurrenceSummary, groupItemsByDate, toLocalDateString } from '@/lib/formatters';
import { HISTORY_MONTHS, segmentDateRange, type AppointmentSegment } from '@/lib/appointmentWindow';
import type { Appointment } from '@/types';
import { contentColumn } from '@/lib/responsive';
import { useLayout } from '@/hooks/useLayout';
import { FilterDatePicker } from '@/components/ui/FilterDatePicker';

const PAGE_SIZE = 20;

const SEGMENT_OPTIONS: { label: string; value: AppointmentSegment }[] = [
  { label: 'Upcoming', value: 'upcoming' },
  { label: 'Past', value: 'past' },
];

export default function AppointmentsScreen() {
  const { Colors, Shadows, styles } = useStyles();
  const { overlayHeight } = useTabBarMetrics();
  // Keeps the FAB on the corner of the content column on a wide screen.
  const { gutter } = useLayout();
  const router = useRouter();
  const { showAlert } = useAlert();
  const { showToast } = useToast();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const [activeAppointment, setActiveAppointment] = useState<Appointment | null>(null);
  const [seriesToCancel, setSeriesToCancel] = useState<Appointment | null>(null);

  const [segment, setSegment] = useState<AppointmentSegment>('upcoming');
  const [filterDate, setFilterDate] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);

  // SectionList fires onEndReached as soon as it mounts (an empty list looks
  // scrolled to the end), so a page-1 fetch must not race the initial page-0
  // one. Switching segment has to cut in rather than be blocked, so it bumps
  // the request id instead and the superseded response is dropped on arrival.
  const isFetchingRef = useRef(false);
  const requestIdRef = useRef(0);

  const loadAppointments = useCallback(async (
    pageNumber = 0,
    refresh = false,
    targetDate = filterDate,
    targetSegment = segment,
  ) => {
    if (pageNumber > 0 && isFetchingRef.current) return;

    const requestId = ++requestIdRef.current;
    isFetchingRef.current = true;
    if (pageNumber > 0) setIsLoadingMore(true);

    // A picked date pins the list to that one day; otherwise the segment
    // decides which side of today the list reads.
    const filters = targetDate
      ? { date: toLocalDateString(targetDate) }
      : segmentDateRange(targetSegment, new Date());

    try {
      const { data } = await getAppointments(filters, pageNumber, PAGE_SIZE);
      if (requestId !== requestIdRef.current) return;

      if (refresh || pageNumber === 0) {
        setAppointments(data || []);
      } else {
        setAppointments((prev) => [...prev, ...(data || [])]);
      }

      setHasMore((data?.length || 0) >= PAGE_SIZE);
      setPage(pageNumber);
    } finally {
      setIsLoadingMore(false);
      if (requestId === requestIdRef.current) isFetchingRef.current = false;
    }
  }, [filterDate, segment]);

  // The top-up runs *beside* the list read, not in front of it. It used to be
  // chained — `topUpSeriesIfNeeded().finally(() => loadAppointments(...))` — so
  // every focus of this tab held the screen blank for a full extra set of round
  // trips before the first appointment could render, even though the top-up
  // almost never has anything to do (a series is only extended once its last
  // occurrence falls inside two weeks).
  //
  // Running them concurrently means a top-up that *did* insert something lands
  // after the list has already been read, so that rare case re-reads. The
  // superseded-request guard in `loadAppointments` handles the ordering if the
  // user changes segment in between.
  useFocusEffect(
    useCallback(() => {
      // Guards the re-read below. Without it a top-up still in flight when the
      // user switches segment would call the *previous* closure's
      // `loadAppointments`, which takes a fresh request id and so would win
      // against the segment the user actually picked.
      let active = true;

      loadAppointments(0, true).finally(() => setIsLoading(false));

      topUpSeriesIfNeeded()
        .then(({ added }) => {
          if (active && added > 0) loadAppointments(0, true);
        })
        .catch(() => {});

      return () => {
        active = false;
      };
    }, [loadAppointments])
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadAppointments(0, true);
    setIsRefreshing(false);
  };

  const handleLoadMore = () => {
    if (hasMore && !isLoadingMore && !isRefreshing && !isLoading) {
      loadAppointments(page + 1);
    }
  };

  const handleSegmentChange = (value: AppointmentSegment) => {
    if (value === segment) return;
    setSegment(value);
    setAppointments([]);
    setIsLoading(true);
  };

  const handleDateSelect = (selectedDate: Date) => {
    setFilterDate(selectedDate);
    setAppointments([]);
    setIsLoading(true);
  };

  const clearDateFilter = () => {
    setFilterDate(null);
    setAppointments([]);
    setIsLoading(true);
  };

  const handleMarkStatus = async (appointment: Appointment, status: 'completed' | 'no_show' | 'cancelled') => {
    await updateAppointment(appointment.id, { status });

    if (status === 'completed') {
      const { error } = await createAttendance({
        patient_id: appointment.patient_id,
        attendance_date: appointment.appointment_date,
        attendance_time: appointment.appointment_time,
        notes: appointment.notes,
      });
      if (error) {
        showToast('Appointment marked completed, but logging attendance failed.', 'warning');
      }
    }

    loadAppointments(0, true);
  };

  /** Reverts a completed appointment to scheduled and removes the attendance logged when it was completed. */
  const handleUndoCompleted = async (appointment: Appointment) => {
    const { error } = await updateAppointment(appointment.id, { status: 'scheduled' });
    if (error) {
      showToast('Could not undo. Please try again.', 'error');
      return;
    }

    // Attendances aren't linked to appointments, so match the one Mark Completed
    // created: same patient, date and time.
    const { data: attendances } = await getAttendances(appointment.appointment_date, 0, 100);
    const attendance = attendances?.find(
      (a) => a.patient_id === appointment.patient_id && a.attendance_time === appointment.appointment_time
    );
    if (attendance) {
      await deleteAttendance(attendance.id);
    } else {
      showToast('Appointment set back to scheduled. Check Attendance for a leftover entry.', 'warning');
    }

    loadAppointments(0, true);
  };

  const handleDelete = (id: string) => {
    showAlert('Delete Appointment', 'Are you sure you want to delete this appointment?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteAppointment(id);
          loadAppointments(0, true);
        },
      },
    ]);
  };

  const handleConfirmCancelSeries = async () => {
    const appointment = seriesToCancel;
    setSeriesToCancel(null);
    if (!appointment) return;
    const { error } = await cancelAppointmentSeries(appointment.series_id);
    if (error) {
      showToast('Could not cancel the schedule. Please try again.', 'error');
    }
    loadAppointments(0, true);
  };

  // Past days read newest-first, so yesterday is at the top rather than the
  // oldest appointment on record. A pinned date is a single day either way.
  const sections = useMemo(
    () => groupItemsByDate(
      appointments,
      (a) => a.appointment_date,
      !filterDate && segment === 'past' ? 'desc' : 'asc'
    ),
    [appointments, filterDate, segment]
  );

  /** The segment switch, or — while a date is pinned — the chip that clears it. */
  const renderListControls = () => (
    <View style={styles.controlsContainer}>
      {filterDate ? (
        <View style={styles.activeFilterChip}>
          <Ionicons name="calendar" size={16} color={Colors.primary} style={{ marginRight: 6 }} />
          <Text style={styles.activeFilterText}>{filterDate.toLocaleDateString()}</Text>
          <TouchableOpacity onPress={clearDateFilter} style={styles.clearFilterBtn}>
            <Ionicons name="close-circle" size={20} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
      ) : (
        <SegmentedControl options={SEGMENT_OPTIONS} value={segment} onChange={handleSegmentChange} />
      )}
    </View>
  );

  const renderCard = useCallback(({ item }: { item: Appointment }) => {
    const isRecurring = item.series && item.series.frequency !== 'one_off';
    return (
      <View style={[Shadows.md, styles.card]}>
        <View style={styles.cardHeader}>
          <View style={styles.patientInfo}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {item.patient?.full_name?.charAt(0).toUpperCase() || '?'}
              </Text>
            </View>
            <View>
              <Text style={styles.patientName}>{item.patient?.full_name || 'Unknown Patient'}</Text>
              <View style={styles.dateTimeRow}>
                <Ionicons name="time-outline" size={14} color={Colors.textSecondary} />
                <Text style={styles.dateTimeText}>{formatTime12Hour(item.appointment_time)}</Text>
                {isRecurring && (
                  <Ionicons name="repeat" size={14} color={Colors.primary} style={{ marginLeft: Spacing.sm }} />
                )}
              </View>
            </View>
          </View>
          <View style={styles.actionsContainer}>
            <StatusBadge status={item.status} />
            <TouchableOpacity onPress={() => setActiveAppointment(item)} style={styles.actionBtn}>
              <Ionicons name="ellipsis-vertical" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>
        {item.notes ? (
          <View style={styles.notesContainer}>
            <Text style={styles.notesText} numberOfLines={2}>{item.notes}</Text>
          </View>
        ) : null}
      </View>
    );
  }, [styles, Colors, Shadows]);

  const actionOptions = useMemo((): ActionMenuOption[] => {
    if (!activeAppointment) return [];
    const appointment = activeAppointment;
    const options: ActionMenuOption[] = [];

    if (appointment.status === 'completed') {
      options.push(
        {
          label: 'Record Payment',
          icon: 'wallet',
          color: Colors.primary,
          onPress: () => {
            setActiveAppointment(null);
            router.push(`/payment/add?patientId=${appointment.patient_id}` as any);
          },
        },
        {
          label: 'Add Consultation Notes',
          icon: 'document-text',
          color: Colors.primary,
          onPress: () => {
            setActiveAppointment(null);
            router.push(`/consultation/add?patientId=${appointment.patient_id}` as any);
          },
        },
        {
          label: 'Book Follow-up',
          icon: 'calendar',
          color: Colors.primary,
          onPress: () => {
            setActiveAppointment(null);
            router.push(`/appointment/add?patientId=${appointment.patient_id}` as any);
          },
        },
        {
          label: 'Undo Completed',
          icon: 'arrow-undo',
          color: Colors.warning,
          onPress: () => {
            setActiveAppointment(null);
            handleUndoCompleted(appointment);
          },
        }
      );
    }

    options.push({
      label: 'Edit',
      icon: 'pencil',
      color: Colors.primary,
      onPress: () => {
        setActiveAppointment(null);
        router.push(`/appointment/add?id=${appointment.id}` as any);
      },
    });

    if (appointment.status === 'scheduled') {
      options.push(
        {
          label: 'Mark Completed',
          icon: 'checkmark-circle',
          color: Colors.success,
          onPress: () => {
            setActiveAppointment(null);
            handleMarkStatus(appointment, 'completed');
          },
        },
        {
          label: 'Mark No-show',
          icon: 'close-circle',
          color: Colors.warning,
          onPress: () => {
            setActiveAppointment(null);
            handleMarkStatus(appointment, 'no_show');
          },
        },
        {
          label: 'Cancel This Appointment',
          icon: 'ban',
          color: Colors.error,
          onPress: () => {
            setActiveAppointment(null);
            handleMarkStatus(appointment, 'cancelled');
          },
        }
      );
    }

    if (appointment.series && appointment.series.frequency !== 'one_off') {
      options.push({
        label: 'Cancel Entire Schedule',
        icon: 'trash',
        color: Colors.error,
        onPress: () => {
          setActiveAppointment(null);
          setSeriesToCancel(appointment);
        },
      });
    } else {
      options.push({
        label: 'Delete',
        icon: 'trash',
        color: Colors.error,
        onPress: () => {
          setActiveAppointment(null);
          handleDelete(appointment.id);
        },
      });
    }

    return options;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAppointment]);

  const emptyState: React.ComponentProps<typeof EmptyState> = filterDate
    ? {
        icon: 'calendar-outline',
        title: 'No Appointments',
        subtitle: 'No appointments scheduled for this date.',
        actionLabel: 'Clear Filter',
        onAction: clearDateFilter,
      }
    : segment === 'past'
      ? {
          icon: 'time-outline',
          title: 'No Past Appointments',
          subtitle: `Appointments from the last ${HISTORY_MONTHS} months will appear here.`,
        }
      : {
          icon: 'calendar-outline',
          title: 'No Upcoming Appointments',
          subtitle: 'Schedule a patient appointment to see it here.',
          actionLabel: 'New Appointment',
          onAction: () => router.push('/appointment/add' as any),
        };

  return (
    <View style={styles.container}>
      <Tabs.Screen
        options={{
          headerRight: () => (
            <TouchableOpacity onPress={() => setShowDatePicker(true)} style={{ padding: Spacing.xs }}>
              <Ionicons name="calendar-outline" size={24} color={Colors.textInverse} />
            </TouchableOpacity>
          ),
        }}
      />

      <FilterDatePicker
        visible={showDatePicker}
        value={filterDate}
        onSelect={handleDateSelect}
        onClose={() => setShowDatePicker(false)}
      />

      {renderListControls()}

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={renderCard}
        renderSectionHeader={({ section: { title } }) => (
          <View style={styles.sectionHeaderContainer}>
            <Ionicons name="calendar" size={16} color={Colors.textTertiary} style={styles.sectionHeaderIcon} />
            <Text style={styles.sectionHeaderText}>{title}</Text>
            <View style={styles.sectionHeaderLine} />
          </View>
        )}
        contentContainerStyle={[styles.listContent, { paddingBottom: overlayHeight }]}
        refreshControl={<RefreshControl progressBackgroundColor={Colors.surface} refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={Colors.primary} />}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          isLoadingMore ? (
            <View style={{ padding: Spacing.md }}>
              <ActivityIndicator size="small" color={Colors.primary} />
            </View>
          ) : segment === 'past' && !filterDate && !hasMore && appointments.length > 0 ? (
            <Text style={styles.historyNote}>
              Appointment history is kept for {HISTORY_MONTHS} months.
            </Text>
          ) : null
        }
        ListEmptyComponent={
          isLoading && !isRefreshing ? (
            <View style={styles.listLoading}>
              <ActivityIndicator size="large" color={Colors.primary} />
            </View>
          ) : (
            <EmptyState {...emptyState} />
          )
        }
      />

      <ActionMenu
        visible={!!activeAppointment}
        onClose={() => setActiveAppointment(null)}
        options={actionOptions}
        title={activeAppointment?.series && activeAppointment.series.frequency !== 'one_off'
          ? formatRecurrenceSummary(activeAppointment.series.frequency)
          : undefined}
      />

      <CancelSeriesDialog
        visible={!!seriesToCancel}
        patientName={seriesToCancel?.patient?.full_name || 'this patient'}
        scheduleLabel={seriesToCancel
          ? `${formatRecurrenceSummary(seriesToCancel.series?.frequency ?? 'one_off').toLowerCase()}, ${formatTime12Hour(seriesToCancel.appointment_time)}`
          : ''}
        onKeep={() => setSeriesToCancel(null)}
        onConfirm={handleConfirmCancelSeries}
      />

      <TouchableOpacity style={[styles.fab, { bottom: overlayHeight, right: gutter + Spacing.lg }]} onPress={() => router.push('/appointment/add' as any)} activeOpacity={0.8}>
        <Ionicons name="add" size={28} color={Colors.textInverse} />
      </TouchableOpacity>
    </View>
  );
}

const useStyles = makeStyles(({ Colors, Shadows }) => ({
  container: { flex: 1, backgroundColor: Colors.background },
  listLoading: { paddingVertical: Spacing['4xl'], alignItems: 'center' },
  historyNote: {
    paddingVertical: Spacing.lg,
    textAlign: 'center',
    fontSize: Typography.sm,
    color: Colors.textTertiary,
  },
  listContent: { ...contentColumn, padding: Spacing.base, paddingBottom: Spacing['6xl'], paddingTop: 0 },

  controlsContainer: {

    ...contentColumn,
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.md,
  },
  activeFilterChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryFaded,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  activeFilterText: {
    fontSize: Typography.sm,
    fontWeight: Typography.medium,
    color: Colors.primary,
    marginRight: Spacing.sm,
  },
  clearFilterBtn: {
    padding: 2,
  },

  sectionHeaderContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
    paddingHorizontal: Spacing.xs,
  },
  sectionHeaderIcon: {
    marginRight: Spacing.sm,
  },
  sectionHeaderText: {
    fontSize: Typography.sm,
    fontWeight: Typography.bold,
    color: Colors.textSecondary,
    letterSpacing: 1,
  },
  sectionHeaderLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
    marginLeft: Spacing.md,
  },

  card: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: BorderRadius.xl,
    marginBottom: Spacing.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: Spacing.base,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  patientInfo: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  avatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.primaryFaded,
    justifyContent: 'center', alignItems: 'center', marginRight: Spacing.md,
  },
  avatarText: { fontSize: Typography.lg, fontWeight: Typography.bold, color: Colors.primary },
  patientName: { fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.text, marginBottom: 4 },
  dateTimeRow: { flexDirection: 'row', alignItems: 'center' },
  dateTimeText: { fontSize: Typography.sm, color: Colors.textSecondary, marginLeft: 4, fontWeight: Typography.medium },
  actionsContainer: { flexDirection: 'row', alignItems: 'center' },
  actionBtn: { padding: Spacing.xs, marginLeft: Spacing.xs },
  notesContainer: { marginTop: Spacing.md, paddingTop: Spacing.sm, borderTopWidth: 1, borderTopColor: Colors.borderLight },
  notesText: { fontSize: Typography.sm, color: Colors.textSecondary, fontStyle: 'italic' },
  fab: {
    position: 'absolute', bottom: Spacing.xl, right: Spacing.lg,
    width: 56, height: 56, borderRadius: 28, backgroundColor: Colors.primaryFill,
    justifyContent: 'center', alignItems: 'center', ...Shadows.xl,
  },
}));
