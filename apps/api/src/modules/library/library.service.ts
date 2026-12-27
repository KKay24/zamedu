import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CopyrightComplaintStatus,
  DigitalLoanStatus,
  LibraryAccessAction,
  LibraryAccessMode,
  LibraryAudienceType,
  LibraryFileStatus,
  LibraryResourceStatus,
  Prisma,
  ReservationStatus,
} from '@prisma/client';
import { PERMISSIONS } from '@zamedu/types';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  AddReadingListItemDto,
  AssignReadingListDto,
  BorrowResourceDto,
  CreateAuthorDto,
  CreateBookmarkDto,
  CreateCategoryDto,
  CreateCollectionDto,
  CreateCopyrightComplaintDto,
  CreateLibraryResourceDto,
  CreatePublisherDto,
  CreateReadingListDto,
  ListLibraryResourcesQueryDto,
  RequestPresignedUploadDto,
  ResolveComplaintDto,
  ResourceLicenceInputDto,
  ReviewResourceDto,
  UpdateLibraryResourceDto,
  UpdateLibrarySettingsDto,
  UpdateReadingProgressDto,
  UploadLibraryFileDto,
} from './dto/library.dto';
import { LibraryStorageAdapter } from './storage/library-storage.adapter';
import { MalwareScannerAdapter } from './storage/malware-scanner.adapter';

interface ScopeIds {
  tenantId: string;
  institutionId: string;
}

function serializeBigInt<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, v) => (typeof v === 'bigint' ? Number(v) : v)),
  ) as T;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

