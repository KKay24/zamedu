import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../dist/src/app.module';
import { seedCoreCatalog } from '../prisma/seed';

const MINIMAL_PDF_BYTES = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R>>endobj\n%%EOF',
  'ascii',
);

const EICAR_PDF_BYTES = Buffer.from(
  '%PDF-1.4\nX5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*\n%%EOF',
  'ascii',
);

describe('ZAMEDU E-Library — Full Lifecycle, Copyright, Malware Quarantine, Borrowing & RLS Isolation', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  const runId = Date.now().toString(36);
  const password = 'ElibraryTest#Password2026!';

  let tenantAId: string;
  let instAId: string;
  let tenantBId: string;
  let instBId: string;
  let classAId: string;

  let libAToken: string;
  let teacherAToken: string;
  let studentAToken: string;
  let studentA2Token: string;
  let parentAToken: string;
  let libBToken: string;

  let publishedPdfId: string;
  let publishedPdfFileId: string;
  let expiredResourceId: string;

  const login = async (email: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    return res.body.accessToken as string;
  };

  beforeAll(async () => {
    prisma = new PrismaClient();
    await seedCoreCatalog(prisma);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();

    const hash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    const roles = await prisma.role.findMany({ where: { tenantId: null } });
    const roleId = (code: string) => roles.find((r) => r.code === code)!.id;
    const plan = await prisma.plan.findUniqueOrThrow({ where: { code: 'STANDARD' } });

    // Provision Tenant A + Institution A
    const tA = await prisma.tenant.create({
      data: { name: `ELib Tenant A ${runId}`, slug: `elib-a-${runId}`, status: 'ACTIVE' },
    });
    tenantAId = tA.id;
    await prisma.subscription.create({ data: { tenantId: tA.id, planId: plan.id, status: 'ACTIVE' } });
    const iA = await prisma.institution.create({
      data: {
        tenantId: tA.id,
        name: `ELib Academy A ${runId}`,
        code: `ELA-${runId.slice(-4)}`,
        slug: `elib-acad-a-${runId}`,
        type: 'SECONDARY',
      },
    });
    instAId = iA.id;
    const cA = await prisma.campus.create({
      data: { tenantId: tA.id, institutionId: iA.id, name: 'Main A', code: 'MA', isPrimary: true },
    });
    const ayA = await prisma.academicYear.create({
      data: {
        tenantId: tA.id,
        institutionId: iA.id,
        name: '2027',
        code: 'AY27',
        startDate: new Date('2027-01-01'),
        endDate: new Date('2027-12-01'),
        isCurrent: true,
        status: 'ACTIVE',
      },
    });
    const edA = await prisma.educationLevel.create({
      data: { tenantId: tA.id, institutionId: iA.id, name: 'Secondary', code: 'SEC', sequence: 1 },
    });
    const grA = await prisma.gradeLevel.create({
      data: { tenantId: tA.id, institutionId: iA.id, educationLevelId: edA.id, name: 'Grade 10', code: 'G10', sequence: 1 },
    });
    const clsA = await prisma.classGroup.create({
      data: { tenantId: tA.id, institutionId: iA.id, campusId: cA.id, academicYearId: ayA.id, gradeLevelId: grA.id, name: '10A', code: '10A' },
    });
    classAId = clsA.id;

    // Provision Tenant B + Institution B
    const tB = await prisma.tenant.create({
      data: { name: `ELib Tenant B ${runId}`, slug: `elib-b-${runId}`, status: 'ACTIVE' },
    });
    tenantBId = tB.id;
    await prisma.subscription.create({ data: { tenantId: tB.id, planId: plan.id, status: 'ACTIVE' } });
    const iB = await prisma.institution.create({
      data: {
        tenantId: tB.id,
        name: `ELib College B ${runId}`,
        code: `ELB-${runId.slice(-4)}`,
        slug: `elib-col-b-${runId}`,
        type: 'COLLEGE',
      },
    });
    instBId = iB.id;

    const createMember = async (email: string, tId: string, iId: string, roleCode: string) => {
      const u = await prisma.user.create({
        data: { email, passwordHash: hash, firstName: 'Test', lastName: roleCode, isActive: true },
      });
      const m = await prisma.membership.create({
        data: { userId: u.id, tenantId: tId, institutionId: iId, status: 'ACTIVE' },
      });
      await prisma.membershipRole.create({
        data: { tenantId: tId, membershipId: m.id, roleId: roleId(roleCode) },
      });
      return u;
    };

    const libAEmail = `elib.liba.${runId}@zamedu.test`;
    const teacherAEmail = `elib.teachera.${runId}@zamedu.test`;
    const studentAEmail = `elib.stua.${runId}@zamedu.test`;
    const studentA2Email = `elib.stua2.${runId}@zamedu.test`;
    const parentAEmail = `elib.para.${runId}@zamedu.test`;
    const libBEmail = `elib.libb.${runId}@zamedu.test`;

    await createMember(libAEmail, tA.id, iA.id, 'LIBRARIAN');
    await createMember(teacherAEmail, tA.id, iA.id, 'TEACHER');
    const sAUser = await createMember(studentAEmail, tA.id, iA.id, 'STUDENT');
    await createMember(studentA2Email, tA.id, iA.id, 'STUDENT');
    const pAUser = await createMember(parentAEmail, tA.id, iA.id, 'PARENT');
    await createMember(libBEmail, tB.id, iB.id, 'LIBRARIAN');

    const stuA = await prisma.student.create({
      data: {
        tenantId: tA.id,
        institutionId: iA.id,
        campusId: cA.id,
        userId: sAUser.id,
        admissionNumber: `EL-${runId}-1`,
        firstName: 'Luyando',
        lastName: 'Mwila',
        gender: 'FEMALE',
        dateOfBirth: new Date('2010-03-10'),
      },
    });
    await prisma.enrollment.create({
      data: {
        tenantId: tA.id,
        institutionId: iA.id,
        campusId: cA.id,
        studentId: stuA.id,
        academicYearId: ayA.id,
        gradeLevelId: grA.id,
        classGroupId: clsA.id,
        status: 'ACTIVE',
      },
    });
    const guardA = await prisma.guardian.create({
      data: {
        tenantId: tA.id,
        institutionId: iA.id,
        userId: pAUser.id,
        firstName: 'Grace',
        lastName: 'Mwila',
        phone: '+260977111222',
      },
    });
    await prisma.studentGuardian.create({
      data: {
        tenantId: tA.id,
        studentId: stuA.id,
        guardianId: guardA.id,
        relationship: 'MOTHER',
        isPrimary: true,
      },
    });

    libAToken = await login(libAEmail);
    teacherAToken = await login(teacherAEmail);
    studentAToken = await login(studentAEmail);
    studentA2Token = await login(studentA2Email);
    parentAToken = await login(parentAEmail);
    libBToken = await login(libBEmail);
  });

  afterAll(async () => {
    await app?.close();
    await prisma?.$disconnect();
  });

  it('creates draft resource, uploads valid PDF, quarantines EICAR malware, and blocks unpublished access for students', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/library/resources')
      .set('Authorization', `Bearer ${libAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({
        resourceType: 'TEXTBOOK',
        format: 'PDF',
        title: 'Zambia Senior Mathematics Textbook',
        authorText: 'ZAMEDU Curriculum Press',
        accessMode: 'ONLINE_ONLY',
        allowDownload: false,
        licence: {
          copyrightOwner: 'Academy A',
          licenceType: 'INSTITUTION_OWNED',
          allowOnlineRead: true,
          allowDownload: false,
          maxConcurrentReaders: 1,
        },
      })
      .expect(201);
    publishedPdfId = createRes.body.id;

    // Upload valid PDF
    const uploadOk = await request(app.getHttpServer())
      .post(`/api/v1/library/resources/${publishedPdfId}/files`)
      .set('Authorization', `Bearer ${libAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({
        fileName: 'maths-g10.pdf',
        mimeType: 'application/pdf',
        contentBase64: MINIMAL_PDF_BYTES.toString('base64'),
      })
      .expect(201);
    expect(uploadOk.body.status).toBe('READY');
    expect(uploadOk.body.scanStatus).toBe('CLEAN');
    expect(uploadOk.body.sha256Checksum).toHaveLength(64);
    publishedPdfFileId = uploadOk.body.id;

    // Malware EICAR PDF must be quarantined
    const uploadBad = await request(app.getHttpServer())
      .post(`/api/v1/library/resources/${publishedPdfId}/files`)
      .set('Authorization', `Bearer ${libAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({
        fileName: 'infected.pdf',
        mimeType: 'application/pdf',
        contentBase64: EICAR_PDF_BYTES.toString('base64'),
      })
      .expect(201);
    expect(uploadBad.body.status).toBe('QUARANTINED');
    expect(uploadBad.body.scanStatus).toBe('INFECTED');

    // Student cannot read draft/unpublished resource
    await request(app.getHttpServer())
      .get(`/api/v1/library/resources/${publishedPdfId}`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .expect(403);
  });

  it('publishes resource, streams via signed URL, enforces download denial, tracks progress & bookmarks, and enforces cross-tenant isolation', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/library/resources/${publishedPdfId}/approve`)
      .set('Authorization', `Bearer ${libAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({})
      .expect(201);

    // Student gets short-lived stream URL and fetches PDF bytes
    const streamMeta = await request(app.getHttpServer())
      .get(`/api/v1/library/resources/${publishedPdfId}/files/${publishedPdfFileId}/stream-url`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .expect(200);
    const mediaPath = new URL(streamMeta.body.url).pathname;

    const mediaResp = await request(app.getHttpServer()).get(mediaPath).expect(200);
    expect(mediaResp.headers['x-content-type-options']).toBe('nosniff');
    expect(mediaResp.headers['content-type']).toContain('application/pdf');

    // Student download must be blocked because allowDownload = false
    await request(app.getHttpServer())
      .get(`/api/v1/library/resources/${publishedPdfId}/files/${publishedPdfFileId}/download-url`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .expect(403);

    // Student saves progress and bookmark; Parent sees linked child's reading progress
    await request(app.getHttpServer())
      .put(`/api/v1/library/resources/${publishedPdfId}/progress`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({ progressPercent: 45, lastPosition: 'p. 12', addedSeconds: 180 })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/library/resources/${publishedPdfId}/bookmarks`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({ label: 'Algebra Formula', position: 'p. 12' })
      .expect(201);

    const childrenOverview = await request(app.getHttpServer())
      .get('/api/v1/library/children-overview')
      .set('Authorization', `Bearer ${parentAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .expect(200);
    expect(childrenOverview.body).toHaveLength(1);
    expect(childrenOverview.body[0].progress[0].progressPercent).toBe(45);

    // Cross-tenant isolation: Tenant B Librarian cannot read Tenant A's resource
    await request(app.getHttpServer())
      .get(`/api/v1/library/resources/${publishedPdfId}`)
      .set('Authorization', `Bearer ${libBToken}`)
      .set('x-tenant-id', tenantBId)
      .set('x-institution-id', instBId)
      .expect(404);
  });

  it('enforces expired licences, teacher reading lists, optional borrowing concurrency limits, and complaint suspension', async () => {
    // Expired licence blocks students
    const expRes = await request(app.getHttpServer())
      .post('/api/v1/library/resources')
      .set('Authorization', `Bearer ${libAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({
        resourceType: 'BOOK',
        format: 'EPUB',
        title: 'Expired Licence Book',
        licence: {
          copyrightOwner: 'Publisher X',
          licenceType: 'SUBSCRIPTION',
          allowOnlineRead: true,
          expiresAt: new Date(Date.now() - 86_400_000).toISOString(),
        },
      })
      .expect(201);
    expiredResourceId = expRes.body.id;

    await request(app.getHttpServer())
      .post(`/api/v1/library/resources/${expiredResourceId}/approve`)
      .set('Authorization', `Bearer ${libAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({})
      .expect(201);

    await request(app.getHttpServer())
      .get(`/api/v1/library/resources/${expiredResourceId}`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .expect(403);

    // Teacher creates reading list & assigns to Class 10A
    const listRes = await request(app.getHttpServer())
      .post('/api/v1/library/reading-lists')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({ title: 'Term 1 Maths Essentials', resourceIds: [publishedPdfId] })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/library/reading-lists/${listRes.body.id}/assign`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({ classGroupId: classAId })
      .expect(201);

    const studentLists = await request(app.getHttpServer())
      .get('/api/v1/library/reading-lists')
      .set('Authorization', `Bearer ${studentAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .expect(200);
    expect(studentLists.body.some((l: { id: string }) => l.id === listRes.body.id)).toBe(true);

    // Borrowing disabled initially -> blocked
    await request(app.getHttpServer())
      .post(`/api/v1/library/resources/${publishedPdfId}/borrow`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({})
      .expect(400);

    // Enable borrowing -> student 1 borrows (limit 1 concurrent reader), student 2 blocked & reserves
    await request(app.getHttpServer())
      .put('/api/v1/library/settings')
      .set('Authorization', `Bearer ${libAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({ borrowingEnabled: true, defaultLoanDays: 7, maxActiveLoans: 3 })
      .expect(200);

    const loan1 = await request(app.getHttpServer())
      .post(`/api/v1/library/resources/${publishedPdfId}/borrow`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({})
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/library/resources/${publishedPdfId}/borrow`)
      .set('Authorization', `Bearer ${studentA2Token}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({})
      .expect(409);

    const rsv = await request(app.getHttpServer())
      .post(`/api/v1/library/resources/${publishedPdfId}/reserve`)
      .set('Authorization', `Bearer ${studentA2Token}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({})
      .expect(201);
    expect(rsv.body.status).toBe('WAITING');

    // Return loan 1 -> reservation promoted to AVAILABLE
    await request(app.getHttpServer())
      .post(`/api/v1/library/loans/${loan1.body.id}/return`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .expect(201);

    const circ = await request(app.getHttpServer())
      .get('/api/v1/library/circulation')
      .set('Authorization', `Bearer ${libAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .expect(200);
    expect(circ.body.reservations.find((r: { id: string }) => r.id === rsv.body.id)?.status).toBe('AVAILABLE');

    // Complaint immediate suspension immediately invalidates existing signed token
    const signedBefore = await request(app.getHttpServer())
      .get(`/api/v1/library/resources/${publishedPdfId}/files/${publishedPdfFileId}/stream-url`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/library/resources/${publishedPdfId}/complaints`)
      .set('Authorization', `Bearer ${libAToken}`)
      .set('x-tenant-id', tenantAId)
      .set('x-institution-id', instAId)
      .send({
        complainantName: 'Copyright Holder',
        complainantEmail: 'legal@example.org',
        reason: 'Pending ownership verification',
        suspendImmediately: true,
      })
      .expect(201);

    await request(app.getHttpServer()).get(new URL(signedBefore.body.url).pathname).expect(403);
  });
});
