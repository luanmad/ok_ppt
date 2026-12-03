import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';

const trimLower = ({ value }: { value: any }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const trim = ({ value }: { value: any }) => (typeof value === 'string' ? value.trim() : value);

export class CaptchaQueryDto {
  @IsOptional()
  @IsString()
  t?: string;
}

export class SendEmailCodeDto {
  @Transform(trimLower)
  @IsEmail({}, { message: '邮箱格式不正确' })
  email: string;

  @IsIn(['register', 'login', 'reset'], { message: '验证码场景不合法' })
  scene: string;

  @IsString({ message: '请填写图形验证码' })
  @Length(4, 6)
  captchaCode: string;

  @IsString()
  captchaId: string;
}

export class RegisterDto {
  @Transform(trimLower)
  @IsEmail({}, { message: '邮箱格式不正确' })
  email: string;

  @Transform(trim)
  @Matches(/^1[3-9]\d{9}$/, { message: '手机号格式不正确' })
  phone: string;

  @Transform(trim)
  @IsString({ message: '请填写昵称' })
  @Length(2, 20, { message: '昵称长度需为 2-20 个字符' })
  @Matches(/^[\u4e00-\u9fa5A-Za-z0-9_-]+$/, { message: '昵称只能包含中文、字母、数字、下划线或短横线' })
  nickname: string;

  @IsString()
  @MinLength(8, { message: '密码至少 8 位' })
  @MaxLength(64)
  password: string;

  @IsString()
  @Length(6, 6, { message: '验证码为 6 位数字' })
  code: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsOptional()
  @IsString()
  @MaxLength(20)
  inviteCode?: string;

  @IsString()
  captchaId: string;

  @IsString()
  @Length(4, 6)
  captchaCode: string;
}

export class LoginDto {
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: '请输入邮箱或手机号' })
  account: string;

  @IsString()
  @MinLength(1, { message: '请输入密码' })
  password: string;

  @IsOptional()
  @IsString()
  captchaId?: string;

  @IsOptional()
  @IsString()
  captchaCode?: string;
}

export class ResetPasswordRequestDto {  @Transform(trimLower)
  @IsEmail()
  email: string;

  @IsString()
  captchaId: string;

  @IsString()
  @Length(4, 6)
  captchaCode: string;
}

export class ResetPasswordDto {
  @Transform(trimLower)
  @IsEmail()
  email: string;

  @IsString()
  @Length(6, 6)
  code: string;

  @IsString()
  @MinLength(8)
  @MaxLength(64)
  password: string;
}

/** 已登录用户自助改密（初始密码强制修改走这里） */
export class ChangePasswordDto {
  @IsString()
  @MinLength(1, { message: '请输入当前密码' })
  @MaxLength(64)
  currentPassword: string;

  @IsString()
  @MinLength(8, { message: '新密码至少 8 位' })
  @MaxLength(64)
  password: string;
}
