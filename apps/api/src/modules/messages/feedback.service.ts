import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import path from 'path';
import fsp from 'fs/promises';
import { PrismaService } from '../../prisma/prisma.service';
import { RateLimitService } from '../security/rate-limit.service';
import { StorageService } from '../storage/storage.service';
import { AdminFeedbackListDto, AdminHandleFeedbackDto, CreateFeedbackDto, MyFeedbackListDto } from './messages.dto';
import { NotificationsService } from './notifications.service';

export const FEEDBACK_TYPE_LABEL: Record<string, string> = {
  bug: '资料/页面报错',
  request: '求资料',
  copyright: '版权投诉',
  other: '其他',
};

@Injectable()
export class FeedbackService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly rateLimit: RateLimitService,
    private readonly notifications: NotificationsService,
  ) {}

  private imageUrl(id: number, imageKey: string | null, version?: Date) {
    if (!imageKey) return null;
    return `/api/feedback/${id}/image${version ? `?v=${version.getTime()}` : ''}`;
  }

  async create(userId: number, dto: CreateFeedbackDto, file: any) {
    const discard = () => (file?.path ? fsp.unlink(file.path).catch(() => undefined) : Promise.resolve());
    await this.rateLimit.consume('feedback:create', String(userId), 3, 600, '反馈提交太频繁');
    if (!dto.content || dto.content.trim().length < 5) {
      await discard();
      throw new BadRequestException('请把问题描述清楚一些（至少 5 个字）');
    }

    let imageKey: string | null = null;
    if (file) {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
        await discard();
        throw new BadRequestException('截图仅支持 PNG / JPG / WebP');
      }
      if (file.size > 5 * 1024 * 1024) {
        await discard();
        throw new BadRequestException('截图不能超过 5MB');
      }
      imageKey = await this.storage.persistFeedbackImage(file.path, ext);
    }

    const row = await this.prisma.feedback.create({
      data: {
        userId,
        type: dto.type,
        content: dto.content.trim(),
        contact: dto.contact?.trim() || null,
        imageKey,
      },
    });
    return { ok: true, id: row.id, status: row.status };
  }

  async mine(userId: number, query: MyFeedbackListDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));
    const where = { userId };
    const [total, rows] = await Promise.all([
      this.prisma.feedback.count({ where }),
      this.prisma.feedback.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      items: rows.map((r) => ({
        id: r.id,
        type: r.type,
        typeLabel: FEEDBACK_TYPE_LABEL[r.type] || r.type,
        content: r.content,
        contact: r.contact,
        imageUrl: this.imageUrl(r.id, r.imageKey, r.updatedAt),
        status: r.status,
        reply: r.reply,
        repliedAt: r.repliedAt,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 1,
    };
  }

  /** 截图读取：仅反馈本人或具备反馈管理权限的超管 */
  async image(user: { id: number; permissions: string[] }, id: number) {
    const row = await this.prisma.feedback.findUnique({ where: { id }, select: { userId: true, imageKey: true } });
    if (!row) throw new NotFoundException('反馈不存在');
    const isAdmin = (user.permissions || []).includes('admin:feedback');
    if (!isAdmin && row.userId !== user.id) throw new ForbiddenException('无权查看该截图');
    if (!row.imageKey) throw new NotFoundException('该反馈没有截图');
    return this.storage.resolveFeedbackImage(row.imageKey);
  }

  async adminList(query: AdminFeedbackListDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const where: any = {};
    if (query.status) where.status = query.status;
    if (query.type) where.type = query.type;
    if (query.keyword) {
      const kw = String(query.keyword).trim();
      where.OR = [
        { content: { contains: kw } },
        { contact: { contains: kw } },
        { user: { email: { contains: kw.toLowerCase() } } },
        { user: { nickname: { contains: kw } } },
      ];
    }
    const [total, pending, rows] = await Promise.all([
      this.prisma.feedback.count({ where }),
      this.prisma.feedback.count({ where: { status: 'pending' } }),
      this.prisma.feedback.findMany({
        where,
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { user: { select: { id: true, nickname: true, email: true, phone: true, vipExpireAt: true } } },
      }),
    ]);
    return {
      items: rows.map((r) => ({
        id: r.id,
        type: r.type,
        typeLabel: FEEDBACK_TYPE_LABEL[r.type] || r.type,
        content: r.content,
        contact: r.contact,
        imageUrl: this.imageUrl(r.id, r.imageKey, r.updatedAt),
        status: r.status,
        adminNote: r.adminNote,
        reply: r.reply,
        repliedAt: r.repliedAt,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        user: r.user,
      })),
      total,
      pending,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize) || 1,
    };
  }

  async summary() {
    const [pending, processing, today] = await Promise.all([
      this.prisma.feedback.count({ where: { status: 'pending' } }),
      this.prisma.feedback.count({ where: { status: 'processing' } }),
      this.prisma.feedback.count({ where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
    ]);
    return { pending, processing, today };
  }

  async handle(id: number, dto: AdminHandleFeedbackDto, adminId: number) {
    const row = await this.prisma.feedback.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('反馈不存在');

    const reply = dto.reply !== undefined ? dto.reply.trim() : undefined;
    const hasReply = !!reply;
    let status = dto.status || row.status;
    if (hasReply && status === 'pending') status = 'done';

    const updated = await this.prisma.feedback.update({
      where: { id },
      data: {
        status,
        adminNote: dto.adminNote !== undefined ? dto.adminNote || null : row.adminNote,
        reply: hasReply ? reply : row.reply,
        ...(hasReply ? { repliedAt: new Date(), repliedBy: adminId } : {}),
        handledAt: new Date(),
        handledBy: adminId,
      },
    });

    // 只有新增/修改了回复才发站内信，避免仅改状态时重复打扰
    if (hasReply && reply !== row.reply) {
      await this.notifications.notify(row.userId, {
        type: 'FEEDBACK',
        title: '你的反馈已收到回复',
        body: reply!,
        link: '/feedback',
      });
    }

    return updated;
  }
}
