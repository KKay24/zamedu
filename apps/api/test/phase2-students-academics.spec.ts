import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCoreCatalog } from '../prisma/seed';
import { AppModule } from '../dist/src/app.module';

describe('ZAMEDU Phase 2 — Students, Guardians, Admissions, Academics & RLS Isolation', () => {
  let app: INestApplication;
  let adminPrisma: PrismaClient;
  let appRolePrisma: PrismaClient;

  const runId = Date.now().toString(36);
  const password = 'Phase2Secure#Password2026!';
  const superAdminEmail = `p2.super.${runId}@zamedu.test`;
  const ownerAEmail = `p2.ownera.${runId}@zamedu.test`;
  const teacherAEmail = `p2.teachera.${runId}@zamedu.test`;
  const ownerBEmail = `p2.ownerb.${runId}@zamedu.test`;

  let tenantAId: string;
  let instAId: string;
  let campusAId: string;
  let tokenOwnerA: string;
  let tokenTeacherA: string;

  let tenantBId: string;
  let instBId: string;
  let tokenOwnerB: string;

  // Created Phase 2 academic artifacts in Tenant A
  let academicYearId: string;
  let gradeLevelId: string;
  let classGroupId: string;
  let streamId: string;
  let registeredStudentId: string;
  let guardianAId: string;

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
        firstName: 'Phase2',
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

    const superLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: superAdminEmail, password })
      .expect(200);
    const superToken = superLogin.body.accessToken;

    // Onboard Tenant A
    const onboardA = await request(app.getHttpServer())
      .post('/api/v1/institutions/onboard')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        tenantMode: 'NEW',
        tenant: { name: `P2 Alpha Schools ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: {
          name: `P2 Alpha Academy ${runId}`,
          code: `P2A${runId.slice(-4)}`,
          type: 'COMBINED_SCHOOL',
        },
        campuses: [{ name: 'Alpha Main', code: 'MAIN', isPrimary: true }],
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

    // Create a TEACHER user in Tenant A (has student.read, lacks student.medical.read)
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superToken}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        email: teacherAEmail,
        firstName: 'Teacher',
        lastName: 'Alpha',
        password,
        institutionId: instAId,
        roleCodes: ['TEACHER'],
      })
      .expect(201);

    // Onboard Tenant B
    const onboardB = await request(app.getHttpServer())
      .post('/api/v1/institutions/onboard')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        tenantMode: 'NEW',
        tenant: { name: `P2 Beta College ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: {
          name: `P2 Beta College ${runId}`,
          code: `P2B${runId.slice(-4)}`,
          type: 'COLLEGE',
        },
        campuses: [{ name: 'Beta Campus', code: 'BETA', isPrimary: true }],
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
    instBId = onboardB.body.institution.id;

    tokenOwnerA = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: ownerAEmail, password })
        .expect(200)
    ).body.accessToken;

    tokenTeacherA = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: teacherAEmail, password })
        .expect(200)
    ).body.accessToken;

    tokenOwnerB = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: ownerBEmail, password })
        .expect(200)
    ).body.accessToken;
  });

  afterAll(async () => {
    await adminPrisma.tenant.deleteMany({
      where: { id: { in: [tenantAId, tenantBId].filter(Boolean) } },
    });
    await adminPrisma.user.deleteMany({
      where: {
        email: { in: [superAdminEmail, ownerAEmail, teacherAEmail, ownerBEmail] },
      },
    });
    await app?.close();
    await appRolePrisma?.$disconnect();
    await adminPrisma?.$disconnect();
  });

  it('configures custom academic years, terms, education levels, grade levels, classes, streams, and subjects', async () => {
    const ayRes = await request(app.getHttpServer())
      .post('/api/v1/academics/years')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        name: '2026 Academic Year',
        code: 'AY2026',
        startDate: '2026-01-12',
        endDate: '2026-12-04',
        isCurrent: true,
      })
      .expect(201);
    academicYearId = ayRes.body.id;

    await request(app.getHttpServer())
      .post(`/api/v1/academics/years/${academicYearId}/terms`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        name: 'Term 1',
        code: 'T1',
        sequence: 1,
        startDate: '2026-01-12',
        endDate: '2026-04-10',
        isCurrent: true,
      })
      .expect(201);

    const lvlRes = await request(app.getHttpServer())
      .post('/api/v1/academics/education-levels')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        name: 'Junior Secondary',
        code: 'JSEC',
        sequence: 1,
      })
      .expect(201);

    const gradeRes = await request(app.getHttpServer())
      .post('/api/v1/academics/grade-levels')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        educationLevelId: lvlRes.body.id,
        name: 'Grade 8',
        code: 'G8',
        sequence: 8,
      })
      .expect(201);
    gradeLevelId = gradeRes.body.id;

    const classRes = await request(app.getHttpServer())
      .post('/api/v1/academics/classes')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        campusId: campusAId,
        academicYearId,
        gradeLevelId,
        name: 'Grade 8 (2026)',
        code: 'G8-26',
        capacity: 60,
      })
      .expect(201);
    classGroupId = classRes.body.id;

    const streamRes = await request(app.getHttpServer())
      .post(`/api/v1/academics/classes/${classGroupId}/streams`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ name: '8 North', code: '8N', capacity: 30 })
      .expect(201);
    streamId = streamRes.body.id;

    const subjRes = await request(app.getHttpServer())
      .post('/api/v1/academics/subjects')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        educationLevelId: lvlRes.body.id,
        name: 'Mathematics',
        code: 'MATH',
        department: 'Sciences',
        isCore: true,
      })
      .expect(201);

    expect(subjRes.body.code).toBe('MATH');
  });

  it('registers students, enforces medical data permissions, links guardians, enrols, imports CSV, and handles transfers', async () => {
    // 1) Register student with sensitive medical fields
    const stRes = await request(app.getHttpServer())
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        campusId: campusAId,
        firstName: 'Bupe',
        lastName: 'Kunda',
        dateOfBirth: '2012-08-11',
        gender: 'FEMALE',
        bloodGroup: 'B+',
        allergies: 'Peanuts',
        medicalNotes: 'Carries epinephrine pen',
        emergencyContactName: 'Esther Kunda',
        emergencyContactPhone: '+260977001122',
        emergencyContactRelation: 'Mother',
      })
      .expect(201);

    registeredStudentId = stRes.body.id;
    expect(stRes.body.admissionNumber).toMatch(/^P2A.*-2026-0001$/);
    // Owner has student.medical.read -> sees medical fields
    expect(stRes.body.allergies).toBe('Peanuts');

    // Teacher lacks student.medical.read -> medical fields MUST be redacted!
    const teacherView = await request(app.getHttpServer())
      .get(`/api/v1/students/${registeredStudentId}`)
      .set('Authorization', `Bearer ${tokenTeacherA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(teacherView.body.firstName).toBe('Bupe');
    expect(teacherView.body.medicalNotes).toBeUndefined();
    expect(teacherView.body.allergies).toBeUndefined();

    // 2) Link Guardian inline
    const linkRes = await request(app.getHttpServer())
      .post(`/api/v1/students/${registeredStudentId}/guardians`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        firstName: 'Esther',
        lastName: 'Kunda',
        phone: '+260977001122',
        relationship: 'Mother',
        isPrimary: true,
      })
      .expect(201);
    expect(linkRes.body.guardians).toHaveLength(1);
    guardianAId = linkRes.body.guardians[0].guardian.id;

    // 3) Enrol student in Academic Year + Class + Stream
    const enrollRes = await request(app.getHttpServer())
      .post(`/api/v1/students/${registeredStudentId}/enrollments`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        academicYearId,
        campusId: campusAId,
        gradeLevelId,
        classGroupId,
        streamId,
      })
      .expect(201);
    expect(enrollRes.body.status).toBe('ACTIVE');

    // Duplicate enrolment in same academic year MUST fail (409)
    await request(app.getHttpServer())
      .post(`/api/v1/students/${registeredStudentId}/enrollments`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        academicYearId,
        campusId: campusAId,
        gradeLevelId,
      })
      .expect(409);

    // 4) Bulk CSV Import (2 valid rows + 1 invalid row missing lastName)
    const csv = [
      'firstName,lastName,gender,dateOfBirth,previousSchool',
      'Mutinta,Sichone,FEMALE,2012-04-02,Kabulonga Primary',
      'Chipo,Lungu,MALE,2012-05-18,Woodlands Primary',
      'IncompleteRow,,MALE,2012-05-18,Missing LastName',
    ].join('\n');

    const importRes = await request(app.getHttpServer())
      .post('/api/v1/students/import/csv')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ institutionId: instAId, campusId: campusAId, csvContent: csv })
      .expect(201);

    expect(importRes.body.totalRows).toBe(3);
    expect(importRes.body.importedCount).toBe(2);
    expect(importRes.body.failedCount).toBe(1);
    expect(importRes.body.errors[0].row).toBe(4);

    // 5) Transfer workflow updates student status AND synchronizes active enrolment
    const transferRes = await request(app.getHttpServer())
      .post(`/api/v1/students/${registeredStudentId}/status`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ status: 'TRANSFERRED', reason: 'Family relocated to Ndola' })
      .expect(201);
    expect(transferRes.body.status).toBe('TRANSFERRED');

    const refreshedStudent = await request(app.getHttpServer())
      .get(`/api/v1/students/${registeredStudentId}`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(refreshedStudent.body.enrollments[0].status).toBe('TRANSFERRED');
  });

  it('executes full Admissions workflow from submission to review, approval, and atomic conversion into Student + Guardian + Enrollment', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/admissions')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        campusId: campusAId,
        academicYearId,
        targetGradeLevelId: gradeLevelId,
        firstName: 'Thandiwe',
        lastName: 'Zulu',
        dateOfBirth: '2012-11-03',
        gender: 'FEMALE',
        guardianName: 'Kenneth Zulu',
        guardianRelationship: 'Father',
        guardianPhone: '+260966554433',
        guardianEmail: 'kenneth.zulu@example.zm',
        admissionFeeAmount: '500.00',
      })
      .expect(201);

    const appId = createRes.body.id;
    expect(createRes.body.status).toBe('SUBMITTED');

    // Converting before APPROVED must be rejected (400)
    await request(app.getHttpServer())
      .post(`/api/v1/admissions/${appId}/convert`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({})
      .expect(400);

    // Approve application
    await request(app.getHttpServer())
      .patch(`/api/v1/admissions/${appId}/review`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ status: 'APPROVED', admissionFeePaid: true, reviewNotes: 'Verified birth certificate' })
      .expect(200);

    // Atomically convert into Student + Guardian + Enrollment
    const convertRes = await request(app.getHttpServer())
      .post(`/api/v1/admissions/${appId}/convert`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ classGroupId, streamId })
      .expect(201);

    expect(convertRes.body.application.status).toBe('ENROLLED');
    expect(convertRes.body.student.firstName).toBe('Thandiwe');
    expect(convertRes.body.student.admissionNumber).toBeTruthy();

    // Verify converted student has linked guardian and active enrolment
    const studentDetail = await request(app.getHttpServer())
      .get(`/api/v1/students/${convertRes.body.student.id}`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);

    expect(studentDetail.body.guardians).toHaveLength(1);
    expect(studentDetail.body.guardians[0].guardian.phone).toBe('+260966554433');
    expect(studentDetail.body.enrollments).toHaveLength(1);
    expect(studentDetail.body.enrollments[0].classGroup.id).toBe(classGroupId);
  });

  it('enforces strict cross-tenant API, PostgreSQL RLS, and composite FK isolation on Phase 2 tables', async () => {
    // 1) Tenant B CANNOT list or inspect Tenant A's students via API
    const listB = await request(app.getHttpServer())
      .get('/api/v1/students')
      .set('Authorization', `Bearer ${tokenOwnerB}`)
      .set('X-Tenant-Id', tenantBId)
      .expect(200);
    expect(listB.body.data).toHaveLength(0);

    await request(app.getHttpServer())
      .get(`/api/v1/students/${registeredStudentId}`)
      .set('Authorization', `Bearer ${tokenOwnerB}`)
      .set('X-Tenant-Id', tenantBId)
      .expect(404);

    // 2) Direct PostgreSQL RLS test under zamedu_app pinned to Tenant B returns ZERO Tenant A rows
    const rlsCheck = await appRolePrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'off', true)`;
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantBId}, true)`;
      const [students, guardians, enrollments, admissions, years] = await Promise.all([
        tx.student.findMany(),
        tx.guardian.findMany(),
        tx.enrollment.findMany(),
        tx.admissionApplication.findMany(),
        tx.academicYear.findMany(),
      ]);
      return {
        students: students.length,
        guardians: guardians.length,
        enrollments: enrollments.length,
        admissions: admissions.length,
        years: years.length,
      };
    });

    expect(rlsCheck).toEqual({
      students: 0,
      guardians: 0,
      enrollments: 0,
      admissions: 0,
      years: 0,
    });

    // 3) Composite FK prevents linking Tenant B student to Tenant A guardian even as admin!
    const studentB = await adminPrisma.student.create({
      data: {
        tenantId: tenantBId,
        institutionId: instBId,
        admissionNumber: 'BETA-2026-0001',
        firstName: 'Beta',
        lastName: 'Learner',
      },
    });

    await expect(
      adminPrisma.studentGuardian.create({
        data: {
          tenantId: tenantBId,
          studentId: studentB.id,
          guardianId: guardianAId, // belongs to Tenant A!
          relationship: 'Illegal Cross-Tenant Link',
        },
      }),
    ).rejects.toThrow();
  });
});
