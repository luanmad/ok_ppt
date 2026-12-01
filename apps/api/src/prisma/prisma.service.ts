import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({ log: [{ emit: 'event', level: 'warn' }, { emit: 'event', level: 'error' }] });
  }

  async onModuleInit() {
    await this.$connect();
    // SQLite WAL + busy_timeout：读多写少场景下避免读写互堵
    // PRAGMA 会返回结果行，必须用 queryRaw 而非 executeRaw
    await this.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
    await this.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
    await this.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /** 启动时清理过期计数/令牌，避免表无限增长 */
  async cleanupExpired() {
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000);
    await this.rateLimit.deleteMany({ where: { createdAt: { lt: dayAgo } } });
    await this.usedNonce.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - 10 * 60 * 1000) } } });
    await this.downloadToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { lt: dayAgo } }] },
    });
    await this.loginAttempt.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - 30 * 24 * 3600 * 1000) } },
    });
  }
}
