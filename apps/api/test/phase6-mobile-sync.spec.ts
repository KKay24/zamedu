import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AttendanceStatus, EnrollmentStatus, MembershipStatus, PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCoreCatalog } from '../prisma/seed';
import { AppModule } from '../dist/src/app.module';

describe('ZAMEDU Phase 6 — Mobile Synchronisation, Idempotency, Conflict Detection, Push Tokens & RLS', () => {
  let app: INestApplication;
  let adminPrisma: PrismaClient;
  let appRolePrisma: PrismaClient;

  const runId = Date.now().toString(36);
  const password = 'Phase6Secure#Password2026!';
  const superEmail = `p6.super.${runId}@zamedu.test`;
  const ownerAEmail = `p6.ownera.${runId}@zamedu.test`;
  const parentAEmail = `p6.parenta.${runId}@zamedu.test`;
  const teacherAEmail = `p6.teachera.${runId}@zamedu.test`;
  const student1Email = `p6.student1.${runId}@zamedu.test`;
  const ownerBEmail = `p6.ownerb.${runId}@zamedu.test`;

  let tenantAId: string;
  let instAId: string;
  let campusAId: string;
  let tenantBId: string;

  let tokenOwnerA: string;
  let tokenParentA: string;
  let tokenTeacherA: string;
  let tokenStudent1: string;

  let parentAUserId: string;
  let student1Id: string;
  let student2Id: string;
  let sessionAId: string;

  beforeAll(async () => {
    adminPrisma = new PrismaClient({
      datasources: { db: { url: process.env.DATABASE_URL } },
    });
    appRolePrisma = new PrismaClient({
      datasources: { db: { url: process.env.DATABASE_APP_URL || process.env.DATABASE_URL } },
    });
    await adminPrisma.$connect();
    await appRolePrisma.$connect();
    await seedCoreCatalog(adminPrisma);

    const argon2 = await import('argon2');
    const pwHash = await argon2.hash(password, { type: argon2.argon2id });

    const [superRole, parentRole, teacherRole, studentRole] = await Promise.all([
      adminPrisma.role.findFirstOrThrow({ where: { tenantId: null, code: 'SUPER_ADMIN' } }),
      adminPrisma.role.findFirstOrThrow({ where: { tenantId: null, code: 'PARENT' } }),
      adminPrisma.role.findFirstOrThrow({ where: { tenantId: null, code: 'TEACHER' } }),
      adminPrisma.role.findFirstOrThrow({ where: { tenantId: null, code: 'STUDENT' } }),
    ]);

    const superUser = await adminPrisma.user.create({
      data: {
        email: superEmail,
        passwordHash: pwHash,
        firstName: 'Phase6',
        lastName: 'Super',
        isActive: true,
        emailVerifiedAt: new Date(),
      },
    });
    await adminPrisma.userPlatformRole.create({
      data: { userId: superUser.id, roleId: superRole.id },
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();

    const superToken = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: superEmail, password })
        .expect(200)
    ).body.accessToken;

    const onboardA = await request(app.getHttpServer())
      .post('/api/v1/institutions/onboard')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        tenantMode: 'NEW',
        tenant: { name: `P6 Mobile Alpha ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: {
          name: `P6 Mobile High ${runId}`,
          code: `P6A${runId.slice(-4)}`,
          type: 'SECONDARY',
        },
        campuses: [{ name: 'Main', code: 'MAIN', isPrimary: true }],
        adminUser: {
          createAdmin: true,
          firstName: 'Owner',
          lastName: 'Alpha',
          email: ownerAEmail,
          password,
        },
      })
      .expect(201);

    tenantAId = onboardA.body.tenant.id;
    instAId = onboardA.body.institution.id;
    campusAId = onboardA.body.campuses[0].id;

    const onboardB = await request(app.getHttpServer())
      .post('/api/v1/institutions/onboard')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        tenantMode: 'NEW',
        tenant: { name: `P6 Mobile Beta ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: {
          name: `P6 Beta Academy ${runId}`,
          code: `P6B${runId.slice(-4)}`,
          type: 'PRIMARY',
        },
        campuses: [{ name: 'Main', code: 'MAIN', isPrimary: true }],
        adminUser: {
          createAdmin: true,
          firstName: 'Owner',
          lastName: 'Beta',
          email: ownerBEmail,
          password,
        },
      })
      .expect(201);
    tenantBId = onboardB.body.tenant.id;

    // Academic structure in Tenant A
    const ay = await adminPrisma.academicYear.create({
      data: {
        tenantId: tenantAId,
        institutionId: instAId,
        name: '2026',
        code: 'AY2026',
        startDate: new Date('2026-01-12'),
        endDate: new Date('2026-12-04'),
        isCurrent: true,
      },
    });
    const term = await adminPrisma.term.create({
      data: {
        tenantId: tenantAId,
        institutionId: instAId,
        academicYearId: ay.id,
        name: 'Term 1',
        code: 'T1',
        sequence: 1,
        startDate: new Date('2026-01-12'),
        endDate: new Date('2026-04-10'),
        isCurrent: true,
      },
    });
    const level = await adminPrisma.educationLevel.create({
      data: { tenantId: tenantAId, institutionId: instAId, name: 'Secondary', code: 'SEC', sequence: 1 },
    });
    const grade = await adminPrisma.gradeLevel.create({
      data: {
        tenantId: tenantAId,
        institutionId: instAId,
        educationLevelId: level.id,
        name: 'Grade 10',
        code: 'G10',
        sequence: 1,
      },
    });
    const cls = await adminPrisma.classGroup.create({
      data: {
        tenantId: tenantAId,
        institutionId: instAId,
        campusId: campusAId,
        academicYearId: ay.id,
        gradeLevelId: grade.id,
        name: 'Grade 10A',
        code: 'G10A',
      },
    });
    const subj = await adminPrisma.subject.create({
      data: { tenantId: tenantAId, institutionId: instAId, name: 'Physics', code: 'PHY' },
    });

    // Create Parent, Teacher, Student users + memberships
    const [parentUser, teacherUser, studentUser] = await Promise.all([
      adminPrisma.user.create({
        data: {
          email: parentAEmail,
          passwordHash: pwHash,
          firstName: 'Mary',
          lastName: 'Chanda',
          phone: '+260977100100',
          isActive: true,
        },
      }),
      adminPrisma.user.create({
        data: {
          email: teacherAEmail,
          passwordHash: pwHash,
          firstName: 'Joseph',
          lastName: 'Zulu',
          isActive: true,
        },
      }),
      adminPrisma.user.create({
        data: {
          email: student1Email,
          passwordHash: pwHash,
          firstName: 'Lombe',
          lastName: 'Chanda',
          isActive: true,
        },
      }),
    ]);
    parentAUserId = parentUser.id;

    for (const [u, r] of [
      [parentUser, parentRole],
      [teacherUser, teacherRole],
      [studentUser, studentRole],
    ] as const) {
      const m = await adminPrisma.membership.create({
        data: { tenantId: tenantAId, institutionId: instAId, userId: u.id, status: MembershipStatus.ACTIVE },
      });
      await adminPrisma.membershipRole.create({
        data: { tenantId: tenantAId, membershipId: m.id, roleId: r.id },
      });
    }

    // Staff profile + allocation + attendance session
    const staff = await adminPrisma.staffProfile.create({
      data: {
        tenantId: tenantAId,
        institutionId: instAId,
        campusId: campusAId,
        userId: teacherUser.id,
        employeeNumber: `STF-P6-${runId.slice(-4)}`,
        firstName: 'Joseph',
        lastName: 'Zulu',
        email: teacherAEmail,
      },
    });

    await adminPrisma.classSubject.create({
      data: {
        tenantId: tenantAId,
        institutionId: instAId,
        academicYearId: ay.id,
        classGroupId: cls.id,
        subjectId: subj.id,
        teacherId: staff.id,
      },
    });

    // Two students: student1 linked to parentUser & studentUser; student2 unlinked
    const s1 = await adminPrisma.student.create({
      data: {
        tenantId: tenantAId,
        institutionId: instAId,
        campusId: campusAId,
        userId: studentUser.id,
        admissionNumber: `ADM-P6-01-${runId.slice(-3)}`,
        firstName: 'Lombe',
        lastName: 'Chanda',
      },
    });
    const s2 = await adminPrisma.student.create({
      data: {
        tenantId: tenantAId,
        institutionId: instAId,
        campusId: campusAId,
        admissionNumber: `ADM-P6-02-${runId.slice(-3)}`,
        firstName: 'Bwalya',
        lastName: 'Phiri',
      },
    });
    student1Id = s1.id;
    student2Id = s2.id;

    for (const st of [s1, s2]) {
      await adminPrisma.enrollment.create({
        data: {
          tenantId: tenantAId,
          institutionId: instAId,
          campusId: campusAId,
          studentId: st.id,
          academicYearId: ay.id,
          gradeLevelId: grade.id,
          classGroupId: cls.id,
          status: EnrollmentStatus.ACTIVE,
        },
      });
    }

    const guardian = await adminPrisma.guardian.create({
      data: {
        tenantId: tenantAId,
        institutionId: instAId,
        userId: parentUser.id,
        firstName: 'Mary',
        lastName: 'Chanda',
        email: parentAEmail,
        phone: '+260977100100',
      },
    });
    await adminPrisma.studentGuardian.create({
      data: {
        tenantId: tenantAId,
        studentId: s1.id,
        guardianId: guardian.id,
        relationship: 'MOTHER',
        isPrimary: true,
      },
    });

    const session = await adminPrisma.attendanceSession.create({
      data: {
        tenantId: tenantAId,
        institutionId: instAId,
        campusId: campusAId,
        academicYearId: ay.id,
        termId: term.id,
        classGroupId: cls.id,
        sessionDate: new Date('2026-03-10'),
        sessionType: 'DAILY',
        status: 'OPEN',
        recordedByUserId: teacherUser.id,
      },
    });
    sessionAId = session.id;

    // Login all personas
    const login = async (email: string) =>
      (
        await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .send({ email, password })
          .expect(200)
      ).body.accessToken as string;

    [tokenOwnerA, tokenParentA, tokenTeacherA, tokenStudent1] = await Promise.all([
      login(ownerAEmail),
      login(parentAEmail),
      login(teacherAEmail),
      login(student1Email),
    ]);
  });

  afterAll(async () => {
    await adminPrisma.tenant.deleteMany({ where: { id: { in: [tenantAId, tenantBId].filter(Boolean) } } });
    await adminPrisma.user.deleteMany({
      where: { email: { in: [superEmail, ownerAEmail, parentAEmail, teacherAEmail, student1Email, ownerBEmail] } },
    });
    await app?.close();
    await adminPrisma.$disconnect();
    await appRolePrisma.$disconnect();
  });

  it('registers mobile push tokens, attaches device count on PUSH dispatch, and supports role-scoped offline bootstrap', async () => {
    // Register push token for Parent
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/mobile-sync/push-tokens')
      .set('Authorization', `Bearer ${tokenParentA}`)
      .send({
        deviceId: `ios-parent-${runId}`,
        platform: 'IOS',
        expoPushToken: `ExponentPushToken[test-${runId}]`,
        appVersion: '1.0.0',
      })
      .expect(201);
    expect(regRes.body.expoPushToken).toBe(`ExponentPushToken[test-${runId}]`);
    expect(regRes.body.isActive).toBe(true);

    // Dispatch a PUSH notification from Owner -> Parent and verify registeredDeviceCount metadata
    const dispatchRes = await request(app.getHttpServer())
      .post('/api/v1/notifications/dispatch')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        recipientUserId: parentAUserId,
        channels: ['IN_APP', 'PUSH'],
        title: 'Mobile Fee Alert',
        body: 'Term 1 receipt is ready.',
        category: 'FINANCE',
      })
      .expect(201);

    const pushNotif = dispatchRes.body.find((n: { channel: string }) => n.channel === 'PUSH');
    expect(pushNotif).toBeDefined();
    expect(pushNotif.metadata.registeredDeviceCount).toBe(1);

    // Parent bootstrap returns strictly linked child (student1) and NEVER student2
    const parentBoot = await request(app.getHttpServer())
      .get(`/api/v1/mobile-sync/bootstrap?deviceId=ios-parent-${runId}`)
      .set('Authorization', `Bearer ${tokenParentA}`)
      .expect(200);
    expect(parentBoot.body.persona).toBe('PARENT');
    expect(parentBoot.body.parent.linkedStudents).toHaveLength(1);
    expect(parentBoot.body.parent.linkedStudents[0].studentId).toBe(student1Id);
    expect(parentBoot.body.parent.overviews[student2Id]).toBeUndefined();

    // Teacher bootstrap returns assigned classes, rosters, and sessionRecords map
    const teacherBoot = await request(app.getHttpServer())
      .get(`/api/v1/mobile-sync/bootstrap?deviceId=android-teacher-${runId}`)
      .set('Authorization', `Bearer ${tokenTeacherA}`)
      .expect(200);
    expect(teacherBoot.body.persona).toBe('TEACHER');
    expect(teacherBoot.body.teacher.allocations.length).toBeGreaterThanOrEqual(1);
    expect(teacherBoot.body.teacher.recentSessions.some((s: { id: string }) => s.id === sessionAId)).toBe(true);

    // Student bootstrap returns self-only data
    const studentBoot = await request(app.getHttpServer())
      .get(`/api/v1/mobile-sync/bootstrap?deviceId=android-student-${runId}`)
      .set('Authorization', `Bearer ${tokenStudent1}`)
      .expect(200);
    expect(studentBoot.body.persona).toBe('STUDENT');
    expect(studentBoot.body.student.student.id).toBe(student1Id);

    // Deactivate push token on logout
    const delRes = await request(app.getHttpServer())
      .delete(`/api/v1/mobile-sync/push-tokens/ios-parent-${runId}`)
      .set('Authorization', `Bearer ${tokenParentA}`)
      .expect(200);
    expect(delRes.body.deactivated).toBe(true);
  });

  it('enforces idempotency, detects stale-snapshot conflicts, and rejects prohibited offline settlements & mark publications', async () => {
    const deviceId = `android-teacher-${runId}`;
    const mut1Id = `mut-att-1-${runId}`;

    // 1. First push of offline attendance record -> APPLIED
    const firstPush = await request(app.getHttpServer())
      .post('/api/v1/mobile-sync/push')
      .set('Authorization', `Bearer ${tokenTeacherA}`)
      .send({
        deviceId,
        appVersion: '1.0.0',
        mutations: [
          {
            clientMutationId: mut1Id,
            entityType: 'AttendanceRecord',
            operationType: 'ATTENDANCE_RECORD_UPSERT',
            payload: {
              sessionId: sessionAId,
              studentId: student1Id,
              status: 'PRESENT',
              remarks: 'Synced from offline tablet',
            },
          },
        ],
      })
      .expect(201);

    expect(firstPush.body.appliedCount).toBe(1);
    expect(firstPush.body.results[0].status).toBe('APPLIED');
    const serverRecordId = firstPush.body.results[0].serverEntityId;
    expect(serverRecordId).toBeTruthy();

    // 2. Duplicate replay of exact same clientMutationId -> DUPLICATE_IGNORED (idempotent!)
    const replayPush = await request(app.getHttpServer())
      .post('/api/v1/mobile-sync/push')
      .set('Authorization', `Bearer ${tokenTeacherA}`)
      .send({
        deviceId,
        mutations: [
          {
            clientMutationId: mut1Id,
            entityType: 'AttendanceRecord',
            operationType: 'ATTENDANCE_RECORD_UPSERT',
            payload: {
              sessionId: sessionAId,
              studentId: student1Id,
              status: 'ABSENT',
            },
          },
        ],
      })
      .expect(201);

    expect(replayPush.body.duplicateCount).toBe(1);
    expect(replayPush.body.results[0].status).toBe('DUPLICATE_IGNORED');
    expect(replayPush.body.results[0].serverEntityId).toBe(serverRecordId);

    // Verify DB record was NOT overwritten by duplicate replay
    const dbRecAfterReplay = await adminPrisma.attendanceRecord.findUniqueOrThrow({
      where: { id: serverRecordId },
    });
    expect(dbRecAfterReplay.status).toBe(AttendanceStatus.PRESENT);

    // 3. Conflict detection: simulate stale offline edit (baseUpdatedAt 10 minutes earlier than server updatedAt)
    const staleBase = new Date(dbRecAfterReplay.updatedAt.getTime() - 10 * 60 * 1000).toISOString();
    const conflictPush = await request(app.getHttpServer())
      .post('/api/v1/mobile-sync/push')
      .set('Authorization', `Bearer ${tokenTeacherA}`)
      .send({
        deviceId,
        mutations: [
          {
            clientMutationId: `mut-att-conflict-${runId}`,
            entityType: 'AttendanceRecord',
            operationType: 'ATTENDANCE_RECORD_UPSERT',
            baseUpdatedAt: staleBase,
            payload: {
              sessionId: sessionAId,
              studentId: student1Id,
              status: 'LATE',
              remarks: 'Stale offline edit',
            },
          },
        ],
      })
      .expect(201);

    expect(conflictPush.body.conflictCount).toBe(1);
    expect(conflictPush.body.results[0].status).toBe('CONFLICT');
    expect(conflictPush.body.results[0].conflictSnapshot.serverStatus).toBe('PRESENT');
    expect(conflictPush.body.results[0].conflictSnapshot.clientStatus).toBe('LATE');

    // Confirm server record stayed PRESENT (no silent clobber!)
    const dbRecAfterConflict = await adminPrisma.attendanceRecord.findUniqueOrThrow({
      where: { id: serverRecordId },
    });
    expect(dbRecAfterConflict.status).toBe(AttendanceStatus.PRESENT);

    // 4. Security Policy Guardrail: Reject offline PAYMENT_SETTLEMENT & PUBLISH_MARKS
    const forbiddenPush = await request(app.getHttpServer())
      .post('/api/v1/mobile-sync/push')
      .set('Authorization', `Bearer ${tokenTeacherA}`)
      .send({
        deviceId,
        mutations: [
          {
            clientMutationId: `mut-forbidden-pay-${runId}`,
            entityType: 'Payment',
            operationType: 'PAYMENT_SETTLEMENT',
            payload: { amount: '5000.00', method: 'MTN_MOMO' },
          },
          {
            clientMutationId: `mut-forbidden-marks-${runId}`,
            entityType: 'Assessment',
            operationType: 'PUBLISH_MARKS',
            payload: { assessmentId: '00000000-0000-0000-0000-000000000001' },
          },
        ],
      })
      .expect(201);

    expect(forbiddenPush.body.rejectedCount).toBe(2);
    expect(forbiddenPush.body.results[0].status).toBe('REJECTED_POLICY');
    expect(forbiddenPush.body.results[1].status).toBe('REJECTED_POLICY');

    // Verify security audit log recorded the policy violations
    const policyAudits = await adminPrisma.auditLog.findMany({
      where: { tenantId: tenantAId, action: 'SECURITY.MOBILE_OFFLINE_POLICY_VIOLATION' },
    });
    expect(policyAudits.length).toBeGreaterThanOrEqual(2);

    // 5. Permission Guardrail: Parent cannot push ATTENDANCE_RECORD_UPSERT
    const parentAttPush = await request(app.getHttpServer())
      .post('/api/v1/mobile-sync/push')
      .set('Authorization', `Bearer ${tokenParentA}`)
      .send({
        deviceId: `ios-parent-${runId}`,
        mutations: [
          {
            clientMutationId: `mut-parent-att-${runId}`,
            entityType: 'AttendanceRecord',
            operationType: 'ATTENDANCE_RECORD_UPSERT',
            payload: { sessionId: sessionAId, studentId: student1Id, status: 'PRESENT' },
          },
        ],
      })
      .expect(201);
    expect(parentAttPush.body.rejectedCount).toBe(1);
    expect(parentAttPush.body.results[0].status).toBe('REJECTED_POLICY');
  });

  it('enforces Phase 6 PostgreSQL Row-Level Security under zamedu_app across mobile sync tables', async () => {
    const rlsCounts = await appRolePrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'off', true)`;
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantBId}, true)`;
      const [tokens, mutations, checkpoints] = await Promise.all([
        tx.mobileDeviceToken.count({ where: { tenantId: tenantAId } }),
        tx.mobileSyncMutation.count({ where: { tenantId: tenantAId } }),
        tx.mobileSyncCheckpoint.count({ where: { tenantId: tenantAId } }),
      ]);
      return { tokens, mutations, checkpoints };
    });

    expect(rlsCounts).toEqual({ tokens: 0, mutations: 0, checkpoints: 0 });
  });
});
