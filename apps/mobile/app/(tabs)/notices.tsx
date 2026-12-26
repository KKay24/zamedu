import React from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Badge,
  Card,
  EmptyCard,
  OfflineBanner,
  SectionHeader,
} from '../../src/components/UiPrimitives';
import { useAuthSync } from '../../src/lib/auth-sync-context';
import { COLORS } from '../../src/theme/colors';

export default function NoticesScreen() {
  const {
    bootstrap,
    isOffline,
    isSyncing,
    lastSyncedAt,
    outbox,
    syncNow,
    queueMarkNotificationRead,
  } = useAuthSync();

  const notifications = bootstrap?.inbox.notifications ?? [];
  const announcements = bootstrap?.announcements ?? [];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={() => void syncNow()} />}
    >
      <OfflineBanner
        isOffline={isOffline}
        lastSyncedAt={lastSyncedAt}
        pendingCount={outbox.length}
      />

      <Card>
        <SectionHeader
          title="In-App Inbox"
          subtitle={`${bootstrap?.inbox.unreadCount ?? 0} unread · Tap unread items to queue read receipt`}
        />
        {notifications.length === 0 ? (
          <Text style={styles.muted}>Your notification inbox is empty.</Text>
        ) : (
          notifications.map((n) => (
            <Pressable
              key={n.id}
              onPress={() => {
                if (!n.readAt) void queueMarkNotificationRead(n.id);
              }}
              style={[styles.row, !n.readAt && styles.unreadRow]}
            >
              <View style={styles.rowHeader}>
                <Text style={styles.title}>{n.title}</Text>
                <Badge label={n.readAt ? 'Read' : 'Unread'} variant={n.readAt ? 'muted' : 'info'} />
              </View>
              <Text style={styles.body}>{n.body}</Text>
              <Text style={styles.meta}>{new Date(n.createdAt).toLocaleString()}</Text>
            </Pressable>
          ))
        )}
      </Card>

      <Card>
        <SectionHeader title="School Announcements" subtitle="Cached offline" />
        {announcements.length === 0 ? (
          <EmptyCard title="No Announcements" message="School notices will appear here." />
        ) : (
          announcements.map((a) => (
            <View key={a.id} style={styles.row}>
              <View style={styles.rowHeader}>
                <Text style={styles.title}>{a.title}</Text>
                <Badge label={a.audience} variant="navy" />
              </View>
              <Text style={styles.body}>{a.body}</Text>
              <Text style={styles.meta}>
                {a.authorName ?? 'Administration'} · {new Date(a.publishedAt).toLocaleDateString()}
              </Text>
            </View>
          ))
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16 },
  muted: { fontSize: 12, color: COLORS.muted },
  row: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    marginTop: 10,
  },
  unreadRow: {
    backgroundColor: '#EFF6FF',
    padding: 10,
    borderRadius: 8,
  },
  rowHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 13, fontWeight: '700', color: COLORS.text, flex: 1 },
  body: { fontSize: 12, color: COLORS.muted, marginTop: 4, lineHeight: 18 },
  meta: { fontSize: 10, color: '#94A3B8', marginTop: 4 },
});
