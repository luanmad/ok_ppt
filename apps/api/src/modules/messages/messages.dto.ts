import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: any }) => (typeof value === 'string' ? value.trim() : value);
const emptyToUndefined = ({ value }: { value: any }) => (value === '' || value === null ? undefined : value);

export const FEEDBACK_TYPES = ['bug', 'request', 'copyright', 'other'] as const;
export const FEEDBACK_STATUS = ['pending', 'processing', 'done', 'rejected'] as const;

export class CreateFeedbackDto {
  @IsIn(FEEDBACK_TYPES as unknown as string[], { message: '反馈类型不合法' })
  type: string;

  @Transform(trim)
  @IsString()
  @Length(5, 2000, { message: '反馈内容需为 5–2000 字' })
  content: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100, { message: '联系方式不超过 100 字' })
  contact?: string;
}

export class MyFeedbackListDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) pageSize?: number = 10;
}

export class NotificationListDto {
  @IsOptional() @IsIn(['0', '1']) unread?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) pageSize?: number = 20;
}

export class AdminFeedbackListDto {
  @IsOptional() @Transform(emptyToUndefined) @IsIn(FEEDBACK_STATUS as unknown as string[]) status?: string;
  @IsOptional() @Transform(emptyToUndefined) @IsIn(FEEDBACK_TYPES as unknown as string[]) type?: string;
  @IsOptional() @IsString() @MaxLength(60) keyword?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 20;
}

export class AdminHandleFeedbackDto {
  @IsOptional() @IsIn(FEEDBACK_STATUS as unknown as string[]) status?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(500) adminNote?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) reply?: string;
}

export class AdminSendNotificationDto {
  @IsIn(['all', 'role', 'user']) target: 'all' | 'role' | 'user';
  @IsOptional() @IsIn(['USER', 'VIP']) role?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsInt({ each: true })
  userIds?: number[];
  @Transform(trim) @IsString() @Length(2, 60, { message: '标题需为 2–60 字' }) title: string;
  @Transform(trim) @IsString() @Length(2, 1000, { message: '正文需为 2–1000 字' }) body: string;
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  @Matches(/^\/[A-Za-z0-9\-_/?#=&%.]*$/, { message: '跳转链接必须是站内路径，以 / 开头' })
  link?: string;
}

export class BroadcastListDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) pageSize?: number = 20;
}
