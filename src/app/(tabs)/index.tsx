import React, { useState, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { Typography, Spacing, BorderRadius, makeStyles } from '@/constants/theme';
import { useTabBarMetrics } from '@/hooks/useTabBarMetrics';
import { getDashboardStats, DashboardStats } from '@/services/offline/dashboardService.offline';
import { getDoctorDisplayName } from '@/lib/formatters';
import { contentColumn } from '@/lib/responsive';
import { useLayout } from '@/hooks/useLayout';

interface QuickActionProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color: string;
  backgroundColor: string;
  /** Tablet step-up: a taller tile with a bigger icon and label. */
  large?: boolean;
  onPress: () => void;
}

const QuickAction = React.memo(function QuickAction({ icon, label, color, backgroundColor, large, onPress }: QuickActionProps) {
  const { Shadows, styles } = useStyles();
  return (
    <TouchableOpacity
      style={[styles.quickAction, Shadows.sm, large ? styles.quickActionLarge : null]}
      activeOpacity={0.7}
      onPress={onPress}
    >
      <View style={[styles.quickActionIcon, large ? styles.quickActionIconLarge : null, { backgroundColor }]}>
        <Ionicons name={icon} size={large ? 28 : 22} color={color} />
      </View>
      <Text style={[styles.quickActionLabel, large ? styles.quickActionLabelLarge : null]}>{label}</Text>
    </TouchableOpacity>
  );
});

interface StatCardProps {
  title: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  backgroundColor: string;
  /** Overrides the figure's colour — the money cards read green/amber. */
  valueColor?: string;
  /** Tablet step-up: more padding and a larger figure. */
  large?: boolean;
}

