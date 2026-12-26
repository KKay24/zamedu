import { DiscountType, FeeFrequency, PaymentMethod } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;

export class CreateFeeCategoryDto {
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/)
  code!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isMandatory?: boolean;
}

export class FeeStructureItemInputDto {
  @IsUUID()
  feeCategoryId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  @IsString()
  @Matches(MONEY_PATTERN, { message: 'amount must be a non-negative decimal with up to 2 places' })
  amount!: string;
}

export class CreateFeeStructureDto {
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @IsUUID()
  academicYearId!: string;

  @IsOptional()
  @IsUUID()
  termId?: string;

  @IsOptional()
  @IsUUID()
  gradeLevelId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/)
  code!: string;

  @IsOptional()
  @IsEnum(FeeFrequency)
  frequency?: FeeFrequency;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => FeeStructureItemInputDto)
  items!: FeeStructureItemInputDto[];
}

export class InvoiceItemInputDto {
  @IsOptional()
  @IsUUID()
  feeCategoryId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  description!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity?: number;

  @IsString()
  @Matches(MONEY_PATTERN, { message: 'unitAmount must be a decimal with up to 2 places' })
  unitAmount!: string;
}

export class CreateInvoiceDto {
  @IsUUID()
  studentId!: string;

  @IsUUID()
  academicYearId!: string;

  @IsOptional()
  @IsUUID()
  termId?: string;

  @IsOptional()
  @IsUUID()
  feeStructureId?: string;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoiceItemInputDto)
  items?: InvoiceItemInputDto[];
}

export class GenerateClassInvoicesDto {
  @IsUUID()
  feeStructureId!: string;

  @IsUUID()
  classGroupId!: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class ApplyInvoiceDiscountDto {
  @IsEnum(DiscountType)
  discountType!: DiscountType;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  description!: string;

  @IsOptional()
  @IsString()
  @Matches(MONEY_PATTERN)
  amount?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(100)
  percentage?: number;
}

export class RecordPaymentDto {
  @IsUUID()
  studentId!: string;

  @IsString()
  @Matches(MONEY_PATTERN, { message: 'amount must be a positive decimal with up to 2 places' })
  amount!: string;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @IsEnum(PaymentMethod)
  method!: PaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  providerReference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(140)
  payerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  payerPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}

export class VerifySettlementDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  externalTransactionId?: string;

  @IsBoolean()
  settled!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;
}

export class AllocationItemDto {
  @IsUUID()
  invoiceId!: string;

  @IsString()
  @Matches(MONEY_PATTERN)
  amount!: string;
}

export class AllocatePaymentDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AllocationItemDto)
  allocations!: AllocationItemDto[];
}

export class RequestRefundDto {
  @IsUUID()
  paymentId!: string;

  @IsString()
  @Matches(MONEY_PATTERN)
  amount!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class DecideRefundDto {
  @IsBoolean()
  approve!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reviewNotes?: string;
}
