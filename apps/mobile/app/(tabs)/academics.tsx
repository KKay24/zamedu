import React from 'react';
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatCurrency } from '@zamedu/utils';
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

export default function AcademicsScreen() {
  const { bootstrap, isOffline, isSyncing, lastSyncedAt, outbox, syncNow, apiBaseUrl } =
    useAuthSync();

  const persona = bootstrap?.persona ?? 'STAFF';
  const parentOverview = bootstrap?.parent
    ? Object.values(bootstrap.parent.overviews)[0] ?? null
    : null;

  const publishedResults =
    persona === 'PARENT'
      ? parentOverview?.publishedResults ?? []
      : persona === 'STUDENT'
        ? bootstrap?.student?.publishedResults ?? []
        : [];

  const reportCards =
    persona === 'PARENT'
      ? parentOverview?.reportCards ?? []
      : persona === 'STUDENT'
        ? bootstrap?.student?.reportCards ?? []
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

      {/* REPORT CARDS */}
      <Card>
        <SectionHeader
          title="Published Report Cards"
          subtitle="Verified term performance summaries"
        />
        {reportCards.length === 0 ? (
          <Text style={styles.muted}>No published report cards yet.</Text>
        ) : (
          reportCards.map((rc) => (
            <View key={rc.id} style={styles.itemRow}>
              <View style={styles.flex1}>
                <Text style={styles.itemTitle}>
                  {rc.academicYear?.name ?? 'Year'} — {rc.term?.name ?? 'Term'}
                </Text>
                <Text style={styles.itemSub}>
                  Average: {rc.overallAverage}% · Grade: {rc.overallGrade ?? '—'}
                </Text>
              </View>
              <PrimaryButton
                title="PDF"
                variant="teal"
                disabled={isOffline}
                onPress={() => {
                  const url =
                    persona === 'PARENT' && parentOverview
                      ? `${apiBaseUrl}/portals/parent/students/${parentOverview.student.id}/report-cards/${rc.id}/pdf`
                      : `${apiBaseUrl}/portals/student/report-cards/${rc.id}/pdf`;
                  void Linking.openURL(url);
                }}
              />
            </View>
          ))
        )}
      </Card>

      {/* SUBJECT RESULTS */}
      <Card>
        <SectionHeader
          title="Published Exam Results"
          subtitle="Read-only verified scores (marks cannot be published offline)"
        />
        {publishedResults.length === 0 ? (
          <Text style={styles.muted}>No published results cached yet.</Text>
        ) : (
          publishedResults.map((r) => (
            <View key={r.id} style={styles.itemRow}>
              <View style={styles.flex1}>
                <Text style={styles.itemTitle}>{r.subjectName}</Text>
                <Text style={styles.itemSub}>
                  {r.assessmentName} · {r.termName}
                </Text>
              </View>
              <View style={styles.rightCol}>
                <Text style={styles.score}>{r.percentage}%</Text>
                <Badge label={r.grade ?? '—'} variant="navy" />
              </View>
            </View>
          ))
        )}
      </Card>

      {/* PARENT FEE BALANCES & RECEIPTS */}
      {persona === 'PARENT' && parentOverview && (
        <Card>
          <SectionHeader
            title="School Fees & Receipts"
            subtitle="Online server verification required for all payment settlements"
            right={
              <Badge
                label={`Bal: ${formatCurrency(
                  Number(parentOverview.financeSummary.outstandingBalance),
                  parentOverview.financeSummary.currency,
                )}`}
                variant="warning"
              />
            }
          />
          {parentOverview.invoices.map((inv) => (
            <View key={inv.id} style={styles.itemRow}>
              <View style={styles.flex1}>
                <Text style={styles.itemTitle}>{inv.invoiceNumber}</Text>
                <Text style={styles.itemSub}>
                  Total: {formatCurrency(Number(inv.totalAmount), inv.currency)} · Balance:{' '}
                  {formatCurrency(Number(inv.balance), inv.currency)}
                </Text>
              </View>
              <Badge label={inv.status} variant={inv.status === 'PAID' ? 'success' : 'info'} />
            </View>
          ))}
          {parentOverview.payments.map((pay) => (
            <View key={pay.id} style={styles.itemRow}>
              <View style={styles.flex1}>
                <Text style={styles.itemTitle}>
                  Receipt {pay.receiptNumber} · {formatCurrency(Number(pay.amount), pay.currency)}
                </Text>
                <Text style={styles.itemSub}>
                  {pay.providerName} · {pay.settlementStatus}
                </Text>
              </View>
              <Badge
                label={pay.settlementStatus}
                variant={pay.settlementStatus === 'SETTLED' ? 'success' : 'warning'}
              />
            </View>
          ))}
          {parentOverview.invoices.length === 0 && parentOverview.payments.length === 0 && (
            <EmptyCard title="No Invoices Yet" message="Fee invoices and receipts will appear here." />
          )}
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16 },
  flex1: { flex: 1 },
  muted: { fontSize: 12, color: COLORS.muted },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    marginTop: 10,
  },
  itemTitle: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  itemSub: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  rightCol: { alignItems: 'flex-end', gap: 4 },
  score: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
});
