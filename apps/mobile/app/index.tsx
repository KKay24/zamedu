import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuthSync } from '../src/lib/auth-sync-context';
import { COLORS } from '../src/theme/colors';

export default function IndexScreen() {
  const { isLoading, isAuthenticated } = useAuthSync();

  if (isLoading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.label}>Restoring ZAMEDU secure session & offline cache...</Text>
      </View>
    );
  }

  return <Redirect href={isAuthenticated ? '/(tabs)/home' : '/login'} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
    padding: 24,
  },
  label: {
    marginTop: 12,
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
  },
});
