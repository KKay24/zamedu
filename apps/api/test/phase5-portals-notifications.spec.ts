import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AssessmentStatus, EnrollmentStatus, MembershipStatus, PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCoreCatalog } from '../prisma/seed';
import { AppModule } from '../dist/src/app.module';

describe('ZAMEDU Phase 5 — Parent, Teacher & Student Portals, Guardian Enforcement, Notifications & RLS', () => {
  let app: INestApplication;
  let adminPrisma: PrismaClient;
  let appRolePrisma: PrismaClient;

  const runId = Date.now().toString(36);
  const password = 'Phase5Secure#Password2026!';
  const superEmail = `p5.super.${runId}@zamedu.test`;
  const ownerAEmail = `p5.ownera.${runId}@zamedu.test`;
  const parentAEmail = `p5.parenta.${runId}@zamedu.test`;
  const teacherAEmail = `p5.teachera.${runId}@zamedu.test`;
  const student1Email = `p5.student1.${runId}@zamedu.test`;
  const ownerBEmail = `p5.ownerb.${runId}@zamedu.test`;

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
  let rc1Id: string;
  let rc2Id: string;
  let pay1Id: string;
  let pay2Id: string;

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
        firstName: 'Phase5',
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
        tenant: { name: `P5 Alpha Schools ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: { name: `P5 Alpha High ${runId}`, code: `P5A${runId.slice(-4)}`, type: 'SECONDARY' },
        campuses: [{ name: 'Main', code: 'MAIN', isPrimary: true }],
        adminUser: {
          createAdmin: true,
          firstName: 'Owner',
          lastName: 'Alpha',
          email: ownerAEmail,
          password,
          roleCode: 'INSTITUTION_OWNER',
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
        tenant: { name: `P5 Beta School ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: { name: `P5 Beta Primary ${runId}`, code: `P5B${runId.slice(-4)}`, type: 'PRIMARY' },
        campuses: [{ name: 'Main', code: 'MAIN', isPrimary: true }],
        adminUser: {
          createAdmin: true,
          firstName: 'Owner',
          lastName: 'Beta',
          email: ownerBEmail,
          password,
          roleCode: 'INSTITUTION_OWNER',
        },
      })
      .expect(201);
    tenantBId = onboardB.body.tenant.id;

    // Create Parent, Teacher, and Student users in Tenant A
    const [parentUser, teacherUser, studentUser] = await Promise.all([
      adminPrisma.user.create({
        data: { email: parentAEmail, passwordHash: pwHash, firstName: 'Grace', lastName: 'Parent', phone: '+260977111000', isActive: true },
      }),
      adminPrisma.user.create({
        data: { email: teacherAEmail, passwordHash: pwHash, firstName: 'Kelvin', lastName: 'Teacher', phone: '+260977222000', isActive: true },
      }),
      adminPrisma.user.create({
        data: { email: student1Email, passwordHash: pwHash, firstName: 'Natasha', lastName: 'Learner', isActive: true },
      }),
    ]);
    parentAUserId = parentUser.id;

    for (const [u, r] of [
      [parentUser, parentRole],
      [teacherUser, teacherRole],
      [studentUser, studentRole],
    ] as const) {
      const m = await adminPrisma.membership.create({
        data: { userId: u.id, tenantId: tenantAId, institutionId: instAId, status: MembershipStatus.ACTIVE },
      });
      await adminPrisma.membershipRole.create({
        data: { tenantId: tenantAId, membershipId: m.id, roleId: r.id },
      });
    }

    // Create academic year, term, level, grade, class, subject, staff, allocation, timetable, 2 students, report cards, and payments
    const ay = await adminPrisma.academicYear.create({
      data: { tenantId: tenantAId, institutionId: instAId, name: '2026', code: 'AY26', startDate: new Date('2026-01-10'), endDate: new Date('2026-12-05'), isCurrent: true },
    });
    const term = await adminPrisma.term.create({
      data: { tenantId: tenantAId, institutionId: instAId, academicYearId: ay.id, name: 'Term 1', code: 'T1', sequence: 1, startDate: new Date('2026-01-10'), endDate: new Date('2026-04-10'), isCurrent: true },
    });
    const lvl = await adminPrisma.educationLevel.create({
      data: { tenantId: tenantAId, institutionId: instAId, name: 'Secondary', code: 'SEC', sequence: 1 },
    });
    const grade = await adminPrisma.gradeLevel.create({
      data: { tenantId: tenantAId, institutionId: instAId, educationLevelId: lvl.id, name: 'Grade 8', code: 'G8', sequence: 8 },
    });
    const cg = await adminPrisma.classGroup.create({
      data: { tenantId: tenantAId, institutionId: instAId, campusId: campusAId, academicYearId: ay.id, gradeLevelId: grade.id, name: 'Grade 8A', code: 'G8A' },
    });
    const subj = await adminPrisma.subject.create({
      data: { tenantId: tenantAId, institutionId: instAId, name: 'Mathematics', code: 'MATH', isCore: true },
    });
    const staff = await adminPrisma.staffProfile.create({
      data: { tenantId: tenantAId, institutionId: instAId, campusId: campusAId, userId: teacherUser.id, employeeNumber: 'T-001', firstName: 'Kelvin', lastName: 'Teacher' },
    });
    const cs = await adminPrisma.classSubject.create({
      data: { tenantId: tenantAId, institutionId: instAId, academicYearId: ay.id, classGroupId: cg.id, subjectId: subj.id, teacherId: staff.id, periodsPerWeek: 5 },
    });
    await adminPrisma.timetableSlot.create({
      data: { tenantId: tenantAId, classSubjectId: cs.id, dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '08:45', room: 'R101' },
    });

    const st1 = await adminPrisma.student.create({
      data: { tenantId: tenantAId, institutionId: instAId, campusId: campusAId, userId: studentUser.id, admissionNumber: 'S-001', firstName: 'Natasha', lastName: 'Learner' },
    });
    const st2 = await adminPrisma.student.create({
      data: { tenantId: tenantAId, institutionId: instAId, campusId: campusAId, admissionNumber: 'S-002', firstName: 'Unlinked', lastName: 'OtherChild' },
    });
    student1Id = st1.id;
    student2Id = st2.id;

    for (const st of [st1, st2]) {
      await adminPrisma.enrollment.create({
        data: { tenantId: tenantAId, institutionId: instAId, studentId: st.id, academicYearId: ay.id, campusId: campusAId, gradeLevelId: grade.id, classGroupId: cg.id, status: EnrollmentStatus.ACTIVE },
      });
    }

    // Link Parent A strictly to Student 1 ONLY (NOT Student 2!)
    const g1 = await adminPrisma.guardian.create({
      data: { tenantId: tenantAId, institutionId: instAId, userId: parentUser.id, firstName: 'Grace', lastName: 'Parent', phone: '+260977111000' },
    });
    await adminPrisma.studentGuardian.create({
      data: { tenantId: tenantAId, studentId: st1.id, guardianId: g1.id, relationship: 'Mother', isPrimary: true },
    });

    const scale = await adminPrisma.gradingScale.create({
      data: { tenantId: tenantAId, institutionId: instAId, name: 'Std', code: 'STD', bands: { create: [{ grade: 'A', minScore: '80.00', maxScore: '100.00', remark: 'Excellent' }] } },
    });
    const exam = await adminPrisma.assessment.create({
      data: { tenantId: tenantAId, institutionId: instAId, academicYearId: ay.id, termId: term.id, classGroupId: cg.id, subjectId: subj.id, gradingScaleId: scale.id, name: 'Term 1 Math', status: AssessmentStatus.PUBLISHED, publishedAt: new Date() },
    });
    await adminPrisma.assessmentResult.createMany({
      data: [
        { tenantId: tenantAId, assessmentId: exam.id, studentId: st1.id, componentScores: {}, weightedTotal: '88.00', percentage: '88.00', grade: 'A', remark: 'Excellent' },
        { tenantId: tenantAId, assessmentId: exam.id, studentId: st2.id, componentScores: {}, weightedTotal: '72.00', percentage: '72.00', grade: 'B', remark: 'Good' },
      ],
    });

    const rc1 = await adminPrisma.reportCard.create({
      data: { tenantId: tenantAId, institutionId: instAId, studentId: st1.id, academicYearId: ay.id, termId: term.id, classGroupId: cg.id, overallAverage: '88.00', overallGrade: 'A', classRank: 1, totalStudents: 2, subjectsSnapshot: [{ subjectCode: 'MATH', subjectName: 'Mathematics', percentage: 88, grade: 'A', remark: 'Excellent' }] },
    });
    const rc2 = await adminPrisma.reportCard.create({
      data: { tenantId: tenantAId, institutionId: instAId, studentId: st2.id, academicYearId: ay.id, termId: term.id, classGroupId: cg.id, overallAverage: '72.00', overallGrade: 'B', classRank: 2, totalStudents: 2, subjectsSnapshot: [{ subjectCode: 'MATH', subjectName: 'Mathematics', percentage: 72, grade: 'B', remark: 'Good' }] },
    });
    rc1Id = rc1.id;
    rc2Id = rc2.id;

    const p1 = await adminPrisma.payment.create({
      data: { tenantId: tenantAId, institutionId: instAId, studentId: st1.id, receiptNumber: 'RCP-P5-1', currency: 'ZMW', amount: '5000.00', allocatedAmount: '5000.00', unallocatedAmount: '0.00', method: 'CASH', providerName: 'Cash', settlementStatus: 'SETTLED' },
    });
    const p2 = await adminPrisma.payment.create({
      data: { tenantId: tenantAId, institutionId: instAId, studentId: st2.id, receiptNumber: 'RCP-P5-2', currency: 'ZMW', amount: '3000.00', allocatedAmount: '3000.00', unallocatedAmount: '0.00', method: 'CASH', providerName: 'Cash', settlementStatus: 'SETTLED' },
    });
    pay1Id = p1.id;
    pay2Id = p2.id;

    // Sign in all actors
    tokenOwnerA = (await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: ownerAEmail, password }).expect(200)).body.accessToken;
    tokenParentA = (await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: parentAEmail, password }).expect(200)).body.accessToken;
    tokenTeacherA = (await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: teacherAEmail, password }).expect(200)).body.accessToken;
    tokenStudent1 = (await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: student1Email, password }).expect(200)).body.accessToken;
  });

  afterAll(async () => {
    await adminPrisma.tenant.deleteMany({ where: { id: { in: [tenantAId, tenantBId].filter(Boolean) } } });
    await adminPrisma.user.deleteMany({
      where: { email: { in: [superEmail, ownerAEmail, parentAEmail, teacherAEmail, student1Email, ownerBEmail] } },
    });
    await app?.close();
    await appRolePrisma?.$disconnect();
    await adminPrisma?.$disconnect();
  });

  it('enforces strict guardian-to-student relationship permissions on every Parent Portal endpoint and PDF download', async () => {
    // 1) Parent A sees ONLY linked Student 1
    const linked = await request(app.getHttpServer())
      .get('/api/v1/portals/parent/students')
      .set('Authorization', `Bearer ${tokenParentA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(linked.body).toHaveLength(1);
    expect(linked.body[0].studentId).toBe(student1Id);

    // 2) Parent A accesses Student 1 overview, Report Card PDF, Receipt PDF & sends message -> ALL succeed
    const overview1 = await request(app.getHttpServer())
      .get(`/api/v1/portals/parent/students/${student1Id}/overview`)
      .set('Authorization', `Bearer ${tokenParentA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(overview1.body.publishedResults).toHaveLength(1);
    expect(overview1.body.payments).toHaveLength(1);

    const rcPdf = await request(app.getHttpServer())
      .get(`/api/v1/portals/parent/students/${student1Id}/report-cards/${rc1Id}/pdf`)
      .set('Authorization', `Bearer ${tokenParentA}`)
      .set('X-Tenant-Id', tenantAId)
      .buffer(true)
      .expect(200);
    expect(rcPdf.body.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    const rcpPdf = await request(app.getHttpServer())
      .get(`/api/v1/portals/parent/students/${student1Id}/payments/${pay1Id}/receipt/pdf`)
      .set('Authorization', `Bearer ${tokenParentA}`)
      .set('X-Tenant-Id', tenantAId)
      .buffer(true)
      .expect(200);
    expect(rcpPdf.body.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    await request(app.getHttpServer())
      .post('/api/v1/portals/parent/messages')
      .set('Authorization', `Bearer ${tokenParentA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ studentId: student1Id, subject: 'Consultation', body: 'Can we meet on Friday?' })
      .expect(201);

    // 3) Parent A attempting to access UNLINKED Student 2 (same school!) MUST be blocked (403 Forbidden)!
    await request(app.getHttpServer())
      .get(`/api/v1/portals/parent/students/${student2Id}/overview`)
      .set('Authorization', `Bearer ${tokenParentA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(403);

    // Attempting to fetch Student 2's report card under Student 1's URL MUST ALSO fail (403)!
    await request(app.getHttpServer())
      .get(`/api/v1/portals/parent/students/${student1Id}/report-cards/${rc2Id}/pdf`)
      .set('Authorization', `Bearer ${tokenParentA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(403);

    // Attempting to fetch Student 2's receipt PDF MUST fail (403)!
    await request(app.getHttpServer())
      .get(`/api/v1/portals/parent/students/${student1Id}/payments/${pay2Id}/receipt/pdf`)
      .set('Authorization', `Bearer ${tokenParentA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(403);

    // Security audit log must record the blocked guardian attempt
    const secLogs = await adminPrisma.auditLog.findMany({
      where: { tenantId: tenantAId, action: 'SECURITY.UNLINKED_GUARDIAN_ACCESS_BLOCKED' },
    });
    expect(secLogs.length).toBeGreaterThanOrEqual(1);
  });

  it('serves Teacher Portal allocations/rosters/timetables and enforces Student Portal self-only access', async () => {
    const teacherRes = await request(app.getHttpServer())
      .get('/api/v1/portals/teacher/overview')
      .set('Authorization', `Bearer ${tokenTeacherA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(teacherRes.body.allocations).toHaveLength(1);
    expect(teacherRes.body.timetableSlots).toHaveLength(1);
    expect(teacherRes.body.assignedStudents[0].students).toHaveLength(2);

    const studentRes = await request(app.getHttpServer())
      .get('/api/v1/portals/student/overview')
      .set('Authorization', `Bearer ${tokenStudent1}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(studentRes.body.student.id).toBe(student1Id);
    expect(studentRes.body.timetableSlots).toHaveLength(1);
    expect(studentRes.body.publishedResults).toHaveLength(1);

    // Student 1 downloads own report card PDF -> 200 %PDF-
    const ownPdf = await request(app.getHttpServer())
      .get(`/api/v1/portals/student/report-cards/${rc1Id}/pdf`)
      .set('Authorization', `Bearer ${tokenStudent1}`)
      .set('X-Tenant-Id', tenantAId)
      .buffer(true)
      .expect(200);
    expect(ownPdf.body.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    // Student 1 attempting to download Student 2's report card PDF -> 403 Forbidden!
    await request(app.getHttpServer())
      .get(`/api/v1/portals/student/report-cards/${rc2Id}/pdf`)
      .set('Authorization', `Bearer ${tokenStudent1}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(403);
  });

  it('dispatches multi-channel notifications via adapters, fans out announcements to inbox, and enforces Phase 5 PostgreSQL RLS', async () => {
    // 1) Dispatch across IN_APP, EMAIL, SMS, PUSH adapters
    const dispatched = await request(app.getHttpServer())
      .post('/api/v1/notifications/dispatch')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        recipientUserId: parentAUserId,
        channels: ['IN_APP', 'EMAIL', 'SMS', 'PUSH'],
        title: 'Fee Receipt Confirmed',
        body: 'Your school fees payment was settled.',
        category: 'FINANCE',
      })
      .expect(201);
    expect(dispatched.body).toHaveLength(4);
    expect(dispatched.body.every((n: any) => n.status === 'SENT')).toBe(true);

    // 2) Publish PARENTS announcement -> auto-fans out IN_APP notification to Parent A
    await request(app.getHttpServer())
      .post('/api/v1/notifications/announcements')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        audience: 'PARENTS',
        title: 'Sports Day Notice',
        body: 'Annual inter-house athletics starts at 08:00.',
        isPinned: true,
        notifyAudience: true,
      })
      .expect(201);

    const inboxBefore = await request(app.getHttpServer())
      .get('/api/v1/notifications/inbox')
      .set('Authorization', `Bearer ${tokenParentA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(inboxBefore.body.unreadCount).toBeGreaterThanOrEqual(2);

    await request(app.getHttpServer())
      .post('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${tokenParentA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(201);

    const inboxAfter = await request(app.getHttpServer())
      .get('/api/v1/notifications/inbox')
      .set('Authorization', `Bearer ${tokenParentA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(inboxAfter.body.unreadCount).toBe(0);

    // 3) Phase 5 PostgreSQL RLS under zamedu_app pinned to Tenant B sees ZERO Tenant A notifications/announcements/messages
    const rlsCounts = await appRolePrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'off', true)`;
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantBId}, true)`;
      const [notifications, announcements, portalMessages] = await Promise.all([
        tx.notification.count(),
        tx.announcement.count(),
        tx.portalMessage.count(),
      ]);
      return { notifications, announcements, portalMessages };
    });
    expect(rlsCounts).toEqual({ notifications: 0, announcements: 0, portalMessages: 0 });
  });
});
