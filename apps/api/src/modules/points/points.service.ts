import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { beijingParts } from '../../common/beijing-time';
import { AuthUser } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';

export type PointsConfig = {
  enabled: boolean;
  registerBonus: number;
  inviterBonus: number;
  inviteeBonus: number;
  checkInEnabled: boolean;
  checkInBonus: number;
  mbPerPoint: number;
  minCost: number;
};

type Tx = Prisma.TransactionClient;

function toInt(v: any, fallback: number, min: number, max: number) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

@Injectable()
export class PointsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async getConfig(): Promise<PointsConfig> {
    const all: any = await this.settings.getAll();
    const p = all?.points || {};
    return {
      enabled: p.enabled !== false,
      registerBonus: toInt(p.registerBonus, 30, 0, 100000),
      inviterBonus: toInt(p.inviterBonus, 30, 0, 100000),
      inviteeBonus: toInt(p.inviteeBonus, 15, 0, 100000),
      checkInEnabled: p.checkInEnabled !== false,
      checkInBonus: toInt(p.checkInBonus, 20, 0, 100000),
      mbPerPoint: toInt(p.mbPerPoint, 1, 1, 1000),
      minCost: toInt(p.minCost, 1, 1, 10000),
    };
  }

  /** 文档按 MB 计费：不足 1MB 按 1MB 计，即向上取整 */
  costForSize(fileSize: number, config: PointsConfig) {
    if (!config.enabled) return 0;
    const unit = config.mbPerPoint * 1024 * 1024;
    return Math.max(config.minCost, Math.ceil(Math.max(0, Number(fileSize) || 0) / unit));
  }

  async newReferralCode(tx: PrismaClient | Tx = this.prisma) {
    for (let i = 0; i < 12; i += 1) {
      const code = `OK${randomBytes(4).toString('hex').toUpperCase()}`;
      const exists = await tx.user.findUnique({ where: { referralCode: code }, select: { id: true } });
      if (!exists) return code;
    }
    throw new BadRequestException('邀请码生成失败，请稍后重试');
  }

  async ensureReferralCode(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { referralCode: true },
    });
    if (!user) return null;
    if (user.referralCode) return user.referralCode;
    const code = await this.newReferralCode();
    await this.prisma.user.update({ where: { id: userId }, data: { referralCode: code } });
    return code;
  }

  private async addPoints(
    tx: Tx,
    userId: number,
    amount: number,
    type: string,
    note: string,
    ref?: { type: string; id: string },
  ) {
    if (amount <= 0) return null;
    const updated = await tx.user.update({
      where: { id: userId },
      data: { points: { increment: amount } },
      select: { points: true },
    });
    return tx.pointTransaction.create({
      data: {
        userId,
        type,
        amount,
        balanceAfter: updated.points,
        note,
        refType: ref?.type || null,
        refId: ref?.id || null,
      },
    });
  }

  async grantRegistration(tx: Tx, userId: number, config: PointsConfig) {
    return this.addPoints(tx, userId, config.registerBonus, 'REGISTER_BONUS', '注册赠送积分');
  }

  async grantReferral(tx: Tx, inviteeId: number, inviterId: number, config: PointsConfig) {
    await tx.user.update({
      where: { id: inviteeId },
      data: { invitedBy: inviterId, invitedAt: new Date() },
    });
    await this.addPoints(tx, inviterId, config.inviterBonus, 'INVITE_INVITER', '邀请好友注册奖励');
    await this.addPoints(tx, inviteeId, config.inviteeBonus, 'INVITE_INVITEE', '受邀注册额外奖励', {
      type: 'user',
      id: String(inviterId),
    });
  }

  async assertCanDownload(user: AuthUser, material: { fileSize: number }) {
    if (user.isVip) return { cost: 0, balance: null as number | null };
    const config = await this.getConfig();
    const cost = this.costForSize(material.fileSize, config);
    if (cost <= 0) return { cost: 0, balance: null as number | null };
    const row = await this.prisma.user.findUnique({ where: { id: user.id }, select: { points: true } });
    const balance = row?.points || 0;
    if (balance < cost) {
      throw new HttpException(
        {
          statusCode: HttpStatus.FORBIDDEN,
          code: 'POINTS_INSUFFICIENT',
          message: `积分不足：下载这份资料需 ${cost} 积分，当前余额 ${balance} 积分。可通过每日签到或邀请好友获取积分`,
        },
        HttpStatus.FORBIDDEN,
      );
    }
    return { cost, balance };
  }

  /** 兑换下载令牌时在事务内原子扣积分；VIP/超管不扣 */
  async chargeInTx(
    tx: Tx,
    userId: number,
    material: { fileSize: number; code: string },
    config: PointsConfig,
    isVip: boolean,
  ) {
    if (isVip || !config.enabled) return { cost: 0, balance: null as number | null };
    const cost = this.costForSize(material.fileSize, config);
    if (cost <= 0) return { cost: 0, balance: null as number | null };

    const ok = await tx.user.updateMany({
      where: { id: userId, points: { gte: cost } },
      data: { points: { decrement: cost } },
    });
    if (ok.count === 0) {
      throw new HttpException(
        {
          statusCode: HttpStatus.FORBIDDEN,
          code: 'POINTS_INSUFFICIENT',
          message: `积分不足：下载这份资料需 ${cost} 积分，请先获取积分`,
        },
        HttpStatus.FORBIDDEN,
      );
    }
    const row = await tx.user.findUnique({ where: { id: userId }, select: { points: true } });
    await tx.pointTransaction.create({
      data: {
        userId,
        type: 'DOWNLOAD',
        amount: -cost,
        balanceAfter: row?.points ?? 0,
        refType: 'material',
        refId: material.code,
        note: `下载 ${material.code} 消耗积分`,
      },
    });
    return { cost, balance: row?.points ?? 0 };
  }

  async getAccount(userId: number) {
    const [config, user] = await Promise.all([
      this.getConfig(),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { points: true, referralCode: true, invitedBy: true, createdAt: true },
      }),
    ]);
    if (!user) throw new BadRequestException('用户不存在');

    let referralCode = user.referralCode;
    if (!referralCode) referralCode = await this.ensureReferralCode(userId);

    const { dayKey } = beijingParts();
    const [inviteCount, checked, txs] = await Promise.all([
      this.prisma.user.count({ where: { invitedBy: userId } }),
      this.prisma.checkIn.findUnique({ where: { userId_dayKey: { userId, dayKey } } }),
      this.prisma.pointTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { id: true, type: true, amount: true, balanceAfter: true, note: true, createdAt: true },
      }),
    ]);

    return {
      points: user.points,
      referralCode,
      invitedBy: user.invitedBy,
      inviteCount,
      checkIn: {
        enabled: config.checkInEnabled,
        points: config.checkInBonus,
        checkedIn: !!checked,
        dayKey,
      },
      config,
      transactions: txs,
    };
  }

  async checkIn(userId: number) {
    const config = await this.getConfig();
    if (!config.checkInEnabled) throw new BadRequestException('每日签到暂未开放');
    const { dayKey } = beijingParts();
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.checkIn.create({ data: { userId, dayKey, points: config.checkInBonus } });
        await this.addPoints(tx, userId, config.checkInBonus, 'DAILY_CHECKIN', `每日签到 ${dayKey}`);
      });
    } catch (e: any) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new BadRequestException('今天已经签到过了，明天再来');
      }
      throw e;
    }
    return this.getAccount(userId);
  }

  async adjust(userId: number, amount: number, adminId: number, note: string) {
    const points = Math.max(-1000000, Math.min(1000000, Math.round(Number(amount) || 0)));
    if (!points) throw new BadRequestException('积分变动不能为 0');
    await this.prisma.$transaction(async (tx) => {
      if (points < 0) {
        const ok = await tx.user.updateMany({
          where: { id: userId, points: { gte: -points } },
          data: { points: { increment: points } },
        });
        if (ok.count === 0) throw new BadRequestException('扣减后积分不能为负数');
      } else {
        await tx.user.update({ where: { id: userId }, data: { points: { increment: points } } });
      }
      const row = await tx.user.findUnique({ where: { id: userId }, select: { points: true } });
      await tx.pointTransaction.create({
        data: {
          userId,
          type: 'ADMIN_ADJUST',
          amount: points,
          balanceAfter: row?.points ?? 0,
          note,
          operatorId: adminId,
        },
      });
    });
    return this.getAccount(userId);
  }
}
