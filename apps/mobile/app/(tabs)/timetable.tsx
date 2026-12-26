import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Badge,
  Card,
  EmptyCard,
  OfflineBanner,
  SectionHeader,
} from '../../src/components/UiPrimitives';
import { useAuthSync } from '../../src/lib/auth-sync-context';
import { COLORS } from '../../src/theme/colors';

export default function TimetableScreen() {
  const { bootstrap, isOffline, isSyncing, lastSyncedAt, outbox, syncNow } = useAuthSync();

  const slots =
    bootstrap?.persona === 'TEACHER' || bootstrap?.persona === 'STAFF'
      ? bootstrap?.teacher?.timetableSlots ?? []
      : bootstrap?.persona === 'STUDENT'
        ? bootstrap?.student?.timetableSlots ?? []
        : [];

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

      {slots.length === 0 ? (
        <EmptyCard
          title="No Timetable Slots Cached"
          message={
            bootstrap?.persona === 'PARENT'
              ? 'Timetables are visible in Student and Teacher accounts. Pull down to refresh your child’s attendance and academic summary.'
              : 'No scheduled periods found yet. Pull down to refresh when online.'
          }
        />
      ) : (
        slots.map((slot) => (
          <Card key={slot.id}>
            <SectionHeader
              title={`${slot.classSubject?.subject?.name ?? 'Subject'} (${
                slot.classSubject?.subject?.code ?? ''
              })`}
              subtitle={
                slot.classSubject?.classGroup?.name
                  ? `Class: ${slot.classSubject.classGroup.name}`
                  : slot.classSubject?.teacher
                    ? `Teacher: ${slot.classSubject.teacher.firstName} ${slot.classSubject.teacher.lastName}`
                    : undefined
              }
              right={<Badge label={slot.dayOfWeek} variant="navy" />}
            />
            <View style={styles.metaRow}>
              <Text style={styles.time}>
                {slot.startTime} – {slot.endTime}
              </Text>
              <Badge label={slot.room ?? 'Room TBA'} variant="muted" />
            </View>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16 },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  time: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
});
