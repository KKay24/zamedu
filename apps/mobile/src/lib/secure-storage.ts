import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const memoryFallback = new Map<string, string>();

export const SECURE_KEYS = {
  ACCESS_TOKEN: 'zamedu_access_token',
  REFRESH_TOKEN: 'zamedu_refresh_token',
  TENANT_ID: 'zamedu_tenant_id',
  INSTITUTION_ID: 'zamedu_institution_id',
  DEVICE_ID: 'zamedu_device_id',
  USER_PROFILE: 'zamedu_user_profile',
} as const;

export async function secureGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
    return memoryFallback.get(key) ?? null;
  }
  return SecureStore.getItemAsync(key);
}

export async function secureSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
      return;
    }
    memoryFallback.set(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

export async function secureDelete(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
      return;
    }
    memoryFallback.delete(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function getOrCreateDeviceId(): Promise<string> {
  const existing = await secureGet(SECURE_KEYS.DEVICE_ID);
  if (existing) return existing;
  const generated = `zmd-${Platform.OS}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  await secureSet(SECURE_KEYS.DEVICE_ID, generated);
  return generated;
}
