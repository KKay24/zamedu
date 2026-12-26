import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class SendPortalMessageDto {
  @IsOptional()
  @IsUUID()
  studentId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  subject!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  body!: string;
}