const StatCard = React.memo(function StatCard({ title, value, icon, color, backgroundColor, valueColor, large }: StatCardProps) {
  const { Shadows, styles } = useStyles();
  return (
    <View style={[styles.statCard, Shadows.md, large ? styles.statCardLarge : null]}>
      <View style={[styles.statIcon, large ? styles.statIconLarge : null, { backgroundColor }]}>
        <Ionicons name={icon} size={large ? 26 : 20} color={color} />
      </View>
      <Text
        style={[styles.statValue, large ? styles.statValueLarge : null, valueColor ? { color: valueColor } : null]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      <Text style={styles.statTitle}>{title}</Text>
    </View>
  );
});

export default function DashboardScreen() {
  const { Colors, Shadows, styles } = useStyles();
  const { overlayHeight } = useTabBarMetrics();
  // A tablet gets a different arrangement, not a scaled-up phone one: the two
  // summary sections sit side by side and the cards take the extra room the
  // single column was wasting.
  const { isTablet } = useLayout();
  const { user, profile } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchStats = async () => {
    const { data } = await getDashboardStats();
    if (data) {
      setStats(data);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchStats().finally(() => setLoading(false));
    }, [])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchStats().finally(() => setRefreshing(false));
  }, []);

  const displayName = getDoctorDisplayName(profile?.full_name ?? null, user?.email);
  
  // Simple greeting based on time
  const hour = new Date().getHours();
  let greeting = 'Good Evening';
  if (hour < 12) greeting = 'Good Morning';
  else if (hour < 17) greeting = 'Good Afternoon';

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: overlayHeight }]}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl progressBackgroundColor={Colors.surface} refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} tintColor={Colors.primary} />}
    >
      {/* Welcome */}
      <View style={[styles.welcomeSection, isTablet ? styles.welcomeSectionTablet : null]}>
        <View style={styles.welcomeTextContainer}>
          <Text style={styles.greetingText}>{greeting},</Text>
          <Text style={[styles.welcomeName, isTablet ? styles.welcomeNameTablet : null]} numberOfLines={1}>
            {displayName}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.avatarContainer, isTablet ? styles.avatarContainerTablet : null]}
          onPress={() => router.push('/profile')}
          activeOpacity={0.8}
        >
          {profile?.avatar_url ? (
            <Image
              source={{ uri: profile.avatar_url }}
              style={[styles.avatarImage, isTablet ? styles.avatarImageTablet : null]}
            />
          ) : (
            <Ionicons name="person" size={isTablet ? 30 : 24} color={Colors.primary} />
          )}
        </TouchableOpacity>
      </View>

      {/* Quick Actions */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { marginBottom: Spacing.md }]}>Quick Actions</Text>
        <View style={styles.quickActionsRow}>
          <QuickAction
            icon="person-add"
            label="Add Patient"
            large={isTablet}
            color={Colors.primary}
            backgroundColor={Colors.primaryFaded}
            onPress={() => router.push('/patient/add')}
          />
          <QuickAction
            icon="checkmark-circle"
            label="Mark Attendance"
            large={isTablet}
            color={Colors.info}
            backgroundColor={Colors.infoLight}
            onPress={() => router.push('/attendance/add' as any)}
          />
          <QuickAction
            icon="wallet"
            label="Record Payment"
            large={isTablet}
            color={Colors.success}
            backgroundColor={Colors.successLight}
            onPress={() => router.push('/payment/add')}
          />
        </View>
      </View>

      {/* Overview + money. Side by side on a tablet, stacked on a phone. */}
      <View style={isTablet ? styles.summaryRow : null}>
        <View style={[styles.section, isTablet ? styles.sectionColumn : null]}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Patients Overview</Text>
          </View>
          <View style={[styles.statsGrid, isTablet ? styles.statsGridTablet : null]}>
            <StatCard
              title="Active Patients"
              value={stats?.activePatients.toString() ?? '0'}
              icon="pulse"
              color={Colors.info}
              backgroundColor={Colors.infoLight}
              large={isTablet}
            />
            <StatCard
              title="Patients Treated"
              value={stats?.totalPatients.toString() ?? '0'}
              icon="people"
              color={Colors.primary}
              backgroundColor={Colors.primaryFaded}
              large={isTablet}
            />
          </View>
        </View>

        <View style={[styles.section, isTablet ? styles.sectionColumn : null]}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Payment Summary</Text>
          </View>
          {isTablet ? (
            <View style={[styles.statsGrid, styles.statsGridTablet]}>
              <StatCard
                title="Total Earnings"
                value={`₹${(stats?.totalEarnings ?? 0).toLocaleString()}`}
                icon="trending-up"
                color={Colors.success}
                backgroundColor={Colors.successLight}
                valueColor={Colors.success}
                large
              />
              <StatCard
                title="Outstanding"
                value={`₹${(stats?.outstanding ?? 0).toLocaleString()}`}
                icon="alert-circle"
                color={Colors.warning}
                backgroundColor={Colors.warningLight}
                valueColor={Colors.warning}
                large
              />
            </View>
          ) : (
            <View style={[Shadows.md, styles.monthlyCard]}>
              <View style={styles.monthlyRow}>
                <Text style={styles.monthlyLabel}>Total Earnings</Text>
                <Text style={[styles.monthlyValue, { color: Colors.success }]}>
                  ₹{(stats?.totalEarnings ?? 0).toLocaleString()}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.monthlyRow}>
                <Text style={styles.monthlyLabel}>Outstanding</Text>
                <Text style={[styles.monthlyValue, { color: Colors.warning }]}>
                  ₹{(stats?.outstanding ?? 0).toLocaleString()}
                </Text>
              </View>
            </View>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles(({ Colors, Shadows }) => ({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    ...contentColumn,
    padding: Spacing.base,
    paddingBottom: Spacing['4xl'],
  },
  // ── Tablet variants ───────────────────────────────────────
  // Applied on top of the phone style from `isTablet`, never instead of the
  // whole stylesheet: the phone layout stays the single source of truth and a
  // variant only says what the extra room changes.
  welcomeSectionTablet: {
    marginTop: Spacing.md,
    marginBottom: Spacing['3xl'],
  },
  welcomeNameTablet: {
    fontSize: Typography['3xl'],
  },
  avatarContainerTablet: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  avatarImageTablet: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  quickActionLarge: {
    paddingVertical: Spacing.xl,
  },
  quickActionIconLarge: {
    width: 60,
    height: 60,
    marginBottom: Spacing.md,
  },
  quickActionLabelLarge: {
    fontSize: Typography.base,
  },
  // The two summary sections share a row instead of stacking, so the screen
  // reads as one board rather than a phone column with dead space beside it.
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: Spacing.lg,
  },
  sectionColumn: {
    flex: 1,
  },
  // Both columns hold a stacked pair of cards, so the two halves of the row
  // come out the same height on their own. Nothing is stretched to match
  // anything — a card stretched past its content is just a half-empty card.
  statsGridTablet: {
    flexDirection: 'column',
  },
  statCardLarge: {
    width: '100%',
    padding: Spacing.xl,
  },
  statIconLarge: {
    width: 52,
    height: 52,
  },
  statValueLarge: {
    fontSize: Typography['3xl'],
  },
  welcomeSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing['2xl'],
    marginTop: Spacing.xs,
  },
  welcomeTextContainer: {
    flex: 1,
    marginRight: Spacing.md,
  },
  greetingText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    fontWeight: Typography.medium,
  },
  welcomeName: {
    fontSize: Typography['2xl'],
    fontWeight: Typography.bold,
    color: Colors.text,
    marginTop: 2,
  },
  avatarContainer: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.primaryFaded,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    ...Shadows.sm,
    // After the spread — `Shadows` declares the border props in both themes.
    borderWidth: 2,
    borderColor: Colors.surface,
  },
  avatarImage: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  section: {
    marginBottom: Spacing['2xl'],
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  quickAction: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    borderWidth: 0,
  },
  quickActionIcon: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.full,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  quickActionLabel: {
    fontSize: Typography.xs,
    fontWeight: Typography.semibold,
    color: Colors.text,
    textAlign: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  statCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    borderWidth: 0,
  },
  statIcon: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.full,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  statValue: {
    fontSize: Typography['2xl'],
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  statTitle: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    fontWeight: Typography.medium,
    marginTop: Spacing.xs,
  },
  monthlyCard: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: Spacing.lg,
  },
  monthlyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  monthlyLabel: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    fontWeight: Typography.medium,
  },
  monthlyValue: {
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.text,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderLight,
  },
}));
