import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const PERMISSIONS_KEY = 'permissions';
export const RequirePermissions = (...permissions: string[]) => SetMetadata(PERMISSIONS_KEY, permissions);

export interface AuthUser {
  id: number;
  email: string;
  phone: string | null;
  nickname: string | null;
  roles: string[];
  permissions: string[];
  isVip: boolean;
  isSuperAdmin: boolean;
  points: number;
  referralCode: string | null;
  vipExpireAt: Date | null;
  status: string;
  mustChangePassword?: boolean;
}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  const req = ctx.switchToHttp().getRequest();
  return req.user as AuthUser;
});
