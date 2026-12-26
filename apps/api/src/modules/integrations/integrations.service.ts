import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma, SettlementStatus } from '@prisma/client';
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PaymentWebhookPayloadDto, UpsertIntegrationDto } from './dto/integrations.dto';

@Injectable()
export class IntegrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private getEncryptionKey(): Buffer {
    const raw =
      process.env.MFA_ENCRYPTION_KEY ||
      process.env.JWT_ACCESS_SECRET ||
      'zamedu-dev-fallback-32-byte-secret-key!!';
    return createHmac('sha256', 'zamedu-integration-secret').update(raw).digest();
  }

  private encryptSecret(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.getEncryptionKey(), iv);
    const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
  }

  private decryptSecret(encoded: string): string {
    const [ivHex, tagHex, encHex] = encoded.split(':');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.getEncryptionKey(),
      Buffer.from(ivHex, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([
      decipher.update(Buffer.from(encHex, 'hex')),
      decipher.final(),
    ]).toString('utf8');
  }

  /**
   * Canonical HMAC-SHA256 signature helper shared by webhooks and integration tests.
   */
  static computeWebhookSignature(
    secret: string,
    provider: string,
    payload: PaymentWebhookPayloadDto,
  ): string {
    const canonical = `${provider.toUpperCase()}:${payload.externalEventId}:${payload.providerReference}:${payload.amount}:${payload.status.toUpperCase()}`;
    return createHmac('sha256', secret).update(canonical).digest('hex');
  }

  async listIntegrations(ctx: VerifiedTenantContext, institutionId?: string) {
    if (ctx.isPlatformScope && !ctx.tenantId) {
      const rows = await this.prisma.withPlatformContext((tx) =>
        tx.integrationConfig.findMany({
          where: institutionId ? { institutionId } : undefined,
          orderBy: [{ category: 'asc' }, { provider: 'asc' }],
        }),
      );
      return rows.map((r) => ({
        id: r.id,
        tenantId: r.tenantId,
        institutionId: r.institutionId,
        category: r.category,
        provider: r.provider,
        displayName: r.displayName,
        environment: r.environment,
        isEnabled: r.isEnabled,
        config: (r.config as Record<string, unknown>) ?? {},
        hasWebhookSecret: Boolean(r.webhookSecretCipher),
        lastVerifiedAt: r.lastVerifiedAt,
        updatedAt: r.updatedAt,
      }));
    }

    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    const rows = await this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.integrationConfig.findMany({
        where: {
          tenantId: ctx.tenantId!,
          ...(institutionId ? { institutionId } : {}),
        },
        orderBy: [{ category: 'asc' }, { provider: 'asc' }],
      }),
    );

    return rows.map((r) => ({
      id: r.id,
      tenantId: r.tenantId,
      institutionId: r.institutionId,
      category: r.category,
      provider: r.provider,
      displayName: r.displayName,
      environment: r.environment,
      isEnabled: r.isEnabled,
      config: (r.config as Record<string, unknown>) ?? {},
      hasWebhookSecret: Boolean(r.webhookSecretCipher),
      lastVerifiedAt: r.lastVerifiedAt,
      updatedAt: r.updatedAt,
    }));
  }

  async upsertIntegration(
    dto: UpsertIntegrationDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    let tenantId = ctx.tenantId;
    const institutionId = dto.institutionId ?? ctx.institutionId ?? null;

    if (!tenantId && ctx.isPlatformScope && institutionId) {
      const inst = await this.prisma.withPlatformContext((tx) =>
        tx.institution.findUnique({ where: { id: institutionId } }),
      );
      if (!inst) throw new NotFoundException('Institution not found');
      tenantId = inst.tenantId;
    }
    if (!tenantId) throw new BadRequestException('Active tenant context or institutionId is required');

    const providerKey = dto.provider.trim().toUpperCase();
    const cipher = dto.webhookSecret ? this.encryptSecret(dto.webhookSecret) : undefined;

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      const existing = await tx.integrationConfig.findFirst({
        where: { tenantId: tenantId!, institutionId, provider: providerKey },
      });

      const saved = existing
        ? await tx.integrationConfig.update({
            where: { id: existing.id },
            data: {
              category: dto.category,
              displayName: dto.displayName.trim(),
              environment: dto.environment,
              isEnabled: dto.isEnabled,
              config: (dto.config ?? {}) as Prisma.InputJsonValue,
              ...(cipher ? { webhookSecretCipher: cipher } : {}),
              lastVerifiedAt: dto.isEnabled ? new Date() : existing.lastVerifiedAt,
            },
          })
        : await tx.integrationConfig.create({
            data: {
              tenantId: tenantId!,
              institutionId,
              category: dto.category,
              provider: providerKey,
              displayName: dto.displayName.trim(),
              environment: dto.environment,
              isEnabled: dto.isEnabled,
              config: (dto.config ?? {}) as Prisma.InputJsonValue,
              webhookSecretCipher: cipher ?? null,
              lastVerifiedAt: dto.isEnabled ? new Date() : null,
            },
          });

      await this.auditLogs.record(
        {
          tenantId: tenantId!,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'INTEGRATION.CONFIGURED',
          resourceType: 'IntegrationConfig',
          resourceId: saved.id,
          metadata: { provider: saved.provider, environment: saved.environment, isEnabled: saved.isEnabled },
        },
        tx,
      );

      return {
        id: saved.id,
        tenantId: saved.tenantId,
        institutionId: saved.institutionId,
        category: saved.category,
        provider: saved.provider,
        displayName: saved.displayName,
        environment: saved.environment,
        isEnabled: saved.isEnabled,
        config: (saved.config as Record<string, unknown>) ?? {},
        hasWebhookSecret: Boolean(saved.webhookSecretCipher),
        lastVerifiedAt: saved.lastVerifiedAt,
        updatedAt: saved.updatedAt,
      };
    });
  }

  /**
   * Cryptographically verified inbound payment gateway webhook.
   * Never trusts unsigned payloads; checks HMAC-SHA256 via timingSafeEqual and guarantees idempotency.
   */
  async handlePaymentWebhook(
    providerRaw: string,
    signatureHeader: string | undefined,
    payload: PaymentWebhookPayloadDto,
  ) {
    const provider = providerRaw.trim().toUpperCase();

    // 1. Check webhook idempotency first
    const duplicate = await this.prisma.withPlatformContext((tx) =>
      tx.paymentWebhookEvent.findUnique({
        where: { provider_externalEventId: { provider, externalEventId: payload.externalEventId } },
      }),
    );
    if (duplicate) {
      return {
        status: 'DUPLICATE_IGNORED',
        eventId: duplicate.id,
        paymentId: duplicate.paymentId,
      };
    }

    // 2. Locate pending payment by normalized providerReference (case-insensitive)
    const payment = await this.prisma.withPlatformContext((tx) =>
      tx.payment.findFirst({
        where: {
          providerReference: { equals: payload.providerReference.trim(), mode: 'insensitive' },
        },
        orderBy: { createdAt: 'desc' },
      }),
    );
    if (!payment) {
      throw new NotFoundException(`No payment matching providerReference "${payload.providerReference}"`);
    }

    // 3. Resolve tenant's configured webhook secret (or platform fallback env secret)
    const config = await this.prisma.withPlatformContext((tx) =>
      tx.integrationConfig.findFirst({
        where: {
          tenantId: payment.tenantId,
          provider,
          isEnabled: true,
        },
        orderBy: { updatedAt: 'desc' },
      }),
    );

    const secret = config?.webhookSecretCipher
      ? this.decryptSecret(config.webhookSecretCipher)
      : process.env.PAYMENT_WEBHOOK_SECRET || null;

    if (!secret) {
      throw new UnauthorizedException(`No active webhook signing secret configured for ${provider}`);
    }

    const expectedHex = IntegrationsService.computeWebhookSignature(secret, provider, payload);
    const providedHex = (signatureHeader ?? '').trim().toLowerCase();

    const sigValid =
      providedHex.length === expectedHex.length &&
      /^[0-9a-f]+$/i.test(providedHex) &&
      timingSafeEqual(Buffer.from(providedHex, 'hex'), Buffer.from(expectedHex, 'hex'));

    if (!sigValid) {
      // Commit rejected webhook event & security audit log BEFORE throwing 401
      await this.prisma.withPlatformContext(async (tx) => {
        await tx.paymentWebhookEvent.create({
          data: {
            tenantId: payment.tenantId,
            provider,
            externalEventId: payload.externalEventId,
            paymentId: payment.id,
            signatureValid: false,
            status: 'REJECTED_SIGNATURE',
            payload: payload as unknown as Prisma.InputJsonValue,
          },
        });
        await this.auditLogs.record(
          {
            tenantId: payment.tenantId,
            institutionId: payment.institutionId,
            action: 'SECURITY.INVALID_WEBHOOK_SIGNATURE',
            resourceType: 'Payment',
            resourceId: payment.id,
            metadata: { provider, externalEventId: payload.externalEventId },
          },
          tx,
        );
      });
      throw new UnauthorizedException('Invalid HMAC-SHA256 webhook signature');
    }

    const statusUpper = payload.status.trim().toUpperCase();
    const targetSettlement =
      statusUpper === 'SETTLED' || statusUpper === 'SUCCESS' || statusUpper === 'COMPLETED'
        ? SettlementStatus.SETTLED
        : SettlementStatus.FAILED;

    return this.prisma.withTenantContext(payment.tenantId, async (tx) => {
      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          settlementStatus: targetSettlement,
          externalTransactionId:
            payload.externalTransactionId?.trim() || `wh_${payload.externalEventId}`,
          settledAt: targetSettlement === SettlementStatus.SETTLED ? new Date() : null,
        },
      });

      const evt = await tx.paymentWebhookEvent.create({
        data: {
          tenantId: payment.tenantId,
          provider,
          externalEventId: payload.externalEventId,
          paymentId: payment.id,
          signatureValid: true,
          status: 'PROCESSED',
          payload: payload as unknown as Prisma.InputJsonValue,
        },
      });

      await this.auditLogs.record(
        {
          tenantId: payment.tenantId,
          institutionId: payment.institutionId,
          action: 'PAYMENT.WEBHOOK_SETTLED',
          resourceType: 'Payment',
          resourceId: payment.id,
          metadata: {
            provider,
            externalEventId: payload.externalEventId,
            settlementStatus: targetSettlement,
          },
        },
        tx,
      );

      return {
        status: 'PROCESSED',
        eventId: evt.id,
        paymentId: updatedPayment.id,
        settlementStatus: updatedPayment.settlementStatus,
      };
    });
  }
}
