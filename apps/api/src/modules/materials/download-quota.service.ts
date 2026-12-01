import { ForbiddenException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';

type QuotaConfig = {
  enabled: boolean;
  dailyLimit: number;
  monthlyLimit: number;
  riskMonths: number;
  riskEnabled: boolean;
};

type PeriodParts = { dayKey: string; monthKey: string };

type Prepared = {
  config: QuotaConfig;
  parts: PeriodParts;
};

function beijingParts(date = new Date()): PeriodParts {
  const shifted = new Date(date.getTime() + 8 * 3600 * 1000);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth() + 1;
  const d = shifted.getUTCDate();
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    dayKey: `${y}-${p(m)}-${p(d)}`,
    monthKey: `${y}-${p(m)}`,
  };
}

function shiftMonth(monthKey: string, offset: number) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function toInt(v: any, fallback: number, min: number, max: number) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

@Injectable()
export class DownloadQuotaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async getConfig(): Promise<QuotaConfig> {
    const all: any = await this.settings.getAll();
    const q = all?.downloadQuota || {};
    return {
      enabled: q.enabled !== false,
      dailyLimit: toInt(q.dailyLimit, 30, 0, 10000),
      monthlyLimit: toInt(q.monthlyLimit, 100, 0, 100000),
      riskMonths: toInt(q.riskMonths, 4, 1, 12),
      riskEnabled: q.riskEnabled !== false,
    };
  }

  private async summary(userId: number, config: QuotaConfig) {
    const { dayKey, monthKey } = beijingParts();
    const rows = await this.prisma.downloadUsage.findMany({
      where: {
        userId,
        OR: [
          { periodType: 'day', periodKey: dayKey },
          { periodType: 'month', periodKey: monthKey },
        ],
      },
      select: { periodType: true, count: true, limitSnapshot: true },
    });
    const day = rows.find((r) => r.periodType === 'day')?.count || 0;
    const month = rows.find((r) => r.periodType === 'month')?.count || 0;
    return {
      enabled: config.enabled,
      daily: {
        used: day,
        limit: config.dailyLimit,
        remaining: config.dailyLimit > 0 ? Math.max(0, config.dailyLimit - day) : null,
        periodKey: dayKey,
      },
      monthly: {
        used: month,
        limit: config.monthlyLimit,
        remaining: config.monthlyLimit > 0 ? Math.max(0, config.monthlyLimit - month) : null,
        periodKey: monthKey,
      },
    };
  }

  /** 供用户中心展示剩余额度 */
  async getSummary(userId: number) {
    return this.summary(userId, await this.getConfig());
  }

  /** 发下载令牌前预检：已满额或下载被冻结时直接拒绝，避免发无效链接 */
  async assertCanDownload(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { downloadDisabled: true, status: true },
    });
    if (!user) throw new ForbiddenException('用户不存在');
    if (user.status !== 'active') throw new ForbiddenException('账号状态异常');
    if (user.downloadDisabled) throw new ForbiddenException('下载功能已被管理员冻结，请联系客服');

    const config = await this.getConfig();
    if (!config.enabled) return;

    const s = await this.summary(userId, config);
    if (config.dailyLimit > 0 && s.daily.used >= config.dailyLimit) {
      throw this.quotaError('daily', s.daily.used, config.dailyLimit);
    }
    if (config.monthlyLimit > 0 && s.monthly.used >= config.monthlyLimit) {
      throw this.quotaError('monthly', s.monthly.used, config.monthlyLimit);
    }
  }

  /** 在兑换事务开始前准备计数行，避免事务内首次创建发生竞争 */
  async prepare(userId: number): Promise<Prepared> {
    const config = await this.getConfig();
    const parts = beijingParts();
    if (!config.enabled) return { config, parts };

    const createOrIgnore = async (periodType: 'day' | 'month', periodKey: string, limitSnapshot: number) => {
      if (limitSnapshot <= 0) return;
      try {
        await this.prisma.downloadUsage.upsert({
          where: { userId_periodType_periodKey: { userId, periodType, periodKey } },
          update: {},
          create: { userId, periodType, periodKey, count: 0, limitSnapshot },
        });
      } catch {
        // 并发首次创建时唯一键冲突，行已由另一请求创建，继续走下面的原子 update 即可
      }
    };

    await Promise.all([
      createOrIgnore('day', parts.dayKey, config.dailyLimit),
      createOrIgnore('month', parts.monthKey, config.monthlyLimit),
    ]);
    return { config, parts };
  }

  /**
   * 在兑换事务内原子扣减日/月额度。
   * updateMany 带 count < limit 条件，并发下只有一个请求能把最后一个名额扣成功。
   */
  async consumeInTx(tx: Prisma.TransactionClient, userId: number, prepared: Prepared) {
    const { config, parts } = prepared;
    if (!config.enabled) return;

    if (config.dailyLimit > 0) {
      const ok = await tx.downloadUsage.updateMany({
        where: { userId, periodType: 'day', periodKey: parts.dayKey, count: { lt: config.dailyLimit } },
        data: { count: { increment: 1 }, limitSnapshot: config.dailyLimit },
      });
      if (ok.count === 0) throw this.quotaError('daily', config.dailyLimit, config.dailyLimit);
    }

    if (config.monthlyLimit > 0) {
      const ok = await tx.downloadUsage.updateMany({
        where: { userId, periodType: 'month', periodKey: parts.monthKey, count: { lt: config.monthlyLimit } },
        data: { count: { increment: 1 }, limitSnapshot: config.monthlyLimit },
      });
      if (ok.count === 0) throw this.quotaError('monthly', config.monthlyLimit, config.monthlyLimit);
    }
  }

  /** 下载成功后检测“连续 N 个自然月满额”，命中则生成风险提醒（不自动封号） */
  async detectRisk(userId: number) {
    const config = await this.getConfig();
    if (!config.enabled || !config.riskEnabled || config.monthlyLimit <= 0) return;

    const { monthKey } = beijingParts();
    const keys = Array.from({ length: config.riskMonths }, (_, i) => shiftMonth(monthKey, i - config.riskMonths + 1));
    const rows = await this.prisma.downloadUsage.findMany({
      where: { userId, periodType: 'month', periodKey: { in: keys } },
      select: { periodKey: true, count: true, limitSnapshot: true },
    });
    if (rows.length < config.riskMonths) return;

    const months = keys.map((key) => {
      const row = rows.find((r) => r.periodKey === key);
      const limit = row?.limitSnapshot && row.limitSnapshot > 0 ? row.limitSnapshot : config.monthlyLimit;
      return { month: key, count: row?.count || 0, limit };
    });
    if (!months.every((m) => m.limit > 0 && m.count >= m.limit)) return;

    const startOfMonth = new Date(`${monthKey}-01T00:00:00+08:00`);
    const exists = await this.prisma.riskAlert.findFirst({
      where: { userId, type: 'DOWNLOAD_MONTHLY_FULL', detectedAt: { gte: startOfMonth } },
    });
    if (exists) return;

    await this.prisma.riskAlert.create({
      data: {
        userId,
        type: 'DOWNLOAD_MONTHLY_FULL',
        level: 'warn',
        status: 'pending',
        title: `账号连续 ${config.riskMonths} 个月下载满额`,
        detail: JSON.stringify({ months, monthlyLimit: config.monthlyLimit, riskMonths: config.riskMonths }),
      },
    });
  }

  private quotaError(kind: 'daily' | 'monthly', used: number, limit: number) {
    const message =
      kind === 'daily'
        ? `今日下载额度已用完（${used}/${limit}），明日 00:00 恢复`
        : `本月下载额度已用完（${used}/${limit}），次月 1 日恢复`;
    const code = kind === 'daily' ? 'DOWNLOAD_DAILY_LIMIT' : 'DOWNLOAD_MONTHLY_LIMIT';
    return new HttpException({ statusCode: HttpStatus.TOO_MANY_REQUESTS, code, message }, HttpStatus.TOO_MANY_REQUESTS);
  }
}
