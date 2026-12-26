import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { DocumentOwnerType } from '@prisma/client';
import { Response } from 'express';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { Public, RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { DocumentsService } from './documents.service';
import { RegisterDocumentDto } from './dto/documents.dto';

@ApiTags('Document Management')
@ApiBearerAuth()
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.DOCUMENTS_MANAGE)
  listDocuments(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('ownerType') ownerType?: DocumentOwnerType,
    @Query('ownerId') ownerId?: string,
  ) {
    return this.documentsService.listDocuments(ctx, { institutionId, ownerType, ownerId });
  }

  @Post()
  @RequirePermissions(PERMISSIONS.DOCUMENTS_MANAGE)
  registerDocument(
    @Body() dto: RegisterDocumentDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.documentsService.registerDocument(dto, ctx, actor);
  }

  @Get(':id/signed-url')
  @RequirePermissions(PERMISSIONS.DOCUMENTS_MANAGE)
  getSignedDownloadUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.documentsService.createSignedDownloadUrl(id, ctx, actor);
  }

  @Public()
  @Get('download/:token')
  async downloadSigned(@Param('token') token: string, @Res() res: Response) {
    const file = await this.documentsService.readBySignedToken(token);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(file.buffer);
  }
}
