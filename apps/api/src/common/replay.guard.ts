import {
  BadRequestException,
  CanActivate,
  ConflictException,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { Prisma } from '@prisma/client';
import { envList, envNumber } from '../config/config';
import { PrismaService } from '../prisma/prisma.service';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * 写接口防护：
 * 1) 防重放：要求 X-Timestamp + X-Nonce，服务端 5 分钟窗口内 nonce 唯一；
 * 2) CSRF：校验 Origin（与 Host / APP_ORIGINS 白名单比对）。
 */
@Injectable()
export class ReplayGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    if (!WRITE_METHODS.has(req.method)) return true;

    this.checkOrigin(req);

    const ts = req.headers['x-timestamp'];
    const nonce = req.headers['x-nonce'];
    const now = Date.now();
    const windowMs = envNumber('REPLAY_WINDOW_SECONDS', 300) * 1000;

    if (!ts || !nonce) throw new BadRequestException('缺少请求签名头（X-Timestamp / X-Nonce）');
    const tsNum = Number(ts);
    if (!Number.isFinite(tsNum) || Math.abs(now - tsNum) > windowMs) {
      throw new BadRequestException('请求已过期，请重试');
    }
    const nonceStr = String(nonce);
    if (nonceStr.length < 8 || nonceStr.length > 128) throw new BadRequestException('请求签名无效');

    try {
      await this.prisma.usedNonce.create({ data: { nonce: nonceStr } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('重复请求已被拦截');
      }
      throw e;
    }
    return true;
  }

  private checkOrigin(req: Request) {
    const origin = req.headers.origin as string | undefined;
    if (!origin) return;
    const host = req.headers.host;
    const allowed = envList('APP_ORIGINS');
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      throw new ForbiddenException('非法来源');
    }
    if (originHost === host) return;
    if (allowed.some((a) => a === origin || a === `http://${originHost}` || a === `https://${originHost}`)) return;
    throw new ForbiddenException('非法来源');
  }
}
