import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { COLORS } from '../theme/colors';

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.flex1}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {right ? <View>{right}</View> : null}
    </View>
  );
}

export function Badge({
  label,
  variant = 'navy',
}: {
  label: string;
  variant?: 'navy' | 'success' | 'warning' | 'danger' | 'info' | 'muted';
}) {
  const palette = {
    navy: { bg: '#E8EEF5', fg: COLORS.primary },
    success: { bg: COLORS.successBg, fg: COLORS.successText },
    warning: { bg: COLORS.warningBg, fg: COLORS.warningText },
    danger: { bg: COLORS.dangerBg, fg: COLORS.dangerText },
    info: { bg: COLORS.infoBg, fg: COLORS.infoText },
    muted: { bg: '#F1F5F9', fg: COLORS.muted },
  }[variant];

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.badgeText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  loading,
  disabled,
  variant = 'primary',
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'teal' | 'outline' | 'danger';
}) {
  const bg =
    variant === 'teal'
      ? COLORS.teal
      : variant === 'danger'
        ? '#DC2626'
        : variant === 'outline'
          ? COLORS.surface
          : COLORS.primary;
  const fg = variant === 'outline' ? COLORS.primary : '#FFFFFF';
  const border = variant === 'outline' ? COLORS.border : bg;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function OfflineBanner({
  isOffline,
  lastSyncedAt,
  pendingCount,
}: {
  isOffline: boolean;
  lastSyncedAt: string | null;
  pendingCount: number;
}) {
  if (!isOffline && pendingCount === 0) return null;
  return (
    <View style={[styles.banner, isOffline ? styles.bannerOffline : styles.bannerPending]}>
      <Text style={styles.bannerTitle}>
        {isOffline
          ? 'Offline Mode — Showing Cached SQLite Snapshot'
          : `${pendingCount} Queued Change(s) Ready to Sync`}
      </Text>
      <Text style={styles.bannerSub}>
        {lastSyncedAt
          ? `Last synced ${new Date(lastSyncedAt).toLocaleString()}`
          : 'Waiting for initial sync'}
      </Text>
    </View>
  );
}

export function EmptyCard({ title, message }: { title: string; message: string }) {
  return (
    <Card style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyMsg}>{message}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  button: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  banner: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
    borderWidth: 1,
  },
  bannerOffline: {
    backgroundColor: COLORS.warningBg,
    borderColor: '#FDE68A',
  },
  bannerPending: {
    backgroundColor: COLORS.infoBg,
    borderColor: '#BFDBFE',
  },
  bannerTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  bannerSub: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 2,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 28,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  emptyMsg: {
    fontSize: 12,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 4,
  },
});
