import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Badge,
  Card,
  PrimaryButton,
  SectionHeader,
} from '../../src/components/UiPrimitives';
import { useAuthSync } from '../../src/lib/auth-sync-context';
import { COLORS } from '../../src/theme/colors';

export default function SyncAndAccountScreen() {
  const router = useRouter();
  const {
    user,
    activeTenantId,
    deviceId,
    pushToken,
    isOffline,
    isSyncing,
    lastSyncedAt,
    outbox,
    conflicts,
    syncNow,
    switchMembership,
    resolveConflictKeepServer,
    logout,
  } = useAuthSync();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* SYNC STATUS */}
      <Card>
        <SectionHeader
          title="Offline SQLite Sync Engine"
          subtitle={`Device ID: ${deviceId ?? 'Initializing...'}`}
          right={
            <Badge
              label={isOffline ? 'Offline' : 'Connected'}
              variant={isOffline ? 'warning' : 'success'}
            />
          }
        />
        <Text style={styles.metaLine}>
          Last synced: {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : 'Never'}
        </Text>
        <Text style={styles.metaLine}>
          Push token: {pushToken ? `${pushToken.slice(0, 32)}...` : 'Pending registration'}
        </Text>
        <Text style={styles.policyNote}>
          Security policy: Offline queues support attendance & read receipts only. Payment
          settlements and mark publication require live server verification.
        </Text>
        <View style={{ marginTop: 12 }}>
          <PrimaryButton
            title={isSyncing ? 'Syncing...' : `Sync Now (${outbox.length} queued)`}
            variant="teal"
            loading={isSyncing}
            onPress={() => void syncNow()}
          />
        </View>
      </Card>

      {/* PENDING OUTBOX */}
      <Card>
        <SectionHeader
          title={`Queued Outbox (${outbox.length})`}
          subtitle="Idempotent mutations stored in local SQLite"
        />
        {outbox.length === 0 ? (
          <Text style={styles.muted}>All local changes are synchronised with ZAMEDU.</Text>
        ) : (
          outbox.map((item) => (
            <View key={item.clientMutationId} style={styles.row}>
              <View style={styles.rowTop}>
                <Text style={styles.rowTitle}>{item.operationType}</Text>
                <Badge
                  label={item.status}
                  variant={item.status === 'FAILED' ? 'danger' : 'info'}
                />
              </View>
              <Text style={styles.rowSub}>Key: {item.clientMutationId}</Text>
              {item.lastError ? <Text style={styles.errText}>{item.lastError}</Text> : null}
            </View>
          ))
        )}
      </Card>

      {/* CONFLICT INSPECTOR */}
      {conflicts.length > 0 && (
        <Card>
          <SectionHeader
            title={`Sync Conflicts (${conflicts.length})`}
            subtitle="Authoritative server records were preserved — review below"
          />
          {conflicts.map((c) => (
            <View key={c.id} style={styles.row}>
              <Text style={styles.rowTitle}>{c.operationType}</Text>
              <Text style={styles.errText}>{c.reason}</Text>
              <View style={{ marginTop: 8 }}>
                <PrimaryButton
                  title="Accept Server Version"
                  variant="outline"
                  onPress={() => void resolveConflictKeepServer(c.id)}
                />
              </View>
            </View>
          ))}
        </Card>
      )}

      {/* INSTITUTION SWITCHER */}
      {user && user.memberships.length > 0 && (
        <Card>
          <SectionHeader
            title="Institution Context"
            subtitle="Switch organisation or school workspace"
          />
          {user.memberships.map((m) => {
            const active = m.tenantId === activeTenantId;
            return (
              <Pressable
                key={m.id}
                onPress={() => void switchMembership(m.tenantId, m.institutionId)}
                style={[styles.row, active && styles.activeRow]}
              >
                <Text style={styles.rowTitle}>
                  {m.tenantName}
                  {m.institutionName ? ` — ${m.institutionName}` : ''}
                </Text>
                <Text style={styles.rowSub}>
                  Roles: {m.roles.map((r) => r.name).join(', ')}
                </Text>
              </Pressable>
            );
          })}
        </Card>
      )}

      {/* SIGN OUT */}
      <Card>
        <PrimaryButton
          title="Sign Out & Unregister Push Device"
          variant="danger"
          onPress={async () => {
            await logout();
            router.replace('/login');
          }}
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16 },
  metaLine: { fontSize: 12, color: COLORS.text, marginTop: 3 },
  policyNote: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 8,
    backgroundColor: '#F8FAFC',
    padding: 8,
    borderRadius: 8,
  },
  muted: { fontSize: 12, color: COLORS.muted },
  row: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    marginTop: 10,
  },
  activeRow: {
    backgroundColor: '#EFF6FF',
    padding: 10,
    borderRadius: 8,
  },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowTitle: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  rowSub: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  errText: { fontSize: 11, color: COLORS.dangerText, marginTop: 4 },
});
