import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCoreCatalog } from '../prisma/seed';
import { AppModule } from '../dist/src/app.module';

describe('ZAMEDU Phase 3 — Curriculum, Timetables, Attendance, Grading, PDF Report Cards, Promotion & RLS', () => {
  let app: INestApplication;
  let adminPrisma: PrismaClient;
  let appRolePrisma: PrismaClient;

  const runId = Date.now().toString(36);
  const password = 'Phase3Secure#Password2026!';
  const superAdminEmail = `p3.super.${runId}@zamedu.test`;
  const ownerAEmail = `p3.ownera.${runId}@zamedu.test`;
  const ownerBEmail = `p3.ownerb.${runId}@zamedu.test`;

  let tenantAId: string;
  let instAId: string;
  let campusAId: string;
  let tokenA: string;

  let tenantBId: string;
  let tokenB: string;

  // Tenant A fixtures
  let ay2026Id: string;
  let ay2027Id: string;
  let term1Id: string;
  let grade8Id: string;
  let grade9Id: string;
  let class8Id: string;
  let mathSubjectId: string;
  let engSubjectId: string;
  let student1Id: string;
  let student2Id: string;
  let reportCard1Id: string;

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
    const superRole = await adminPrisma.role.findFirstOrThrow({
      where: { tenantId: null, code: 'SUPER_ADMIN' },
    });
    const superUser = await adminPrisma.user.create({
      data: {
        email: superAdminEmail,
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        firstName: 'Phase3',
        lastName: 'SuperAdmin',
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
        .send({ email: superAdminEmail, password })
        .expect(200)
    ).body.accessToken;

    const onboardA = await request(app.getHttpServer())
      .post('/api/v1/institutions/onboard')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        tenantMode: 'NEW',
        tenant: { name: `P3 Alpha Schools ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: {
          name: `P3 Alpha High ${runId}`,
          code: `P3A${runId.slice(-4)}`,
          type: 'SECONDARY',
        },
        campuses: [{ name: 'Main Campus', code: 'MAIN', isPrimary: true }],
        adminUser: {
          createAdmin: true,
          firstName: 'Alpha',
          lastName: 'Owner',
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
        tenant: { name: `P3 Beta Academy ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: {
          name: `P3 Beta School ${runId}`,
          code: `P3B${runId.slice(-4)}`,
          type: 'PRIMARY',
        },
        campuses: [{ name: 'Beta Main', code: 'MAIN', isPrimary: true }],
        adminUser: {
          createAdmin: true,
          firstName: 'Beta',
          lastName: 'Owner',
          email: ownerBEmail,
          password,
          roleCode: 'INSTITUTION_OWNER',
        },
      })
      .expect(201);

    tenantBId = onboardB.body.tenant.id;

    tokenA = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: ownerAEmail, password })
        .expect(200)
    ).body.accessToken;

    tokenB = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: ownerBEmail, password })
        .expect(200)
    ).body.accessToken;

    // Seed academic structure + 2 enrolled students in Tenant A
    ay2026Id = (
      await request(app.getHttpServer())
        .post('/api/v1/academics/years')
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({
          institutionId: instAId,
          name: '2026 Year',
          code: 'AY26',
          startDate: '2026-01-12',
          endDate: '2026-12-04',
          isCurrent: true,
        })
        .expect(201)
    ).body.id;

    ay2027Id = (
      await request(app.getHttpServer())
        .post('/api/v1/academics/years')
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({
          institutionId: instAId,
          name: '2027 Year',
          code: 'AY27',
          startDate: '2027-01-11',
          endDate: '2027-12-03',
        })
        .expect(201)
    ).body.id;

    term1Id = (
      await request(app.getHttpServer())
        .post(`/api/v1/academics/years/${ay2026Id}/terms`)
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({
          name: 'Term 1',
          code: 'T1',
          sequence: 1,
          startDate: '2026-01-12',
          endDate: '2026-04-10',
          isCurrent: true,
        })
        .expect(201)
    ).body.id;

    const lvlId = (
      await request(app.getHttpServer())
        .post('/api/v1/academics/education-levels')
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ institutionId: instAId, name: 'Secondary', code: 'SEC', sequence: 1 })
        .expect(201)
    ).body.id;

    grade8Id = (
      await request(app.getHttpServer())
        .post('/api/v1/academics/grade-levels')
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ educationLevelId: lvlId, name: 'Grade 8', code: 'G8', sequence: 8 })
        .expect(201)
    ).body.id;

    grade9Id = (
      await request(app.getHttpServer())
        .post('/api/v1/academics/grade-levels')
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ educationLevelId: lvlId, name: 'Grade 9', code: 'G9', sequence: 9 })
        .expect(201)
    ).body.id;

    class8Id = (
      await request(app.getHttpServer())
        .post('/api/v1/academics/classes')
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({
          campusId: campusAId,
          academicYearId: ay2026Id,
          gradeLevelId: grade8Id,
          name: 'Grade 8A',
          code: 'G8A',
        })
        .expect(201)
    ).body.id;

    mathSubjectId = (
      await request(app.getHttpServer())
        .post('/api/v1/academics/subjects')
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ institutionId: instAId, name: 'Mathematics', code: 'MATH', isCore: true })
        .expect(201)
    ).body.id;

    engSubjectId = (
      await request(app.getHttpServer())
        .post('/api/v1/academics/subjects')
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ institutionId: instAId, name: 'English', code: 'ENG', isCore: true })
        .expect(201)
    ).body.id;

    student1Id = (
      await request(app.getHttpServer())
        .post('/api/v1/students')
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ institutionId: instAId, campusId: campusAId, firstName: 'Chileshe', lastName: 'Mwape' })
        .expect(201)
    ).body.id;

    student2Id = (
      await request(app.getHttpServer())
        .post('/api/v1/students')
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ institutionId: instAId, campusId: campusAId, firstName: 'Daka', lastName: 'Phiri' })
        .expect(201)
    ).body.id;

    for (const sid of [student1Id, student2Id]) {
      await request(app.getHttpServer())
        .post(`/api/v1/students/${sid}/enrollments`)
        .set('Authorization', `Bearer ${tokenA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({
          academicYearId: ay2026Id,
          campusId: campusAId,
          gradeLevelId: grade8Id,
          classGroupId: class8Id,
        })
        .expect(201);
    }
  });

  afterAll(async () => {
    await adminPrisma.tenant.deleteMany({
      where: { id: { in: [tenantAId, tenantBId].filter(Boolean) } },
    });
    await adminPrisma.user.deleteMany({
      where: { email: { in: [superAdminEmail, ownerAEmail, ownerBEmail] } },
    });
    await app?.close();
    await appRolePrisma?.$disconnect();
    await adminPrisma?.$disconnect();
  });

  it('manages curricula, programmes, teacher allocations, and detects timetable double-booking conflicts', async () => {
    const currRes = await request(app.getHttpServer())
      .post('/api/v1/curriculum')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ institutionId: instAId, name: 'STEM Secondary', code: 'STEM-26' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/curriculum/${currRes.body.id}/versions`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ versionLabel: 'v1.0', learningAreas: ['Algebra', 'Physics'] })
      .expect(201);

    const progRes = await request(app.getHttpServer())
      .post('/api/v1/curriculum/programs')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ institutionId: instAId, name: 'ICT Foundation', code: 'ICT-F', awardLevel: 'Certificate', durationYears: 1 })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/curriculum/programs/${progRes.body.id}/courses`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ name: 'Programming Basics', code: 'CS101', creditValue: 3 })
      .expect(201);

    const staffRes = await request(app.getHttpServer())
      .post('/api/v1/timetables/staff')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        employeeNumber: 'EMP-100',
        firstName: 'Lombe',
        lastName: 'Chanda',
        staffType: 'TEACHER',
      })
      .expect(201);

    const allocMath = await request(app.getHttpServer())
      .post('/api/v1/timetables/allocations')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        academicYearId: ay2026Id,
        classGroupId: class8Id,
        subjectId: mathSubjectId,
        teacherId: staffRes.body.id,
        periodsPerWeek: 5,
      })
      .expect(201);

    const allocEng = await request(app.getHttpServer())
      .post('/api/v1/timetables/allocations')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        academicYearId: ay2026Id,
        classGroupId: class8Id,
        subjectId: engSubjectId,
        teacherId: staffRes.body.id,
        periodsPerWeek: 4,
      })
      .expect(201);

    // Book Monday 08:00-08:45 for Math -> succeeds
    await request(app.getHttpServer())
      .post('/api/v1/timetables/slots')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        classSubjectId: allocMath.body.id,
        dayOfWeek: 'MONDAY',
        startTime: '08:00',
        endTime: '08:45',
        room: 'Room 12',
      })
      .expect(201);

    // Overlapping Monday 08:15-09:00 for same teacher/class -> MUST fail with 409 Conflict!
    await request(app.getHttpServer())
      .post('/api/v1/timetables/slots')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        classSubjectId: allocEng.body.id,
        dayOfWeek: 'MONDAY',
        startTime: '08:15',
        endTime: '09:00',
        room: 'Room 14',
      })
      .expect(409);
  });

  it('records bulk attendance, computes summary rates, and executes correction approval workflow', async () => {
    const sessRes = await request(app.getHttpServer())
      .post('/api/v1/attendance/sessions')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        campusId: campusAId,
        academicYearId: ay2026Id,
        termId: term1Id,
        classGroupId: class8Id,
        sessionDate: '2026-02-10',
        sessionType: 'DAILY',
      })
      .expect(201);

    const bulkRes = await request(app.getHttpServer())
      .post(`/api/v1/attendance/sessions/${sessRes.body.id}/records/bulk`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        records: [
          { studentId: student1Id, status: 'PRESENT' },
          { studentId: student2Id, status: 'ABSENT', remarks: 'Unwell' },
        ],
      })
      .expect(201);

    expect(bulkRes.body.records).toHaveLength(2);
    const absentRec = bulkRes.body.records.find((r: any) => r.studentId === student2Id);

    // Summary shows 50% attendance rate
    const summary1 = await request(app.getHttpServer())
      .get(`/api/v1/attendance/reports/summary?classGroupId=${class8Id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(summary1.body.attendanceRate).toBe(50);

    // Request correction to EXCUSED and approve it
    await request(app.getHttpServer())
      .post(`/api/v1/attendance/records/${absentRec.id}/request-correction`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ requestedStatus: 'EXCUSED', reason: 'Doctor note submitted' })
      .expect(201);

    const approved = await request(app.getHttpServer())
      .patch(`/api/v1/attendance/records/${absentRec.id}/approve-correction`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ approve: true })
      .expect(200);
    expect(approved.body.status).toBe('EXCUSED');
    expect(approved.body.correctionStatus).toBe('APPROVED');
  });

  it('validates maxScore ceilings, calculates weighted grades, locks published results, generates PDF report cards, and promotes students', async () => {
    // 1) Create configurable grading scale
    const scaleRes = await request(app.getHttpServer())
      .post('/api/v1/assessments/grading-scales')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        name: 'Custom Institutional Scale',
        code: 'CIS-100',
        isDefault: true,
        bands: [
          { grade: 'A+', minScore: 90, maxScore: 100, gradePoint: 4.0, remark: 'Distinction' },
          { grade: 'B', minScore: 70, maxScore: 89.99, gradePoint: 3.0, remark: 'Merit' },
          { grade: 'C', minScore: 50, maxScore: 69.99, gradePoint: 2.0, remark: 'Pass' },
          { grade: 'F', minScore: 0, maxScore: 49.99, gradePoint: 0.0, remark: 'Fail', isPassing: false },
        ],
      })
      .expect(201);

    // 2) Create Math Assessment (CA max 30 weight 30% + Exam max 70 weight 70%)
    const examRes = await request(app.getHttpServer())
      .post('/api/v1/assessments')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        academicYearId: ay2026Id,
        termId: term1Id,
        classGroupId: class8Id,
        subjectId: mathSubjectId,
        gradingScaleId: scaleRes.body.id,
        name: 'Term 1 Mathematics',
        components: [
          { name: 'Continuous Assessment', category: 'CA', maxScore: 30, weight: 30 },
          { name: 'Final Exam', category: 'EXAM', maxScore: 70, weight: 70 },
        ],
      })
      .expect(201);

    const compCa = examRes.body.components[0];
    const compFinal = examRes.body.components[1];

    // 3) Reject mark exceeding maxScore (35 > 30 -> 400 Bad Request)
    await request(app.getHttpServer())
      .post(`/api/v1/assessments/${examRes.body.id}/marks`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        entries: [{ studentId: student1Id, componentScores: { [compCa.id]: 35, [compFinal.id]: 60 } }],
      })
      .expect(400);

    // 4) Submit valid marks: Student 1 = 27/30 + 63/70 = 90.00% (A+), Student 2 = 21/30 + 49/70 = 70.00% (B)
    const marksRes = await request(app.getHttpServer())
      .post(`/api/v1/assessments/${examRes.body.id}/marks`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        entries: [
          {
            studentId: student1Id,
            componentScores: { [compCa.id]: 27, [compFinal.id]: 63 },
            teacherComment: 'Outstanding performance',
          },
          {
            studentId: student2Id,
            componentScores: { [compCa.id]: 21, [compFinal.id]: 49 },
            teacherComment: 'Good merit result',
          },
        ],
      })
      .expect(201);

    const res1 = marksRes.body.results.find((r: any) => r.studentId === student1Id);
    const res2 = marksRes.body.results.find((r: any) => r.studentId === student2Id);
    expect(Number(res1.percentage)).toBe(90);
    expect(res1.grade).toBe('A+');
    expect(Number(res2.percentage)).toBe(70);
    expect(res2.grade).toBe('B');

    // 5) Verify -> Approve -> Publish (preserving gradingScaleSnapshot!)
    await request(app.getHttpServer())
      .patch(`/api/v1/assessments/${examRes.body.id}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ status: 'VERIFIED' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/assessments/${examRes.body.id}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ status: 'APPROVED' })
      .expect(200);

    const pubRes = await request(app.getHttpServer())
      .patch(`/api/v1/assessments/${examRes.body.id}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ status: 'PUBLISHED' })
      .expect(200);

    expect(pubRes.body.status).toBe('PUBLISHED');
    expect(pubRes.body.gradingScaleSnapshot).toBeTruthy();

    // Mutating marks on PUBLISHED assessment MUST be rejected (403 Forbidden)
    await request(app.getHttpServer())
      .post(`/api/v1/assessments/${examRes.body.id}/marks`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        entries: [{ studentId: student1Id, componentScores: { [compCa.id]: 10, [compFinal.id]: 10 } }],
      })
      .expect(403);

    // 6) Generate Report Cards & check Class Rank
    const rcRes = await request(app.getHttpServer())
      .post('/api/v1/report-cards/generate')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ academicYearId: ay2026Id, termId: term1Id, classGroupId: class8Id })
      .expect(201);

    expect(rcRes.body).toHaveLength(2);
    const card1 = rcRes.body.find((c: any) => c.studentId === student1Id);
    const card2 = rcRes.body.find((c: any) => c.studentId === student2Id);
    expect(card1.classRank).toBe(1);
    expect(card2.classRank).toBe(2);
    reportCard1Id = card1.id;

    // 7) Download real PDF report card and assert valid PDF magic header (%PDF-)
    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/report-cards/${reportCard1Id}/pdf`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .buffer(true)
      .expect(200);

    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    // 8) Promote Student 1 from 2026 (Grade 8) -> 2027 (Grade 9)
    const promoRes = await request(app.getHttpServer())
      .post('/api/v1/report-cards/promote')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        sourceAcademicYearId: ay2026Id,
        targetAcademicYearId: ay2027Id,
        targetCampusId: campusAId,
        targetGradeLevelId: grade9Id,
        studentIds: [student1Id],
      })
      .expect(201);

    expect(promoRes.body.promotedCount).toBe(1);
    const st1After = await request(app.getHttpServer())
      .get(`/api/v1/students/${student1Id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(st1After.body.enrollments.some((e: any) => e.academicYear.id === ay2027Id && e.status === 'ACTIVE')).toBe(true);
    expect(st1After.body.enrollments.some((e: any) => e.academicYear.id === ay2026Id && e.status === 'PROMOTED')).toBe(true);
  });

  it('enforces Phase 3 cross-tenant isolation via API and direct PostgreSQL RLS under zamedu_app', async () => {
    // Tenant B CANNOT download Tenant A's PDF report card -> 404
    await request(app.getHttpServer())
      .get(`/api/v1/report-cards/${reportCard1Id}/pdf`)
      .set('Authorization', `Bearer ${tokenB}`)
      .set('X-Tenant-Id', tenantBId)
      .expect(404);

    // Direct PostgreSQL RLS check under zamedu_app pinned to Tenant B returns 0 rows across all Phase 3 tables
    const counts = await appRolePrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'off', true)`;
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantBId}, true)`;
      const [curricula, staff, slots, sessions, assessments, results, reportCards] =
        await Promise.all([
          tx.curriculum.count(),
          tx.staffProfile.count(),
          tx.timetableSlot.count(),
          tx.attendanceSession.count(),
          tx.assessment.count(),
          tx.assessmentResult.count(),
          tx.reportCard.count(),
        ]);
      return { curricula, staff, slots, sessions, assessments, results, reportCards };
    });

    expect(counts).toEqual({
      curricula: 0,
      staff: 0,
      slots: 0,
      sessions: 0,
      assessments: 0,
      results: 0,
      reportCards: 0,
    });
  });
});
