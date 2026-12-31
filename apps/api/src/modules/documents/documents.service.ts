import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { DocumentOwnerType, Prisma } from '@prisma/client';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MAX_FILE_SIZE_BYTES, RegisterDocumentDto } from './dto/documents.dto';

const ALLOWED_MIME_TYPES = new Set<string>([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const PRIVATE_STORAGE_ROOT = path.resolve(process.cwd(), '.private-storage');

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private getSigningSecret(): string {
    return (
      process.env.DOCUMENT_SIGNING_SECRET ||
      process.env.JWT_ACCESS_SECRET ||
      'zamedu-dev-private-doc-signing-key'
    );
  }

  private sanitizeFileName(raw: string): string {
    const base = raw.replace(/^.*[/\\]/, '').replace(/[^a-zA-Z0-9._-]/g, '_');
    const clean = base.replace(/^\.+/, '');
    if (!clean) {
      throw new BadRequestException('Invalid file name');
    }
    return clean.slice(0, 160);
  }

  private resolveSafeLocalPath(storageKey: string): string {
    const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, '');
    const fullPath = path.resolve(PRIVATE_STORAGE_ROOT, normalized);
    if (!fullPath.startsWith(PRIVATE_STORAGE_ROOT + path.sep)) {
      throw new ForbiddenException('Invalid document storage path');
    }
    return fullPath;
  }

  private persistPrivateBytes(storageKey: string, contentBase64?: string): void {
    if (!contentBase64) return;
    const provider = process.env.OBJECT_STORAGE_PROVIDER || 'LOCAL_PRIVATE';
    if (provider !== 'LOCAL_PRIVATE' && provider !== 'CLOUDFLARE_R2') {
      return;
    }
    const buffer = Buffer.from(contentBase64, 'base64');
    if (buffer.byteLength > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException('Decoded file size exceeds maximum 10 MB limit.');
    }
    const fullPath = this.resolveSafeLocalPath(storageKey);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, buffer);
  }

  async listDocuments(
    ctx: VerifiedTenantContext,
    params: { institutionId?: string; ownerType?: DocumentOwnerType; ownerId?: string },
  ) {
    if (ctx.isPlatformScope && !ctx.tenantId) {
      return this.prisma.withPlatformContext((tx) =>
        tx.document.findMany({
          where: {
            ...(params.institutionId ? { institutionId: params.institutionId } : {}),
            ...(params.ownerType ? { ownerType: params.ownerType } : {}),
            ...(params.ownerId ? { ownerId: params.ownerId } : {}),
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
      );
    }
    if (!ctx.tenantId) throw new ForbiddenException('Active tenant context is required');
    return this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.document.findMany({
        where: {
          tenantId: ctx.tenantId!,
          ...(params.institutionId ? { institutionId: params.institutionId } : {}),
          ...(params.ownerType ? { ownerType: params.ownerType } : {}),
          ...(params.ownerId ? { ownerId: params.ownerId } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async registerDocument(
    dto: RegisterDocumentDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const mime = dto.mimeType.trim().toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      throw new BadRequestException(
        `File type "${mime}" is not permitted. Allowed types: PDF, PNG, JPEG, WEBP, CSV, DOCX, XLSX.`,
      );
    }
    if (dto.sizeBytes > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException('File size exceeds maximum 10 MB limit.');
    }

    let tenantId = ctx.tenantId;
    let institutionId = dto.institutionId ?? ctx.institutionId ?? undefined;

    if (!tenantId && ctx.isPlatformScope && institutionId) {
      const inst = await this.prisma.withPlatformContext((tx) =>
        tx.institution.findUnique({ where: { id: institutionId } }),
      );
      if (!inst) throw new NotFoundException('Institution not found');
      tenantId = inst.tenantId;
    }
    if (!tenantId) throw new BadRequestException('Tenant context or institutionId is required');

    const safeFileName = this.sanitizeFileName(dto.fileName);
    const bytes = dto.contentBase64 ? Buffer.from(dto.contentBase64, 'base64') : null;
    if (bytes && bytes.byteLength > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException('Decoded file size exceeds maximum 10 MB limit.');
    }

    const checksum = createHash('sha256')
      .update(bytes ?? `${safeFileName}:${dto.sizeBytes}:${Date.now()}`)
      .digest('hex');

    const storageProvider = process.env.OBJECT_STORAGE_PROVIDER || 'LOCAL_PRIVATE';

    return this.prisma.withTenantContext(tenantId, async (tx) => {
      if (!institutionId) {
        const insts = await tx.institution.findMany({ where: { tenantId: tenantId! }, take: 2 });
        if (insts.length !== 1) throw new BadRequestException('institutionId is required');
        institutionId = insts[0].id;
      }

      const storageKey = `tenants/${tenantId}/${institutionId}/${dto.ownerType.toLowerCase()}/${randomUUID()}-${safeFileName}`;
      this.persistPrivateBytes(storageKey, dto.contentBase64);

      const doc = await tx.document.create({
        data: {
          tenantId: tenantId!,
          institutionId,
          ownerType: dto.ownerType,
          ownerId: dto.ownerId ?? null,
          fileName: safeFileName,
          mimeType: mime,
          sizeBytes: bytes ? bytes.byteLength : dto.sizeBytes,
          storageProvider,
          storageKey,
          storageAccessScope: 'PRIVATE',
          sha256Checksum: checksum,
          uploadedByUserId: actor.id,
          isConfidential: Boolean(dto.isConfidential),
        },
      });

      await this.auditLogs.record(
        {
          tenantId: tenantId!,
          institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'DOCUMENT.UPLOADED',
          resourceType: 'Document',
          resourceId: doc.id,
          metadata: {
            fileName: safeFileName,
            mimeType: mime,
            sizeBytes: doc.sizeBytes,
            isConfidential: doc.isConfidential,
          },
        },
        tx,
      );

      return doc;
    });
  }

  async createSignedDownloadUrl(
    documentId: string,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
    ttlSeconds = 300,
  ) {
    const tenantId = ctx.tenantId;
    if (!ctx.isPlatformScope && !tenantId) {
      throw new ForbiddenException('Active tenant context is required');
    }

    const runner =
      ctx.isPlatformScope && !tenantId
        ? <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
          this.prisma.withPlatformContext(fn)
        : <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) => {
            if (!tenantId) {
              throw new ForbiddenException('Active tenant context is required');
            }
            return this.prisma.withTenantContext(tenantId, fn);
          };

    const doc = await runner(async (tx) => {
      const found = await tx.document.findUnique({ where: { id: documentId } });
      if (!found) throw new NotFoundException('Document not found');
      await this.auditLogs.record(
        {
          tenantId: found.tenantId,
          institutionId: found.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'DOCUMENT.SIGNED_URL_ISSUED',
          resourceType: 'Document',
          resourceId: found.id,
          metadata: { fileName: found.fileName, ttlSeconds },
        },
        tx,
      );
      return found;
    });

    const exp = Math.floor(Date.now() / 1000) + Math.min(900, Math.max(60, ttlSeconds));
    const payload = Buffer.from(
      JSON.stringify({ id: doc.id, tid: doc.tenantId, exp }),
      'utf8',
    ).toString('base64url');
    const sig = createHmac('sha256', this.getSigningSecret()).update(payload).digest('base64url');
    const token = `${payload}.${sig}`;
    return {
      documentId: doc.id,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      expiresAt: new Date(exp * 1000).toISOString(),
      downloadUrl: `/api/v1/documents/download/${token}`,
    };
  }

  async readBySignedToken(token: string) {
    const parts = token.split('.');
    if (parts.length !== 2) {
      throw new UnauthorizedException('Invalid document download token');
    }
    const [payload, providedSig] = parts;
    const expectedSig = createHmac('sha256', this.getSigningSecret())
      .update(payload)
      .digest('base64url');

    const a = Buffer.from(providedSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid document download signature');
    }

    let decoded: { id: string; tid: string; exp: number };
    try {
      decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    } catch {
      throw new UnauthorizedException('Malformed download token');
    }

    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      throw new UnauthorizedException('Document download link has expired');
    }

    const doc = await this.prisma.withTenantContext(decoded.tid, (tx) =>
      tx.document.findUnique({ where: { id: decoded.id } }),
    );
    if (!doc) throw new NotFoundException('Document not found');

    const fullPath = this.resolveSafeLocalPath(doc.storageKey);
    if (!fs.existsSync(fullPath)) {
      throw new NotFoundException('Document binary content is not stored on this node');
    }

    return {
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      buffer: fs.readFileSync(fullPath),
    };
  }
}
