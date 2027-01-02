import React from 'react';
import { Image, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { BorderRadius, Spacing, Typography, makeStyles } from '@/constants/theme';
import { withAlpha } from '@/lib/colorUtils';

// ════════════════════════════════════════════════════════════════════════════
//  Onboarding hero illustrations
//  ────────────────────────────────
//  The cards that float on the teal hero of each walkthrough slide. They are
//  mock-ups of real screens, so everything inside them is an ordinary surface:
//  `text`/`textSecondary` rather than the `textInverse` the teal itself needs.
//
//  Sample data (names, file names, amounts, months) is deliberately NOT
//  translated — it stands in for the doctor's own records. Every label around
//  it is.
// ════════════════════════════════════════════════════════════════════════════

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

// ─── Shared pieces ───────────────────────────────────────────────────────────

function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const { Shadows, styles } = useStyles();
  return <View style={[styles.card, Shadows.xl, style]}>{children}</View>;
}

function Divider({ gap = Spacing.base }: { gap?: number }) {
  const { styles } = useStyles();
  return <View style={[styles.divider, { marginVertical: gap }]} />;
}

function Chip({ label, tone = 'primary' }: { label: string; tone?: 'primary' | 'success' | 'warning' }) {
  const { Colors, styles } = useStyles();
  const palette = {
    primary: { bg: Colors.primaryFaded, fg: Colors.primary },
    success: { bg: Colors.successSurface, fg: Colors.success },
    warning: { bg: Colors.warningLight, fg: Colors.warningDeep },
  }[tone];

  return (
    <View style={[styles.chip, { backgroundColor: palette.bg }]}>
      <Text style={[styles.chipText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

/** A rounded icon well — the little coloured square beside a row's title. */
function IconTile({
  name,
  tone = 'primary',
  round = false,
}: {
  name: IoniconName;
  tone?: 'primary' | 'success' | 'warning' | 'info';
  round?: boolean;
}) {
  const { Colors, styles } = useStyles();
  const palette = {
    primary: { bg: Colors.primaryFaded, fg: Colors.primary },
    success: { bg: Colors.successSurface, fg: Colors.success },
    warning: { bg: Colors.warningLight, fg: Colors.warningDeep },
    info: { bg: Colors.infoLight, fg: Colors.info },
  }[tone];

  return (
    <View
      style={[
        styles.iconTile,
        { backgroundColor: palette.bg },
        round && { borderRadius: BorderRadius.full },
      ]}
    >
      <Ionicons name={name} size={18} color={palette.fg} />
    </View>
  );
}

/** The tinted note at the foot of a card. */
function Strip({
  icon,
  children,
  tone = 'neutral',
}: {
  icon: IoniconName;
  children: React.ReactNode;
  tone?: 'neutral' | 'success';
}) {
  const { Colors, styles } = useStyles();
  const bg = tone === 'success' ? Colors.successSurface : Colors.surfaceSecondary;
  const fg = tone === 'success' ? Colors.success : Colors.primary;

  return (
    <View style={[styles.strip, { backgroundColor: bg }]}>
      <Ionicons name={icon} size={15} color={fg} style={styles.stripIcon} />
      <Text style={styles.stripText}>{children}</Text>
    </View>
  );
}

/** A title + subtitle row with a leading tile and optional trailing chip. */
function Row({
  icon,
  tone,
  round,
  title,
  subtitle,
  chip,
  chipTone,
}: {
  icon: IoniconName;
  tone?: 'primary' | 'success' | 'warning' | 'info';
  round?: boolean;
  title: string;
  subtitle: string;
  chip?: string;
  chipTone?: 'primary' | 'success' | 'warning';
}) {
  const { styles } = useStyles();
  return (
    <View style={styles.row}>
      <IconTile name={icon} tone={tone} round={round} />
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.rowSubtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      {chip ? <Chip label={chip} tone={chipTone} /> : null}
    </View>
  );
}

/** The "then, automatically" pill — the one element that sits on the teal. */
function Connector({ label }: { label: string }) {
  const { Colors, styles } = useStyles();
  return (
    <View style={styles.connectorWrap}>
      <View style={styles.connector}>
        <Ionicons name="chevron-down" size={12} color={Colors.textInverse} />
        <Text style={styles.connectorText}>{label}</Text>
      </View>
    </View>
  );
}

// ─── 1 · Welcome ─────────────────────────────────────────────────────────────

export function WelcomeHero() {
  const { styles } = useStyles();

  return (
    <View style={styles.brandWrap}>
      <View style={styles.logoTile}>
        <Image
          source={require('@/assets/images/icon.png')}
          style={styles.logoImage}
          resizeMode="contain"
        />
      </View>

      <Text style={styles.wordmark}>
        <Text style={styles.wordmarkPhysio}>Physio</Text>
        <Text style={styles.wordmarkDesk}>Desk</Text>
      </Text>

      <View style={styles.ruleRow}>
        <View style={styles.rule} />
        <Text style={styles.ruleText}>PHYSIO CLINIC MANAGEMENT</Text>
        <View style={styles.rule} />
      </View>
    </View>
  );
}

// ─── 2 · Documents ───────────────────────────────────────────────────────────

export function DocumentsHero() {
  const { styles } = useStyles();

  return (
    <Card>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>Documents</Text>
        <Chip label="6 FILES" />
      </View>

      <Divider />

      <View style={styles.stack}>
        <Row
          icon="document-text-outline"
          tone="info"
          title="Lumbar-spine-MRI.pdf"
          subtitle={`${'MRI'} · 2.4 MB · 12 Jan`}
        />
        <Row
          icon="receipt-outline"
          tone="warning"
          title="Prescription-12Jan.jpg"
          subtitle={`${'Prescription'} · 820 KB`}
        />
        <Row
          icon="image-outline"
          tone="success"
          title="Progress-week-4.jpg"
          subtitle={`${'Progress photo'} · 1.1 MB`}
        />
      </View>

      <Strip icon="lock-closed-outline">Plus x-rays, reports, exercise sheets and anything else.</Strip>
    </Card>
  );
}

// ─── 3 · Patient summary ─────────────────────────────────────────────────────

function SummarySection({ label, widths }: { label: string; widths: number[] }) {
  const { styles } = useStyles();
  return (
    <View>
      <Text style={styles.docSectionLabel}>{label}</Text>
      <View style={styles.docLines}>
        {widths.map((w, i) => (
          <View key={i} style={[styles.docLine, { width: `${w}%` }]} />
        ))}
      </View>
    </View>
  );
}

export function SummaryHero() {
  const { Colors, Shadows, styles } = useStyles();

  return (
    <View style={styles.summaryWrap}>
      <View style={[styles.page, Shadows.xl]}>
        <View style={styles.pageBand}>
          <Text style={styles.pageBandTitle}>PATIENT SUMMARY</Text>
          <Text style={styles.pageBandMark}>PhysioDesk</Text>
        </View>

        <View style={styles.pageBody}>
          <Text style={styles.pageName}>Rakesh Kumar</Text>
          <Text style={styles.pageMeta}>34 years · Male · Home visit</Text>

          <Divider gap={Spacing.md} />

          <View style={styles.pageSections}>
            <SummarySection label="BASIC INFORMATION" widths={[88, 64]} />
            <SummarySection label="ATTENDANCE HISTORY (24)" widths={[95, 78, 86]} />
            <SummarySection label="PAYMENT HISTORY (8)" widths={[92, 70]} />
          </View>
        </View>
      </View>

      <View style={[styles.sharePill, Shadows.lg]}>
        <Ionicons name="share-outline" size={14} color={Colors.primary} />
        <Text style={styles.sharePillText}>Share PDF</Text>
      </View>
    </View>
  );
}

// ─── 4 · Payments and invoices ───────────────────────────────────────────────

export function PaymentsHero() {
  const { Colors, Shadows, styles } = useStyles();

  return (
    <View>
      <Card style={styles.cardTight}>
        <Row
          icon="wallet-outline"
          title="₹1,200 received"
          subtitle="Rakesh Kumar · UPI · Today"
          chip="PAID"
          chipTone="success"
        />
      </Card>

      <Connector label="ONE TAP AWAY" />

      <View style={[styles.invoice, Shadows.xl]}>
        <View style={styles.pageBand}>
          <Text style={styles.pageBandTitle}>TAX INVOICE</Text>
          <View style={styles.gstBadge}>
            <Text style={styles.gstBadgeText}>GSTIN</Text>
          </View>
        </View>

        <View style={styles.invoiceBody}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Rakesh Kumar</Text>
            <Text style={styles.rowSubtitle}>INV-0042</Text>
          </View>

          <View style={styles.invoiceLine}>
            <Text style={styles.invoiceItem}>Physiotherapy · 4 sessions</Text>
            <Text style={styles.invoiceTotal}>₹4,800</Text>
          </View>

          <Divider gap={Spacing.md} />

          <View style={styles.cardHeader}>
            <Chip label="PAID" tone="success" />
            <View style={styles.shareInline}>
              <Ionicons name="share-outline" size={13} color={Colors.primary} />
              <Text style={styles.sharePillText}>Share PDF</Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

// ─── 5 · Reports ─────────────────────────────────────────────────────────────

/** Six months of paid revenue. One series, so one hue; the current month is
 *  the only bar carrying a value label — a number on all six is noise at this
 *  size. Labels wear text tokens, never the series colour. */
const REVENUE_BARS = [30, 39, 26, 50, 44, 58];
const REVENUE_MONTHS = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan'];

function StatTile({ value, label }: { value: string; label: string }) {
  const { styles } = useStyles();
  return (
    <View style={styles.statTile}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export function ReportsHero() {
  const { Colors, styles } = useStyles();
  const lastIndex = REVENUE_BARS.length - 1;

  return (
    <Card>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>Revenue trend</Text>
        <Text style={styles.rowSubtitle}>Last 6 months</Text>
      </View>

      <View
        style={styles.chart}
        accessibilityRole="image"
        accessibilityLabel="Paid revenue for the last six months, rising to ₹58.4k this month"
      >
        {REVENUE_BARS.map((height, i) => {
          const isCurrent = i === lastIndex;
          return (
            <View key={REVENUE_MONTHS[i]} style={styles.barColumn}>
              {isCurrent ? <Text style={styles.barValue}>₹58.4k</Text> : null}
              <View
                style={[
                  styles.bar,
                  {
                    height,
                    backgroundColor: isCurrent ? Colors.primary : withAlpha(Colors.primary, 0.3),
                  },
                ]}
              />
            </View>
          );
        })}
      </View>

      <View style={styles.chartBaseline} />

      <View style={styles.monthRow}>
        {REVENUE_MONTHS.map((m) => (
          <Text key={m} style={styles.monthLabel}>
            {m}
          </Text>
        ))}
      </View>

      <Divider />

      <View style={styles.statRow}>
        <StatTile value="7" label="New patients" />
        <StatTile value="18" label="Returning" />
      </View>

      <Divider />

      <View style={styles.rankRow}>
        <View style={styles.rankBadge}>
          <Text style={styles.rankBadgeText}>1</Text>
        </View>
        <Text style={styles.rankLabel}>Lumbar strain</Text>
        <Text style={styles.rowSubtitle}>9 patients</Text>
      </View>
    </Card>
  );
}

// ─── 6 · Offline and export ──────────────────────────────────────────────────

function QueuedRow({ label, value }: { label: string; value: string }) {
  const { styles } = useStyles();
  return (
    <View style={styles.queuedRow}>
      <View style={styles.queuedDot} />
      <Text style={styles.queuedText} numberOfLines={1}>
        {label} · <Text style={styles.queuedValue}>{value}</Text>
      </Text>
    </View>
  );
}

export function DataHero() {
  const { styles } = useStyles();

  return (
    <View>
      <Card style={styles.cardTight}>
        <Row
          icon="cloud-offline-outline"
          tone="warning"
          round
          title="Working offline"
          subtitle="3 changes waiting to sync"
          chip="QUEUED"
          chipTone="warning"
        />

        <Divider gap={Spacing.md} />

        <View style={styles.stack}>
          <QueuedRow label="Attendance" value="Rakesh Kumar" />
          <QueuedRow label="Payment" value="₹1,200" />
          <QueuedRow label="New patient" value="Sunita Devi" />
        </View>

        <Strip icon="cloud-done-outline" tone="success">
          {'Syncs by itself the moment you are back online.'}
        </Strip>
      </Card>

      <Card style={[styles.cardTight, styles.cardSpaced]}>
        <Row
          icon="download-outline"
          title="Export as CSV or PDF"
          subtitle="Patients, payments or attendance"
        />
      </Card>
    </View>
  );
}

// ─── 7 · Settings ────────────────────────────────────────────────────────────

const SETTING_TILES: { icon: IoniconName; label: string; muted?: boolean }[] = [
  { icon: 'business-outline', label: 'Clinic & GSTIN' },
  { icon: 'moon-outline', label: 'Appearance' },
  { icon: 'person-outline', label: 'Profile & photo' },
  { icon: 'lock-closed-outline', label: 'Change password' },
  { icon: 'help-circle-outline', label: 'Help & support' },
  { icon: 'information-circle-outline', label: 'About & version' },
  { icon: 'trash-outline', label: 'Delete account', muted: true },
];

export function SettingsHero() {
  const { Colors, styles } = useStyles();

  return (
    <Card>
      <View style={styles.tileGrid}>
        {SETTING_TILES.map(({ icon, label, muted }) => (
          <View key={label} style={styles.tile}>
            <Ionicons
              name={icon}
              size={15}
              color={muted ? Colors.textTertiary : Colors.primary}
            />
            <Text style={styles.tileLabel} numberOfLines={1}>
              {label}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

// ═════════════════════════════════════════════════════════════════════════════

const useStyles = makeStyles(({ Colors }) => ({
  // ── shared ────────────────────────────────────────────────────────────────
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.base + 2,
  },
  cardTight: {
    paddingVertical: Spacing.md + 2,
    paddingHorizontal: Spacing.base,
  },
  cardSpaced: {
    marginTop: Spacing.base,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    letterSpacing: -0.2,
    color: Colors.text,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderLight,
  },
  stack: {
    gap: Spacing.sm + 2,
  },
  chip: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm + 2,
    borderRadius: BorderRadius.full,
  },
  chipText: {
    fontSize: 10,
    fontWeight: Typography.bold,
    letterSpacing: 0.5,
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  rowBody: {
    flex: 1,
    gap: 3,
  },
  rowTitle: {
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    letterSpacing: -0.2,
    color: Colors.text,
  },
  rowSubtitle: {
    fontSize: 11.5,
    color: Colors.textTertiary,
  },
  strip: {
    marginTop: Spacing.base,
    paddingVertical: Spacing.md - 1,
    paddingHorizontal: Spacing.md + 1,
    borderRadius: BorderRadius.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm + 1,
  },
  stripIcon: {
    marginTop: 1,
  },
  stripText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: Colors.textSecondary,
  },
  connectorWrap: {
    alignItems: 'center',
    marginVertical: Spacing.md,
  },
  connector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm - 1,
    paddingVertical: Spacing.xs + 1,
    paddingLeft: Spacing.md - 1,
    paddingRight: Spacing.md + 1,
    borderRadius: BorderRadius.full,
    backgroundColor: withAlpha(Colors.textInverse, 0.18),
    borderWidth: 1,
    borderColor: withAlpha(Colors.textInverse, 0.26),
  },
  connectorText: {
    fontSize: 10.5,
    fontWeight: Typography.bold,
    letterSpacing: 1.4,
    color: withAlpha(Colors.textInverse, 0.92),
  },

  // ── welcome ───────────────────────────────────────────────────────────────
  brandWrap: {
    alignItems: 'center',
    paddingTop: Spacing['2xl'],
  },
  logoTile: {
    width: 94,
    height: 94,
    borderRadius: 27,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    width: 82,
    height: 82,
    borderRadius: BorderRadius.xl,
  },
  wordmark: {
    marginTop: Spacing.xl - 2,
    fontSize: 34,
    fontWeight: Typography.bold,
    letterSpacing: -0.8,
  },
  wordmarkPhysio: {
    color: Colors.textInverse,
  },
  wordmarkDesk: {
    color: Colors.primaryLight,
  },
  ruleRow: {
    marginTop: Spacing.base - 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md - 1,
  },
  rule: {
    width: 22,
    height: 2,
    borderRadius: 1,
    backgroundColor: withAlpha(Colors.textInverse, 0.45),
  },
  ruleText: {
    fontSize: 10,
    fontWeight: Typography.bold,
    letterSpacing: 2.6,
    color: withAlpha(Colors.textInverse, 0.8),
  },

  // ── patient summary ───────────────────────────────────────────────────────
  summaryWrap: {
    paddingHorizontal: Spacing.sm,
  },
  page: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
  },
  pageBand: {
    paddingVertical: Spacing.md - 1,
    paddingHorizontal: Spacing.base,
    backgroundColor: Colors.primaryFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pageBandTitle: {
    fontSize: 10.5,
    fontWeight: Typography.bold,
    letterSpacing: 1.8,
    color: Colors.textInverse,
  },
  pageBandMark: {
    fontSize: 9.5,
    color: withAlpha(Colors.textInverse, 0.75),
  },
  pageBody: {
    padding: Spacing.base,
  },
  pageName: {
    fontSize: Typography.base - 1,
    fontWeight: Typography.bold,
    letterSpacing: -0.3,
    color: Colors.text,
  },
  pageMeta: {
    marginTop: 3,
    fontSize: 11.5,
    color: Colors.textTertiary,
  },
  pageSections: {
    gap: Spacing.md + 1,
  },
  docSectionLabel: {
    fontSize: 9,
    fontWeight: Typography.bold,
    letterSpacing: 1.1,
    color: Colors.primary,
  },
  docLines: {
    marginTop: Spacing.sm - 1,
    gap: Spacing.xs + 2,
  },
  docLine: {
    height: 7,
    borderRadius: 3,
    backgroundColor: Colors.borderLight,
  },
  sharePill: {
    position: 'absolute',
    right: Spacing.lg,
    bottom: -Spacing.base,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm - 1,
    paddingVertical: Spacing.sm + 1,
    paddingHorizontal: Spacing.base - 2,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
  },
  sharePillText: {
    fontSize: 11.5,
    fontWeight: Typography.semibold,
    color: Colors.primary,
  },

  // ── invoice ───────────────────────────────────────────────────────────────
  invoice: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
  },
  invoiceBody: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.base - 1,
    paddingBottom: Spacing.base,
  },
  invoiceLine: {
    marginTop: Spacing.md + 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  invoiceItem: {
    fontSize: 12.5,
    color: Colors.textSecondary,
  },
  invoiceTotal: {
    fontSize: Typography.base - 1,
    fontWeight: Typography.bold,
    letterSpacing: -0.3,
    color: Colors.text,
  },
  gstBadge: {
    paddingVertical: 3,
    paddingHorizontal: Spacing.sm + 1,
    borderRadius: BorderRadius.full,
    backgroundColor: withAlpha(Colors.textInverse, 0.22),
  },
  gstBadgeText: {
    fontSize: 9.5,
    fontWeight: Typography.bold,
    letterSpacing: 0.8,
    color: Colors.textInverse,
  },
  shareInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },

  // ── reports ───────────────────────────────────────────────────────────────
  chart: {
    marginTop: Spacing.base - 2,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: 76,
  },
  bar: {
    alignSelf: 'stretch',
    marginHorizontal: Spacing.xs + 1,
    borderTopLeftRadius: BorderRadius.sm / 2,
    borderTopRightRadius: BorderRadius.sm / 2,
  },
  barValue: {
    fontSize: 10,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: Spacing.xs,
  },
  chartBaseline: {
    height: 1,
    backgroundColor: Colors.borderLight,
  },
  monthRow: {
    marginTop: Spacing.sm - 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  monthLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 10,
    color: Colors.textTertiary,
  },
  statRow: {
    flexDirection: 'row',
    gap: Spacing.sm + 2,
  },
  statTile: {
    flex: 1,
    paddingVertical: Spacing.md - 1,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surfaceSecondary,
    gap: 3,
  },
  statValue: {
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    letterSpacing: -0.4,
    color: Colors.text,
  },
  statLabel: {
    fontSize: 10.5,
    color: Colors.textTertiary,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
  },
  rankBadge: {
    width: 20,
    height: 20,
    borderRadius: BorderRadius.sm - 1,
    backgroundColor: Colors.primaryFaded,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeText: {
    fontSize: 10,
    fontWeight: Typography.bold,
    color: Colors.primary,
  },
  rankLabel: {
    flex: 1,
    fontSize: 12.5,
    color: Colors.text,
  },

  // ── offline queue ─────────────────────────────────────────────────────────
  queuedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
  },
  queuedDot: {
    width: 6,
    height: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.warning,
  },
  queuedText: {
    flex: 1,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  queuedValue: {
    color: Colors.text,
    fontWeight: Typography.medium,
  },

  // ── settings grid ─────────────────────────────────────────────────────────
  tileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm + 1,
  },
  tile: {
    width: '47.5%',
    flexGrow: 1,
    height: 48,
    paddingHorizontal: Spacing.md - 1,
    borderRadius: BorderRadius.md + 2,
    backgroundColor: Colors.surfaceSecondary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm - 1,
  },
  tileLabel: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: Typography.semibold,
    color: Colors.text,
  },
}));
