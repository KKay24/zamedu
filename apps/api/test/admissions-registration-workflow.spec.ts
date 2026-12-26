import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../dist/src/app.module';
import { seedCoreCatalog } from '../prisma/seed';

describe('ZAMEDU — Admissions, Registration & Academic Enrolment Workflow', () => {
  let app: INestApplication;
  let adminPrisma: PrismaClient;
  let appRolePrisma: PrismaClient;

  const runId = Date.now().toString(36);
  const password = 'WorkflowSecure#Password2026!';
  const superEmail = `wf.super.${runId}@zamedu.test`;
  const ownerAEmail = `wf.ownera.${runId}@zamedu.test`;
  const ownerBEmail = `wf.ownerb.${runId}@zamedu.test`;
  const teacherAEmail = `wf.teachera.${runId}@zamedu.test`;

  let tenantAId: string;
  let instAId: string;
  let campusAId: string;
  let campusA2Id: string;
  let ay2027Id: string;
  let term1Id: string;
  let term2Id: string;
  let gradeY1Id: string;
  let programId: string;
  let courseId: string;
  let courseOfferingId: string;

  let tenantBId: string;
  let instBId: string;

  let tokenOwnerA: string;
  let tokenOwnerB: string;
  let tokenTeacherA: string;

  beforeAll(async () => {
    adminPrisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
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
        email: superEmail,
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        firstName: 'Workflow',
        lastName: 'SuperAdmin',
        isActive: true,
        emailVerifiedAt: new Date(),
      },
    });
    await adminPrisma.userPlatformRole.create({
      data: { userId: superUser.id, roleId: superRole.id },
    });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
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
        tenant: { name: `Workflow College A ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: {
          name: 'Workflow College of Technology',
          code: `WCA${runId.slice(-3).toUpperCase()}`,
          type: 'COLLEGE',
        },
        campuses: [{ name: 'Main Campus', code: 'MAIN', isPrimary: true }],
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
        tenant: { name: `Workflow School B ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: {
          name: 'Workflow Beta Academy',
          code: `WCB${runId.slice(-3).toUpperCase()}`,
          type: 'PRIMARY',
        },
        campuses: [{ name: 'Central Campus', code: 'CENT', isPrimary: true }],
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

    // Create a Teacher user in Tenant A (lacks medical & documents manage)
    const teacherRole = await adminPrisma.role.findFirstOrThrow({
      where: { tenantId: null, code: 'TEACHER' },
    });
    const teacherUser = await adminPrisma.user.create({
      data: {
        email: teacherAEmail,
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        firstName: 'Mwila',
        lastName: 'Teacher',
        isActive: true,
        emailVerifiedAt: new Date(),
      },
    });
    const tm = await adminPrisma.membership.create({
      data: { userId: teacherUser.id, tenantId: tenantAId, institutionId: instAId, status: 'ACTIVE' },
    });
    await adminPrisma.membershipRole.create({
      data: { tenantId: tenantAId, membershipId: tm.id, roleId: teacherRole.id },
    });

    tokenOwnerA = (
      await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: ownerAEmail, password }).expect(200)
    ).body.accessToken;
    tokenOwnerB = (
      await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: ownerBEmail, password }).expect(200)
    ).body.accessToken;
    tokenTeacherA = (
      await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: teacherAEmail, password }).expect(200)
    ).body.accessToken;

    // Create second campus, academic year, 2 semesters, level, grade, programme, course, offering
    campusA2Id = (
      await request(app.getHttpServer())
        .post('/api/v1/campuses')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ institutionId: instAId, name: 'Annex Campus', code: 'ANX' })
        .expect(201)
    ).body.id;

    ay2027Id = (
      await request(app.getHttpServer())
        .post('/api/v1/academics/years')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({
          institutionId: instAId,
          name: '2027 Academic Year',
          code: 'AY2027',
          startDate: '2027-01-10',
          endDate: '2027-12-01',
          isCurrent: true,
        })
        .expect(201)
    ).body.id;

    term1Id = (
      await request(app.getHttpServer())
        .post(`/api/v1/academics/years/${ay2027Id}/terms`)
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ name: 'Semester 1', code: 'SEM1', sequence: 1, startDate: '2027-01-10', endDate: '2027-06-15', isCurrent: true })
        .expect(201)
    ).body.id;

    term2Id = (
      await request(app.getHttpServer())
        .post(`/api/v1/academics/years/${ay2027Id}/terms`)
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ name: 'Semester 2', code: 'SEM2', sequence: 2, startDate: '2027-07-01', endDate: '2027-12-01' })
        .expect(201)
    ).body.id;

    const lvl = await request(app.getHttpServer())
      .post('/api/v1/academics/education-levels')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ institutionId: instAId, name: 'Diploma', code: 'DIP', sequence: 1 })
      .expect(201);

    gradeY1Id = (
      await request(app.getHttpServer())
        .post('/api/v1/academics/grade-levels')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ educationLevelId: lvl.body.id, name: 'Year 1', code: 'Y1', sequence: 1 })
        .expect(201)
    ).body.id;

    programId = (
      await request(app.getHttpServer())
        .post('/api/v1/curriculum/programs')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ institutionId: instAId, name: 'Diploma in Business', code: 'DIP-BUS', awardLevel: 'DIPLOMA', durationYears: 3 })
        .expect(201)
    ).body.id;

    courseId = (
      await request(app.getHttpServer())
        .post(`/api/v1/curriculum/programs/${programId}/courses`)
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ name: 'Financial Accounting', code: 'ACC101', creditValue: 4, semesterNumber: 1 })
        .expect(201)
    ).body.id;

    courseOfferingId = (
      await request(app.getHttpServer())
        .post('/api/v1/course-offerings')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({
          institutionId: instAId,
          courseId,
          academicYearId: ay2027Id,
          termId: term1Id,
          campusId: campusAId,
          capacity: 50,
        })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await app?.close();
    await adminPrisma?.$disconnect();
    await appRolePrisma?.$disconnect();
  });

  it('keeps Admissions, Registration, and Academic/Semester Enrolment strictly separated with validated transitions and versioned form pinning', async () => {
    // 1. Create & publish v1 admission form
    const fv1 = await request(app.getHttpServer())
      .post('/api/v1/admissions/form-versions')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        educationLevelCode: 'COLLEGE',
        name: 'College Form',
        requirements: [{ code: 'NRC', label: 'NRC Copy', category: 'DOCUMENT', isRequired: true }],
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/admissions/form-versions/${fv1.body.id}/publish`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(201);

    // 2. Configure registration policy with MINIMUM_DEPOSIT
    const regCfg = await request(app.getHttpServer())
      .post('/api/v1/registration-configs')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        educationLevelCode: 'COLLEGE',
        name: 'College Deposit Policy',
        paymentPolicy: 'MINIMUM_DEPOSIT',
        minimumDepositAmount: '1000.00',
        allowPartialPayment: true,
        allowFeeOverride: true,
        studentNumberFormat: '{INST}-{CAMPUS}-{YEAR}-{SEQ:4}',
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/registration-configs/${regCfg.body.id}/publish`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(201);

    // 3. Submit tertiary application (pinned to fv1)
    const appRes = await request(app.getHttpServer())
      .post('/api/v1/admissions')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        campusId: campusAId,
        academicYearId: ay2027Id,
        targetGradeLevelId: gradeY1Id,
        programId,
        firstName: 'Chanda',
        lastName: 'Mwale',
        nrcNumber: '123456/10/1',
        studyMode: 'FULL_TIME',
        intakeLabel: 'January 2027',
        guardianName: 'Grace Mwale',
        guardianRelationship: 'Next of Kin',
        guardianPhone: '+260977111222',
      })
      .expect(201);
    const appId = appRes.body.id;
    expect(appRes.body.formVersionId).toBe(fv1.body.id);

    // 4. Publish v2 form -> verify v1 application stays pinned to v1!
    const fv2 = await request(app.getHttpServer())
      .post('/api/v1/admissions/form-versions')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ institutionId: instAId, educationLevelCode: 'COLLEGE', name: 'College Form Updated' })
      .expect(201);
    expect(fv2.body.versionNumber).toBe(2);

    const checkApp = await request(app.getHttpServer())
      .get(`/api/v1/admissions/${appId}`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(checkApp.body.formVersionId).toBe(fv1.body.id);

    // 5. Invalid transition: SUBMITTED -> OFFER_ISSUED directly MUST fail (400)
    await request(app.getHttpServer())
      .post(`/api/v1/admissions/${appId}/decision`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ status: 'OFFER_ISSUED' })
      .expect(400);

    // 6. Add interview review -> Approve -> Issue offer -> Accept offer
    await request(app.getHttpServer())
      .post(`/api/v1/admissions/${appId}/reviews`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ stage: 'INTERVIEW', outcome: 'PASS', score: '88', maxScore: '100', notes: 'Strong candidate' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/admissions/${appId}/decision`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ status: 'APPROVED', reviewNotes: 'Meets 5 O-Level entry criteria' })
      .expect(201);

    const offerRes = await request(app.getHttpServer())
      .post(`/api/v1/admissions/${appId}/offers`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ conditions: 'Present certified copies at registration' })
      .expect(201);
    const offerId = offerRes.body.id;

    // Offer PDF renders cleanly
    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/admissions/${appId}/offers/${offerId}/pdf`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    // Accept offer -> creates StudentRegistration (NOT Enrollment!)
    const acceptRes = await request(app.getHttpServer())
      .post(`/api/v1/admissions/${appId}/offers/${offerId}/respond`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ response: 'ACCEPT' })
      .expect(201);
    expect(acceptRes.body.offer.status).toBe('ACCEPTED');
    const regId = acceptRes.body.registration.id;
    expect(acceptRes.body.registration.status).toBe('REGISTRATION_PENDING');

    // Repeat accept is idempotent
    const repeatAccept = await request(app.getHttpServer())
      .post(`/api/v1/admissions/${appId}/offers/${offerId}/respond`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ response: 'ACCEPT' })
      .expect(201);
    expect(repeatAccept.body.alreadyProcessed).toBe(true);

    // 7. Assess registration fee (ZMW 3,500) -> approve blocked until MINIMUM_DEPOSIT or override!
    const assessRes = await request(app.getHttpServer())
      .post(`/api/v1/registrations/${regId}/assess-fees`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ amount: '3500.00', description: 'Registration Tuition Deposit' })
      .expect(201);
    expect(Number(assessRes.body.invoice.balance)).toBe(3500);

    await request(app.getHttpServer())
      .post(`/api/v1/registrations/${regId}/approve`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({})
      .expect(400);

    // Authorised fee override -> approve succeeds & issues unique campus-scoped student number
    await request(app.getHttpServer())
      .post(`/api/v1/registrations/${regId}/fee-override`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ reason: 'Approved bursary sponsorship pending remittance' })
      .expect(201);

    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/registrations/${regId}/approve`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ reason: 'Cleared by Registrar' })
      .expect(201);
    expect(approveRes.body.status).toBe('REGISTERED');
    expect(approveRes.body.generatedStudentNumber).toMatch(/-MAIN-2026-000\d$/);
    const studentId = approveRes.body.studentId;
    const studentNumber = approveRes.body.generatedStudentNumber;

    // Critical check: tertiary student has NO active semester enrolment yet!
    const enrollsBefore = await adminPrisma.enrollment.findMany({ where: { studentId } });
    expect(enrollsBefore).toHaveLength(0);

    // 8. Separate Semester 1 & Semester 2 enrolments + Course registration & drop
    const sem1Enroll = await request(app.getHttpServer())
      .post('/api/v1/enrollments')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        studentId,
        academicYearId: ay2027Id,
        termId: term1Id,
        campusId: campusAId,
        gradeLevelId: gradeY1Id,
        programId,
        studyMode: 'FULL_TIME',
      })
      .expect(201);

    const sem2Enroll = await request(app.getHttpServer())
      .post('/api/v1/enrollments')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        studentId,
        academicYearId: ay2027Id,
        termId: term2Id,
        campusId: campusAId,
        gradeLevelId: gradeY1Id,
        programId,
        studyMode: 'FULL_TIME',
      })
      .expect(201);
    expect(sem1Enroll.body.id).not.toBe(sem2Enroll.body.id);

    const courseReg = await request(app.getHttpServer())
      .post(`/api/v1/enrollments/${sem1Enroll.body.id}/course-registrations`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ courseOfferingId })
      .expect(201);
    expect(courseReg.body.status).toBe('REGISTERED');

    const dropped = await request(app.getHttpServer())
      .delete(`/api/v1/enrollments/${sem1Enroll.body.id}/course-registrations/${courseReg.body.id}`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(dropped.body.status).toBe('DROPPED');

    // 9. Returning student re-registration preserves permanent student number
    const returningRes = await request(app.getHttpServer())
      .post('/api/v1/registrations/returning')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ studentId, academicYearId: ay2027Id, termId: term2Id, progressionType: 'PROMOTED' })
      .expect(201);
    expect(returningRes.body.registration.generatedStudentNumber).toBe(studentNumber);
    expect(Number(returningRes.body.outstandingBalance)).toBe(3500);

    // 10. Campus transfer preserves permanent student number
    const trRes = await request(app.getHttpServer())
      .post(`/api/v1/students/${studentId}/transfers`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        transferType: 'CAMPUS_CHANGE',
        toCampusId: campusA2Id,
        effectiveDate: '2027-02-01',
        reason: 'Closer to residence',
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/students/${studentId}/transfers/${trRes.body.id}/approve`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ approve: true })
      .expect(201);
    const afterTransfer = await adminPrisma.student.findUniqueOrThrow({ where: { id: studentId } });
    expect(afterTransfer.campusId).toBe(campusA2Id);
    expect(afterTransfer.admissionNumber).toBe(studentNumber);

    // 11. Concurrency-safe unique student numbers under parallel creations
    const parallel = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        request(app.getHttpServer())
          .post('/api/v1/students')
          .set('Authorization', `Bearer ${tokenOwnerA}`)
          .set('X-Tenant-Id', tenantAId)
          .send({
            institutionId: instAId,
            campusId: campusAId,
            firstName: `Conc${idx}`,
            lastName: 'Learner',
          }),
      ),
    );
    const nums = parallel.map((r) => {
      expect(r.status).toBe(201);
      return r.body.admissionNumber;
    });
    expect(new Set(nums).size).toBe(5);
  });

  it('enforces RBAC on GET /documents, signed HMAC download URLs, offline mobile draft policy, reporting, and PostgreSQL RLS', async () => {
    // Teacher lacks DOCUMENTS_MANAGE -> 403 on GET /documents
    await request(app.getHttpServer())
      .get('/api/v1/documents')
      .set('Authorization', `Bearer ${tokenTeacherA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(403);

    // Owner uploads private document with bytes -> gets signed HMAC URL -> downloads bytes
    const content = Buffer.from('ZAMEDU PRIVATE CERT TEST', 'utf8').toString('base64');
    const doc = await request(app.getHttpServer())
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        ownerType: 'ADMISSION',
        fileName: 'birth-certificate.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 24,
        contentBase64: content,
        isConfidential: true,
      })
      .expect(201);

    const signed = await request(app.getHttpServer())
      .get(`/api/v1/documents/${doc.body.id}/signed-url`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(signed.body.downloadUrl).toContain('/api/v1/documents/download/');

    const dl = await request(app.getHttpServer()).get(signed.body.downloadUrl).expect(200);
    expect(dl.body.toString('utf8')).toBe('ZAMEDU PRIVATE CERT TEST');

    // Tampered token rejected
    await request(app.getHttpServer())
      .get(`${signed.body.downloadUrl}x`)
      .expect(401);

    // Offline mobile policy explicitly blocks REGISTRATION_APPROVE & STUDENT_NUMBER_GENERATE
    const syncRes = await request(app.getHttpServer())
      .post('/api/v1/mobile-sync/push')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        deviceId: `dev-wf-${runId}`,
        mutations: [
          {
            clientMutationId: `mut-approve-${runId}`,
            entityType: 'StudentRegistration',
            operationType: 'REGISTRATION_APPROVE',
            payload: { registrationId: doc.body.id },
          },
          {
            clientMutationId: `mut-num-${runId}`,
            entityType: 'Student',
            operationType: 'STUDENT_NUMBER_GENERATE',
            payload: {},
          },
        ],
      })
      .expect(201);
    expect(syncRes.body.results[0].status).toBe('REJECTED_POLICY');
    expect(syncRes.body.results[1].status).toBe('REJECTED_POLICY');

    // Reporting JSON & CSV
    const rep = await request(app.getHttpServer())
      .get(`/api/v1/reports/admissions-registration?institutionId=${instAId}`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(rep.body.totals.applicationsReceived).toBeGreaterThanOrEqual(1);

    const csv = await request(app.getHttpServer())
      .get(`/api/v1/reports/admissions-registration?institutionId=${instAId}&format=csv`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(csv.text).toContain('applicationsReceived');

    // Tenant B API cannot see Tenant A's registrations
    const regListB = await request(app.getHttpServer())
      .get('/api/v1/registrations')
      .set('Authorization', `Bearer ${tokenOwnerB}`)
      .set('X-Tenant-Id', tenantBId)
      .expect(200);
    expect(regListB.body.data).toHaveLength(0);

    // Direct PostgreSQL RLS under zamedu_app pinned to Tenant B returns ZERO Tenant A workflow rows
    const rlsCounts = await appRolePrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'off', true)`;
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantBId}, true)`;
      return {
        regs: (await tx.studentRegistration.findMany()).length,
        forms: (await tx.admissionFormVersion.findMany()).length,
        configs: (await tx.registrationConfiguration.findMany()).length,
        offers: (await tx.admissionOffer.findMany()).length,
        transfers: (await tx.studentTransferRecord.findMany()).length,
        offerings: (await tx.courseOffering.findMany()).length,
        history: (await tx.lifecycleStatusHistory.findMany()).length,
      };
    });
    expect(rlsCounts).toEqual({
      regs: 0,
      forms: 0,
      configs: 0,
      offers: 0,
      transfers: 0,
      offerings: 0,
      history: 0,
    });
  });
});
