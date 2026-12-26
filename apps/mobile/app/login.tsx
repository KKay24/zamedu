import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, PrimaryButton } from '../src/components/UiPrimitives';
import { useAuthSync } from '../src/lib/auth-sync-context';
import { COLORS } from '../src/theme/colors';

const DEMO_ACCOUNTS = [
  { label: 'Parent (Grace Banda)', email: 'grace.banda@example.zm', pw: 'ParentPortal#2026!' },
  { label: 'Teacher (Kelvin Mwila)', email: 'k.mwila@lusakaheritage.edu.zm', pw: 'TeacherPortal#2026!' },
  {
    label: 'Student (Natasha Banda)',
    email: 'natasha.banda@student.lusakaheritage.edu.zm',
    pw: 'StudentPortal#2026!',
  },
  { label: 'Owner (Lusaka Heritage)', email: 'owner@lusakaheritage.edu.zm', pw: 'HeritageOwner#2026!' },
];

export default function LoginScreen() {
  const router = useRouter();
  const { login, verifyMfa, apiBaseUrl } = useAuthSync();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    setError(null);
    setLoading(true);
    try {
      const res = await login(email.trim(), password);
      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
      } else {
        router.replace('/(tabs)/home');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyMfa() {
    if (!mfaChallengeToken) return;
    setError(null);
    setLoading(true);
    try {
      await verifyMfa(mfaChallengeToken, mfaCode.trim());
      router.replace('/(tabs)/home');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.header}>
            <View style={styles.logoBox}>
              <Text style={styles.logoText}>Z</Text>
            </View>
            <Text style={styles.brand}>ZAMEDU Mobile</Text>
            <Text style={styles.subtitle}>
              Parents · Teachers · Students · Staff — Offline-Ready School Companion
            </Text>
          </View>

          <Card>
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {!mfaChallengeToken ? (
              <View style={styles.form}>
                <Text style={styles.label}>Email Address</Text>
                <TextInput
                  style={styles.input}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="grace.banda@example.zm"
                  value={email}
                  onChangeText={setEmail}
                />

                <Text style={styles.label}>Password</Text>
                <TextInput
                  style={styles.input}
                  secureTextEntry
                  placeholder="Enter your password"
                  value={password}
                  onChangeText={setPassword}
                />

                <View style={styles.spacer} />
                <PrimaryButton title="Sign In Securely" onPress={handleLogin} loading={loading} />
              </View>
            ) : (
              <View style={styles.form}>
                <Text style={styles.label}>6-Digit Authenticator Code</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="123456"
                  value={mfaCode}
                  onChangeText={setMfaCode}
                />
                <View style={styles.spacer} />
                <PrimaryButton title="Verify MFA Code" onPress={handleVerifyMfa} loading={loading} />
              </View>
            )}
          </Card>

          <Card>
            <Text style={styles.demoHeading}>Local Development Quick Fill</Text>
            <Text style={styles.demoApi}>API: {apiBaseUrl}</Text>
            {DEMO_ACCOUNTS.map((acct) => (
              <Pressable
                key={acct.email}
                onPress={() => {
                  setEmail(acct.email);
                  setPassword(acct.pw);
                  setError(null);
                }}
                style={styles.demoRow}
              >
                <Text style={styles.demoLabel}>{acct.label}</Text>
                <Text style={styles.demoEmail}>{acct.email}</Text>
              </Pressable>
            ))}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  scroll: { padding: 20, justifyContent: 'center', flexGrow: 1 },
  header: { alignItems: 'center', marginBottom: 20 },
  logoBox: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { color: '#FFFFFF', fontSize: 28, fontWeight: '800' },
  brand: { fontSize: 22, fontWeight: '800', color: COLORS.text, marginTop: 10 },
  subtitle: { fontSize: 12, color: COLORS.muted, textAlign: 'center', marginTop: 4 },
  form: { gap: 8 },
  label: { fontSize: 12, fontWeight: '600', color: COLORS.text, marginTop: 6 },
  input: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.text,
  },
  spacer: { height: 8 },
  errorBox: {
    backgroundColor: COLORS.dangerBg,
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
  },
  errorText: { color: COLORS.dangerText, fontSize: 12, fontWeight: '600' },
  demoHeading: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  demoApi: { fontSize: 11, color: COLORS.muted, marginBottom: 8, marginTop: 2 },
  demoRow: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  demoLabel: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  demoEmail: { fontSize: 11, color: COLORS.muted },
});
