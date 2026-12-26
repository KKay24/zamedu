import 'reflect-metadata';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { authenticator } from 'otplib';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PERMISSIONS } from '@zamedu/types';
import { seedCoreCatalog } from '../prisma/seed';
import { AppModule } from '../dist/src/app.module';

describe('ZAMEDU Phase 1 — Authentication, Refresh Rotation, MFA & RBAC', () => {
  let app: INestApplication;
  let adminPrisma: PrismaClient;
  const testRunId = Date.now().toString(36);
  const superAdminEmail = `superadmin.${testRunId}@zamedu.test`;
  const superAdminPassword = 'SuperSecure#Password2026!';
  const tenantUserEmail = `teacher.${testRunId}@zamedu.test`;
  const tenantUserPassword = 'TeacherSecure#Password2026!';

  let tenantId: string;
  let superAdminAccessToken: string;

  beforeAll(async () => {
    adminPrisma = new PrismaClient({
      datasources: { db: { url: process.env.DATABASE_URL } },
    });
    await adminPrisma.$connect();
    await seedCoreCatalog(adminPrisma);

    const argon2 = await import('argon2');
    const superAdminRole = await adminPrisma.role.findFirstOrThrow({
      where: { tenantId: null, code: 'SUPER_ADMIN' },
    });

    const superUser = await adminPrisma.user.create({
      data: {
        email: superAdminEmail,
        passwordHash: await argon2.hash(superAdminPassword, { type: argon2.argon2id }),
        firstName: 'Test',
        lastName: 'SuperAdmin',
        isActive: true,
        emailVerifiedAt: new Date(),
      },
    });
    await adminPrisma.userPlatformRole.create({
      data: { userId: superUser.id, roleId: superAdminRole.id },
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

    // Sign in Super Admin to provision a test tenant & teacher user
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: superAdminEmail, password: superAdminPassword })
      .expect(200);
    superAdminAccessToken = loginRes.body.accessToken;

    const tenantRes = await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ name: `Auth Test Org ${testRunId}`, countryCode: 'ZM', defaultCurrency: 'ZMW' })
      .expect(201);
    tenantId = tenantRes.body.id;

    // Create a TEACHER user (lacks role.manage and institution.create permissions)
    await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .set('X-Tenant-Id', tenantId)
      .send({
        email: tenantUserEmail,
        firstName: 'Mulenga',
        lastName: 'Banda',
        password: tenantUserPassword,
        roleCodes: ['TEACHER'],
      })
      .expect(201);
  });

  afterAll(async () => {
    if (tenantId) {
      await adminPrisma.tenant.deleteMany({ where: { id: tenantId } });
    }
    await adminPrisma.user.deleteMany({
      where: { email: { in: [superAdminEmail, tenantUserEmail] } },
    });
    await app?.close();
    await adminPrisma?.$disconnect();
  });

  it('rejects invalid credentials and rotates refresh tokens while revoking entire family on token reuse', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: tenantUserEmail, password: 'WrongPassword123!' })
      .expect(401);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: tenantUserEmail, password: tenantUserPassword })
      .expect(200);

    const firstRefreshToken: string = loginRes.body.refreshToken;
    expect(loginRes.body.accessToken).toBeTruthy();
    expect(firstRefreshToken).toBeTruthy();

    // Rotate refresh token once -> succeeds
    const rotateRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefreshToken })
      .expect(200);

    const secondRefreshToken: string = rotateRes.body.refreshToken;
    expect(secondRefreshToken).toBeTruthy();
    expect(secondRefreshToken).not.toBe(firstRefreshToken);

    // Replay the already-rotated firstRefreshToken -> MUST fail AND revoke the entire token family!
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefreshToken })
      .expect(401);

    // Now even the newer secondRefreshToken from the compromised family MUST be rejected!
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: secondRefreshToken })
      .expect(401);
  });

  it('enforces TOTP MFA setup, enablement, and login challenge verification', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: tenantUserEmail, password: tenantUserPassword })
      .expect(200);

    const accessToken = loginRes.body.accessToken;

    const setupRes = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/setup')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(201);

    expect(setupRes.body.secret).toBeTruthy();
    const validCode = authenticator.generate(setupRes.body.secret);

    await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/enable')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ code: validCode })
      .expect(201);

    // Next login without mfaCode must issue an MFA challenge instead of tokens
    const challengeRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: tenantUserEmail, password: tenantUserPassword })
      .expect(200);

    expect(challengeRes.body.mfaRequired).toBe(true);
    expect(challengeRes.body.mfaChallengeToken).toBeTruthy();
    expect(challengeRes.body.accessToken).toBe('');

    // Complete login using valid TOTP code
    const nextCode = authenticator.generate(setupRes.body.secret);
    const verifiedRes = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/verify')
      .send({ mfaChallengeToken: challengeRes.body.mfaChallengeToken, code: nextCode })
      .expect(200);

    expect(verifiedRes.body.accessToken).toBeTruthy();
    expect(verifiedRes.body.user.mfaEnabled).toBe(true);
  });

  it('enforces granular RBAC permissions dynamically without relying on hardcoded role names', async () => {
    // Login teacher with MFA code disabled via admin update for clean RBAC test
    await adminPrisma.user.update({
      where: { email: tenantUserEmail },
      data: { mfaEnabled: false },
    });

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: tenantUserEmail, password: tenantUserPassword })
      .expect(200);

    const teacherToken = loginRes.body.accessToken;

    // TEACHER has institution.read -> allowed
    await request(app.getHttpServer())
      .get('/api/v1/institutions')
      .set('Authorization', `Bearer ${teacherToken}`)
      .set('X-Tenant-Id', tenantId)
      .expect(200);

    // TEACHER does NOT have institution.create -> forbidden (403)
    await request(app.getHttpServer())
      .post('/api/v1/institutions')
      .set('Authorization', `Bearer ${teacherToken}`)
      .set('X-Tenant-Id', tenantId)
      .send({ name: 'Unauthorized School', code: 'UNAUTH', type: 'PRIMARY' })
      .expect(403);

    // TEACHER does NOT have platform dashboard access -> forbidden (403)
    await request(app.getHttpServer())
      .get('/api/v1/tenants/platform/overview')
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(403);

    // Super Admin creates a custom role with campus.create permission
    const roleRes = await request(app.getHttpServer())
      .post('/api/v1/access-control/roles')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .set('X-Tenant-Id', tenantId)
      .send({
        code: `FACILITIES_${testRunId.toUpperCase()}`,
        name: 'Facilities Coordinator',
        scope: 'INSTITUTION',
        permissionCodes: [PERMISSIONS.CAMPUS_READ, PERMISSIONS.CAMPUS_CREATE],
      })
      .expect(201);

    expect(roleRes.body.permissions.map((p: any) => p.code)).toContain(PERMISSIONS.CAMPUS_CREATE);
  });
});