@Injectable()
export class LibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly storage: LibraryStorageAdapter,
    private readonly malwareScanner: MalwareScannerAdapter,
  ) {}

  private isStaffManager(ctx: VerifiedTenantContext): boolean {
    return (
      ctx.permissions.has(PERMISSIONS.LIBRARY_RESOURCE_EDIT) ||
      ctx.permissions.has(PERMISSIONS.LIBRARY_RESOURCE_APPROVE) ||
      ctx.permissions.has(PERMISSIONS.LIBRARY_SETTINGS_MANAGE) ||
      ctx.permissions.has(PERMISSIONS.LIBRARY_RESOURCE_MANAGE_LICENCE)
    );
  }

  private isTeacherRole(ctx: VerifiedTenantContext): boolean {
    return (
      !this.isStaffManager(ctx) &&
      ctx.permissions.has(PERMISSIONS.LIBRARY_READING_LIST_CREATE)
    );
  }

  private isParentOnly(ctx: VerifiedTenantContext): boolean {
    return (
      !this.isStaffManager(ctx) &&
      !this.isTeacherRole(ctx) &&
      !ctx.permissions.has(PERMISSIONS.LIBRARY_RESOURCE_DOWNLOAD)
    );
  }

  private isStudentOnly(ctx: VerifiedTenantContext): boolean {
    return (
      !this.isStaffManager(ctx) &&
      !this.isTeacherRole(ctx) &&
      !this.isParentOnly(ctx)
    );
  }

  private async resolveScope(ctx: VerifiedTenantContext): Promise<ScopeIds> {
    if (!ctx.tenantId) {
      throw new ForbiddenException(
        'An active institution/tenant context is required to access the E-Library.',
      );
    }
    if (ctx.institutionId) {
      return { tenantId: ctx.tenantId, institutionId: ctx.institutionId };
    }
    const inst = await this.prisma.withTenantContext(ctx.tenantId, (tx) =>
      tx.institution.findFirst({
        where: { tenantId: ctx.tenantId!, isActive: true },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      }),
    );
    if (!inst) {
      throw new NotFoundException('No active institution found for this tenant.');
    }
    return { tenantId: ctx.tenantId, institutionId: inst.id };
  }

  private async ensureLibrary(tx: Prisma.TransactionClient, scope: ScopeIds) {
    let lib = await tx.library.findUnique({
      where: {
        tenantId_institutionId: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
        },
      },
    });
    if (!lib) {
      lib = await tx.library.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          name: 'Digital E-Library',
        },
      });
    }
    return lib;
  }

  private assertLicenceValidForRead(resource: {
    status: LibraryResourceStatus;
    copyrightSuspended: boolean;
    licence: {
      isActive: boolean;
      allowOnlineRead: boolean;
      expiresAt: Date | null;
      startsAt: Date | null;
    } | null;
  }, isManager: boolean) {
    if (isManager) return;
    if (resource.status !== LibraryResourceStatus.PUBLISHED) {
      throw new ForbiddenException('This resource is not published.');
    }
    if (resource.copyrightSuspended) {
      throw new ForbiddenException('This resource is currently suspended due to a copyright review.');
    }
    if (resource.licence) {
      const now = new Date();
      if (!resource.licence.isActive) {
        throw new ForbiddenException('The licence for this resource is inactive.');
      }
      if (resource.licence.startsAt && resource.licence.startsAt > now) {
        throw new ForbiddenException('The licence for this resource is not yet active.');
      }
      if (resource.licence.expiresAt && resource.licence.expiresAt <= now) {
        throw new ForbiddenException('The licence for this resource has expired.');
      }
      if (!resource.licence.allowOnlineRead) {
        throw new ForbiddenException('Online reading is not permitted under this resource licence.');
      }
    }
  }

  private async assertAudienceAccess(
    tx: Prisma.TransactionClient,
    scope: ScopeIds,
    resourceId: string,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
    uploadedByUserId: string | null,
  ) {
    if (this.isStaffManager(ctx)) return;
    if (uploadedByUserId && uploadedByUserId === actor.id) return;

    const audiences = await tx.libraryResourceAudience.findMany({
      where: { tenantId: scope.tenantId, resourceId },
    });
    if (audiences.length === 0) return;

    if (audiences.some((a) => a.audienceType === LibraryAudienceType.ALL)) return;
    if (
      this.isTeacherRole(ctx) &&
      audiences.some((a) => a.audienceType === LibraryAudienceType.TEACHERS)
    ) {
      return;
    }
    if (
      this.isParentOnly(ctx) &&
      audiences.some((a) => a.audienceType === LibraryAudienceType.PARENTS)
    ) {
      return;
    }
    if (this.isStudentOnly(ctx)) {
      if (audiences.some((a) => a.audienceType === LibraryAudienceType.STUDENTS)) return;

      const student = await tx.student.findFirst({
        where: { tenantId: scope.tenantId, institutionId: scope.institutionId, userId: actor.id },
        select: { id: true },
      });
      if (student) {
        const enrolments = await tx.enrollment.findMany({
          where: { tenantId: scope.tenantId, studentId: student.id, status: 'ACTIVE' },
          select: { classGroupId: true, gradeLevelId: true },
        });
        const classIds = new Set(enrolments.map((e) => e.classGroupId).filter(Boolean));
        const gradeIds = new Set(enrolments.map((e) => e.gradeLevelId).filter(Boolean));
        const matches = audiences.some(
          (a) =>
            (a.audienceType === LibraryAudienceType.CLASS_GROUP && a.targetId && classIds.has(a.targetId)) ||
            (a.audienceType === LibraryAudienceType.GRADE_LEVEL && a.targetId && gradeIds.has(a.targetId)),
        );
        if (matches) return;
      }
    }

    throw new ForbiddenException('You are not in the authorised audience for this resource.');
  }

  private async validateInstitutionRefs(
    tx: Prisma.TransactionClient,
    scope: ScopeIds,
    refs: {
      authorId?: string;
      publisherId?: string;
      educationLevelId?: string;
      gradeLevelId?: string;
      classGroupId?: string;
      subjectId?: string;
      programId?: string;
      categoryIds?: string[];
    },
  ) {
    if (refs.authorId) {
      const ok = await tx.resourceAuthor.findFirst({
        where: { id: refs.authorId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!ok) throw new BadRequestException('Author does not belong to this institution.');
    }
    if (refs.publisherId) {
      const ok = await tx.resourcePublisher.findFirst({
        where: { id: refs.publisherId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!ok) throw new BadRequestException('Publisher does not belong to this institution.');
    }
    if (refs.educationLevelId) {
      const ok = await tx.educationLevel.findFirst({
        where: { id: refs.educationLevelId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!ok) throw new BadRequestException('Education level does not belong to this institution.');
    }
    if (refs.gradeLevelId) {
      const ok = await tx.gradeLevel.findFirst({
        where: { id: refs.gradeLevelId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!ok) throw new BadRequestException('Grade level does not belong to this institution.');
    }
    if (refs.classGroupId) {
      const ok = await tx.classGroup.findFirst({
        where: { id: refs.classGroupId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!ok) throw new BadRequestException('Class group does not belong to this institution.');
    }
    if (refs.subjectId) {
      const ok = await tx.subject.findFirst({
        where: { id: refs.subjectId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!ok) throw new BadRequestException('Subject does not belong to this institution.');
    }
    if (refs.programId) {
      const ok = await tx.program.findFirst({
        where: { id: refs.programId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!ok) throw new BadRequestException('Programme does not belong to this institution.');
    }
    if (refs.categoryIds?.length) {
      const count = await tx.resourceCategory.count({
        where: {
          id: { in: refs.categoryIds },
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
        },
      });
      if (count !== new Set(refs.categoryIds).size) {
        throw new BadRequestException('One or more categories do not belong to this institution.');
      }
    }
  }

  // =========================================================================
  // A. Library Settings & Overview
  // =========================================================================
  async getSettings(ctx: VerifiedTenantContext) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      return serializeBigInt(lib);
    });
  }

  async updateSettings(
    dto: UpdateLibrarySettingsDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      const updated = await tx.library.update({
        where: { id: lib.id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.isEnabled !== undefined ? { isEnabled: dto.isEnabled } : {}),
          ...(dto.storageQuotaBytes !== undefined
            ? { storageQuotaBytes: BigInt(Math.round(dto.storageQuotaBytes)) }
            : {}),
          ...(dto.maxFileSizeBytes !== undefined ? { maxFileSizeBytes: dto.maxFileSizeBytes } : {}),
          ...(dto.borrowingEnabled !== undefined ? { borrowingEnabled: dto.borrowingEnabled } : {}),
          ...(dto.defaultLoanDays !== undefined ? { defaultLoanDays: dto.defaultLoanDays } : {}),
          ...(dto.maxActiveLoans !== undefined ? { maxActiveLoans: dto.maxActiveLoans } : {}),
          ...(dto.maxRenewals !== undefined ? { maxRenewals: dto.maxRenewals } : {}),
          ...(dto.allowParentAccess !== undefined ? { allowParentAccess: dto.allowParentAccess } : {}),
          ...(dto.allowTeacherUploads !== undefined ? { allowTeacherUploads: dto.allowTeacherUploads } : {}),
          ...(dto.requireApproval !== undefined ? { requireApproval: dto.requireApproval } : {}),
          ...(dto.maxConcurrentDefault !== undefined
            ? { maxConcurrentDefault: dto.maxConcurrentDefault }
            : {}),
        },
      });
      await this.auditLogs.record(
        {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'LIBRARY.SETTINGS_UPDATED',
          resourceType: 'Library',
          resourceId: updated.id,
          metadata: dto as unknown as Record<string, unknown>,
        },
        tx,
      );
      return serializeBigInt(updated);
    });
  }

  async getDashboard(ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      if (!lib.isEnabled && !this.isStaffManager(ctx)) {
        throw new ForbiddenException('The E-Library is currently disabled for this institution.');
      }
      if (this.isParentOnly(ctx) && !lib.allowParentAccess) {
        throw new ForbiddenException('Parent access to the E-Library is disabled by this institution.');
      }

      const [
        totalPublished,
        pendingApproval,
        suspendedCount,
        activeLoans,
        openComplaints,
        featured,
        recent,
        continueReading,
        collections,
      ] = await Promise.all([
        tx.libraryResource.count({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            status: LibraryResourceStatus.PUBLISHED,
            copyrightSuspended: false,
          },
        }),
        tx.libraryResource.count({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            status: LibraryResourceStatus.PENDING_APPROVAL,
          },
        }),
        tx.libraryResource.count({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            OR: [
              { status: LibraryResourceStatus.SUSPENDED },
              { copyrightSuspended: true },
            ],
          },
        }),
        tx.digitalLoan.count({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            status: DigitalLoanStatus.ACTIVE,
          },
        }),
        tx.copyrightComplaint.count({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            status: { in: [CopyrightComplaintStatus.OPEN, CopyrightComplaintStatus.UNDER_REVIEW] },
          },
        }),
        tx.libraryResource.findMany({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            status: LibraryResourceStatus.PUBLISHED,
            copyrightSuspended: false,
            isFeatured: true,
          },
          include: {
            author: true,
            subject: { select: { id: true, name: true, code: true } },
            files: { select: { id: true, fileName: true, mimeType: true, isPrimary: true, isCover: true, status: true, sizeBytes: true, durationSeconds: true, pageCount: true } },
            licence: true,
          },
          orderBy: { publishedAt: 'desc' },
          take: 6,
        }),
        tx.libraryResource.findMany({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            status: LibraryResourceStatus.PUBLISHED,
            copyrightSuspended: false,
          },
          include: {
            author: true,
            subject: { select: { id: true, name: true, code: true } },
            files: { select: { id: true, fileName: true, mimeType: true, isPrimary: true, isCover: true, status: true, sizeBytes: true, durationSeconds: true, pageCount: true } },
            licence: true,
          },
          orderBy: { publishedAt: 'desc' },
          take: 8,
        }),
        tx.readingProgress.findMany({
          where: {
            tenantId: scope.tenantId,
            userId: actor.id,
            resource: {
              institutionId: scope.institutionId,
              status: LibraryResourceStatus.PUBLISHED,
              copyrightSuspended: false,
            },
          },
          include: {
            resource: {
              include: {
                author: true,
                subject: { select: { id: true, name: true, code: true } },
                files: { select: { id: true, fileName: true, mimeType: true, isPrimary: true, isCover: true, status: true } },
              },
            },
          },
          orderBy: { lastReadAt: 'desc' },
          take: 6,
        }),
        tx.libraryCollection.findMany({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            isPublished: true,
          },
          include: { _count: { select: { items: true } } },
          orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
          take: 6,
        }),
      ]);

      return serializeBigInt({
        library: lib,
        stats: {
          totalPublished,
          pendingApproval: this.isStaffManager(ctx) ? pendingApproval : 0,
          suspendedCount: this.isStaffManager(ctx) ? suspendedCount : 0,
          activeLoans,
          openComplaints: this.isStaffManager(ctx) ? openComplaints : 0,
        },
        featured,
        recent,
        continueReading,
        collections,
      });
    });
  }

  // =========================================================================
  // B. Categories, Authors & Publishers
  // =========================================================================
  async listTaxonomy(ctx: VerifiedTenantContext) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const [categories, authors, publishers, subjects, educationLevels, gradeLevels, classGroups, programs] =
        await Promise.all([
          tx.resourceCategory.findMany({
            where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          }),
          tx.resourceAuthor.findMany({
            where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
            orderBy: { name: 'asc' },
          }),
          tx.resourcePublisher.findMany({
            where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
            orderBy: { name: 'asc' },
          }),
          tx.subject.findMany({
            where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
            select: { id: true, name: true, code: true },
            orderBy: { name: 'asc' },
          }),
          tx.educationLevel.findMany({
            where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
            select: { id: true, name: true, code: true },
            orderBy: { sequence: 'asc' },
          }),
          tx.gradeLevel.findMany({
            where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
            select: { id: true, name: true, code: true },
            orderBy: { sequence: 'asc' },
          }),
          tx.classGroup.findMany({
            where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
            select: { id: true, name: true, code: true },
            orderBy: { name: 'asc' },
          }),
          tx.program.findMany({
            where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
            select: { id: true, name: true, code: true },
            orderBy: { name: 'asc' },
          }),
        ]);
      return {
        categories,
        authors,
        publishers,
        subjects,
        educationLevels,
        gradeLevels,
        classGroups,
        programs,
      };
    });
  }

  async createCategory(dto: CreateCategoryDto, ctx: VerifiedTenantContext) {
    const scope = await this.resolveScope(ctx);
    const slug = slugify(dto.name);
    if (!slug) throw new BadRequestException('Invalid category name');
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      if (dto.parentId) {
        const parent = await tx.resourceCategory.findFirst({
          where: { id: dto.parentId, tenantId: scope.tenantId, institutionId: scope.institutionId },
        });
        if (!parent) throw new BadRequestException('Parent category not found in this institution.');
      }
      const existing = await tx.resourceCategory.findFirst({
        where: { tenantId: scope.tenantId, institutionId: scope.institutionId, slug },
      });
      if (existing) throw new ConflictException('A category with this name already exists.');
      return tx.resourceCategory.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          name: dto.name.trim(),
          slug,
          description: dto.description ?? null,
          parentId: dto.parentId ?? null,
          sortOrder: dto.sortOrder ?? 0,
        },
      });
    });
  }

  async createAuthor(dto: CreateAuthorDto, ctx: VerifiedTenantContext) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.resourceAuthor.upsert({
        where: {
          tenantId_institutionId_name: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            name: dto.name.trim(),
          },
        },
        update: { ...(dto.biography ? { biography: dto.biography } : {}) },
        create: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          name: dto.name.trim(),
          biography: dto.biography ?? null,
        },
      }),
    );
  }

  async createPublisher(dto: CreatePublisherDto, ctx: VerifiedTenantContext) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.resourcePublisher.upsert({
        where: {
          tenantId_institutionId_name: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            name: dto.name.trim(),
          },
        },
        update: {
          ...(dto.website ? { website: dto.website } : {}),
          ...(dto.country ? { country: dto.country } : {}),
        },
        create: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          name: dto.name.trim(),
          website: dto.website ?? null,
          country: dto.country ?? null,
        },
      }),
    );
  }

  // =========================================================================
  // C. Resource Catalogue, CRUD, Search & Workflow
  // =========================================================================
  async listResources(
    query: ListLibraryResourcesQueryDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    const page = query.page ?? 1;
    const limit = query.limit ?? 24;
    const isManager = this.isStaffManager(ctx);
    const now = new Date();

    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      if (!lib.isEnabled && !isManager) {
        throw new ForbiddenException('The E-Library is currently disabled for this institution.');
      }
      if (this.isParentOnly(ctx) && !lib.allowParentAccess) {
        throw new ForbiddenException('Parent access to the E-Library is disabled by this institution.');
      }

      const where: Prisma.LibraryResourceWhereInput = {
        tenantId: scope.tenantId,
        institutionId: scope.institutionId,
      };

      if (isManager) {
        if (query.status) where.status = query.status;
      } else if (this.isTeacherRole(ctx)) {
        if (query.status === LibraryResourceStatus.DRAFT || query.status === LibraryResourceStatus.PENDING_APPROVAL) {
          where.status = query.status;
          where.uploadedByUserId = actor.id;
        } else {
          where.OR = [
            {
              status: LibraryResourceStatus.PUBLISHED,
              copyrightSuspended: false,
            },
            { uploadedByUserId: actor.id },
          ];
        }
      } else {
        // Students and parents: strictly published, non-suspended, active non-expired licences only
        where.status = LibraryResourceStatus.PUBLISHED;
        where.copyrightSuspended = false;
        where.AND = [
          {
            OR: [
              { licence: null },
              {
                licence: {
                  isActive: true,
                  allowOnlineRead: true,
                  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
                },
              },
            ],
          },
        ];
      }

      if (query.resourceType) where.resourceType = query.resourceType;
      if (query.format) where.format = query.format;
      if (query.subjectId) where.subjectId = query.subjectId;
      if (query.educationLevelId) where.educationLevelId = query.educationLevelId;
      if (query.gradeLevelId) where.gradeLevelId = query.gradeLevelId;
      if (query.programId) where.programId = query.programId;
      if (query.featured === 'true') where.isFeatured = true;
      if (query.categoryId) {
        where.categoryLinks = { some: { categoryId: query.categoryId } };
      }
      if (query.search?.trim()) {
        const s = query.search.trim();
        const searchCond: Prisma.LibraryResourceWhereInput = {
          OR: [
            { title: { contains: s, mode: 'insensitive' } },
            { subtitle: { contains: s, mode: 'insensitive' } },
            { description: { contains: s, mode: 'insensitive' } },
            { authorText: { contains: s, mode: 'insensitive' } },
            { isbn: { contains: s, mode: 'insensitive' } },
            { examBoard: { contains: s, mode: 'insensitive' } },
            { author: { name: { contains: s, mode: 'insensitive' } } },
            { tagLinks: { some: { tag: { contains: s, mode: 'insensitive' } } } },
          ],
        };
        where.AND = [...(Array.isArray(where.AND) ? where.AND : []), searchCond];
      }

      const [total, items] = await Promise.all([
        tx.libraryResource.count({ where }),
        tx.libraryResource.findMany({
          where,
          include: {
            author: true,
            publisher: true,
            subject: { select: { id: true, name: true, code: true } },
            educationLevel: { select: { id: true, name: true, code: true } },
            gradeLevel: { select: { id: true, name: true, code: true } },
            program: { select: { id: true, name: true, code: true } },
            categoryLinks: { include: { category: true } },
            tagLinks: true,
            audiences: true,
            licence: true,
            files: {
              select: {
                id: true,
                fileName: true,
                mimeType: true,
                fileExtension: true,
                sizeBytes: true,
                status: true,
                scanStatus: true,
                isPrimary: true,
                isCover: true,
                durationSeconds: true,
                pageCount: true,
              },
            },
            _count: {
              select: {
                loans: { where: { status: DigitalLoanStatus.ACTIVE } },
                reservations: { where: { status: ReservationStatus.WAITING } },
              },
            },
          },
          orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);

      return serializeBigInt({
        data: items,
        meta: {
          total,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      });
    });
  }

  async getResourceDetail(
    resourceId: string,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    const isManager = this.isStaffManager(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const resource = await tx.libraryResource.findFirst({
        where: {
          id: resourceId,
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
        },
        include: {
          author: true,
          publisher: true,
          subject: { select: { id: true, name: true, code: true } },
          educationLevel: { select: { id: true, name: true, code: true } },
          gradeLevel: { select: { id: true, name: true, code: true } },
          classGroup: { select: { id: true, name: true, code: true } },
          program: { select: { id: true, name: true, code: true } },
          categoryLinks: { include: { category: true } },
          tagLinks: true,
          audiences: true,
          licence: true,
          files: {
            select: {
              id: true,
              fileName: true,
              mimeType: true,
              fileExtension: true,
              sizeBytes: true,
              sha256Checksum: true,
              status: true,
              scanStatus: true,
              scanDetail: true,
              isPrimary: true,
              isCover: true,
              durationSeconds: true,
              pageCount: true,
              createdAt: true,
            },
          },
          complaints: isManager ? { orderBy: { createdAt: 'desc' } } : false,
        },
      });
      if (!resource) throw new NotFoundException('Library resource not found.');

      const isOwner = resource.uploadedByUserId === actor.id;
      this.assertLicenceValidForRead(resource, isManager || isOwner);
      await this.assertAudienceAccess(tx, scope, resource.id, ctx, actor, resource.uploadedByUserId);

      const [progress, bookmarks, activeLoan, activeLoansCount] = await Promise.all([
        tx.readingProgress.findUnique({
          where: {
            tenantId_userId_resourceId: {
              tenantId: scope.tenantId,
              userId: actor.id,
              resourceId: resource.id,
            },
          },
        }),
        tx.libraryBookmark.findMany({
          where: { tenantId: scope.tenantId, userId: actor.id, resourceId: resource.id },
          orderBy: { createdAt: 'desc' },
        }),
        tx.digitalLoan.findFirst({
          where: {
            tenantId: scope.tenantId,
            resourceId: resource.id,
            borrowerUserId: actor.id,
            status: DigitalLoanStatus.ACTIVE,
            dueAt: { gt: new Date() },
          },
        }),
        tx.digitalLoan.count({
          where: {
            tenantId: scope.tenantId,
            resourceId: resource.id,
            status: DigitalLoanStatus.ACTIVE,
            dueAt: { gt: new Date() },
          },
        }),
      ]);

      await tx.libraryResource.update({
        where: { id: resource.id },
        data: { viewCount: { increment: 1 } },
      });
      await tx.resourceAccessLog.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          resourceId: resource.id,
          userId: actor.id,
          action: LibraryAccessAction.VIEW,
        },
      });

      return serializeBigInt({
        resource,
        progress,
        bookmarks,
        activeLoan,
        activeLoansCount,
      });
    });
  }

  async createResource(
    dto: CreateLibraryResourceDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      if (this.isTeacherRole(ctx) && !this.isStaffManager(ctx) && !lib.allowTeacherUploads) {
        throw new ForbiddenException('Teacher uploads are currently disabled by this institution.');
      }

      await this.validateInstitutionRefs(tx, scope, dto);

      const status = dto.submitForApproval
        ? lib.requireApproval && !this.isStaffManager(ctx)
          ? LibraryResourceStatus.PENDING_APPROVAL
          : ctx.permissions.has(PERMISSIONS.LIBRARY_RESOURCE_PUBLISH) && !lib.requireApproval
            ? LibraryResourceStatus.PUBLISHED
            : LibraryResourceStatus.PENDING_APPROVAL
        : LibraryResourceStatus.DRAFT;

      const resource = await tx.libraryResource.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          libraryId: lib.id,
          resourceType: dto.resourceType,
          format: dto.format,
          status,
          title: dto.title.trim(),
          subtitle: dto.subtitle?.trim() ?? null,
          description: dto.description?.trim() ?? null,
          isbn: dto.isbn?.trim() ?? null,
          edition: dto.edition?.trim() ?? null,
          language: dto.language ?? 'en',
          publicationYear: dto.publicationYear ?? null,
          authorId: dto.authorId ?? null,
          authorText: dto.authorText?.trim() ?? null,
          publisherId: dto.publisherId ?? null,
          educationLevelId: dto.educationLevelId ?? null,
          gradeLevelId: dto.gradeLevelId ?? null,
          classGroupId: dto.classGroupId ?? null,
          subjectId: dto.subjectId ?? null,
          programId: dto.programId ?? null,
          examBoard: dto.examBoard?.trim() ?? null,
          examYear: dto.examYear ?? null,
          paperNumber: dto.paperNumber?.trim() ?? null,
          qualification: dto.qualification?.trim() ?? null,
          accessMode: dto.accessMode ?? LibraryAccessMode.ONLINE_ONLY,
          allowDownload: Boolean(dto.allowDownload),
          isFeatured: this.isStaffManager(ctx) ? Boolean(dto.isFeatured) : false,
          uploadedByUserId: actor.id,
          submittedAt: status === LibraryResourceStatus.PENDING_APPROVAL ? new Date() : null,
          publishedAt: status === LibraryResourceStatus.PUBLISHED ? new Date() : null,
          categoryLinks: dto.categoryIds?.length
            ? {
                createMany: {
                  data: Array.from(new Set(dto.categoryIds)).map((categoryId) => ({ categoryId })),
                },
              }
            : undefined,
          tagLinks: dto.tags?.length
            ? {
                createMany: {
                  data: Array.from(
                    new Set(dto.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)),
                  ).map((tag) => ({ tag })),
                },
              }
            : undefined,
          audiences: {
            createMany: {
              data: dto.audiences?.length
                ? dto.audiences.map((a) => ({
                    audienceType: a.audienceType,
                    targetId: a.targetId ?? null,
                  }))
                : [{ audienceType: LibraryAudienceType.ALL, targetId: null }],
            },
          },
          licence: dto.licence
            ? {
                create: {
                  institutionId: scope.institutionId,
                  copyrightOwner: dto.licence.copyrightOwner.trim(),
                  licenceType: dto.licence.licenceType,
                  source: dto.licence.source ?? null,
                  permissionReference: dto.licence.permissionReference ?? null,
                  attribution: dto.licence.attribution ?? null,
                  allowOnlineRead: dto.licence.allowOnlineRead ?? true,
                  allowDownload: dto.licence.allowDownload ?? Boolean(dto.allowDownload),
                  maxConcurrentReaders: dto.licence.maxConcurrentReaders ?? null,
                  startsAt: dto.licence.startsAt ? new Date(dto.licence.startsAt) : null,
                  expiresAt: dto.licence.expiresAt ? new Date(dto.licence.expiresAt) : null,
                  isActive: dto.licence.isActive ?? true,
                },
              }
            : undefined,
        },
        include: {
          author: true,
          publisher: true,
          licence: true,
          categoryLinks: { include: { category: true } },
          tagLinks: true,
          audiences: true,
        },
      });

      await this.auditLogs.record(
        {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'LIBRARY.RESOURCE_CREATED',
          resourceType: 'LibraryResource',
          resourceId: resource.id,
          metadata: { title: resource.title, status: resource.status, resourceType: resource.resourceType },
        },
        tx,
      );

      return serializeBigInt(resource);
    });
  }

  async updateResource(
    resourceId: string,
    dto: UpdateLibraryResourceDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const existing = await tx.libraryResource.findFirst({
        where: { id: resourceId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!existing) throw new NotFoundException('Library resource not found.');
      if (!this.isStaffManager(ctx) && existing.uploadedByUserId !== actor.id) {
        throw new ForbiddenException('You do not have permission to edit this resource.');
      }

      await this.validateInstitutionRefs(tx, scope, dto);

      if (dto.categoryIds) {
        await tx.resourceCategoryLink.deleteMany({
          where: { tenantId: scope.tenantId, resourceId },
        });
        if (dto.categoryIds.length > 0) {
          await tx.resourceCategoryLink.createMany({
            data: Array.from(new Set(dto.categoryIds)).map((categoryId) => ({
              tenantId: scope.tenantId,
              resourceId,
              categoryId,
            })),
          });
        }
      }
      if (dto.tags) {
        await tx.resourceTagLink.deleteMany({
          where: { tenantId: scope.tenantId, resourceId },
        });
        const cleanTags = Array.from(
          new Set(dto.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)),
        );
        if (cleanTags.length > 0) {
          await tx.resourceTagLink.createMany({
            data: cleanTags.map((tag) => ({ tenantId: scope.tenantId, resourceId, tag })),
          });
        }
      }
      if (dto.audiences) {
        await tx.libraryResourceAudience.deleteMany({
          where: { tenantId: scope.tenantId, resourceId },
        });
        if (dto.audiences.length > 0) {
          await tx.libraryResourceAudience.createMany({
            data: dto.audiences.map((a) => ({
              tenantId: scope.tenantId,
              resourceId,
              audienceType: a.audienceType,
              targetId: a.targetId ?? null,
            })),
          });
        }
      }

      const updated = await tx.libraryResource.update({
        where: { id: resourceId },
        data: {
          ...(dto.resourceType !== undefined ? { resourceType: dto.resourceType } : {}),
          ...(dto.format !== undefined ? { format: dto.format } : {}),
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.subtitle !== undefined ? { subtitle: dto.subtitle } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.isbn !== undefined ? { isbn: dto.isbn } : {}),
          ...(dto.edition !== undefined ? { edition: dto.edition } : {}),
          ...(dto.language !== undefined ? { language: dto.language } : {}),
          ...(dto.publicationYear !== undefined ? { publicationYear: dto.publicationYear } : {}),
          ...(dto.authorId !== undefined ? { authorId: dto.authorId } : {}),
          ...(dto.authorText !== undefined ? { authorText: dto.authorText } : {}),
          ...(dto.publisherId !== undefined ? { publisherId: dto.publisherId } : {}),
          ...(dto.educationLevelId !== undefined ? { educationLevelId: dto.educationLevelId } : {}),
          ...(dto.gradeLevelId !== undefined ? { gradeLevelId: dto.gradeLevelId } : {}),
          ...(dto.classGroupId !== undefined ? { classGroupId: dto.classGroupId } : {}),
          ...(dto.subjectId !== undefined ? { subjectId: dto.subjectId } : {}),
          ...(dto.programId !== undefined ? { programId: dto.programId } : {}),
          ...(dto.examBoard !== undefined ? { examBoard: dto.examBoard } : {}),
          ...(dto.examYear !== undefined ? { examYear: dto.examYear } : {}),
          ...(dto.paperNumber !== undefined ? { paperNumber: dto.paperNumber } : {}),
          ...(dto.qualification !== undefined ? { qualification: dto.qualification } : {}),
          ...(dto.accessMode !== undefined ? { accessMode: dto.accessMode } : {}),
          ...(dto.allowDownload !== undefined ? { allowDownload: dto.allowDownload } : {}),
          ...(dto.isFeatured !== undefined && this.isStaffManager(ctx)
            ? { isFeatured: dto.isFeatured }
            : {}),
        },
        include: { author: true, publisher: true, licence: true, categoryLinks: { include: { category: true } }, tagLinks: true, audiences: true },
      });

      await this.auditLogs.record(
        {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'LIBRARY.RESOURCE_UPDATED',
          resourceType: 'LibraryResource',
          resourceId,
        },
        tx,
      );
      return serializeBigInt(updated);
    });
  }

  async transitionResourceStatus(
    resourceId: string,
    target: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'PUBLISH' | 'ARCHIVE' | 'SUSPEND',
    dto: ReviewResourceDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const resource = await tx.libraryResource.findFirst({
        where: { id: resourceId, tenantId: scope.tenantId, institutionId: scope.institutionId },
        include: { files: true, licence: true },
      });
      if (!resource) throw new NotFoundException('Library resource not found.');

      let data: Prisma.LibraryResourceUpdateInput = {};
      if (target === 'SUBMIT') {
        if (
          resource.status !== LibraryResourceStatus.DRAFT &&
          resource.status !== LibraryResourceStatus.REJECTED
        ) {
          throw new BadRequestException('Only draft or rejected resources can be submitted for approval.');
        }
        data = { status: LibraryResourceStatus.PENDING_APPROVAL, submittedAt: new Date(), rejectionReason: null };
      } else if (target === 'APPROVE') {
        if (
          resource.status !== LibraryResourceStatus.PENDING_APPROVAL &&
          resource.status !== LibraryResourceStatus.DRAFT
        ) {
          throw new BadRequestException('Resource cannot be approved from its current status.');
        }
        data = {
          status: LibraryResourceStatus.PUBLISHED,
          approvedByUserId: actor.id,
          approvedAt: new Date(),
          publishedAt: new Date(),
          rejectionReason: null,
        };
      } else if (target === 'REJECT') {
        if (resource.status !== LibraryResourceStatus.PENDING_APPROVAL) {
          throw new BadRequestException('Only pending resources can be rejected.');
        }
        data = {
          status: LibraryResourceStatus.REJECTED,
          rejectionReason: dto.reason ?? 'Returned for metadata or licence revisions.',
        };
      } else if (target === 'PUBLISH') {
        if (resource.copyrightSuspended) {
          throw new BadRequestException('Cannot publish a resource suspended for copyright review.');
        }
        if (resource.licence && resource.licence.expiresAt && resource.licence.expiresAt <= new Date()) {
          throw new BadRequestException('Cannot publish a resource whose licence has expired.');
        }
        data = {
          status: LibraryResourceStatus.PUBLISHED,
          publishedAt: new Date(),
          approvedByUserId: resource.approvedByUserId ?? actor.id,
          approvedAt: resource.approvedAt ?? new Date(),
        };
      } else if (target === 'ARCHIVE') {
        data = { status: LibraryResourceStatus.ARCHIVED, archivedAt: new Date() };
      } else if (target === 'SUSPEND') {
        data = { status: LibraryResourceStatus.SUSPENDED, copyrightSuspended: true, rejectionReason: dto.reason ?? 'Suspended by administrator.' };
      }

      const updated = await tx.libraryResource.update({ where: { id: resourceId }, data });

      await this.auditLogs.record(
        {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: `LIBRARY.RESOURCE_${target}`,
          resourceType: 'LibraryResource',
          resourceId,
          metadata: { from: resource.status, to: updated.status, reason: dto.reason },
        },
        tx,
      );

      return serializeBigInt(updated);
    });
  }

  // =========================================================================
  // D. File Uploads, Malware Scanning, Quarantine & Signed Stream/Download
  // =========================================================================
  async requestPresignedUpload(
    resourceId: string,
    dto: RequestPresignedUploadDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const resource = await tx.libraryResource.findFirst({
        where: { id: resourceId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!resource) throw new NotFoundException('Library resource not found.');
      if (!this.isStaffManager(ctx) && resource.uploadedByUserId !== actor.id) {
        throw new ForbiddenException('Not authorised to upload files for this resource.');
      }
      return this.storage.createPresignedUploadToken({
        tenantId: scope.tenantId,
        institutionId: scope.institutionId,
        resourceId,
        userId: actor.id,
        fileName: dto.fileName,
        mimeType: dto.mimeType,
      });
    });
  }

  async uploadFile(
    resourceId: string,
    dto: UploadLibraryFileDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    const buffer = Buffer.from(dto.contentBase64, 'base64');

    const { mimeType, extension } = this.storage.validateMimeAndSignature(
      dto.mimeType,
      dto.fileName,
      buffer,
      Boolean(dto.isCover),
    );
    const scan = await this.malwareScanner.scanBuffer(buffer, dto.fileName, mimeType);
    const quarantined = scan.status !== 'CLEAN';
    const checksum = this.storage.computeSha256(buffer);

    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      const resource = await tx.libraryResource.findFirst({
        where: { id: resourceId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!resource) throw new NotFoundException('Library resource not found.');
      if (!this.isStaffManager(ctx) && resource.uploadedByUserId !== actor.id) {
        throw new ForbiddenException('Not authorised to upload files for this resource.');
      }

      if (buffer.byteLength > lib.maxFileSizeBytes) {
        throw new BadRequestException(
          `File size (${buffer.byteLength} bytes) exceeds institution limit (${lib.maxFileSizeBytes} bytes).`,
        );
      }

      if (lib.storageUsedBytes + BigInt(buffer.byteLength) > lib.storageQuotaBytes) {
        throw new ForbiddenException(
          'Institution E-Library storage quota reached. Please ask your administrator to increase storage capacity.',
        );
      }

      const storageKey = this.storage.buildStorageKey(
        scope.tenantId,
        scope.institutionId,
        resourceId,
        dto.fileName,
        quarantined,
      );
      this.storage.putObject(storageKey, buffer);

      const safeFileName = this.storage.sanitizeFileName(dto.fileName);

      if (!dto.isCover && !quarantined) {
        await tx.resourceFile.updateMany({
          where: { tenantId: scope.tenantId, resourceId, isCover: false, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      const file = await tx.resourceFile.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          resourceId,
          storageProvider: this.storage.providerName,
          storageKey,
          fileName: safeFileName,
          mimeType,
          fileExtension: extension,
          sizeBytes: BigInt(buffer.byteLength),
          sha256Checksum: checksum,
          status: quarantined ? LibraryFileStatus.QUARANTINED : LibraryFileStatus.READY,
          scanStatus: scan.status,
          scanDetail: `${scan.engine}: ${scan.detail ?? ''}`.slice(0, 400),
          isPrimary: !dto.isCover,
          isCover: Boolean(dto.isCover),
          durationSeconds: dto.durationSeconds ?? null,
          pageCount: dto.pageCount ?? null,
          uploadedByUserId: actor.id,
        },
      });

      await tx.library.update({
        where: { id: lib.id },
        data: { storageUsedBytes: { increment: BigInt(buffer.byteLength) } },
      });

      await this.auditLogs.record(
        {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: quarantined ? 'LIBRARY.FILE_QUARANTINED' : 'LIBRARY.FILE_UPLOADED',
          resourceType: 'ResourceFile',
          resourceId: file.id,
          metadata: {
            resourceId,
            fileName: safeFileName,
            mimeType,
            sizeBytes: buffer.byteLength,
            scanStatus: scan.status,
            sha256Checksum: checksum,
          },
        },
        tx,
      );

      return serializeBigInt(file);
    });
  }

  async createSignedMediaUrl(
    resourceId: string,
    fileId: string,
    action: 'stream' | 'download',
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
    baseUrl: string,
  ) {
    const scope = await this.resolveScope(ctx);
    const isManager = this.isStaffManager(ctx);

    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      const resource = await tx.libraryResource.findFirst({
        where: { id: resourceId, tenantId: scope.tenantId, institutionId: scope.institutionId },
        include: { licence: true },
      });
      if (!resource) throw new NotFoundException('Library resource not found.');

      const isOwner = resource.uploadedByUserId === actor.id;
      this.assertLicenceValidForRead(resource, isManager || isOwner);
      await this.assertAudienceAccess(tx, scope, resource.id, ctx, actor, resource.uploadedByUserId);

      const file = await tx.resourceFile.findFirst({
        where: {
          id: fileId,
          resourceId,
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
        },
      });
      if (!file) throw new NotFoundException('Resource file not found.');
      if (file.status !== LibraryFileStatus.READY) {
        throw new ForbiddenException(
          file.status === LibraryFileStatus.QUARANTINED
            ? 'This file is quarantined and cannot be accessed.'
            : 'This file is not ready for access.',
        );
      }

      if (action === 'download' && !isManager) {
        if (!ctx.permissions.has(PERMISSIONS.LIBRARY_RESOURCE_DOWNLOAD)) {
          throw new ForbiddenException('You do not have permission to download library resources.');
        }
        if (!resource.allowDownload) {
          throw new ForbiddenException('Downloading is disabled for this resource.');
        }
        if (resource.licence && !resource.licence.allowDownload) {
          throw new ForbiddenException('Downloading is prohibited by this resource copyright licence.');
        }
      }

      if (
        !isManager &&
        !file.isCover &&
        resource.accessMode === LibraryAccessMode.BORROW_REQUIRED &&
        lib.borrowingEnabled
      ) {
        const activeLoan = await tx.digitalLoan.findFirst({
          where: {
            tenantId: scope.tenantId,
            resourceId: resource.id,
            borrowerUserId: actor.id,
            status: DigitalLoanStatus.ACTIVE,
            dueAt: { gt: new Date() },
          },
        });
        if (!activeLoan) {
          throw new ForbiddenException('You must borrow this resource before opening or downloading it.');
        }
      }

      const { token, expiresAt } = this.storage.signAccessToken(
        {
          t: scope.tenantId,
          i: scope.institutionId,
          r: resourceId,
          f: fileId,
          u: actor.id,
          a: action,
        },
        300,
      );

      if (!file.isCover) {
        if (action === 'download') {
          await tx.libraryResource.update({
            where: { id: resourceId },
            data: { downloadCount: { increment: 1 } },
          });
        }
        await tx.resourceAccessLog.create({
          data: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            resourceId,
            userId: actor.id,
            action:
              action === 'download'
                ? LibraryAccessAction.DOWNLOAD
                : resource.format === 'AUDIO' || resource.format === 'VIDEO'
                  ? LibraryAccessAction.STREAM
                  : LibraryAccessAction.READ,
            bytesServed: file.sizeBytes,
          },
        });
      }

      return {
        url: `${baseUrl}/api/v1/library/media/${encodeURIComponent(token)}`,
        action,
        fileName: file.fileName,
        mimeType: file.mimeType,
        expiresAt,
      };
    });
  }

  async resolveSignedMediaStream(token: string) {
    const payload = this.storage.verifyAccessToken(token);
    return this.prisma.withTenantContext(payload.t, async (tx) => {
      const resource = await tx.libraryResource.findFirst({
        where: { id: payload.r, tenantId: payload.t, institutionId: payload.i },
        include: { licence: true },
      });
      if (!resource) throw new NotFoundException('Resource no longer exists.');
      if (resource.copyrightSuspended) {
        throw new ForbiddenException('Resource suspended for copyright review.');
      }
      if (resource.licence?.expiresAt && resource.licence.expiresAt <= new Date()) {
        throw new ForbiddenException('Resource licence has expired.');
      }

      const file = await tx.resourceFile.findFirst({
        where: { id: payload.f, resourceId: payload.r, tenantId: payload.t, institutionId: payload.i },
      });
      if (!file || file.status !== LibraryFileStatus.READY) {
        throw new ForbiddenException('Resource file is unavailable.');
      }
      if (!this.storage.objectExists(file.storageKey)) {
        throw new NotFoundException('Stored media object not found.');
      }

      const stats = this.storage.getObjectStats(file.storageKey);
      return {
        file,
        stats,
        action: payload.a,
        storageKey: file.storageKey,
      };
    });
  }

  // =========================================================================
  // E. Copyright & Licence Management + Complaints
  // =========================================================================
  async upsertLicence(
    resourceId: string,
    dto: ResourceLicenceInputDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const resource = await tx.libraryResource.findFirst({
        where: { id: resourceId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!resource) throw new NotFoundException('Library resource not found.');

      const licence = await tx.resourceLicence.upsert({
        where: { tenantId_resourceId: { tenantId: scope.tenantId, resourceId } },
        update: {
          copyrightOwner: dto.copyrightOwner.trim(),
          licenceType: dto.licenceType,
          source: dto.source ?? null,
          permissionReference: dto.permissionReference ?? null,
          attribution: dto.attribution ?? null,
          allowOnlineRead: dto.allowOnlineRead ?? true,
          allowDownload: dto.allowDownload ?? false,
          maxConcurrentReaders: dto.maxConcurrentReaders ?? null,
          startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
          isActive: dto.isActive ?? true,
        },
        create: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          resourceId,
          copyrightOwner: dto.copyrightOwner.trim(),
          licenceType: dto.licenceType,
          source: dto.source ?? null,
          permissionReference: dto.permissionReference ?? null,
          attribution: dto.attribution ?? null,
          allowOnlineRead: dto.allowOnlineRead ?? true,
          allowDownload: dto.allowDownload ?? false,
          maxConcurrentReaders: dto.maxConcurrentReaders ?? null,
          startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
          isActive: dto.isActive ?? true,
        },
      });

      // Keep resource-level allowDownload consistent with licence ceiling
      if (!licence.allowDownload && resource.allowDownload) {
        await tx.libraryResource.update({
          where: { id: resourceId },
          data: { allowDownload: false },
        });
      }

      await this.auditLogs.record(
        {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'LIBRARY.LICENCE_UPDATED',
          resourceType: 'ResourceLicence',
          resourceId: licence.id,
          metadata: { resourceId, licenceType: licence.licenceType, allowDownload: licence.allowDownload, expiresAt: licence.expiresAt },
        },
        tx,
      );
      return licence;
    });
  }

  async fileComplaint(
    resourceId: string,
    dto: CreateCopyrightComplaintDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const resource = await tx.libraryResource.findFirst({
        where: { id: resourceId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!resource) throw new NotFoundException('Library resource not found.');

      const complaint = await tx.copyrightComplaint.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          resourceId,
          reportedByUserId: actor.id,
          complainantName: dto.complainantName.trim(),
          complainantEmail: dto.complainantEmail.trim().toLowerCase(),
          reason: dto.reason.trim(),
          evidenceRef: dto.evidenceRef ?? null,
          status: CopyrightComplaintStatus.OPEN,
        },
      });

      if (dto.suspendImmediately && this.isStaffManager(ctx)) {
        await tx.libraryResource.update({
          where: { id: resourceId },
          data: { copyrightSuspended: true, status: LibraryResourceStatus.SUSPENDED },
        });
      }

      await this.auditLogs.record(
        {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'LIBRARY.COPYRIGHT_COMPLAINT_FILED',
          resourceType: 'CopyrightComplaint',
          resourceId: complaint.id,
          metadata: { resourceId, suspended: Boolean(dto.suspendImmediately && this.isStaffManager(ctx)) },
        },
        tx,
      );
      return complaint;
    });
  }

  async listComplaints(ctx: VerifiedTenantContext) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.copyrightComplaint.findMany({
        where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
        include: { resource: { select: { id: true, title: true, status: true, copyrightSuspended: true } } },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }

  async resolveComplaint(
    complaintId: string,
    dto: ResolveComplaintDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const existing = await tx.copyrightComplaint.findFirst({
        where: { id: complaintId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!existing) throw new NotFoundException('Copyright complaint not found.');

      const updated = await tx.copyrightComplaint.update({
        where: { id: complaintId },
        data: {
          status: dto.status,
          resolutionNote: dto.resolutionNote ?? null,
          resolvedByUserId: actor.id,
          resolvedAt: new Date(),
        },
      });

      if (dto.unsuspendResource) {
        await tx.libraryResource.update({
          where: { id: existing.resourceId },
          data: { copyrightSuspended: false, status: LibraryResourceStatus.PUBLISHED },
        });
      }

      await this.auditLogs.record(
        {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          actorUserId: actor.id,
          actorEmail: actor.email,
          action: 'LIBRARY.COPYRIGHT_COMPLAINT_RESOLVED',
          resourceType: 'CopyrightComplaint',
          resourceId: complaintId,
          metadata: { status: dto.status, unsuspendResource: Boolean(dto.unsuspendResource) },
        },
        tx,
      );
      return updated;
    });
  }

  // =========================================================================
  // F. Reading Progress, Bookmarks, Bookshelf & History
  // =========================================================================
  async upsertReadingProgress(
    resourceId: string,
    dto: UpdateReadingProgressDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const resource = await tx.libraryResource.findFirst({
        where: { id: resourceId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!resource) throw new NotFoundException('Library resource not found.');

      const existing = await tx.readingProgress.findUnique({
        where: {
          tenantId_userId_resourceId: {
            tenantId: scope.tenantId,
            userId: actor.id,
            resourceId,
          },
        },
      });

      const pct = Math.max(0, Math.min(100, dto.progressPercent));
      const completedAt = pct >= 99 ? existing?.completedAt ?? new Date() : existing?.completedAt ?? null;

      return tx.readingProgress.upsert({
        where: {
          tenantId_userId_resourceId: {
            tenantId: scope.tenantId,
            userId: actor.id,
            resourceId,
          },
        },
        update: {
          progressPercent: pct,
          lastPosition: dto.lastPosition ?? existing?.lastPosition ?? null,
          totalReadingSec: { increment: dto.addedSeconds ?? 0 },
          lastReadAt: new Date(),
          completedAt,
        },
        create: {
          tenantId: scope.tenantId,
          resourceId,
          userId: actor.id,
          progressPercent: pct,
          lastPosition: dto.lastPosition ?? null,
          totalReadingSec: dto.addedSeconds ?? 0,
          lastReadAt: new Date(),
          completedAt,
        },
      });
    });
  }

  async createBookmark(
    resourceId: string,
    dto: CreateBookmarkDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const resource = await tx.libraryResource.findFirst({
        where: { id: resourceId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!resource) throw new NotFoundException('Library resource not found.');
      return tx.libraryBookmark.create({
        data: {
          tenantId: scope.tenantId,
          resourceId,
          userId: actor.id,
          label: dto.label.trim(),
          position: dto.position.trim(),
          note: dto.note ?? null,
        },
      });
    });
  }

  async deleteBookmark(bookmarkId: string, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const existing = await tx.libraryBookmark.findFirst({
        where: { id: bookmarkId, tenantId: scope.tenantId, userId: actor.id },
      });
      if (!existing) throw new NotFoundException('Bookmark not found.');
      await tx.libraryBookmark.delete({ where: { id: bookmarkId } });
      return { deleted: true };
    });
  }

  async getMyBookshelf(ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const [progress, bookmarks, loans, reservations, downloads] = await Promise.all([
        tx.readingProgress.findMany({
          where: {
            tenantId: scope.tenantId,
            userId: actor.id,
            resource: { institutionId: scope.institutionId },
          },
          include: {
            resource: {
              include: {
                author: true,
                subject: { select: { id: true, name: true, code: true } },
                files: { select: { id: true, fileName: true, mimeType: true, isPrimary: true, isCover: true, status: true } },
              },
            },
          },
          orderBy: { lastReadAt: 'desc' },
        }),
        tx.libraryBookmark.findMany({
          where: {
            tenantId: scope.tenantId,
            userId: actor.id,
            resource: { institutionId: scope.institutionId },
          },
          include: {
            resource: { select: { id: true, title: true, format: true, resourceType: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        tx.digitalLoan.findMany({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            borrowerUserId: actor.id,
          },
          include: {
            resource: { select: { id: true, title: true, format: true, resourceType: true } },
          },
          orderBy: { borrowedAt: 'desc' },
        }),
        tx.resourceReservation.findMany({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            userId: actor.id,
          },
          include: {
            resource: { select: { id: true, title: true, format: true, resourceType: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        tx.resourceAccessLog.findMany({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            userId: actor.id,
            action: LibraryAccessAction.DOWNLOAD,
          },
          include: {
            resource: { select: { id: true, title: true, format: true, resourceType: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
      ]);

      return serializeBigInt({ progress, bookmarks, loans, reservations, downloads });
    });
  }

  // =========================================================================
  // G. Optional Borrowing & Reservations (Atomic Concurrent-Reader Enforcement)
  // =========================================================================
  async borrowResource(
    resourceId: string,
    dto: BorrowResourceDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      if (!lib.borrowingEnabled) {
        throw new BadRequestException('Digital borrowing is disabled for this institution.');
      }

      const resource = await tx.libraryResource.findFirst({
        where: { id: resourceId, tenantId: scope.tenantId, institutionId: scope.institutionId },
        include: { licence: true },
      });
      if (!resource) throw new NotFoundException('Library resource not found.');
      this.assertLicenceValidForRead(resource, false);

      const existing = await tx.digitalLoan.findFirst({
        where: {
          tenantId: scope.tenantId,
          resourceId,
          borrowerUserId: actor.id,
          status: DigitalLoanStatus.ACTIVE,
          dueAt: { gt: new Date() },
        },
      });
      if (existing) {
        throw new ConflictException('You already have an active loan for this resource.');
      }

      const userActiveCount = await tx.digitalLoan.count({
        where: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          borrowerUserId: actor.id,
          status: DigitalLoanStatus.ACTIVE,
          dueAt: { gt: new Date() },
        },
      });
      if (userActiveCount >= lib.maxActiveLoans) {
        throw new BadRequestException(
          `Maximum active loans limit (${lib.maxActiveLoans}) reached. Return a resource first.`,
        );
      }

      const maxConcurrent = resource.licence?.maxConcurrentReaders ?? lib.maxConcurrentDefault;
      if (maxConcurrent) {
        const currentBorrowers = await tx.digitalLoan.count({
          where: {
            tenantId: scope.tenantId,
            resourceId,
            status: DigitalLoanStatus.ACTIVE,
            dueAt: { gt: new Date() },
          },
        });
        if (currentBorrowers >= maxConcurrent) {
          throw new ConflictException(
            `All ${maxConcurrent} concurrent licensed copies are currently borrowed. You may place a reservation instead.`,
          );
        }
      }

      const dueAt = new Date(Date.now() + lib.defaultLoanDays * 24 * 60 * 60 * 1000);
      const loan = await tx.digitalLoan.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          resourceId,
          borrowerUserId: actor.id,
          status: DigitalLoanStatus.ACTIVE,
          dueAt,
          notes: dto.notes ?? null,
        },
        include: { resource: { select: { id: true, title: true } } },
      });

      await tx.resourceReservation.updateMany({
        where: {
          tenantId: scope.tenantId,
          resourceId,
          userId: actor.id,
          status: { in: [ReservationStatus.WAITING, ReservationStatus.AVAILABLE] },
        },
        data: { status: ReservationStatus.FULFILLED },
      });

      await tx.resourceAccessLog.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          resourceId,
          userId: actor.id,
          action: LibraryAccessAction.BORROW,
        },
      });

      return loan;
    });
  }

  async renewLoan(loanId: string, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      const loan = await tx.digitalLoan.findFirst({
        where: { id: loanId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!loan) throw new NotFoundException('Loan not found.');
      if (loan.borrowerUserId !== actor.id && !this.isStaffManager(ctx)) {
        throw new ForbiddenException('Not authorised to renew this loan.');
      }
      if (loan.status !== DigitalLoanStatus.ACTIVE) {
        throw new BadRequestException('Only active loans can be renewed.');
      }
      if (loan.renewCount >= lib.maxRenewals) {
        throw new BadRequestException(`Maximum renewals (${lib.maxRenewals}) reached.`);
      }
      const baseTime = Math.max(Date.now(), loan.dueAt.getTime());
      const dueAt = new Date(baseTime + lib.defaultLoanDays * 24 * 60 * 60 * 1000);
      return tx.digitalLoan.update({
        where: { id: loanId },
        data: { dueAt, renewCount: { increment: 1 } },
      });
    });
  }

  async returnLoan(loanId: string, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const loan = await tx.digitalLoan.findFirst({
        where: { id: loanId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!loan) throw new NotFoundException('Loan not found.');
      if (loan.borrowerUserId !== actor.id && !this.isStaffManager(ctx)) {
        throw new ForbiddenException('Not authorised to return this loan.');
      }
      if (loan.status !== DigitalLoanStatus.ACTIVE) {
        return loan;
      }

      const returned = await tx.digitalLoan.update({
        where: { id: loanId },
        data: { status: DigitalLoanStatus.RETURNED, returnedAt: new Date() },
      });

      // Promote earliest waiting reservation to AVAILABLE
      const nextReservation = await tx.resourceReservation.findFirst({
        where: {
          tenantId: scope.tenantId,
          resourceId: loan.resourceId,
          status: ReservationStatus.WAITING,
        },
        orderBy: [{ queuePosition: 'asc' }, { createdAt: 'asc' }],
      });
      if (nextReservation) {
        await tx.resourceReservation.update({
          where: { id: nextReservation.id },
          data: {
            status: ReservationStatus.AVAILABLE,
            notifiedAt: new Date(),
            expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
          },
        });
      }

      await tx.resourceAccessLog.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          resourceId: loan.resourceId,
          userId: actor.id,
          action: LibraryAccessAction.RETURN,
        },
      });

      return returned;
    });
  }

  async reserveResource(resourceId: string, ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      if (!lib.borrowingEnabled) {
        throw new BadRequestException('Reservations are unavailable while borrowing is disabled.');
      }
      const existing = await tx.resourceReservation.findFirst({
        where: {
          tenantId: scope.tenantId,
          resourceId,
          userId: actor.id,
          status: { in: [ReservationStatus.WAITING, ReservationStatus.AVAILABLE] },
        },
      });
      if (existing) throw new ConflictException('You already have an active reservation for this resource.');

      const ahead = await tx.resourceReservation.count({
        where: { tenantId: scope.tenantId, resourceId, status: ReservationStatus.WAITING },
      });
      return tx.resourceReservation.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          resourceId,
          userId: actor.id,
          status: ReservationStatus.WAITING,
          queuePosition: ahead + 1,
        },
      });
    });
  }

  async listLoansAndReservations(ctx: VerifiedTenantContext) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const [loans, reservations] = await Promise.all([
        tx.digitalLoan.findMany({
          where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
          include: {
            resource: { select: { id: true, title: true, format: true } },
            borrower: { select: { id: true, firstName: true, lastName: true, email: true } },
          },
          orderBy: { borrowedAt: 'desc' },
          take: 100,
        }),
        tx.resourceReservation.findMany({
          where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
          include: {
            resource: { select: { id: true, title: true, format: true } },
            user: { select: { id: true, firstName: true, lastName: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
      ]);
      return { loans, reservations };
    });
  }

  // =========================================================================
  // H. Collections & Teacher Reading Lists + Class Assignments
  // =========================================================================
  async listCollections(ctx: VerifiedTenantContext) {
    const scope = await this.resolveScope(ctx);
    const isManager = this.isStaffManager(ctx);
    return this.prisma.withTenantContext(scope.tenantId, (tx) =>
      tx.libraryCollection.findMany({
        where: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          ...(isManager ? {} : { isPublished: true }),
        },
        include: {
          items: {
            include: {
              resource: {
                include: {
                  author: true,
                  subject: { select: { id: true, name: true, code: true } },
                },
              },
            },
            orderBy: { sortOrder: 'asc' },
          },
        },
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
      }),
    );
  }

  async createCollection(
    dto: CreateCollectionDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      return tx.libraryCollection.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          libraryId: lib.id,
          title: dto.title.trim(),
          description: dto.description ?? null,
          isFeatured: Boolean(dto.isFeatured),
          isPublished: dto.isPublished ?? true,
          createdByUserId: actor.id,
          items: dto.resourceIds?.length
            ? {
                createMany: {
                  data: dto.resourceIds.map((resourceId, idx) => ({
                    resourceId,
                    sortOrder: idx,
                  })),
                },
              }
            : undefined,
        },
        include: { items: true },
      });
    });
  }

  async listReadingLists(ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const where: Prisma.ReadingListWhereInput = {
        tenantId: scope.tenantId,
        institutionId: scope.institutionId,
      };

      if (this.isStudentOnly(ctx)) {
        const student = await tx.student.findFirst({
          where: { tenantId: scope.tenantId, institutionId: scope.institutionId, userId: actor.id },
          select: { id: true },
        });
        const enrolments = student
          ? await tx.enrollment.findMany({
              where: { tenantId: scope.tenantId, studentId: student.id, status: 'ACTIVE' },
              select: { classGroupId: true, gradeLevelId: true },
            })
          : [];
        const classIds = enrolments.map((e) => e.classGroupId).filter((v): v is string => Boolean(v));
        const gradeIds = enrolments.map((e) => e.gradeLevelId).filter((v): v is string => Boolean(v));
        where.isPublished = true;
        where.assignments = {
          some: {
            OR: [
              ...(classIds.length ? [{ classGroupId: { in: classIds } }] : []),
              ...(gradeIds.length ? [{ gradeLevelId: { in: gradeIds } }] : []),
            ],
          },
        };
        if (classIds.length === 0 && gradeIds.length === 0) {
          return [];
        }
      } else if (this.isParentOnly(ctx)) {
        const children = await tx.studentGuardian.findMany({
          where: {
            tenantId: scope.tenantId,
            guardian: { userId: actor.id, institutionId: scope.institutionId },
          },
          select: { studentId: true },
        });
        const childIds = children.map((c) => c.studentId);
        if (childIds.length === 0) return [];
        const enrolments = await tx.enrollment.findMany({
          where: { tenantId: scope.tenantId, studentId: { in: childIds }, status: 'ACTIVE' },
          select: { classGroupId: true, gradeLevelId: true },
        });
        const classIds = enrolments.map((e) => e.classGroupId).filter((v): v is string => Boolean(v));
        const gradeIds = enrolments.map((e) => e.gradeLevelId).filter((v): v is string => Boolean(v));
        if (classIds.length === 0 && gradeIds.length === 0) return [];
        where.isPublished = true;
        where.assignments = {
          some: {
            OR: [
              ...(classIds.length ? [{ classGroupId: { in: classIds } }] : []),
              ...(gradeIds.length ? [{ gradeLevelId: { in: gradeIds } }] : []),
            ],
          },
        };
      } else if (!this.isStaffManager(ctx)) {
        where.OR = [{ createdByUserId: actor.id }, { isPublished: true }];
      }

      return tx.readingList.findMany({
        where,
        include: {
          items: {
            include: {
              resource: {
                include: {
                  author: true,
                  subject: { select: { id: true, name: true, code: true } },
                },
              },
            },
            orderBy: { sortOrder: 'asc' },
          },
          assignments: {
            include: {
              classGroup: { select: { id: true, name: true, code: true } },
              gradeLevel: { select: { id: true, name: true, code: true } },
              subject: { select: { id: true, name: true, code: true } },
              program: { select: { id: true, name: true, code: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    });
  }

  async createReadingList(
    dto: CreateReadingListDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      return tx.readingList.create({
        data: {
          tenantId: scope.tenantId,
          institutionId: scope.institutionId,
          libraryId: lib.id,
          title: dto.title.trim(),
          description: dto.description ?? null,
          isPublished: dto.isPublished ?? true,
          createdByUserId: actor.id,
          items: dto.resourceIds?.length
            ? {
                createMany: {
                  data: dto.resourceIds.map((resourceId, idx) => ({
                    resourceId,
                    sortOrder: idx,
                  })),
                },
              }
            : undefined,
        },
        include: { items: true, assignments: true },
      });
    });
  }

  async addReadingListItem(
    readingListId: string,
    dto: AddReadingListItemDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const list = await tx.readingList.findFirst({
        where: { id: readingListId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!list) throw new NotFoundException('Reading list not found.');
      if (!this.isStaffManager(ctx) && list.createdByUserId !== actor.id) {
        throw new ForbiddenException('Not authorised to modify this reading list.');
      }
      const res = await tx.libraryResource.findFirst({
        where: { id: dto.resourceId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!res) throw new BadRequestException('Resource does not belong to this institution.');

      return tx.readingListResource.upsert({
        where: {
          tenantId_readingListId_resourceId: {
            tenantId: scope.tenantId,
            readingListId,
            resourceId: dto.resourceId,
          },
        },
        update: { notes: dto.notes ?? null, isRequired: dto.isRequired ?? true },
        create: {
          tenantId: scope.tenantId,
          readingListId,
          resourceId: dto.resourceId,
          notes: dto.notes ?? null,
          isRequired: dto.isRequired ?? true,
        },
      });
    });
  }

  async assignReadingList(
    readingListId: string,
    dto: AssignReadingListDto,
    ctx: VerifiedTenantContext,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.resolveScope(ctx);
    if (!dto.classGroupId && !dto.gradeLevelId && !dto.subjectId && !dto.programId) {
      throw new BadRequestException('Specify at least one target class, grade, subject, or programme.');
    }
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const list = await tx.readingList.findFirst({
        where: { id: readingListId, tenantId: scope.tenantId, institutionId: scope.institutionId },
      });
      if (!list) throw new NotFoundException('Reading list not found.');
      if (!this.isStaffManager(ctx) && list.createdByUserId !== actor.id) {
        throw new ForbiddenException('Not authorised to assign this reading list.');
      }
      await this.validateInstitutionRefs(tx, scope, dto);

      return tx.readingListAssignment.create({
        data: {
          tenantId: scope.tenantId,
          readingListId,
          classGroupId: dto.classGroupId ?? null,
          gradeLevelId: dto.gradeLevelId ?? null,
          subjectId: dto.subjectId ?? null,
          programId: dto.programId ?? null,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          assignedByUserId: actor.id,
        },
      });
    });
  }

  // =========================================================================
  // I. Parent Children's Library & Permitted Progress
  // =========================================================================
  async getChildrenReadingOverview(ctx: VerifiedTenantContext, actor: AuthenticatedUser) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      if (!lib.allowParentAccess) {
        throw new ForbiddenException('Parent access to the E-Library is disabled by this institution.');
      }

      const links = await tx.studentGuardian.findMany({
        where: {
          tenantId: scope.tenantId,
          guardian: {
            institutionId: scope.institutionId,
            userId: actor.id,
          },
        },
        include: {
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              admissionNumber: true,
              userId: true,
              enrollments: {
                where: { status: 'ACTIVE' },
                include: {
                  classGroup: { select: { id: true, name: true } },
                  gradeLevel: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
      });

      const results = [];
      for (const link of links) {
        const s = link.student;
        const progress = s.userId
          ? await tx.readingProgress.findMany({
              where: {
                tenantId: scope.tenantId,
                userId: s.userId,
                resource: { institutionId: scope.institutionId },
              },
              include: {
                resource: { select: { id: true, title: true, resourceType: true, format: true } },
              },
              orderBy: { lastReadAt: 'desc' },
              take: 20,
            })
          : [];
        results.push({ student: s, progress });
      }
      return results;
    });
  }

  // =========================================================================
  // J. Analytics & Storage Usage
  // =========================================================================
  async getAnalytics(ctx: VerifiedTenantContext) {
    const scope = await this.resolveScope(ctx);
    return this.prisma.withTenantContext(scope.tenantId, async (tx) => {
      const lib = await this.ensureLibrary(tx, scope);
      const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      const [
        totalResources,
        byStatus,
        byFormat,
        topResources,
        activeReadersGroups,
        totalDownloadsAgg,
        activeLoans,
        expiringLicences,
        quarantinedFiles,
      ] = await Promise.all([
        tx.libraryResource.count({
          where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
        }),
        tx.libraryResource.groupBy({
          by: ['status'],
          where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
          _count: true,
        }),
        tx.libraryResource.groupBy({
          by: ['format'],
          where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
          _count: true,
        }),
        tx.libraryResource.findMany({
          where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
          select: {
            id: true,
            title: true,
            resourceType: true,
            format: true,
            viewCount: true,
            downloadCount: true,
            subject: { select: { name: true } },
          },
          orderBy: [{ viewCount: 'desc' }, { downloadCount: 'desc' }],
          take: 10,
        }),
        tx.resourceAccessLog.groupBy({
          by: ['userId'],
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            createdAt: { gte: since30d },
          },
        }),
        tx.libraryResource.aggregate({
          where: { tenantId: scope.tenantId, institutionId: scope.institutionId },
          _sum: { downloadCount: true, viewCount: true },
        }),
        tx.digitalLoan.count({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            status: DigitalLoanStatus.ACTIVE,
          },
        }),
        tx.resourceLicence.findMany({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            expiresAt: {
              lte: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
            },
          },
          include: { resource: { select: { id: true, title: true } } },
          orderBy: { expiresAt: 'asc' },
          take: 20,
        }),
        tx.resourceFile.findMany({
          where: {
            tenantId: scope.tenantId,
            institutionId: scope.institutionId,
            status: LibraryFileStatus.QUARANTINED,
          },
          select: { id: true, fileName: true, scanStatus: true, scanDetail: true, createdAt: true, resourceId: true },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
      ]);

      return serializeBigInt({
        storage: {
          usedBytes: lib.storageUsedBytes,
          quotaBytes: lib.storageQuotaBytes,
          percentUsed:
            lib.storageQuotaBytes > 0n
              ? Number((lib.storageUsedBytes * 10000n) / lib.storageQuotaBytes) / 100
              : 0,
        },
        totals: {
          resources: totalResources,
          activeReaders30d: activeReadersGroups.length,
          totalViews: totalDownloadsAgg._sum.viewCount ?? 0,
          totalDownloads: totalDownloadsAgg._sum.downloadCount ?? 0,
          activeLoans,
          quarantinedFiles: quarantinedFiles.length,
        },
        byStatus: byStatus.map((b) => ({ status: b.status, count: b._count })),
        byFormat: byFormat.map((b) => ({ format: b.format, count: b._count })),
        topResources,
        expiringLicences,
        quarantinedFiles,
      });
    });
  }
}
