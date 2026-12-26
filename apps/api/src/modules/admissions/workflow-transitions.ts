import { BadRequestException } from '@nestjs/common';
import {
  AdmissionStatus,
  EnrollmentStatus,
  Prisma,
  RegistrationStatus,
} from '@prisma/client';

export const ALLOWED_ADMISSION_TRANSITIONS: Record<AdmissionStatus, AdmissionStatus[]> = {
  [AdmissionStatus.DRAFT]: [AdmissionStatus.SUBMITTED, AdmissionStatus.WITHDRAWN],
  [AdmissionStatus.SUBMITTED]: [
    AdmissionStatus.UNDER_REVIEW,
    AdmissionStatus.DOCUMENTS_PENDING,
    AdmissionStatus.ASSESSMENT_PENDING,
    AdmissionStatus.APPROVED,
    AdmissionStatus.REJECTED,
    AdmissionStatus.DEFERRED,
    AdmissionStatus.WITHDRAWN,
  ],
  [AdmissionStatus.UNDER_REVIEW]: [
    AdmissionStatus.DOCUMENTS_PENDING,
    AdmissionStatus.ASSESSMENT_PENDING,
    AdmissionStatus.APPROVED,
    AdmissionStatus.REJECTED,
    AdmissionStatus.DEFERRED,
    AdmissionStatus.WITHDRAWN,
  ],
  [AdmissionStatus.DOCUMENTS_PENDING]: [
    AdmissionStatus.UNDER_REVIEW,
    AdmissionStatus.ASSESSMENT_PENDING,
    AdmissionStatus.APPROVED,
    AdmissionStatus.REJECTED,
    AdmissionStatus.WITHDRAWN,
  ],
  [AdmissionStatus.ASSESSMENT_PENDING]: [
    AdmissionStatus.UNDER_REVIEW,
    AdmissionStatus.APPROVED,
    AdmissionStatus.REJECTED,
    AdmissionStatus.DEFERRED,
    AdmissionStatus.WITHDRAWN,
  ],
  [AdmissionStatus.APPROVED]: [
    AdmissionStatus.OFFER_ISSUED,
    AdmissionStatus.OFFER_ACCEPTED,
    AdmissionStatus.ENROLLED, // Legacy compatibility bridge
    AdmissionStatus.DEFERRED,
    AdmissionStatus.WITHDRAWN,
  ],
  [AdmissionStatus.OFFER_ISSUED]: [
    AdmissionStatus.OFFER_ACCEPTED,
    AdmissionStatus.OFFER_DECLINED,
    AdmissionStatus.DEFERRED,
    AdmissionStatus.WITHDRAWN,
  ],
  [AdmissionStatus.OFFER_ACCEPTED]: [AdmissionStatus.ENROLLED],
  [AdmissionStatus.OFFER_DECLINED]: [],
  [AdmissionStatus.REJECTED]: [],
  [AdmissionStatus.WITHDRAWN]: [],
  [AdmissionStatus.ENROLLED]: [],
  [AdmissionStatus.DEFERRED]: [
    AdmissionStatus.UNDER_REVIEW,
    AdmissionStatus.APPROVED,
    AdmissionStatus.WITHDRAWN,
  ],
};

export const ALLOWED_REGISTRATION_TRANSITIONS: Record<RegistrationStatus, RegistrationStatus[]> = {
  [RegistrationStatus.NOT_STARTED]: [
    RegistrationStatus.REGISTRATION_PENDING,
    RegistrationStatus.DOCUMENT_VERIFICATION_PENDING,
    RegistrationStatus.PAYMENT_PENDING,
    RegistrationStatus.AWAITING_APPROVAL,
    RegistrationStatus.CANCELLED,
  ],
  [RegistrationStatus.REGISTRATION_PENDING]: [
    RegistrationStatus.DOCUMENT_VERIFICATION_PENDING,
    RegistrationStatus.PAYMENT_PENDING,
    RegistrationStatus.AWAITING_APPROVAL,
    RegistrationStatus.CANCELLED,
  ],
  [RegistrationStatus.DOCUMENT_VERIFICATION_PENDING]: [
    RegistrationStatus.PAYMENT_PENDING,
    RegistrationStatus.AWAITING_APPROVAL,
    RegistrationStatus.REGISTRATION_PENDING,
    RegistrationStatus.CANCELLED,
  ],
  [RegistrationStatus.PAYMENT_PENDING]: [
    RegistrationStatus.DOCUMENT_VERIFICATION_PENDING,
    RegistrationStatus.AWAITING_APPROVAL,
    RegistrationStatus.CANCELLED,
  ],
  [RegistrationStatus.AWAITING_APPROVAL]: [
    RegistrationStatus.REGISTERED,
    RegistrationStatus.DOCUMENT_VERIFICATION_PENDING,
    RegistrationStatus.PAYMENT_PENDING,
    RegistrationStatus.CANCELLED,
  ],
  [RegistrationStatus.REGISTERED]: [],
  [RegistrationStatus.CANCELLED]: [],
};

