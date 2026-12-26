import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { Public, RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PaymentWebhookPayloadDto, UpsertIntegrationDto } from './dto/integrations.dto';
import { IntegrationsService } from './integrations.service';

@ApiTags('External Integrations & Payment Webhooks')
@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @ApiBearerAuth()
  @Get()
  listIntegrations(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.integrationsService.listIntegrations(ctx, institutionId);
  }

  @ApiBearerAuth()
  @Post()
  @RequirePermissions(PERMISSIONS.INTEGRATIONS_MANAGE)
  upsertIntegration(
    @Body() dto: UpsertIntegrationDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.integrationsService.upsertIntegration(dto, ctx, actor);
  }

  @Public()
  @Post('webhooks/payments/:provider')
  @HttpCode(200)
  handlePaymentWebhook(
    @Param('provider') provider: string,
    @Headers('x-zamedu-signature') signature: string | undefined,
    @Body() payload: PaymentWebhookPayloadDto,
  ) {
    return this.integrationsService.handlePaymentWebhook(provider, signature, payload);
  }
}
