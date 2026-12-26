import React from 'react';
import { View, Text } from 'react-native';
import { Typography, BorderRadius, makeStyles, makeThemed } from '@/constants/theme';
import { withAlpha } from '@/lib/colorUtils';

interface StatusBadgeProps {
  status: string;
}

type StatusStyle = { bg: string; text: string; border: string };

const useStatusConfig = makeThemed(({ Colors }) => ({
  STATUS_CONFIG: {
    paid: { bg: Colors.successLight, text: Colors.success, border: withAlpha(Colors.success, 0.3) },
    completed: { bg: Colors.successLight, text: Colors.success, border: withAlpha(Colors.success, 0.3) },
    active: { bg: Colors.successLight, text: Colors.success, border: withAlpha(Colors.success, 0.3) },
    pending: { bg: Colors.warningLight, text: Colors.warning, border: withAlpha(Colors.warning, 0.3) },
    scheduled: { bg: Colors.infoLight, text: Colors.info, border: withAlpha(Colors.info, 0.3) },
    cancelled: { bg: Colors.errorLight, text: Colors.error, border: withAlpha(Colors.error, 0.3) },
    inactive: { bg: Colors.errorLight, text: Colors.error, border: withAlpha(Colors.error, 0.3) },
    no_show: { bg: Colors.warningLight, text: Colors.warning, border: withAlpha(Colors.warning, 0.3) },
    waiting: { bg: Colors.warningLight, text: Colors.warning, border: withAlpha(Colors.warning, 0.3) },
    contacted: { bg: Colors.primaryFaded, text: Colors.primary, border: withAlpha(Colors.primary, 0.3) },
  } as Record<string, StatusStyle>,

  DEFAULT_CONFIG: { bg: Colors.surfaceSecondary, text: Colors.textSecondary, border: Colors.border } as StatusStyle,
}));

function StatusBadgeInner({ status }: StatusBadgeProps) {
  const { styles } = useStyles();
  const {
    themed: { STATUS_CONFIG, DEFAULT_CONFIG },
  } = useStatusConfig();
  const config = STATUS_CONFIG[status] || DEFAULT_CONFIG;

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: config.bg,
          borderColor: config.border,
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: config.text }]} />
      <Text style={[styles.text, { color: config.text }]}>
        {status.replace('_', ' ').toUpperCase()}
      </Text>
    </View>
  );
}

export const StatusBadge = React.memo(StatusBadgeInner);

const useStyles = makeStyles(() => ({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  text: {
    fontSize: Typography.xs,
    fontWeight: Typography.bold,
    letterSpacing: 0.3,
  },
}));
