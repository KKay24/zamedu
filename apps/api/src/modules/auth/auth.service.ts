import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { MembershipStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomUUID } from 'crypto';
import { authenticator } from 'otplib';
import {
  decryptSecret,
  encryptSecret,
  generateOpaqueToken,
  sha256Hex,
} from '../../common/crypto/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  ConfirmPasswordResetDto,
  LoginDto,
  RequestPasswordResetDto,
  VerifyMfaDto,
} from './dto/auth.dto';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditLogs: AuditLogsService,
  ) {
    authenticator.options = { window: 1 };
  }

  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });
  }

  async verifyPassword(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  async login(dto: LoginDto, meta: RequestMeta) {
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.withPlatformContext((tx) =>
      tx.user.findUnique({
        where: { email },
      }),
    );

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException(
        'Account is temporarily locked due to repeated failed login attempts. Please try again later.',
      );
    }

    const validPassword = await this.verifyPassword(user.passwordHash, dto.password);
    if (!validPassword) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;
      await this.prisma.withPlatformContext(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: {
            failedLoginAttempts: nextAttempts,
            lockedUntil: shouldLock
              ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000)
              : null,
          },
        });
        await this.auditLogs.record(
          {
            actorUserId: user.id,
            actorEmail: user.email,
            action: shouldLock ? 'AUTH.ACCOUNT_LOCKED' : 'AUTH.LOGIN_FAILED',
            resourceType: 'User',
            resourceId: user.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { failedAttempts: nextAttempts },
          },
          tx,
        );
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    const requestedInstitutionSlug = dto.institutionSlug?.trim().toLowerCase() || undefined;
    let scopedContext: { tenantId: string; institutionId: string } | undefined;
    if (requestedInstitutionSlug) {
      scopedContext = await this.resolveAndValidateInstitutionAccess(
        user.id,
        user.email,
        requestedInstitutionSlug,
        meta,
      );
    }

    // Check MFA if enabled
    if (user.mfaEnabled && user.mfaSecretEncrypted) {
      if (!dto.mfaCode) {
        const mfaChallengeToken = await this.jwtService.signAsync(
          {
            sub: user.id,
            email: user.email,
            typ: 'mfa_challenge',
            ...(requestedInstitutionSlug ? { institutionSlug: requestedInstitutionSlug } : {}),
          },
          {
            secret: process.env.JWT_ACCESS_SECRET,
            expiresIn: '5m',
          },
        );
        return {
          accessToken: '',
          refreshToken: '',
          expiresIn: '0s',
          mfaRequired: true,
          mfaChallengeToken,
        };
      }

      const secret = decryptSecret(user.mfaSecretEncrypted);
      const validTotp = authenticator.check(dto.mfaCode, secret);
      if (!validTotp) {
        throw new UnauthorizedException('Invalid MFA verification code');
      }
    }

    return this.issueSession(user.id, meta, scopedContext);
  }

  async verifyMfaChallenge(dto: VerifyMfaDto, meta: RequestMeta) {
    let payload: { sub: string; email: string; typ?: string; institutionSlug?: string };
    try {
      payload = await this.jwtService.verifyAsync(dto.mfaChallengeToken, {
        secret: process.env.JWT_ACCESS_SECRET,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired MFA challenge');
    }

    if (payload.typ !== 'mfa_challenge') {
      throw new UnauthorizedException('Invalid challenge token type');
    }

    const user = await this.prisma.withPlatformContext((tx) =>
      tx.user.findUnique({ where: { id: payload.sub } }),
    );
    if (!user || !user.isActive || !user.mfaEnabled || !user.mfaSecretEncrypted) {
      throw new UnauthorizedException('MFA is not active for this account');
    }

    const secret = decryptSecret(user.mfaSecretEncrypted);
    if (!authenticator.check(dto.code, secret)) {
      throw new UnauthorizedException('Invalid MFA verification code');
    }

    const requestedInstitutionSlug =
      payload.institutionSlug?.trim().toLowerCase() ||
      dto.institutionSlug?.trim().toLowerCase() ||
      undefined;
    let scopedContext: { tenantId: string; institutionId: string } | undefined;
    if (requestedInstitutionSlug) {
      scopedContext = await this.resolveAndValidateInstitutionAccess(
        user.id,
        user.email,
        requestedInstitutionSlug,
        meta,
      );
    }

    return this.issueSession(user.id, meta, scopedContext);
  }

  async refreshTokens(rawRefreshToken: string, meta: RequestMeta) {
    const tokenHash = sha256Hex(rawRefreshToken);

    const outcome = await this.prisma.withPlatformContext(async (tx) => {
      const existing = await tx.refreshToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      });

      if (!existing) {
        return { status: 'INVALID' as const };
      }

      // Refresh-token reuse detection: if a previously rotated/revoked token is replayed,
      // commit revocation of the ENTIRE token family and audit it before rejecting!
      if (existing.revokedAt) {
        await tx.refreshToken.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await this.auditLogs.record(
          {
            actorUserId: existing.userId,
            actorEmail: existing.user.email,
            action: 'AUTH.REFRESH_TOKEN_REUSE_DETECTED',
            resourceType: 'RefreshToken',
            resourceId: existing.familyId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { familyId: existing.familyId },
          },
          tx,
        );
        return { status: 'REUSED' as const };
      }

      if (existing.expiresAt <= new Date() || !existing.user.isActive) {
        await tx.refreshToken.update({
          where: { id: existing.id },
          data: { revokedAt: new Date() },
        });
        return { status: 'EXPIRED' as const };
      }

      const newRawRefreshToken = generateOpaqueToken(48);
      const newTokenHash = sha256Hex(newRawRefreshToken);
      const refreshDays = Number(process.env.JWT_REFRESH_EXPIRES_DAYS ?? 30);
      const expiresAt = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);

      const newRecord = await tx.refreshToken.create({
        data: {
          userId: existing.userId,
          tokenHash: newTokenHash,
          familyId: existing.familyId,
          expiresAt,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent?.slice(0, 500) ?? null,
        },
      });

      await tx.refreshToken.update({
        where: { id: existing.id },
        data: {
          revokedAt: new Date(),
          replacedByTokenId: newRecord.id,
        },
      });

      const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN ?? '15m';
      const accessToken = await this.jwtService.signAsync(
        { sub: existing.user.id, email: existing.user.email, typ: 'access' },
        {
          secret: process.env.JWT_ACCESS_SECRET,
          expiresIn: expiresIn as JwtSignOptions['expiresIn'],
        },
      );

      return {
        status: 'OK' as const,
        tokens: {
          accessToken,
          refreshToken: newRawRefreshToken,
          expiresIn,
        },
      };
    });

    if (outcome.status === 'INVALID') {
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (outcome.status === 'REUSED') {
      throw new UnauthorizedException(
        'Refresh token reuse detected. All sessions in this family have been revoked.',
      );
    }
    if (outcome.status === 'EXPIRED') {
      throw new UnauthorizedException('Refresh token has expired');
    }

    return outcome.tokens;
  }

  async logout(userId: string, rawRefreshToken: string | undefined, meta: RequestMeta) {
    await this.prisma.withPlatformContext(async (tx) => {
      if (rawRefreshToken) {
        const tokenHash = sha256Hex(rawRefreshToken);
        const token = await tx.refreshToken.findUnique({ where: { tokenHash } });
        if (token && token.userId === userId) {
          await tx.refreshToken.updateMany({
            where: { familyId: token.familyId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      } else {
        await tx.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await this.auditLogs.record(
        {
          actorUserId: userId,
          action: 'AUTH.LOGOUT',
          resourceType: 'User',
          resourceId: userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    return { success: true };
  }

  async setupMfa(userId: string) {
    return this.prisma.withPlatformContext(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      const secret = authenticator.generateSecret();
      const issuer = process.env.MFA_ISSUER ?? 'ZAMEDU';
      const otpauthUrl = authenticator.keyuri(user.email, issuer, secret);

      await tx.user.update({
        where: { id: userId },
        data: {
          mfaSecretEncrypted: encryptSecret(secret),
        },
      });

      return { secret, otpauthUrl };
    });
  }

  async enableMfa(userId: string, code: string, meta: RequestMeta) {
    return this.prisma.withPlatformContext(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user || !user.mfaSecretEncrypted) {
        throw new BadRequestException('Please initiate MFA setup first');
      }

      const secret = decryptSecret(user.mfaSecretEncrypted);
      if (!authenticator.check(code, secret)) {
        throw new BadRequestException('Invalid verification code');
      }

      await tx.user.update({
        where: { id: userId },
        data: { mfaEnabled: true },
      });

      await this.auditLogs.record(
        {
          actorUserId: user.id,
          actorEmail: user.email,
          action: 'AUTH.MFA_ENABLED',
          resourceType: 'User',
          resourceId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );

      return { enabled: true };
    });
  }

  /**
   * Server-verified context switching between authorised tenant / institution / campus
   * memberships. Never trusts frontend-supplied IDs without PostgreSQL membership check.
   */
  async switchContext(
    userId: string,
    input: { tenantId: string; institutionId?: string; campusId?: string },
    meta: RequestMeta,
  ) {
    const result = await this.prisma.withPlatformContext(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        include: { platformRoles: { include: { role: true } } },
      });
      if (!user || !user.isActive) {
        throw new UnauthorizedException('User account is inactive');
      }

      const isPlatformAdmin = user.platformRoles.length > 0;
      const memberships = await tx.membership.findMany({
        where: {
          userId,
          tenantId: input.tenantId,
          status: MembershipStatus.ACTIVE,
        },
        include: {
          tenant: true,
          institution: true,
          membershipRoles: {
            include: {
              role: {
                include: { rolePermissions: { include: { permission: true } } },
              },
            },
          },
        },
      });

      if (!isPlatformAdmin && memberships.length === 0) {
        await this.auditLogs.record(
          {
            tenantId: null,
            actorUserId: userId,
            actorEmail: user.email,
            action: 'SECURITY.UNAUTHORIZED_CONTEXT_SWITCH_BLOCKED',
            resourceType: 'Tenant',
            resourceId: input.tenantId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { requestedTenantId: input.tenantId },
          },
          tx,
        );
        return { denied: true as const, message: 'You do not hold an active membership in this tenant' };
      }

      const resolvedMembership =
        memberships.find((m) => m.institutionId === (input.institutionId ?? null)) ??
        memberships.find((m) => m.institutionId === null) ??
        memberships[0] ??
        null;

      if (input.institutionId) {
        const inst = await tx.institution.findUnique({ where: { id: input.institutionId } });
        if (!inst || inst.tenantId !== input.tenantId) {
          throw new ForbiddenException('Institution does not belong to the selected tenant');
        }
        if (
          !isPlatformAdmin &&
          !memberships.some((m) => m.institutionId === null || m.institutionId === input.institutionId)
        ) {
          throw new ForbiddenException('You are not authorised for the selected institution');
        }
      }

      if (input.campusId) {
        const campus = await tx.campus.findUnique({ where: { id: input.campusId } });
        if (
          !campus ||
          campus.tenantId !== input.tenantId ||
          (input.institutionId && campus.institutionId !== input.institutionId)
        ) {
          throw new ForbiddenException('Campus does not belong to the selected institution/tenant');
        }
      }

      const roles = resolvedMembership
        ? resolvedMembership.membershipRoles.map((mr) => ({
            id: mr.role.id,
            code: mr.role.code,
            name: mr.role.name,
            scope: mr.role.scope,
          }))
        : [];
      const permissions = Array.from(
        new Set(
          resolvedMembership
            ? resolvedMembership.membershipRoles.flatMap((mr) =>
                mr.role.rolePermissions.map((rp) => rp.permission.code),
              )
            : [],
        ),
      );

      await this.auditLogs.record(
        {
          tenantId: input.tenantId,
          institutionId: input.institutionId ?? resolvedMembership?.institutionId ?? null,
          actorUserId: userId,
          actorEmail: user.email,
          action: 'AUTH.CONTEXT_SWITCHED',
          resourceType: 'Membership',
          resourceId: resolvedMembership?.id ?? input.tenantId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            institutionId: input.institutionId ?? resolvedMembership?.institutionId ?? null,
            campusId: input.campusId ?? null,
            roleCodes: roles.map((r) => r.code),
          },
        },
        tx,
      );

      return {
        denied: false as const,
        tenantId: input.tenantId,
        institutionId: input.institutionId ?? resolvedMembership?.institutionId ?? null,
        campusId: input.campusId ?? null,
        membershipId: resolvedMembership?.id ?? null,
        roles,
        permissions,
      };
    });

    if (result.denied) {
      throw new ForbiddenException(result.message);
    }
    const { denied: _denied, ...payload } = result;
    return payload;
  }

  async requestPasswordReset(dto: RequestPasswordResetDto, meta: RequestMeta) {
    const email = dto.email.trim().toLowerCase();
    await this.prisma.withPlatformContext(async (tx) => {
      const user = await tx.user.findUnique({ where: { email } });
      if (!user || !user.isActive) {
        return;
      }

      const rawToken = generateOpaqueToken(32);
      const tokenHash = sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      await this.auditLogs.record(
        {
          actorUserId: user.id,
          actorEmail: user.email,
          action: 'AUTH.PASSWORD_RESET_REQUESTED',
          resourceType: 'User',
          resourceId: user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    // Always return generic confirmation to prevent user enumeration
    return {
      message: 'If an account exists for that email, password reset instructions have been issued.',
    };
  }

  async confirmPasswordReset(dto: ConfirmPasswordResetDto, meta: RequestMeta) {
    const tokenHash = sha256Hex(dto.token);
    const newPasswordHash = await this.hashPassword(dto.newPassword);

    await this.prisma.withPlatformContext(async (tx) => {
      const resetRecord = await tx.passwordResetToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      });

      if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt <= new Date()) {
        throw new BadRequestException('Invalid or expired password reset token');
      }

      await tx.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: new Date() },
      });

      await tx.user.update({
        where: { id: resetRecord.userId },
        data: {
          passwordHash: newPasswordHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      // Revoke all existing sessions on password reset
      await tx.refreshToken.updateMany({
        where: { userId: resetRecord.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await this.auditLogs.record(
        {
          actorUserId: resetRecord.userId,
          actorEmail: resetRecord.user.email,
          action: 'AUTH.PASSWORD_RESET_COMPLETED',
          resourceType: 'User',
          resourceId: resetRecord.userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });

    return { success: true };
  }

  async getUserProfile(userId: string) {
    return this.prisma.withPlatformContext(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        include: {
          platformRoles: {
            include: {
              role: {
                include: {
                  rolePermissions: { include: { permission: true } },
                },
              },
            },
          },
          memberships: {
            where: { status: MembershipStatus.ACTIVE },
            include: {
              tenant: {
                include: {
                  institutions: {
                    where: { isActive: true },
                    orderBy: { createdAt: 'asc' },
                    take: 1,
                    select: { primaryColor: true, secondaryColor: true, slug: true, name: true },
                  },
                },
              },
              institution: true,
              membershipRoles: {
                include: {
                  role: {
                    include: {
                      rolePermissions: { include: { permission: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      const platformRoles = user.platformRoles.map((ur) => ur.role.code);

      return {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        mfaEnabled: user.mfaEnabled,
        isPlatformAdmin: platformRoles.length > 0,
        platformRoles,
        memberships: user.memberships.map((m) => ({
          id: m.id,
          tenantId: m.tenantId,
          tenantName: m.tenant.name,
          tenantSlug: m.tenant.slug,
          institutionId: m.institutionId,
          institutionName: m.institution?.name ?? null,
          institutionSlug: m.institution?.slug ?? m.tenant.institutions?.[0]?.slug ?? null,
          institutionType: m.institution?.type ?? null,
          primaryColor:
            m.institution?.primaryColor ?? m.tenant.institutions?.[0]?.primaryColor ?? null,
          secondaryColor:
            m.institution?.secondaryColor ?? m.tenant.institutions?.[0]?.secondaryColor ?? null,
          status: m.status,
          roles: m.membershipRoles.map((mr) => ({
            id: mr.role.id,
            code: mr.role.code,
            name: mr.role.name,
            scope: mr.role.scope,
          })),
          permissions: Array.from(
            new Set(
              m.membershipRoles.flatMap((mr) =>
                mr.role.rolePermissions.map((rp) => rp.permission.code),
              ),
            ),
          ),
        })),
      };
    });
  }

  private async resolveAndValidateInstitutionAccess(
    userId: string,
    userEmail: string,
    institutionSlug: string,
    meta: RequestMeta,
  ): Promise<{ tenantId: string; institutionId: string }> {
    const check = await this.prisma.withPlatformContext(async (tx) => {
      const institution = await tx.institution.findFirst({
        where: { slug: institutionSlug, isActive: true },
        select: {
          id: true,
          tenantId: true,
          name: true,
          slug: true,
          tenant: { select: { status: true } },
        },
      });

      if (!institution || institution.tenant.status !== 'ACTIVE') {
        return { allowed: false as const, reason: 'INSTITUTION_NOT_FOUND' as const };
      }

      const membership = await tx.membership.findFirst({
        where: {
          userId,
          tenantId: institution.tenantId,
          status: MembershipStatus.ACTIVE,
          OR: [{ institutionId: institution.id }, { institutionId: null }],
        },
        select: { id: true },
      });

      if (!membership) {
        await this.auditLogs.record(
          {
            tenantId: institution.tenantId,
            institutionId: institution.id,
            actorUserId: userId,
            actorEmail: userEmail,
            action: 'AUTH.CROSS_INSTITUTION_LOGIN_DENIED',
            resourceType: 'Institution',
            resourceId: institution.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { requestedInstitutionSlug: institutionSlug },
          },
          tx,
        );
        return {
          allowed: false as const,
          reason: 'NO_MEMBERSHIP' as const,
          institutionName: institution.name,
        };
      }

      return {
        allowed: true as const,
        tenantId: institution.tenantId,
        institutionId: institution.id,
      };
    });

    if (!check.allowed) {
      if (check.reason === 'INSTITUTION_NOT_FOUND') {
        throw new ForbiddenException('This institution login portal is not available.');
      }
      throw new ForbiddenException(
        `Access denied: your account does not belong to ${check.institutionName}. You can only sign in to the SMS portal for your own institution.`,
      );
    }

    return { tenantId: check.tenantId, institutionId: check.institutionId };
  }

  private async issueSession(
    userId: string,
    meta: RequestMeta,
    scopedContext?: { tenantId: string; institutionId: string },
  ) {
    const rawRefreshToken = generateOpaqueToken(48);
    const tokenHash = sha256Hex(rawRefreshToken);
    const familyId = randomUUID();
    const refreshDays = Number(process.env.JWT_REFRESH_EXPIRES_DAYS ?? 30);
    const expiresAt = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);
    const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN ?? '15m';

    const user = await this.prisma.withPlatformContext(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
        },
      });

      await tx.refreshToken.create({
        data: {
          userId: updatedUser.id,
          tokenHash,
          familyId,
          expiresAt,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent?.slice(0, 500) ?? null,
        },
      });

      await this.auditLogs.record(
        {
          tenantId: scopedContext?.tenantId ?? null,
          institutionId: scopedContext?.institutionId ?? null,
          actorUserId: updatedUser.id,
          actorEmail: updatedUser.email,
          action: 'AUTH.LOGIN_SUCCESS',
          resourceType: 'User',
          resourceId: updatedUser.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: scopedContext
            ? { scopedInstitutionId: scopedContext.institutionId }
            : undefined,
        },
        tx,
      );

      return updatedUser;
    });

    const accessToken = await this.jwtService.signAsync(
      { sub: user.id, email: user.email, typ: 'access' },
      {
        secret: process.env.JWT_ACCESS_SECRET,
        expiresIn: expiresIn as JwtSignOptions['expiresIn'],
      },
    );

    const profile = await this.getUserProfile(user.id);

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn,
      ...(scopedContext
        ? {
            activeTenantId: scopedContext.tenantId,
            activeInstitutionId: scopedContext.institutionId,
          }
        : {}),
      user: profile,
    };
  }
}
