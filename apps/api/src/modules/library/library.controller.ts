import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { Public, RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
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
import { LibraryService } from './library.service';
import { LibraryStorageAdapter } from './storage/library-storage.adapter';

@ApiTags('E-Library')
@ApiBearerAuth()
@Controller('library')
export class LibraryController {
  constructor(
    private readonly library: LibraryService,
    private readonly storage: LibraryStorageAdapter,
  ) {}

  private buildBaseUrl(req: Request): string {
    const protocol = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
    const host = req.get('host') || 'localhost:4000';
    return `${protocol}://${host}`;
  }

  // Signed streaming & download endpoint (supports HTTP Range 206 for audio/video)
  @Public()
  @Get('media/:token')
  @ApiOperation({ summary: 'Stream or download a private E-Library file via short-lived signed token' })
  async serveSignedMedia(
    @Param('token') token: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { file, stats, action, storageKey } = await this.library.resolveSignedMediaStream(token);
    const totalSize = stats.size;

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=120');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', file.mimeType);
    const safeName = file.fileName.replace(/["\r\n]/g, '_');
    res.setHeader(
      'Content-Disposition',
      `${action === 'download' ? 'attachment' : 'inline'}; filename="${safeName}"`,
    );

    const range = req.headers.range;
    if (range && action === 'stream') {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), totalSize - 1) : totalSize - 1;
        if (start >= 0 && end >= start && start < totalSize) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
          res.setHeader('Content-Length', String(end - start + 1));
          this.storage.createReadStream(storageKey, { start, end }).pipe(res);
          return;
        }
      }
    }

    res.setHeader('Content-Length', String(totalSize));
    this.storage.createReadStream(storageKey).pipe(res);
  }

  // Dashboard & settings
  @Get('dashboard')
  @RequirePermissions(PERMISSIONS.LIBRARY_ACCESS)
  @ApiOperation({ summary: 'Get E-Library dashboard summary for current user and institution' })
  getDashboard(@TenantCtx() ctx: VerifiedTenantContext, @CurrentUser() actor: AuthenticatedUser) {
    return this.library.getDashboard(ctx, actor);
  }

  @Get('settings')
  @RequirePermissions(PERMISSIONS.LIBRARY_ACCESS)
  @ApiOperation({ summary: 'Get institution E-Library configuration and quotas' })
  getSettings(@TenantCtx() ctx: VerifiedTenantContext) {
    return this.library.getSettings(ctx);
  }

  @Put('settings')
  @RequirePermissions(PERMISSIONS.LIBRARY_SETTINGS_MANAGE)
  @ApiOperation({ summary: 'Update institution E-Library settings and borrowing policies' })
  updateSettings(
    @Body() dto: UpdateLibrarySettingsDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.updateSettings(dto, ctx, actor);
  }

  // Taxonomy
  @Get('taxonomy')
  @RequirePermissions(PERMISSIONS.LIBRARY_ACCESS)
  @ApiOperation({ summary: 'List categories, authors, publishers, and academic links' })
  listTaxonomy(@TenantCtx() ctx: VerifiedTenantContext) {
    return this.library.listTaxonomy(ctx);
  }

  @Post('categories')
  @RequirePermissions(PERMISSIONS.LIBRARY_CATEGORY_MANAGE)
  createCategory(@Body() dto: CreateCategoryDto, @TenantCtx() ctx: VerifiedTenantContext) {
    return this.library.createCategory(dto, ctx);
  }

  @Post('authors')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_UPLOAD)
  createAuthor(@Body() dto: CreateAuthorDto, @TenantCtx() ctx: VerifiedTenantContext) {
    return this.library.createAuthor(dto, ctx);
  }

  @Post('publishers')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_UPLOAD)
  createPublisher(@Body() dto: CreatePublisherDto, @TenantCtx() ctx: VerifiedTenantContext) {
    return this.library.createPublisher(dto, ctx);
  }

  // Resources CRUD & search
  @Get('resources')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_VIEW)
  @ApiOperation({ summary: 'Browse and search E-Library resources with filters & pagination' })
  listResources(
    @Query() query: ListLibraryResourcesQueryDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.listResources(query, ctx, actor);
  }

  @Get('resources/:id')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_VIEW)
  getResource(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.getResourceDetail(id, ctx, actor);
  }

  @Post('resources')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_UPLOAD)
  createResource(
    @Body() dto: CreateLibraryResourceDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.createResource(dto, ctx, actor);
  }

  @Patch('resources/:id')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_UPLOAD)
  updateResource(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLibraryResourceDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.updateResource(id, dto, ctx, actor);
  }

  // Workflow transitions
  @Post('resources/:id/submit')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_UPLOAD)
  submitResource(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewResourceDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.transitionResourceStatus(id, 'SUBMIT', dto, ctx, actor);
  }

  @Post('resources/:id/approve')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_APPROVE)
  approveResource(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewResourceDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.transitionResourceStatus(id, 'APPROVE', dto, ctx, actor);
  }

  @Post('resources/:id/reject')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_APPROVE)
  rejectResource(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewResourceDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.transitionResourceStatus(id, 'REJECT', dto, ctx, actor);
  }

  @Post('resources/:id/publish')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_PUBLISH)
  publishResource(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewResourceDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.transitionResourceStatus(id, 'PUBLISH', dto, ctx, actor);
  }

  @Post('resources/:id/archive')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_ARCHIVE)
  archiveResource(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewResourceDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.transitionResourceStatus(id, 'ARCHIVE', dto, ctx, actor);
  }

  @Post('resources/:id/suspend')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_MANAGE_LICENCE)
  suspendResource(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewResourceDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.transitionResourceStatus(id, 'SUSPEND', dto, ctx, actor);
  }

  // File upload & signed URLs
  @Post('resources/:id/files/presign')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_UPLOAD)
  requestPresign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestPresignedUploadDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.requestPresignedUpload(id, dto, ctx, actor);
  }

  @Post('resources/:id/files')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_UPLOAD)
  uploadFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UploadLibraryFileDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.uploadFile(id, dto, ctx, actor);
  }

  @Get('resources/:id/files/:fileId/stream-url')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_VIEW)
  getStreamUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.library.createSignedMediaUrl(id, fileId, 'stream', ctx, actor, this.buildBaseUrl(req));
  }

  @Get('resources/:id/files/:fileId/download-url')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_VIEW)
  getDownloadUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.library.createSignedMediaUrl(id, fileId, 'download', ctx, actor, this.buildBaseUrl(req));
  }

  // Copyright & licences
  @Put('resources/:id/licence')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_MANAGE_LICENCE)
  upsertLicence(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResourceLicenceInputDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.upsertLicence(id, dto, ctx, actor);
  }

  @Post('resources/:id/complaints')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_VIEW)
  fileComplaint(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCopyrightComplaintDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.fileComplaint(id, dto, ctx, actor);
  }

  @Get('complaints')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_MANAGE_LICENCE)
  listComplaints(@TenantCtx() ctx: VerifiedTenantContext) {
    return this.library.listComplaints(ctx);
  }

  @Patch('complaints/:complaintId')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_MANAGE_LICENCE)
  resolveComplaint(
    @Param('complaintId', ParseUUIDPipe) complaintId: string,
    @Body() dto: ResolveComplaintDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.resolveComplaint(complaintId, dto, ctx, actor);
  }

  // Progress, bookmarks & bookshelf
  @Put('resources/:id/progress')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_VIEW)
  saveProgress(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReadingProgressDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.upsertReadingProgress(id, dto, ctx, actor);
  }

  @Post('resources/:id/bookmarks')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_VIEW)
  addBookmark(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateBookmarkDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.createBookmark(id, dto, ctx, actor);
  }

  @Delete('bookmarks/:bookmarkId')
  @RequirePermissions(PERMISSIONS.LIBRARY_RESOURCE_VIEW)
  removeBookmark(
    @Param('bookmarkId', ParseUUIDPipe) bookmarkId: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.deleteBookmark(bookmarkId, ctx, actor);
  }

  @Get('bookshelf')
  @RequirePermissions(PERMISSIONS.LIBRARY_ACCESS)
  getBookshelf(@TenantCtx() ctx: VerifiedTenantContext, @CurrentUser() actor: AuthenticatedUser) {
    return this.library.getMyBookshelf(ctx, actor);
  }

  // Borrowing & reservations
  @Post('resources/:id/borrow')
  @RequirePermissions(PERMISSIONS.LIBRARY_ACCESS)
  borrowResource(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BorrowResourceDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.borrowResource(id, dto, ctx, actor);
  }

  @Post('loans/:loanId/renew')
  @RequirePermissions(PERMISSIONS.LIBRARY_ACCESS)
  renewLoan(
    @Param('loanId', ParseUUIDPipe) loanId: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.renewLoan(loanId, ctx, actor);
  }

  @Post('loans/:loanId/return')
  @RequirePermissions(PERMISSIONS.LIBRARY_ACCESS)
  returnLoan(
    @Param('loanId', ParseUUIDPipe) loanId: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.returnLoan(loanId, ctx, actor);
  }

  @Post('resources/:id/reserve')
  @RequirePermissions(PERMISSIONS.LIBRARY_ACCESS)
  reserveResource(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.reserveResource(id, ctx, actor);
  }

  @Get('circulation')
  @RequirePermissions(PERMISSIONS.LIBRARY_LOAN_MANAGE)
  listCirculation(@TenantCtx() ctx: VerifiedTenantContext) {
    return this.library.listLoansAndReservations(ctx);
  }

  // Collections & reading lists
  @Get('collections')
  @RequirePermissions(PERMISSIONS.LIBRARY_ACCESS)
  listCollections(@TenantCtx() ctx: VerifiedTenantContext) {
    return this.library.listCollections(ctx);
  }

  @Post('collections')
  @RequirePermissions(PERMISSIONS.LIBRARY_COLLECTION_MANAGE)
  createCollection(
    @Body() dto: CreateCollectionDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.createCollection(dto, ctx, actor);
  }

  @Get('reading-lists')
  @RequirePermissions(PERMISSIONS.LIBRARY_ACCESS)
  listReadingLists(@TenantCtx() ctx: VerifiedTenantContext, @CurrentUser() actor: AuthenticatedUser) {
    return this.library.listReadingLists(ctx, actor);
  }

  @Post('reading-lists')
  @RequirePermissions(PERMISSIONS.LIBRARY_READING_LIST_CREATE)
  createReadingList(
    @Body() dto: CreateReadingListDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.createReadingList(dto, ctx, actor);
  }

  @Post('reading-lists/:listId/items')
  @RequirePermissions(PERMISSIONS.LIBRARY_READING_LIST_CREATE)
  addReadingListItem(
    @Param('listId', ParseUUIDPipe) listId: string,
    @Body() dto: AddReadingListItemDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.addReadingListItem(listId, dto, ctx, actor);
  }

  @Post('reading-lists/:listId/assign')
  @RequirePermissions(PERMISSIONS.LIBRARY_READING_LIST_ASSIGN)
  assignReadingList(
    @Param('listId', ParseUUIDPipe) listId: string,
    @Body() dto: AssignReadingListDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.library.assignReadingList(listId, dto, ctx, actor);
  }

  // Parent children overview
  @Get('children-overview')
  @RequirePermissions(PERMISSIONS.LIBRARY_ACCESS)
  getChildrenOverview(@TenantCtx() ctx: VerifiedTenantContext, @CurrentUser() actor: AuthenticatedUser) {
    return this.library.getChildrenReadingOverview(ctx, actor);
  }

  // Analytics & storage
  @Get('analytics')
  @RequirePermissions(PERMISSIONS.LIBRARY_ANALYTICS_VIEW)
  getAnalytics(@TenantCtx() ctx: VerifiedTenantContext) {
    return this.library.getAnalytics(ctx);
  }
}
