import { AnnouncementAudience, NotificationChannel } from '@prisma/client';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class DispatchNotificationDto {
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @IsUUID()
  recipientUserId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsEnum(NotificationChannel, { each: true })
  channels!: NotificationChannel[];

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  body!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  linkUrl?: string;
}

export class CreateAnnouncementDto {
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @IsEnum(AnnouncementAudience)
  audience!: AnnouncementAudience;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(4000)
  body!: string;

  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @IsOptional()
  @IsBoolean()
  notifyAudience?: boolean;
}