export const ALLOWED_ENROLLMENT_TRANSITIONS: Record<EnrollmentStatus, EnrollmentStatus[]> = {
  [EnrollmentStatus.PENDING]: [
    EnrollmentStatus.ACTIVE,
    EnrollmentStatus.DEFERRED,
    EnrollmentStatus.WITHDRAWN,
  ],
  [EnrollmentStatus.ACTIVE]: [
    EnrollmentStatus.SUSPENDED,
    EnrollmentStatus.DEFERRED,
    EnrollmentStatus.PROMOTED,
    EnrollmentStatus.TRANSFERRED,
    EnrollmentStatus.COMPLETED,
    EnrollmentStatus.WITHDRAWN,
  ],
  [EnrollmentStatus.SUSPENDED]: [EnrollmentStatus.ACTIVE, EnrollmentStatus.WITHDRAWN],
  [EnrollmentStatus.DEFERRED]: [EnrollmentStatus.ACTIVE, EnrollmentStatus.WITHDRAWN],
  [EnrollmentStatus.PROMOTED]: [],
  [EnrollmentStatus.TRANSFERRED]: [],
  [EnrollmentStatus.WITHDRAWN]: [EnrollmentStatus.ACTIVE], // Readmission
  [EnrollmentStatus.COMPLETED]: [],
};

export function assertValidAdmissionTransition(from: AdmissionStatus, to: AdmissionStatus): void {
  if (from === to) return;
  const allowed = ALLOWED_ADMISSION_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new BadRequestException(
      `Invalid admission status transition from ${from} to ${to}. Allowed: ${allowed.join(', ') || 'none'}`,
    );
  }
}

export function assertValidRegistrationTransition(
  from: RegistrationStatus,
  to: RegistrationStatus,
): void {
  if (from === to) return;
  const allowed = ALLOWED_REGISTRATION_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new BadRequestException(
      `Invalid registration status transition from ${from} to ${to}. Allowed: ${allowed.join(', ') || 'none'}`,
    );
  }
}

export function assertValidEnrollmentTransition(
  from: EnrollmentStatus,
  to: EnrollmentStatus,
): void {
  if (from === to) return;
  const allowed = ALLOWED_ENROLLMENT_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new BadRequestException(
      `Invalid enrolment status transition from ${from} to ${to}. Allowed: ${allowed.join(', ') || 'none'}`,
    );
  }
}

export async function recordLifecycleTransition(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    entityType: 'ADMISSION' | 'REGISTRATION' | 'ENROLMENT' | 'TRANSFER';
    entityId: string;
    fromStatus: string | null;
    toStatus: string;
    actorUserId?: string | null;
    actorEmail?: string | null;
    reason?: string | null;
    metadata?: Record<string, unknown>;
  },
) {
  return tx.lifecycleStatusHistory.create({
    data: {
      tenantId: input.tenantId,
      entityType: input.entityType,
      entityId: input.entityId,
      fromStatus: input.fromStatus,
      toStatus: input.toStatus,
      actorUserId: input.actorUserId ?? null,
      actorEmail: input.actorEmail ?? null,
      reason: input.reason ?? null,
      metadata: (input.metadata ?? Prisma.JsonNull) as Prisma.InputJsonValue,
    },
  });
}

/**
 * Concurrency-safe sequential reference generator using `student_number_sequences`.
 */
export async function nextScopedSequence(
  tx: Prisma.TransactionClient,
  tenantId: string,
  institutionId: string,
  scopeKey: string,
): Promise<number> {
  const rows = await tx.$queryRaw<Array<{ last_value: number }>>`
    INSERT INTO student_number_sequences (id, tenant_id, institution_id, scope_key, last_value, updated_at)
    VALUES (gen_random_uuid(), ${tenantId}::uuid, ${institutionId}::uuid, ${scopeKey}, 1, NOW())
    ON CONFLICT (tenant_id, institution_id, scope_key)
    DO UPDATE SET last_value = student_number_sequences.last_value + 1, updated_at = NOW()
    RETURNING last_value
  `;
  return Number(rows[0]?.last_value ?? 1);
}
