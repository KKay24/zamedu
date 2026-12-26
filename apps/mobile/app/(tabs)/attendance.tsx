import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Badge,
  Card,
  EmptyCard,
  OfflineBanner,
  PrimaryButton,
  SectionHeader,
} from '../../src/components/UiPrimitives';
import { useAuthSync } from '../../src/lib/auth-sync-context';
import { COLORS } from '../../src/theme/colors';

const STATUS_OPTIONS = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'] as const;

export default function AttendanceScreen() {
  const {
    bootstrap,
    isOffline,
    isSyncing,
    lastSyncedAt,
    outbox,
    syncNow,
    queueAttendanceOffline,
  } = useAuthSync();

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [localMarks, setLocalMarks] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const persona = bootstrap?.persona ?? 'STAFF';

  // TEACHER / STAFF OFFLINE ATTENDANCE REGISTER
  if (persona === 'TEACHER' || persona === 'STAFF') {
    const sessions = bootstrap?.teacher?.recentSessions ?? [];
    const activeSession =
      sessions.find((s) => s.id === selectedSessionId) ?? sessions[0] ?? null;
    const assignedStudents = bootstrap?.teacher?.assignedStudents ?? [];
    const roster =
      assignedStudents.find((g) => g.classGroupId === activeSession?.classGroupId)?.students ??
      assignedStudents[0]?.students ??
      [];
    const cachedRecords = activeSession
      ? bootstrap?.teacher?.sessionRecords?.[activeSession.id] ?? []
      : [];

    async function handleMarkStudent(studentId: string, status: string) {
      if (!activeSession) return;
      setLocalMarks((prev) => ({ ...prev, [`${activeSession.id}:${studentId}`]: status }));
      const existing = cachedRecords.find((r) => r.studentId === studentId);
      await queueAttendanceOffline({
        sessionId: activeSession.id,
        studentId,
        status,
        baseUpdatedAt: existing?.updatedAt ?? null,
      });
      setStatusMessage(
        `Queued ${status} in SQLite outbox (${isOffline ? 'will sync when online' : 'tap Sync Now'}).`,
      );
    }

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

        {statusMessage ? (
          <Card style={styles.infoCard}>
            <Text style={styles.infoText}>{statusMessage}</Text>
          </Card>
        ) : null}

        {sessions.length === 0 ? (
          <EmptyCard
            title="No Open Attendance Sessions Cached"
            message="Open an attendance session on web or pull down when online to download registers for offline recording."
          />
        ) : (
          <>
            <Card>
              <SectionHeader
                title="Offline Attendance Register"
                subtitle="Tap any status to queue safely into local SQLite with optimistic conflict protection."
              />
              <View style={styles.chipRow}>
                {sessions.slice(0, 6).map((s) => (
                  <Pressable
                    key={s.id}
                    onPress={() => setSelectedSessionId(s.id)}
                    style={[
                      styles.sessionChip,
                      activeSession?.id === s.id && styles.sessionChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.sessionChipText,
                        activeSession?.id === s.id && styles.sessionChipTextActive,
                      ]}
                    >
                      {new Date(s.sessionDate).toLocaleDateString()} · {s.classGroup?.name ?? s.sessionType}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {outbox.length > 0 && (
                <View style={{ marginTop: 12 }}>
                  <PrimaryButton
                    title={`Sync ${outbox.length} Queued Change(s) Now`}
                    variant="teal"
                    loading={isSyncing}
                    onPress={async () => {
                      const res = await syncNow();
                      setStatusMessage(
                        `Synced ${res.pushedCount} mutation(s). Conflicts detected: ${res.conflictCount}.`,
                      );
                    }}
                  />
                </View>
              )}
            </Card>

            {roster.map((student) => {
              const cached = cachedRecords.find((r) => r.studentId === student.id);
              const currentStatus =
                (activeSession && localMarks[`${activeSession.id}:${student.id}`]) ||
                cached?.status ||
                'UNMARKED';

              return (
                <Card key={student.id}>
                  <SectionHeader
                    title={`${student.firstName} ${student.lastName}`}
                    subtitle={student.admissionNumber}
                    right={
                      <Badge
                        label={currentStatus}
                        variant={
                          currentStatus === 'PRESENT'
                            ? 'success'
                            : currentStatus === 'LATE'
                              ? 'warning'
                              : currentStatus === 'ABSENT'
                                ? 'danger'
                                : 'muted'
                        }
                      />
                    }
                  />
                  <View style={styles.statusRow}>
                    {STATUS_OPTIONS.map((st) => (
                      <Pressable
                        key={st}
                        onPress={() => void handleMarkStudent(student.id, st)}
                        style={[
                          styles.statusBtn,
                          currentStatus === st && styles.statusBtnActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBtnText,
                            currentStatus === st && styles.statusBtnTextActive,
                          ]}
                        >
                          {st}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </Card>
              );
            })}
          </>
        )}
      </ScrollView>
    );
  }

  // PARENT OR STUDENT READ-ONLY ATTENDANCE VIEW
  const parentOverview = bootstrap?.parent
    ? Object.values(bootstrap.parent.overviews)[0] ?? null
    : null;
  const summary =
    persona === 'PARENT'
      ? parentOverview?.attendanceSummary
      : bootstrap?.student?.attendanceSummary;
  const recent = persona === 'PARENT' ? parentOverview?.recentAttendance ?? [] : [];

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

      {!summary ? (
        <EmptyCard
          title="No Attendance Summary Available"
          message="Pull down to refresh your attendance data."
        />
      ) : (
        <>
          <Card>
            <SectionHeader
              title="Attendance Overview"
              subtitle="Cached locally for offline access"
              right={<Badge label={`${summary.attendanceRate}%`} variant="success" />}
            />
            <View style={styles.summaryGrid}>
              <Text style={styles.summaryItem}>Present: {summary.present}</Text>
              <Text style={styles.summaryItem}>Late: {summary.late}</Text>
              <Text style={styles.summaryItem}>Absent: {summary.absent}</Text>
              <Text style={styles.summaryItem}>Excused: {summary.excused}</Text>
            </View>
          </Card>

          {recent.map((r) => (
            <Card key={r.id}>
              <SectionHeader
                title={new Date(r.sessionDate).toLocaleDateString()}
                subtitle={r.remarks || r.sessionType}
                right={
                  <Badge
                    label={r.status}
                    variant={
                      r.status === 'PRESENT'
                        ? 'success'
                        : r.status === 'LATE'
                          ? 'warning'
                          : r.status === 'ABSENT'
                            ? 'danger'
                            : 'info'
                    }
                  />
                }
              />
            </Card>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16 },
  infoCard: { backgroundColor: COLORS.infoBg, borderColor: '#BFDBFE' },
  infoText: { fontSize: 12, color: COLORS.infoText, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sessionChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  sessionChipActive: { backgroundColor: COLORS.primary },
  sessionChipText: { fontSize: 11, fontWeight: '600', color: COLORS.text },
  sessionChipTextActive: { color: '#FFFFFF' },
  statusRow: { flexDirection: 'row', gap: 6, marginTop: 6 },
  statusBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  statusBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  statusBtnText: { fontSize: 10, fontWeight: '700', color: COLORS.text },
  statusBtnTextActive: { color: '#FFFFFF' },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 },
  summaryItem: { fontSize: 13, fontWeight: '600', color: COLORS.text },
});
