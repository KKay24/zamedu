import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../dist/src/app.module';
import { seedCoreCatalog } from '../prisma/seed';

describe('ZAMEDU — Role-Based Portals, Delegated Roles, Context Switching & Unlimited Parent Quotas', () => {
  let app: INestApplication;
  let adminPrisma: PrismaClient;

  const runId = Date.now().toString(36);
  const password = 'RbacPortal#Password2026!';
  const superEmail = `rp.super.${runId}@zamedu.test`;
  const ownerAEmail = `rp.ownera.${runId}@zamedu.test`;
  const ownerBEmail = `rp.ownerb.${runId}@zamedu.test`;
  const nurseEmail = `rp.nurse.${runId}@zamedu.test`;
  const receptionEmail = `rp.recep.${runId}@zamedu.test`;
  const multiUserEmail = `rp.multi.${runId}@zamedu.test`;

  let tenantAId: string;
  let instAId: string;
  let campusAId: string;
  let tenantBId: string;
  let instBId: string;
  let studentAId: string;

  let superToken: string;
  let tokenOwnerA: string;
  let tokenNurse: string;
  let tokenReception: string;
  let tokenMulti: string;

  beforeAll(async () => {
    adminPrisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
    await adminPrisma.$connect();
    await seedCoreCatalog(adminPrisma);

    const argon2 = await import('argon2');
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const superRole = await adminPrisma.role.findFirstOrThrow({
      where: { tenantId: null, code: 'SUPER_ADMIN' },
    });
    const superUser = await adminPrisma.user.create({
      data: { email: superEmail, passwordHash: hash, firstName: 'RP', lastName: 'Super', isActive: true, emailVerifiedAt: new Date() },
    });
    await adminPrisma.userPlatformRole.create({ data: { userId: superUser.id, roleId: superRole.id } });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true } }));
    await app.init();

    superToken = (await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: superEmail, password }).expect(200)).body.accessToken;

    const onboardA = await request(app.getHttpServer())
      .post('/api/v1/institutions/onboard')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        tenantMode: 'NEW',
        tenant: { name: `RP Alpha ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: { name: 'RP Alpha Academy', code: `RPA${runId.slice(-3).toUpperCase()}`, type: 'COMBINED_SCHOOL' },
        campuses: [{ name: 'Main Campus', code: 'MAIN', isPrimary: true }],
        adminUser: { createAdmin: true, firstName: 'Owner', lastName: 'Alpha', email: ownerAEmail, password, roleCode: 'INSTITUTION_OWNER' },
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
        tenant: { name: `RP Beta ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: { name: 'RP Beta College', code: `RPB${runId.slice(-3).toUpperCase()}`, type: 'COLLEGE' },
        campuses: [{ name: 'Town Campus', code: 'TOWN', isPrimary: true }],
        adminUser: { createAdmin: true, firstName: 'Owner', lastName: 'Beta', email: ownerBEmail, password, roleCode: 'INSTITUTION_OWNER' },
      })
      .expect(201);
    tenantBId = onboardB.body.tenant.id;
    instBId = onboardB.body.institution.id;

    tokenOwnerA = (await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: ownerAEmail, password }).expect(200)).body.accessToken;

    // Register student with sensitive medical fields
    const stRes = await request(app.getHttpServer())
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: instAId,
        campusId: campusAId,
        firstName: 'Luyando',
        lastName: 'Tembo',
        bloodGroup: 'O+',
        allergies: 'Penicillin',
        medicalNotes: 'Severe asthma — carries inhaler',
      })
      .expect(201);
    studentAId = stRes.body.id;

    // Create delegated SCHOOL_NURSE and RECEPTIONIST users
    const nurseRole = await adminPrisma.role.findFirstOrThrow({ where: { tenantId: null, code: 'SCHOOL_NURSE' } });
    const recepRole = await adminPrisma.role.findFirstOrThrow({ where: { tenantId: null, code: 'RECEPTIONIST' } });
    const teacherRole = await adminPrisma.role.findFirstOrThrow({ where: { tenantId: null, code: 'TEACHER' } });
    const parentRole = await adminPrisma.role.findFirstOrThrow({ where: { tenantId: null, code: 'PARENT' } });

    const nurseUser = await adminPrisma.user.create({
      data: { email: nurseEmail, passwordHash: hash, firstName: 'Chipo', lastName: 'Nurse', isActive: true, emailVerifiedAt: new Date() },
    });
    const nm = await adminPrisma.membership.create({ data: { userId: nurseUser.id, tenantId: tenantAId, institutionId: instAId, status: 'ACTIVE' } });
    await adminPrisma.membershipRole.create({ data: { tenantId: tenantAId, membershipId: nm.id, roleId: nurseRole.id } });

    const recepUser = await adminPrisma.user.create({
      data: { email: receptionEmail, passwordHash: hash, firstName: 'Bwalya', lastName: 'Desk', isActive: true, emailVerifiedAt: new Date() },
    });
    const rm = await adminPrisma.membership.create({ data: { userId: recepUser.id, tenantId: tenantAId, institutionId: instAId, status: 'ACTIVE' } });
    await adminPrisma.membershipRole.create({ data: { tenantId: tenantAId, membershipId: rm.id, roleId: recepRole.id } });

    // Multi-institution user: TEACHER at Tenant A, PARENT at Tenant B
    const multiUser = await adminPrisma.user.create({
      data: { email: multiUserEmail, passwordHash: hash, firstName: 'Kabwe', lastName: 'Multi', isActive: true, emailVerifiedAt: new Date() },
    });
    const mmA = await adminPrisma.membership.create({ data: { userId: multiUser.id, tenantId: tenantAId, institutionId: instAId, status: 'ACTIVE' } });
    await adminPrisma.membershipRole.create({ data: { tenantId: tenantAId, membershipId: mmA.id, roleId: teacherRole.id } });
    const mmB = await adminPrisma.membership.create({ data: { userId: multiUser.id, tenantId: tenantBId, institutionId: instBId, status: 'ACTIVE' } });
    await adminPrisma.membershipRole.create({ data: { tenantId: tenantBId, membershipId: mmB.id, roleId: parentRole.id } });

    tokenNurse = (await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: nurseEmail, password }).expect(200)).body.accessToken;
    tokenReception = (await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: receptionEmail, password }).expect(200)).body.accessToken;
    tokenMulti = (await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: multiUserEmail, password }).expect(200)).body.accessToken;
  });

  afterAll(async () => {
    await app?.close();
    await adminPrisma?.$disconnect();
  });

  it('serves enriched Super Admin overview and tenant-scoped Institution Dashboard KPIs', async () => {
    const platform = await request(app.getHttpServer())
      .get('/api/v1/tenants/platform/overview')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);
    expect(platform.body.totalStudents).toBeGreaterThanOrEqual(1);
    expect(platform.body).toHaveProperty('activeSubscriptions');
    expect(platform.body).toHaveProperty('expiringSubscriptions');
    expect(platform.body).toHaveProperty('monthlyRecurringRevenue');

    const instDash = await request(app.getHttpServer())
      .get('/api/v1/tenants/dashboard/institution')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(instDash.body.totalStudents).toBe(1);
    expect(instDash.body).toHaveProperty('attendanceRate');
    expect(instDash.body).toHaveProperty('feeCollected');
    expect(instDash.body).toHaveProperty('outstandingBalance');
  });

  it('enforces delegated role boundaries for SCHOOL_NURSE and RECEPTIONIST', async () => {
    // SCHOOL_NURSE sees medical notes, CANNOT access finance or onboard institutions
    const nurseView = await request(app.getHttpServer())
      .get(`/api/v1/students/${studentAId}`)
      .set('Authorization', `Bearer ${tokenNurse}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(nurseView.body.allergies).toBe('Penicillin');
    expect(nurseView.body.medicalNotes).toContain('asthma');

    await request(app.getHttpServer())
      .get('/api/v1/finance/invoices')
      .set('Authorization', `Bearer ${tokenNurse}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(403);

    // RECEPTIONIST sees basic student record, medical notes REDACTED, CANNOT access finance or documents
    const recepView = await request(app.getHttpServer())
      .get(`/api/v1/students/${studentAId}`)
      .set('Authorization', `Bearer ${tokenReception}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);
    expect(recepView.body.firstName).toBe('Luyando');
    expect(recepView.body.allergies).toBeUndefined();
    expect(recepView.body.medicalNotes).toBeUndefined();

    await request(app.getHttpServer())
      .get('/api/v1/finance/invoices')
      .set('Authorization', `Bearer ${tokenReception}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/documents')
      .set('Authorization', `Bearer ${tokenReception}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(403);
  });

  it('validates server-side context switching across multiple institution memberships and blocks unauthorised tenants', async () => {
    // Switch to Tenant A (TEACHER) -> OK
    const ctxA = await request(app.getHttpServer())
      .post('/api/v1/auth/switch-context')
      .set('Authorization', `Bearer ${tokenMulti}`)
      .send({ tenantId: tenantAId, institutionId: instAId })
      .expect(200);
    expect(ctxA.body.roles[0].code).toBe('TEACHER');

    // Switch to Tenant B (PARENT) -> OK
    const ctxB = await request(app.getHttpServer())
      .post('/api/v1/auth/switch-context')
      .set('Authorization', `Bearer ${tokenMulti}`)
      .send({ tenantId: tenantBId, institutionId: instBId })
      .expect(200);
    expect(ctxB.body.roles[0].code).toBe('PARENT');

    // Attempt to switch to random/unauthorised tenant UUID -> 403 Forbidden
    await request(app.getHttpServer())
      .post('/api/v1/auth/switch-context')
      .set('Authorization', `Bearer ${tokenMulti}`)
      .send({ tenantId: '00000000-0000-4000-8000-000000000099' })
      .expect(403);

    // Attempt cross-tenant institution mismatch (Tenant A + Institution B) -> 403 Forbidden
    await request(app.getHttpServer())
      .post('/api/v1/auth/switch-context')
      .set('Authorization', `Bearer ${tokenMulti}`)
      .send({ tenantId: tenantAId, institutionId: instBId })
      .expect(403);

    // Audit log captured context switches
    const audits = await adminPrisma.auditLog.findMany({
      where: { action: 'AUTH.CONTEXT_SWITCHED', actorEmail: multiUserEmail },
    });
    expect(audits.length).toBeGreaterThanOrEqual(2);
  });

  it('excludes Parent accounts from staff quotas and explicitly reports UNLIMITED parent capacity', async () => {
    const usage = await request(app.getHttpServer())
      .get('/api/v1/subscriptions/usage')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);

    expect(usage.body.usage.parentAccounts.limit).toBe('UNLIMITED');
    expect(usage.body.usage.staffUsers.used).toBeGreaterThanOrEqual(3); // Owner, Nurse, Receptionist, Teacher
  });
});
