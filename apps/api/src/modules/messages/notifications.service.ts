import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminSendNotificationDto, BroadcastListDto, NotificationListDto } from './messages.dto';

export type NotifyInput = {
  type?: string;
  title: string;
  body: string;
  link?: string | null;
};

const CHUNK = 400;

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** 单条通知；失败不抛出，避免影响主业务（积分、VIP 发放等） */
  async notify(userId: number, input: NotifyInput) {
    try {
      return await this.prisma.notification.create({
        data: {
          userId,
          type: input.type || 'SYSTEM',
          title: input.title.slice(0, 60),
          body: input.body.slice(0, 1000),
          link: input.link || null,
        },
      });
    } catch {
      return null;
    }
  }

  async notifyMany(userIds: number[], input: NotifyInput) {
    const unique = [...new Set(userIds.filter((id) => Number.isInteger(id) && id > 0))];
    for (let i = 0; i < unique.length; i += CHUNK) {
      await this.prisma.notification.createMany({
        data: unique.slice(i, i + CHUNK).map((userId) => ({
          userId,
          type: input.type || 'SYSTEM',
          title: input.title.slice(0, 60),
          body: input.body.slice(0, 1000),
          link: input.link || null,
        })),
      });
    }
    return unique.length;
  }

  async list(userId: number, query: NotificationListDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const where: any = { userId };
    if (query.unread === '1') where.readAt = null;
    const [total, unread, rows] = await Promise.all([
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items: rows, total, unread, page, pageSize, totalPages: Math.ceil(total / pageSize) || 1 };
  }

  async unreadCount(userId: number) {
    const count = await this.prisma.notification.count({ where: { userId, readAt: null } });
    return { count };
  }

  async markRead(userId: number, id: number) {
    const hit = await this.prisma.notification.findFirst({ where: { id, userId }, select: { id: true, readAt: true } });
    if (!hit) throw new NotFoundException('消息不存在');
    if (!hit.readAt) await this.prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
    const unread = await this.prisma.notification.count({ where: { userId, readAt: null } });
    return { ok: true, unread };
  }

  async markAllRead(userId: number) {
    await this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
    return { ok: true, unread: 0 };
  }

  async remove(userId: number, id: number) {
    const hit = await this.prisma.notification.findFirst({ where: { id, userId }, select: { id: true } });
    if (!hit) throw new NotFoundException('消息不存在');
    await this.prisma.notification.delete({ where: { id } });
    return { ok: true };
  }

  async sendByAdmin(adminId: number, dto: AdminSendNotificationDto) {
    let userIds: number[] = [];
    let targetValue: string | null = null;

    if (dto.target === 'all') {
      const users = await this.prisma.user.findMany({ where: { status: 'active' }, select: { id: true } });
      userIds = users.map((u) => u.id);
    } else if (dto.target === 'role') {
      const role = dto.role || 'USER';
      const users = await this.prisma.user.findMany({
        where: { status: 'active', roles: { some: { role: { code: role } } } },
        select: { id: true },
      });
      userIds = users.map((u) => u.id);
      targetValue = role;
    } else {
      const ids = [...new Set((dto.userIds || []).map(Number))];
      const users = await this.prisma.user.findMany({
        where: { id: { in: ids }, status: 'active' },
        select: { id: true },
      });
      userIds = users.map((u) => u.id);
      targetValue = ids.join(',');
    }

    const count = await this.notifyMany(userIds, {
      type: 'SYSTEM',
      title: dto.title,
      body: dto.body,
      link: dto.link || null,
    });

    const record = await this.prisma.notificationBroadcast.create({
      data: {
        adminId,
        target: dto.target,
        targetValue,
        title: dto.title,
        body: dto.body,
        link: dto.link || null,
        recipientCount: count,
      },
    });

    return { ok: true, recipientCount: count, broadcast: record };
  }

  async broadcasts(query: BroadcastListDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const [total, rows] = await Promise.all([
      this.prisma.notificationBroadcast.count(),
      this.prisma.notificationBroadcast.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items: rows, total, page, pageSize, totalPages: Math.ceil(total / pageSize) || 1 };
  }
}
