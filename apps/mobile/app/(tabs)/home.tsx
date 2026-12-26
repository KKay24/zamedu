import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatCurrency } from '@zamedu/utils';
import {
  Badge,
  Card,
  EmptyCard,
  OfflineBanner,
  SectionHeader,
} from '../../src/components/UiPrimitives';
import { useAuthSync } from '../../src/lib/auth-sync-context';
import { COLORS } from '../../src/theme/colors';

export default function HomeScreen() {
  const { user, bootstrap, isOffline, isSyncing, lastSyncedAt, outbox, syncNow } = useAuthSync();
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);

  const persona = bootstrap?.persona ?? 'STAFF';
  const linkedStudents = bootstrap?.parent?.linkedStudents ?? [];
  const activeChildId = selectedChildId ?? linkedStudents[0]?.studentId ?? null;
  const activeChildOverview =
    activeChildId && bootstrap?.parent ? bootstrap.parent.overviews[activeChildId] : null;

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

      <Card style={styles.heroCard}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.heroGreeting}>
              Welcome, {user?.firstName} {user?.lastName}
            </Text>
            <Text style={styles.heroSub}>{user?.email}</Text>
          </View>
          <Badge label={persona} variant="info" />
        </View>
      </Card>

      {/* PARENT HOME */}
      {persona === 'PARENT' && (
        <>
          {linkedStudents.length === 0 ? (
            <EmptyCard
              title="No Linked Students"
              message="Your guardian account has no linked student records in this institution."
            />
          ) : activeChildOverview ? (
            <>
              {linkedStudents.length > 1 && (
                <Card>
                  <SectionHeader title="Select Child" />
                  <View style={styles.chipRow}>
                    {linkedStudents.map((child) => (
                      <Text
                        key={child.studentId}
                        onPress={() => setSelectedChildId(child.studentId)}
                        style={[
                          styles.chip,
                          child.studentId === activeChildId && styles.chipActive,
                        ]}
                      >
                        {child.firstName} {child.lastName}
                      </Text>
                    ))}
                  </View>
                </Card>
              )}

              <View style={styles.kpiGrid}>
                <Card style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>Attendance</Text>
                  <Text style={styles.kpiValue}>
                    {activeChildOverview.attendanceSummary.attendanceRate}%
                  </Text>
                  <Text style={styles.kpiMeta}>
                    {activeChildOverview.attendanceSummary.present} present ·{' '}
                    {activeChildOverview.attendanceSummary.absent} absent
                  </Text>
                </Card>
                <Card style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>Fee Balance</Text>
                  <Text style={styles.kpiValue}>
                    {formatCurrency(
                      Number(activeChildOverview.financeSummary.outstandingBalance),
                      activeChildOverview.financeSummary.currency,
                    )}
                  </Text>
                  <Text style={styles.kpiMeta}>
                    {activeChildOverview.invoices.length} invoice(s)
                  </Text>
                </Card>
              </View>

              <Card>
                <SectionHeader
                  title={`${activeChildOverview.student.firstName} ${activeChildOverview.student.lastName}`}
                  subtitle={`${activeChildOverview.student.admissionNumber} · ${
                    activeChildOverview.student.currentGrade ?? 'Enrolled'
                  } ${activeChildOverview.student.currentClass ?? ''}`}
                  right={<Badge label={activeChildOverview.relationship} variant="success" />}
                />
                <Text style={styles.bodyText}>
                  {activeChildOverview.publishedResults.length} published exam result(s) and{' '}
                  {activeChildOverview.reportCards.length} report card(s) cached for offline review.
                </Text>
              </Card>
            </>
          ) : null}
        </>
      )}

      {/* TEACHER / STAFF HOME */}
      {(persona === 'TEACHER' || persona === 'STAFF') && (
        <>
          <View style={styles.kpiGrid}>
            <Card style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Allocations</Text>
              <Text style={styles.kpiValue}>{bootstrap?.teacher?.allocations.length ?? 0}</Text>
              <Text style={styles.kpiMeta}>Class-subjects</Text>
            </Card>
            <Card style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Students</Text>
              <Text style={styles.kpiValue}>
                {bootstrap?.teacher?.assignedStudents.reduce(
                  (sum, g) => sum + g.students.length,
                  0,
                ) ?? 0}
              </Text>
              <Text style={styles.kpiMeta}>In assigned classes</Text>
            </Card>
          </View>
          <Card>
            <SectionHeader
              title="Offline Attendance Ready"
              subtitle="Take attendance offline in the Attendance tab — changes queue safely in SQLite."
            />
            <Text style={styles.bodyText}>
              Queued offline mutations: {outbox.length}. Pull down anytime to sync with ZAMEDU.
            </Text>
          </Card>
        </>
      )}

      {/* STUDENT HOME */}
      {persona === 'STUDENT' && bootstrap?.student && (
        <>
          <View style={styles.kpiGrid}>
            <Card style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Attendance</Text>
              <Text style={styles.kpiValue}>
                {bootstrap.student.attendanceSummary.attendanceRate}%
              </Text>
              <Text style={styles.kpiMeta}>
                {bootstrap.student.attendanceSummary.present} present
              </Text>
            </Card>
            <Card style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Weekly Classes</Text>
              <Text style={styles.kpiValue}>{bootstrap.student.timetableSlots.length}</Text>
              <Text style={styles.kpiMeta}>Cached offline</Text>
            </Card>
          </View>
          <Card>
            <SectionHeader
              title={bootstrap.student.student.institutionName}
              subtitle={`${bootstrap.student.student.admissionNumber} · ${
                bootstrap.student.student.currentClass ?? 'Student'
              }`}
            />
            <Text style={styles.bodyText}>
              {bootstrap.student.publishedResults.length} published exam result(s) and{' '}
              {bootstrap.student.curricula.length} curriculum resource(s) synced.
            </Text>
          </Card>
        </>
      )}

      {/* RECENT ANNOUNCEMENTS */}
      <Card>
        <SectionHeader
          title="Latest Announcements"
          subtitle={`${bootstrap?.announcements.length ?? 0} cached for offline reading`}
        />
        {(bootstrap?.announcements ?? []).slice(0, 3).map((a) => (
          <View key={a.id} style={styles.noticeItem}>
            <Text style={styles.noticeTitle}>{a.title}</Text>
            <Text style={styles.noticeBody} numberOfLines={2}>
              {a.body}
            </Text>
          </View>
        ))}
        {(bootstrap?.announcements ?? []).length === 0 && (
          <Text style={styles.bodyText}>No school announcements yet.</Text>
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16 },
  heroCard: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroGreeting: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 12, color: '#CBD5E1', marginTop: 2 },
  kpiGrid: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1 },
  kpiLabel: { fontSize: 11, fontWeight: '600', color: COLORS.muted },
  kpiValue: { fontSize: 22, fontWeight: '800', color: COLORS.text, marginTop: 4 },
  kpiMeta: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  bodyText: { fontSize: 13, color: COLORS.muted, lineHeight: 19 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },
  chipActive: { backgroundColor: COLORS.primary, color: '#FFFFFF' },
  noticeItem: { borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 10, marginTop: 10 },
  noticeTitle: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  noticeBody: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
});
