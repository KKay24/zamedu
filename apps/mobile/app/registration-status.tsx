import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuthSync } from '../src/lib/auth-sync-context';
import { COLORS } from '../src/theme/colors';

/**
 * Mobile Registration Status & Safe Offline Draft Capture.
 * Never permits offline approval, student-number generation, or payment settlement.
 */
export default function RegistrationStatusScreen() {
  const { bootstrap, outbox, queueRegistrationDraft } = useAuthSync();
  const [registrationId, setRegistrationId] = useState('');
  const [draftNote, setDraftNote] = useState('');

  const student = bootstrap?.student?.student;
  const parentChildren = bootstrap?.parent?.linkedStudents ?? [];

  async function handleQueueDraft() {
    if (!registrationId.trim()) {
      Alert.alert('Missing ID', 'Enter the Registration ID to attach an offline draft note.');
      return;
    }
    try {
      await queueRegistrationDraft({
        registrationId: registrationId.trim(),
        formResponses: {
          mobileDraftNote: draftNote.trim(),
          capturedAt: new Date().toISOString(),
        },
      });
      setDraftNote('');
      Alert.alert(
        'Queued Safely',
        'Draft saved to offline outbox. Server-side approval, payment verification, and student numbering always happen online.',
      );
    } catch (err) {
      Alert.alert('Sync Error', err instanceof Error ? err.message : 'Unable to queue draft');
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Registration & Enrolment Status</Text>
      <Text style={styles.sub}>
        View your latest registration status and queue offline-safe profile drafts. Final approvals
        and payments require live server verification.
      </Text>

      {student && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {student.firstName} {student.lastName}
          </Text>
          <Text style={styles.meta}>Student No: {student.admissionNumber}</Text>
          <Text style={styles.meta}>Status: {student.status}</Text>
          <Text style={styles.meta}>
            Placement: {student.currentGrade ?? '—'} {student.currentClass ? `· ${student.currentClass}` : ''}
          </Text>
        </View>
      )}

      {parentChildren.map((child) => (
        <View key={child.studentId} style={styles.card}>
          <Text style={styles.cardTitle}>
            {child.firstName} {child.lastName}
          </Text>
          <Text style={styles.meta}>Student No: {child.admissionNumber}</Text>
          <Text style={styles.meta}>Institution: {child.institutionName}</Text>
        </View>
      ))}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Offline Draft Update</Text>
        <Text style={styles.label}>Registration ID</Text>
        <TextInput
          style={styles.input}
          placeholder="UUID from registrar..."
          value={registrationId}
          onChangeText={setRegistrationId}
        />
        <Text style={styles.label}>Draft Notes / Missing Info</Text>
        <TextInput
          style={[styles.input, { height: 76 }]}
          multiline
          placeholder="Notes to sync when back online..."
          value={draftNote}
          onChangeText={setDraftNote}
        />
        <Pressable style={styles.button} onPress={handleQueueDraft}>
          <Text style={styles.buttonText}>Save Offline Draft ({outbox.length} queued)</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 16, gap: 12 },
  heading: { fontSize: 20, fontWeight: '700', color: '#172033' },
  sub: { fontSize: 13, color: '#64748B', lineHeight: 18 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: COLORS.primary },
  meta: { fontSize: 13, color: '#334155' },
  label: { fontSize: 12, fontWeight: '600', color: '#475569', marginTop: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    backgroundColor: '#FFFFFF',
  },
  button: {
    marginTop: 10,
    backgroundColor: '#0D9488',
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
});
