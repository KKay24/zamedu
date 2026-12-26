import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, SettlementStatus } from '@prisma/client';
import { createHmac } from 'crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCoreCatalog } from '../prisma/seed';
import { AppModule } from '../dist/src/app.module';

describe('ZAMEDU Phase 7 — SaaS Quotas, HMAC Payment Webhooks, Documents, Metrics, RLS & 1,200-Student Scale', () => {
  let app: INestApplication;
  let adminPrisma: PrismaClient;
  let appRolePrisma: PrismaClient;

  const runId = Date.now().toString(36);
  const password = 'Phase7Secure#Password2026!';
  const superEmail = `p7.super.${runId}@zamedu.test`;
  const ownerAEmail = `p7.ownera.${runId}@zamedu.test`;
  const ownerBEmail = `p7.ownerb.${runId}@zamedu.test`;

  let tenantAId: string;
  let instAId: string;
  let campusAId: string;
  let tenantBId: string;
  let tightPlanCode: string;

  let superToken: string;
  let tokenOwnerA: string;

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
    const superRole = await adminPrisma.role.findFirstOrThrow({
      where: { tenantId: null, code: 'SUPER_ADMIN' },
    });

    const superUser = await adminPrisma.user.create({
      data: {
        email: superEmail,
        passwordHash: pwHash,
        firstName: 'Phase7',
        lastName: 'Super',
        isActive: true,
        emailVerifiedAt: new Date(),
      },
    });
    await adminPrisma.userPlatformRole.create({
      data: { userId: superUser.id, roleId: superRole.id },
    });

    // Create a tight 2-student SaaS plan to test hard quota enforcement
    tightPlanCode = `MICRO_${runId.slice(-4).toUpperCase()}`;
    await adminPrisma.plan.create({
      data: {
        code: tightPlanCode,
        name: 'Micro Pilot Tier',
        monthlyPrice: '500.00',
        annualPrice: '5000.00',
        currency: 'ZMW',
        maxInstitutions: 1,
        maxCampuses: 2,
        maxStudents: 2,
        isActive: true,
      },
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

    superToken = (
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
        tenant: { name: `P7 Pilot Group ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: {
          name: `P7 Pilot High ${runId}`,
          code: `P7A${runId.slice(-4)}`,
          type: 'SECONDARY',
        },
        campuses: [{ name: 'Main Campus', code: 'MAIN', isPrimary: true }],
        adminUser: {
          createAdmin: true,
          firstName: 'Owner',
          lastName: 'Pilot',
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
        tenant: { name: `P7 Rival Group ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: {
          name: `P7 Rival School ${runId}`,
          code: `P7B${runId.slice(-4)}`,
          type: 'PRIMARY',
        },
        campuses: [{ name: 'Main', code: 'MAIN', isPrimary: true }],
        adminUser: {
          createAdmin: true,
          firstName: 'Owner',
          lastName: 'Rival',
          email: ownerBEmail,
          password,
        },
      })
      .expect(201);
    tenantBId = onboardB.body.tenant.id;

    tokenOwnerA = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: ownerAEmail, password })
        .expect(200)
    ).body.accessToken;
  });

  afterAll(async () => {
    await adminPrisma.tenant.deleteMany({
      where: { id: { in: [tenantAId, tenantBId].filter(Boolean) } },
    });
    await adminPrisma.plan.deleteMany({ where: { code: tightPlanCode } });
    await adminPrisma.user.deleteMany({
      where: { email: { in: [superEmail, ownerAEmail, ownerBEmail] } },
    });
    await app?.close();
    await adminPrisma.$disconnect();
    await appRolePrisma.$disconnect();
  });

  it('enforces SaaS subscription student quotas and unlocks capacity upon plan upgrade', async () => {
    // Assign the 2-student Micro plan to Tenant A
    await request(app.getHttpServer())
      .post('/api/v1/subscriptions/assign')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ tenantId: tenantAId, planCode: tightPlanCode, status: 'ACTIVE' })
      .expect(201);

    // Register 2 students -> succeeds
    for (let i = 1; i <= 2; i++) {
      await request(app.getHttpServer())
        .post('/api/v1/students')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .send({
          institutionId: instAId,
          campusId: campusAId,
          firstName: `QuotaLearner${i}`,
          lastName: 'Phiri',
        })
        .expect(201);
    }

    // Usage report reflects 2/2 (100%)
    const usageRes = await request(app.getHttpServer())
      .get('/api/v1/subscriptions/usage')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(200);
    expect(usageRes.body.usage.students.used).toBe(2);
    expect(usageRes.body.usage.students.limit).toBe(2);
    expect(usageRes.body.usage.students.percent).toBe(100);

    // 3rd student MUST be blocked by SaaS quota enforcement (403)
    const blocked = await request(app.getHttpServer())
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        institutionId: instAId,
        campusId: campusAId,
        firstName: 'QuotaLearner3',
        lastName: 'Blocked',
      })
      .expect(403);
    expect(blocked.body.message).toContain('SaaS plan quota exceeded');

    // Upgrade Tenant A to ENTERPRISE -> 3rd student now succeeds
    await request(app.getHttpServer())
      .post('/api/v1/subscriptions/assign')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ tenantId: tenantAId, planCode: 'ENTERPRISE', status: 'ACTIVE' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        institutionId: instAId,
        campusId: campusAId,
        firstName: 'QuotaLearner3',
        lastName: 'Unblocked',
      })
      .expect(201);
  });

  it('verifies HMAC-SHA256 payment webhooks, rejects forged signatures, and guarantees webhook idempotency', async () => {
    const webhookSecret = `mtn_momo_secret_${runId}_very_secure`;

    // Configure MTN_MOMO connector with encrypted webhook secret
    const cfgRes = await request(app.getHttpServer())
      .post('/api/v1/integrations')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        institutionId: instAId,
        category: 'PAYMENT',
        provider: 'MTN_MOMO',
        displayName: 'MTN Mobile Money Zambia',
        environment: 'PRODUCTION',
        isEnabled: true,
        config: { merchantCode: 'ZM-PILOT-01' },
        webhookSecret,
      })
      .expect(201);
    expect(cfgRes.body.hasWebhookSecret).toBe(true);
    expect(cfgRes.body.webhookSecretCipher).toBeUndefined();

    // Pick a student and record an unverified MTN_MOMO payment
    const studentsRes = await request(app.getHttpServer())
      .get('/api/v1/students')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(200);
    const studentId = studentsRes.body.data[0].id;
    const providerReference = `MOMO-REF-${runId}`;

    const payRes = await request(app.getHttpServer())
      .post('/api/v1/finance/payments')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        studentId,
        amount: '2500.00',
        currency: 'ZMW',
        method: 'MTN_MOMO',
        providerReference,
      })
      .expect(201);
    expect(payRes.body.settlementStatus).toBe(SettlementStatus.PENDING_VERIFICATION);

    // 1. Forged signature -> 401 Unauthorized + audit entry + payment remains PENDING_VERIFICATION
    await request(app.getHttpServer())
      .post('/api/v1/integrations/webhooks/payments/MTN_MOMO')
      .set('x-zamedu-signature', 'deadbeef'.repeat(8))
      .send({
        externalEventId: `evt-forged-${runId}`,
        providerReference,
        amount: '2500.00',
        status: 'SETTLED',
      })
      .expect(401);

    const stillPending = await adminPrisma.payment.findUniqueOrThrow({ where: { id: payRes.body.id } });
    expect(stillPending.settlementStatus).toBe(SettlementStatus.PENDING_VERIFICATION);

    const sigAudits = await adminPrisma.auditLog.findMany({
      where: { tenantId: tenantAId, action: 'SECURITY.INVALID_WEBHOOK_SIGNATURE' },
    });
    expect(sigAudits.length).toBeGreaterThanOrEqual(1);

    // 2. Valid HMAC-SHA256 signed webhook -> 200 PROCESSED & transitions payment to SETTLED
    const validEventId = `evt-valid-${runId}`;
    const canonical = `MTN_MOMO:${validEventId}:${providerReference}:2500.00:SETTLED`;
    const validSig = createHmac('sha256', webhookSecret).update(canonical).digest('hex');

    const okRes = await request(app.getHttpServer())
      .post('/api/v1/integrations/webhooks/payments/MTN_MOMO')
      .set('x-zamedu-signature', validSig)
      .send({
        externalEventId: validEventId,
        providerReference,
        externalTransactionId: `MTN-TX-${runId}`,
        amount: '2500.00',
        status: 'SETTLED',
      })
      .expect(200);
    expect(okRes.body.status).toBe('PROCESSED');
    expect(okRes.body.settlementStatus).toBe(SettlementStatus.SETTLED);

    // 3. Duplicate replay of exact same externalEventId -> DUPLICATE_IGNORED
    const dupRes = await request(app.getHttpServer())
      .post('/api/v1/integrations/webhooks/payments/MTN_MOMO')
      .set('x-zamedu-signature', validSig)
      .send({
        externalEventId: validEventId,
        providerReference,
        externalTransactionId: `MTN-TX-${runId}`,
        amount: '2500.00',
        status: 'SETTLED',
      })
      .expect(200);
    expect(dupRes.body.status).toBe('DUPLICATE_IGNORED');
  });

  it('validates document MIME/size security, serves readiness & Prometheus metrics, and enforces Phase 7 PostgreSQL RLS', async () => {
    // Reject disallowed executable MIME type
    await request(app.getHttpServer())
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        institutionId: instAId,
        ownerType: 'INSTITUTION',
        fileName: 'malware.exe',
        mimeType: 'application/x-msdownload',
        sizeBytes: 1024,
      })
      .expect(400);

    // Register valid PDF with path traversal attempt -> filename safely sanitised
    const docRes = await request(app.getHttpServer())
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        institutionId: instAId,
        ownerType: 'INSTITUTION',
        fileName: '../../secret/policy-2026.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 40960,
        isConfidential: true,
      })
      .expect(201);
    expect(docRes.body.fileName).toBe('policy-2026.pdf');
    expect(docRes.body.storageKey).toContain(`tenants/${tenantAId}/${instAId}/institution/`);
    expect(docRes.body.sha256Checksum).toHaveLength(64);

    // Verify readiness & Prometheus metrics endpoints
    const readyRes = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);
    expect(readyRes.body.status).toBe('ready');
    expect(readyRes.body.checks.postgres.status).toBe('up');

    const metricsRes = await request(app.getHttpServer()).get('/api/v1/health/metrics').expect(200);
    expect(metricsRes.text).toContain('zamedu_up 1');
    expect(metricsRes.text).toContain('zamedu_students_total');

    // Direct PostgreSQL RLS verification under zamedu_app as Tenant B
    const rlsCounts = await appRolePrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'off', true)`;
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantBId}, true)`;
      const [configs, webhooks, docs] = await Promise.all([
        tx.integrationConfig.count({ where: { tenantId: tenantAId } }),
        tx.paymentWebhookEvent.count({ where: { tenantId: tenantAId } }),
        tx.document.count({ where: { tenantId: tenantAId } }),
      ]);
      return { configs, webhooks, docs };
    });
    expect(rlsCounts).toEqual({ configs: 0, webhooks: 0, docs: 0 });
  });

  it('handles realistic institution scale with 1,200+ students under full RLS with sub-second indexed search', async () => {
    const bulkRows = Array.from({ length: 1200 }, (_, idx) => {
      const n = String(idx + 1).padStart(4, '0');
      return {
        tenantId: tenantAId,
        institutionId: instAId,
        campusId: campusAId,
        admissionNumber: `SCALE-${runId.slice(-3)}-${n}`,
        firstName: `PilotStudent-${n}`,
        lastName: idx % 2 === 0 ? 'Banda' : 'Mulenga',
      };
    });

    await adminPrisma.student.createMany({ data: bulkRows });

    const t0 = Date.now();
    const pageRes = await request(app.getHttpServer())
      .get('/api/v1/students?page=1&limit=25')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(200);
    const listElapsedMs = Date.now() - t0;

    expect(pageRes.body.data).toHaveLength(25);
    expect(pageRes.body.meta.total).toBeGreaterThanOrEqual(1203);
    expect(listElapsedMs).toBeLessThan(1500);

    const t1 = Date.now();
    const searchRes = await request(app.getHttpServer())
      .get('/api/v1/students?search=PilotStudent-1150&limit=10')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .expect(200);
    const searchElapsedMs = Date.now() - t1;

    expect(searchRes.body.data).toHaveLength(1);
    expect(searchRes.body.data[0].firstName).toBe('PilotStudent-1150');
    expect(searchElapsedMs).toBeLessThan(1500);
  });
});
