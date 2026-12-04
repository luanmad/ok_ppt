import { Body, Controller, Get, HttpCode, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { RequirePermissions } from '../../common/decorators';
import { P } from '../../common/permissions';
import { getIp } from '../../common/utils';
import { AdminSendNotificationDto, BroadcastListDto } from '../messages/messages.dto';
import { NotificationsService } from '../messages/notifications.service';
import { AuditService } from './audit.service';

@Controller('admin/notifications')
@RequirePermissions(P.ADMIN_NOTIFICATION)
export class AdminNotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@Query() query: BroadcastListDto) {
    return this.notifications.broadcasts(query);
  }

  @Post('send')
  @HttpCode(200)
  async send(@Body() dto: AdminSendNotificationDto, @Req() req: Request) {
    const adminId = (req as any).user.id;
    const result = await this.notifications.sendByAdmin(adminId, dto);
    await this.audit.log({
      adminId,
      action: 'notification:send',
      target: `broadcast#${result.broadcast.id}`,
      detail: { target: dto.target, role: dto.role, userIds: dto.userIds, title: dto.title, count: result.recipientCount },
      ip: getIp(req),
    });
    return result;
  }
}
