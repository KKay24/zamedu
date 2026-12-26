import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { PushMobileMutationsDto, RegisterPushTokenDto } from './dto/mobile-sync.dto';
import { MobileSyncService } from './mobile-sync.service';

@ApiTags('Mobile Synchronisation & Push Devices')
@ApiBearerAuth()
@Controller('mobile-sync')
export class MobileSyncController {
  constructor(private readonly mobileSyncService: MobileSyncService) {}

  @Post('push-tokens')
  registerPushToken(
    @Body() dto: RegisterPushTokenDto,
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.mobileSyncService.registerPushToken(dto, user, ctx);
  }

  @Get('push-tokens')
  listPushTokens(
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.mobileSyncService.listPushTokens(user, ctx);
  }

  @Delete('push-tokens/:deviceId')
  unregisterPushToken(
    @Param('deviceId') deviceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.mobileSyncService.unregisterPushToken(deviceId, user, ctx);
  }

  @Get('bootstrap')
  getBootstrap(
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('deviceId') deviceId?: string,
    @Query('appVersion') appVersion?: string,
  ) {
    return this.mobileSyncService.getBootstrap(user, ctx, deviceId, appVersion);
  }

  @Post('push')
  pushMutations(
    @Body() dto: PushMobileMutationsDto,
    @CurrentUser() user: AuthenticatedUser,
    @TenantCtx() ctx: VerifiedTenantContext,
  ) {
    return this.mobileSyncService.pushMutations(dto, user, ctx);
  }
}
