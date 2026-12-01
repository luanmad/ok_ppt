import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: any }) => (typeof value === 'string' ? value.trim() : value);
const trimLower = ({ value }: { value: any }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export class AdminUserListDto {
  @IsOptional() @IsString() @MaxLength(60) keyword?: string;
  @IsOptional() @IsIn(['active', 'disabled']) status?: string;
  @IsOptional() @IsIn(['USER', 'VIP', 'SUPER_ADMIN']) role?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 20;
}

export class AdminCreateUserDto {
  @Transform(trimLower) @IsEmail() email: string;
  @Transform(trim) @IsOptional() @Matches(/^1[3-9]\d{9}$/, { message: '手机号格式不正确' }) phone?: string;
  @IsString() @MinLength(8) @MaxLength(64) password: string;
  @IsOptional() @IsString() @MaxLength(30) nickname?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(3) @IsIn(['USER', 'VIP', 'SUPER_ADMIN'], { each: true }) roles?: string[];
  @IsOptional() @IsDateString() vipExpireAt?: string;
}

export class AdminUpdateUserDto {
  @IsOptional() @IsIn(['active', 'disabled']) status?: string;
  @IsOptional() @IsString() @MaxLength(30) nickname?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(3) @IsIn(['USER', 'VIP', 'SUPER_ADMIN'], { each: true }) roles?: string[];
  /** 传 null 表示取消 VIP；传日期表示设置/延长到期时间 */
  @IsOptional() @IsDateString() vipExpireAt?: string | null;
  @IsOptional() @IsBoolean() downloadDisabled?: boolean;
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}

export class AdminRiskAlertListDto {
  @IsOptional() @IsIn(['pending', 'confirmed', 'dismissed']) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 20;
}

export class AdminHandleRiskDto {
  @IsIn(['confirmed', 'dismissed']) status: 'confirmed' | 'dismissed';
  @IsOptional() @IsBoolean() downloadDisabled?: boolean;
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}

export class AdminSetPasswordDto {
  @IsString() @MinLength(8) @MaxLength(64) password: string;
}

export class AdminAdjustPointsDto {
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 1 }) @Min(-1000000) @Max(1000000) amount: number;
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}

export class AdminMaterialListDto {
  @IsOptional() @IsString() @MaxLength(60) keyword?: string;
  @IsOptional() @IsIn(['enabled', 'disabled']) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() categoryId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 20;
}

export class AdminUpdateMaterialDto {
  @IsOptional() @IsIn(['enabled', 'disabled']) status?: string;
  @IsOptional() @IsString() @Length(2, 120) title?: string;
  @IsOptional() @Type(() => Number) @IsInt() categoryId?: number;
  @IsOptional() @IsString() @MaxLength(60) major?: string;
}

export class AdminCategoryDto {
  @IsString() @Length(2, 40) name: string;
  @IsOptional() @IsString() @MaxLength(120) sourceFolder?: string;
  @IsOptional() @Type(() => Number) @IsInt() sortOrder?: number;
}

export class AdminAuditListDto {
  @IsOptional() @IsString() @MaxLength(60) keyword?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 30;
}

export class AdminUploadMaterialDto {
  @IsOptional() @IsString() @MaxLength(120) title?: string;
  @IsOptional() @Type(() => Number) @IsInt() categoryId?: number;
  @IsOptional() @IsString() @MaxLength(60) major?: string;
}
