import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { envNumber } from '../../config/config';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * 限流（SQLite 计数表，Redis 的可降级替代）。
 * 单实例部署下与内存计数效果一致；重启清零可接受（登录失败锁定另有 login_attempts 表持久化）。
 */
@Injectable()
export class RateLimitService {
  private readonly logger = new Logger('RateLimit');
  private lastCleanup = 0;

  constructor(private readonly prisma: PrismaService) {}

  /** 检查并计数；超限抛 429 */
  async consume(bucket: string, key: string, limit: number, windowSeconds: number, message?: string) {
    const since = new Date(Date.now() - windowSeconds * 1000);
    const where = { bucket, key, createdAt: { gte: since } };
    const rows = await this.prisma.rateLimit.findMany({
      where,
      orderBy: { createdAt: 'asc' },
      take: 200,
      select: { createdAt: true },
    });
    if (rows.length >= limit) {
      const retryAfter = Math.max(1, Math.ceil(windowSeconds - (Date.now() - rows[0].createdAt.getTime()) / 1000));
      throw new HttpException(
        `${message || '操作过于频繁'}，请 ${retryAfter} 秒后再试`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.prisma.rateLimit.create({ data: { bucket, key } });
    this.maybeCleanup();
  }

  async check(bucket: string, key: string, limit: number, windowSeconds: number) {
    const since = new Date(Date.now() - windowSeconds * 1000);
    const count = await this.prisma.rateLimit.count({ where: { bucket, key, createdAt: { gte: since } } });
    return count < limit;
  }

  private maybeCleanup() {
    const now = Date.now();
    if (now - this.lastCleanup < envNumber('RATE_CLEANUP_INTERVAL_MS', 10 * 60 * 1000)) return;
    this.lastCleanup = now;
    const dayAgo = new Date(now - 24 * 3600 * 1000);
    this.prisma.rateLimit
      .deleteMany({ where: { createdAt: { lt: dayAgo } } })
      .catch((e) => this.logger.warn(`清理限流记录失败：${e?.message}`));
  }
}
