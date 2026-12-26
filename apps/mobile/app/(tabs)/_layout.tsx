import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { Text } from 'react-native';
import { useAuthSync } from '../../src/lib/auth-sync-context';
import { COLORS } from '../../src/theme/colors';

function TabIcon({ glyph, color }: { glyph: string; color: string }) {
  return <Text style={{ color, fontSize: 16, fontWeight: '700' }}>{glyph}</Text>;
}

export default function TabsLayout() {
  const { user, activeTenantId, isAuthenticated, bootstrap, outbox, conflicts } = useAuthSync();

  if (!isAuthenticated) {
    return <Redirect href="/login" />;
  }

  const persona = bootstrap?.persona ?? 'STAFF';
  const unreadCount = bootstrap?.inbox.unreadCount ?? 0;
  const syncBadgeCount = outbox.length + conflicts.length;
  const activeMembership =
    user?.memberships.find((m) => m.tenantId === activeTenantId) ?? user?.memberships[0] ?? null;
  const institutionTitle =
    bootstrap?.student?.student.institutionName ||
    bootstrap?.parent?.linkedStudents?.[0]?.institutionName ||
    activeMembership?.institutionName ||
    activeMembership?.tenantName ||
    'ZAMEDU';

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.primary },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontWeight: '700', fontSize: 16 },
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.muted,
        tabBarStyle: {
          backgroundColor: COLORS.surface,
          borderTopColor: COLORS.border,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
          headerTitle: institutionTitle,
          tabBarIcon: ({ color }) => <TabIcon glyph="⌂" color={color} />,
        }}
      />
      <Tabs.Screen
        name="timetable"
        options={{
          title: 'Timetable',
          tabBarIcon: ({ color }) => <TabIcon glyph="◷" color={color} />,
        }}
      />
      <Tabs.Screen
        name="attendance"
        options={{
          title: 'Attendance',
          tabBarIcon: ({ color }) => <TabIcon glyph="✓" color={color} />,
        }}
      />
      <Tabs.Screen
        name="academics"
        options={{
          title: persona === 'PARENT' ? 'Results & Fees' : 'Results',
          tabBarIcon: ({ color }) => <TabIcon glyph="★" color={color} />,
        }}
      />
      <Tabs.Screen
        name="notices"
        options={{
          title: 'Notices',
          tabBarBadge: unreadCount > 0 ? unreadCount : undefined,
          tabBarIcon: ({ color }) => <TabIcon glyph="⚑" color={color} />,
        }}
      />
      <Tabs.Screen
        name="sync"
        options={{
          title: 'Sync',
          tabBarBadge: syncBadgeCount > 0 ? syncBadgeCount : undefined,
          tabBarIcon: ({ color }) => <TabIcon glyph="↻" color={color} />,
        }}
      />
    </Tabs>
  );
}
