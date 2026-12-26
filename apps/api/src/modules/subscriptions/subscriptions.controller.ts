import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions, SkipTenantRequired } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { AssignTenantPlanDto } from './dto/subscriptions.dto';
import { SubscriptionsService } from './subscriptions.service';

@ApiTags('SaaS Subscriptions & Usage Limits')
@ApiBearerAuth()
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get('plans')
  @SkipTenantRequired()
  listPlans() {
    return this.subscriptionsService.listPlans();
  }

  @Get()
  @SkipTenantRequired()
  listSubscriptions(@TenantCtx() ctx: VerifiedTenantContext) {
    return this.subscriptionsService.listSubscriptions(ctx);
  }

  @Get('usage')
  @SkipTenantRequired()
  getUsage(@TenantCtx() ctx: VerifiedTenantContext, @Query('tenantId') tenantId?: string) {
    return this.subscriptionsService.getTenantUsageQuota(ctx, tenantId);
  }

  @Post('assign')
  @SkipTenantRequired()
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_MANAGE)
  assignPlan(
    @Body() dto: AssignTenantPlanDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.subscriptionsService.assignPlan(dto, ctx, actor);
  }
}
