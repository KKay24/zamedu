import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedCoreCatalog } from '../prisma/seed';
import { AppModule } from '../dist/src/app.module';

describe('ZAMEDU Phase 1 — Multi-Tenant Isolation & PostgreSQL Row-Level Security (RLS)', () => {
  let app: INestApplication;
  let adminPrisma: PrismaClient;
  let appRolePrisma: PrismaClient;

  const runId = Date.now().toString(36);
  const superAdminEmail = `iso.super.${runId}@zamedu.test`;
  const ownerAEmail = `iso.ownerA.${runId}@zamedu.test`;
  const ownerBEmail = `iso.ownerB.${runId}@zamedu.test`;
  const password = 'IsolationTest#Password2026!';

  let tenantAId: string;
  let institutionAId: string;
  let campusAId: string;
  let tokenA: string;

  let tenantBId: string;
  let institutionBId: string;
  let campusBId: string;
  let tokenB: string;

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
        firstName: 'Isolation',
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

    // Onboard Tenant A + Institution A + Campus A + Owner A
    const onboardA = await request(app.getHttpServer())
      .post('/api/v1/institutions/onboard')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        tenantMode: 'NEW',
        tenant: { name: `Tenant Alpha ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: {
          name: `Alpha Academy ${runId}`,
          code: `ALPHA_${runId.slice(-4)}`,
          type: 'PRIMARY',
        },
        campuses: [{ name: 'Alpha Main Campus', code: 'ALPHA_MAIN', isPrimary: true }],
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
    institutionAId = onboardA.body.institution.id;
    campusAId = onboardA.body.campuses[0].id;

    // Onboard Tenant B + Institution B + Campus B + Owner B
    const onboardB = await request(app.getHttpServer())
      .post('/api/v1/institutions/onboard')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        tenantMode: 'NEW',
        tenant: { name: `Tenant Beta ${runId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' },
        institution: {
          name: `Beta College ${runId}`,
          code: `BETA_${runId.slice(-4)}`,
          type: 'COLLEGE',
        },
        campuses: [{ name: 'Beta Riverside Campus', code: 'BETA_MAIN', isPrimary: true }],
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
    institutionBId = onboardB.body.institution.id;
    campusBId = onboardB.body.campuses[0].id;

    const loginA = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: ownerAEmail, password })
      .expect(200);
    tokenA = loginA.body.accessToken;

    const loginB = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: ownerBEmail, password })
      .expect(200);
    tokenB = loginB.body.accessToken;
  });

  afterAll(async () => {
    await adminPrisma.tenant.deleteMany({
      where: { id: { in: [tenantAId, tenantBId].filter(Boolean) } },
    });
    await adminPrisma.user.deleteMany({
      where: {
        email: {
          in: [superAdminEmail.toLowerCase(), ownerAEmail.toLowerCase(), ownerBEmail.toLowerCase()],
        },
      },
    });
    await app?.close();
    await appRolePrisma?.$disconnect();
    await adminPrisma?.$disconnect();
  });

  it('prevents Tenant A from listing or viewing Tenant B institutions and campuses', async () => {
    const listA = await request(app.getHttpServer())
      .get('/api/v1/institutions')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(200);

    const instIdsA = listA.body.data.map((i: any) => i.id);
    expect(instIdsA).toContain(institutionAId);
    expect(instIdsA).not.toContain(institutionBId);

    // Direct lookup of Tenant B institution UUID by Tenant A MUST fail (404 due to RLS)
    await request(app.getHttpServer())
      .get(`/api/v1/institutions/${institutionBId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .expect(404);

    // Direct update attempt on Tenant B institution by Tenant A MUST fail (404)
    await request(app.getHttpServer())
      .patch(`/api/v1/institutions/${institutionBId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ name: 'Hijacked Institution Name' })
      .expect(404);

    // Direct update attempt on Tenant B campus by Tenant A MUST fail (404)
    await request(app.getHttpServer())
      .patch(`/api/v1/campuses/${campusBId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({ name: 'Hijacked Campus' })
      .expect(404);
  });

  it('rejects forged X-Tenant-Id and X-Institution-Id headers and writes a security audit event', async () => {
    // Tenant A user sends forged X-Tenant-Id pointing to Tenant B -> 403 Forbidden
    await request(app.getHttpServer())
      .get('/api/v1/institutions')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantBId)
      .expect(403);

    // Tenant A user sends valid X-Tenant-Id (A) but forged X-Institution-Id (B) -> 403 Forbidden
    await request(app.getHttpServer())
      .get('/api/v1/campuses')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .set('X-Institution-Id', institutionBId)
      .expect(403);

    // Tenant A user attempts to create a campus attached to Tenant B's institutionId -> 403 Forbidden
    await request(app.getHttpServer())
      .post('/api/v1/campuses')
      .set('Authorization', `Bearer ${tokenA}`)
      .set('X-Tenant-Id', tenantAId)
      .send({
        institutionId: institutionBId,
        name: 'Cross-Tenant Injected Campus',
        code: 'INJECTED',
      })
      .expect(403);

    // Verify cross-tenant attempt was logged in audit_logs
    const securityLogs = await adminPrisma.auditLog.findMany({
      where: {
        actorEmail: ownerAEmail.toLowerCase(),
        action: 'SECURITY.CROSS_TENANT_ACCESS_BLOCKED',
      },
    });
    expect(securityLogs.length).toBeGreaterThanOrEqual(1);

    // Verify Tenant B's own valid access still works cleanly
    const listB = await request(app.getHttpServer())
      .get('/api/v1/institutions')
      .set('Authorization', `Bearer ${tokenB}`)
      .set('X-Tenant-Id', tenantBId)
      .expect(200);
    expect(listB.body.data.map((i: any) => i.id)).toEqual([institutionBId]);
  });

  it('enforces PostgreSQL Row-Level Security (RLS) directly at the database engine layer', async () => {
    // 1) Fail-closed test: with NO app.current_tenant_id set, zamedu_app sees ZERO rows!
    const noContextRows = await appRolePrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'off', true)`;
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', '', true)`;
      return tx.institution.findMany();
    });
    expect(noContextRows).toHaveLength(0);

    // 2) Scoped test: with app.current_tenant_id = tenantAId and NO WHERE CLAUSE,
    //    PostgreSQL RLS returns ONLY Tenant A rows and ZERO Tenant B rows!
    const tenantARows = await appRolePrisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'off', true)`;
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantAId}, true)`;
      return tx.institution.findMany();
    });
    expect(tenantARows.length).toBe(1);
    expect(tenantARows[0].id).toBe(institutionAId);
    expect(tenantARows.some((r) => r.tenantId === tenantBId)).toBe(false);

    // 3) Write isolation: while pinned to Tenant A, inserting a row for Tenant B MUST throw!
    await expect(
      appRolePrisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'off', true)`;
        await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantAId}, true)`;
        return tx.campus.create({
          data: {
            tenantId: tenantBId,
            institutionId: institutionBId,
            name: 'Illegal RLS Write',
            code: 'ILLEGAL_RLS',
          },
        });
      }),
    ).rejects.toThrow();

    // 4) Composite Foreign Key integrity: even as superuser/admin, linking Tenant A's campus
    //    to Tenant B's institution MUST be rejected by PostgreSQL composite FK!
    await expect(
      adminPrisma.campus.create({
        data: {
          tenantId: tenantAId,
          institutionId: institutionBId,
          name: 'Composite FK Violation Campus',
          code: 'FK_VIOLATION',
        },
      }),
    ).rejects.toThrow();

    // Sanity check campusAId still intact
    const campusA = await adminPrisma.campus.findUnique({ where: { id: campusAId } });
    expect(campusA?.tenantId).toBe(tenantAId);
  });
});
