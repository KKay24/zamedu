import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCoreCatalog } from '../prisma/seed';
import { AppModule } from '../dist/src/app.module';
import { fromCents, percentOfCents, toCents } from '../src/modules/finance/money.util';

describe('ZAMEDU Phase 4 — Finance, Decimal Precision, Payment Settlement Security, Refunds & RLS', () => {
  let app: INestApplication;
  let adminPrisma: PrismaClient;
  let appRolePrisma: PrismaClient;

  const runId = Date.now().toString(36);
  const password = 'Phase4Secure#Password2026!';
  const superAdminEmail = `p4.super.${runId}@zamedu.test`;
  const ownerAEmail = `p4.ownera.${runId}@zamedu.test`;
  const accountantAEmail = `p4.acct.${runId}@zamedu.test`;
  const ownerBEmail = `p4.ownerb.${runId}@zamedu.test`;

  let tenantAId: string;
  let instAId: string;
  let campusAId: string;
  let tokenOwnerA: string;
  let tokenAccountantA: string;

  let tenantBId: string;
  let tokenOwnerB: string;

  let academicYearId: string;
  let studentId: string;
  let invoiceId: string;
  let settledPaymentId: string;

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
        firstName: 'Phase4',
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
        tenant: { name: `P4 Alpha Schools ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: {
          name: `P4 Alpha Academy ${runId}`,
          code: `P4A${runId.slice(-4)}`,
          type: 'COMBINED_SCHOOL',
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

    // Create an ACCOUNTANT user (has finance.read + finance.write, LACKS finance.refund.approve)
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superToken}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        email: accountantAEmail,
        firstName: 'Accountant',
        lastName: 'Alpha',
        password,
        institutionId: instAId,
        roleCodes: ['ACCOUNTANT'],
      })
      .expect(201);

    const onboardB = await request(app.getHttpServer())
      .post('/api/v1/institutions/onboard')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        tenantMode: 'NEW',
        tenant: { name: `P4 Beta Trust ${runId}`, countryCode: 'ZM', defaultCurrency: 'USD' },
        institution: {
          name: `P4 Beta School ${runId}`,
          code: `P4B${runId.slice(-4)}`,
          type: 'PRIMARY',
        },
        campuses: [{ name: 'Beta Campus', code: 'MAIN', isPrimary: true }],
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

    tokenOwnerA = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: ownerAEmail, password })
        .expect(200)
    ).body.accessToken;

    tokenAccountantA = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: accountantAEmail, password })
        .expect(200)
    ).body.accessToken;

    tokenOwnerB = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: ownerBEmail, password })
        .expect(200)
    ).body.accessToken;

    academicYearId = (
      await request(app.getHttpServer())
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
        .expect(201)
    ).body.id;

    studentId = (
      await request(app.getHttpServer())
        .post('/api/v1/students')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({
          institutionId: instAId,
          campusId: campusAId,
          firstName: 'Chanda',
          lastName: 'Kabwe',
        })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await adminPrisma.tenant.deleteMany({
      where: { id: { in: [tenantAId, tenantBId].filter(Boolean) } },
    });
    await adminPrisma.user.deleteMany({
      where: { email: { in: [superAdminEmail, ownerAEmail, accountantAEmail, ownerBEmail] } },
    });
    await app?.close();
    await appRolePrisma?.$disconnect();
    await adminPrisma?.$disconnect();
  });

  it('performs exact base-10 decimal arithmetic without IEEE-754 floating-point drift', () => {
    expect(fromCents(toCents('0.10') + toCents('0.20'))).toBe('0.30');
    expect(fromCents(toCents('1234.56') + toCents('765.44'))).toBe('2000.00');
    expect(fromCents(percentOfCents(toCents('2000.00'), 12.5))).toBe('250.00');
    expect(fromCents(percentOfCents(toCents('999.99'), 15))).toBe('150.00');
  });

  it('creates fee structures, issues student invoices with scholarship discounts, and enforces payment settlement verification before allocation', async () => {
    const catTuition = (
      await request(app.getHttpServer())
        .post('/api/v1/finance/fee-categories')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ institutionId: instAId, name: 'Tuition', code: 'TUITION' })
        .expect(201)
    ).body;

    const catIct = (
      await request(app.getHttpServer())
        .post('/api/v1/finance/fee-categories')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ institutionId: instAId, name: 'ICT Levy', code: 'ICT' })
        .expect(201)
    ).body;

    const fs = (
      await request(app.getHttpServer())
        .post('/api/v1/finance/fee-structures')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({
          institutionId: instAId,
          academicYearId,
          name: 'Term 1 ZMW Fees',
          code: 'T1-2026',
          currency: 'ZMW',
          items: [
            { feeCategoryId: catTuition.id, amount: '1234.56' },
            { feeCategoryId: catIct.id, amount: '765.44' },
          ],
        })
        .expect(201)
    ).body;
    expect(fs.totalAmount).toBe('2000');

    // Issue invoice from Fee Structure -> subtotal 2000.00
    const inv = (
      await request(app.getHttpServer())
        .post('/api/v1/finance/invoices')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ studentId, academicYearId, feeStructureId: fs.id })
        .expect(201)
    ).body;
    invoiceId = inv.id;
    expect(Number(inv.totalAmount)).toBe(2000);

    // Apply 12.5% Academic Scholarship -> discount 250.00, new total & balance 1750.00
    const discounted = (
      await request(app.getHttpServer())
        .post(`/api/v1/finance/invoices/${invoiceId}/discounts`)
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({
          discountType: 'SCHOLARSHIP',
          description: '12.5% Academic Merit Scholarship',
          percentage: 12.5,
        })
        .expect(201)
    ).body;
    expect(Number(discounted.discountTotal)).toBe(250);
    expect(Number(discounted.balance)).toBe(1750);

    // Record MTN Mobile Money payment with client reference -> MUST stay PENDING_VERIFICATION!
    const momoPay = (
      await request(app.getHttpServer())
        .post('/api/v1/finance/payments')
        .set('Authorization', `Bearer ${tokenAccountantA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({
          studentId,
          amount: '1000.00',
          currency: 'ZMW',
          method: 'MTN_MOMO',
          providerReference: 'MOMO-CLIENT-SUBMITTED-999',
        })
        .expect(201)
    ).body;
    expect(momoPay.settlementStatus).toBe('PENDING_VERIFICATION');

    // Attempting to allocate unverified MoMo payment MUST fail (400)
    await request(app.getHttpServer())
      .post(`/api/v1/finance/payments/${momoPay.id}/allocate`)
      .set('Authorization', `Bearer ${tokenAccountantA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ allocations: [{ invoiceId, amount: '1000.00' }] })
      .expect(400);

    // Summary report MUST show 0.00 settled collected and 1000.00 pending verification
    const preReport = (
      await request(app.getHttpServer())
        .get('/api/v1/finance/reports/summary')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .expect(200)
    ).body;
    expect(preReport.totalCollectedSettled).toBe('0.00');
    expect(preReport.totalPendingVerification).toBe('1000.00');

    // Verify settlement server-side -> SETTLED
    const verified = (
      await request(app.getHttpServer())
        .post(`/api/v1/finance/payments/${momoPay.id}/verify-settlement`)
        .set('Authorization', `Bearer ${tokenAccountantA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ settled: true, externalTransactionId: 'MTN-GW-CONFIRMED-777' })
        .expect(201)
    ).body;
    expect(verified.settlementStatus).toBe('SETTLED');
    settledPaymentId = verified.id;

    // Over-allocating beyond payment balance (1200 > 1000) MUST fail (400)
    await request(app.getHttpServer())
      .post(`/api/v1/finance/payments/${settledPaymentId}/allocate`)
      .set('Authorization', `Bearer ${tokenAccountantA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ allocations: [{ invoiceId, amount: '1200.00' }] })
      .expect(400);

    // Allocate 1000.00 -> invoice becomes PARTIALLY_PAID with balance 750.00
    const allocated = (
      await request(app.getHttpServer())
        .post(`/api/v1/finance/payments/${settledPaymentId}/allocate`)
        .set('Authorization', `Bearer ${tokenAccountantA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ allocations: [{ invoiceId, amount: '1000.00' }] })
        .expect(201)
    ).body;
    expect(Number(allocated.allocatedAmount)).toBe(1000);
    expect(Number(allocated.unallocatedAmount)).toBe(0);
    expect(Number(allocated.allocations[0].invoice.balance)).toBe(750);

    // Download branded PDF receipt -> valid %PDF- binary!
    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/finance/payments/${settledPaymentId}/receipt/pdf`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .set('X-Tenant-Id', tenantAId)
      .buffer(true)
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });

  it('enforces two-step refund approval permissions and refund ceiling validation', async () => {
    // Reject refund exceeding payment amount (1500 > 1000) -> 400
    await request(app.getHttpServer())
      .post('/api/v1/finance/refunds')
      .set('Authorization', `Bearer ${tokenAccountantA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        paymentId: settledPaymentId,
        amount: '1500.00',
        reason: 'Excessive refund attempt',
      })
      .expect(400);

    // Accountant requests valid refund of 250.00 -> 201
    const refund = (
      await request(app.getHttpServer())
        .post('/api/v1/finance/refunds')
        .set('Authorization', `Bearer ${tokenAccountantA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({
          paymentId: settledPaymentId,
          amount: '250.00',
          reason: 'Overpayment adjustment after transport cancellation',
        })
        .expect(201)
    ).body;
    expect(refund.status).toBe('REQUESTED');

    // Accountant CANNOT approve refund (lacks finance.refund.approve) -> 403 Forbidden!
    await request(app.getHttpServer())
      .patch(`/api/v1/finance/refunds/${refund.id}/decision`)
      .set('Authorization', `Bearer ${tokenAccountantA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ approve: true })
      .expect(403);

    // Institution Owner / Bursar approves refund -> 200 PROCESSED
    const approved = (
      await request(app.getHttpServer())
        .patch(`/api/v1/finance/refunds/${refund.id}/decision`)
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .send({ approve: true, reviewNotes: 'Approved by Bursar office' })
        .expect(200)
    ).body;
    expect(approved.status).toBe('PROCESSED');

    // Summary reflects exact settled collection & refunded totals
    const report = (
      await request(app.getHttpServer())
        .get('/api/v1/finance/reports/summary')
        .set('Authorization', `Bearer ${tokenOwnerA}`)
        .set('X-Tenant-Id', tenantAId)
        .expect(200)
    ).body;
    expect(report.totalInvoiced).toBe('1750.00');
    expect(report.totalCollectedSettled).toBe('1000.00');
    expect(report.totalRefunded).toBe('250.00');
    expect(report.totalOutstanding).toBe('750.00');
  });

  it('enforces Phase 4 cross-tenant isolation via API and direct PostgreSQL RLS under zamedu_app', async () => {
    // Tenant B CANNOT download Tenant A's receipt PDF -> 404
    await request(app.getHttpServer())
      .get(`/api/v1/finance/payments/${settledPaymentId}/receipt/pdf`)
      .set('Authorization', `Bearer ${tokenOwnerB}`)
      .set('X-Tenant-Id', tenantBId)
      .expect(404);

    // Direct PostgreSQL RLS check under zamedu_app pinned to Tenant B returns 0 rows across all 8 Finance tables
    const counts = await appRolePrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'off', true)`;
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantBId}, true)`;
      const [cats, structs, items, invoices, invItems, payments, allocs, refunds] =
        await Promise.all([
          tx.feeCategory.count(),
          tx.feeStructure.count(),
          tx.feeStructureItem.count(),
          tx.invoice.count(),
          tx.invoiceItem.count(),
          tx.payment.count(),
          tx.paymentAllocation.count(),
          tx.refund.count(),
        ]);
      return { cats, structs, items, invoices, invItems, payments, allocs, refunds };
    });

    expect(counts).toEqual({
      cats: 0,
      structs: 0,
      items: 0,
      invoices: 0,
      invItems: 0,
      payments: 0,
      allocs: 0,
      refunds: 0,
    });
  });
});
