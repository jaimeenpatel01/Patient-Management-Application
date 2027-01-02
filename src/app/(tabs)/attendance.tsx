import React, { useState, useCallback, useMemo, useRef } from 'react';
import { View, Text, SectionList, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { useRouter, useFocusEffect, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useAlert } from '@/contexts/AlertContext';
import { getAttendances, deleteAttendance } from '@/services/offline/attendanceService.offline';
import { Typography, Spacing, BorderRadius, makeStyles } from '@/constants/theme';
import { useTabBarMetrics } from '@/hooks/useTabBarMetrics';
import { EmptyState } from '@/components/ui/EmptyState';
import { ActionMenu } from '@/components/ui/ActionMenu';
import { formatDayHeading, formatTimeParts, getInitials, groupItemsByDate, toLocalDateString } from '@/lib/formatters';
import { attendanceEventFileName } from '@/lib/exportFileName';
import type { Attendance } from '@/types';
import { contentColumn } from '@/lib/responsive';
import { useLayout } from '@/hooks/useLayout';
import { FilterDatePicker } from '@/components/ui/FilterDatePicker';

type AttendanceSection = { title: string; date: string; data: Attendance[] };

const PAGE_SIZE = 20;

// Default length of a physiotherapy session used to compute DTEND when
// generating a calendar event for an attendance record.
const SESSION_DURATION_MINUTES = 30;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Format a Date as a floating-local-time iCalendar DATE-TIME value (no "Z" suffix). */
function formatIcsDateTime(date: Date): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}T${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`;
}

/** Escape text per RFC 5545 §3.3.11 for use in an iCalendar content line. */
function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/** Build a minimal valid .ics file for a single attendance and share it. */
async function shareAttendanceAsCalendarEvent(attendance: Attendance): Promise<void> {
  const [year, month, day] = attendance.attendance_date.split('-').map(Number);
  const [hour, minute] = attendance.attendance_time.split(':').map(Number);
  const start = new Date(year, (month || 1) - 1, day, hour || 0, minute || 0, 0);
  const end = new Date(start.getTime() + SESSION_DURATION_MINUTES * 60 * 1000);

  const patientName = attendance.patient?.full_name || 'Patient';
  const summary = `Physiotherapy session with ${patientName}`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PhysioDesk//Attendance//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:attendance-${attendance.id}@physiodesk`,
    `DTSTAMP:${formatIcsDateTime(new Date())}`,
    `DTSTART:${formatIcsDateTime(start)}`,
    `DTEND:${formatIcsDateTime(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
  ];
  if (attendance.notes) {
    lines.push(`DESCRIPTION:${escapeIcsText(attendance.notes)}`);
  }
  lines.push('END:VEVENT', 'END:VCALENDAR');

  const ics = lines.join('\r\n');
  const fileName = attendanceEventFileName(patientName, attendance.attendance_date);
  const path = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(path, ics, { encoding: FileSystem.EncodingType.UTF8 });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(path, {
      mimeType: 'text/calendar',
      UTI: 'com.apple.ical.ics',
      dialogTitle: 'Add to Calendar',
    });
  }
}

export default function AttendanceScreen() {
  const { Colors, Shadows, styles } = useStyles();
  const { overlayHeight } = useTabBarMetrics();
  // Keeps the FAB on the corner of the content column on a wide screen.
  const { gutter } = useLayout();
  const router = useRouter();
  const { showAlert } = useAlert();
  
  const [attendances, setAttendances] = useState<Attendance[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  
  const [activeActionId, setActiveActionId] = useState<string | null>(null);

  // Date Filter State
  const [filterDate, setFilterDate] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Single-flight lock, same as the Payments tab. The boolean state guards
  // below settle a render too late: on re-focus `isLoading` is already false
  // while the page-0 refetch is still in flight, so SectionList's onEndReached
  // could fire a page-1 request alongside it and the two would resolve in
  // either order — appending page 1 onto a list page 0 then replaced.
  const isFetchingRef = useRef(false);

  const loadAttendances = useCallback(async (pageNumber = 0, refresh = false, targetDate = filterDate) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    if (pageNumber > 0) setIsLoadingMore(true);

    // Format date as YYYY-MM-DD for backend
    let formattedDate = undefined;
    if (targetDate) {
      formattedDate = toLocalDateString(targetDate);
    }

    try {
      const { data } = await getAttendances(formattedDate, pageNumber, PAGE_SIZE);

      if (refresh || pageNumber === 0) {
        setAttendances(data || []);
      } else {
        setAttendances(prev => [...prev, ...(data || [])]);
      }

      setHasMore((data?.length || 0) >= PAGE_SIZE);
      setPage(pageNumber);
    } finally {
      setIsLoadingMore(false);
      isFetchingRef.current = false;
    }
  }, [filterDate]);

  useFocusEffect(
    useCallback(() => {
      loadAttendances(0, true, filterDate).finally(() => setIsLoading(false));
    }, [loadAttendances, filterDate])
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadAttendances(0, true, filterDate);
    setIsRefreshing(false);
  };
  
  const handleLoadMore = () => {
    if (hasMore && !isLoadingMore && !isRefreshing && !isLoading) {
      loadAttendances(page + 1, false, filterDate);
    }
  };

  const handleDateSelect = (selectedDate: Date) => {
    setFilterDate(selectedDate);
    setIsLoading(true);
  };

  const clearDateFilter = () => {
    setFilterDate(null);
    setIsLoading(true);
  };

  const handleDelete = (id: string) => {
    showAlert('Delete Attendance', 'Are you sure you want to delete this record?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteAttendance(id);
          loadAttendances(0, true, filterDate);
        },
      },
    ]);
  };

  const handleAddToCalendar = async (id: string) => {
    const attendance = attendances.find((a) => a.id === id);
    if (!attendance) return;
    try {
      await shareAttendanceAsCalendarEvent(attendance);
    } catch (err: any) {
      showAlert('Error', err?.message || 'Could not create calendar event.');
    }
  };

  const sections = useMemo(
    () =>
      groupItemsByDate(attendances, (a) => a.attendance_date).map((section) => ({
        ...section,
        // The rail is a chronological spine, so a day is read the way it
        // happened — morning to evening — while the days themselves still run
        // newest-first. The service returns times descending, hence the sort.
        data: section.data
          .slice()
          .sort((a, b) => a.attendance_time.localeCompare(b.attendance_time)),
      })),
    [attendances]
  );

  // The oldest day loaded can still gain visits from the next page, so its
  // count would be short until they arrive. Every day above it is complete.
  const partialDay = hasMore && sections.length > 0 ? sections[sections.length - 1].date : null;
  const todayKey = toLocalDateString(new Date());

  const renderHeader = () => {
    if (!filterDate) return null;
    return (
      <View style={styles.activeFilterContainer}>
        <View style={styles.activeFilterChip}>
          <Ionicons name="calendar" size={16} color={Colors.primary} style={{ marginRight: 6 }} />
          <Text style={styles.activeFilterText}>
            {filterDate.toLocaleDateString()}
          </Text>
          <TouchableOpacity onPress={clearDateFilter} style={styles.clearFilterBtn}>
            <Ionicons name="close-circle" size={20} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderSectionHeader = useCallback(
    ({ section }: { section: AttendanceSection }) => {
      const { label, detail } = formatDayHeading(section.date);
      const count = section.data.length;
      return (
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionLabel, section.date === todayKey && styles.sectionLabelToday]}>
            {label}
          </Text>
          {detail ? <Text style={styles.sectionDetail}>{detail}</Text> : null}
          <View style={styles.sectionLine} />
          {section.date === partialDay ? null : (
            <Text style={styles.sectionCount}>{count === 1 ? '1 visit' : `${count} visits`}</Text>
          )}
        </View>
      );
    },
    [styles, todayKey, partialDay]
  );

  const renderEntry = useCallback(({ item }: { item: Attendance }) => {
    const { time, period } = formatTimeParts(item.attendance_time);
    const name = item.patient?.full_name;

    return (
      <View style={styles.entry}>
        <View style={styles.timeColumn}>
          <Text style={styles.time}>{time}</Text>
          {period ? <Text style={styles.period}>{period}</Text> : null}
        </View>

        {/* The line stretches over the card's bottom margin too, so the dots of
            consecutive visits stay joined down the day. */}
        <View style={styles.rail}>
          <View style={styles.railLine} />
          <View style={styles.railDot} />
        </View>

        <View style={[Shadows.md, styles.card]}>
          <View style={styles.cardHeader}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{name ? getInitials(name) : '?'}</Text>
            </View>
            <Text style={styles.patientName} numberOfLines={1}>{name || 'Unknown Patient'}</Text>
            <TouchableOpacity onPress={() => setActiveActionId(item.id)} style={styles.actionBtn} hitSlop={8}>
              <Ionicons name="ellipsis-vertical" size={18} color={Colors.textTertiary} />
            </TouchableOpacity>
          </View>
          {item.notes ? (
            <Text style={styles.notesText} numberOfLines={2}>{item.notes}</Text>
          ) : null}
        </View>
      </View>
    );
  }, [styles, Colors, Shadows]);

  if (isLoading && !isRefreshing) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Tabs.Screen 
        options={{ 
          headerRight: () => (
            <TouchableOpacity onPress={() => setShowDatePicker(true)} style={{ padding: Spacing.xs }}>
              <Ionicons name="calendar-outline" size={24} color={Colors.textInverse} />
            </TouchableOpacity>
          )
        }} 
      />

      <FilterDatePicker
        visible={showDatePicker}
        value={filterDate}
        onSelect={handleDateSelect}
        onClose={() => setShowDatePicker(false)}
      />

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={renderEntry}
        ListHeaderComponent={renderHeader}
        renderSectionHeader={renderSectionHeader}
        contentContainerStyle={[styles.listContent, { paddingBottom: overlayHeight }]}
        refreshControl={<RefreshControl progressBackgroundColor={Colors.surface} refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={Colors.primary} />}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          isLoadingMore ? (
            <View style={{ padding: Spacing.md }}>
              <ActivityIndicator size="small" color={Colors.primary} />
            </View>
          ) : null
        }
        ListEmptyComponent={
          <EmptyState
            icon="checkmark-circle-outline"
            title="No Attendance Records"
            subtitle={filterDate ? "No attendance found for this date." : "Mark attendance for your patients to see them here."}
            actionLabel={filterDate ? "Clear Filter" : "Mark Attendance"}
            onAction={filterDate ? clearDateFilter : () => router.push('/attendance/add' as any)}
          />
        }
      />
      
      <ActionMenu
        visible={!!activeActionId}
        onClose={() => setActiveActionId(null)}
        options={[
          {
            label: 'Edit',
            icon: 'pencil',
            color: Colors.primary,
            onPress: () => {
              const id = activeActionId;
              setActiveActionId(null);
              if (id) router.push(`/attendance/add?id=${id}` as any);
            },
          },
          {
            label: 'Add to Calendar',
            icon: 'calendar-outline',
            color: Colors.info,
            onPress: () => {
              const id = activeActionId;
              setActiveActionId(null);
              if (id) handleAddToCalendar(id);
            },
          },
          {
            label: 'Delete',
            icon: 'trash',
            color: Colors.error,
            onPress: () => {
              const id = activeActionId;
              setActiveActionId(null);
              if (id) handleDelete(id);
            },
          },
        ]}
      />

      <TouchableOpacity style={[styles.fab, { bottom: overlayHeight, right: gutter + Spacing.lg }]} onPress={() => router.push('/attendance/add' as any)} activeOpacity={0.8}>
        <Ionicons name="add" size={28} color={Colors.textInverse} />
      </TouchableOpacity>
    </View>
  );
}

const useStyles = makeStyles(({ Colors, Shadows }) => ({
  container: { flex: 1, backgroundColor: Colors.background },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background },
  listContent: { ...contentColumn, paddingHorizontal: Spacing.base, paddingTop: Spacing.sm, paddingBottom: Spacing['6xl'] },
  
  activeFilterContainer: {
    marginTop: Spacing.sm,
    flexDirection: 'row',
  },
  activeFilterChip: {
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

  // A day header: how recent the day is, the date, then a rule out to the
  // day's visit count.
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm + 2,
    paddingHorizontal: 2,
  },
  sectionLabel: {
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    letterSpacing: 1.2,
    color: Colors.textSecondary,
  },
  sectionLabelToday: {
    color: Colors.primary,
  },
  sectionDetail: {
    fontSize: Typography.xs,
    fontWeight: Typography.medium,
    color: Colors.textTertiary,
  },
  sectionLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  sectionCount: {
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    color: Colors.textSecondary,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: BorderRadius.full,
    paddingVertical: 4,
    paddingHorizontal: 9,
  },

  // One visit on the timeline: time, rail, card.
  entry: { flexDirection: 'row', alignItems: 'stretch' },
  timeColumn: {
    width: 54,
    paddingTop: 16,
    paddingRight: Spacing.sm + 2,
    alignItems: 'flex-end',
  },
  time: { fontSize: Typography.sm, fontWeight: Typography.bold, color: Colors.text },
  // Below Typography.xs on purpose: at 12 the meridiem competes with the hour
  // it belongs to.
  period: {
    fontSize: 10,
    fontWeight: Typography.semibold,
    letterSpacing: 0.8,
    color: Colors.textTertiary,
    marginTop: 3,
  },
  rail: { width: 14, alignItems: 'center' },
  railLine: { flex: 1, width: 2, borderRadius: 1, backgroundColor: Colors.border },
  // Filled with the page background so it masks the line running behind it.
  railDot: {
    position: 'absolute',
    top: 16,
    left: 1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.background,
    borderWidth: 2,
    borderColor: Colors.primary,
  },

  card: {
    flex: 1,
    marginLeft: Spacing.sm + 2,
    marginBottom: Spacing.md + 2,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm + 2 },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.primaryFaded,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { fontSize: Typography.xs, fontWeight: Typography.bold, color: Colors.primary },
  patientName: { flex: 1, fontSize: Typography.base, fontWeight: Typography.bold, color: Colors.text },
  actionBtn: { padding: 2 },
  notesText: {
    marginTop: Spacing.sm,
    fontSize: Typography.sm,
    lineHeight: 20,
    color: Colors.textSecondary,
  },
  fab: {
    position: 'absolute', bottom: Spacing.xl, right: Spacing.lg,
    width: 56, height: 56, borderRadius: 28, backgroundColor: Colors.primaryFill,
    justifyContent: 'center', alignItems: 'center', ...Shadows.xl,
  },
}));
