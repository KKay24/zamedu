import { SubscriptionStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class AssignTenantPlanDto {
  @IsUUID()
  tenantId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(50)
  planCode!: string;

  @IsOptional()
  @IsEnum(SubscriptionStatus)
  status?: SubscriptionStatus;
}
