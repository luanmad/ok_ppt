import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { envString } from '../config/config';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, IS_PUBLIC_KEY } from './decorators';

export const ACCESS_COOKIE = 'okppt_at';

export function buildUserContext(user: any): AuthUser {
  const now = new Date();
  const roleCodes: string[] = (user.roles || []).map((ur: any) => ur.role.code);
  const vipExpired = user.vipExpireAt ? new Date(user.vipExpireAt) <= now : false;
  const effectiveRoles = roleCodes.filter((code) => code !== 'VIP' || !vipExpired);
  const permissions = new Set<string>();
  for (const ur of user.roles || []) {
    if (ur.role.code === 'VIP' && vipExpired) continue;
    for (const rp of ur.role.permissions || []) permissions.add(rp.permission);
  }
  return {
    id: user.id,
    email: user.email,
    phone: user.phone ?? null,
    nickname: user.nickname ?? null,
    roles: effectiveRoles,
    permissions: [...permissions],
    isVip: effectiveRoles.includes('VIP') || effectiveRoles.includes('SUPER_ADMIN'),
    isSuperAdmin: effectiveRoles.includes('SUPER_ADMIN'),
    points: Number(user.points) || 0,
    referralCode: user.referralCode ?? null,
    vipExpireAt: user.vipExpireAt ?? null,
    status: user.status,
    mustChangePassword: !!user.mustChangePassword,
  };
}

/**
 * 全局鉴权守卫。
 * - 带 @Public() 的接口允许匿名访问，但若携带有效令牌仍会解析出用户（游客/会员共用列表接口）。
 * - 令牌来源：Authorization: Bearer，或 HttpOnly Cookie（图片、下载等 <img> 场景）。
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = this.extractToken(req);

    if (!token) {
      if (isPublic) return true;
      throw new UnauthorizedException('请先登录');
    }

    let payload: any;
    try {
      payload = await this.jwt.verifyAsync(token, { secret: envString('JWT_SECRET') });
    } catch {
      if (isPublic) return true;
      throw new UnauthorizedException('登录状态已失效，请重新登录');
    }
    if (!payload || payload.typ !== 'access') {
      if (isPublic) return true;
      throw new UnauthorizedException('登录状态已失效，请重新登录');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: Number(payload.sub) },
      include: { roles: { include: { role: { include: { permissions: true } } } } },
    });
    if (!user || user.status !== 'active') {
      if (isPublic) return true;
      throw new UnauthorizedException('账号不存在或已被禁用');
    }
    req.user = buildUserContext(user);
    // 初始密码 / 后台重置密码后，必须先改密；仅放行改密、登出、刷新与站点基础信息
    if (!isPublic && user.mustChangePassword && !this.canUseInitialPassword(req.originalUrl || req.url)) {
      throw new ForbiddenException('初始密码仅用于首次登录，请先修改密码');
    }
    return true;
  }

  /** 未改密时允许访问的白名单（改密页自身依赖的接口） */
  private canUseInitialPassword(url: string) {
    const p = url.split('?')[0];
    if (
      p === '/api/auth/me' ||
      p === '/api/auth/change-password' ||
      p === '/api/auth/logout' ||
      p === '/api/auth/refresh' ||
      p === '/api/site'
    ) {
      return true;
    }
    // 列表封面图属于公开资源，避免未改密用户看到满屏破图
    if (p.startsWith('/api/materials/') && p.endsWith('/cover')) return true;
    return false;
  }

  private extractToken(req: Request): string | null {
    const header = req.headers.authorization || '';
    if (header.startsWith('Bearer ')) return header.slice(7).trim();
    const cookieToken = (req as any).cookies?.[ACCESS_COOKIE];
    if (typeof cookieToken === 'string' && cookieToken) return cookieToken;
    return null;
  }
}
