import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@zamedu/types';
import { CurrentUser, TenantCtx } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { AuthenticatedUser, VerifiedTenantContext } from '../../common/types/request-context';
import { CreateClassSubjectDto, CreateStaffDto, CreateTimetableSlotDto } from './dto/timetables.dto';
import { TimetablesService } from './timetables.service';

@ApiTags('Staff & Timetables')
@ApiBearerAuth()
@Controller('timetables')
export class TimetablesController {
  constructor(private readonly timetablesService: TimetablesService) {}

  @Get('staff')
  @RequirePermissions(PERMISSIONS.INSTITUTION_READ)
  listStaff(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
  ) {
    return this.timetablesService.listStaff(ctx, institutionId);
  }

  @Post('staff')
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createStaff(
    @Body() dto: CreateStaffDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.timetablesService.createStaff(dto, ctx, actor);
  }

  @Get('allocations')
  @RequirePermissions(PERMISSIONS.INSTITUTION_READ)
  listAllocations(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('classGroupId') classGroupId?: string,
  ) {
    return this.timetablesService.listAllocations(ctx, { institutionId, classGroupId });
  }

  @Post('allocations')
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createAllocation(
    @Body() dto: CreateClassSubjectDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.timetablesService.createAllocation(dto, ctx, actor);
  }

  @Get('slots')
  @RequirePermissions(PERMISSIONS.INSTITUTION_READ)
  listSlots(
    @TenantCtx() ctx: VerifiedTenantContext,
    @Query('institutionId') institutionId?: string,
    @Query('classGroupId') classGroupId?: string,
  ) {
    return this.timetablesService.listSlots(ctx, { institutionId, classGroupId });
  }

  @Post('slots')
  @RequirePermissions(PERMISSIONS.ACADEMICS_MANAGE)
  createSlot(
    @Body() dto: CreateTimetableSlotDto,
    @TenantCtx() ctx: VerifiedTenantContext,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.timetablesService.createSlot(dto, ctx, actor);
  }
}
