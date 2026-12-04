import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { envNumber } from '../../config/config';
import { PrismaService } from '../../prisma/prisma.service';
import { PointsService } from '../points/points.service';
import { NotificationsService } from '../messages/notifications.service';
import { AuditService } from './audit.service';
import { AdminAdjustPointsDto, AdminCreateUserDto, AdminHandleRiskDto, AdminRiskAlertListDto, AdminUpdateUserDto } from './admin.dto';

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly points: PointsService,
    private readonly notifications: NotificationsService,
  ) {}

  private async assertNicknameFree(nickname: string, excludeId?: number) {
    const hit = await this.prisma.user.findFirst({
      where: { nickname, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
      select: { id: true },
    });
    if (hit) throw new ConflictException('该昵称已被使用，请更换');
  }

  private async fallbackNickname(phone?: string) {
    const base = `会员${(phone || '').slice(-4) || Math.floor(1000 + Math.random() * 9000)}`;
    let candidate = base;
    for (let i = 2; i < 20; i += 1) {
      const hit = await this.prisma.user.findFirst({ where: { nickname: candidate }, select: { id: true } });
      if (!hit) return candidate;
      candidate = `${base}${i}`;
    }
    throw new ConflictException('昵称生成冲突，请手动填写昵称');
  }

  private isNicknameConflict(e: any) {
    return e?.code === 'P2002' && String(e?.meta?.target || '').includes('nickname');
  }

  async list(query: any) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const where: any = {};
    if (query.status) where.status = query.status;
    if (query.role) where.roles = { some: { role: { code: query.role } } };
    if (query.keyword) {
      const kw = String(query.keyword).trim();
      where.OR = [{ email: { contains: kw.toLowerCase() } }, { phone: { contains: kw } }, { nickname: { contains: kw } }];
    }
    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          roles: { include: { role: true } },
          _count: { select: { downloadLogs: true, favorites: true, invitees: true } },
          riskAlerts: {
            where: { status: 'pending' },
            orderBy: { detectedAt: 'desc' },
            take: 1,
            select: { id: true, title: true, detectedAt: true },
          },
        },
      }),
    ]);
    return {
      items: rows.map((u) => ({
        id: u.id,
        email: u.email,
        phone: u.phone,
        nickname: u.nickname,
        status: u.status,
        downloadDisabled: u.downloadDisabled,
        downloadDisabledReason: u.downloadDisabledReason,
        roles: u.roles.map((r) => r.role.code),
        roleNames: u.roles.map((r) => r.role.name),
        vipExpireAt: u.vipExpireAt,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
        points: u.points,
        inviteCount: u._count.invitees,
        downloads: u._count.downloadLogs,
        favorites: u._count.favorites,
        riskAlert: u.riskAlerts[0] || null,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 1,
    };
  }

  async create(dto: AdminCreateUserDto, adminId: number, ip: string) {
    const emailExists = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (emailExists) throw new ConflictException('该邮箱已存在');
    if (dto.phone) {
      const phoneExists = await this.prisma.user.findUnique({ where: { phone: dto.phone } });
      if (phoneExists) throw new ConflictException('该手机号已存在');
    }
    const passwordHash = await bcrypt.hash(dto.password, envNumber('BCRYPT_COST', 12));
    const nickname = dto.nickname?.trim()
      ? dto.nickname.trim()
      : await this.fallbackNickname(dto.phone);
    if (dto.nickname?.trim()) await this.assertNicknameFree(nickname);
    let user: any;
    try {
      user = await this.prisma.user.create({
        data: {
          email: dto.email,
          phone: dto.phone || null,
          nickname,
          passwordHash,
          mustChangePassword: true,
          status: 'active',
        },
      });
    } catch (e: any) {
      if (this.isNicknameConflict(e)) throw new ConflictException('该昵称已被使用，请更换');
      throw e;
    }

    let codes = (dto.roles && dto.roles.length ? dto.roles : ['USER']).slice();
    if (dto.vipExpireAt && new Date(dto.vipExpireAt) > new Date() && !codes.includes('VIP')) codes.push('VIP');
    await this.syncRoles(user.id, codes);

    if (dto.vipExpireAt && new Date(dto.vipExpireAt) > new Date()) {
      await this.grantVip(user.id, new Date(dto.vipExpireAt), adminId, '后台创建账号时发放');
    }

    await this.audit.log({
      adminId,
      action: 'user:create',
      target: `user#${user.id}`,
      detail: { email: dto.email, roles: codes },
      ip,
    });
    return this.findOne(user.id);
  }

  async update(id: number, dto: AdminUpdateUserDto, adminId: number, ip: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('用户不存在');

    const before = {
      status: user.status,
      vipExpireAt: user.vipExpireAt,
      downloadDisabled: user.downloadDisabled,
    };

    if (dto.nickname !== undefined) {
      const nickname = dto.nickname.trim();
      if (nickname) {
        await this.assertNicknameFree(nickname, id);
        try {
          await this.prisma.user.update({ where: { id }, data: { nickname } });
        } catch (e: any) {
          if (this.isNicknameConflict(e)) throw new ConflictException('该昵称已被使用，请更换');
          throw e;
        }
      } else {
        await this.prisma.user.update({ where: { id }, data: { nickname: null } });
      }
    }
    if (dto.status !== undefined) {
      await this.prisma.user.update({ where: { id }, data: { status: dto.status } });
    }
    if (dto.downloadDisabled !== undefined) {
      await this.prisma.user.update({
        where: { id },
        data: {
          downloadDisabled: dto.downloadDisabled,
          downloadDisabledReason: dto.downloadDisabled ? dto.note || '管理员冻结下载' : null,
          downloadDisabledAt: dto.downloadDisabled ? new Date() : null,
        },
      });
    }

    // VIP 发放：以后台手动设置到期时间为准（一期不接支付）
    if (dto.vipExpireAt !== undefined) {
      const expireAt = dto.vipExpireAt ? new Date(dto.vipExpireAt) : null;
      if (expireAt && expireAt > new Date()) {
        await this.grantVip(id, expireAt, adminId, dto.note || '后台人工发放');
        if (dto.roles && !dto.roles.includes('VIP')) dto.roles = [...dto.roles, 'VIP'];
      } else {
        await this.revokeVip(id);
        if (dto.roles) dto.roles = dto.roles.filter((r) => r !== 'VIP');
      }
    } else if (dto.roles) {
      // 仅改角色时：勾选 VIP 但无到期时间 → 默认发放 30 天
      if (dto.roles.includes('VIP') && !(user.vipExpireAt && user.vipExpireAt > new Date())) {
        const expireAt = new Date(Date.now() + 30 * 24 * 3600 * 1000);
        await this.grantVip(id, expireAt, adminId, dto.note || '后台勾选 VIP，默认 30 天');
      }
      if (!dto.roles.includes('VIP')) await this.revokeVip(id);
    }

    if (dto.roles !== undefined) {
      await this.syncRoles(id, dto.roles.length ? dto.roles : ['USER']);
    }

    const after = await this.findOne(id);
    await this.audit.log({
      adminId,
      action: 'user:update',
      target: `user#${id}`,
      detail: { before, after: { status: after.status, roles: after.roles, vipExpireAt: after.vipExpireAt, downloadDisabled: after.downloadDisabled }, note: dto.note },
      ip,
    });
    return after;
  }

  async adjustPoints(id: number, dto: AdminAdjustPointsDto, adminId: number, ip: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('用户不存在');
    const account = await this.points.adjust(id, dto.amount, adminId, dto.note || '后台调整积分');
    await this.notifications.notify(id, {
      type: 'POINTS',
      title: dto.amount >= 0 ? '积分到账' : '积分变动',
      body: `管理员${dto.amount >= 0 ? '为你增加' : '从你的账户扣除'} ${Math.abs(dto.amount)} 积分，当前余额 ${account.points} 积分${dto.note ? `（${dto.note}）` : ''}`,
      link: '/me',
    });
    await this.audit.log({
      adminId,
      action: 'user:points:adjust',
      target: `user#${id}`,
      detail: { amount: dto.amount, balance: account.points, note: dto.note },
      ip,
    });
    return account;
  }

  async setPassword(id: number, password: string, adminId: number, ip: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('用户不存在');
    if (password.length < 8) throw new BadRequestException('密码至少 8 位');
    const passwordHash = await bcrypt.hash(password, envNumber('BCRYPT_COST', 12));
    // 后台重置的是临时密码，要求用户下次登录自行修改
    await this.prisma.user.update({ where: { id }, data: { passwordHash, mustChangePassword: true } });
    await this.audit.log({ adminId, action: 'user:reset-password', target: `user#${id}`, ip });
    return { ok: true };
  }

  async findOne(id: number) {
    const u = await this.prisma.user.findUnique({
      where: { id },
      include: {
        roles: { include: { role: true } },
        _count: { select: { downloadLogs: true, favorites: true, invitees: true } },
        riskAlerts: {
          where: { status: 'pending' },
          orderBy: { detectedAt: 'desc' },
          take: 1,
          select: { id: true, title: true, detectedAt: true },
        },
      },
    });
    if (!u) throw new NotFoundException('用户不存在');
    return {
      id: u.id,
      email: u.email,
      phone: u.phone,
      nickname: u.nickname,
      status: u.status,
      downloadDisabled: u.downloadDisabled,
      downloadDisabledReason: u.downloadDisabledReason,
      roles: u.roles.map((r) => r.role.code),
      roleNames: u.roles.map((r) => r.role.name),
      vipExpireAt: u.vipExpireAt,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
      points: u.points,
      inviteCount: u._count.invitees,
      downloads: u._count.downloadLogs,
      favorites: u._count.favorites,
      riskAlert: u.riskAlerts[0] || null,
    };
  }

  async riskAlerts(query: AdminRiskAlertListDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const status = query.status || 'pending';
    const where = { status };
    const [total, rows] = await Promise.all([
      this.prisma.riskAlert.count({ where }),
      this.prisma.riskAlert.findMany({
        where,
        orderBy: { detectedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          user: {
            select: { id: true, email: true, nickname: true, status: true, downloadDisabled: true },
          },
        },
      }),
    ]);
    return {
      items: rows.map((r) => ({
        id: r.id,
        type: r.type,
        level: r.level,
        status: r.status,
        title: r.title,
        detail: r.detail ? this.safeJson(r.detail) : null,
        detectedAt: r.detectedAt,
        handledAt: r.handledAt,
        handleNote: r.handleNote,
        user: r.user,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 1,
    };
  }

  async handleRiskAlert(id: number, dto: AdminHandleRiskDto, adminId: number, ip: string) {
    const alert = await this.prisma.riskAlert.findUnique({ where: { id } });
    if (!alert) throw new NotFoundException('风险提醒不存在');

    const handled = await this.prisma.riskAlert.update({
      where: { id },
      data: {
        status: dto.status,
        handledBy: adminId,
        handledAt: new Date(),
        handleNote: dto.note || null,
      },
    });

    if (dto.downloadDisabled !== undefined) {
      await this.prisma.user.update({
        where: { id: alert.userId },
        data: {
          downloadDisabled: dto.downloadDisabled,
          downloadDisabledReason: dto.downloadDisabled ? dto.note || '连续多月满额下载，管理员冻结下载' : null,
          downloadDisabledAt: dto.downloadDisabled ? new Date() : null,
        },
      });
    }

    await this.audit.log({
      adminId,
      action: 'risk:handle',
      target: `risk_alert#${id}`,
      detail: { userId: alert.userId, status: dto.status, downloadDisabled: dto.downloadDisabled, note: dto.note },
      ip,
    });
    return handled;
  }

  private safeJson(s: string) {
    try {
      return JSON.parse(s);
    } catch {
      return s;
    }
  }

  private async syncRoles(userId: number, codes: string[]) {
    const wanted = new Set(codes);
    if (!wanted.has('USER')) wanted.add('USER');
    const roles = await this.prisma.role.findMany({ where: { code: { in: [...wanted] } } });
    if (roles.length === 0) throw new BadRequestException('角色不存在');
    await this.prisma.userRole.deleteMany({ where: { userId } });
    await this.prisma.userRole.createMany({ data: roles.map((r) => ({ userId, roleId: r.id })) });
  }

  private async grantVip(userId: number, expireAt: Date, adminId: number, note: string) {
    const roleVip = await this.prisma.role.findUnique({ where: { code: 'VIP' } });
    if (!roleVip) throw new BadRequestException('VIP 角色未初始化，请先执行 seed');
    await this.prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId: roleVip.id } },
      update: {},
      create: { userId, roleId: roleVip.id },
    });
    await this.prisma.user.update({ where: { id: userId }, data: { vipExpireAt: expireAt } });
    await this.prisma.vipGrant.create({
      data: { userId, grantedBy: adminId, expireAt, note, source: 'ADMIN' },
    });
    await this.notifications.notify(userId, {
      type: 'VIP',
      title: 'VIP 已开通',
      body: `你的 VIP 有效期至 ${expireAt.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' })}，期间下载 PPT 原件不扣积分。`,
      link: '/me',
    });
  }

  private async revokeVip(userId: number) {
    const roleVip = await this.prisma.role.findUnique({ where: { code: 'VIP' } });
    if (roleVip) await this.prisma.userRole.deleteMany({ where: { userId, roleId: roleVip.id } });
    await this.prisma.user.update({ where: { id: userId }, data: { vipExpireAt: null } });
  }
}
